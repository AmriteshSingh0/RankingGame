import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  gameResults,
  listItems,
  lists,
  type GameAnswerRecord,
} from "../../db/schema/index.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../utils/errors.js";
import { normalizeName } from "../../utils/normalize.js";
import { searchItemRank } from "../search/search.service.js";
import {
  MAX_POINTS_PER_GUESS,
  buildTeamLeaderboard,
  calculateItemGuessScore,
  type TeamLeaderboardEntry,
  type TeamLeaderboardSummary,
} from "./game.scoring.js";

export interface StoredTurnRecord extends GameAnswerRecord {
  turnNumber: number;
  roundNumber: number;
  listId: number;
  listTitle: string;
  teamIndex: number;
  teamName: string;
  guess: string;
  matchedItem: string | null;
  rank: number | null;
  found: boolean;
  pointsAwarded: number;
}

interface TeamSessionState {
  teamIndex: number;
  name: string;
  score: number;
  guessesLeftInRound: number;
  totalGuessesUsed: number;
  hits: number;
  misses: number;
}

interface GuessedBoardItem {
  name: string;
  rank: number;
  teamName: string;
  pointsAwarded: number;
}

interface RoundSessionState {
  roundNumber: number;
  listId: number;
  listTitle: string;
  usedNormalizedItems: Set<string>;
  guessedItems: GuessedBoardItem[];
  completed: boolean;
}

interface ActiveGameSession {
  sessionId: string;
  userId: string | null;
  guessesPerRound: number;
  teams: TeamSessionState[];
  rounds: RoundSessionState[];
  currentRoundIndex: number;
  currentTeamIndex: number;
  turns: StoredTurnRecord[];
  completed: boolean;
  resultId: number | null;
  createdAt: number;
}

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const activeSessions = new Map<string, ActiveGameSession>();

function pruneExpiredSessions(): void {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, session] of activeSessions.entries()) {
    if (session.createdAt < cutoff) {
      activeSessions.delete(id);
    }
  }
}

function serializeSessionState(session: ActiveGameSession) {
  const currentRound = session.rounds[session.currentRoundIndex]!;
  const currentTeam = session.teams[session.currentTeamIndex]!;
  const summary = buildTeamLeaderboard(session.teams);

  return {
    sessionId: session.sessionId,
    completed: session.completed,
    resultId: session.resultId,
    guessesPerRound: session.guessesPerRound,
    totalRounds: session.rounds.length,
    currentRoundIndex: session.currentRoundIndex,
    currentRoundNumber: currentRound.roundNumber,
    currentTeamIndex: session.currentTeamIndex,
    currentTeam: {
      teamIndex: currentTeam.teamIndex,
      name: currentTeam.name,
      score: currentTeam.score,
      guessesLeftInRound: currentTeam.guessesLeftInRound,
    },
    currentRound: {
      roundNumber: currentRound.roundNumber,
      listId: currentRound.listId,
      listTitle: currentRound.listTitle,
      guessedItems: currentRound.guessedItems,
      completed: currentRound.completed,
    },
    teams: session.teams.map((t) => ({ ...t })),
    rounds: session.rounds.map((r) => ({
      roundNumber: r.roundNumber,
      listId: r.listId,
      listTitle: r.listTitle,
      completed: r.completed,
      guessedCount: r.guessedItems.length,
    })),
    turns: session.turns,
    leaderboard: summary.leaderboard,
    winners: summary.winners,
    isTie: summary.isTie,
    maxPointsPerGuess: MAX_POINTS_PER_GUESS,
  };
}

function reconstructLeaderboardFromAnswers(
  answers: GameAnswerRecord[]
): TeamLeaderboardSummary {
  const byTeam = new Map<
    number,
    {
      teamIndex: number;
      name: string;
      score: number;
      hits: number;
      misses: number;
    }
  >();

  for (const entry of answers) {
    if (
      typeof entry.teamIndex !== "number" ||
      typeof entry.teamName !== "string"
    ) {
      continue;
    }

    const existing = byTeam.get(entry.teamIndex) ?? {
      teamIndex: entry.teamIndex,
      name: entry.teamName,
      score: 0,
      hits: 0,
      misses: 0,
    };

    const pts = typeof entry.pointsAwarded === "number" ? entry.pointsAwarded : 0;
    existing.score += pts;
    if (entry.found === true) {
      existing.hits += 1;
    } else {
      existing.misses += 1;
    }

    byTeam.set(entry.teamIndex, existing);
  }

  return buildTeamLeaderboard([...byTeam.values()]);
}

