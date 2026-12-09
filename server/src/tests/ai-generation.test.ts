import assert from "node:assert/strict";
import test from "node:test";
import {
  generateListFromOpenAI,
  type OpenAICompletionClient,
} from "../modules/ai/ai.service.js";
import {
  computeRepairRequestPlan,
  detectTopicDomain,
  selectRepairStrategy,
} from "../modules/ai/ai.strategies.js";
import { deduplicateCandidateNames } from "../modules/ai/ai.validation.js";
import { ServiceUnavailableError } from "../utils/errors.js";

type MockCompletionSpec =
  | { kind: "json"; payload: unknown; finishReason?: string }
  | { kind: "raw"; content: string; finishReason?: string };

function createMockOpenAIClient(
  responses: MockCompletionSpec[]
): { client: OpenAICompletionClient; recordedPrompts: string[] } {
  let index = 0;
  const recordedPrompts: string[] = [];

  const client = {
    chat: {
      completions: {
        create: async (params: {
          messages: Array<{ role: string; content: string }>;
        }) => {
          const userMsg =
            params.messages.find((m) => m.role === "user")?.content ?? "";
          recordedPrompts.push(userMsg);

          const spec = responses[index++];
          if (!spec) {
            throw new Error(`Unexpected extra OpenAI call #${index}`);
          }

          const content =
            spec.kind === "json" ? JSON.stringify(spec.payload) : spec.content;

          return {
            choices: [
              {
                index: 0,
                finish_reason: spec.finishReason ?? "stop",
                message: {
                  role: "assistant",
                  content,
                  refusal: null,
                },
              },
            ],
          };
        },
      },
    },
  } as unknown as OpenAICompletionClient;

  return { client, recordedPrompts };
}

test("Topic domain detection isolates film strategies from video games and clothing brands", () => {
  assert.equal(detectTopicDomain("top 100 bollywood movies"), "film_tv");
  assert.equal(detectTopicDomain("best open world video games"), "video_games");
  assert.equal(detectTopicDomain("top luxury clothing brands"), "products_vehicles");

  const filmStrat = selectRepairStrategy({
    domain: "film_tv",
    repairAttempt: 1,
    isStuck: false,
  });
  const gameStrat = selectRepairStrategy({
    domain: "video_games",
    repairAttempt: 1,
    isStuck: false,
  });
  assert.equal(filmStrat.name, "classic-era");
  assert.equal(gameStrat.name, "retro-classics");
});

test("computeRepairRequestPlan scales buffer adaptively with missing count", () => {
  assert.equal(computeRepairRequestPlan(10).requestCount, 15);
  assert.equal(computeRepairRequestPlan(30).requestCount, 38);
  assert.equal(computeRepairRequestPlan(50).requestCount, 63);
  assert.equal(computeRepairRequestPlan(80).requestCount, 65);
});

test("100 candidates with 40 duplicates (60 unique) completes via repair and preserves order", async () => {
  const unique60 = Array.from({ length: 60 }, (_, i) => `Bollywood Film ${i + 1}`);
  const dup40 = Array.from({ length: 40 }, (_, i) => `bollywood film ${i + 1}`);
  const next45 = Array.from({ length: 45 }, (_, i) => `Bollywood Film ${61 + i}`);

  const { client, recordedPrompts } = createMockOpenAIClient([
    {
      kind: "json",
      payload: {
        title: "Top 100 Bollywood Movies",
        category: "Movies",
        items: [...unique60, ...dup40],
      },
    },
    {
      kind: "json",
      payload: {
        items: next45,
      },
    },
  ]);

  const result = await generateListFromOpenAI(
    "top 100 bollywood movies",
    "Top 100 Bollywood Movies",
    { client, knownAliasMap: new Map() }
  );

  assert.equal(result.items.length, 100);
  assert.equal(result.items[0]?.name, "Bollywood Film 1");
  assert.equal(result.items[0]?.rank, 1);
  assert.equal(result.items[59]?.name, "Bollywood Film 60");
  assert.equal(result.items[99]?.name, "Bollywood Film 100");
  assert.equal(result.items[99]?.rank, 100);
  assert.equal(recordedPrompts.length, 2);
  assert.match(recordedPrompts[1]!, /1\. Bollywood Film 1/);
});

test("100 candidates with 70 duplicates (30 unique) preserves all 30 and completes across multiple repair calls", async () => {
  const unique30 = Array.from({ length: 30 }, (_, i) => `Movie ${i + 1}`);
  const dup70 = Array.from({ length: 70 }, (_, i) => `movie ${(i % 30) + 1}`);

  const { client } = createMockOpenAIClient([
    {
      kind: "json",
      payload: {
        title: "Top 100 Movies",
        category: "Movies",
        items: [...unique30, ...dup70],
      },
    },
    // Repair 1: missing 70, returns 40 new items -> 70 total
    {
      kind: "json",
      payload: {
        items: Array.from({ length: 40 }, (_, i) => `Movie ${31 + i}`),
      },
    },
    // Repair 2: missing 30, returns 35 items -> reaches 100
    {
      kind: "json",
      payload: {
        items: Array.from({ length: 35 }, (_, i) => `Movie ${71 + i}`),
      },
    },
  ]);

  const result = await generateListFromOpenAI(
    "top 100 movies",
    "Top 100 Movies",
    { client, knownAliasMap: new Map() }
  );

  assert.equal(result.items.length, 100);
  assert.equal(result.items[0]?.name, "Movie 1");
  assert.equal(result.items[29]?.name, "Movie 30");
  assert.equal(result.items[99]?.name, "Movie 100");
});

