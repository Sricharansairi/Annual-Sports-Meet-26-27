import { useState, useRef } from 'react';
import {
  Plus,
  Trash2,
  Megaphone,
  Calendar,
  Trophy,
  Info,
  ImagePlus,
  X,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  List,
} from 'lucide-react';
import { addNewsItem, deleteNewsItem, updateNewsItem } from '../../lib/store';
import { uploadMediaImage } from '../../lib/storage';
import { useDialog } from '../AppDialog';
import { getNewsBodyClass, renderFormattedNewsText } from '../../utils/newsStyle';
import type { AppDataState, NewsCategory, NewsItem, NewsTextStyle } from '../../types';

interface NewsTabProps {
  data: AppDataState;
  adminName: string;
  adminEmail: string;
  onRefresh: () => Promise<void>;
}

const CATEGORY_CONFIG: Record<
  NewsCategory,
  { label: string; badgeClass: string; Icon: typeof Megaphone }
> = {
  announcement: {
    label: 'Announcement',
    badgeClass: 'border-slate-300 bg-slate-900 text-white',
    Icon: Megaphone,
  },
  schedule: {
    label: 'Schedule',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    Icon: Calendar,
  },
  result: {
    label: 'Result',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: Trophy,
  },
  general: {
    label: 'General',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
    Icon: Info,
  },
};

