export interface ItemGuessEvaluation {
  found: boolean;
  pointsAwarded: number;
}

export interface TeamScoreInput {
  teamIndex: number;
  name: string;
  score: number;
  hits: number;
  misses: number;
}

export interface TeamLeaderboardEntry extends TeamScoreInput {
  place: number;
  isWinner: boolean;
}

export interface TeamLeaderboardSummary {
  leaderboard: TeamLeaderboardEntry[];
  winners: TeamLeaderboardEntry[];
  isTie: boolean;
  winningScore: number;
}

export const MAX_POINTS_PER_GUESS = 100;

/**
 * Obscurity / Exact Rank scoring:
 * - Item found at rank 1..100 => pointsAwarded = rank (#100 = 100 pts, #1 = 1 pt)
 * - Item not on the list => 0 pts
 */
export function calculateItemGuessScore(
  rank: number | null
): ItemGuessEvaluation {
  if (rank === null) {
    return {
      found: false,
      pointsAwarded: 0,
    };
  }

  return {
    found: true,
    pointsAwarded: rank,
  };
}

export function buildTeamLeaderboard(
  teams: TeamScoreInput[]
): TeamLeaderboardSummary {
  const sorted = [...teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.teamIndex - b.teamIndex;
  });

  const topScore = sorted[0]?.score ?? 0;
  let currentPlace = 1;

  const leaderboard: TeamLeaderboardEntry[] = sorted.map((team, idx) => {
    if (idx > 0 && team.score < sorted[idx - 1]!.score) {
      currentPlace = idx + 1;
    }

    return {
      ...team,
      place: currentPlace,
      isWinner: team.score === topScore,
    };
  });

  const winners = leaderboard.filter((entry) => entry.isWinner);

  return {
    leaderboard,
    winners,
    isTie: winners.length > 1,
    winningScore: topScore,
  };
}
