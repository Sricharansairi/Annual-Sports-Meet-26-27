/**
 * Client-side AI Portrait Processor:
 * 1. Runs in-browser AI background removal via `@imgly/background-removal` (free, zero API key)
 * 2. Composites the foreground subject cleanly centered onto a crisp WebP portrait
 * 3. Falls back smoothly to the compressed original portrait if offline or unavailable
 */
async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function resizeToSquareWebp(input: Blob | File, size = 720): Promise<string> {
  const url = URL.createObjectURL(input);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Transparent canvas so PNG/WebP preserves clean cutout edges
    ctx.clearRect(0, 0, size, size);

    // Center-top cover fit so face & shoulders sit naturally inside the frame
    const scale = Math.max(size / img.width, size / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = (size - drawW) / 2;
    const dy = Math.min(0, (size - drawH) * 0.2);

    ctx.drawImage(img, dx, dy, drawW, drawH);
    return canvas.toDataURL('image/webp', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function processAthletePortrait(
  file: File,
  options?: {
    removeBackground?: boolean;
    onProgress?: (status: string) => void;
  }
): Promise<{ dataUrl: string; bgRemoved: boolean }> {
  const shouldRemove = options?.removeBackground !== false;

  if (shouldRemove) {
    try {
      options?.onProgress?.('Loading AI background remover...');
      const mod = await import('@imgly/background-removal');
      const removeBackground = mod.removeBackground;

      options?.onProgress?.('Removing background...');
      const cutoutBlob = await removeBackground(file, {
        output: { format: 'image/png', quality: 0.9 },
        progress: (key: string, current: number, total: number) => {
          if (total > 0) {
            const pct = Math.min(100, Math.round((current / total) * 100));
            if (key.includes('fetch')) {
              options?.onProgress?.(`Preparing AI model... ${pct}%`);
            } else {
              options?.onProgress?.(`Cutting out background... ${pct}%`);
            }
          }
        },
      });

      options?.onProgress?.('Framing portrait...');
      const framedUrl = await resizeToSquareWebp(cutoutBlob, 720);
      return { dataUrl: framedUrl, bgRemoved: true };
    } catch (err) {
      console.warn('AI background removal unavailable, falling back to cropped portrait:', err);
    }
  }

  options?.onProgress?.('Optimizing photo...');
  try {
    const resized = await resizeToSquareWebp(file, 720);
    return { dataUrl: resized, bgRemoved: false };
  } catch {
    const rawUrl = await blobToDataUrl(file);
    return { dataUrl: rawUrl, bgRemoved: false };
  }
}
