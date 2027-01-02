import { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Search,
  Upload,
  Sparkles,
  X,
  Save,
} from 'lucide-react';
import AthletePortraitFrame from '../AthletePortraitFrame';
import { SportIconBadge } from '../SportIcon';
import { useDialog } from '../AppDialog';
import {
  deleteShowcasePlayer,
  loadShowcasePlayers,
  syncShowcasePlayersFromSupabase,
  togglePublishShowcasePlayer,
  upsertShowcasePlayer,
  type ShowcasePlayer,
} from '../../lib/playersStore';
import { processAthletePortrait } from '../../lib/portraitProcessor';
import type { AppDataState } from '../../types';

interface PlayersTabProps {
  data: AppDataState;
}

const EMPTY_PLAYER: Omit<ShowcasePlayer, 'id' | 'created_at'> = {
  name: '',
  roll_no: '',
  department: 'CSE',
  year: '1st',
  sport: 'Cricket',
  role: '',
  jersey: '',
  photo_url: '',
  bio: '',
  highlights: [],
  trophies: 0,
  matches: 0,
  is_published: true,
};

export default function PlayersTab({ data }: PlayersTabProps) {
  const [players, setPlayers] = useState<ShowcasePlayer[]>(() => loadShowcasePlayers());
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [msg, setMsg] = useState('');

  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_PLAYER);
  const [highlightsText, setHighlightsText] = useState('');
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState('');

  const { confirm } = useDialog();

  useEffect(() => {
    void syncShowcasePlayersFromSupabase()
      .then((list) => setPlayers(list))
      .catch(() => {});
  }, []);

  const sportOptions = useMemo(() => {
    const names = new Set<string>([
      'Cricket',
      'Volleyball',
      'Kabaddi',
      'Kho-Kho',
      'Basketball',
      'Throwball',
      'Tug of War',
      'Badminton',
      'Chess',
    ]);
    data.sports.forEach((s) => names.add(s.name));
    players.forEach((p) => names.add(p.sport));
    return Array.from(names).sort();
  }, [data.sports, players]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (sportFilter !== 'all' && p.sport !== sportFilter) return false;
      if (statusFilter === 'published' && !p.is_published) return false;
      if (statusFilter === 'hidden' && p.is_published) return false;
      if (
        q &&
        !`${p.name} ${p.roll_no} ${p.department} ${p.sport} ${p.role}`.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [players, search, sportFilter, statusFilter]);

  const openAdd = () => {
    setEditingId(null);
    setDraft(EMPTY_PLAYER);
    setHighlightsText('');
    setPhotoStatus('');
    setShowEditor(true);
  };

  const openEdit = (p: ShowcasePlayer) => {
    setEditingId(p.id);
    setDraft({
      name: p.name,
      roll_no: p.roll_no,
      department: p.department,
      year: p.year,
      sport: p.sport,
      role: p.role || '',
      jersey: p.jersey || '',
      photo_url: p.photo_url || '',
      bio: p.bio || '',
      highlights: p.highlights || [],
      trophies: p.trophies || 0,
      matches: p.matches || 0,
      is_published: p.is_published,
    });
    setHighlightsText((p.highlights || []).join('\n'));
    setPhotoStatus('');
    setShowEditor(true);
  };

  const handlePhotoUpload = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    setPhotoBusy(true);
    setPhotoStatus('Processing photo...');
    try {
      const { dataUrl, bgRemoved } = await processAthletePortrait(file, {
        removeBackground: autoRemoveBg,
        onProgress: (s) => setPhotoStatus(s),
        onInstantPreview: (previewUrl) => setDraft((prev) => ({ ...prev, photo_url: previewUrl })),
      });
      setDraft((prev) => ({ ...prev, photo_url: dataUrl }));
      setPhotoStatus(bgRemoved ? 'Background removed & framed!' : 'Photo cropped & framed.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.roll_no.trim()) return;
    const next = upsertShowcasePlayer({
      ...draft,
      id: editingId || undefined,
      name: draft.name.trim(),
      roll_no: draft.roll_no.trim().toUpperCase(),
      highlights: highlightsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    });
    setPlayers(next);
    setShowEditor(false);
    setMsg(
      editingId
        ? `Updated "${draft.name.trim()}" on the Players page.`
        : `Added "${draft.name.trim()}" to the Players page.`
    );
  };

  const handleTogglePublish = (p: ShowcasePlayer) => {
    const next = togglePublishShowcasePlayer(p.id);
    setPlayers(next);
    setMsg(
      p.is_published
        ? `Unpublished "${p.name}" — now hidden from /players.`
        : `Published "${p.name}" — now live on /players.`
    );
  };

  const handleDelete = async (p: ShowcasePlayer) => {
    const ok = await confirm(`Permanently delete player "${p.name}" from the Players page?`, {
      title: 'Delete Player',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const next = deleteShowcasePlayer(p.id);
    setPlayers(next);
    setMsg(`Deleted "${p.name}".`);
  };

  const publishedCount = players.filter((p) => p.is_published).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Players Showcase Manager</h2>
          <p className="text-xs text-slate-500">
            Add, edit, publish/unpublish, update framed portraits, or delete any player shown on the public Players page ({publishedCount} published / {players.length} total).
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary py-2 px-4 text-xs">
          <Plus className="h-3.5 w-3.5" /> Add Player
        </button>
      </div>

      {/* Filters */}
      <div className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, roll no, dept..."
            className="input-field pl-9 text-xs"
          />
        </div>
        <select
          value={sportFilter}
          onChange={(e) => setSportFilter(e.target.value)}
          className="input-field text-xs"
        >
          <option value="all">All Sports</option>
          {sportOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'hidden')}
          className="input-field text-xs"
        >
          <option value="all">All Status</option>
          <option value="published">Published (Visible)</option>
          <option value="hidden">Unpublished (Hidden)</option>
        </select>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {/* Management Card Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((p) => (
          <div
            key={p.id}
            className={`panel flex flex-col justify-between overflow-hidden transition-opacity ${
              p.is_published ? '' : 'opacity-70'
            }`}
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  {p.department} · {p.year}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    p.is_published
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {p.is_published ? 'Published' : 'Unpublished'}
                </span>
              </div>

              <div className="flex flex-col items-center p-5 text-center">
                <AthletePortraitFrame
                  src={p.photo_url}
                  alt={p.name}
                  jersey={p.jersey}
                  size="sm"
                />
                <h3 className="mt-3 text-base font-bold text-slate-900">{p.name}</h3>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <SportIconBadge name={p.sport} size="sm" />
                  <span>
                    {p.sport}
                    {p.role ? ` · ${p.role}` : ''}
                  </span>
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-400">{p.roll_no}</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2.5">
              <button
                type="button"
                onClick={() => handleTogglePublish(p)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-slate-900"
              >
                {p.is_published ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" /> Unpublish
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Publish
                  </>
                )}
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:border-slate-900"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  title="Delete player"
                  className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="panel col-span-full py-12 text-center text-sm text-slate-500">
            No players match your filter.
          </div>
        )}
      </div>

      {/* Add / Edit Player Modal */}
      {showEditor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={() => setShowEditor(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? `Edit Player — ${draft.name}` : 'Add Player to Showcase'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Framed AI Background-Removal Photo Control */}
            <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row">
              <AthletePortraitFrame
                src={draft.photo_url || undefined}
                alt="Preview"
                jersey={draft.jersey}
                size="sm"
              />
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900">
                    <Upload className="h-3.5 w-3.5" />
                    {photoBusy ? 'Processing...' : draft.photo_url ? 'Replace Photo' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={photoBusy}
                      onChange={(e) => {
                        handlePhotoUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {draft.photo_url && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, photo_url: '' }))}
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                <label className="flex items-center justify-center gap-1.5 text-[11px] text-slate-600 sm:justify-start">
                  <input
                    type="checkbox"
                    checked={autoRemoveBg}
                    onChange={(e) => setAutoRemoveBg(e.target.checked)}
                  />
                  <Sparkles className="h-3 w-3 text-slate-500" />
                  Auto remove background with AI
                </label>
                {photoStatus && <p className="text-[11px] font-medium text-slate-700">{photoStatus}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="input-field text-xs"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Roll Number *</label>
                <input
                  value={draft.roll_no}
                  onChange={(e) => setDraft({ ...draft, roll_no: e.target.value })}
                  className="input-field text-xs uppercase"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Sport</label>
                <select
                  value={draft.sport}
                  onChange={(e) => setDraft({ ...draft, sport: e.target.value })}
                  className="input-field text-xs"
                >
                  {sportOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                <select
                  value={draft.department}
                  onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                  className="input-field text-xs"
                >
                  {['CSE', 'ECE', 'EEE', 'MECH', 'AIML', 'DS', 'AI&DS', 'IT', 'Cyber Security', 'CIVIL', 'MBA'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Year</label>
                <select
                  value={draft.year}
                  onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                  className="input-field text-xs"
                >
                  {['1st', '2nd', '3rd', '4th'].map((y) => (
                    <option key={y} value={y}>{y} Year</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Role / Position <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  className="input-field text-xs"
                  placeholder="Leave blank if not needed"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jersey No</label>
                <input
                  value={draft.jersey}
                  onChange={(e) => setDraft({ ...draft, jersey: e.target.value.slice(0, 4) })}
                  className="input-field text-xs"
                  placeholder="e.g. 07"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Trophies</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.trophies}
                    onChange={(e) => setDraft({ ...draft, trophies: Number(e.target.value) || 0 })}
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Matches</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.matches}
                    onChange={(e) => setDraft({ ...draft, matches: Number(e.target.value) || 0 })}
                    className="input-field text-xs"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Bio / Summary</label>
              <textarea
                rows={2}
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                className="input-field resize-none text-xs"
                placeholder="Short player description..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Highlights <span className="font-normal text-slate-400">(one per line)</span>
              </label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className="input-field resize-none text-xs"
                placeholder="Winner — Inter-Dept Tournament 2026"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.is_published}
                  onChange={(e) => setDraft({ ...draft, is_published: e.target.checked })}
                />
                Published (visible on public /players page)
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={photoBusy} className="btn-primary py-1.5 px-4 text-xs">
                  <Save className="h-3.5 w-3.5" /> {editingId ? 'Save Changes' : 'Add Player'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
