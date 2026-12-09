import { useEffect, useState } from 'react';
import { Calendar, Eye, History, Loader2, Trophy } from 'lucide-react';
import { fetchGameHistory, fetchGameResult } from '../services/api';
import type { GameHistorySummary, GameResultDetail } from '../types/game';

interface HistoryViewProps {
  onOpenResult: (result: GameResultDetail) => void;
  onStartPlay: () => void;
}

export function HistoryView({ onOpenResult, onStartPlay }: HistoryViewProps) {
  const [history, setHistory] = useState<GameHistorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const rows = await fetchGameHistory(25);
        if (active) setHistory(rows);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load match history'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  async function handleInspect(id: number) {
    setOpeningId(id);
    setError(null);
    try {
      const detail = await fetchGameResult(id);
      onOpenResult(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load match details'
      );
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-white">
            <History className="h-6 w-6 text-indigo-400" />
            Match History
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Completed matches saved in Neon PostgreSQL.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartPlay}
          className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Start New Match
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/50 py-14 text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading match history...
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center">
          <Trophy className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-base font-semibold text-slate-300">
            No completed matches yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Play your first game to see winners and full score breakdowns here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                    {item.winners.length > 0
                      ? `${item.isTie ? 'Tie: ' : 'Winner: '}${item.winners
                          .map((w) => w.name)
                          .join(' & ')}`
                      : 'Completed Match'}
                  </span>
                  <span className="text-xs font-semibold text-emerald-400">
                    {item.score} pts
                  </span>
                  <span className="text-xs text-slate-500">
                    • {item.teamCount} {item.teamCount === 1 ? 'team' : 'teams'} •{' '}
                    {item.totalQuestions} guesses
                  </span>
                </div>

                <p className="text-sm font-medium text-white">
                  {item.roundTitles.join(' → ')}
                </p>

                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5" />
                  {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>

              <button
                type="button"
                disabled={openingId === item.id}
                onClick={() => void handleInspect(item.id)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
              >
                {openingId === item.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                View Scoreboard
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