test("Repair responses with fewer items than requested still accumulate across iterations", async () => {
  const initial85 = Array.from({ length: 85 }, (_, i) => `Item ${i + 1}`);
  const { client } = createMockOpenAIClient([
    {
      kind: "json",
      payload: { title: "Top 100 Items", category: "General", items: initial85 },
    },
    // Missing 15 (requests 20), returns only 6
    {
      kind: "json",
      payload: { items: Array.from({ length: 6 }, (_, i) => `Item ${86 + i}`) },
    },
    // Missing 9 (requests 14), returns only 5
    {
      kind: "json",
      payload: { items: Array.from({ length: 5 }, (_, i) => `Item ${92 + i}`) },
    },
    // Missing 4 (requests 9), returns 4
    {
      kind: "json",
      payload: { items: Array.from({ length: 4 }, (_, i) => `Item ${97 + i}`) },
    },
  ]);

  const result = await generateListFromOpenAI("top 100 items", "Top 100 Items", {
    client,
    knownAliasMap: new Map(),
  });

  assert.equal(result.items.length, 100);
  assert.equal(result.items[99]?.name, "Item 100");
});

test("Repair responses containing alternate spellings and known aliases are deduplicated conservatively", () => {
  const knownAliases = new Map<string, string>([["gta 5", "gta v"]]);
  const initial = deduplicateCandidateNames(
    ["GTA V", "Pelé", "Fallout 3", "Don"],
    new Set<string>(),
    100,
    knownAliases
  );
  assert.equal(initial.accepted.length, 4);

  const repair = deduplicateCandidateNames(
    ["GTA 5", "Pele", "  pele  ", "Fallout 4", "Don 2"],
    initial.seenNormalized,
    96,
    knownAliases
  );

  // "GTA 5" -> already_excluded via knownAliases; "Pele" -> already_excluded; "pele" -> intra_batch_duplicate
  // "Fallout 4" and "Don 2" MUST remain distinct!
  assert.deepEqual(repair.accepted, ["Fallout 4", "Don 2"]);
  assert.equal(repair.alreadyExcludedSkipped, 2);
  assert.equal(repair.intraBatchDuplicatesSkipped, 1);
});

test("Repair responses with malformed JSON and length truncation recover within retry budget", async () => {
  const initial90 = Array.from({ length: 90 }, (_, i) => `Game ${i + 1}`);
  const { client } = createMockOpenAIClient([
    {
      kind: "json",
      payload: { title: "Top 100 Games", category: "Video Games", items: initial90 },
    },
    // Repair 1: truncated malformed JSON
    {
      kind: "raw",
      content: '{"items": ["Game 91", "Game 92"',
      finishReason: "length",
    },
    // Repair 2: malformed JSON
    {
      kind: "raw",
      content: "not-json-at-all",
      finishReason: "stop",
    },
    // Repair 3: succeeds with remaining 10
    {
      kind: "json",
      payload: { items: Array.from({ length: 10 }, (_, i) => `Game ${91 + i}`) },
    },
  ]);

  const result = await generateListFromOpenAI("top 100 games", "Top 100 Games", {
    client,
    knownAliasMap: new Map(),
    maxRepairAttempts: 4,
  });

  assert.equal(result.items.length, 100);
  assert.equal(result.items[99]?.name, "Game 100");
});

test("Repair responses containing only duplicates trigger pivot and fail gracefully when budget is exhausted", async () => {
  const initial50 = Array.from({ length: 50 }, (_, i) => `Brand ${i + 1}`);
  const onlyDuplicates = Array.from({ length: 30 }, (_, i) => `Brand ${i + 1}`);

  const { client, recordedPrompts } = createMockOpenAIClient([
    {
      kind: "json",
      payload: {
        title: "Top 100 Clothing Brands",
        category: "Fashion",
        items: initial50,
      },
    },
    { kind: "json", payload: { items: onlyDuplicates } },
    { kind: "json", payload: { items: onlyDuplicates } },
    { kind: "json", payload: { items: onlyDuplicates } },
    { kind: "json", payload: { items: onlyDuplicates } },
    { kind: "json", payload: { items: onlyDuplicates } },
  ]);

  await assert.rejects(
    () =>
      generateListFromOpenAI(
        "top 100 clothing brands",
        "Top 100 Clothing Brands",
        {
          client,
          knownAliasMap: new Map(),
          maxRepairAttempts: 5,
        }
      ),
    (err: unknown) =>
      err instanceof ServiceUnavailableError &&
      /Failed to complete Top 100 list/.test(err.message)
  );

  // Should have stopped early after 2 consecutive zero-yield calls post-pivot (1 initial + 4 repair calls = 5 total, < 6)
  assert.ok(
    recordedPrompts.length <= 5,
    `Expected early stop <= 5 calls, got ${recordedPrompts.length}`
  );
  // Pivot prompt on call #4 (repair #3) should mention deeper-cut/lesser-known specialist lines
  assert.match(recordedPrompts[3]!, /Pivot to/i);
});
