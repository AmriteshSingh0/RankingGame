export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  listCount: number;
}

export interface RankingListSummary {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  title: string;
  slug: string;
  type: 'predefined' | 'ai_generated';
  status: 'pending' | 'ready' | 'failed';
  generationPrompt: string | null;
  createdAt: string;
}

export interface ListItemEntry {
  id: number;
  listId: number;
  name: string;
  rank: number;
}

export type SearchResult =
  | {
      found: true;
      matchType: 'exact' | 'alias';
      item: string;
      rank: number;
      listId: number;
    }
  | {
      found: false;
      ambiguous: boolean;
      candidates: Array<{ name: string }>;
      listId: number;
    };

export interface GenerateListResponse {
  list: {
    id: number;
    categoryId: number;
    title: string;
    slug: string;
    type: 'predefined' | 'ai_generated';
    canonicalKey: string | null;
    generationPrompt: string | null;
    status: 'pending' | 'ready' | 'failed';
    createdAt: string;
  };
  cached: boolean;
}

export interface TeamSessionState {
  teamIndex: number;
  name: string;
  score: number;
  guessesLeftInRound: number;
  totalGuessesUsed: number;
  hits: number;
  misses: number;
}

export interface TeamLeaderboardEntry {
  teamIndex: number;
  name: string;
  score: number;
  hits: number;
  misses: number;
  place: number;
  isWinner: boolean;
}

export interface GuessedBoardItem {
  name: string;
  rank: number;
  teamName: string;
  pointsAwarded: number;
}

export interface RoundSummaryState {
  roundNumber: number;
  listId: number;
  listTitle: string;
  completed: boolean;
  guessedCount: number;
}

export interface TurnRecord {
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

export interface GameSessionState {
  sessionId: string;
  completed: boolean;
  resultId: number | null;
  guessesPerRound: number;
  totalRounds: number;
  currentRoundIndex: number;
  currentRoundNumber: number;
  currentTeamIndex: number;
  currentTeam: {
    teamIndex: number;
    name: string;
    score: number;
    guessesLeftInRound: number;
  };
  currentRound: {
    roundNumber: number;
    listId: number;
    listTitle: string;
    guessedItems: GuessedBoardItem[];
    completed: boolean;
  };
  teams: TeamSessionState[];
  rounds: RoundSummaryState[];
  turns: TurnRecord[];
  leaderboard: TeamLeaderboardEntry[];
  winners: TeamLeaderboardEntry[];
  isTie: boolean;
  maxPointsPerGuess: number;
}

export interface SubmitGuessResponse {
  outcome: 'hit' | 'miss' | 'ambiguous' | 'duplicate';
  turnAdvanced: boolean;
  message: string;
  candidates: Array<{ name: string }>;
  lastTurn: TurnRecord | null;
  state: GameSessionState;
}

export interface GameResultDetail {
  id: number;
  userId: string | null;
  listId: number;
  listTitle: string;
  listSlug: string;
  score: number;
  totalQuestions: number;
  answers: TurnRecord[];
  leaderboard: TeamLeaderboardEntry[];
  winners: TeamLeaderboardEntry[];
  isTie: boolean;
  maxScore: number;
  createdAt: string;
}

export interface GameHistorySummary {
  id: number;
  userId: string | null;
  listId: number;
  listTitle: string;
  roundTitles: string[];
  score: number;
  totalQuestions: number;
  teamCount: number;
  winners: Array<{ name: string; score: number }>;
  isTie: boolean;
  createdAt: string;
}
