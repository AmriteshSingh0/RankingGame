import { useCallback, useEffect, useState } from 'react';
import { GameArena } from './components/GameArena';
import { HistoryView } from './components/HistoryView';
import { LandingPage } from './components/LandingPage';
import { MatchSetup } from './components/MatchSetup';
import { Navbar, type AppScreen } from './components/Navbar';
import { ResultsView } from './components/ResultsView';
import { fetchCategories, fetchLists } from './services/api';
import type {
  CategoryItem,
  GameResultDetail,
  GameSessionState,
  RankingListSummary,
} from './types/game';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [lists, setLists] = useState<RankingListSummary[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<GameSessionState | null>(
    null
  );
  const [completedSession, setCompletedSession] =
    useState<GameSessionState | null>(null);
  const [viewedHistoryResult, setViewedHistoryResult] =
    useState<GameResultDetail | null>(null);

  const refreshCatalog = useCallback(async () => {
    try {
      const [cats, readyLists] = await Promise.all([
        fetchCategories(),
        fetchLists(),
      ]);
      setCategories(cats);
      setLists(readyLists);
      setDataError(null);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Unable to reach backend server. Make sure server is running on port 3001.'
      );
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([fetchCategories(), fetchLists()])
      .then(([cats, readyLists]) => {
        if (!active) return;
        setCategories(cats);
        setLists(readyLists);
        setDataError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDataError(
          err instanceof Error
            ? err.message
            : 'Unable to reach backend server. Make sure server is running on port 3001.'
        );
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleNavigate(target: 'landing' | 'history') {
    if (screen === 'playing') return;
    setViewedHistoryResult(null);
    setScreen(target);
  }

  function handleGameStarted(session: GameSessionState) {
    setActiveSession(session);
    setCompletedSession(null);
    setViewedHistoryResult(null);
    setScreen('playing');
  }

  function handleMatchCompleted(finalSession: GameSessionState) {
    setActiveSession(null);
    setCompletedSession(finalSession);
    setScreen('results');
  }

  function handleOpenHistoryResult(detail: GameResultDetail) {
    setCompletedSession(null);
    setViewedHistoryResult(detail);
    setScreen('results');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar
        screen={screen}
        onNavigate={handleNavigate}
        isMatchActive={screen === 'playing'}
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {screen === 'landing' && (
          <LandingPage
            categories={categories}
            lists={lists}
            loadingData={loadingData}
            dataError={dataError}
            onStartSetup={() => setScreen('setup')}
            onListGenerated={refreshCatalog}
          />
        )}

        {screen === 'setup' && (
          <MatchSetup
            lists={lists}
            onBack={() => setScreen('landing')}
            onGameStarted={handleGameStarted}
          />
        )}

        {screen === 'playing' && activeSession && (
          <GameArena
            initialSession={activeSession}
            onMatchCompleted={handleMatchCompleted}
          />
        )}

        {screen === 'results' && completedSession && (
          <ResultsView
            title="Final Match Results"
            leaderboard={completedSession.leaderboard}
            winners={completedSession.winners}
            isTie={completedSession.isTie}
            turns={completedSession.turns}
            onPlayAgain={() => setScreen('setup')}
            onGoHome={() => setScreen('landing')}
          />
        )}

        {screen === 'results' && !completedSession && viewedHistoryResult && (
          <ResultsView
            title={`Saved Match #${viewedHistoryResult.id}`}
            leaderboard={viewedHistoryResult.leaderboard}
            winners={viewedHistoryResult.winners}
            isTie={viewedHistoryResult.isTie}
            turns={viewedHistoryResult.answers}
            onPlayAgain={() => setScreen('setup')}
            onGoHome={() => setScreen('landing')}
          />
        )}

        {screen === 'history' && (
          <HistoryView
            onOpenResult={handleOpenHistoryResult}
            onStartPlay={() => setScreen('setup')}
          />
        )}
      </main>
    </div>
  );
}
