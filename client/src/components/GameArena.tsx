import { useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { submitGuess } from '../services/api';
import type { GameSessionState, SubmitGuessResponse } from '../types/game';

interface GameArenaProps {
  initialSession: GameSessionState;
  onMatchCompleted: (finalSession: GameSessionState) => void;
}

export function GameArena({
  initialSession,
  onMatchCompleted,
}: GameArenaProps) {
  const [session, setSession] = useState<GameSessionState>(initialSession);
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResponse, setLastResponse] = useState<SubmitGuessResponse | null>(
    null
  );
  const inputRef = useRef<HTMLInputElement>(null);

  async function sendGuess(guessText: string) {
    const trimmed = guessText.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await submitGuess({
        sessionId: session.sessionId,
        guess: trimmed,
      });

      setLastResponse(res);
      setSession(res.state);

      if (res.turnAdvanced) {
        setGuess('');
      }

      if (res.state.completed) {
        onMatchCompleted(res.state);
        return;
      }

      setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit guess');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void sendGuess(guess);
  }

  const { currentRound, currentTeam } = session;

  return (
    <div className="space-y-6">
      {/* Round Progress Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-300">
              Round {session.currentRoundNumber} of {session.totalRounds}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
              {currentRound.listTitle}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {session.rounds.map((r) => (
              <div
                key={r.roundNumber}
                className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                  r.roundNumber === session.currentRoundNumber
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                    : r.completed
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                R{r.roundNumber}: {r.listTitle}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
        {/* Left Column: Active Turn + Guess Form + Feedback + Board */}
        <div className="space-y-5">
          {/* Active Team Turn Card */}
          <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950/50 via-slate-900 to-slate-900 p-6 shadow-xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Current Turn
                </span>
                <h2 className="mt-0.5 text-2xl font-extrabold text-white">
                  {currentTeam.name}
                </h2>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-center">
                  <span className="block text-[10px] font-semibold uppercase text-slate-400">
                    Guesses Left
                  </span>
                  <span className="text-xl font-extrabold text-amber-400">
                    {currentTeam.guessesLeftInRound} / {session.guessesPerRound}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-center">
                  <span className="block text-[10px] font-semibold uppercase text-slate-400">
                    Team Score
                  </span>
                  <span className="text-xl font-extrabold text-emerald-400">
                    {currentTeam.score}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="flex gap-2.5">
              <input
                ref={inputRef}
                type="text"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                disabled={submitting}
                autoFocus
                placeholder={`Type an item from "${currentRound.listTitle}"...`}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3.5 text-base text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={submitting || !guess.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Guess
              </button>
            </form>

            {error && (
              <p className="mt-3 text-sm text-rose-400">{error}</p>
            )}

            {/* Immediate Turn Feedback */}
            {lastResponse && (
              <div className="mt-4">
                {lastResponse.outcome === 'hit' && lastResponse.lastTurn && (
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
                      <div>
                        <p className="text-sm font-bold text-emerald-200">
                          {lastResponse.lastTurn.teamName} nailed &ldquo;
                          {lastResponse.lastTurn.matchedItem}&rdquo;!
                        </p>
                        <p className="text-xs text-emerald-300/80">
                          Rank #{lastResponse.lastTurn.rank} on the list
                        </p>
                      </div>
                    </div>
                    <span className="rounded-xl bg-emerald-500/20 px-3.5 py-1.5 text-lg font-extrabold text-emerald-300">
                      +{lastResponse.lastTurn.pointsAwarded} pts
                    </span>
                  </div>
                )}

                {lastResponse.outcome === 'miss' && lastResponse.lastTurn && (
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                    <div className="flex items-center gap-3">
                      <XCircle className="h-6 w-6 shrink-0 text-rose-400" />
                      <div>
                        <p className="text-sm font-bold text-rose-200">
                          {lastResponse.lastTurn.teamName} missed with &ldquo;
                          {lastResponse.lastTurn.guess}&rdquo;
                        </p>
                        <p className="text-xs text-rose-300/80">
                          Not found in this Top 100 list
                        </p>
                      </div>
                    </div>
                    <span className="rounded-xl bg-rose-500/20 px-3.5 py-1.5 text-sm font-bold text-rose-300">
                      +0 pts
                    </span>
                  </div>
                )}

                {lastResponse.outcome === 'duplicate' && (
                  <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
                    <span>{lastResponse.message}</span>
                  </div>
                )}

                {lastResponse.outcome === 'ambiguous' && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      {lastResponse.message}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {lastResponse.candidates.map((candidate) => (
                        <button
                          key={candidate.name}
                          type="button"
                          disabled={submitting}
                          onClick={() => void sendGuess(candidate.name)}
                          className="rounded-lg border border-amber-500/40 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                        >
                          {candidate.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Claimed Items in Current Round */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Guessed Items in Round {session.currentRoundNumber}
              </h3>
              <span className="text-xs text-slate-400">
                {currentRound.guessedItems.length} claimed
              </span>
            </div>

            {currentRound.guessedItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 py-6 text-center text-sm text-slate-500">
                No items guessed in this round yet. Take the first shot!
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {[...currentRound.guessedItems].reverse().map((item) => (
                  <div
                    key={`${item.rank}-${item.name}`}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-semibold text-white">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {item.teamName}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block text-xs font-bold text-emerald-400">
                        #{item.rank}
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        +{item.pointsAwarded} pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Live Team Scoreboard */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <Trophy className="h-4 w-4 text-amber-400" />
                Live Scoreboard
              </h3>
              <span className="text-xs text-slate-400">
                {session.guessesPerRound} guesses / round
              </span>
            </div>

            <div className="space-y-3">
              {session.teams.map((team) => {
                const isActive = team.teamIndex === session.currentTeamIndex;
                return (
                  <div
                    key={team.teamIndex}
                    className={`rounded-xl border p-4 transition ${
                      isActive
                        ? 'border-indigo-500 bg-indigo-500/10 shadow-md shadow-indigo-500/10'
                        : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isActive && (
                          <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
                        )}
                        <span className="font-bold text-white">
                          {team.name}
                        </span>
                      </div>
                      <span className="text-lg font-extrabold text-emerald-400">
                        {team.score} pts
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                      <span>
                        Hits: {team.hits} • Misses: {team.misses}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span>Left:</span>
                        <div className="flex gap-1">
                          {Array.from(
                            { length: session.guessesPerRound },
                            (_, pipIdx) => (
                              <span
                                key={pipIdx}
                                className={`h-2 w-2 rounded-full ${
                                  pipIdx < team.guessesLeftInRound
                                    ? 'bg-amber-400'
                                    : 'bg-slate-700'
                                }`}
                              />
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
            <p className="font-semibold text-slate-300">Scoring Reminder</p>
            <p className="mt-1">
              Valid items earn points equal to their rank (#100 = 100 pts, #1 =
              1 pt). Duplicate items in the same round or ambiguous matches
              don&apos;t cost a guess.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
