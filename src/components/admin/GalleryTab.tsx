import { useState, useRef } from 'react';
import {
  Upload,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  Save,
  Sparkles,
  RotateCw,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { makeId, updateSiteSettings } from '../../lib/store';
import { uploadMediaImage } from '../../lib/storage';
import { enhanceGalleryImage } from '../../lib/imageEnhance';
import type { AppDataState, GalleryPhoto } from '../../types';

interface GalleryTabProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

const MIN_PHOTOS = 6;
const MAX_PHOTOS = 15;

export const DEFAULT_GALLERY_PHOTOS: GalleryPhoto[] = [
  { id: 'def-1', url: '', caption: 'Cricket', subtitle: 'Main Ground' },
  { id: 'def-2', url: '', caption: 'Volleyball', subtitle: 'Volleyball Court 1' },
  { id: 'def-3', url: '', caption: 'Tug of War', subtitle: 'Central Lawn' },
  { id: 'def-4', url: '', caption: 'Basketball', subtitle: 'Basketball Court' },
  { id: 'def-5', url: '', caption: 'Kabaddi', subtitle: 'Kabaddi Mat A' },
  { id: 'def-6', url: '', caption: 'Kho-Kho', subtitle: 'Kho-Kho Ground' },
];

export default function GalleryTab({ data, onRefresh }: GalleryTabProps) {
  const initial =
    data.settings.gallery_photos && data.settings.gallery_photos.length > 0
      ? data.settings.gallery_photos
      : DEFAULT_GALLERY_PHOTOS;

  const [photos, setPhotos] = useState<GalleryPhoto[]>(initial);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetId = useRef<string | null>(null);

  const handleEnhance = async (photo: GalleryPhoto) => {
    if (!photo.url) return;
    setError('');
    setMsg('');
    setEnhancingId(photo.id);
    try {
      const enhancedUrl = await enhanceGalleryImage(photo.url);
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, url: enhancedUrl, enhanced: true } : p))
      );
      setMsg('Photo upscaled & sharpened! Click "Save Gallery" to publish.');
    } catch (err: any) {
      setError(err?.message || 'Could not enhance this image.');
    } finally {
      setEnhancingId(null);
    }
  };

  const rotatePhoto = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextDeg = (((p.rotate || 0) + 90) % 360) as 0 | 90 | 180 | 270;
        return { ...p, rotate: nextDeg };
      })
    );
  };

  const toggleFit = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, fit: p.fit === 'contain' ? 'cover' : 'contain' } : p
      )
    );
  };

  const cyclePos = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextPos = p.pos === 'top' ? 'center' : p.pos === 'center' ? 'bottom' : 'top';
        return { ...p, pos: nextPos };
      })
    );
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setMsg('');

    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setError('Please select valid image files (JPG, PNG, WebP).');
      return;
    }

    // Replacing a specific card's image
    if (replaceTargetId.current) {
      const targetId = replaceTargetId.current;
      replaceTargetId.current = null;
      try {
        const { url, storageUsed } = await uploadMediaImage(files[0], 'gallery');
        setPhotos((prev) => prev.map((p) => (p.id === targetId ? { ...p, url } : p)));
        setMsg(
          storageUsed
            ? 'Photo uploaded to cloud storage. Click "Save Gallery" to publish.'
            : 'Photo updated. Click "Save Gallery" to publish to the main page.'
        );
      } catch (err: any) {
        setError(err?.message || 'Failed to upload image.');
      }
      return;
    }

    const availableSlots = MAX_PHOTOS - photos.length;
    if (availableSlots <= 0) {
      setError(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return;
    }

    const slice = files.slice(0, availableSlots);
    const newItems: GalleryPhoto[] = [];
    let cloudCount = 0;
    try {
      for (const file of slice) {
        const { url, storageUsed } = await uploadMediaImage(file, 'gallery');
        if (storageUsed) cloudCount++;
        newItems.push({
          id: makeId('img'),
          url,
          caption: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
          subtitle: '',
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to process one or more images.');
      return;
    }
    setPhotos((prev) => [...prev, ...newItems]);
    setMsg(
      cloudCount > 0
        ? `Uploaded ${newItems.length} photo(s) (${cloudCount} to cloud storage). Click "Save Gallery" to publish.`
        : `Added ${newItems.length} photo(s). Click "Save Gallery" to apply to the main page.`
    );
  };

  const addEmptySlot = () => {
    if (photos.length >= MAX_PHOTOS) {
      setError(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return;
    }
    setError('');
    setPhotos((prev) => [
      ...prev,
      { id: makeId('img'), url: '', caption: `Photo ${prev.length + 1}`, subtitle: '' },
    ]);
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= photos.length) return;
    setPhotos((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removePhoto = (id: string) => {
    if (photos.length <= MIN_PHOTOS) {
      setError(`At least ${MIN_PHOTOS} photos are required for smooth circular scrolling.`);
      return;
    }
    setError('');
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSave = async () => {
    setError('');
    setMsg('');
    if (photos.length < MIN_PHOTOS) {
      setError(`Please keep at least ${MIN_PHOTOS} photos (currently ${photos.length}).`);
      return;
    }
    setSaving(true);
    try {
      await updateSiteSettings({ gallery_photos: photos });
      await onRefresh();
      setMsg('Gallery saved! The main page now loops your photos in circular order.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save gallery.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Main Page Gallery</h2>
          <p className="text-xs text-slate-500">
            Manage scrolling photos on the home page ({photos.length} / {MAX_PHOTOS}, min {MIN_PHOTOS}). Loops seamlessly back to Photo #1 after the last photo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addEmptySlot}
            disabled={photos.length >= MAX_PHOTOS}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Another Pic
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn-primary py-1.5 px-3.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Gallery'}
          </button>
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          replaceTargetId.current = null;
          handleFiles(e.dataTransfer.files);
        }}
        className={`panel flex flex-wrap items-center justify-between gap-4 border-dashed p-5 transition-colors ${
          dragOver ? 'border-slate-900 bg-slate-50' : 'border-slate-300'
        }`}
      >
        <div className="flex items-center gap-3">
          <Upload className="h-5 w-5 text-slate-500" />
          <div>
            <p className="text-sm font-medium text-slate-900">
              Drop photos here or click to upload
            </p>
            <p className="text-xs text-slate-500">
              Auto-compressed to crisp WebP for fast scrolling on phones and desktop.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={photos.length >= MAX_PHOTOS}
          onClick={() => {
            replaceTargetId.current = null;
            fileInputRef.current?.click();
          }}
          className="btn-secondary py-1.5 px-3 text-xs"
        >
          Select Images
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {/* Playcards-Style Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo, idx) => (
          <div key={photo.id} className="panel overflow-hidden flex flex-col justify-between">
            <div className="relative h-44 overflow-hidden bg-slate-100">
              {photo.url ? (
                <>
                  {photo.fit === 'contain' && (
                    <img
                      src={photo.url}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 h-full w-full scale-110 object-cover blur-md opacity-60"
                    />
                  )}
                  <img
                    src={photo.url}
                    alt={photo.caption || `Photo ${idx + 1}`}
                    style={photo.rotate ? { transform: `rotate(${photo.rotate}deg)` } : undefined}
                    className={`relative h-full w-full transition-transform ${
                      photo.fit === 'contain' ? 'object-contain' : 'object-cover'
                    } ${
                      photo.pos === 'top'
                        ? 'object-top'
                        : photo.pos === 'bottom'
                        ? 'object-bottom'
                        : 'object-center'
                    }`}
                  />
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
                  <ImageIcon className="h-6 w-6" />
                  <span className="text-[11px]">No image uploaded</span>
                </div>
              )}

              <span className="absolute left-2.5 top-2.5 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-medium text-white">
                #{idx + 1}
              </span>

              <button
                type="button"
                onClick={() => {
                  replaceTargetId.current = photo.id;
                  fileInputRef.current?.click();
                }}
                className="absolute bottom-2.5 right-2.5 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-800 shadow-sm hover:bg-white"
              >
                {photo.url ? 'Replace' : 'Upload'}
              </button>
            </div>

            <div className="space-y-2 p-3.5">
              <input
                value={photo.caption || ''}
                onChange={(e) =>
                  setPhotos((prev) =>
                    prev.map((p) => (p.id === photo.id ? { ...p, caption: e.target.value } : p))
                  )
                }
                placeholder="Caption (optional)"
                className="input-field py-1.5 text-xs font-medium"
              />
              <input
                value={photo.subtitle || ''}
                onChange={(e) =>
                  setPhotos((prev) =>
                    prev.map((p) => (p.id === photo.id ? { ...p, subtitle: e.target.value } : p))
                  )
                }
                placeholder="Subtitle (optional)"
                className="input-field py-1.5 text-xs"
              />

              {/* Orientation, Framing & AI Enhance Toolbar */}
              {photo.url && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={enhancingId === photo.id}
                    onClick={() => handleEnhance(photo)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-900 px-2 py-1 text-[10px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    title="Upscale, sharpen & lift clarity"
                  >
                    <Sparkles className="h-3 w-3" />
                    {enhancingId === photo.id
                      ? 'Enhancing...'
                      : photo.enhanced
                      ? 'Enhanced'
                      : 'Enhance'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFit(photo.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-slate-900"
                    title="Switch between Full Fit (for portrait photos) and Fill"
                  >
                    {photo.fit === 'contain' ? (
                      <>
                        <Maximize2 className="h-3 w-3" /> Fit Full
                      </>
                    ) : (
                      <>
                        <Minimize2 className="h-3 w-3" /> Fill
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => rotatePhoto(photo.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-slate-900"
                    title="Rotate 90°"
                  >
                    <RotateCw className="h-3 w-3" /> {photo.rotate || 0}°
                  </button>
                  {photo.fit !== 'contain' && (
                    <button
                      type="button"
                      onClick={() => cyclePos(photo.id)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium capitalize text-slate-700 hover:border-slate-900"
                      title="Crop focus (top for faces)"
                    >
                      Focus: {photo.pos || 'top'}
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePhoto(idx, -1)}
                    className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move left"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === photos.length - 1}
                    onClick={() => movePhoto(idx, 1)}
                    className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move right"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removePhoto(photo.id)}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="Remove photo"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