export default function NewsTab({
  data,
  adminName,
  adminEmail,
  onRefresh,
}: NewsTabProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NewsCategory>('announcement');
  const [imageUrl, setImageUrl] = useState('');
  const [metaDate, setMetaDate] = useState('');
  const [metaVenue, setMetaVenue] = useState('');
  const [metaSport, setMetaSport] = useState('');
  const [metaWinner, setMetaWinner] = useState('');
  const [textStyle, setTextStyle] = useState<NewsTextStyle>({
    fontSize: 'base',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    color: 'default',
  });
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const { confirm } = useDialog();

  const applySelectionWrap = (marker: string) => {
    const el = bodyRef.current;
    if (!el) return false;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) return false;
    const selected = body.slice(start, end);
    const next = body.slice(0, start) + marker + selected + marker + body.slice(end);
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, end + marker.length * 2);
    });
    return true;
  };

  const insertBullet = () => {
    const el = bodyRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const prefix = start === 0 || body[start - 1] === '\n' ? '- ' : '\n- ';
    const next = body.slice(0, start) + prefix + body.slice(start);
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const items = [...(data.news || [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const handleImagePick = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image (JPG, PNG, or WebP).');
      return;
    }
    setError('');
    try {
      const { url } = await uploadMediaImage(file, 'news');
      setImageUrl(url);
    } catch (err: any) {
      setError(err?.message || 'Could not process image.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!title.trim() || !body.trim()) {
      setError('Please enter both a Headline and Details.');
      return;
    }

    const meta: NewsItem['meta'] = { style: textStyle };
    if (category === 'schedule') {
      if (metaDate.trim()) meta.date = metaDate.trim();
      if (metaVenue.trim()) meta.venue = metaVenue.trim();
    } else if (category === 'result') {
      if (metaSport.trim()) meta.sport = metaSport.trim();
      if (metaWinner.trim()) meta.winner = metaWinner.trim();
    }

    setSaving(true);
    try {
      await addNewsItem({
        title,
        body,
        category,
        image_url: imageUrl || undefined,
        meta,
        is_published: isPublished,
        author_name: adminName,
        author_email: adminEmail,
      });
      setTitle('');
      setBody('');
      setImageUrl('');
      setMetaDate('');
      setMetaVenue('');
      setMetaSport('');
      setMetaWinner('');
      setTextStyle({
        fontSize: 'base',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        color: 'default',
      });
      setIsPublished(true);
      await onRefresh();
      setSuccess(
        isPublished
          ? 'News published and is now live on the main page.'
          : 'Saved as draft.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to save news item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">News &amp; Announcements</h2>
        <p className="text-xs text-slate-500">
          Published news appears immediately on the main page. Adding a picture is optional.
        </p>
      </div>

      <form onSubmit={handleCreate} className="panel space-y-4 p-5">
        {/* Category Selector Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(CATEGORY_CONFIG) as NewsCategory[]).map((cat) => {
            const { label, Icon } = CATEGORY_CONFIG[cat];
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Headline *</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input-field"
            placeholder={
              category === 'result'
                ? 'e.g. CSE Wins Cricket Semi-Final'
                : category === 'schedule'
                ? 'e.g. Volleyball Day 1 Fixtures Released'
                : 'e.g. Annual Sports Meet Opening Ceremony'
            }
            required
          />
        </div>

        {/* Category-Specific Optional Fields */}
        {category === 'schedule' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={metaDate}
              onChange={(e) => setMetaDate(e.target.value)}
              className="input-field text-xs"
              placeholder="Date / Time (optional, e.g. Jan 27, 9:30 AM)"
            />
            <input
              value={metaVenue}
              onChange={(e) => setMetaVenue(e.target.value)}
              className="input-field text-xs"
              placeholder="Venue (optional, e.g. Main Ground)"
            />
          </div>
        )}

        {category === 'result' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={metaSport}
              onChange={(e) => setMetaSport(e.target.value)}
              className="input-field text-xs"
              placeholder="Sport (optional, e.g. Cricket - Men)"
            />
            <input
              value={metaWinner}
              onChange={(e) => setMetaWinner(e.target.value)}
              className="input-field text-xs"
              placeholder="Winner / Score highlight (optional)"
            />
          </div>
        )}

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium text-slate-700">Details *</label>
            {/* Minimal Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {/* Font size */}
              {(['sm', 'base', 'lg', 'xl'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  title={`Font size: ${sz.toUpperCase()}`}
                  onClick={() => setTextStyle((s) => ({ ...s, fontSize: sz }))}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    (textStyle.fontSize || 'base') === sz
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {sz === 'sm' ? 'S' : sz === 'base' ? 'M' : sz === 'lg' ? 'L' : 'XL'}
                </button>
              ))}

              <span className="mx-0.5 h-4 w-px bg-slate-200" />

              {/* Bold / Italic / Underline (wraps selection or toggles whole block) */}
              <button
                type="button"
                title="Bold (select text or toggle all)"
                onClick={() => {
                  if (!applySelectionWrap('**')) {
                    setTextStyle((s) => ({ ...s, bold: !s.bold }));
                  }
                }}
                className={`rounded p-1 transition-colors ${
                  textStyle.bold ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Italic (select text or toggle all)"
                onClick={() => {
                  if (!applySelectionWrap('*')) {
                    setTextStyle((s) => ({ ...s, italic: !s.italic }));
                  }
                }}
                className={`rounded p-1 transition-colors ${
                  textStyle.italic ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Underline (select text or toggle all)"
                onClick={() => {
                  if (!applySelectionWrap('__')) {
                    setTextStyle((s) => ({ ...s, underline: !s.underline }));
                  }
                }}
                className={`rounded p-1 transition-colors ${
                  textStyle.underline ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Underline className="h-3.5 w-3.5" />
              </button>

              <span className="mx-0.5 h-4 w-px bg-slate-200" />

              {/* Alignment */}
              <button
                type="button"
                title="Align left"
                onClick={() => setTextStyle((s) => ({ ...s, align: 'left' }))}
                className={`rounded p-1 ${
                  (textStyle.align || 'left') === 'left'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align center"
                onClick={() => setTextStyle((s) => ({ ...s, align: 'center' }))}
                className={`rounded p-1 ${
                  textStyle.align === 'center'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title="Insert bullet point"
                onClick={insertBullet}
                className="rounded p-1 text-slate-600 hover:bg-white"
              >
                <List className="h-3.5 w-3.5" />
              </button>

              <span className="mx-0.5 h-4 w-px bg-slate-200" />

              {/* Subtle Text Color Accents */}
              {(
                [
                  { id: 'default', swatch: 'bg-slate-500', label: 'Default' },
                  { id: 'navy', swatch: 'bg-slate-900', label: 'Dark' },
                  { id: 'emerald', swatch: 'bg-emerald-700', label: 'Green' },
                  { id: 'red', swatch: 'bg-red-600', label: 'Red' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={`Text color: ${c.label}`}
                  onClick={() => setTextStyle((s) => ({ ...s, color: c.id }))}
                  className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                    (textStyle.color || 'default') === c.id
                      ? 'border-slate-900 ring-1 ring-slate-900'
                      : 'border-transparent hover:border-slate-300'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full ${c.swatch}`} />
                </button>
              ))}
            </div>
          </div>

          <textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            className="input-field resize-y"
            placeholder="Write the full update... (Select words and click B/I/U to highlight, or toggle without selection to style all text.)"
            required
          />

          {body.trim() && (
            <div className="mt-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Live Preview
              </p>
              <div className={getNewsBodyClass(textStyle, 'modal')}>
                {renderFormattedNewsText(body)}
              </div>
            </div>
          )}
        </div>

        {/* Optional Picture Upload */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {imageUrl ? 'Change Picture' : 'Add Picture (Optional)'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleImagePick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {imageUrl && (
            <div className="relative flex items-center gap-2 rounded-lg border border-slate-200 p-1 pr-2">
              <img
                src={imageUrl}
                alt="Preview"
                className="h-10 w-16 rounded object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="text-slate-400 hover:text-red-600"
                title="Remove picture"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}
        {success && (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {success}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
            />
            Publish immediately to main page
          </label>
          <button type="submit" disabled={saving} className="btn-primary py-1.5 px-3.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Create News'}
          </button>
        </div>
      </form>

      {/* Existing News Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((item) => {
          const cfg = CATEGORY_CONFIG[item.category] || CATEGORY_CONFIG.general;
          const Icon = cfg.Icon;
          return (
            <div key={item.id} className="panel overflow-hidden flex flex-col">
              {item.image_url && (
                <img
                  src={item.image_url}
                  alt={item.title}
                  className="h-44 w-full object-cover"
                />
              )}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${cfg.badgeClass}`}
                    >
                      <Icon className="h-3 w-3" />
                      {cfg.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateNewsItem(item.id, { is_published: !item.is_published });
                            await onRefresh();
                          } catch (err: any) {
                            setError(err?.message || 'Could not update status.');
                          }
                        }}
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                          item.is_published
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {item.is_published ? 'Published' : 'Draft'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!(await confirm(`Delete "${item.title}"?`, { title: 'Delete News', confirmLabel: 'Delete', danger: true }))) return;
                          try {
                            await deleteNewsItem(item.id);
                            await onRefresh();
                          } catch (err: any) {
                            setError(err?.message || 'Could not delete news.');
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Delete news"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold text-slate-900">{item.title}</h3>
                  {(item.meta?.date || item.meta?.venue || item.meta?.sport || item.meta?.winner) && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                      {item.meta.date && (
                        <span className="rounded bg-slate-100 px-2 py-0.5">{item.meta.date}</span>
                      )}
                      {item.meta.venue && (
                        <span className="rounded bg-slate-100 px-2 py-0.5">{item.meta.venue}</span>
                      )}
                      {item.meta.sport && (
                        <span className="rounded bg-slate-100 px-2 py-0.5">{item.meta.sport}</span>
                      )}
                      {item.meta.winner && (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                          {item.meta.winner}
                        </span>
                      )}
                    </div>
                  )}
                  <div className={`mt-2 ${getNewsBodyClass(item.meta?.style, 'card')}`}>
                    {renderFormattedNewsText(item.body)}
                  </div>
                </div>
                <p className="mt-3 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
                  By {item.author_name} · {new Date(item.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          );
        })}
        {items.length === 0 && (
          <div className="panel col-span-full py-12 text-center text-sm text-slate-500">
            No news created yet.
          </div>
        )}
      </div>
    </div>
  );
}
