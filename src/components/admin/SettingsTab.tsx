import { useState } from 'react';
import { Download, RotateCcw, Save, Plus, Edit2, Trash2, Building2 } from 'lucide-react';
import { AI_PROVIDER_PRESETS, loadAIConfig, saveAIConfig } from '../../utils/aiSearch';
import { buildWorkbookExports, exportFullBackupJSON, exportStyledExcel } from '../../utils/excel';
import { computeStandings } from '../../utils/matchmaker';
import { resetPreviewData, updateSiteSettings } from '../../lib/store';
import { DEPARTMENTS } from '../../lib/seedData';
import { isSupabaseConfigured } from '../../lib/supabase';
import { useDialog } from '../AppDialog';
import type { AIConfig, AIProviderType, AppDataState } from '../../types';

interface SettingsTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

function normalizeDepartments(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export default function SettingsTab({ data, onRefresh }: SettingsTabProps) {
  const [site, setSite] = useState(data.settings);
  const [ai, setAi] = useState<AIConfig>(loadAIConfig());
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const { confirm, prompt } = useDialog();

  const [departments, setDepartments] = useState<string[]>(() =>
    normalizeDepartments(
      Array.isArray(data.settings.custom_departments)
        ? data.settings.custom_departments
        : DEPARTMENTS
    )
  );

  const persistDepartments = async (rawNext: string[], feedback: string) => {
    const next = normalizeDepartments(rawNext);
    setErrMsg('');
    setDepartments(next);
    try {
      await updateSiteSettings({ custom_departments: next });
      await onRefresh();
      setMsg(feedback);
    } catch (err: any) {
      setErrMsg(err?.message || 'Could not save departments.');
    }
  };

  const handleAddDept = async () => {
    const val = await prompt('Enter new department name (e.g. AI&DS, Cyber Security, IOT):', '', {
      title: 'Add Department',
      confirmLabel: 'Add',
    });
    if (!val || !val.trim()) return;
    const clean = val.trim();
    if (departments.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setMsg(`Department "${clean}" already exists.`);
      return;
    }
    await persistDepartments([...departments, clean], `Added department "${clean}".`);
  };

  const handleRenameDept = async (idx: number) => {
    const current = departments[idx];
    if (!current) return;
    const val = await prompt('Rename department:', current, {
      title: 'Rename Department',
      confirmLabel: 'Save',
    });
    if (!val || !val.trim() || val.trim() === current) return;
    const clean = val.trim();
    if (
      departments.some((d, i) => i !== idx && d.toLowerCase() === clean.toLowerCase())
    ) {
      setErrMsg(`Department "${clean}" already exists.`);
      return;
    }
    await persistDepartments(
      departments.map((d, i) => (i === idx ? clean : d)),
      `Renamed "${current}" to "${clean}".`
    );
  };

  const handleDeleteDept = async (idx: number) => {
    const target = departments[idx];
    if (!target) return;
    const ok = await confirm(`Remove department "${target}" from registration cards?`, {
      title: 'Remove Department',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    await persistDepartments(
      departments.filter((_, i) => i !== idx),
      `Removed department "${target}".`
    );
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSiteSettings(site);
    await onRefresh();
    setMsg('Site settings saved.');
  };

  const handleSaveAI = (e: React.FormEvent) => {
    e.preventDefault();
    saveAIConfig(ai);
    setMsg('AI search configuration saved locally in this browser.');
  };

  const handleProviderChange = (provider: AIProviderType) => {
    const preset = AI_PROVIDER_PRESETS[provider];
    setAi({
      ...ai,
      provider,
      apiUrl: preset.apiUrl,
      model: preset.defaultModel,
    });
  };

  const handleFullExcelExport = () => {
    const standings = computeStandings(data.sports, data.teams, data.matches);
    const sheets = buildWorkbookExports(data.sports, data.teams, data.players, data.matches, standings);
    exportStyledExcel(sheets, `Annual_Sports_Meet_2026_27_Full_Report.xlsx`);
  };

  return (
    <div className="space-y-6">
      {errMsg && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errMsg}
        </p>
      )}
      {msg && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">
          {msg}
        </p>
      )}

      {/* Manage Departments (synced live to Captain Login playcards) */}
      <div className="panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-slate-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Manage Departments</h2>
              <p className="text-xs text-slate-500">
                Add, rename, or remove departments shown as playcards on the Student / Captain Login portal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddDept}
            className="btn-primary py-1.5 px-3.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Department
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {departments.map((dept, idx) => (
            <div
              key={`${dept}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
            >
              <span className="truncate text-sm font-semibold text-slate-900">{dept}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleRenameDept(idx)}
                  className="text-slate-500 hover:text-slate-900"
                  title="Rename department"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDept(idx)}
                  className="text-slate-400 hover:text-red-600"
                  title="Remove department"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Event Settings */}
      <form onSubmit={handleSaveSite} className="panel p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Event Settings</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Event Title</label>
            <input
              value={site.event_title}
              onChange={(e) => setSite({ ...site, event_title: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Subtitle</label>
            <input
              value={site.subtitle}
              onChange={(e) => setSite({ ...site, subtitle: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">Public Announcement</label>
            <input
              value={site.announcement}
              onChange={(e) => setSite({ ...site, announcement: e.target.value })}
              className="input-field"
            />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={site.registration_enabled}
              onChange={(e) => setSite({ ...site, registration_enabled: e.target.checked })}
            />
            Global Registration Enabled
          </label>
          <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
            <Save className="h-3.5 w-3.5" /> Save Settings
          </button>
        </div>
      </form>

      {/* AI Universal Search Settings */}
      <form onSubmit={handleSaveAI} className="panel p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Admin AI Universal Search</h2>
          <p className="text-xs text-slate-500">
            Connect any free/open-source model key (Groq, OpenRouter, Hugging Face, or local Ollama). Stored only in this admin browser or via `.env`.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Provider</label>
            <select
              value={ai.provider}
              onChange={(e) => handleProviderChange(e.target.value as AIProviderType)}
              className="input-field"
            >
              {Object.entries(AI_PROVIDER_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Model</label>
            <input
              value={ai.model}
              onChange={(e) => setAi({ ...ai, model: e.target.value })}
              className="input-field"
              placeholder="e.g. llama-3.3-70b-versatile"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Endpoint URL</label>
            <input
              value={ai.apiUrl}
              onChange={(e) => setAi({ ...ai, apiUrl: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">API Key</label>
            <input
              type="password"
              value={ai.apiKey}
              onChange={(e) => setAi({ ...ai, apiKey: e.target.value })}
              className="input-field"
              placeholder={ai.provider === 'ollama' ? 'Not needed for Ollama' : 'Paste your free API key'}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
            <Save className="h-3.5 w-3.5" /> Save AI Config
          </button>
        </div>
      </form>

      {/* Backups & Data Safety */}
      <div className="panel p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Backups & Exports</h2>
        <p className="text-xs text-slate-500">
          {isSupabaseConfigured
            ? 'Connected to Supabase PostgreSQL. Data is never deleted when inactive (free-tier pause restores with one click).'
            : 'Running in Local Preview Mode. Connect a new Supabase project in .env for permanent cloud storage and Realtime.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleFullExcelExport} className="btn-secondary py-1.5 px-3 text-xs">
            <Download className="h-3.5 w-3.5" /> Full Excel Workbook
          </button>
          <button onClick={() => exportFullBackupJSON(data)} className="btn-secondary py-1.5 px-3 text-xs">
            <Download className="h-3.5 w-3.5" /> JSON Backup
          </button>
          {!isSupabaseConfigured && (
            <button
              onClick={async () => {
                if (!(await confirm('Reset local preview data to defaults?', { title: 'Reset Data', confirmLabel: 'Reset', danger: true }))) return;
                resetPreviewData();
                await onRefresh();
                setMsg('Preview data reset.');
              }}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Preview Data
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
