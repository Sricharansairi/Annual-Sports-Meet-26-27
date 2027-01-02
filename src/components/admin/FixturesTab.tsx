import { useState, useMemo } from 'react';
import {
  Shuffle,
  Lock,
  Unlock,
  Plus,
  Ban,
  RotateCcw,
  Sparkles,
  ArrowLeft,
  FolderPlus,
  Edit2,
  Trash2,
} from 'lucide-react';
import { generateFixtures } from '../../utils/matchmaker';
import { buildEvenPairs, generateMatchesWithAI } from '../../utils/aiMatchmaker';
import { makeId, replaceMatchesForSport, updateSiteSettings, updateTeam } from '../../lib/store';
import { SportIconBadge, YearIcon } from '../SportIcon';
import { useDialog } from '../AppDialog';
import BracketView from './BracketView';
import type { AppDataState, CustomPool, Match, Team } from '../../types';

interface FixturesTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

const POOLS_KEY = 'asm_2026_27_custom_pools_v1';
const YEARS_KEY = 'asm_2026_27_custom_years_v1';
const DEFAULT_YEARS = ['1st', '2nd', '3rd', '4th'];

function loadPools(): CustomPool[] {
  try {
    const raw = localStorage.getItem(POOLS_KEY);
    return raw ? (JSON.parse(raw) as CustomPool[]) : [];
  } catch {
    return [];
  }
}

function savePools(pools: CustomPool[]) {
  localStorage.setItem(POOLS_KEY, JSON.stringify(pools));
}

