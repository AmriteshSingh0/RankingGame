import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTeamLeaderboard,
  calculateItemGuessScore,
} from "../modules/game/game.scoring.js";

test("calculateItemGuessScore awards rank as points (#100 = 100, #1 = 1, miss = 0)", () => {
  assert.deepEqual(calculateItemGuessScore(100), {
    found: true,
    pointsAwarded: 100,
  });
  assert.deepEqual(calculateItemGuessScore(1), {
    found: true,
    pointsAwarded: 1,
  });
  assert.deepEqual(calculateItemGuessScore(null), {
    found: false,
    pointsAwarded: 0,
  });
});

test("buildTeamLeaderboard ranks teams descending and detects ties", () => {
  const summary = buildTeamLeaderboard([
    { teamIndex: 0, name: "Alpha", score: 50, hits: 1, misses: 1 },
    { teamIndex: 1, name: "Beta", score: 120, hits: 2, misses: 0 },
    { teamIndex: 2, name: "Gamma", score: 120, hits: 2, misses: 0 },
  ]);

  assert.equal(summary.isTie, true);
  assert.equal(summary.winningScore, 120);
  assert.equal(summary.winners.length, 2);
  assert.equal(summary.leaderboard[0]?.place, 1);
  assert.equal(summary.leaderboard[1]?.place, 1);
  assert.equal(summary.leaderboard[2]?.place, 3);
});
