import { and, eq } from "drizzle-orm";
import type OpenAI from "openai";
import { env } from "../../config/env.js";
import { getOpenAIClient } from "../../config/openai.js";
import { db } from "../../db/index.js";
import {
  categories,
  listItemAliases,
  listItems,
  lists,
  type List,
} from "../../db/schema/index.js";
import { canonicalizePrompt } from "../../utils/canonicalize.js";
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  getPgErrorCode,
} from "../../utils/errors.js";
import { slugify } from "../../utils/normalize.js";
import {
  computeRepairRequestPlan,
  detectTopicDomain,
  selectRepairStrategy,
} from "./ai.strategies.js";
import {
  TARGET_LIST_SIZE,
  buildSequentialRankingPayload,
  deduplicateCandidateNames,
  rawInitialAiResponseSchema,
  rawRepairAiResponseSchema,
  type RejectedCandidateSample,
  type ValidatedAiList,
} from "./ai.validation.js";

const MAX_INITIAL_GENERATION_ATTEMPTS = 2;
const MAX_REPAIR_ATTEMPTS = 5;
const REPAIR_MAX_PER_CALL = 65;
const INITIAL_MAX_TOKENS = 4096;

const PENDING_POLL_INTERVAL_MS = 1000;
const PENDING_WAIT_TIMEOUT_MS = 60000;
const STALE_PENDING_MS = 3 * 60 * 1000;

export interface OpenAICompletionClient {
  chat: {
    completions: {
      create: OpenAI["chat"]["completions"]["create"];
    };
  };
}

const INITIAL_LIST_JSON_SCHEMA = {
  name: "top_100_list",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "category", "items"],
    properties: {
      title: { type: "string" },
      category: { type: "string" },
      items: {
        type: "array",
        items: { type: "string" },
      },
    },
  },
} as const;

const REPAIR_ITEMS_JSON_SCHEMA = {
  name: "top_100_repair_items",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["items"],
    properties: {
      items: {
        type: "array",
        items: { type: "string" },
      },
    },
  },
} as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveInitialCategoryId(categorySlug?: string): Promise<number> {
  if (categorySlug) {
    const [requested] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, categorySlug));

    if (!requested) {
      throw new NotFoundError(`Category "${categorySlug}" not found`);
    }
    return requested.id;
  }

  const [customCategory] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, "custom"));

  if (customCategory) {
    return customCategory.id;
  }

  const [created] = await db
    .insert(categories)
    .values({
      name: "Custom",
      slug: "custom",
      description: "AI-generated custom Top 100 rankings.",
    })
    .onConflictDoNothing({ target: categories.slug })
    .returning({ id: categories.id });

  if (created) return created.id;

  const [fallback] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, "custom"));

  if (!fallback) {
    throw new Error("Failed to resolve default custom category");
  }
  return fallback.id;
}

async function resolveFinalCategoryId(
  requestedSlug: string | undefined,
  aiCategoryName: string,
  fallbackCategoryId: number
): Promise<number> {
  if (requestedSlug) {
    return fallbackCategoryId;
  }

  const candidateSlug = slugify(aiCategoryName);
  if (!candidateSlug) return fallbackCategoryId;

  const [matched] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, candidateSlug));

  return matched ? matched.id : fallbackCategoryId;
}

async function waitForPendingList(canonicalKey: string): Promise<List> {
  const deadline = Date.now() + PENDING_WAIT_TIMEOUT_MS;

  while (Date.now() < deadline) {
    await sleep(PENDING_POLL_INTERVAL_MS);

    const [row] = await db
      .select()
      .from(lists)
      .where(eq(lists.canonicalKey, canonicalKey));

    if (!row) {
      throw new ServiceUnavailableError(
        "List generation state was lost while waiting"
      );
    }

    if (row.status === "ready") {
      return row;
    }

    if (row.status === "failed") {
      throw new ServiceUnavailableError(
        "Concurrent custom list generation failed; please retry"
      );
    }
  }

  throw new ConflictError(
    "This custom list is still being generated; please retry shortly"
  );
}

type CompletionChoice = OpenAI.Chat.Completions.ChatCompletion.Choice;

