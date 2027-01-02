import { useState, useMemo, useRef } from 'react';
import { Upload, Download, Trash2, Check, X, FileSpreadsheet, RefreshCw, Eye, RotateCcw, Plus, Save } from 'lucide-react';
import {
  analyzeExcelFile,
  analyzeGoogleSheetUrl,
  exportSampleTemplate,
  exportStyledExcel,
} from '../../utils/excel';
import {
  adminSaveTeamDetails,
  bulkImportTeamsAndPlayers,
  clearTeamSubmission,
  deleteTeam,
  makeId,
  updateTeam,
} from '../../lib/store';
import { useDialog } from '../AppDialog';
import type { AppDataState, ExcelAnalysisResult, Player, Team, TeamStatus } from '../../types';

const SHEET_URL_KEY = 'asm_2026_27_google_sheet_url';

interface TeamsTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

export default function TeamsTab({ data, onRefresh }: TeamsTabProps) {
  const [sportFilter, setSportFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [dragOver, setDragOver] = useState(false);
  const [analysis, setAnalysis] = useState<ExcelAnalysisResult | null>(null);
  const [discardedRows, setDiscardedRows] = useState<Set<number>>(new Set());
  const [sheetUrl, setSheetUrl] = useState(() => localStorage.getItem(SHEET_URL_KEY) || '');
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { confirm } = useDialog();

  // Team View / Edit Modal state
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [editingPlayers, setEditingPlayers] = useState<Player[]>([]);
  const [savingTeam, setSavingTeam] = useState(false);

  const openTeamEditor = (team: Team) => {
    setEditingTeam(structuredClone(team));
    setEditingPlayers(
      structuredClone(data.players.filter((p) => p.team_id === team.id))
    );
  };

  const handleSaveTeamEditor = async () => {
    if (!editingTeam) return;
    setSavingTeam(true);
    try {
      await adminSaveTeamDetails({ team: editingTeam, players: editingPlayers });
      await onRefresh();
      setEditingTeam(null);
    } finally {
      setSavingTeam(false);
    }
  };

  const handleClearTeam = async (team: Team) => {
    if (
      !(await confirm(
        `Clear all submitted players & form responses for "${team.team_name}"? The team slot will remain.`,
        { title: 'Clear Submission', confirmLabel: 'Clear', danger: true }
      ))
    )
      return;
    await clearTeamSubmission(team.id);
    if (editingTeam?.id === team.id) setEditingTeam(null);
    await onRefresh();
  };

  const sportMap = useMemo(() => new Map(data.sports.map((s) => [s.id, s])), [data.sports]);
  const departments = useMemo(() => Array.from(new Set(data.teams.map((t) => t.department))).sort(), [data.teams]);
  const years = useMemo(() => Array.from(new Set(data.teams.map((t) => t.year))).sort(), [data.teams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.teams.filter((t) => {
      if (sportFilter !== 'all' && t.sport_id !== sportFilter) return false;
      if (deptFilter !== 'all' && t.department !== deptFilter) return false;
      if (yearFilter !== 'all' && t.year !== yearFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const sp = sportMap.get(t.sport_id)?.name || '';
        const hay = `${t.team_name} ${t.captain_name} ${t.captain_email} ${t.captain_phone} ${t.department} ${sp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.teams, sportFilter, deptFilter, yearFilter, statusFilter, search, sportMap]);

  const handleFile = async (file: File) => {
    setImportMsg('');
    setImportErr('');
    setDiscardedRows(new Set());
    try {
      const result = await analyzeExcelFile(file, data.sports, data.teams);
      setAnalysis(result);
    } catch (err: any) {
      setImportErr(err?.message || 'Could not analyze file.');
    }
  };

  const handleManualSheetSync = async () => {
    if (!sheetUrl.trim()) {
      setImportErr('Paste your published Google Sheet CSV URL first.');
      return;
    }
    setSyncingSheet(true);
    setImportMsg('');
    setImportErr('');
    setDiscardedRows(new Set());
    try {
      localStorage.setItem(SHEET_URL_KEY, sheetUrl.trim());
      const result = await analyzeGoogleSheetUrl(sheetUrl, data.sports, data.teams);
      setAnalysis(result);
      setImportMsg(
        `Fetched ${result.totalRows} row(s) for review. Discard any duplicates or unwanted rows, then click Commit.`
      );
    } catch (err: any) {
      setImportErr(err?.message || 'Failed to fetch Google Sheet.');
    } finally {
      setSyncingSheet(false);
    }
  };

  const toggleDiscardRow = (rowIndex: number) => {
    setDiscardedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const discardAllFlagged = () => {
    if (!analysis) return;
    setDiscardedRows(
      new Set(analysis.rows.filter((r) => !r.valid).map((r) => r.rowIndex))
    );
  };

  const stagedRowsToCommit = analysis
    ? analysis.rows.filter((r) => r.valid && !discardedRows.has(r.rowIndex))
    : [];

  const handleConfirmImport = async () => {
    if (!analysis || stagedRowsToCommit.length === 0) return;
    setImporting(true);
    setImportMsg('');
    setImportErr('');
    try {
      const sportByName = new Map(data.sports.map((s) => [s.name.trim().toLowerCase(), s]));

      const teamMap = new Map<string, any>();
      const players: any[] = [];

      for (const r of stagedRowsToCommit) {
        const sp = sportByName.get(r.sportName.trim().toLowerCase());
        if (!sp) continue;
        const key = `${sp.id}::${r.teamName.toLowerCase()}`;
        if (!teamMap.has(key)) {
          teamMap.set(key, {
            sport_id: sp.id,
            team_name: r.teamName,
            department: r.department,
            year: r.year,
            captain_name: r.captainName,
            captain_email: r.captainEmail || 'imported@college.edu',
            captain_phone: r.captainPhone,
            status: 'pending',
          });
        }
        if (analysis.mode === 'roster_list' && r.playerName && r.rollNo) {
          players.push({
            sport_id: sp.id,
            team_name: r.teamName,
            name: r.playerName,
            roll_no: r.rollNo,
            department: r.department,
            year: r.year,
            phone: r.captainPhone,
            is_captain: false,
            is_substitute: Boolean(r.isSubstitute),
          });
        }
      }

      const res = await bulkImportTeamsAndPlayers({
        teams: Array.from(teamMap.values()),
        players,
      });
      await onRefresh();
      setImportMsg(
        `Committed ${res.insertedTeams} new team(s) and ${res.insertedPlayers} player(s) as Pending for approval.`
      );
      setAnalysis(null);
      setDiscardedRows(new Set());
    } catch (err: any) {
      setImportErr(err?.message || 'Commit failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportFiltered = () => {
    const activeSport = sportFilter !== 'all' ? sportMap.get(sportFilter) : undefined;
    const formQuestions = activeSport
      ? (activeSport.form_schema || []).filter((q) => q.type !== 'section')
      : [];
    exportStyledExcel(
      [
        {
          sheetName: 'Teams_Filtered',
          data: filtered.map((t, i) => {
            const row: Record<string, string | number> = {
              'S.No': i + 1,
              Sport: sportMap.get(t.sport_id)?.name || '-',
              'Team Name': t.team_name,
              Department: t.department,
              Year: t.year,
              Captain: t.captain_name,
              Email: t.captain_email,
              Phone: t.captain_phone,
              Status: t.status,
              Submitted: t.is_submitted ? 'Yes' : 'No',
              'Bonus Marks': t.bonus_marks,
            };
            for (const q of formQuestions) {
              if (q.sub_fields && q.sub_fields.length > 0) {
                for (const sf of q.sub_fields) {
                  const v = t.form_responses?.[`${q.id}__${sf.id}`];
                  row[`${q.label} - ${sf.label}`] = Array.isArray(v) ? v.join(', ') : v || '';
                }
              } else {
                const v = t.form_responses?.[q.id];
                row[q.label] = Array.isArray(v) ? v.join(', ') : v || '';
              }
            }
            return row;
          }),
        },
      ],
      'Sports_Meet_Teams_Filtered.xlsx'
    );
  };

  const setStatus = async (teamId: string, status: TeamStatus) => {
    await updateTeam(teamId, { status });
    await onRefresh();
  };

  const setBonus = async (teamId: string, value: string) => {
    const num = Number(value);
    if (Number.isNaN(num)) return;
    await updateTeam(teamId, { bonus_marks: num });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Google Sheet Manual Sync (Staged Review Before Commit) */}
      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-slate-900">
              Google Sheet Manual Sync (Staged Review)
            </p>
            <p className="text-xs text-slate-500">
              Live Realtime stays active for committed data. Manual Sync holds fetched rows below so you can discard duplicates before clicking Commit.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={sheetUrl}
            onChange={(e) => setSheetUrl(e.target.value)}
            placeholder="Paste published Google Sheet CSV URL (File → Share → Publish to web → CSV)"
            className="input-field text-xs"
          />
          <button
            type="button"
            onClick={handleManualSheetSync}
            disabled={syncingSheet}
            className="btn-primary shrink-0 py-2 px-4 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingSheet ? 'animate-spin' : ''}`} />
            {syncingSheet ? 'Fetching...' : 'Manual Sync'}
          </button>
        </div>
      </div>

      {/* Excel Drop Zone & Analyzer */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        className={`panel border-dashed p-5 transition-colors ${
          dragOver ? 'border-slate-900 bg-slate-50' : 'border-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-5 w-5 text-slate-500" />
            <div>
              <p className="text-sm font-medium text-slate-900">
                Drop an Excel sheet (.xlsx / .csv) to analyze & import
              </p>
              <p className="text-xs text-slate-500">
                Auto-detects columns, validates sports, flags duplicates, and previews before saving.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => exportSampleTemplate(data.sports)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Template
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <Upload className="h-3.5 w-3.5" /> Select File
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {importErr && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {importErr}
          </p>
        )}
        {importMsg && (
          <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">
            {importMsg}
          </p>
        )}

        {analysis && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">{analysis.fileName}</span> ·{' '}
                <span className="font-medium text-slate-800">{stagedRowsToCommit.length} ready to commit</span> ·{' '}
                {analysis.invalidRows} flagged · {analysis.duplicateCount} duplicates · {discardedRows.size} discarded
              </div>
              <div className="flex flex-wrap gap-2">
                {analysis.invalidRows > 0 && (
                  <button
                    type="button"
                    onClick={discardAllFlagged}
                    className="btn-secondary py-1 px-2.5 text-xs"
                  >
                    Discard Flagged
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAnalysis(null);
                    setDiscardedRows(new Set());
                  }}
                  className="btn-secondary py-1 px-2.5 text-xs"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={importing || stagedRowsToCommit.length === 0}
                  className="btn-primary py-1 px-3 text-xs"
                >
                  {importing ? 'Committing...' : `Commit ${stagedRowsToCommit.length} Row(s)`}
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Sport</th>
                    <th className="px-3 py-2">Team</th>
                    <th className="px-3 py-2">Dept</th>
                    <th className="px-3 py-2">Captain / Player</th>
                    <th className="px-3 py-2">Check</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analysis.rows.slice(0, 100).map((r) => {
                    const isDiscarded = discardedRows.has(r.rowIndex);
                    return (
                      <tr
                        key={r.rowIndex}
                        className={
                          isDiscarded
                            ? 'bg-slate-50 text-slate-400 line-through'
                            : r.valid
                            ? ''
                            : 'bg-red-50/50'
                        }
                      >
                        <td className="px-3 py-1.5 text-slate-500">{r.rowIndex}</td>
                        <td className="px-3 py-1.5">{r.sportName || '-'}</td>
                        <td className="px-3 py-1.5 font-medium">{r.teamName || '-'}</td>
                        <td className="px-3 py-1.5">{r.department}</td>
                        <td className="px-3 py-1.5">{r.playerName || r.captainName}</td>
                        <td className="px-3 py-1.5">
                          {isDiscarded ? (
                            <span className="text-slate-400 no-underline">Discarded</span>
                          ) : r.valid ? (
                            <span className="text-emerald-700">Ready</span>
                          ) : (
                            <span className="text-red-700">{r.issues.join('; ')}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleDiscardRow(r.rowIndex)}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 no-underline hover:border-slate-900"
                          >
                            {isDiscarded ? 'Restore' : 'Discard'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Filters & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-5">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field"
            placeholder="Search team or captain..."
          />
          <select value={sportFilter} onChange={(e) => setSportFilter(e.target.value)} className="input-field">
            <option value="all">All Sports</option>
            {data.sports.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field">
            <option value="all">All Depts</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="input-field">
            <option value="all">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field">
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <button onClick={handleExportFiltered} className="btn-secondary py-2 px-3 text-xs">
          <Download className="h-3.5 w-3.5" /> Export ({filtered.length})
        </button>
      </div>

      {/* Teams Table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Sport</th>
                <th className="px-4 py-3">Dept / Year</th>
                <th className="px-4 py-3">Captain</th>
                <th className="px-4 py-3">Bonus Marks</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">{t.team_name}</td>
                  <td className="px-4 py-3 text-slate-600">{sportMap.get(t.sport_id)?.name || '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{t.department} · {t.year}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{t.captain_name}</div>
                    <div className="text-[11px] text-slate-500">{t.captain_email}</div>
                    {t.captain_phone && (
                      <div className="text-[11px] text-slate-400">{t.captain_phone}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      defaultValue={t.bonus_marks}
                      onBlur={(e) => setBonus(t.id, e.target.value)}
                      className="input-field w-20 py-1 text-xs"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                        t.status === 'approved'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : t.status === 'rejected'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => openTeamEditor(t)}
                        title="View / Edit team"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-900 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setStatus(t.id, 'approved')}
                        title="Approve"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-900 hover:text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setStatus(t.id, 'rejected')}
                        title="Reject"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-red-600 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleClearTeam(t)}
                        title="Clear submitted details"
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          if (!(await confirm(`Delete team "${t.team_name}"?`, { title: 'Delete Team', confirmLabel: 'Delete', danger: true }))) return;
                          await deleteTeam(t.id);
                          await onRefresh();
                        }}
                        title="Delete team"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    No teams match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Team View & Edit Modal */}
      {editingTeam && (() => {
        const sport = sportMap.get(editingTeam.sport_id);
        const questions = (sport?.form_schema || []).filter((q) => q.type !== 'section');
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
            onClick={() => setEditingTeam(null)}
          >
            <div
              className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Edit Team — {editingTeam.team_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {sport?.name || 'Sport'} · {editingTeam.is_submitted ? 'Submitted (Final)' : 'Not submitted yet'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-700">
                    Submitted by: <span className="font-mono">{editingTeam.captain_email}</span>
                    {editingTeam.submitted_at
                      ? ` · ${new Date(editingTeam.submitted_at).toLocaleString()}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTeam(null)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-6 p-6">
                {/* Team Fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Team Name</label>
                    <input
                      value={editingTeam.team_name}
                      onChange={(e) => setEditingTeam({ ...editingTeam, team_name: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                    <input
                      value={editingTeam.department}
                      onChange={(e) => setEditingTeam({ ...editingTeam, department: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Year</label>
                    <input
                      value={editingTeam.year}
                      onChange={(e) => setEditingTeam({ ...editingTeam, year: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Captain Name</label>
                    <input
                      value={editingTeam.captain_name}
                      onChange={(e) => setEditingTeam({ ...editingTeam, captain_name: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Captain Phone</label>
                    <input
                      value={editingTeam.captain_phone}
                      onChange={(e) => setEditingTeam({ ...editingTeam, captain_phone: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                    <select
                      value={editingTeam.status}
                      onChange={(e) =>
                        setEditingTeam({ ...editingTeam, status: e.target.value as TeamStatus })
                      }
                      className="input-field text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                      <option value="disqualified">Eliminated</option>
                    </select>
                  </div>
                </div>

                {/* Submission Lock Toggle (Admin Only) */}
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingTeam.is_submitted)}
                    onChange={(e) =>
                      setEditingTeam({ ...editingTeam, is_submitted: e.target.checked })
                    }
                  />
                  Keep submission locked (uncheck to allow captain to resubmit)
                </label>

                {/* Editable Player Roster */}
                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Players ({editingPlayers.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPlayers((prev) => [
                          ...prev,
                          {
                            id: makeId('pl'),
                            team_id: editingTeam.id,
                            sport_id: editingTeam.sport_id,
                            name: '',
                            roll_no: '',
                            department: editingTeam.department,
                            year: editingTeam.year,
                            phone: '',
                            is_captain: prev.length === 0,
                            is_substitute: false,
                          },
                        ])
                      }
                      className="btn-secondary py-1 px-2.5 text-[11px]"
                    >
                      <Plus className="h-3 w-3" /> Add Player
                    </button>
                  </div>

                  {editingPlayers.map((p, idx) => (
                    <div key={p.id} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                      <input
                        value={p.name}
                        onChange={(e) =>
                          setEditingPlayers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        placeholder="Player name"
                        className="input-field py-1.5 text-xs sm:col-span-5"
                      />
                      <input
                        value={p.roll_no}
                        onChange={(e) =>
                          setEditingPlayers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, roll_no: e.target.value } : row))
                          )
                        }
                        placeholder="Roll No"
                        className="input-field py-1.5 text-xs uppercase sm:col-span-3"
                      />
                      <input
                        value={p.phone}
                        onChange={(e) =>
                          setEditingPlayers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, phone: e.target.value } : row))
                          )
                        }
                        placeholder="Phone"
                        className="input-field py-1.5 text-xs sm:col-span-3"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingPlayers((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="flex justify-center text-slate-400 hover:text-red-600 sm:col-span-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Custom Form Responses */}
                {questions.length > 0 && (
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    <h4 className="text-xs font-semibold text-slate-800">Form Responses</h4>
                    {questions.map((q) => {
                      if (q.sub_fields && q.sub_fields.length > 0) {
                        return (
                          <div key={q.id} className="space-y-1.5">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {q.label}
                            </label>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              {q.sub_fields.map((sf) => {
                                const key = `${q.id}__${sf.id}`;
                                const val = editingTeam.form_responses?.[key];
                                const str = Array.isArray(val) ? val.join(', ') : val || '';
                                return (
                                  <input
                                    key={sf.id}
                                    value={str}
                                    placeholder={sf.label}
                                    onChange={(e) =>
                                      setEditingTeam({
                                        ...editingTeam,
                                        form_responses: {
                                          ...(editingTeam.form_responses || {}),
                                          [key]: e.target.value,
                                        },
                                      })
                                    }
                                    className="input-field py-1.5 text-xs"
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      }
                      const val = editingTeam.form_responses?.[q.id];
                      const str = Array.isArray(val) ? val.join(', ') : val || '';
                      return (
                        <div key={q.id}>
                          <label className="mb-1 block text-[11px] font-medium text-slate-500">
                            {q.label}
                          </label>
                          <input
                            value={str}
                            onChange={(e) =>
                              setEditingTeam({
                                ...editingTeam,
                                form_responses: {
                                  ...(editingTeam.form_responses || {}),
                                  [q.id]: e.target.value,
                                },
                              })
                            }
                            className="input-field py-1.5 text-xs"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleClearTeam(editingTeam)}
                      className="btn-secondary py-1.5 px-3 text-xs text-amber-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Clear Submission
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirm(`Delete team "${editingTeam.team_name}"?`, { title: 'Delete Team', confirmLabel: 'Delete', danger: true }))) return;
                        await deleteTeam(editingTeam.id);
                        setEditingTeam(null);
                        await onRefresh();
                      }}
                      className="btn-secondary py-1.5 px-3 text-xs text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Team
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveTeamEditor}
                    disabled={savingTeam}
                    className="btn-primary py-1.5 px-4 text-xs"
                  >
                    <Save className="h-3.5 w-3.5" /> {savingTeam ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
