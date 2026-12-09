import { z } from "zod";
import { normalizeName } from "../../utils/normalize.js";

export const TARGET_LIST_SIZE = 100;

export const generateListRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Prompt must be at least 3 characters")
    .max(300, "Prompt must be at most 300 characters"),
  categorySlug: z.string().trim().min(1).max(140).optional(),
  userId: z.string().trim().min(1).max(120).optional(),
});

export const aiListItemSchema = z.object({
  rank: z
    .union([z.number(), z.string().trim().regex(/^\d+$/).transform(Number)])
    .pipe(z.number().int().min(1).max(100)),
  name: z.string().trim().min(1).max(240),
});

export const aiListOutputSchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().min(2).max(120),
  items: z.array(aiListItemSchema).length(TARGET_LIST_SIZE),
});

export const rawInitialAiResponseSchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().min(2).max(120),
  items: z.array(z.string()).min(1),
});

export const rawRepairAiResponseSchema = z.object({
  items: z.array(z.string()),
});

export type AiListItem = z.infer<typeof aiListItemSchema>;
export type AiListOutput = z.infer<typeof aiListOutputSchema>;

export interface ValidatedAiList {
  title: string;
  category: string;
  items: Array<{
    rank: number;
    name: string;
    normalizedName: string;
  }>;
}

export type RejectionReason =
  | "already_excluded"
  | "intra_batch_duplicate"
  | "empty_or_invalid";

export interface RejectedCandidateSample {
  name: string;
  reason: RejectionReason;
}

export interface DeduplicationResult {
  accepted: string[];
  seenNormalized: Set<string>;
  duplicatesSkipped: number;
  alreadyExcludedSkipped: number;
  intraBatchDuplicatesSkipped: number;
  invalidSkipped: number;
  rejectedSamples: RejectedCandidateSample[];
}

const MAX_REJECTED_SAMPLES = 6;

/**
 * Deduplicates candidate item names using normalizeName() (plus optional
 * conservative exact-alias lookup from list_item_aliases) while preserving
 * the original order of first occurrence. Mutates/returns seenNormalized so
 * subsequent repair iterations can deduplicate against all prior items.
 */
export function deduplicateCandidateNames(
  candidates: readonly string[],
  existingNormalized: Set<string> = new Set<string>(),
  maxItems: number = TARGET_LIST_SIZE,
  knownAliasMap?: ReadonlyMap<string, string>
): DeduplicationResult {
  const accepted: string[] = [];
  const batchSeen = new Set<string>();
  const rejectedSamples: RejectedCandidateSample[] = [];
  let alreadyExcludedSkipped = 0;
  let intraBatchDuplicatesSkipped = 0;
  let invalidSkipped = 0;

  const pushSample = (name: string, reason: RejectionReason) => {
    if (rejectedSamples.length < MAX_REJECTED_SAMPLES) {
      rejectedSamples.push({ name: name || "(empty)", reason });
    }
  };

  for (const rawName of candidates) {
    if (accepted.length >= maxItems) {
      break;
    }

    const trimmed = rawName.trim();
    if (!trimmed || trimmed.length > 240) {
      invalidSkipped += 1;
      pushSample(trimmed, "empty_or_invalid");
      continue;
    }

    const normalized = normalizeName(trimmed);
    if (!normalized || normalized.length > 255) {
      invalidSkipped += 1;
      pushSample(trimmed, "empty_or_invalid");
      continue;
    }

    const canonicalKey = knownAliasMap?.get(normalized) ?? normalized;

    if (batchSeen.has(canonicalKey)) {
      intraBatchDuplicatesSkipped += 1;
      pushSample(trimmed, "intra_batch_duplicate");
      continue;
    }

    if (existingNormalized.has(canonicalKey)) {
      batchSeen.add(canonicalKey);
      alreadyExcludedSkipped += 1;
      pushSample(trimmed, "already_excluded");
      continue;
    }

    batchSeen.add(canonicalKey);
    existingNormalized.add(canonicalKey);
    accepted.push(trimmed);
  }

  return {
    accepted,
    seenNormalized: existingNormalized,
    duplicatesSkipped: alreadyExcludedSkipped + intraBatchDuplicatesSkipped,
    alreadyExcludedSkipped,
    intraBatchDuplicatesSkipped,
    invalidSkipped,
    rejectedSamples,
  };
}

/**
 * Assigns ranks sequentially (1..100) from accepted item order and runs
 * strict Zod validation as the final authority before DB persistence.
 */
export function buildSequentialRankingPayload(params: {
  title: string;
  category: string;
  acceptedNames: readonly string[];
}): ValidatedAiList {
  if (params.acceptedNames.length !== TARGET_LIST_SIZE) {
    throw new Error(
      `Expected exactly ${TARGET_LIST_SIZE} unique accepted items, got ${params.acceptedNames.length}`
    );
  }

  return validateAiRankingPayload({
    title: params.title,
    category: params.category,
    items: params.acceptedNames.map((name, idx) => ({
      rank: idx + 1,
      name,
    })),
  });
}

/**
 * Validates AI-generated Top 100 payloads:
 * - Exactly 100 items
 * - Consecutive integer ranks 1..100 without duplicates
 * - Unique non-empty normalized item names within DB column bounds
 */
export function validateAiRankingPayload(raw: unknown): ValidatedAiList {
  const parsed = aiListOutputSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `AI schema validation failed: ${firstIssue?.path.join(".") || "root"} - ${
        firstIssue?.message || "invalid payload"
      }`
    );
  }

  const sorted = [...parsed.data.items].sort((a, b) => a.rank - b.rank);
  const seenNormalized = new Set<string>();
  const validatedItems: ValidatedAiList["items"] = [];

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i]!;
    const expectedRank = i + 1;

    if (item.rank !== expectedRank) {
      throw new Error(
        `AI ranking must have consecutive ranks 1..100; expected rank ${expectedRank}, got ${item.rank}`
      );
    }

    const normalizedName = normalizeName(item.name);
    if (!normalizedName) {
      throw new Error(`Item at rank ${item.rank} has an empty normalized name`);
    }

    if (normalizedName.length > 255) {
      throw new Error(
        `Item at rank ${item.rank} exceeds maximum normalized length of 255`
      );
    }

    if (seenNormalized.has(normalizedName)) {
      throw new Error(
        `Duplicate normalized item "${normalizedName}" found in AI output`
      );
    }

    seenNormalized.add(normalizedName);
    validatedItems.push({
      rank: item.rank,
      name: item.name,
      normalizedName,
    });
  }

  return {
    title: parsed.data.title,
    category: parsed.data.category,
    items: validatedItems,
  };
}
