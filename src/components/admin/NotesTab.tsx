import { useState } from 'react';
import { Pin, Plus, Trash2 } from 'lucide-react';
import {
  addAdminNote,
  addKnowledgeItem,
  deleteAdminNote,
  deleteKnowledgeItem,
  togglePinAdminNote,
  togglePublishKnowledgeItem,
} from '../../lib/store';
import { useDialog } from '../AppDialog';
import type { AppDataState, KnowledgeCategory } from '../../types';

interface NotesTabProps {
  data: AppDataState;
  adminName: string;
  adminEmail: string;
  onRefresh: () => Promise<void>;
}

export default function NotesTab({
  data,
  adminName,
  adminEmail,
  onRefresh,
}: NotesTabProps) {
  const { confirm } = useDialog();
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  // RAG Knowledge Base form state
  const [kbTitle, setKbTitle] = useState('');
  const [kbBody, setKbBody] = useState('');
  const [kbCat, setKbCat] = useState<KnowledgeCategory>('history');
  const [kbSaving, setKbSaving] = useState(false);

  const notes = [...(data.adminNotes || [])].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const kbItems = [...(data.knowledgeBase || [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    try {
      await addAdminNote({
        content,
        author_name: adminName,
        author_email: adminEmail,
      });
      setContent('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleAddKb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbBody.trim()) return;
    setKbSaving(true);
    try {
      await addKnowledgeItem({
        title: kbTitle,
        content: kbBody,
        category: kbCat,
        is_published: true,
        author_name: adminName,
        author_email: adminEmail,
      });
      setKbTitle('');
      setKbBody('');
      await onRefresh();
    } finally {
      setKbSaving(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Section 1: Shared Admin Notes */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Shared Admin Notes</h2>
          <p className="text-xs text-slate-500">
            Private to admins only. Author and timestamp are recorded on every note.
          </p>
        </div>

        <form onSubmit={handleAdd} className="panel space-y-3 p-4">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={2}
            placeholder={`Write a note as ${adminName}...`}
            className="input-field resize-none"
            required
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              Posting as <span className="font-medium text-slate-700">{adminName}</span> ({adminEmail})
            </span>
            <button type="submit" disabled={saving || !content.trim()} className="btn-primary py-1.5 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" /> {saving ? 'Posting...' : 'Post Note'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {notes.map((n) => (
            <div key={n.id} className={`panel p-4 ${n.is_pinned ? 'border-slate-400 bg-slate-50/40' : ''}`}>
              <div className="flex items-start justify-between gap-4">
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{n.content}</p>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await togglePinAdminNote(n.id, n.is_pinned);
                      await onRefresh();
                    }}
                    className={`rounded border p-1 ${
                      n.is_pinned ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await confirm('Delete this note?', { title: 'Delete Note', confirmLabel: 'Delete', danger: true }))) return;
                      await deleteAdminNote(n.id);
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="font-medium text-slate-700">{n.author_name}</span>
                <span>({n.author_email})</span>
                <span>·</span>
                <span>{new Date(n.created_at).toLocaleString()}</span>
              </div>
            </div>
          ))}
          {notes.length === 0 && (
            <div className="panel py-8 text-center text-sm text-slate-500">No shared notes yet.</div>
          )}
        </div>
      </section>

      {/* Section 2: AI Knowledge Base (RAG) */}
      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">AI Knowledge Base (RAG)</h2>
          <p className="text-xs text-slate-500">
            Add Sri Indu sports history, past winners, rules, venues, or FAQs. The AI retrieves strictly from these entries and blocks off-topic or jailbreak prompts.
          </p>
        </div>

        <form onSubmit={handleAddKb} className="panel space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={kbTitle}
              onChange={(e) => setKbTitle(e.target.value)}
              className="input-field sm:col-span-2"
              placeholder="Title (e.g. Sri Indu Cricket History 2024–25)"
              required
            />
            <select
              value={kbCat}
              onChange={(e) => setKbCat(e.target.value as KnowledgeCategory)}
              className="input-field"
            >
              <option value="history">Sports History</option>
              <option value="rules">Rules &amp; Eligibility</option>
              <option value="venue">Venue Info</option>
              <option value="faq">FAQ</option>
              <option value="general">General</option>
            </select>
          </div>
          <textarea
            value={kbBody}
            onChange={(e) => setKbBody(e.target.value)}
            rows={3}
            className="input-field resize-none"
            placeholder="Paste facts, descriptions, or history that the AI should answer from..."
            required
          />
          <div className="flex justify-end">
            <button type="submit" disabled={kbSaving} className="btn-primary py-1.5 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" /> {kbSaving ? 'Saving...' : 'Add Knowledge'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {kbItems.map((k) => (
            <div key={k.id} className="panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{k.title}</h3>
                    <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] capitalize text-slate-600">
                      {k.category}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                    {k.content}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await togglePublishKnowledgeItem(k.id, k.is_published);
                      await onRefresh();
                    }}
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                      k.is_published
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {k.is_published ? 'Public RAG' : 'Admin Only'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await confirm(`Delete "${k.title}"?`, { title: 'Delete Knowledge Entry', confirmLabel: 'Delete', danger: true }))) return;
                      await deleteKnowledgeItem(k.id);
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
