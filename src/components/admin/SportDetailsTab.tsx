import { useState, useMemo } from 'react';
import { ArrowLeft, Download, Users, Trophy, Layers, Plus, Edit2, Trash2 } from 'lucide-react';
import { SportIconBadge, YearIcon } from '../SportIcon';
import { useDialog } from '../AppDialog';
import { updateSiteSettings } from '../../lib/store';
import { computeStandings } from '../../utils/matchmaker';
import { exportStyledExcel } from '../../utils/excel';
import type { AppDataState } from '../../types';

interface SportDetailsTabProps {
  data: AppDataState;
}

const DEFAULT_YEARS = ['1st', '2nd', '3rd', '4th'];
const YEARS_KEY = 'asm_2026_27_custom_years_v1';

function loadStoredYears(): string[] {
  try {
    const raw = localStorage.getItem(YEARS_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : null;
    return parsed && parsed.length > 0 ? parsed : DEFAULT_YEARS;
  } catch {
    return DEFAULT_YEARS;
  }
}

export default function SportDetailsTab({ data }: SportDetailsTabProps) {
  const [selectedSportId, setSelectedSportId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [innerView, setInnerView] = useState<'registrations' | 'leaderboard' | 'matches'>('registrations');
  const [customYears, setCustomYears] = useState<string[]>(() =>
    data.settings.custom_years && data.settings.custom_years.length > 0
      ? data.settings.custom_years
      : loadStoredYears()
  );
  const { confirm, prompt } = useDialog();

  const persistYears = (next: string[]) => {
    setCustomYears(next);
    try {
      localStorage.setItem(YEARS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
    void updateSiteSettings({ custom_years: next }).catch(() => {});
  };

  const handleAddYear = async () => {
    const val = await prompt('Enter new year / group label (e.g. 5th, M.Tech, Alumni):', '', {
      title: 'Add Year Card',
      confirmLabel: 'Add Year',
    });
    if (!val || !val.trim()) return;
    const clean = val.trim();
    if (customYears.includes(clean)) return;
    persistYears([...customYears, clean]);
  };

  const handleRenameYear = async (yr: string) => {
    const val = await prompt('Rename year / group:', yr, {
      title: 'Rename Year Card',
      confirmLabel: 'Save',
    });
    if (!val || !val.trim() || val.trim() === yr) return;
    persistYears(customYears.map((y) => (y === yr ? val.trim() : y)));
  };

  const handleDeleteYear = async (yr: string) => {
    const ok = await confirm(`Remove "${yr} Year" card?`, {
      title: 'Remove Year Card',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    persistYears(customYears.filter((y) => y !== yr));
    if (selectedYear === yr) setSelectedYear(null);
  };

  const selectedSport = data.sports.find((s) => s.id === selectedSportId) || null;

  const sportTeams = useMemo(
    () =>
      selectedSport
        ? data.teams.filter((t) => t.sport_id === selectedSport.id)
        : [],
    [data.teams, selectedSport]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sportTeams.filter((t) => {
      if (selectedYear && selectedYear !== 'Overall' && t.year !== selectedYear) return false;
      if (deptFilter !== 'all' && t.department !== deptFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q && !`${t.team_name} ${t.department} ${t.captain_name} ${t.captain_phone}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [sportTeams, selectedYear, deptFilter, statusFilter, search]);

  const departments = useMemo(
    () => Array.from(new Set(sportTeams.map((t) => t.department))).sort(),
    [sportTeams]
  );

  const standings = useMemo(() => {
    if (!selectedSport) return [];
    const base = computeStandings(
      [selectedSport],
      selectedYear && selectedYear !== 'Overall'
        ? sportTeams.filter((t) => t.year === selectedYear)
        : sportTeams,
      data.matches.filter((m) => m.sport_id === selectedSport.id),
      selectedSport.id
    );
    return base.filter((s) => deptFilter === 'all' || s.department === deptFilter);
  }, [selectedSport, selectedYear, sportTeams, data.matches, deptFilter]);

  const sportMatches = useMemo(() => {
    if (!selectedSport) return [];
    const teamIds = new Set(filteredTeams.map((t) => t.id));
    return data.matches.filter(
      (m) =>
        m.sport_id === selectedSport.id &&
        (selectedYear === 'Overall' ||
          (m.team_a_id && teamIds.has(m.team_a_id)) ||
          (m.team_b_id && teamIds.has(m.team_b_id)))
    );
  }, [selectedSport, selectedYear, filteredTeams, data.matches]);

  const teamName = (id: string | null) =>
    id ? data.teams.find((t) => t.id === id)?.team_name || 'TBD' : 'TBD';

  // LEVEL 1: All Sports as Playcards with Icons
  if (!selectedSport) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Sport Details</h2>
          <p className="text-xs text-slate-500">
            Select a sport playcard to browse Year-wise &amp; Overall registrations, filters, matches, and leaderboard.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.sports.map((s) => {
            const tCount = data.teams.filter((t) => t.sport_id === s.id).length;
            const pCount = data.players.filter((p) => p.sport_id === s.id).length;
            const mCount = data.matches.filter((m) => m.sport_id === s.id).length;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSportId(s.id);
                  setSelectedYear(null);
                  setDeptFilter('all');
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="panel group flex flex-col justify-between p-5 text-left transition-all hover:border-slate-900 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <SportIconBadge name={s.name} size="lg" />
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{s.name}</h3>
                      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                        {s.gender_category}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5 text-center">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{tCount}</p>
                    <p className="text-[10px] text-slate-500">Teams</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{pCount}</p>
                    <p className="text-[10px] text-slate-500">Players</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{mCount}</p>
                    <p className="text-[10px] text-slate-500">Matches</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // LEVEL 2: Year Playcards + Overall Card (Add / Rename / Delete synced with Supabase)
  if (!selectedYear) {
    const yearCards = ['Overall', ...customYears];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedSportId(null)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Sports
            </button>
            <div className="flex items-center gap-2.5">
              <SportIconBadge name={selectedSport.name} size="sm" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selectedSport.name} ({selectedSport.gender_category})
                </h2>
                <p className="text-xs text-slate-500">
                  Pick a year card or Overall to view registrations, matches, and leaderboard.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddYear}
            className="btn-primary py-1.5 px-3.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Year
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {yearCards.map((yr) => {
            const yrTeams =
              yr === 'Overall' ? sportTeams : sportTeams.filter((t) => t.year === yr);
            const approved = yrTeams.filter((t) => t.status === 'approved').length;
            return (
              <div
                key={yr}
                className="panel flex flex-col justify-between p-5 transition-all hover:border-slate-900 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYear(yr);
                    setInnerView('registrations');
                  }}
                  className="flex flex-col text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
                      <YearIcon label={yr} className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {yr === 'Overall' ? 'Overall (All Years)' : `${yr} Year`}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {yrTeams.length} teams · {approved} approved
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs font-medium text-slate-500">Open details →</p>
                </button>

                {yr !== 'Overall' && (
                  <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() => handleRenameYear(yr)}
                      className="text-slate-500 hover:text-slate-900"
                      title="Rename year"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteYear(yr)}
                      className="text-slate-400 hover:text-red-600"
                      title="Delete year"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // LEVEL 3: Detailed Filtered View (Registrations | Leaderboard | Matches)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedYear(null)}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {selectedSport.name} Years
          </button>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {selectedSport.name} · {selectedYear === 'Overall' ? 'Overall' : `${selectedYear} Year`}
            </h2>
            <p className="text-xs text-slate-500">
              {filteredTeams.length} team(s) matching current filters
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const formQuestions = (selectedSport.form_schema || []).filter(
              (q) => q.type !== 'section'
            );
            exportStyledExcel(
              [
                {
                  sheetName: 'Registrations',
                  data: filteredTeams.map((t, i) => {
                    const row: Record<string, string | number> = {
                      'S.No': i + 1,
                      Team: t.team_name,
                      Dept: t.department,
                      Year: t.year,
                      Captain: t.captain_name,
                      Phone: t.captain_phone,
                      Status: t.status,
                      Submitted: t.is_submitted ? 'Yes' : 'No',
                      Bonus: t.bonus_marks,
                    };
                    for (const q of formQuestions) {
                      if (q.sub_fields && q.sub_fields.length > 0) {
                        for (const sf of q.sub_fields) {
                          const v = t.form_responses?.[`${q.id}__${sf.id}`];
                          row[`${q.label} - ${sf.label}`] = Array.isArray(v)
                            ? v.join(', ')
                            : v || '';
                        }
                      } else {
                        const v = t.form_responses?.[q.id];
                        row[q.label] = Array.isArray(v) ? v.join(', ') : v || '';
                      }
                    }
                    return row;
                  }),
                },
                {
                  sheetName: 'Leaderboard',
                  data: standings.map((s) => ({
                    Rank: s.rank,
                    Team: s.team_name,
                    Dept: s.department,
                    Played: s.played,
                    Won: s.won,
                    Lost: s.lost,
                    Points: s.points,
                  })),
                },
              ],
              `${selectedSport.name}_${selectedYear}_Details.xlsx`
            );
          }}
          className="btn-secondary py-1.5 px-3 text-xs"
        >
          <Download className="h-3.5 w-3.5" /> Export Excel
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team, dept, captain..."
          className="input-field text-xs"
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="input-field text-xs"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="rejected">Rejected</option>
          <option value="disqualified">Eliminated</option>
        </select>
      </div>

      {/* Sub-view switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'registrations', label: `Registrations (${filteredTeams.length})`, Icon: Users },
            { id: 'leaderboard', label: `Leaderboard (${standings.length})`, Icon: Trophy },
            { id: 'matches', label: `Matches (${sportMatches.length})`, Icon: Layers },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setInnerView(id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              innerView === id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {innerView === 'registrations' && (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-4 py-2.5">Dept</th>
                  <th className="px-4 py-2.5">Year</th>
                  <th className="px-4 py-2.5">Captain</th>
                  <th className="px-4 py-2.5">Players</th>
                  <th className="px-4 py-2.5">Bonus</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeams.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{t.team_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.department}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.year}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {t.captain_name} · {t.captain_phone}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {data.players.filter((p) => p.team_id === t.id).length}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{t.bonus_marks}</td>
                    <td className="px-4 py-2.5 capitalize text-slate-700">{t.status}</td>
                  </tr>
                ))}
                {filteredTeams.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No teams found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {innerView === 'leaderboard' && (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-4 py-2.5">Dept</th>
                  <th className="px-4 py-2.5 text-center">P</th>
                  <th className="px-4 py-2.5 text-center">W</th>
                  <th className="px-4 py-2.5 text-center">L</th>
                  <th className="px-4 py-2.5 text-center">Bonus</th>
                  <th className="px-4 py-2.5 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {standings.map((s) => (
                  <tr key={s.team_id}>
                    <td className="px-4 py-2.5 font-medium text-slate-500">#{s.rank}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.team_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.department}</td>
                    <td className="px-4 py-2.5 text-center">{s.played}</td>
                    <td className="px-4 py-2.5 text-center">{s.won}</td>
                    <td className="px-4 py-2.5 text-center">{s.lost}</td>
                    <td className="px-4 py-2.5 text-center">{s.bonus_marks}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                      {s.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {innerView === 'matches' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {sportMatches.map((m) => (
            <div key={m.id} className="panel p-4 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>M{m.match_number} · Round {m.round_number}</span>
                <span className="capitalize">{m.status}</span>
              </div>
              <div className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className={m.winner_id === m.team_a_id ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                    {teamName(m.team_a_id)}
                  </span>
                  <span className="font-mono text-xs">{m.score_a ?? '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className={m.winner_id === m.team_b_id ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                    {m.is_bye ? 'BYE' : teamName(m.team_b_id)}
                  </span>
                  <span className="font-mono text-xs">{m.is_bye ? '' : m.score_b ?? '-'}</span>
                </div>
              </div>
            </div>
          ))}
          {sportMatches.length === 0 && (
            <p className="panel col-span-full py-10 text-center text-xs text-slate-500">
              No matches scheduled for this selection yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
