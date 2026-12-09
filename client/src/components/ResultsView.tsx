import { Award, Crown, Home, RotateCcw } from 'lucide-react';
import type { TeamLeaderboardEntry, TurnRecord } from '../types/game';

interface ResultsViewProps {
  title?: string;
  leaderboard: TeamLeaderboardEntry[];
  winners: TeamLeaderboardEntry[];
  isTie: boolean;
  turns: TurnRecord[];
  onPlayAgain: () => void;
  onGoHome: () => void;
}

export function ResultsView({
  title = 'Final Match Results',
  leaderboard,
  winners,
  isTie,
  turns,
  onPlayAgain,
  onGoHome,
}: ResultsViewProps) {
  const winnerNames = winners.map((w) => w.name).join(' & ');
  const topScore = winners[0]?.score ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Winner Hero */}
      <section className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-900 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
          <Crown className="h-8 w-8" />
        </div>
        <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
          {title}
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
          {isTie ? `It's a Tie: ${winnerNames}!` : `${winnerNames} Wins!`}
        </h1>
        <p className="mt-2 text-base text-slate-300">
          Winning Score:{' '}
          <span className="font-bold text-amber-300">{topScore} points</span>
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <RotateCcw className="h-4 w-4" />
            Play New Match
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <Home className="h-4 w-4" />
            Back to Home
          </button>
        </div>
      </section>

      {/* Final Standings Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 border-b border-slate-800 px-6 py-4">
          <Award className="h-5 w-5 text-indigo-400" />
          <h2 className="text-lg font-bold text-white">Team Standings</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-6 py-3">Place</th>
                <th className="px-6 py-3">Team</th>
                <th className="px-6 py-3 text-right">Hits</th>
                <th className="px-6 py-3 text-right">Misses</th>
                <th className="px-6 py-3 text-right">Total Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {leaderboard.map((entry) => (
                <tr
                  key={entry.teamIndex}
                  className={
                    entry.isWinner ? 'bg-amber-500/5' : 'hover:bg-slate-800/30'
                  }
                >
                  <td className="px-6 py-4 font-bold text-slate-200">
                    #{entry.place}
                  </td>
                  <td className="px-6 py-4 font-semibold text-white">
                    <span className="inline-flex items-center gap-2">
                      {entry.name}
                      {entry.isWinner && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                          Winner
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right text-emerald-400">
                    {entry.hits}
                  </td>
                  <td className="px-6 py-4 text-right text-rose-400">
                    {entry.misses}
                  </td>
                  <td className="px-6 py-4 text-right text-base font-extrabold text-white">
                    {entry.score} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Turn-by-Turn Breakdown */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="border-b border-slate-800 px-6 py-4">
          <h2 className="text-lg font-bold text-white">
            Turn-by-Turn Breakdown ({turns.length} guesses)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3">Round</th>
                <th className="px-5 py-3">Team</th>
                <th className="px-5 py-3">Guess</th>
                <th className="px-5 py-3">Matched Item</th>
                <th className="px-5 py-3 text-right">Rank</th>
                <th className="px-5 py-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {turns.map((turn) => (
                <tr key={turn.turnNumber} className="hover:bg-slate-800/25">
                  <td className="px-5 py-3 text-xs text-slate-400">
                    R{turn.roundNumber} • {turn.listTitle}
                  </td>
                  <td className="px-5 py-3 font-medium text-white">
                    {turn.teamName}
                  </td>
                  <td className="px-5 py-3 text-slate-300">{turn.guess}</td>
                  <td className="px-5 py-3 text-slate-200">
                    {turn.matchedItem ?? (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-indigo-300">
                    {turn.rank !== null ? `#${turn.rank}` : 'Miss'}
                  </td>
                  <td
                    className={`px-5 py-3 text-right font-bold ${
                      turn.pointsAwarded > 0
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    +{turn.pointsAwarded}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
