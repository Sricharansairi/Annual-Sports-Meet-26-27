import { useMemo, useRef } from 'react';
import { Printer } from 'lucide-react';
import { getRoundLabel } from '../../utils/matchmaker';
import type { Match, Sport, Team } from '../../types';

interface BracketViewProps {
  sport: Sport;
  matches: Match[];
  teams: Team[];
  isDraft?: boolean;
}

/**
 * Clean SVG-connected Tournament Bracket Tree.
 * Renders matches in round columns with crisp connector lines linking pairs
 * straight into their next round match (just like an official championship draw).
 */
export default function BracketView({
  sport,
  matches,
  teams,
  isDraft = false,
}: BracketViewProps) {
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrintBracket = () => {
    if (!printRef.current) return;
    const win = window.open('', '_blank', 'width=1100,height=750');
    if (!win) {
      window.print();
      return;
    }
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');
    win.document.write(
      `<!doctype html><html><head><title>${sport.name} Bracket — Annual Sports Meet 2026–2027</title>${styles}<style>body{background:#fff;padding:24px;} @media print { @page { size: landscape; margin: 12mm; } }</style></head><body><h1 style="font-size:18px;font-weight:700;margin:0 0 4px;">${sport.name} (${sport.gender_category.toUpperCase()}) — Tournament Bracket</h1><p style="font-size:12px;color:#475569;margin:0 0 16px;">Sri Indu Institute of Engineering &amp; Technology · Annual Sports Meet 2026–2027</p>${printRef.current.outerHTML}</body></html>`
    );
    win.document.close();
    setTimeout(() => {
      win.focus();
      win.print();
    }, 350);
  };

  const rounds = useMemo(() => {
    const grouped = new Map<number, Match[]>();
    for (const m of matches) {
      const arr = grouped.get(m.round_number) || [];
      arr.push(m);
      grouped.set(m.round_number, arr);
    }
    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([roundNum, list]) => ({
        roundNum,
        matches: list.sort((a, b) => a.match_number - b.match_number),
      }));
  }, [matches]);

  if (rounds.length === 0) return null;

  const totalRounds = rounds.length;
  const isKnockout = sport.format === 'knockout';

  // For league / group stage, render clean grouped cards
  if (!isKnockout) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {matches.map((m) => {
          const a = m.team_a_id ? teamMap.get(m.team_a_id) : undefined;
          const b = m.team_b_id ? teamMap.get(m.team_b_id) : undefined;
          return (
            <div key={m.id} className="panel p-4">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  M{m.match_number} {m.group_name ? `· ${m.group_name}` : ''}
                </span>
                <span className="capitalize">{isDraft ? 'Preview' : m.status}</span>
              </div>
              <div className="mt-2.5 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className={m.winner_id === m.team_a_id ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                    {a?.team_name || 'TBD'}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{m.score_a ?? ''}</span>
                </div>
                <div className="flex justify-between">
                  <span className={m.winner_id === m.team_b_id ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                    {m.is_bye ? 'BYE (Auto Advance)' : b?.team_name || 'TBD'}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{m.is_bye ? '' : m.score_b ?? ''}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Geometry for SVG-connected knockout bracket tree
  const cardW = 216;
  const cardH = 74;
  const colGap = 56;
  const rowGap = 24;
  const unitH = cardH + rowGap;

  const r1Count = rounds[0].matches.length;
  const totalHeight = r1Count * unitH + 40;
  const totalWidth = totalRounds * cardW + (totalRounds - 1) * colGap + 16;

  // Compute exact (x, y) center position for every match card
  const positions = new Map<string, { x: number; y: number; cy: number }>();
  rounds.forEach((round, rIdx) => {
    const x = 8 + rIdx * (cardW + colGap);
    const step = Math.pow(2, rIdx) * unitH;
    const startOffset = (step - cardH) / 2 + 28;
    round.matches.forEach((m, mIdx) => {
      const y = startOffset + mIdx * step;
      positions.set(m.id, { x, y, cy: y + cardH / 2 });
    });
  });

  // Champion match (final)
  const finalMatch = rounds[rounds.length - 1]?.matches[0];
  const championTeam = finalMatch?.winner_id ? teamMap.get(finalMatch.winner_id) : undefined;

  return (
    <div className="space-y-2.5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handlePrintBracket}
          className="btn-secondary py-1.5 px-3 text-xs"
        >
          <Printer className="h-3.5 w-3.5" /> Print / PDF Bracket
        </button>
      </div>
      <div ref={printRef} className="panel overflow-x-auto bg-slate-50/40 p-5">
      <div className="relative" style={{ width: `${totalWidth}px`, height: `${totalHeight}px` }}>
        {/* SVG Connector Lines */}
        <svg
          width={totalWidth}
          height={totalHeight}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          {matches.map((m) => {
            if (!m.next_match_id) return null;
            const from = positions.get(m.id);
            const to = positions.get(m.next_match_id);
            if (!from || !to) return null;

            const startX = from.x + cardW;
            const startY = from.cy;
            const endX = to.x;
            const endY = to.cy;
            const midX = startX + colGap / 2;

            const isDecided = Boolean(m.winner_id);
            return (
              <path
                key={`line-${m.id}`}
                d={`M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`}
                fill="none"
                stroke={isDecided ? '#0f172a' : '#cbd5e1'}
                strokeWidth={isDecided ? 2 : 1.5}
              />
            );
          })}
        </svg>

        {/* Round Labels */}
        {rounds.map((round, rIdx) => (
          <div
            key={`lbl-${round.roundNum}`}
            className="absolute top-0 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            style={{ left: `${8 + rIdx * (cardW + colGap)}px`, width: `${cardW}px` }}
          >
            {getRoundLabel(round.roundNum, totalRounds, sport.format)}
          </div>
        ))}

        {/* Match Cards */}
        {matches.map((m) => {
          const pos = positions.get(m.id);
          if (!pos) return null;
          const a = m.team_a_id ? teamMap.get(m.team_a_id) : undefined;
          const b = m.team_b_id ? teamMap.get(m.team_b_id) : undefined;
          const aWon = Boolean(m.winner_id && m.winner_id === m.team_a_id);
          const bWon = Boolean(m.winner_id && m.winner_id === m.team_b_id);

          return (
            <div
              key={m.id}
              style={{
                position: 'absolute',
                left: `${pos.x}px`,
                top: `${pos.y}px`,
                width: `${cardW}px`,
                height: `${cardH}px`,
              }}
              className={`flex flex-col justify-between overflow-hidden rounded-lg border bg-white shadow-sm ${
                m.status === 'live' ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
              }`}
            >
              {/* Top Row (Team A) */}
              <div
                className={`flex flex-1 items-center justify-between border-b border-slate-100 px-3 text-xs ${
                  aWon ? 'bg-slate-900 text-white' : 'text-slate-800'
                }`}
              >
                <span className="truncate font-medium">
                  {a?.team_name || 'TBD'}
                </span>
                <span className={`ml-2 font-mono text-[11px] ${aWon ? 'text-slate-200' : 'text-slate-400'}`}>
                  {m.score_a ?? (a?.department ? a.department : '')}
                </span>
              </div>

              {/* Bottom Row (Team B or BYE) */}
              <div
                className={`flex flex-1 items-center justify-between px-3 text-xs ${
                  bWon ? 'bg-slate-900 text-white' : m.is_bye ? 'bg-slate-50 text-slate-400' : 'text-slate-800'
                }`}
              >
                <span className={`truncate ${m.is_bye ? 'italic' : 'font-medium'}`}>
                  {m.is_bye ? 'BYE (Auto Advance)' : b?.team_name || 'TBD'}
                </span>
                <span className={`ml-2 font-mono text-[11px] ${bWon ? 'text-slate-200' : 'text-slate-400'}`}>
                  {m.is_bye ? '' : m.score_b ?? (b?.department ? b.department : '')}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {championTeam && !isDraft && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-900 bg-slate-900 px-4 py-1.5 text-xs font-medium text-white">
          Champion: {championTeam.team_name} ({championTeam.department})
        </div>
      )}
      </div>
    </div>
  );
}
