import { useState, useMemo, useRef, useEffect } from 'react';
import {
  Megaphone,
  Calendar,
  Trophy,
  Info,
  X,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { DEFAULT_GALLERY_PHOTOS } from '../components/admin/GalleryTab';
import { getNewsBodyClass, renderFormattedNewsText } from '../utils/newsStyle';
import type { GalleryPhoto, NewsCategory, NewsItem } from '../types';

interface HomeProps {
  photos?: GalleryPhoto[];
  news?: NewsItem[];
}

const NEWS_META: Record<
  NewsCategory,
  {
    label: string;
    plural: string;
    badgeClass: string;
    accentBorder: string;
    Icon: typeof Megaphone;
  }
> = {
  announcement: {
    label: 'Announcement',
    plural: 'Announcements',
    badgeClass: 'border-slate-300 bg-slate-900 text-white',
    accentBorder: 'border-l-slate-900',
    Icon: Megaphone,
  },
  schedule: {
    label: 'Schedule',
    plural: 'Schedules',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    accentBorder: 'border-l-blue-600',
    Icon: Calendar,
  },
  result: {
    label: 'Result',
    plural: 'Results',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    accentBorder: 'border-l-emerald-600',
    Icon: Trophy,
  },
  general: {
    label: 'General',
    plural: 'General',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
    accentBorder: 'border-l-slate-400',
    Icon: Info,
  },
};

export default function Home({ photos, news = [] }: HomeProps) {
  const [newsFilter, setNewsFilter] = useState<'all' | NewsCategory>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);

  const activePhotos = photos && photos.length > 0 ? photos : DEFAULT_GALLERY_PHOTOS;

  // Triple the list for a TRUE seamless infinite circular queue in both directions
  const circularPhotos = useMemo(
    () => [...activePhotos, ...activePhotos, ...activePhotos],
    [activePhotos]
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const animatingStepRef = useRef(false);
  const setWidthRef = useRef(0);
  const floatScrollRef = useRef(0);

  // Measure single-cycle width and start centered in the middle copy
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const measure = () => {
      const singleCopy = el.scrollWidth / 3;
      if (singleCopy > 0) {
        setWidthRef.current = singleCopy;
        if (floatScrollRef.current < singleCopy * 0.25 || floatScrollRef.current > singleCopy * 2.5) {
          floatScrollRef.current = singleCopy;
          el.scrollLeft = singleCopy;
        }
      }
    };

    measure();
    window.addEventListener('resize', measure);

    // Smooth continuous RAF circular scroll loop using a float accumulator
    // (avoids Chromium truncating sub-pixel scrollLeft increments to 0)
    let lastTs = performance.now();
    let rafId = 0;
    const speedPxPerSec = 68;

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTs) / 1000;
      lastTs = now;

      const w = setWidthRef.current || el.scrollWidth / 3;
      if (w > 0) {
        setWidthRef.current = w;
        if (!pausedRef.current && !animatingStepRef.current) {
          floatScrollRef.current += speedPxPerSec * dt;
          // Seamless wrap-around (zero jump!)
          if (floatScrollRef.current >= w * 2) {
            floatScrollRef.current -= w;
          } else if (floatScrollRef.current <= 0) {
            floatScrollRef.current += w;
          }
          el.scrollLeft = floatScrollRef.current;
        } else {
          // Keep float accumulator synced after manual arrow step
          floatScrollRef.current = el.scrollLeft;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [activePhotos.length]);

  const stepByCard = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const w = setWidthRef.current || el.scrollWidth / 3;
    const firstCard = el.querySelector<HTMLElement>('[data-qcard="true"]');
    const step = (firstCard?.offsetWidth || 560) + 24;

    // Pre-wrap if near boundary so the smooth step always has cards ahead
    if (w > 0) {
      if (dir === 1 && el.scrollLeft > w * 1.9) {
        el.scrollLeft -= w;
        floatScrollRef.current = el.scrollLeft;
      }
      if (dir === -1 && el.scrollLeft < w * 0.3) {
        el.scrollLeft += w;
        floatScrollRef.current = el.scrollLeft;
      }
    }

    animatingStepRef.current = true;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
    setTimeout(() => {
      floatScrollRef.current = el.scrollLeft;
      animatingStepRef.current = false;
    }, 550);
  };

  const allPublished = useMemo(
    () => news.filter((n) => n.is_published),
    [news]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | NewsCategory, number> = {
      all: allPublished.length,
      announcement: 0,
      schedule: 0,
      result: 0,
      general: 0,
    };
    for (const n of allPublished) {
      if (n.category in counts) counts[n.category]++;
    }
    return counts;
  }, [allPublished]);

  const publishedNews = useMemo(() => {
    const filtered = allPublished.filter(
      (n) => newsFilter === 'all' || n.category === newsFilter
    );
    return filtered.sort((a, b) => {
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
  }, [allPublished, newsFilter, sortOrder]);

  return (
    <main>
      {/* Band 1: Soft Blush Gallery Band with TRUE Infinite Circular Queue + Manual Arrows */}
      <section
        className="band-blush relative border-b border-rose-100/90 py-6 sm:py-12 md:py-14"
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        aria-label="Sports Meet Gallery"
      >
        <div className="relative mx-auto max-w-[1560px]">
          {/* Manual Previous Button */}
          <button
            type="button"
            onClick={() => stepByCard(-1)}
            aria-label="Previous photo"
            className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-900 shadow-xl backdrop-blur-sm transition-all hover:scale-105 hover:bg-slate-900 hover:text-white sm:left-6 sm:h-14 sm:w-14"
          >
            <ChevronLeft className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>

          {/* True Circular Infinite Queue Container */}
          <div
            ref={trackRef}
            className="flex gap-6 overflow-x-hidden py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{
              maskImage: 'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
            }}
          >
            {circularPhotos.map((slide, idx) => (
              <div
                key={`${slide.id}-${idx}`}
                data-qcard={idx === 0 ? 'true' : undefined}
                className="group relative flex h-72 w-[82vw] shrink-0 flex-col justify-end overflow-hidden rounded-2xl border border-white/90 bg-white shadow-lg transition-shadow hover:shadow-2xl sm:h-80 sm:w-[32rem] md:h-[26rem] md:w-[40rem]"
              >
                {slide.url ? (
                  <img
                    src={slide.url}
                    alt={slide.caption || `Sports Meet Photo ${idx + 1}`}
                    draggable={false}
                    style={{
                      objectPosition: `${slide.panX ?? 50}% ${slide.panY ?? 20}%`,
                      transform: `${slide.rotate ? `rotate(${slide.rotate}deg) ` : ''}scale(${slide.zoom ?? 1})`,
                    }}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-400">
                    <Trophy className="h-10 w-10 text-slate-300" />
                    <span className="text-xs font-medium uppercase tracking-[0.2em]">
                      Photo Slot
                    </span>
                  </div>
                )}

                {(slide.caption || slide.subtitle) && (
                  <div className="relative z-10 m-4 inline-flex max-w-[85%] flex-col rounded-xl border border-white/80 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur-sm">
                    {slide.caption && (
                      <p className="text-sm font-semibold text-slate-900">{slide.caption}</p>
                    )}
                    {slide.subtitle && (
                      <p className="text-xs text-slate-500">{slide.subtitle}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Manual Next Button */}
          <button
            type="button"
            onClick={() => stepByCard(1)}
            aria-label="Next photo"
            className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-900 shadow-xl backdrop-blur-sm transition-all hover:scale-105 hover:bg-slate-900 hover:text-white sm:right-6 sm:h-14 sm:w-14"
          >
            <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>
        </div>
      </section>

      {/* Band 2: Clean White Event Title Band */}
      <section className="band-white border-b border-slate-200/80 px-4 py-12 text-center sm:py-16">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Annual Sports Meet 2026 – 2027
        </h1>
        <p className="mt-3 text-sm text-slate-600 sm:text-base">
          Sri Indu Institute of Engineering &amp; Technology · January 27–30, 2027
        </p>
      </section>

      {/* Band 3: Soft Slate Latest Updates Band (Segregated & Sortable) */}
      <section className="band-slate py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-6 space-y-4 border-b border-slate-300/70 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Latest Updates
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Official announcements, match schedules, and tournament results.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))
                }
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}
              </button>
            </div>

            {/* Category Segregation Tabs with Counts */}
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'announcement', 'schedule', 'result', 'general'] as const).map((cat) => {
                const active = newsFilter === cat;
                const label = cat === 'all' ? 'All Updates' : NEWS_META[cat].plural;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewsFilter(cat)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {categoryCounts[cat]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editorial 2-Column News Grid */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {publishedNews.map((item, idx) => {
              const cfg = NEWS_META[item.category] || NEWS_META.general;
              const Icon = cfg.Icon;
              const isFeatured = newsFilter === 'all' && idx === 0 && publishedNews.length > 1;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedNews(item)}
                  className={`panel group flex flex-col overflow-hidden border-l-4 text-left transition-all hover:border-slate-400 hover:shadow-md ${
                    cfg.accentBorder
                  } ${isFeatured ? 'md:col-span-2 md:flex-row' : ''}`}
                >
                  {item.image_url && (
                    <div
                      className={`overflow-hidden bg-slate-50 ${
                        isFeatured ? 'h-56 w-full md:h-auto md:w-2/5' : 'h-52 w-full'
                      }`}
                    >
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cfg.badgeClass}`}
                        >
                          <Icon className="h-3 w-3" />
                          {cfg.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(item.created_at).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>

                      <h3
                        className={`mt-3 font-semibold text-slate-900 ${
                          isFeatured ? 'text-xl' : 'text-base'
                        }`}
                      >
                        {item.title}
                      </h3>

                      {(item.meta?.date ||
                        item.meta?.venue ||
                        item.meta?.sport ||
                        item.meta?.winner) && (
                        <div className="mt-2.5 flex flex-wrap gap-2 text-xs text-slate-600">
                          {item.meta.date && (
                            <span className="rounded-md bg-slate-100 px-2.5 py-1">
                              {item.meta.date}
                            </span>
                          )}
                          {item.meta.venue && (
                            <span className="rounded-md bg-slate-100 px-2.5 py-1">
                              {item.meta.venue}
                            </span>
                          )}
                          {item.meta.sport && (
                            <span className="rounded-md bg-slate-100 px-2.5 py-1">
                              {item.meta.sport}
                            </span>
                          )}
                          {item.meta.winner && (
                            <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                              {item.meta.winner}
                            </span>
                          )}
                        </div>
                      )}

                      <div
                        className={`mt-3 ${getNewsBodyClass(item.meta?.style, 'card')} ${
                          isFeatured ? 'line-clamp-4' : 'line-clamp-3'
                        }`}
                      >
                        {renderFormattedNewsText(item.body)}
                      </div>
                    </div>

                    <p className="mt-4 pt-2 text-xs font-medium text-slate-500 group-hover:text-slate-900">
                      Read full update →
                    </p>
                  </div>
                </button>
              );
            })}
            {publishedNews.length === 0 && (
              <p className="col-span-full py-12 text-center text-sm text-slate-500">
                No updates posted yet — check back soon.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Full News Reader Modal */}
      {selectedNews && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedNews(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedNews.image_url && (
              <img
                src={selectedNews.image_url}
                alt={selectedNews.title}
                className="max-h-80 w-full object-cover"
              />
            )}
            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-4">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    (NEWS_META[selectedNews.category] || NEWS_META.general).badgeClass
                  }`}
                >
                  {(NEWS_META[selectedNews.category] || NEWS_META.general).label}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedNews(null)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h2 className="text-2xl font-semibold text-slate-900">{selectedNews.title}</h2>
              {(selectedNews.meta?.date ||
                selectedNews.meta?.venue ||
                selectedNews.meta?.sport ||
                selectedNews.meta?.winner) && (
                <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                  {selectedNews.meta.date && (
                    <span className="rounded bg-slate-100 px-2.5 py-1">
                      {selectedNews.meta.date}
                    </span>
                  )}
                  {selectedNews.meta.venue && (
                    <span className="rounded bg-slate-100 px-2.5 py-1">
                      {selectedNews.meta.venue}
                    </span>
                  )}
                  {selectedNews.meta.sport && (
                    <span className="rounded bg-slate-100 px-2.5 py-1">
                      {selectedNews.meta.sport}
                    </span>
                  )}
                  {selectedNews.meta.winner && (
                    <span className="rounded bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                      {selectedNews.meta.winner}
                    </span>
                  )}
                </div>
              )}
              <div className={getNewsBodyClass(selectedNews.meta?.style, 'modal')}>
                {renderFormattedNewsText(selectedNews.body)}
              </div>
              <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                Published {new Date(selectedNews.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