function parseCompletionJson(
  choice: CompletionChoice | undefined,
  stageLabel: string
): { parsed: unknown; finishReason: string } {
  const finishReason = choice?.finish_reason ?? "unknown";
  const refusal = choice?.message?.refusal;

  if (refusal) {
    throw new Error(`${stageLabel} refused by model: ${refusal}`);
  }

  const rawContent = choice?.message?.content;
  if (!rawContent) {
    throw new Error(
      `${stageLabel} returned empty content (finish_reason=${finishReason})`
    );
  }

  if (finishReason === "length") {
    console.log(
      `[AI]${stageLabel} Truncated due to token limit (finish_reason=length, chars=${rawContent.length})`
    );
  }

  try {
    return {
      parsed: JSON.parse(rawContent) as unknown,
      finishReason,
    };
  } catch (err) {
    if (finishReason === "length") {
      throw new Error(
        `${stageLabel} JSON truncated by token limit (finish_reason=length)`
      );
    }
    const detail = err instanceof Error ? err.message : "parse error";
    throw new Error(`${stageLabel} returned malformed JSON: ${detail}`);
  }
}

function formatRejectedSamples(samples: readonly RejectedCandidateSample[]): string {
  return samples.map((s) => `"${s.name}" (${s.reason})`).join(", ");
}

/**
 * Loads unambiguous exact aliases from list_item_aliases -> list_items so known
 * variants (e.g. "GTA 5" vs "GTA V") are deduplicated conservatively without
 * introducing fuzzy matching.
 */
async function loadKnownAliasMapFromDb(): Promise<ReadonlyMap<string, string>> {
  try {
    const rows = await db
      .select({
        normalizedAlias: listItemAliases.normalizedAlias,
        canonicalNormalizedName: listItems.normalizedName,
      })
      .from(listItemAliases)
      .innerJoin(listItems, eq(listItemAliases.listItemId, listItems.id));

    const targetsByAlias = new Map<string, Set<string>>();
    for (const row of rows) {
      let targets = targetsByAlias.get(row.normalizedAlias);
      if (!targets) {
        targets = new Set<string>();
        targetsByAlias.set(row.normalizedAlias, targets);
      }
      targets.add(row.canonicalNormalizedName);
    }

    const unambiguous = new Map<string, string>();
    for (const [alias, targets] of targetsByAlias.entries()) {
      if (targets.size === 1) {
        unambiguous.set(alias, [...targets][0]!);
      }
    }
    return unambiguous;
  } catch (err) {
    console.log(
      "[AI] Skipping DB alias preload:",
      err instanceof Error ? err.message : String(err)
    );
    return new Map();
  }
}

async function requestInitialCandidates(
  client: OpenAICompletionClient,
  prompt: string,
  suggestedTitle: string
): Promise<{ title: string; category: string; items: string[] }> {
  let lastError = "";

  for (let attempt = 1; attempt <= MAX_INITIAL_GENERATION_ATTEMPTS; attempt++) {
    const maxTokens = attempt === 1 ? INITIAL_MAX_TOKENS : INITIAL_MAX_TOKENS + 2048;
    const temperature = attempt === 1 ? 0.25 : 0.35;

    try {
      const completion = await client.chat.completions.create({
        model: env.openaiModel,
        temperature,
        max_tokens: maxTokens,
        response_format: {
          type: "json_schema",
          json_schema: INITIAL_LIST_JSON_SCHEMA,
        },
        messages: [
          {
            role: "system",
            content: [
              "You generate accurate, well-known Top 100 ranked lists.",
              "Return JSON matching the schema with:",
              "- title: concise Top 100 title",
              "- category: broad category name",
              "- items: 100 relevant items ordered from Rank #1 (most iconic/highest) to Rank #100.",
              "Rules:",
              "- Every item MUST belong strictly to the requested topic.",
              "- Every item MUST be unique—never repeat the same entry, alternate spelling, translation, or duplicate edition.",
              "- Do NOT include rank numbers (like '1. ') inside item names.",
            ].join("\n"),
          },
          {
            role: "user",
            content: `Generate a Top 100 list for: "${prompt}". Suggested title: "${suggestedTitle}".`,
          },
        ],
      });

      const { parsed, finishReason } = parseCompletionJson(
        completion.choices[0],
        "[Initial]"
      );
      const validatedInitial = rawInitialAiResponseSchema.safeParse(parsed);

      if (!validatedInitial.success) {
        const issue = validatedInitial.error.issues[0];
        throw new Error(
          `Initial response schema error: ${issue?.path.join(".") || "root"} - ${
            issue?.message || "invalid payload"
          }`
        );
      }

      if (finishReason === "length") {
        console.log(
          `[AI] Initial generation hit token limit (${validatedInitial.data.items.length} candidates recovered)`
        );
      }

      return validatedInitial.data;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      console.log(
        `[AI] Initial attempt ${attempt}/${MAX_INITIAL_GENERATION_ATTEMPTS} failed: ${lastError}`
      );
    }
  }

  throw new ServiceUnavailableError(
    `Failed to generate initial Top 100 list: ${lastError}`
  );
}