export async function startGameSession(input: {
  teams: string[];
  rounds: Array<{ roundNumber?: number; listId: number }>;
  guessesPerRound: number;
  userId?: string;
}) {
  pruneExpiredSessions();

  const seenTeamNames = new Set<string>();
  for (const teamName of input.teams) {
    const normalized = teamName.trim().toLowerCase();
    if (seenTeamNames.has(normalized)) {
      throw new BadRequestError("Team names must be unique");
    }
    seenTeamNames.add(normalized);
  }

  const uniqueListIds = [...new Set(input.rounds.map((r) => r.listId))];
  const listRows = await db
    .select({
      id: lists.id,
      title: lists.title,
      status: lists.status,
    })
    .from(lists)
    .where(inArray(lists.id, uniqueListIds));

  const listById = new Map(listRows.map((row) => [row.id, row]));

  for (const listId of uniqueListIds) {
    const row = listById.get(listId);
    if (!row) {
      throw new NotFoundError(`List ${listId} not found`);
    }
    if (row.status !== "ready") {
      throw new ConflictError(
        `List ${listId} is "${row.status}" and cannot be played yet`
      );
    }

    const [oneItem] = await db
      .select({ id: listItems.id })
      .from(listItems)
      .where(eq(listItems.listId, listId))
      .limit(1);

    if (!oneItem) {
      throw new ConflictError(`List ${listId} has no ranked items`);
    }
  }

  const sessionId = crypto.randomUUID();
  const session: ActiveGameSession = {
    sessionId,
    userId: input.userId ?? null,
    guessesPerRound: input.guessesPerRound,
    teams: input.teams.map((name, idx) => ({
      teamIndex: idx,
      name: name.trim(),
      score: 0,
      guessesLeftInRound: input.guessesPerRound,
      totalGuessesUsed: 0,
      hits: 0,
      misses: 0,
    })),
    rounds: input.rounds.map((roundInput, idx) => {
      const listRow = listById.get(roundInput.listId)!;
      return {
        roundNumber: idx + 1,
        listId: listRow.id,
        listTitle: listRow.title,
        usedNormalizedItems: new Set<string>(),
        guessedItems: [],
        completed: false,
      };
    }),
    currentRoundIndex: 0,
    currentTeamIndex: 0,
    turns: [],
    completed: false,
    resultId: null,
    createdAt: Date.now(),
  };

  activeSessions.set(sessionId, session);

  return serializeSessionState(session);
}

export async function getGameSessionState(sessionId: string) {
  pruneExpiredSessions();
  const session = activeSessions.get(sessionId);
  if (!session) {
    throw new NotFoundError("Game session not found or expired");
  }
  return serializeSessionState(session);
}

export async function submitTeamGuess(input: {
  sessionId: string;
  guess: string;
}) {
  pruneExpiredSessions();

  const session = activeSessions.get(input.sessionId);
  if (!session) {
    throw new NotFoundError("Game session not found or expired");
  }

  if (session.completed) {
    throw new ConflictError("Game session has already been completed");
  }

  const currentRound = session.rounds[session.currentRoundIndex]!;
  const currentTeam = session.teams[session.currentTeamIndex]!;

  const searchResult = await searchItemRank(currentRound.listId, input.guess);

  // Ambiguous match: show candidates without burning a guess.
  if (!searchResult.found && searchResult.ambiguous) {
    return {
      outcome: "ambiguous" as const,
      turnAdvanced: false,
      message: `Multiple items match "${input.guess}". Pick the exact item below (no guess used).`,
      candidates: searchResult.candidates,
      lastTurn: null,
      state: serializeSessionState(session),
    };
  }

  // Already guessed in this round: block without burning a guess.
  if (searchResult.found) {
    const canonicalItemKey = normalizeName(searchResult.item);
    if (currentRound.usedNormalizedItems.has(canonicalItemKey)) {
      return {
        outcome: "duplicate" as const,
        turnAdvanced: false,
        message: `"${searchResult.item}" was already guessed in Round ${currentRound.roundNumber}. Try another item (no guess used).`,
        candidates: [],
        lastTurn: null,
        state: serializeSessionState(session),
      };
    }
  }

  const evaluation = calculateItemGuessScore(
    searchResult.found ? searchResult.rank : null
  );

  let matchedItem: string | null = null;
  let rank: number | null = null;

  if (searchResult.found) {
    matchedItem = searchResult.item;
    rank = searchResult.rank;
    currentRound.usedNormalizedItems.add(normalizeName(searchResult.item));
    currentRound.guessedItems.push({
      name: searchResult.item,
      rank: searchResult.rank,
      teamName: currentTeam.name,
      pointsAwarded: evaluation.pointsAwarded,
    });
    currentTeam.hits += 1;
  } else {
    currentTeam.misses += 1;
  }

  currentTeam.score += evaluation.pointsAwarded;
  currentTeam.guessesLeftInRound -= 1;
  currentTeam.totalGuessesUsed += 1;

  const turnRecord: StoredTurnRecord = {
    turnNumber: session.turns.length + 1,
    roundNumber: currentRound.roundNumber,
    listId: currentRound.listId,
    listTitle: currentRound.listTitle,
    teamIndex: currentTeam.teamIndex,
    teamName: currentTeam.name,
    guess: input.guess,
    matchedItem,
    rank,
    found: evaluation.found,
    pointsAwarded: evaluation.pointsAwarded,
  };
  session.turns.push(turnRecord);

  // Advance to the next team with guesses left in this round, or next round.
  const teamCount = session.teams.length;
  let nextTeamIndex: number | null = null;
  for (let offset = 1; offset <= teamCount; offset++) {
    const candidateIdx = (session.currentTeamIndex + offset) % teamCount;
    if (session.teams[candidateIdx]!.guessesLeftInRound > 0) {
      nextTeamIndex = candidateIdx;
      break;
    }
  }

  if (nextTeamIndex !== null) {
    session.currentTeamIndex = nextTeamIndex;
  } else {
    currentRound.completed = true;

    if (session.currentRoundIndex + 1 < session.rounds.length) {
      session.currentRoundIndex += 1;
      session.currentTeamIndex = 0;
      for (const team of session.teams) {
        team.guessesLeftInRound = session.guessesPerRound;
      }
    } else {
      session.completed = true;
      const summary = buildTeamLeaderboard(session.teams);

      const [savedResult] = await db
        .insert(gameResults)
        .values({
          userId: session.userId,
          listId: session.rounds[0]!.listId,
          score: summary.winningScore,
          totalQuestions: session.turns.length,
          answers: session.turns,
        })
        .returning();

      session.resultId = savedResult?.id ?? null;
    }
  }

  return {
    outcome: evaluation.found ? ("hit" as const) : ("miss" as const),
    turnAdvanced: true,
    message: evaluation.found
      ? `${currentTeam.name} found "${matchedItem}" at Rank #${rank} (+${evaluation.pointsAwarded} pts)!`
      : `${currentTeam.name} guessed "${input.guess}" — not on this Top 100 list (0 pts).`,
    candidates: [],
    lastTurn: turnRecord,
    state: serializeSessionState(session),
  };
}

