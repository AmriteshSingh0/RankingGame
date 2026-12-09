import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { startGame } from '../services/api';
import type { GameSessionState, RankingListSummary } from '../types/game';

interface MatchSetupProps {
  lists: RankingListSummary[];
  onBack: () => void;
  onGameStarted: (session: GameSessionState) => void;
}

export function MatchSetup({
  lists,
  onBack,
  onGameStarted,
}: MatchSetupProps) {
  const [step, setStep] = useState<'configure' | 'names'>('configure');
  const [teamCount, setTeamCount] = useState(2);
  const [roundCount, setRoundCount] = useState(3);
  const [guessesPerRound, setGuessesPerRound] = useState(3);

  const [roundListIds, setRoundListIds] = useState<number[]>(() =>
    Array.from({ length: 5 }, (_, idx) => {
      const item = lists[idx % lists.length];
      return item ? item.id : 0;
    })
  );

  const [teamNames, setTeamNames] = useState<string[]>([
    'Team 1',
    'Team 2',
    'Team 3',
    'Team 4',
    'Team 5',
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRoundListIds = roundListIds.slice(0, roundCount);
  const activeTeamNames = teamNames.slice(0, teamCount);

  function handleRoundListChange(roundIdx: number, listId: number) {
    setRoundListIds((prev) => {
      const next = [...prev];
      next[roundIdx] = listId;
      return next;
    });
  }

  function handleTeamNameChange(teamIdx: number, value: string) {
    setTeamNames((prev) => {
      const next = [...prev];
      next[teamIdx] = value;
      return next;
    });
  }

  function handleContinueToNames() {
    setError(null);
    if (activeRoundListIds.some((id) => !id || !lists.some((l) => l.id === id))) {
      setError('Please select a valid Top 100 list for every round.');
      return;
    }
    setStep('names');
  }

  async function handleStartMatch(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedTeams = activeTeamNames.map((name) => name.trim());
    if (cleanedTeams.some((name) => name.length === 0)) {
      setError('Every team must have a name.');
      return;
    }

    const uniqueCheck = new Set(cleanedTeams.map((n) => n.toLowerCase()));
    if (uniqueCheck.size !== cleanedTeams.length) {
      setError('Team names must be unique.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await startGame({
        teams: cleanedTeams,
        rounds: activeRoundListIds.map((listId, idx) => ({
          roundNumber: idx + 1,
          listId,
        })),
        guessesPerRound,
      });
      onGameStarted(session);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to start game session'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={step === 'names' ? () => setStep('configure') : onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        {step === 'names' ? 'Back to Match Settings' : 'Back to Home'}
      </button>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/75 p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              {step === 'configure' ? 'Step 1 of 2' : 'Step 2 of 2'}
            </span>
            <h1 className="mt-1 text-2xl font-bold text-white">
              {step === 'configure' ? 'Configure Match' : 'Name Your Teams'}
            </h1>
          </div>
          <div className="text-right text-xs text-slate-400">
            <p>1 Device • Pass &amp; Play</p>
            <p>Score = Rank (#100 = 100 pts)</p>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        {step === 'configure' ? (
          <div className="space-y-7">
            {/* Number of Teams */}
            <div>
              <label className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-indigo-400" />
                Number of Teams (1–5)
              </label>
              <div className="grid grid-cols-5 gap-2.5">
                {[1, 2, 3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setTeamCount(count)}
                    className={`rounded-xl border py-3 text-base font-bold transition ${
                      teamCount === count
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* Number of Rounds */}
            <div>
              <label className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="h-4 w-4 text-violet-400" />
                Number of Rounds (1–5)
              </label>
              <div className="grid grid-cols-5 gap-2.5">
                {[1, 2, 3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setRoundCount(count)}
                    className={`rounded-xl border py-3 text-base font-bold transition ${
                      roundCount === count
                        ? 'border-violet-500 bg-violet-600 text-white shadow-lg shadow-violet-600/25'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* Guesses Per Round */}
            <div>
              <label className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
                <Target className="h-4 w-4 text-emerald-400" />
                Guesses per Team, per Round
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                {[1, 2, 3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setGuessesPerRound(count)}
                    className={`min-w-[56px] rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                      guessesPerRound === count
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {count}
                  </button>
                ))}
                <div className="ml-auto flex items-center gap-2 text-xs text-slate-400">
                  <span>Custom (1–10):</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={guessesPerRound}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setGuessesPerRound(Math.min(10, Math.max(1, val)));
                      }
                    }}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-center text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* List Picker Per Round */}
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-white">
                Select Top 100 List for Each Round
              </label>
              <div className="space-y-2.5">
                {activeRoundListIds.map((selectedId, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="text-sm font-semibold text-slate-200">
                      Round {idx + 1}
                    </span>
                    <select
                      value={selectedId}
                      onChange={(e) =>
                        handleRoundListChange(idx, Number(e.target.value))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none sm:w-80"
                    >
                      {lists.map((list) => (
                        <option key={list.id} value={list.id}>
                          {list.title} ({list.categoryName}
                          {list.type === 'ai_generated' ? ' • AI' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleContinueToNames}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                Play — Name Teams
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleStartMatch} className="space-y-6">
            <div className="space-y-3">
              {activeTeamNames.map((name, idx) => (
                <div key={idx}>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Team {idx + 1} Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    maxLength={60}
                    onChange={(e) => handleTeamNameChange(idx, e.target.value)}
                    placeholder={`Enter name for Team ${idx + 1}`}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-medium text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-300">
              <p className="mb-2 font-semibold uppercase tracking-wider text-slate-400">
                Match Summary
              </p>
              <p>
                <strong>{teamCount}</strong>{' '}
                {teamCount === 1 ? 'Team' : 'Teams'} •{' '}
                <strong>{roundCount}</strong>{' '}
                {roundCount === 1 ? 'Round' : 'Rounds'} •{' '}
                <strong>{guessesPerRound}</strong>{' '}
                {guessesPerRound === 1 ? 'guess' : 'guesses'} per team each round
              </p>
              <ul className="mt-2 space-y-1 text-slate-400">
                {activeRoundListIds.map((listId, idx) => {
                  const found = lists.find((l) => l.id === listId);
                  return (
                    <li key={idx} className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-300">
                        Round {idx + 1}:
                      </span>
                      <span>{found?.title}</span>
                      {found?.type === 'ai_generated' && (
                        <Sparkles className="h-3 w-3 text-violet-400" />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setStep('configure')}
                className="rounded-xl border border-slate-700 px-4 py-3 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Edit Settings
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Starting Match...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    Start Match
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
