import { useState } from 'react';
import { Download, RotateCcw, Save } from 'lucide-react';
import { AI_PROVIDER_PRESETS, loadAIConfig, saveAIConfig } from '../../utils/aiSearch';
import { buildWorkbookExports, exportFullBackupJSON, exportStyledExcel } from '../../utils/excel';
import { computeStandings } from '../../utils/matchmaker';
import { resetPreviewData, updateSiteSettings } from '../../lib/store';
import { isSupabaseConfigured } from '../../lib/supabase';
import { useDialog } from '../AppDialog';
import type { AIConfig, AIProviderType, AppDataState } from '../../types';

interface SettingsTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

export default function SettingsTab({ data, onRefresh }: SettingsTabProps) {
  const [site, setSite] = useState(data.settings);
  const [ai, setAi] = useState<AIConfig>(loadAIConfig());
  const [msg, setMsg] = useState('');
  const { confirm } = useDialog();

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
      {msg && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">
          {msg}
        </p>
      )}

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
