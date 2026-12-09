import type {
  CategoryItem,
  GameHistorySummary,
  GameResultDetail,
  GameSessionState,
  GenerateListResponse,
  ListItemEntry,
  RankingListSummary,
  SearchResult,
  SubmitGuessResponse,
} from '../types/game';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

interface ApiFailure {
  success: false;
  error?: {
    code?: string;
    message?: string;
  };
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiFailure
    | null;

  if (!response.ok || !payload || !payload.success) {
    const message =
      payload && !payload.success && payload.error?.message
        ? payload.error.message
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload.data;
}

export function fetchCategories(): Promise<CategoryItem[]> {
  return apiRequest<CategoryItem[]>('/api/categories');
}

export function fetchLists(): Promise<RankingListSummary[]> {
  return apiRequest<RankingListSummary[]>('/api/lists');
}

export function fetchListItems(
  listId: number
): Promise<{ listId: number; title: string; items: ListItemEntry[] }> {
  return apiRequest(`/api/lists/${listId}/items`);
}

export function searchListRank(
  listId: number,
  query: string
): Promise<SearchResult> {
  return apiRequest<SearchResult>(
    `/api/lists/${listId}/search?q=${encodeURIComponent(query)}`
  );
}

export function generateCustomList(input: {
  prompt: string;
  categorySlug?: string;
}): Promise<GenerateListResponse> {
  return apiRequest<GenerateListResponse>('/api/lists/generate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function startGame(input: {
  teams: string[];
  rounds: Array<{ roundNumber: number; listId: number }>;
  guessesPerRound: number;
}): Promise<GameSessionState> {
  return apiRequest<GameSessionState>('/api/game/start', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function submitGuess(input: {
  sessionId: string;
  guess: string;
}): Promise<SubmitGuessResponse> {
  return apiRequest<SubmitGuessResponse>('/api/game/submit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchGameResult(id: number): Promise<GameResultDetail> {
  return apiRequest<GameResultDetail>(`/api/game/results/${id}`);
}

export function fetchGameHistory(limit = 20): Promise<GameHistorySummary[]> {
  return apiRequest<GameHistorySummary[]>(`/api/game/history?limit=${limit}`);
}