function loadYears(): string[] {
  try {
    const raw = localStorage.getItem(YEARS_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : null;
    return parsed && parsed.length > 0 ? parsed : DEFAULT_YEARS;
  } catch {
    return DEFAULT_YEARS;
  }
}

function saveYears(years: string[]) {
  localStorage.setItem(YEARS_KEY, JSON.stringify(years));
}

type StageLimit = 'even_pairs' | 'full' | 'semis' | 'quarters';

export default function FixturesTab({ data, onRefresh }: FixturesTabProps) {
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null); // year or pool:<id>
  const [selectedSportId, setSelectedSportId] = useState<string | null>(null);
  const [pools, setPools] = useState<CustomPool[]>(() =>
    data.settings.custom_pools && data.settings.custom_pools.length > 0
      ? data.settings.custom_pools
      : loadPools()
  );
  const [customYears, setCustomYears] = useState<string[]>(() =>
    data.settings.custom_years && data.settings.custom_years.length > 0
      ? data.settings.custom_years
      : loadYears()
  );

  const [seed, setSeed] = useState('');
  const [avoidSameDept, setAvoidSameDept] = useState(true);
  const [stageLimit, setStageLimit] = useState<StageLimit>('even_pairs');
  const [draft, setDraft] = useState<Match[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const { confirm, prompt } = useDialog();

  // Drag / Hold-to-Map state
  const [dragTeamId, setDragTeamId] = useState<string | null>(null);
  const [selectedPairTeamId, setSelectedPairTeamId] = useState<string | null>(null);

  const isPoolView = Boolean(selectedGroup?.startsWith('pool:'));
  const activePool = isPoolView
    ? pools.find((p) => `pool:${p.id}` === selectedGroup) || null
    : null;
  const sport = selectedSportId
    ? data.sports.find((s) => s.id === selectedSportId) || null
    : null;

  const updatePools = (next: CustomPool[]) => {
    setPools(next);
    savePools(next);
    void updateSiteSettings({ custom_pools: next }).catch(() => {});
  };

  const updateYears = (next: string[]) => {
    setCustomYears(next);
    saveYears(next);
    void updateSiteSettings({ custom_years: next }).catch(() => {});
  };

  const handleAddYear = async () => {
    const name = await prompt('Enter new year / group label (e.g. 5th, M.Tech, Alumni):', '', { title: 'Add Year / Group', confirmLabel: 'Add' });
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (customYears.includes(clean)) return;
    updateYears([...customYears, clean]);
  };

  const handleRenameYear = async (yr: string) => {
    const name = await prompt('Rename year / group:', yr, { title: 'Rename Year / Group', confirmLabel: 'Rename' });
    if (!name || !name.trim() || name.trim() === yr) return;
    updateYears(customYears.map((y) => (y === yr ? name.trim() : y)));
  };

  const handleDeleteYear = async (yr: string) => {
    if (!(await confirm(`Remove "${yr} Year" card from Matchmaking?`, { title: 'Remove Year', confirmLabel: 'Remove', danger: true }))) return;
    updateYears(customYears.filter((y) => y !== yr));
    if (selectedGroup === yr) setSelectedGroup(null);
  };

  const handleAddPool = async () => {
    const name = await prompt('Name for the new pool:', `Pool ${pools.length + 1}`, { title: 'Create New Pool', confirmLabel: 'Create' });
    if (!name || !name.trim()) return;
    updatePools([...pools, { id: makeId('pool'), name: name.trim(), teamIds: [] }]);
  };

  const handleRenamePool = async (pool: CustomPool) => {
    const name = await prompt('Rename pool:', pool.name, { title: 'Rename Pool', confirmLabel: 'Rename' });
    if (!name || !name.trim()) return;
    updatePools(pools.map((p) => (p.id === pool.id ? { ...p, name: name.trim() } : p)));
  };

  const handleDeletePool = async (pool: CustomPool) => {
    if (!(await confirm(`Delete pool "${pool.name}"?`, { title: 'Delete Pool', confirmLabel: 'Delete', danger: true }))) return;
    updatePools(pools.filter((p) => p.id !== pool.id));
    if (selectedGroup === `pool:${pool.id}`) setSelectedGroup(null);
  };

  const sendTeamToPool = (teamId: string, poolId: string) => {
    updatePools(
      pools.map((p) => {
        if (p.id !== poolId) return p;
        if (p.teamIds.includes(teamId)) return p;
        return { ...p, teamIds: [...p.teamIds, teamId] };
      })
    );
    const poolName = pools.find((p) => p.id === poolId)?.name || 'pool';
    setMsg(`Added team to "${poolName}".`);
  };

  const groupTeams: Team[] = useMemo(() => {
    if (!sport) return [];
    const base = data.teams.filter((t) => t.sport_id === sport.id && t.status !== 'rejected');
    if (isPoolView && activePool) {
      const ids = new Set(activePool.teamIds);
      return base.filter((t) => ids.has(t.id));
    }
    if (selectedGroup && selectedGroup !== 'All Years') {
      return base.filter((t) => t.year === selectedGroup);
    }
    return base;
  }, [data.teams, sport, selectedGroup, isPoolView, activePool]);

  const eligibleTeams = useMemo(
    () => groupTeams.filter((t) => t.status !== 'disqualified'),
    [groupTeams]
  );

  // Cross-year pool of ALL teams for this sport so AI can map across years!
  const allSportEligibleTeams = useMemo(
    () =>
      sport
        ? data.teams.filter(
            (t) =>
              t.sport_id === sport.id &&
              t.status !== 'rejected' &&
              t.status !== 'disqualified'
          )
        : [],
    [data.teams, sport]
  );

  const existingMatches = useMemo(
    () => (sport ? data.matches.filter((m) => m.sport_id === sport.id) : []),
    [data.matches, sport]
  );

  const isLocked = existingMatches.some((m) => m.is_locked);
  const activeList = draft ?? existingMatches;

  const pairTwoTeams = (teamAId: string, teamBId: string) => {
    if (!sport || isLocked || !teamAId || !teamBId || teamAId === teamBId) return;
    const base = draft ?? existingMatches;
    const nextNum = base.length > 0 ? Math.max(...base.map((m) => m.match_number)) + 1 : 1;
    const aName = data.teams.find((t) => t.id === teamAId)?.team_name || 'Team A';
    const bName = data.teams.find((t) => t.id === teamBId)?.team_name || 'Team B';
    const newMatch: Match = {
      id: makeId('match'),
      sport_id: sport.id,
      round_number: 1,
      match_number: nextNum,
      group_name: activePool?.name || null,
      team_a_id: teamAId,
      team_b_id: teamBId,
      is_bye: false,
      scheduled_at: null,
      venue: sport.venue || '',
      status: 'scheduled',
      score_a: null,
      score_b: null,
      score_details: {},
      winner_id: null,
      next_match_id: null,
      next_match_slot: null,
      is_locked: false,
    };
    setDraft([...base, newMatch]);
    setSelectedPairTeamId(null);
    setDragTeamId(null);
    setMsg(`Mapped Match M${nextNum}: ${aName} vs ${bName}. Click "Save & Lock Draw" to save.`);
  };

  const handleGenerate = () => {
    if (!sport) return;
    setMsg('');
    if (isLocked) {
      setMsg('This draw is locked. Unlock it first.');
      return;
    }
    if (eligibleTeams.length < 2) {
      setMsg('Need at least 2 active teams to generate matches.');
      return;
    }
    if (stageLimit === 'even_pairs') {
      const pairs = buildEvenPairs(sport, eligibleTeams);
      setDraft(pairs);
      setMsg(`Paired ${eligibleTeams.length} teams into ${pairs.length} match(es).`);
      return;
    }
    const raw = generateFixtures(sport, eligibleTeams, { seed, avoidSameDept });
    if (stageLimit === 'semis' || stageLimit === 'quarters') {
      const maxR = Math.max(...raw.map((m) => m.round_number));
      const cut = stageLimit === 'semis' ? Math.max(1, maxR - 1) : Math.max(1, maxR - 2);
      const keepIds = new Set(raw.filter((m) => m.round_number <= cut).map((m) => m.id));
      setDraft(
        raw
          .filter((m) => keepIds.has(m.id))
          .map((m) => ({
            ...m,
            next_match_id: m.next_match_id && keepIds.has(m.next_match_id) ? m.next_match_id : null,
          }))
      );
      setMsg(`Generated bracket up to ${stageLimit === 'semis' ? 'Semi-Finals' : 'Quarter-Finals'}.`);
      return;
    }
    setDraft(raw);
    setMsg(`Full bracket generated (${raw.filter((m) => m.is_bye).length} auto BYEs).`);
  };

  const handleAIMatchmake = async () => {
    if (!sport || isLocked) return;
    setAiLoading(true);
    setMsg('');
    try {
      // Pass ALL teams across ALL years so Gemini can map cross-year matches!
      const res = await generateMatchesWithAI(
        sport,
        allSportEligibleTeams,
        activeList,
        aiPrompt
      );
      setDraft(res.matches);
      setMsg(res.note);
    } finally {
      setAiLoading(false);
    }
  };

  const handlePublishLock = async () => {
    if (!sport || !draft) return;
    if (!(await confirm(`Save and LOCK this draw for ${sport.name}?`, { title: 'Lock Draw', confirmLabel: 'Save & Lock' }))) return;
    setSaving(true);
    try {
      await replaceMatchesForSport(
        sport.id,
        draft.map((m) => ({ ...m, is_locked: true }))
      );
      await onRefresh();
      setDraft(null);
      setMsg(`Draw saved and locked for ${sport.name}.`);
    } catch (err: any) {
      setMsg(err?.message || 'Could not lock draw. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlock = async () => {
    if (!sport) return;
    if (!(await confirm(`Unlock the draw for ${sport.name}?`, { title: 'Unlock Draw', confirmLabel: 'Unlock' }))) return;
    try {
      await replaceMatchesForSport(
        sport.id,
        existingMatches.map((m) => ({ ...m, is_locked: false }))
      );
      await onRefresh();
      setMsg(`Draw unlocked for ${sport.name}.`);
    } catch (err: any) {
      setMsg(err?.message || 'Could not unlock draw. Please try again.');
    }
  };

  // LEVEL 1: YEAR PLAYCARDS + CUSTOM POOLS
  if (!selectedGroup) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Matchmaking</h2>
            <p className="text-xs text-slate-500">
              Select a Year or Pool playcard to view sports, drag-and-drop match teams, or prompt Gemini AI.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleAddYear} className="btn-secondary py-1.5 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" /> New Year
            </button>
            <button type="button" onClick={handleAddPool} className="btn-primary py-1.5 px-3.5 text-xs">
              <FolderPlus className="h-3.5 w-3.5" /> New Pool
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {['All Years', ...customYears].map((yr) => {
            const count =
              yr === 'All Years'
                ? data.teams.length
                : data.teams.filter((t) => t.year === yr).length;
            return (
              <div
                key={yr}
                className="panel flex flex-col justify-between p-5 transition-all hover:border-slate-900 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGroup(yr);
                    setSelectedSportId(null);
                  }}
                  className="flex items-center gap-3.5 text-left"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
                    <YearIcon label={yr} className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {yr === 'All Years' ? 'All Years (Cross-Year)' : `${yr} Year`}
                    </h3>
                    <p className="text-xs text-slate-500">{count} registered teams</p>
                  </div>
                </button>
                {yr !== 'All Years' && (
                  <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() => handleRenameYear(yr)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                      title="Rename year"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteYear(yr)}
                      className="text-xs text-slate-400 hover:text-red-600"
                      title="Delete year"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {pools.map((pool) => (
            <div
              key={pool.id}
              className="panel flex flex-col justify-between p-5 transition-all hover:border-slate-900 hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedGroup(`pool:${pool.id}`);
                  setSelectedSportId(null);
                }}
                className="flex items-center gap-3.5 text-left"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-900 bg-slate-900 text-white">
                  <FolderPlus className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{pool.name}</h3>
                  <p className="text-xs text-slate-500">{pool.teamIds.length} team(s) in pool</p>
                </div>
              </button>
              <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => handleRenamePool(pool)}
                  className="text-xs text-slate-500 hover:text-slate-900"
                  title="Rename pool"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePool(pool)}
                  className="text-xs text-slate-400 hover:text-red-600"
                  title="Delete pool"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // LEVEL 2: SPORT PLAYCARDS INSIDE SELECTED YEAR / POOL
  if (!sport) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedGroup(null)}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Years &amp; Pools
          </button>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {activePool ? activePool.name : selectedGroup}
            </h2>
            <p className="text-xs text-slate-500">Pick a sport playcard to manage its bracket.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.sports.map((s) => {
            const teamsInScope = data.teams.filter((t) => {
              if (t.sport_id !== s.id) return false;
              if (activePool) return activePool.teamIds.includes(t.id);
              if (selectedGroup !== 'All Years') return t.year === selectedGroup;
              return true;
            });
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSportId(s.id);
                  setDraft(null);
                  setMsg('');
                }}
                className="panel flex items-center gap-3.5 p-5 text-left transition-all hover:border-slate-900 hover:shadow-md"
              >
                <SportIconBadge name={s.name} size="lg" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{s.name}</h3>
                  <p className="text-xs capitalize text-slate-500">
                    {s.gender_category} · {teamsInScope.length} team(s)
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // LEVEL 3: DRAG-AND-DROP TEAM BOARD + AI PROMPT + BRACKET
  return (
    <div className="space-y-6">
      <div className="panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedSportId(null);
                setDraft(null);
              }}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <SportIconBadge name={sport.name} size="sm" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {sport.name} ({sport.gender_category}) · {activePool?.name || selectedGroup}
              </h2>
              <p className="text-xs text-slate-500">
                Drag &amp; drop one team box onto another (or click two teams) to map a match.
              </p>
            </div>
          </div>

          {isLocked && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-medium text-white">
              <Lock className="h-3 w-3" /> Draw Locked
            </span>
          )}
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={stageLimit}
            onChange={(e) => setStageLimit(e.target.value as StageLimit)}
            disabled={isLocked}
            className="input-field text-xs"
          >
            <option value="even_pairs">Pair All (e.g. 6 → 3 Matches)</option>
            <option value="full">Full Bracket (to Final)</option>
            <option value="semis">Up to Semi-Finals only</option>
            <option value="quarters">Up to Quarter-Finals only</option>
          </select>
          <input
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            className="input-field text-xs"
            placeholder="Optional seed"
            disabled={isLocked}
          />
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={avoidSameDept}
              onChange={(e) => setAvoidSameDept(e.target.checked)}
              disabled={isLocked}
            />
            Split same dept
          </label>
          <button
            onClick={handleGenerate}
            disabled={isLocked}
            className="btn-primary py-2 px-3 text-xs"
          >
            <Shuffle className="h-3.5 w-3.5" /> Random Draw
          </button>
        </div>

        {/* Gemini Cross-Year AI Bracket Editor */}
        {!isLocked && (
          <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center">
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='Ask Gemini AI (e.g. "map 1st year CSE vs 2nd year ECE", "now ECE won and IT won so match them")'
              className="input-field bg-white text-xs"
            />
            <button
              type="button"
              onClick={handleAIMatchmake}
              disabled={aiLoading}
              className="btn-primary shrink-0 py-2 px-3.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiLoading ? 'Generating...' : 'Generate with AI'}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Teams in view: <strong className="text-slate-900">{eligibleTeams.length}</strong> (All years available for AI: {allSportEligibleTeams.length})
          </span>
          <div className="flex gap-2">
            {draft && (
              <>
                <button onClick={() => setDraft(null)} className="btn-secondary py-1 px-2.5 text-xs">
                  Discard
                </button>
                <button
                  onClick={handlePublishLock}
                  disabled={saving}
                  className="btn-primary py-1 px-3 text-xs"
                >
                  <Lock className="h-3.5 w-3.5" /> {saving ? 'Locking...' : 'Save & Lock Draw'}
                </button>
              </>
            )}
            {isLocked && !draft && (
              <button onClick={handleUnlock} className="btn-secondary py-1 px-2.5 text-xs">
                <Unlock className="h-3.5 w-3.5" /> Unlock Draw
              </button>
            )}
          </div>
        </div>

        {msg && (
          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {msg}
          </p>
        )}
      </div>

      {/* Draggable / Hold-to-Map Team Boxes */}
      <div className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-700">
            Team Boxes — Drag one box onto another (or click two) to map a match
          </p>
          {selectedPairTeamId && (
            <button
              type="button"
              onClick={() => setSelectedPairTeamId(null)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Cancel selection
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {groupTeams.map((t) => {
            const elim = t.status === 'disqualified';
            const isSelected = selectedPairTeamId === t.id;
            return (
              <div
                key={t.id}
                draggable={!elim && !isLocked}
                onDragStart={() => setDragTeamId(t.id)}
                onDragOver={(e) => {
                  if (dragTeamId && dragTeamId !== t.id && !elim && !isLocked) {
                    e.preventDefault();
                  }
                }}
                onDrop={() => {
                  if (dragTeamId && dragTeamId !== t.id && !elim && !isLocked) {
                    pairTwoTeams(dragTeamId, t.id);
                  }
                }}
                onClick={() => {
                  if (elim || isLocked) return;
                  if (!selectedPairTeamId) setSelectedPairTeamId(t.id);
                  else if (selectedPairTeamId === t.id) setSelectedPairTeamId(null);
                  else pairTwoTeams(selectedPairTeamId, t.id);
                }}
                className={`cursor-grab select-none rounded-lg border p-3 transition-all active:cursor-grabbing ${
                  elim
                    ? 'border-red-200 bg-red-50/60 text-red-700 line-through'
                    : isSelected
                    ? 'border-slate-900 bg-slate-900 text-white shadow-md'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-900 hover:shadow-sm'
                }`}
              >
                <p className="truncate text-sm font-semibold">{t.team_name}</p>
                <p className={`text-[11px] ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                  {t.department} · {t.year} Year
                </p>

                <div
                  className="mt-2.5 flex flex-wrap items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateTeam(t.id, { status: elim ? 'approved' : 'disqualified' });
                        await onRefresh();
                      } catch (err: any) {
                        setMsg(err?.message || 'Could not update team status.');
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
                      isSelected
                        ? 'border-white/25 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-slate-900'
                    }`}
                  >
                    {elim ? <RotateCcw className="h-2.5 w-2.5" /> : <Ban className="h-2.5 w-2.5" />}
                    {elim ? 'Restore' : 'Eliminate'}
                  </button>

                  {pools.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) sendTeamToPool(t.id, e.target.value);
                        e.target.value = '';
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] text-slate-700"
                    >
                      <option value="">+ Pool</option>
                      {pools.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
          {groupTeams.length === 0 && (
            <p className="col-span-full py-6 text-center text-xs text-slate-500">
              No teams in this {activePool ? 'pool' : 'year'} yet. Add teams via Teams &amp; Excel or send teams into this pool.
            </p>
          )}
        </div>
      </div>

      {/* Connected SVG Bracket Tree */}
      {activeList.length > 0 && (
        <BracketView
          sport={sport}
          matches={activeList}
          teams={data.teams}
          isDraft={Boolean(draft)}
        />
      )}
    </div>
  );
}
