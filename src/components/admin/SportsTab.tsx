import { useState } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Users,
  MapPin,
  Layers,
  Copy,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  Download,
  Eye,
  RotateCcw,
  Save,
} from 'lucide-react';
import GhostInput from '../GhostInput';
import {
  makeId,
  upsertSport,
  deleteSport,
  updateTeam,
  deleteTeam,
  clearTeamSubmission,
  adminSaveTeamDetails,
  updateSiteSettings,
} from '../../lib/store';
import { exportStyledExcel } from '../../utils/excel';
import { detectHighestPlayerNumber } from '../../utils/smartSuggestions';
import { useDialog } from '../AppDialog';
import SportDetailsTab from './SportDetailsTab';
import type {
  AppDataState,
  FormQuestion,
  FormQuestionType,
  FormSubField,
  GenderCategory,
  SavedFormPreset,
  Sport,
  Team,
  Player,
  TeamStatus,
  TournamentFormat,
} from '../../types';

const PRESETS_KEY = 'asm_2026_27_form_presets_v1';

function loadPresets(): SavedFormPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    return raw ? (JSON.parse(raw) as SavedFormPreset[]) : [];
  } catch {
    return [];
  }
}

function savePresetsToStorage(presets: SavedFormPreset[]): void {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

interface SportsTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

const QUESTION_TYPES: Array<{ value: FormQuestionType; label: string }> = [
  { value: 'short_text', label: 'Short answer' },
  { value: 'long_text', label: 'Paragraph' },
  { value: 'multiple_choice', label: 'Multiple choice' },
  { value: 'checkboxes', label: 'Checkboxes' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'number', label: 'Number' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone number' },
  { value: 'date', label: 'Date' },
];

const NEEDS_OPTIONS: FormQuestionType[] = [
  'multiple_choice',
  'checkboxes',
  'dropdown',
];

const EMPTY_FORM: Omit<Sport, 'id'> = {
  name: '',
  gender_category: 'men',
  min_players: 6,
  max_players: 6,
  max_substitutes: 0,
  max_teams: 16,
  format: 'knockout',
  points_win: 2,
  points_draw: 1,
  points_loss: 0,
  score_label: 'Points',
  registration_open: true,
  is_published: false,
  venue: '',
  rules: '',
  form_schema: [],
};

type SportSubTab = 'questions' | 'registrations' | 'settings';

export default function SportsTab({ data, onRefresh }: SportsTabProps) {
  const [sectionView, setSectionView] = useState<'manage' | 'details'>('manage');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<SportSubTab>('questions');
  const [form, setForm] = useState<Omit<Sport, 'id'>>(EMPTY_FORM);
  const [showPanel, setShowPanel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [presets, setPresets] = useState<SavedFormPreset[]>(() =>
    data.settings.form_presets && data.settings.form_presets.length > 0
      ? data.settings.form_presets
      : loadPresets()
  );
  const [presetMsg, setPresetMsg] = useState('');
  const { confirm, prompt } = useDialog();

  // Inline Team View / Edit Modal state inside Sport Registrations
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [editingPlayers, setEditingPlayers] = useState<Player[]>([]);
  const [savingTeam, setSavingTeam] = useState(false);

  const openTeamEditor = (t: Team) => {
    setEditingTeam(structuredClone(t));
    setEditingPlayers(
      structuredClone(data.players.filter((p) => p.team_id === t.id))
    );
  };

  const handleSaveTeamEditor = async () => {
    if (!editingTeam) return;
    setSavingTeam(true);
    try {
      await adminSaveTeamDetails({ team: editingTeam, players: editingPlayers });
      await onRefresh();
      setEditingTeam(null);
    } catch (err: any) {
      setSaveError(err?.message || 'Could not save team changes.');
    } finally {
      setSavingTeam(false);
    }
  };

  const handleClearTeam = async (t: Team) => {
    const ok = await confirm(
      `Clear all submitted players & form responses for "${t.team_name}"? The team slot will remain.`,
      { title: 'Clear Submission', confirmLabel: 'Clear', danger: true }
    );
    if (!ok) return;
    try {
      await clearTeamSubmission(t.id);
      if (editingTeam?.id === t.id) setEditingTeam(null);
      await onRefresh();
    } catch (err: any) {
      setSaveError(err?.message || 'Could not clear submission.');
    }
  };

  const handleDeleteTeam = async (t: Team) => {
    const ok = await confirm(`Delete team "${t.team_name}" permanently?`, {
      title: 'Delete Team',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteTeam(t.id);
      if (editingTeam?.id === t.id) setEditingTeam(null);
      await onRefresh();
    } catch (err: any) {
      setSaveError(err?.message || 'Could not delete team.');
    }
  };

  const questions = form.form_schema || [];
  const sportTeams = editingId ? data.teams.filter((t) => t.sport_id === editingId) : [];
  const highestPlayer = detectHighestPlayerNumber(questions);
  const sportNameSuggestions = [
    'Cricket',
    'Volleyball',
    'Tug of War',
    'Basketball',
    'Kabaddi',
    'Kho-Kho',
    'Throwball',
    'Badminton',
    'Table Tennis',
    'Chess',
    'Carroms',
    'Athletics',
    'Football',
  ];
  const questionSuggestions = [
    `Player ${highestPlayer + 1} Name`,
    `Player ${highestPlayer + 1} Roll No`,
    `Player ${highestPlayer + 1} Phone`,
    'Team Name',
    'Captain Name',
    'Captain Roll No',
    'Captain Contact Number',
    'Department',
    'Year',
    'Jersey Size',
    'Jersey Color',
    'Experience Level',
    'Medical Notes',
    ...Array.from({ length: Math.max(form.max_players, 12) }, (_, i) => `Player ${i + 1} Name`),
    ...Array.from({ length: Math.max(form.max_players, 12) }, (_, i) => `Player ${i + 1} Roll No`),
  ];
  const venueSuggestions = [
    'Main Ground',
    'Volleyball Court 1',
    'Volleyball Court 2',
    'Basketball Court',
    'Kabaddi Mat A',
    'Kho-Kho Ground',
    'Throwball Court 1',
    'Central Lawn',
    'Indoor Stadium',
    'Auditorium',
  ];
  const scoreSuggestions = ['Points', 'Runs', 'Sets', 'Goals', 'Pulls', 'Rounds', 'Time'];

  const setQuestions = (updater: (prev: FormQuestion[]) => FormQuestion[]) => {
    setForm((prev) => ({
      ...prev,
      form_schema: updater(prev.form_schema || []),
    }));
  };

  const getNextSequentialQuestion = (list: FormQuestion[]): Omit<FormQuestion, 'id'> => {
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      if (q.type === 'section') continue;
      const m = q.label.trim().match(/^(.*?)(\d+)(\s*.*)$/);
      if (m) {
        const nextNum = parseInt(m[2], 10) + 1;
        return {
          label: `${m[1]}${nextNum}${m[3] || ''}`.trim(),
          description: '',
          type: q.type,
          required: q.required,
          options: q.options ? [...q.options] : ['Option 1'],
        };
      }
      break;
    }
    return {
      label: '',
      description: '',
      type: 'short_text',
      required: false,
      options: ['Option 1'],
    };
  };

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        id: makeId('q'),
        ...getNextSequentialQuestion(prev),
      },
    ]);
  };

  const addSection = () => {
    const sectionCount = questions.filter((q) => q.type === 'section').length;
    setQuestions((prev) => [
      ...prev,
      {
        id: makeId('sec'),
        label: `Section ${sectionCount + 2}`,
        description: '',
        type: 'section',
        required: false,
      },
    ]);
  };

  const updateQuestion = (id: string, patch: Partial<FormQuestion>) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...patch };
        if (
          patch.type &&
          NEEDS_OPTIONS.includes(patch.type) &&
          (!next.options || next.options.length === 0)
        ) {
          next.options = ['Option 1'];
        }
        return next;
      })
    );
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const duplicateQuestion = (idx: number) => {
    setQuestions((prev) => {
      const src = prev[idx];
      let nextLabel = src.label;
      if (src.type !== 'section') {
        const m = src.label.trim().match(/^(.*?)(\d+)(\s*.*)$/);
        if (m) {
          nextLabel = `${m[1]}${parseInt(m[2], 10) + 1}${m[3] || ''}`.trim();
        }
      }
      const copy: FormQuestion = {
        ...structuredClone(src),
        id: makeId(src.type === 'section' ? 'sec' : 'q'),
        label: nextLabel,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const deleteQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const addSubField = (qId: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const currentSubs = q.sub_fields || [];
        const defaultLabel =
          currentSubs.length === 0
            ? 'Name'
            : currentSubs.length === 1
            ? 'Roll No'
            : currentSubs.length === 2
            ? 'Phone'
            : `Field ${currentSubs.length + 1}`;
        const defaultType: FormSubField['type'] =
          defaultLabel === 'Phone' ? 'phone' : 'short_text';
        return {
          ...q,
          sub_fields: [
            ...currentSubs,
            { id: makeId('sf'), label: defaultLabel, type: defaultType },
          ],
        };
      })
    );
  };

  const updateSubField = (qId: string, sfId: string, patch: Partial<FormSubField>) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? {
              ...q,
              sub_fields: (q.sub_fields || []).map((sf) =>
                sf.id === sfId ? { ...sf, ...patch } : sf
              ),
            }
          : q
      )
    );
  };

  const removeSubField = (qId: string, sfId: string) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? { ...q, sub_fields: (q.sub_fields || []).filter((sf) => sf.id !== sfId) }
          : q
      )
    );
  };

  const handleSaveAsPreset = async () => {
    if (questions.length === 0) {
      setPresetMsg('Add at least one question before saving a preset.');
      return;
    }
    const name = await prompt(
      'Enter a name for this saved form preset (e.g. Standard Team Sheet):',
      form.name ? `${form.name} Preset` : 'Team Form Preset',
      { title: 'Save Form Preset', confirmLabel: 'Save Preset' }
    );
    if (!name || !name.trim()) return;
    const preset: SavedFormPreset = {
      id: makeId('preset'),
      name: name.trim(),
      questions: structuredClone(questions),
      created_at: new Date().toISOString(),
    };
    const next = [preset, ...presets];
    setPresets(next);
    savePresetsToStorage(next);
    void updateSiteSettings({ form_presets: next }).catch(() => {});
    setPresetMsg(`Saved preset "${preset.name}". You can apply it to any sport.`);
  };

  const handleApplyPreset = (preset: SavedFormPreset, mode: 'replace' | 'append' = 'append') => {
    const cloned = structuredClone(preset.questions).map((q) => ({
      ...q,
      id: makeId(q.type === 'section' ? 'sec' : 'q'),
      sub_fields: q.sub_fields?.map((sf) => ({ ...sf, id: makeId('sf') })),
    }));
    setQuestions((prev) => (mode === 'replace' ? cloned : [...prev, ...cloned]));
    setPresetMsg(`Applied preset "${preset.name}" (${cloned.length} items). Click Save Sport to confirm.`);
  };

  const handleDeletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    savePresetsToStorage(next);
    void updateSiteSettings({ form_presets: next }).catch(() => {});
  };

  const addOption = (qId: string) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? {
              ...q,
              options: [...(q.options || []), `Option ${(q.options?.length || 0) + 1}`],
            }
          : q
      )
    );
  };

  const updateOption = (qId: string, optIdx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? {
              ...q,
              options: (q.options || []).map((o, i) => (i === optIdx ? val : o)),
            }
          : q
      )
    );
  };

  const removeOption = (qId: string, optIdx: number) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? { ...q, options: (q.options || []).filter((_, i) => i !== optIdx) }
          : q
      )
    );
  };

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSubTab('questions');
    setSaveError('');
    setSaveSuccess('');
    setShowPanel(true);
  };

  const openSport = (sport: Sport, initialSub: SportSubTab = 'questions') => {
    setEditingId(sport.id);
    setSaveError('');
    setSaveSuccess('');
    setForm({
      name: sport.name,
      gender_category: sport.gender_category,
      min_players: sport.min_players,
      max_players: sport.max_players,
      max_substitutes: sport.max_substitutes,
      max_teams: sport.max_teams,
      format: sport.format,
      points_win: sport.points_win,
      points_draw: sport.points_draw,
      points_loss: sport.points_loss,
      score_label: sport.score_label,
      registration_open: sport.registration_open,
      is_published: sport.is_published ?? false,
      venue: sport.venue,
      rules: sport.rules,
      form_schema: sport.form_schema ? structuredClone(sport.form_schema) : [],
    });
    setSubTab(initialSub);
    setShowPanel(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    setSaveSuccess('');

    if (!form.name.trim()) {
      setSubTab('questions');
      setSaveError('Please enter a Sport Name before saving.');
      return;
    }

    if (form.max_players < form.min_players) {
      setSubTab('questions');
      setSaveError('Max Players must be greater than or equal to Min Players.');
      return;
    }

    setSaving(true);
    try {
      const cleanedQuestions = (form.form_schema || []).map((q, i) => ({
        ...q,
        label: q.label.trim() || `Question ${i + 1}`,
      }));
      await upsertSport(
        editingId
          ? { ...form, name: form.name.trim(), form_schema: cleanedQuestions, id: editingId }
          : { ...form, name: form.name.trim(), form_schema: cleanedQuestions }
      );
      await onRefresh();
      setSaveSuccess(`Saved "${form.name.trim()}" successfully.`);
      setShowPanel(false);
    } catch (err: any) {
      console.error('Failed to save sport:', err);
      setSaveError(
        err?.message ||
          'Could not save sport. Please check your Supabase connection and ensure schema.sql has been run.'
      );
    } finally {
      setSaving(false);
    }
  };

  const addSuggestedQuestion = (s: {
    label: string;
    type: FormQuestionType;
    required: boolean;
    options?: string[];
  }) => {
    setQuestions((prev) => [
      ...prev,
      {
        id: makeId('q'),
        label: s.label,
        description: '',
        type: s.type,
        required: s.required,
        options: s.options ? [...s.options] : ['Option 1'],
      },
    ]);
  };

  const autoFillRemainingPlayers = () => {
    const start = Math.max(1, highestPlayer + 1);
    const end = form.max_players;
    if (start > end) return;
    const added: FormQuestion[] = [];
    for (let n = start; n <= end; n++) {
      added.push({
        id: makeId('q'),
        label: `Player ${n} Name`,
        description: '',
        type: 'short_text',
        required: n <= form.min_players,
        options: ['Option 1'],
      });
    }
    setQuestions((prev) => [...prev, ...added]);
  };

  const handleDelete = async (sport: Sport) => {
    if (!(await confirm(`Delete "${sport.name}" and all its teams/matches?`, { title: 'Delete Sport', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await deleteSport(sport.id);
      if (editingId === sport.id) setShowPanel(false);
      await onRefresh();
    } catch (err: any) {
      setSaveError(err?.message || 'Could not delete sport.');
    }
  };

  const togglePublish = async (sport: Sport) => {
    try {
      await upsertSport({ ...sport, is_published: !sport.is_published });
      await onRefresh();
    } catch (err: any) {
      setSaveError(err?.message || 'Could not update publish status.');
    }
  };

  const toggleOpen = async (sport: Sport) => {
    try {
      await upsertSport({ ...sport, registration_open: !sport.registration_open });
      await onRefresh();
    } catch (err: any) {
      setSaveError(err?.message || 'Could not update registration status.');
    }
  };

  const setTeamStatus = async (teamId: string, status: TeamStatus) => {
    await updateTeam(teamId, { status });
    await onRefresh();
  };

  const exportSportRegistrations = () => {
    exportStyledExcel(
      [
        {
          sheetName: (form.name || 'Sport').slice(0, 31),
          data: sportTeams.map((t, i) => ({
            'S.No': i + 1,
            'Team Name': t.team_name,
            Department: t.department,
            Year: t.year,
            Captain: t.captain_name,
            Phone: t.captain_phone,
            Status: t.status,
            Submitted: t.is_submitted ? 'Final' : 'Pending',
          })),
        },
      ],
      `${(form.name || 'sport').replace(/\s+/g, '_')}_Registrations.xlsx`
    );
  };

  return (
    <div className="space-y-6">
      {/* Two Clean Internal Tabs inside Sports */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSectionView('manage')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              sectionView === 'manage'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
            }`}
          >
            Manage Sports
          </button>
          <button
            type="button"
            onClick={() => setSectionView('details')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              sectionView === 'details'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
            }`}
          >
            Sport Details
          </button>
        </div>

        {sectionView === 'manage' && (
          <button onClick={openNew} className="btn-primary py-1.5 px-3.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Create Sport
          </button>
        )}
      </div>

      {sectionView === 'details' ? (
        <SportDetailsTab data={data} />
      ) : (
      <>

      {saveSuccess && !showPanel && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {saveSuccess}
        </div>
      )}

      {/* Unified Google-Forms-Style Panel inside Sports Tab */}
      {showPanel && (
        <form onSubmit={handleSave} noValidate className="panel overflow-hidden">
          {/* Google Forms Style Top Bar: Questions | Registrations | Settings */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 pt-3">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'questions', label: 'Questions' },
                  { id: 'registrations', label: `Registrations (${sportTeams.length})` },
                  { id: 'settings', label: 'Settings' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    subTab === t.id
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pb-2">
              <button
                type="button"
                onClick={() => setShowPanel(false)}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Close
              </button>
              <button type="submit" disabled={saving} className="btn-primary py-1 px-3.5 text-xs">
                {saving ? 'Saving...' : 'Save Sport'}
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {saveError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                {saveError}
              </div>
            )}

            {/* SUB-TAB 1: QUESTIONS (Sport details + Google Forms questions) */}
            {subTab === 'questions' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Sport Name *
                    </label>
                    <GhostInput
                      value={form.name}
                      onChange={(val) => setForm({ ...form, name: val })}
                      suggestions={sportNameSuggestions}
                      className="input-field"
                      placeholder="e.g. Cricket (Tab to autocomplete)"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Category *
                    </label>
                    <select
                      value={form.gender_category}
                      onChange={(e) =>
                        setForm({ ...form, gender_category: e.target.value as GenderCategory })
                      }
                      className="input-field"
                    >
                      <option value="men">Men</option>
                      <option value="women">Women</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Min / Max Players
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={1}
                        value={form.min_players}
                        onChange={(e) =>
                          setForm({ ...form, min_players: Number(e.target.value) })
                        }
                        className="input-field"
                        title="Min players"
                        required
                      />
                      <input
                        type="number"
                        min={form.min_players}
                        value={form.max_players}
                        onChange={(e) =>
                          setForm({ ...form, max_players: Number(e.target.value) })
                        }
                        className="input-field"
                        title="Max players"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Google Forms Style Question Builder */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Custom Questions ({questions.filter((q) => q.type !== 'section').length})
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveAsPreset}
                        className="btn-secondary py-1 px-3 text-xs"
                        title="Save current questions as a reusable preset"
                      >
                        <Copy className="h-3.5 w-3.5" /> Save as Preset
                      </button>
                      <button
                        type="button"
                        onClick={addSection}
                        className="btn-secondary py-1 px-3 text-xs"
                      >
                        + Add Section
                      </button>
                      <button
                        type="button"
                        onClick={addQuestion}
                        className="btn-secondary py-1 px-3 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Question
                      </button>
                    </div>
                  </div>

                  {/* Saved Presets Strip (ONLY visible when configuring a sport) */}
                  {presets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <span className="text-[11px] font-medium text-slate-600">
                        Saved Presets:
                      </span>
                      {presets.map((preset) => (
                        <div
                          key={preset.id}
                          className="inline-flex items-center overflow-hidden rounded-full border border-slate-200 bg-white text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => handleApplyPreset(preset, 'append')}
                            className="px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-900 hover:text-white"
                            title="Click to paste this preset into current sport"
                          >
                            + {preset.name} ({preset.questions.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete preset"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {presetMsg && (
                    <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-700">
                      {presetMsg}
                    </p>
                  )}

                  {questions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 py-6 text-center text-xs text-slate-500">
                      Click <strong>+ Add Question</strong> to add short answer, paragraph, multiple choice, checkboxes, dropdown, or date fields.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {questions.map((q, idx) =>
                        q.type === 'section' ? (
                          <div
                            key={q.id}
                            className="rounded-lg border border-slate-300 border-t-4 border-t-slate-900 bg-slate-50/80 p-4 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                                Section Break (New Page)
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => moveQuestion(idx, -1)}
                                  disabled={idx === 0}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-200/60 disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveQuestion(idx, 1)}
                                  disabled={idx === questions.length - 1}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-200/60 disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteQuestion(q.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            <input
                              value={q.label}
                              onChange={(e) => updateQuestion(q.id, { label: e.target.value })}
                              className="input-field font-semibold"
                              placeholder="Section title (e.g. Player Details)"
                            />
                            <input
                              value={q.description || ''}
                              onChange={(e) => updateQuestion(q.id, { description: e.target.value })}
                              className="input-field py-1.5 text-xs"
                              placeholder="Section description (optional)"
                            />
                          </div>
                        ) : (
                        <div
                          key={q.id}
                          className="rounded-lg border border-slate-200 border-l-4 border-l-slate-900 bg-white p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                            <div className="sm:col-span-8">
                              <GhostInput
                                value={q.label}
                                onChange={(val) => updateQuestion(q.id, { label: val })}
                                suggestions={questionSuggestions}
                                className="input-field font-medium"
                                placeholder={`Question ${idx + 1} (type & press Tab to accept)`}
                              />
                            </div>
                            <select
                              value={q.type}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  type: e.target.value as FormQuestionType,
                                })
                              }
                              className="input-field sm:col-span-4"
                            >
                              {QUESTION_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <input
                            value={q.description || ''}
                            onChange={(e) =>
                              updateQuestion(q.id, { description: e.target.value })
                            }
                            className="input-field py-1.5 text-xs"
                            placeholder="Description (optional)"
                          />

                          {NEEDS_OPTIONS.includes(q.type) && (
                            <div className="space-y-2 pl-1">
                              {(q.options || []).map((opt, optIdx) => (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <span className="w-5 text-center text-xs text-slate-400">
                                    {q.type === 'multiple_choice'
                                      ? '○'
                                      : q.type === 'checkboxes'
                                      ? '☐'
                                      : `${optIdx + 1}.`}
                                  </span>
                                  <input
                                    value={opt}
                                    onChange={(e) =>
                                      updateOption(q.id, optIdx, e.target.value)
                                    }
                                    className="input-field py-1.5 text-xs"
                                    placeholder={`Option ${optIdx + 1}`}
                                  />
                                  {(q.options?.length || 0) > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeOption(q.id, optIdx)}
                                      className="p-1 text-slate-400 hover:text-red-600"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() => addOption(q.id)}
                                className="ml-7 text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                + Add option
                              </button>
                            </div>
                          )}

                          {/* Multi-Field Sub-Inputs inside a Single Question (e.g. Name + Roll No + Phone) */}
                          <div className="space-y-2 border-t border-slate-100 pt-2.5">
                            {(q.sub_fields || []).map((sf) => (
                              <div key={sf.id} className="flex flex-wrap items-center gap-2">
                                <input
                                  value={sf.label}
                                  onChange={(e) =>
                                    updateSubField(q.id, sf.id, { label: e.target.value })
                                  }
                                  className="input-field max-w-[200px] py-1 text-xs"
                                  placeholder="Sub-field label"
                                />
                                <select
                                  value={sf.type}
                                  onChange={(e) =>
                                    updateSubField(q.id, sf.id, {
                                      type: e.target.value as FormSubField['type'],
                                      options:
                                        e.target.value === 'dropdown' && (!sf.options || !sf.options.length)
                                          ? ['Option 1', 'Option 2']
                                          : sf.options,
                                    })
                                  }
                                  className="input-field w-32 py-1 text-xs"
                                >
                                  <option value="short_text">Text</option>
                                  <option value="long_text">Paragraph</option>
                                  <option value="phone">Phone</option>
                                  <option value="email">Email</option>
                                  <option value="number">Number</option>
                                  <option value="date">Date</option>
                                  <option value="dropdown">Dropdown</option>
                                </select>
                                {sf.type === 'dropdown' && (
                                  <input
                                    value={(sf.options || []).join(', ')}
                                    onChange={(e) =>
                                      updateSubField(q.id, sf.id, {
                                        options: e.target.value.split(',').map((o) => o.trim()),
                                      })
                                    }
                                    className="input-field max-w-[220px] py-1 text-xs"
                                    placeholder="Options (comma-separated)"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => removeSubField(q.id, sf.id)}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => addSubField(q.id)}
                              className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
                            >
                              + Add sub-field inside this question (e.g. Name, Roll No, Phone)
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveQuestion(idx, -1)}
                                disabled={idx === 0}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveQuestion(idx, 1)}
                                disabled={idx === questions.length - 1}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => duplicateQuestion(idx)}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteQuestion(q.id)}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={q.required}
                                onChange={(e) =>
                                  updateQuestion(q.id, { required: e.target.checked })
                                }
                              />
                              Required
                            </label>
                          </div>
                        </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB 2: REGISTRATIONS (for THIS sport) */}
            {subTab === 'registrations' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    {editingId
                      ? `${sportTeams.length} team registration(s) for ${form.name || 'this sport'}.`
                      : 'Save this sport first to start receiving registrations.'}
                  </p>
                  {sportTeams.length > 0 && (
                    <button
                      type="button"
                      onClick={exportSportRegistrations}
                      className="btn-secondary py-1 px-3 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> Export Excel
                    </button>
                  )}
                </div>

                {sportTeams.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                    No registrations for this sport yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2.5">Team</th>
                          <th className="px-3 py-2.5">Dept / Year</th>
                          <th className="px-3 py-2.5">Captain</th>
                          <th className="px-3 py-2.5">Submission</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sportTeams.map((t) => (
                          <tr key={t.id}>
                            <td className="px-3 py-2.5 font-medium text-slate-900">
                              {t.team_name}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {t.department} · {t.year}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              <div className="font-medium text-slate-800">{t.captain_name}</div>
                              <div className="text-[11px] text-slate-500">{t.captain_email}</div>
                              {t.captain_phone && (
                                <div className="text-[11px] text-slate-400">{t.captain_phone}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {t.is_submitted ? 'Final' : 'Pending'}
                            </td>
                            <td className="px-3 py-2.5 capitalize text-slate-700">
                              {t.status}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openTeamEditor(t)}
                                  title="View / Edit team details"
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-900 hover:text-white"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTeamStatus(t.id, 'approved')}
                                  title="Approve"
                                  className="rounded border border-slate-200 p-1 hover:bg-slate-900 hover:text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTeamStatus(t.id, 'rejected')}
                                  title="Reject"
                                  className="rounded border border-slate-200 p-1 hover:bg-red-600 hover:text-white"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClearTeam(t)}
                                  title="Clear submission"
                                  className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTeam(t)}
                                  title="Delete team"
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 3: SETTINGS */}
            {subTab === 'settings' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Tournament Format
                    </label>
                    <select
                      value={form.format}
                      onChange={(e) =>
                        setForm({ ...form, format: e.target.value as TournamentFormat })
                      }
                      className="input-field"
                    >
                      <option value="knockout">Knockout</option>
                      <option value="league">Round-Robin League</option>
                      <option value="groups_knockout">Groups + Knockout</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Max Teams
                    </label>
                    <input
                      type="number"
                      min={2}
                      value={form.max_teams ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          max_teams: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="input-field"
                      placeholder="Unlimited"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Score Label
                    </label>
                    <GhostInput
                      value={form.score_label}
                      onChange={(val) => setForm({ ...form, score_label: val })}
                      suggestions={scoreSuggestions}
                      className="input-field"
                      placeholder="Runs / Sets / Points"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Venue</label>
                    <GhostInput
                      value={form.venue}
                      onChange={(val) => setForm({ ...form, venue: val })}
                      suggestions={venueSuggestions}
                      className="input-field"
                      placeholder="e.g. Main Ground"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Rules / Instructions
                    </label>
                    <input
                      value={form.rules}
                      onChange={(e) => setForm({ ...form, rules: e.target.value })}
                      className="input-field"
                      placeholder="Optional guidelines shown to captains"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-6 border-t border-slate-100 pt-3 text-xs text-slate-700">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.is_published}
                      onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                    />
                    Publish to users
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.registration_open}
                      onChange={(e) =>
                        setForm({ ...form, registration_open: e.target.checked })
                      }
                    />
                    Accepting registrations
                  </label>
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {/* Side-by-Side Play Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.sports.map((s) => {
          const teamCount = data.teams.filter(
            (t) => t.sport_id === s.id && t.status !== 'rejected'
          ).length;
          return (
            <div
              key={s.id}
              className="panel flex flex-col justify-between p-5 transition-colors hover:border-slate-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{s.name}</h3>
                    <span className="mt-1 inline-block rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
                      {s.gender_category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openSport(s, 'questions')}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                      title="Edit sport"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(s)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete sport"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {s.min_players === s.max_players
                        ? `${s.min_players} players`
                        : `${s.min_players}–${s.max_players} players`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    <span className="capitalize">
                      {s.format.replace('_', ' ')} · {teamCount}/{s.max_teams ?? '∞'} teams
                    </span>
                  </div>
                  {s.venue && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>{s.venue}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-3.5">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => togglePublish(s)}
                    className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      s.is_published
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {s.is_published ? 'Published' : 'Publish'}
                  </button>
                  <button
                    onClick={() => toggleOpen(s)}
                    className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      s.registration_open
                        ? 'border-slate-300 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    {s.registration_open ? 'Reg Open' : 'Reg Closed'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openSport(s, 'questions')}
                    className="btn-secondary flex-1 py-1.5 text-[11px]"
                  >
                    <Edit2 className="h-3 w-3" /> Edit ({s.form_schema?.filter((q) => q.type !== 'section').length || 0} Qs)
                  </button>
                  <button
                    type="button"
                    onClick={() => openSport(s, 'registrations')}
                    className="btn-secondary flex-1 py-1.5 text-[11px]"
                  >
                    Registrations ({teamCount})
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {data.sports.length === 0 && (
          <div className="panel col-span-full py-12 text-center text-sm text-slate-500">
            No sports created yet. Click <strong>Create Sport</strong> above to add one.
          </div>
        )}
      </div>
      </>
      )}

      {/* Team View & Edit Modal inside Sports → Registrations */}
      {editingTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          onClick={() => setEditingTeam(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit Team — {editingTeam.team_name}
                </h3>
                <p className="text-xs text-slate-500">
                  Submitted by <span className="font-mono font-medium text-slate-800">{editingTeam.captain_email}</span>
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

            <div className="space-y-5 p-6">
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

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(editingTeam.is_submitted)}
                  onChange={(e) =>
                    setEditingTeam({ ...editingTeam, is_submitted: e.target.checked })
                  }
                />
                Keep submission locked (uncheck to allow resubmission)
              </label>

              {/* Editable Players */}
              <div className="space-y-2 border-t border-slate-100 pt-4">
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

              {/* Editable Custom Form Responses (including sub_fields) */}
              {questions.filter((q) => q.type !== 'section').length > 0 && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-semibold text-slate-800">Form Responses</h4>
                  {questions
                    .filter((q) => q.type !== 'section')
                    .map((q) => {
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
                    onClick={() => handleDeleteTeam(editingTeam)}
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
      )}
    </div>
  );
}
