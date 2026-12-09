import assert from "node:assert/strict";
import test from "node:test";
import { canonicalizePrompt } from "../utils/canonicalize.js";
import { normalizeName, slugify } from "../utils/normalize.js";

test("normalizeName handles casing, whitespace, and Unicode consistently", () => {
  assert.equal(normalizeName("  GTA V  "), "gta v");
  assert.equal(normalizeName("GTA 5"), "gta 5");
  assert.notEqual(normalizeName("GTA V"), normalizeName("GTA 5"));
  assert.equal(normalizeName("Porsche   911\tGT3 RS"), "porsche 911 gt3 rs");
  assert.equal(normalizeName("Pelé"), "pele");
  assert.equal(normalizeName("Gerd Müller"), "gerd muller");
});

test("slugify creates URL-safe slugs", () => {
  assert.equal(slugify("Top 100 Sports Cars!"), "top-100-sports-cars");
  assert.equal(slugify("Pelé & Maradona"), "pele-maradona");
});

test("canonicalizePrompt produces identical keys for differently worded identical requests", () => {
  const a = canonicalizePrompt(
    "Generate a Top 100 list of the most powerful sports cars."
  );
  const b = canonicalizePrompt("Top 100 most powerful sports cars");
  const c = canonicalizePrompt("Please give me a ranking of most powerful sports cars!");

  assert.equal(a.canonicalKey, "ai:most-powerful-sports-cars");
  assert.equal(b.canonicalKey, a.canonicalKey);
  assert.equal(c.canonicalKey, a.canonicalKey);

  const different = canonicalizePrompt("Top 100 most expensive sports cars");
  assert.notEqual(different.canonicalKey, a.canonicalKey);
});
