import { useState, useEffect, useMemo } from 'react';
import { Sparkles, X, Send, Search, ArrowRight } from 'lucide-react';
import { askUniversalAI, instantSearch, loadAIConfig } from '../utils/aiSearch';
import type { AppDataState } from '../types';

type AdminTab = 'sports' | 'players' | 'gallery' | 'news' | 'teams' | 'fixtures' | 'scores' | 'notes' | 'roles' | 'settings';

interface FloatingAIProps {
  data: AppDataState;
  isAdmin: boolean;
  adminName?: string;
  adminEmail?: string;
  onNavigateTab?: (tab: AdminTab) => void;
}

export default function FloatingAI({
  data,
  isAdmin,
  adminName = 'Admin',
  adminEmail = '',
  onNavigateTab,
}: FloatingAIProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Regular users ONLY see published public data — never private admin notes/drafts/phones
  const scopedData: AppDataState = useMemo(() => {
    if (isAdmin) return data;
    return {
      ...data,
      sports: data.sports.filter((s) => s.is_published),
      news: (data.news || []).filter((n) => n.is_published),
      knowledgeBase: (data.knowledgeBase || []).filter((k) => k.is_published),
      teams: [],
      players: [],
      adminNotes: [],
    };
  }, [data, isAdmin]);

  const hits = useMemo(
    () => (isAdmin ? instantSearch(query, scopedData) : []),
    [isAdmin, query, scopedData]
  );

  const handleAsk = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setAsking(true);
    setAnswer(null);
    const config = loadAIConfig();
    const res = await askUniversalAI(
      query,
      scopedData,
      config,
      isAdmin ? { name: adminName, email: adminEmail } : { name: 'Visitor', email: '' }
    );
    setAnswer(res.answer);
    setAsking(false);
  };

  const quickPrompts = isAdmin
    ? ['pending teams', 'shared notes', 'How many teams registered?', 'Latest news']
    : ['Which sports are available?', 'How do I login as captain?', 'Latest announcements', 'Team sizes'];

  return (
    <>
      {/* Enlarged Circular Logo + Beside-It "Ask AI" Floating Trigger (Compact on Mobile) */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="group fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 py-1 pl-1 pr-3.5 shadow-xl backdrop-blur-sm transition-all hover:scale-[1.03] hover:shadow-2xl sm:bottom-6 sm:right-6 sm:gap-3 sm:py-1.5 sm:pl-1.5 sm:pr-5"
        aria-label="Ask AI for help"
      >
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-colors sm:h-[3.25rem] sm:w-[3.25rem] ${
            isAdmin
              ? 'bg-slate-900 text-white group-hover:bg-slate-800'
              : 'bg-slate-700 text-white group-hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
        </span>
        <span className="flex flex-col text-left leading-tight">
          <span className="text-xs font-semibold text-slate-900 sm:text-sm">Ask AI</span>
          <span className="text-[9px] font-medium text-slate-500 sm:text-[10px]">
            {isAdmin ? 'Admin Search' : 'Event Help'}
          </span>
        </span>
      </button>

      {/* Clean Floating Panel */}
      {open && (
        <div className="fixed bottom-24 right-6 z-50 flex w-[calc(100vw-2.5rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div
            className={`flex items-center justify-between border-b px-4 py-3.5 ${
              isAdmin
                ? 'border-slate-200 bg-slate-900 text-white'
                : 'border-rose-100 bg-[#fcf2f0] text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  isAdmin ? 'bg-white/15 text-white' : 'bg-slate-900 text-white'
                }`}
              >
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {isAdmin ? 'Admin AI Assistant' : 'Sports Meet Help'}
                </p>
                <p className={`text-[11px] ${isAdmin ? 'text-slate-300' : 'text-slate-600'}`}>
                  {isAdmin
                    ? `Hello, ${adminName} · Full DB & Notes access`
                    : 'Ask about sports, rules, schedules & Lakshya history'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className={isAdmin ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto p-4 space-y-3">
            {answer && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5">
                <FormattedAIAnswer text={answer} />
              </div>
            )}

            {hits.length > 0 && isAdmin && (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {hits.slice(0, 6).map((hit) => (
                  <button
                    key={`${hit.type}-${hit.id}`}
                    type="button"
                    onClick={() => {
                      if (onNavigateTab) {
                        onNavigateTab(hit.tab);
                      }
                      setOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">{hit.title}</p>
                      <p className="truncate text-[10px] text-slate-500">{hit.subtitle}</p>
                    </div>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            )}

            {!answer && !hits.length && (
              <div className="space-y-2 py-2">
                <p className="text-[11px] text-slate-500">Quick questions:</p>
                <div className="flex flex-wrap gap-1.5">
                  {quickPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setQuery(p)}
                      className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleAsk} className="flex items-center gap-2 border-t border-slate-200 px-3 py-2.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAdmin ? 'Search or ask anything...' : 'Ask for help...'}
              className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!query.trim() || asking}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/** Renders AI markdown-like text cleanly as crisp headings, bullets, and bold text. */
function FormattedAIAnswer({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  const renderInline = (content: string) => {
    const parts = content.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part.replace(/\*/g, '')}</span>;
    });
  };

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (/^#{1,4}\s+/.test(line)) {
          return (
            <h4
              key={idx}
              className="pt-1 text-xs font-bold tracking-tight text-slate-900"
            >
              {line.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '')}
            </h4>
          );
        }

        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <p className="flex-1">{renderInline(line.replace(/^[-*•]\s+/, ''))}</p>
            </div>
          );
        }

        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+)\.\s+(.*)$/);
          if (match) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="w-4 shrink-0 font-semibold text-slate-500">
                  {match[1]}.
                </span>
                <p className="flex-1">{renderInline(match[2])}</p>
              </div>
            );
          }
        }

        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}
