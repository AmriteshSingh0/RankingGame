import { normalizeName, slugify } from "./normalize.js";

const FILLER_PREFIX_PATTERNS = [
  /^(please\s+)?(generate|create|make|build|give\s+me|show\s+me|find|list|rank)\s+/i,
  /^(a|an|the)\s+/i,
  /^(top\s*100|top\s*hundred|best\s*100)\s+/i,
  /^(ranking|list)\s+(of\s+)?/i,
  /^(the)\s+/i,
];

const SYNONYM_WORDS: Record<string, string> = {
  greatest: "best",
  finest: "best",
  tall: "tallest",
  highest: "tallest",
  priciest: "most expensive",
  costliest: "most expensive",
};

export interface CanonicalPromptResult {
  canonicalKey: string;
  normalizedTopic: string;
  suggestedTitle: string;
}

/**
 * Converts varied user prompts for the same Top 100 list into a stable
 * canonical key so duplicate AI calls are avoided.
 */
export function canonicalizePrompt(prompt: string): CanonicalPromptResult {
  let cleaned = normalizeName(prompt).replace(/[^a-z0-9\s]/g, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  // Repeatedly strip common request boilerplate at the beginning of prompts.
  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of FILLER_PREFIX_PATTERNS) {
      const next = cleaned.replace(pattern, "").trim();
      if (next !== cleaned) {
        cleaned = next;
        changed = true;
      }
    }
  }

  cleaned = cleaned
    .replace(/\btop\s+100\b/g, "")
    .replace(/\b100\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const normalizedTokens = cleaned
    .split(" ")
    .filter(Boolean)
    .map((token) => SYNONYM_WORDS[token] ?? token);

  const normalizedTopic = normalizedTokens.join(" ").trim() || normalizeName(prompt);
  const slugTopic = slugify(normalizedTopic) || "custom-list";

  const titleCase = normalizedTopic
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    canonicalKey: `ai:${slugTopic}`,
    normalizedTopic,
    suggestedTitle: `Top 100 ${titleCase}`,
  };
}
