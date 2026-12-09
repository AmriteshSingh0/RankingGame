import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSequentialRankingPayload,
  deduplicateCandidateNames,
  validateAiRankingPayload,
} from "../modules/ai/ai.validation.js";

function buildValidPayload() {
  return {
    title: "Top 100 Most Powerful Sports Cars",
    category: "Sports Cars",
    items: Array.from({ length: 100 }, (_, i) => ({
      rank: i + 1,
      name: `Sports Car Model ${i + 1}`,
    })),
  };
}

test("validateAiRankingPayload accepts valid 100-item ranking", () => {
  const payload = buildValidPayload();
  const validated = validateAiRankingPayload(payload);
  assert.equal(validated.items.length, 100);
  assert.equal(validated.items[0]?.rank, 1);
  assert.equal(validated.items[99]?.rank, 100);
});

test("validateAiRankingPayload rejects fewer than 100 items", () => {
  const payload = buildValidPayload();
  payload.items.pop();
  assert.throws(() => validateAiRankingPayload(payload), /100/);
});

test("validateAiRankingPayload rejects duplicate ranks", () => {
  const payload = buildValidPayload();
  payload.items[99] = { rank: 99, name: "Duplicate Rank Car" };
  assert.throws(() => validateAiRankingPayload(payload), /consecutive ranks/);
});

test("validateAiRankingPayload rejects duplicate normalized names", () => {
  const payload = buildValidPayload();
  payload.items[50] = { rank: 51, name: "  sports car model 1  " };
  assert.throws(
    () => validateAiRankingPayload(payload),
    /Duplicate normalized item/
  );
});

test("validateAiRankingPayload accepts numeric string ranks from AI output", () => {
  const payload = buildValidPayload();
  (payload.items as Array<{ rank: number | string; name: string }>)[25] = {
    rank: "26",
    name: "Sports Car Model 26",
  };
  const validated = validateAiRankingPayload(payload);
  assert.equal(validated.items[25]?.rank, 26);
});

test("deduplicateCandidateNames preserves order, removes normalized duplicates, and keeps all unique items below 60", () => {
  const candidates = [
    "Sholay",
    "  sholay ",
    "Pelé",
    "Pele",
    "",
    "   ",
    ...Array.from({ length: 40 }, (_, i) => `Unique Movie ${i + 1}`),
  ];

  const result = deduplicateCandidateNames(candidates);
  assert.equal(result.accepted.length, 42);
  assert.equal(result.accepted[0], "Sholay");
  assert.equal(result.accepted[1], "Pelé");
  assert.equal(result.accepted[2], "Unique Movie 1");
  assert.equal(result.duplicatesSkipped, 2);
  assert.equal(result.invalidSkipped, 2);
});

test("deduplicateCandidateNames supports iterative repair accumulation up to 100", () => {
  const initialCandidates = Array.from(
    { length: 67 },
    (_, i) => `Movie ${i + 1}`
  );
  const initial = deduplicateCandidateNames(initialCandidates);
  const accepted = [...initial.accepted];

  // Repair pass 1 includes duplicates from initial batch plus 25 new items
  const repair1 = deduplicateCandidateNames(
    [
      "movie 1",
      "Movie 67",
      ...Array.from({ length: 25 }, (_, i) => `Movie ${68 + i}`),
    ],
    initial.seenNormalized,
    100 - accepted.length
  );
  accepted.push(...repair1.accepted);
  assert.equal(accepted.length, 92);

  // Repair pass 2 supplies 10 candidates; should stop cleanly at exactly 100
  const repair2 = deduplicateCandidateNames(
    [
      "Movie 70",
      ...Array.from({ length: 10 }, (_, i) => `Movie ${93 + i}`),
    ],
    initial.seenNormalized,
    100 - accepted.length
  );
  accepted.push(...repair2.accepted);
  assert.equal(accepted.length, 100);

  const validated = buildSequentialRankingPayload({
    title: "Top 100 Movies",
    category: "Movies",
    acceptedNames: accepted,
  });
  assert.equal(validated.items.length, 100);
  assert.equal(validated.items[0]?.rank, 1);
  assert.equal(validated.items[99]?.rank, 100);
  assert.equal(validated.items[99]?.name, "Movie 100");
});

test("buildSequentialRankingPayload rejects incomplete lists", () => {
  assert.throws(
    () =>
      buildSequentialRankingPayload({
        title: "Top 100 Movies",
        category: "Movies",
        acceptedNames: ["Only One Movie"],
      }),
    /Expected exactly 100/
  );
});
