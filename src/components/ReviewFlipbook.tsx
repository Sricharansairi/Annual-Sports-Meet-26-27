import { useEffect, useState, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  BookOpen,
  ZoomIn,
  ZoomOut,
  X,
  Search,
} from 'lucide-react';

interface BookManifest {
  title: string;
  pageCount: number;
  width: number;
  height: number;
  pages: string[];
}

interface Spread {
  left: number | null;
  right: number | null;
}

function buildSpreads(pageCount: number): Spread[] {
  if (pageCount === 0) return [];
  const spreads: Spread[] = [];
  // Single centered front cover
  spreads.push({ left: null, right: 0 });
  // Two-sided open spreads (2-3, 4-5, ...)
  for (let i = 1; i < pageCount; i += 2) {
    spreads.push({
      left: i,
      right: i + 1 < pageCount ? i + 1 : null,
    });
  }
  return spreads;
}

export default function ReviewFlipbook() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [manifest, setManifest] = useState<BookManifest | null>(null);
  const [spreadIdx, setSpreadIdx] = useState(0);
  const [flipState, setFlipState] = useState<{
    dir: 'next' | 'prev';
    leafIdx: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Single-page Inspect Lightbox
  const [inspectPage, setInspectPage] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    fetch('/review-book/manifest.json')
      .then((res) => res.json())
      .then((data: BookManifest) => setManifest(data))
      .catch((err) => console.error('Failed to load Sports Review 25-26 manifest:', err));
  }, []);

  const spreads = manifest ? buildSpreads(manifest.pageCount) : [];
  const current = spreads[spreadIdx];

  // Silently preload & decode nearby spreads so flips never hitch
  useEffect(() => {
    if (!manifest || spreads.length === 0) return;
    const toPreload = new Set<number>();
    for (let offset = -2; offset <= 3; offset++) {
      const sp = spreads[spreadIdx + offset];
      if (!sp) continue;
      if (sp.left !== null) toPreload.add(sp.left);
      if (sp.right !== null) toPreload.add(sp.right);
    }
    toPreload.forEach((idx) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = manifest.pages[idx];
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  }, [manifest, spreadIdx, spreads.length]);

  const turnPage = (dir: 'next' | 'prev') => {
    if (!current || flipState) return;
    const nextIdx = dir === 'next' ? spreadIdx + 1 : spreadIdx - 1;
    if (nextIdx < 0 || nextIdx >= spreads.length) return;

    const leafIdx = dir === 'next' ? current.right ?? current.left : current.left ?? current.right;
    if (leafIdx === null) {
      setSpreadIdx(nextIdx);
      return;
    }

    setFlipState({ dir, leafIdx });
    // Swap visible spread at exact 90deg edge-on midpoint (210ms of 420ms)
    window.setTimeout(() => setSpreadIdx(nextIdx), 210);
    window.setTimeout(() => setFlipState(null), 430);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (inspectPage !== null) {
        if (e.key === 'Escape') {
          setInspectPage(null);
          setZoom(1);
        } else if (manifest && e.key === 'ArrowRight') {
          setInspectPage((p) => (p !== null && p + 1 < manifest.pageCount ? p + 1 : p));
        } else if (e.key === 'ArrowLeft') {
          setInspectPage((p) => (p !== null && p > 0 ? p - 1 : p));
        }
        return;
      }
      if (e.key === 'ArrowRight') turnPage('next');
      if (e.key === 'ArrowLeft') turnPage('prev');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spreadIdx, spreads.length, inspectPage, manifest, flipState]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) await wrapperRef.current.requestFullscreen();
    else await document.exitFullscreen();
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    // Don't hijack clicks on buttons
    if ((e.target as HTMLElement).closest('button')) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) turnPage('next');
      else turnPage('prev');
    }
  };

  const label = (() => {
    if (!manifest || !current) return '';
    if (current.left === null && current.right !== null) {
      return `Cover · Page 1 of ${manifest.pageCount}`;
    }
    if (current.left !== null && current.right !== null) {
      return `Pages ${current.left + 1}–${current.right + 1} of ${manifest.pageCount}`;
    }
    return `Page ${(current.left ?? current.right ?? 0) + 1} of ${manifest.pageCount}`;
  })();

  const leftStackWidth = Math.min(
    14,
    Math.max(4, Math.round((spreadIdx / Math.max(spreads.length - 1, 1)) * 14))
  );
  const rightStackWidth = Math.min(14, Math.max(4, 14 - leftStackWidth));

  const renderPageFace = (pageIdx: number, side: 'single' | 'left' | 'right') => {
    if (!manifest) return null;
    const src = manifest.pages[pageIdx];
    const gutterShadow =
      side === 'left'
        ? 'shadow-[inset_-24px_0_34px_-16px_rgba(15,23,42,0.45)]'
        : side === 'right'
        ? 'shadow-[inset_24px_0_34px_-16px_rgba(15,23,42,0.45)]'
        : 'shadow-[inset_10px_0_18px_-10px_rgba(15,23,42,0.3)]';

    return (
      <div
        className={`group relative h-full overflow-hidden bg-white ${gutterShadow}`}
        style={{
          aspectRatio: `${manifest.width} / ${manifest.height}`,
          maxHeight: isFullscreen ? '78vh' : '68vh',
        }}
      >
        <img
          src={src}
          alt={`Sports Review 25-26 Page ${pageIdx + 1}`}
          decoding="async"
          className="h-full w-full select-none bg-white object-contain"
          draggable={false}
        />

        {/* Subtle outer-edge sheen */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 w-4 ${
            side === 'left'
              ? 'left-0 bg-gradient-to-r from-slate-900/5 to-transparent'
              : 'right-0 bg-gradient-to-l from-slate-900/5 to-transparent'
          }`}
        />

        {/* Hover Inspect Button */}
        <button
          type="button"
          onClick={() => {
            setInspectPage(pageIdx);
            setZoom(1);
          }}
          className="absolute inset-x-0 bottom-4 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-slate-900/90 px-3.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg backdrop-blur transition-all duration-200 hover:bg-slate-900 group-hover:opacity-100"
        >
          <Search className="h-3.5 w-3.5" />
          Inspect Page {pageIdx + 1}
        </button>
      </div>
    );
  };

  const isSingleCover = current && (current.left === null || current.right === null);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-slate-700" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Sports Review 25-26
            </h1>
            <p className="text-xs text-slate-500">
              Swipe left/right or use arrow keys to turn pages. Hover any page to inspect it.
            </p>
          </div>
        </div>

        <button onClick={toggleFullscreen} className="btn-secondary py-1.5 px-3 text-xs">
          {isFullscreen ? (
            <>
              <Minimize2 className="h-3.5 w-3.5" /> Exit Fullscreen
            </>
          ) : (
            <>
              <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
            </>
          )}
        </button>
      </div>

      {/* Book Stage (swipe/drag enabled) */}
      <div
        ref={wrapperRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className={`panel flex touch-pan-y flex-col items-center justify-center select-none px-4 py-8 sm:px-8 sm:py-10 ${
          isFullscreen
            ? 'h-screen w-screen rounded-none border-0 bg-slate-900'
            : 'bg-gradient-to-b from-slate-100 via-slate-200/60 to-slate-100'
        }`}
      >
        {!manifest || !current ? (
          <div className="py-24 text-sm text-slate-500">Opening book...</div>
        ) : (
          <>
            {/* Realistic Hardcover Book Frame */}
            <div
              className="relative flex items-stretch rounded-lg border border-slate-700/80 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-2.5 shadow-[0_30px_60px_-15px_rgba(15,23,42,0.52),0_4px_10px_rgba(15,23,42,0.2)] sm:p-3"
              style={{ perspective: '2200px' }}
            >
              {isSingleCover ? (
                <div className="flex items-stretch overflow-hidden rounded-sm">
                  {renderPageFace((current.right ?? current.left)!, 'single')}
                  <div
                    className="book-stack-right rounded-r-sm"
                    style={{ width: `${rightStackWidth}px` }}
                  />
                </div>
              ) : (
                <div className="relative flex items-stretch overflow-visible">
                  {/* Left layered paper block */}
                  <div
                    className="book-stack-left hidden rounded-l-sm border-y border-slate-300 sm:block"
                    style={{ width: `${leftStackWidth}px` }}
                  />

                  {/* Left Page */}
                  <div className="relative z-10 overflow-hidden bg-white">
                    {current.left !== null && renderPageFace(current.left, 'left')}
                  </div>

                  {/* Realistic Center Spine Crease */}
                  <div className="pointer-events-none z-20 w-[4px] bg-gradient-to-r from-slate-600/45 via-slate-950/65 to-slate-600/45" />

                  {/* Right Page */}
                  <div className="relative z-10 hidden overflow-hidden bg-white sm:block">
                    {current.right !== null && renderPageFace(current.right, 'right')}
                  </div>

                  {/* Right layered paper block */}
                  <div
                    className="book-stack-right hidden rounded-r-sm border-y border-slate-300 sm:block"
                    style={{ width: `${rightStackWidth}px` }}
                  />

                  {/* 3D Animated Turning Leaf */}
                  {flipState && (
                    <div
                      className={`pointer-events-none absolute top-0 z-30 h-full overflow-hidden bg-white ${
                        flipState.dir === 'next'
                          ? 'book-leaf-next left-1/2'
                          : 'book-leaf-prev right-1/2'
                      }`}
                      style={{
                        aspectRatio: `${manifest.width} / ${manifest.height}`,
                        maxHeight: isFullscreen ? '78vh' : '68vh',
                      }}
                    >
                      <img
                        src={manifest.pages[flipState.leafIdx]}
                        alt=""
                        decoding="async"
                        className="h-full w-full bg-white object-contain"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Soft Desk Shadow (static, no expensive blur repaint) */}
            <div
              aria-hidden="true"
              className="mx-auto mt-1.5 h-3 w-[84%] rounded-[100%] bg-slate-900/10"
            />

            {/* Minimal Controls */}
            <div className="mt-5 flex items-center gap-3 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => turnPage('prev')}
                disabled={spreadIdx === 0 || Boolean(flipState)}
                className="rounded-full p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                aria-label="Previous"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[145px] text-center text-xs font-medium text-slate-700">
                {label}
              </span>
              <button
                type="button"
                onClick={() => turnPage('next')}
                disabled={spreadIdx >= spreads.length - 1 || Boolean(flipState)}
                className="rounded-full p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                aria-label="Next"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Single-Page Inspect Lightbox */}
      {inspectPage !== null && manifest && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-sm"
          onClick={() => {
            setInspectPage(null);
            setZoom(1);
          }}
        >
          <div
            className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white sm:px-6"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm font-medium">
              Page {inspectPage + 1} of {manifest.pageCount}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                className="rounded-md border border-white/20 p-1.5 hover:bg-white/10"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center text-xs">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                className="rounded-md border border-white/20 p-1.5 hover:bg-white/10"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectPage(null);
                  setZoom(1);
                }}
                className="ml-2 rounded-md border border-white/20 p-1.5 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="flex flex-1 items-center justify-center overflow-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={manifest.pages[inspectPage]}
              alt={`Inspect Page ${inspectPage + 1}`}
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="max-h-[82vh] rounded bg-white shadow-2xl transition-transform duration-150"
            />
          </div>

          <div
            className="flex items-center justify-center gap-4 border-t border-white/10 py-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={inspectPage === 0}
              onClick={() => setInspectPage((p) => (p !== null ? Math.max(0, p - 1) : 0))}
              className="inline-flex items-center gap-1 rounded-md border border-white/20 px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev Page
            </button>
            <button
              type="button"
              disabled={inspectPage >= manifest.pageCount - 1}
              onClick={() =>
                setInspectPage((p) =>
                  p !== null ? Math.min(manifest.pageCount - 1, p + 1) : 0
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-white/20 px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-30"
            >
              Next Page <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
