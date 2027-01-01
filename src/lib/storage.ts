import { isSupabaseConfigured, supabase } from './supabase';

export const MEDIA_BUCKET = 'media';

/**
 * Compresses an image file to WebP in the browser (~1200px max width).
 * Returns a Blob + fallback base64 Data URL so it works both in local Testing Mode
 * and when uploading directly to Supabase Storage.
 */
export async function compressImage(
  file: File,
  maxWidth = 1200,
  quality = 0.8
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/webp', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Image compression failed.'));
            resolve({ blob, dataUrl });
          },
          'image/webp',
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a compressed WebP image to Supabase Storage (`media` bucket) when
 * authenticated against remote Supabase. Falls back cleanly to a compressed
 * base64 data URL in local Testing Mode or if the bucket hasn't been created yet.
 */
export async function uploadMediaImage(
  file: File,
  folder: 'gallery' | 'news' = 'gallery',
  options?: { maxWidth?: number; quality?: number }
): Promise<{ url: string; storageUsed: boolean }> {
  const { blob, dataUrl } = await compressImage(
    file,
    options?.maxWidth ?? 1200,
    options?.quality ?? 0.8
  );

  if (isSupabaseConfigured && supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session) {
        const safeName = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
        const { error: uploadErr } = await supabase.storage
          .from(MEDIA_BUCKET)
          .upload(safeName, blob, {
            contentType: 'image/webp',
            cacheControl: '31536000',
            upsert: false,
          });
        if (!uploadErr) {
          const { data: pub } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(safeName);
          if (pub?.publicUrl) {
            return { url: pub.publicUrl, storageUsed: true };
          }
        }
      }
    } catch {
      // Bucket not created or offline — fall through to compressed data URL
    }
  }

  return { url: dataUrl, storageUsed: false };
}