export async function getGameResultById(id: number) {
  const [row] = await db
    .select({
      id: gameResults.id,
      userId: gameResults.userId,
      listId: gameResults.listId,
      listTitle: lists.title,
      listSlug: lists.slug,
      score: gameResults.score,
      totalQuestions: gameResults.totalQuestions,
      answers: gameResults.answers,
      createdAt: gameResults.createdAt,
    })
    .from(gameResults)
    .innerJoin(lists, eq(gameResults.listId, lists.id))
    .where(eq(gameResults.id, id));

  if (!row) {
    throw new NotFoundError(`Game result ${id} not found`);
  }

  const summary = reconstructLeaderboardFromAnswers(row.answers);

  return {
    ...row,
    leaderboard: summary.leaderboard,
    winners: summary.winners,
    isTie: summary.isTie,
    maxScore: row.totalQuestions * MAX_POINTS_PER_GUESS,
  };
}

export async function getGameHistory(filters: {
  userId?: string;
  listId?: number;
  limit: number;
}) {
  const conditions = [];
  if (filters.userId) {
    conditions.push(eq(gameResults.userId, filters.userId));
  }
  if (filters.listId) {
    conditions.push(eq(gameResults.listId, filters.listId));
  }

  const baseQuery = db
    .select({
      id: gameResults.id,
      userId: gameResults.userId,
      listId: gameResults.listId,
      listTitle: lists.title,
      listSlug: lists.slug,
      score: gameResults.score,
      totalQuestions: gameResults.totalQuestions,
      answers: gameResults.answers,
      createdAt: gameResults.createdAt,
    })
    .from(gameResults)
    .innerJoin(lists, eq(gameResults.listId, lists.id));

  const rows = await (conditions.length > 0
    ? baseQuery.where(and(...conditions))
    : baseQuery
  )
    .orderBy(desc(gameResults.createdAt))
    .limit(filters.limit);

  return rows.map((row) => {
    const summary = reconstructLeaderboardFromAnswers(row.answers);
    const roundTitles = [
      ...new Set(
        row.answers
          .map((a) => (typeof a.listTitle === "string" ? a.listTitle : null))
          .filter((t): t is string => t !== null)
      ),
    ];

    return {
      id: row.id,
      userId: row.userId,
      listId: row.listId,
      listTitle: row.listTitle,
      roundTitles: roundTitles.length > 0 ? roundTitles : [row.listTitle],
      score: row.score,
      totalQuestions: row.totalQuestions,
      teamCount: summary.leaderboard.length,
      winners: summary.winners.map((w: TeamLeaderboardEntry) => ({
        name: w.name,
        score: w.score,
      })),
      isTie: summary.isTie,
      createdAt: row.createdAt,
    };
  });
}
