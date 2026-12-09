import { History, Home, Lock, Trophy } from 'lucide-react';

export type AppScreen = 'landing' | 'setup' | 'playing' | 'results' | 'history';

interface NavbarProps {
  screen: AppScreen;
  onNavigate: (screen: 'landing' | 'history') => void;
  isMatchActive: boolean;
}

export function Navbar({ screen, onNavigate, isMatchActive }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <button
          type="button"
          disabled={isMatchActive}
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-75"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <span className="block text-base font-bold tracking-tight text-white">
              Rank100
            </span>
            <span className="block text-[11px] text-slate-400">
              AI Top 100 Party Game
            </span>
          </div>
        </button>

        {isMatchActive ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300">
            <Lock className="h-3.5 w-3.5" />
            Match in Progress (Custom lists locked)
          </div>
        ) : (
          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                screen === 'landing'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Home className="h-4 w-4" />
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                screen === 'history'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <History className="h-4 w-4" />
              History
            </button>
          </nav>
        )}
      </div>
    </header>
  );
}