async function iterativelyRepairMissingItems(params: {
  client: OpenAICompletionClient;
  prompt: string;
  category: string;
  accepted: string[];
  seenNormalized: Set<string>;
  knownAliasMap?: ReadonlyMap<string, string>;
  maxRepairAttempts: number;
}): Promise<void> {
  const {
    client,
    prompt,
    category,
    accepted,
    seenNormalized,
    knownAliasMap,
    maxRepairAttempts,
  } = params;

  const domain = detectTopicDomain(prompt, category);
  let consecutiveLowYield = 0;
  let consecutiveZeroYield = 0;
  let hasPivoted = false;

  for (
    let repairAttempt = 1;
    repairAttempt <= maxRepairAttempts && accepted.length < TARGET_LIST_SIZE;
    repairAttempt++
  ) {
    const missingCount = TARGET_LIST_SIZE - accepted.length;
    const plan = computeRepairRequestPlan(missingCount, REPAIR_MAX_PER_CALL);

    const shouldPivotNow = consecutiveLowYield >= 2 && !hasPivoted;
    if (shouldPivotNow) {
      hasPivoted = true;
      console.log(
        `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Progress stalled (${consecutiveLowYield} low-yield calls); pivoting to deep-cut discovery strategy.`
      );
    }

    const strategy = selectRepairStrategy({
      domain,
      repairAttempt,
      isStuck: shouldPivotNow || hasPivoted,
    });
    const temperature = Math.min(
      0.75,
      (hasPivoted ? 0.55 : 0.35) + (repairAttempt - 1) * 0.08
    );

    console.log(
      `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Domain=${domain} | Strategy=${strategy.name} | Missing: ${plan.missingCount} | Requesting: ${plan.requestCount}`
    );

    try {
      const numberedExclusions = accepted
        .map((name, idx) => `${idx + 1}. ${name}`)
        .join("\n");

      const completion = await client.chat.completions.create({
        model: env.openaiModel,
        temperature,
        max_tokens: plan.maxTokens,
        response_format: {
          type: "json_schema",
          json_schema: REPAIR_ITEMS_JSON_SCHEMA,
        },
        messages: [
          {
            role: "system",
            content: [
              "You supply additional unique, relevant items to complete an existing Top 100 list.",
              "Strict exclusion rules:",
              "- Every item MUST belong strictly to the original topic (no unrelated filler).",
              "- NEVER repeat any item already listed in the excluded items.",
              "- NEVER submit alternate spellings, romanizations, translations, remasters, abbreviations, or duplicate editions of any excluded item.",
              "- Do NOT repeat items within your own response.",
              "- Do NOT include rank numbers inside item names.",
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              `Original topic: "${prompt}"`,
              `Discovery angle: ${strategy.angleInstruction}`,
              `Provide ${plan.requestCount} genuinely new, distinct items that fit this topic and are NOT on the excluded list below.`,
              `Excluded items (${accepted.length} already accepted — do NOT include any of these or alternate names for them):`,
              numberedExclusions,
            ].join("\n"),
          },
        ],
      });

      const { parsed } = parseCompletionJson(
        completion.choices[0],
        `[Repair ${repairAttempt}/${maxRepairAttempts}]`
      );
      const parsedRepair = rawRepairAiResponseSchema.safeParse(parsed);
      if (!parsedRepair.success) {
        console.log(
          `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Invalid repair schema; continuing.`
        );
        consecutiveLowYield += 1;
        consecutiveZeroYield += 1;
        continue;
      }

      const receivedCount = parsedRepair.data.items.length;
      const deduped = deduplicateCandidateNames(
        parsedRepair.data.items,
        seenNormalized,
        plan.missingCount,
        knownAliasMap
      );

      accepted.push(...deduped.accepted);

      console.log(
        `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Received: ${receivedCount} | Already excluded: ${deduped.alreadyExcludedSkipped} | Intra-batch duplicates: ${deduped.intraBatchDuplicatesSkipped} | Invalid: ${deduped.invalidSkipped} | New unique: ${deduped.accepted.length}`
      );
      if (deduped.rejectedSamples.length > 0) {
        console.log(
          `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Rejected sample: ${formatRejectedSamples(
            deduped.rejectedSamples
          )}`
        );
      }

      if (accepted.length < TARGET_LIST_SIZE) {
        console.log(
          `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Remaining: ${
            TARGET_LIST_SIZE - accepted.length
          }`
        );
      }

      if (deduped.accepted.length <= 2) {
        consecutiveLowYield += 1;
      } else {
        consecutiveLowYield = 0;
      }

      if (deduped.accepted.length === 0) {
        consecutiveZeroYield += 1;
      } else {
        consecutiveZeroYield = 0;
      }

      if (hasPivoted && consecutiveZeroYield >= 2) {
        console.log(
          `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Stopping early after ${consecutiveZeroYield} zero-yield calls post-pivot.`
        );
        break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(
        `[AI][Repair ${repairAttempt}/${maxRepairAttempts}] Failed: ${msg}`
      );
      consecutiveLowYield += 1;
    }
  }
}

export async function generateListFromOpenAI(
  prompt: string,
  suggestedTitle: string,
  options?: {
    client?: OpenAICompletionClient;
    knownAliasMap?: ReadonlyMap<string, string>;
    maxRepairAttempts?: number;
  }
): Promise<ValidatedAiList> {
  const client: OpenAICompletionClient = options?.client ?? getOpenAIClient();
  const knownAliasMap =
    options?.knownAliasMap ?? (await loadKnownAliasMapFromDb());
  const maxRepairAttempts = options?.maxRepairAttempts ?? MAX_REPAIR_ATTEMPTS;

  const initial = await requestInitialCandidates(client, prompt, suggestedTitle);
  console.log(`[AI] Initial generation: ${initial.items.length} candidates`);

  const deduped = deduplicateCandidateNames(
    initial.items,
    new Set<string>(),
    TARGET_LIST_SIZE,
    knownAliasMap
  );
  const accepted = [...deduped.accepted];
  const seenNormalized = deduped.seenNormalized;

  console.log(
    `[AI] Deduplication: ${accepted.length} unique items | Intra-batch duplicates: ${deduped.intraBatchDuplicatesSkipped} | Invalid: ${deduped.invalidSkipped}`
  );
  if (deduped.rejectedSamples.length > 0) {
    console.log(
      `[AI] Initial rejected sample: ${formatRejectedSamples(
        deduped.rejectedSamples
      )}`
    );
  }

  if (accepted.length < TARGET_LIST_SIZE) {
    await iterativelyRepairMissingItems({
      client,
      prompt,
      category: initial.category,
      accepted,
      seenNormalized,
      knownAliasMap,
      maxRepairAttempts,
    });
  }

  if (accepted.length < TARGET_LIST_SIZE) {
    throw new ServiceUnavailableError(
      `Failed to complete Top 100 list after ${maxRepairAttempts} repair attempts (collected ${accepted.length}/${TARGET_LIST_SIZE} unique items)`
    );
  }

  const validated = buildSequentialRankingPayload({
    title: initial.title,
    category: initial.category,
    acceptedNames: accepted.slice(0, TARGET_LIST_SIZE),
  });

  console.log(
    `[AI] Final validation PASSED: ${validated.items.length} unique items`
  );
  return validated;
}

async function markListFailed(listId: number): Promise<void> {
  await db
    .update(lists)
    .set({ status: "failed" })
    .where(and(eq(lists.id, listId), eq(lists.status, "pending")));
}

async function acquireGenerationLock(params: {
  canonicalKey: string;
  suggestedTitle: string;
  prompt: string;
  categoryId: number;
  userId?: string;
}): Promise<{ kind: "cached"; list: List } | { kind: "locked"; list: List }> {
  const [existing] = await db
    .select()
    .from(lists)
    .where(eq(lists.canonicalKey, params.canonicalKey));

  if (existing) {
    if (existing.status === "ready") {
      return { kind: "cached", list: existing };
    }

    if (existing.status === "pending") {
      const isStale =
        Date.now() - existing.createdAt.getTime() > STALE_PENDING_MS;

      if (!isStale) {
        const completed = await waitForPendingList(params.canonicalKey);
        return { kind: "cached", list: completed };
      }

      // Recover stale pending row so a crashed worker does not block future requests.
      await db
        .update(lists)
        .set({ status: "failed" })
        .where(and(eq(lists.id, existing.id), eq(lists.status, "pending")));
    }

    const [reclaimed] = await db
      .update(lists)
      .set({
        status: "pending",
        generationPrompt: params.prompt,
        categoryId: params.categoryId,
        createdAt: new Date(),
      })
      .where(
        and(
          eq(lists.canonicalKey, params.canonicalKey),
          eq(lists.status, "failed")
        )
      )
      .returning();

    if (reclaimed) {
      return { kind: "locked", list: reclaimed };
    }

    const completed = await waitForPendingList(params.canonicalKey);
    return { kind: "cached", list: completed };
  }

  const baseSlug = slugify(params.suggestedTitle) || "custom-top-100";
  const uniqueSlug = `${baseSlug}-${Date.now().toString(36)}`;

  try {
    const [inserted] = await db
      .insert(lists)
      .values({
        categoryId: params.categoryId,
        title: params.suggestedTitle,
        slug: uniqueSlug,
        type: "ai_generated",
        canonicalKey: params.canonicalKey,
        generationPrompt: params.prompt,
        status: "pending",
        createdBy: params.userId ?? null,
      })
      .returning();

    if (!inserted) {
      throw new Error("Failed to insert pending custom list");
    }

    return { kind: "locked", list: inserted };
  } catch (err) {
    if (getPgErrorCode(err) !== "23505") {
      throw err;
    }

    // Another concurrent request won the insert race on canonical_key.
    const [winner] = await db
      .select()
      .from(lists)
      .where(eq(lists.canonicalKey, params.canonicalKey));

    if (winner?.status === "ready") {
      return { kind: "cached", list: winner };
    }

    const completed = await waitForPendingList(params.canonicalKey);
    return { kind: "cached", list: completed };
  }
}

export async function generateOrGetCustomList(input: {
  prompt: string;
  categorySlug?: string;
  userId?: string;
}): Promise<{ list: List; cached: boolean }> {
  const { canonicalKey, suggestedTitle } = canonicalizePrompt(input.prompt);
  console.log(
    `[AI] Request received | prompt="${input.prompt}" | canonicalKey="${canonicalKey}"`
  );
  const initialCategoryId = await resolveInitialCategoryId(input.categorySlug);

  const lock = await acquireGenerationLock({
    canonicalKey,
    suggestedTitle,
    prompt: input.prompt,
    categoryId: initialCategoryId,
    userId: input.userId,
  });

  if (lock.kind === "cached") {
    console.log(
      `[AI] Cache HIT | listId=${lock.list.id} | title="${lock.list.title}"`
    );
    return { list: lock.list, cached: true };
  }

  const pendingList = lock.list;
  console.log(
    `[AI] Cache MISS | Acquired pending lock listId=${pendingList.id}`
  );

  try {
    const generated = await generateListFromOpenAI(
      input.prompt,
      suggestedTitle
    );
    const finalCategoryId = await resolveFinalCategoryId(
      input.categorySlug,
      generated.category,
      initialCategoryId
    );

    const readyList = await db.transaction(async (tx) => {
      await tx.delete(listItems).where(eq(listItems.listId, pendingList.id));

      await tx.insert(listItems).values(
        generated.items.map((item) => ({
          listId: pendingList.id,
          name: item.name,
          normalizedName: item.normalizedName,
          rank: item.rank,
        }))
      );

      const [updated] = await tx
        .update(lists)
        .set({
          title: generated.title,
          categoryId: finalCategoryId,
          status: "ready",
        })
        .where(eq(lists.id, pendingList.id))
        .returning();

      if (!updated) {
        throw new Error("Failed to finalize generated list");
      }

      return updated;
    });

    console.log(
      `[AI] Stored listId=${readyList.id} ("${readyList.title}") with 100 items in Neon!`
    );
    return { list: readyList, cached: false };
  } catch (err) {
    console.log(
      `[AI] Marking listId=${pendingList.id} as FAILED due to error:`,
      err instanceof Error ? err.message : err
    );
    await markListFailed(pendingList.id);
    throw err;
  }
}
