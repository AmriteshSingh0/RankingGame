import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db, pool } from "../db/index.js";
import { gameResults } from "../db/schema/index.js";
import * as categoriesService from "../modules/categories/categories.service.js";
import * as gameService from "../modules/game/game.service.js";
import * as listsService from "../modules/lists/lists.service.js";
import * as searchService from "../modules/search/search.service.js";

async function verifyBackend() {
  console.log("1. Checking categories and GET /api/lists...");
  const categories = await categoriesService.getAllCategories();
  assert.ok(categories.length >= 4, "Expected at least 4 seeded categories");

  const allLists = await listsService.getAllReadyLists();
  assert.ok(allLists.length >= 4, "Expected at least 4 seeded ready lists");

  const gamesList = allLists.find((l) => l.slug === "top-100-open-world-games");
  const carsList = allLists.find((l) => l.slug === "top-100-sports-cars");
  assert.ok(gamesList, "Expected Top 100 Open World Games list");
  assert.ok(carsList, "Expected Top 100 Sports Cars list");

  console.log("2. Checking exact, alias, and ambiguous search...");
  const exactRes = await searchService.searchItemRank(gamesList.id, "  GTA V ");
  assert.equal(exactRes.found, true);
  assert.equal(exactRes.rank, 1);

  const aliasRes = await searchService.searchItemRank(gamesList.id, "GTA 5");
  assert.equal(aliasRes.found, true);
  assert.equal(aliasRes.matchType, "alias");
  assert.equal(aliasRes.rank, 1);

  const ambiguousRes = await searchService.searchItemRank(gamesList.id, "Fallout");
  assert.equal(ambiguousRes.found, false);
  assert.equal(ambiguousRes.ambiguous, true);
  assert.ok(ambiguousRes.candidates.length >= 2);

  console.log("3. Checking multi-team, multi-round pass-and-play game...");
  const started = await gameService.startGameSession({
    teams: ["Team Alpha", "Team Beta"],
    rounds: [{ listId: gamesList.id }, { listId: carsList.id }],
    guessesPerRound: 1,
    userId: "verify-script-user",
  });
  assert.equal(started.teams.length, 2);
  assert.equal(started.totalRounds, 2);
  assert.equal(started.currentTeam.name, "Team Alpha");

  // Ambiguous guess must not consume a guess or advance the turn.
  const ambiguousTurn = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "Fallout",
  });
  assert.equal(ambiguousTurn.outcome, "ambiguous");
  assert.equal(ambiguousTurn.turnAdvanced, false);
  assert.equal(ambiguousTurn.state.currentTeam.name, "Team Alpha");
  assert.equal(ambiguousTurn.state.currentTeam.guessesLeftInRound, 1);

  // Round 1, Team Alpha guesses an obscure item (#100 inFAMOUS Second Son = 100 pts).
  const r1t1 = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "inFAMOUS Second Son",
  });
  assert.equal(r1t1.outcome, "hit");
  assert.equal(r1t1.turnAdvanced, true);
  assert.equal(r1t1.lastTurn?.pointsAwarded, 100);
  assert.equal(r1t1.state.currentTeam.name, "Team Beta");

  // Duplicate guess in Round 1 must not consume Team Beta's guess.
  const dupTurn = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "inFAMOUS Second Son",
  });
  assert.equal(dupTurn.outcome, "duplicate");
  assert.equal(dupTurn.turnAdvanced, false);
  assert.equal(dupTurn.state.currentTeam.name, "Team Beta");
  assert.equal(dupTurn.state.currentTeam.guessesLeftInRound, 1);

  // Round 1, Team Beta guesses GTA 5 (#1 = 1 pt) -> advances to Round 2!
  const r1t2 = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "GTA 5",
  });
  assert.equal(r1t2.outcome, "hit");
  assert.equal(r1t2.lastTurn?.pointsAwarded, 1);
  assert.equal(r1t2.state.currentRoundNumber, 2);
  assert.equal(r1t2.state.currentTeam.name, "Team Alpha");
  assert.equal(r1t2.state.currentTeam.guessesLeftInRound, 1);

  // Round 2, Team Alpha misses.
  const r2t1 = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "Definitely Not A Real Car 9999",
  });
  assert.equal(r2t1.outcome, "miss");
  assert.equal(r2t1.lastTurn?.pointsAwarded, 0);
  assert.equal(r2t1.state.currentTeam.name, "Team Beta");

  // Round 2, Team Beta hits Porsche 911 GT3 RS (#1 = 1 pt) -> completes game!
  const r2t2 = await gameService.submitTeamGuess({
    sessionId: started.sessionId,
    guess: "911 GT3 RS",
  });
  assert.equal(r2t2.state.completed, true);
  assert.ok(r2t2.state.resultId, "Expected persisted game result ID");
  assert.equal(r2t2.state.winners[0]?.name, "Team Alpha");
  assert.equal(r2t2.state.winners[0]?.score, 100);

  const fetchedResult = await gameService.getGameResultById(r2t2.state.resultId);
  assert.equal(fetchedResult.leaderboard.length, 2);
  assert.equal(fetchedResult.winners[0]?.name, "Team Alpha");

  const history = await gameService.getGameHistory({
    userId: "verify-script-user",
    limit: 5,
  });
  assert.ok(history.some((h) => h.id === r2t2.state.resultId));

  await db.delete(gameResults).where(eq(gameResults.id, r2t2.state.resultId));

  console.log("\nBackend end-to-end verification PASSED!");
}

verifyBackend()
  .catch((err) => {
    console.error("Backend verification FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
