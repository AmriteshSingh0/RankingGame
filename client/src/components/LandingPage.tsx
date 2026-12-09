import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { generateCustomList, searchListRank } from '../services/api';
import type {
  CategoryItem,
  RankingListSummary,
  SearchResult,
} from '../types/game';

interface LandingPageProps {
  categories: CategoryItem[];
  lists: RankingListSummary[];
  loadingData: boolean;
  dataError: string | null;
  onStartSetup: () => void;
  onListGenerated: () => Promise<void>;
}

const EXAMPLE_PROMPTS = [
  'Top 100 Best Sci-Fi Movies',
  'Top 100 Fastest Supercars',
  'Top 100 Greatest NBA Players',
  'Top 100 Most Popular Anime Series',
];

export function LandingPage({
  categories,
  lists,
  loadingData,
  dataError,
  onStartSetup,
  onListGenerated,
}: LandingPageProps) {
  const [prompt, setPrompt] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState<{
    type: 'success' | 'error';
    message: string;
    detail?: string;
  } | null>(null);

  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');
  const [lookupList, setLookupList] = useState<RankingListSummary | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<SearchResult | null>(null);

  const filteredLists =
    selectedCategoryFilter === 'all'
      ? lists
      : lists.filter((l) => l.categorySlug === selectedCategoryFilter);

  async function handleGenerateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 3 || isGenerating) return;

    setIsGenerating(true);
    setGenStatus(null);

    try {
      const result = await generateCustomList({
        prompt: trimmed,
        ...(categorySlug ? { categorySlug } : {}),
      });

      await onListGenerated();
      setPrompt('');

      setGenStatus({
        type: 'success',
        message: result.cached
          ? `Loaded "${result.list.title}" from database cache!`
          : `Created "${result.list.title}" with 100 ranked items!`,
        detail: result.cached
          ? 'An identical Top 100 list already existed in PostgreSQL, so it was reused without calling OpenAI again.'
          : 'Validated all 100 unique ranks and saved to Neon PostgreSQL. You can now pick it when setting up your game.',
      });
    } catch (err) {
      setGenStatus({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to generate custom list',
      });
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    if (!lookupList || !lookupQuery.trim() || lookupLoading) return;

    setLookupLoading(true);
    setLookupError(null);

    try {
      const res = await searchListRank(lookupList.id, lookupQuery.trim());
      setLookupResult(res);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Failed to search item'
      );
    } finally {
      setLookupLoading(false);
    }
  }

  function openLookupModal(list: RankingListSummary) {
    setLookupList(list);
    setLookupQuery('');
    setLookupResult(null);
    setLookupError(null);
  }

  return (
    <div className="space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 p-6 sm:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Pass-and-Play on 1 Device • 1–5 Teams • Ranks #1–#100
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Guess the obscure picks.{' '}
            <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
              Score big on the Top 100.
            </span>
          </h1>
          <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
            Play with curated Top 100 lists or generate your own AI-powered list
            before the match starts. Deeper picks (#100 = 100 pts) score higher
            than obvious #1 hits (1 pt)!
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onStartSetup}
              disabled={loadingData || lists.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-5 w-5 fill-current" />
              Start Playing
            </button>
            <span className="text-sm text-slate-400">
              {lists.length} ready Top 100{' '}
              {lists.length === 1 ? 'list' : 'lists'} available
            </span>
          </div>
        </div>
      </section>

      {/* Pre-Game Custom AI List Generator */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-white">
              <Sparkles className="h-5 w-5 text-violet-400" />
              Create a Custom AI Top 100 List
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Add custom lists before starting a match. Once a game begins,
              custom list generation is locked.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerateSubmit} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isGenerating}
              placeholder='e.g. "Top 100 Best Gaming Laptops" or "Most Expensive Watches"'
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            />
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              disabled={isGenerating}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            >
              <option value="">Auto Category (Custom)</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isGenerating || prompt.trim().length < 3}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate List
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Try:</span>
            {EXAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={isGenerating}
                onClick={() => setPrompt(sample)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {/* Live Generation Loading Banner */}
        {isGenerating && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-sm text-indigo-200">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-400" />
            <div>
              <p className="font-semibold">
                Checking database cache & generating your Top 100 list...
              </p>
              <p className="text-xs text-indigo-300/80">
                If this list isn&apos;t cached yet, OpenAI will generate and
                validate 100 unique ranked items (usually 10–25 seconds).
              </p>
            </div>
          </div>
        )}

        {/* Success / Error Notification */}
        {genStatus && !isGenerating && (
          <div
            className={`mt-4 flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
              genStatus.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-start gap-3">
              {genStatus.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              )}
              <div>
                <p className="font-semibold">{genStatus.message}</p>
                {genStatus.detail && (
                  <p className="mt-0.5 text-xs opacity-85">
                    {genStatus.detail}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGenStatus(null)}
              className="rounded-lg p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* Available Lists Browser */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              Available Top 100 Lists
            </h2>
            <p className="text-sm text-slate-400">
              Browse predefined & AI-generated lists, or test exact rank lookup.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedCategoryFilter === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              All ({lists.length})
            </button>
            {categories
              .filter((c) => c.listCount > 0)
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(cat.slug)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedCategoryFilter === cat.slug
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {cat.name} ({cat.listCount})
                </button>
              ))}
          </div>
        </div>

        {dataError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            {dataError}
          </div>
        )}

        {loadingData ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 py-14 text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading Top 100 lists...
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLists.map((list) => (
              <div
                key={list.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-slate-700"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300">
                      {list.categoryName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        list.type === 'ai_generated'
                          ? 'bg-violet-500/15 text-violet-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {list.type === 'ai_generated' ? (
                        <>
                          <Sparkles className="h-3 w-3" />
                          AI Generated
                        </>
                      ) : (
                        <>
                          <Database className="h-3 w-3" />
                          Predefined
                        </>
                      )}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-white">
                    {list.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    100 ranked items • Exact & alias lookup ready
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-slate-800/80 pt-4">
                  <button
                    type="button"
                    onClick={() => openLookupModal(list)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Test Rank Lookup
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Exact Rank Lookup Modal */}
      {lookupList && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Exact Rank Lookup
                </h3>
                <p className="text-xs text-slate-400">{lookupList.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setLookupList(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleLookupSubmit} className="flex gap-2">
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder='Enter item name (e.g. "GTA 5" or "Porsche 911 GT3 RS")'
                autoFocus
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookupLoading || !lookupQuery.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {lookupLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Find
              </button>
            </form>

            {lookupError && (
              <p className="mt-3 text-sm text-rose-400">{lookupError}</p>
            )}

            {lookupResult && (
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
                {lookupResult.found ? (
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                        {lookupResult.matchType === 'alias'
                          ? 'Matched via Alias'
                          : 'Exact Match'}
                      </p>
                      <p className="mt-0.5 text-base font-bold text-white">
                        {lookupResult.item}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-500/15 px-4 py-2 text-center">
                      <span className="block text-[10px] font-semibold uppercase text-emerald-300">
                        Rank
                      </span>
                      <span className="text-2xl font-extrabold text-emerald-400">
                        #{lookupResult.rank}
                      </span>
                    </div>
                  </div>
                ) : lookupResult.ambiguous &&
                  lookupResult.candidates.length > 0 ? (
                  <div>
                    <p className="text-sm font-medium text-amber-300">
                      Multiple plausible matches found — pick one:
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {lookupResult.candidates.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={async () => {
                            setLookupQuery(c.name);
                            setLookupLoading(true);
                            try {
                              const res = await searchListRank(
                                lookupList.id,
                                c.name
                              );
                              setLookupResult(res);
                            } finally {
                              setLookupLoading(false);
                            }
                          }}
                          className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">
                    No item matching &ldquo;{lookupQuery}&rdquo; was found in
                    this Top 100 list.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
