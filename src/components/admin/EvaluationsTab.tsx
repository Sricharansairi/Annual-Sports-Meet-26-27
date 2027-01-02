import { useState, useMemo } from 'react';
import { Trophy, Save } from 'lucide-react';
import { updateMatch, updateTeam } from '../../lib/store';
import { computeStandings } from '../../utils/matchmaker';
import { SportIconBadge } from '../SportIcon';
import type { AppDataState, Match, MatchStatus } from '../../types';

interface EvaluationsTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

export default function EvaluationsTab({ data, onRefresh }: EvaluationsTabProps) {
  const [sportId, setSportId] = useState(data.sports[0]?.id || 'all');
  const [yearFilter, setYearFilter] = useState('all');
  const [mode, setMode] = useState<'team_scores' | 'match_scores' | 'leaderboard'>('team_scores');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState('');

  const sportMap = useMemo(() => new Map(data.sports.map((s) => [s.id, s])), [data.sports]);
  const teamMap = useMemo(() => new Map(data.teams.map((t) => [t.id, t])), [data.teams]);

  const availableYears = useMemo(() => {
    const set = new Set<string>(['1st', '2nd', '3rd', '4th']);
    (data.settings.custom_years || []).forEach((y) => set.add(y));
    data.teams.forEach((t) => {
      if (t.year) set.add(t.year);
    });
    return Array.from(set);
  }, [data.settings.custom_years, data.teams]);

  const filteredTeams = useMemo(
    () =>
      data.teams.filter(
        (t) =>
          (sportId === 'all' || t.sport_id === sportId) &&
          (yearFilter === 'all' || t.year === yearFilter)
      ),
    [data.teams, sportId, yearFilter]
  );

  const filteredMatches = useMemo(
    () =>
      data.matches.filter(
        (m) => !m.is_bye && (sportId === 'all' || m.sport_id === sportId)
      ),
    [data.matches, sportId]
  );

  const standings = useMemo(
    () => computeStandings(data.sports, filteredTeams, filteredMatches, sportId),
    [data.sports, filteredTeams, filteredMatches, sportId]
  );

  const saveTeamScore = async (teamId: string, bonus: string, notes: string) => {
    setSavingId(teamId);
    setSavedMsg('');
    try {
      await updateTeam(teamId, { bonus_marks: Number(bonus) || 0, notes });
      await onRefresh();
      setSavedMsg('Team evaluation score saved.');
    } catch (err: any) {
      setSavedMsg(err?.message || 'Could not save team score. Please retry.');
    } finally {
      setSavingId(null);
    }
  };

  const saveMatchScore = async (
    match: Match,
    scoreA: string,
    scoreB: string,
    status: MatchStatus,
    winnerId: string
  ) => {
    setSavingId(match.id);
    setSavedMsg('');
    try {
      const sa = scoreA === '' ? null : Number(scoreA);
      const sb = scoreB === '' ? null : Number(scoreB);
      let computedWinner: string | null = winnerId || null;
      if (!computedWinner && status === 'completed' && sa !== null && sb !== null) {
        if (sa > sb) computedWinner = match.team_a_id;
        else if (sb > sa) computedWinner = match.team_b_id;
      }
      await updateMatch(match.id, { score_a: sa, score_b: sb, status, winner_id: computedWinner });
      if (status === 'completed' && computedWinner && match.next_match_id) {
        await updateMatch(
          match.next_match_id,
          match.next_match_slot === 'A'
            ? { team_a_id: computedWinner }
            : { team_b_id: computedWinner }
        );
      }
      await onRefresh();
      setSavedMsg('Match score saved & leaderboard updated.');
    } catch (err: any) {
      setSavedMsg(err?.message || 'Could not save match score. Please retry.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Evaluations Panel</h2>
          <p className="text-xs text-slate-500">
            Assign team scores/marks, record match results, and track the live leaderboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sportId}
            onChange={(e) => setSportId(e.target.value)}
            className="input-field w-48 py-1.5 text-xs"
          >
            <option value="all">All Sports</option>
            {data.sports.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.gender_category})
              </option>
            ))}
          </select>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="input-field w-32 py-1.5 text-xs"
          >
            <option value="all">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr} Year
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2.5">
        {(
          [
            { id: 'team_scores', label: `Team Scores (${filteredTeams.length})` },
            { id: 'match_scores', label: `Match Results (${filteredMatches.length})` },
            { id: 'leaderboard', label: 'Live Leaderboard' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`rounded-full border px-3.5 py-1 text-xs font-medium transition-colors ${
              mode === m.id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {savedMsg && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {savedMsg}
        </p>
      )}

      {/* 1. Team Score / Marks Entry */}
      {mode === 'team_scores' && (
        <div className="space-y-2.5">
          {filteredTeams.map((t) => (
            <TeamScoreRow
              key={t.id}
              team={t}
              sportName={sportMap.get(t.sport_id)?.name || ''}
              saving={savingId === t.id}
              onSave={saveTeamScore}
            />
          ))}
          {filteredTeams.length === 0 && (
            <div className="panel py-12 text-center text-sm text-slate-500">
              No teams match the current filter.
            </div>
          )}
        </div>
      )}

      {/* 2. Match Results Entry */}
      {mode === 'match_scores' && (
        <div className="space-y-2.5">
          {filteredMatches.map((m) => (
            <MatchScoreRow
              key={m.id}
              match={m}
              sportName={sportMap.get(m.sport_id)?.name || ''}
              teamAName={m.team_a_id ? teamMap.get(m.team_a_id)?.team_name || 'TBD' : 'TBD'}
              teamBName={m.team_b_id ? teamMap.get(m.team_b_id)?.team_name || 'TBD' : 'TBD'}
              saving={savingId === m.id}
              onSave={saveMatchScore}
            />
          ))}
          {filteredMatches.length === 0 && (
            <div className="panel py-12 text-center text-sm text-slate-500">
              No matches scheduled yet. Generate a draw in Matchmaking first.
            </div>
          )}
        </div>
      )}

      {/* 3. Live Leaderboard */}
      {mode === 'leaderboard' && (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Sport</th>
                  <th className="px-4 py-3">Dept</th>
                  <th className="px-4 py-3 text-center">P</th>
                  <th className="px-4 py-3 text-center">W</th>
                  <th className="px-4 py-3 text-center">L</th>
                  <th className="px-4 py-3 text-center">Score / Bonus</th>
                  <th className="px-4 py-3 text-right">Total Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {standings.map((s) => (
                  <tr key={s.team_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-500">
                      {s.rank === 1 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Trophy className="h-3.5 w-3.5 text-amber-500" /> #1
                        </span>
                      ) : (
                        `#${s.rank}`
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.team_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.sport_name}</td>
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
    </div>
  );
}

function TeamScoreRow({
  team,
  sportName,
  saving,
  onSave,
}: {
  team: AppDataState['teams'][number];
  sportName: string;
  saving: boolean;
  onSave: (teamId: string, bonus: string, notes: string) => void;
}) {
  const [score, setScore] = useState(String(team.bonus_marks || 0));
  const [notes, setNotes] = useState(team.notes || '');

  return (
    <div className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3">
        <SportIconBadge name={sportName} size="sm" />
        <div>
          <p className="text-sm font-semibold text-slate-900">{team.team_name}</p>
          <p className="text-[11px] text-slate-500">
            {sportName} · {team.department} · {team.year} Year
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          className="input-field w-24 text-center text-xs font-medium"
          placeholder="Score"
        />
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="input-field w-52 text-xs"
          placeholder="Remarks (optional)"
        />
        <button
          type="button"
          onClick={() => onSave(team.id, score, notes)}
          disabled={saving}
          className="btn-primary py-1.5 px-3 text-xs"
        >
          <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  );
}

function MatchScoreRow({
  match,
  sportName,
  teamAName,
  teamBName,
  saving,
  onSave,
}: {
  match: Match;
  sportName: string;
  teamAName: string;
  teamBName: string;
  saving: boolean;
  onSave: (m: Match, sa: string, sb: string, st: MatchStatus, w: string) => void;
}) {
  const [sa, setSa] = useState(match.score_a !== null ? String(match.score_a) : '');
  const [sb, setSb] = useState(match.score_b !== null ? String(match.score_b) : '');
  const [status, setStatus] = useState<MatchStatus>(match.status);
  const [winner, setWinner] = useState(match.winner_id || '');

  return (
    <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <p className="text-[11px] text-slate-500">
          M{match.match_number} · {sportName} · Round {match.round_number}
        </p>
        <p className="text-sm font-medium text-slate-900">
          {teamAName} <span className="font-normal text-slate-400">vs</span> {teamBName}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          value={sa}
          onChange={(e) => setSa(e.target.value)}
          placeholder="A"
          className="input-field w-20 text-center text-xs"
        />
        <span className="text-xs text-slate-400">–</span>
        <input
          type="number"
          value={sb}
          onChange={(e) => setSb(e.target.value)}
          placeholder="B"
          className="input-field w-20 text-center text-xs"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as MatchStatus)}
          className="input-field w-32 text-xs"
        >
          <option value="scheduled">Scheduled</option>
          <option value="live">Live</option>
          <option value="completed">Completed</option>
        </select>
        <select
          value={winner}
          onChange={(e) => setWinner(e.target.value)}
          className="input-field w-36 text-xs"
        >
          <option value="">Auto winner</option>
          {match.team_a_id && <option value={match.team_a_id}>{teamAName}</option>}
          {match.team_b_id && <option value={match.team_b_id}>{teamBName}</option>}
        </select>
        <button
          type="button"
          onClick={() => onSave(match, sa, sb, status, winner)}
          disabled={saving}
          className="btn-primary py-1.5 px-3 text-xs"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  );
}
