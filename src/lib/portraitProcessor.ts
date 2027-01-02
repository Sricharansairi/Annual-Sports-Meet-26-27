/**
 * Non-blocking Client-side AI Portrait Processor:
 * 1. Downscales input image to <= 512px FIRST so ONNX inference is ~10x faster
 * 2. Runs `@imgly/background-removal` with the fast quantized `isnet_quint8` model
 *    and yields to the UI thread (`setTimeout`) so typing & clicking stay responsive
 * 3. Composites the cutout onto a crisp 600x600 transparent WebP portrait
 */
async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function downscaleToBlob(file: File, maxDim = 512): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = url;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b || file), 'image/jpeg', 0.9);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function resizeToSquareWebp(input: Blob | File, size = 600): Promise<string> {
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
    onInstantPreview?: (dataUrl: string) => void;
  }
): Promise<{ dataUrl: string; bgRemoved: boolean }> {
  // Show instant cropped preview immediately so the user sees feedback right away
  try {
    const quickPreview = await resizeToSquareWebp(file, 600);
    options?.onInstantPreview?.(quickPreview);
  } catch {
    // ignore preview failure
  }

  const shouldRemove = options?.removeBackground !== false;

  if (shouldRemove) {
    try {
      // Yield a frame so typing/UI stays responsive before loading WASM
      await new Promise((r) => setTimeout(r, 40));

      options?.onProgress?.('Optimizing photo for AI...');
      const smallInput = await downscaleToBlob(file, 512);

      options?.onProgress?.('Loading fast AI model...');
      const mod = await import('@imgly/background-removal');
      const removeBackground = mod.removeBackground;

      options?.onProgress?.('Removing background...');
      const cutoutBlob = await removeBackground(smallInput, {
        model: 'isnet_quint8',
        output: { format: 'image/png', quality: 0.88 },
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
      const framedUrl = await resizeToSquareWebp(cutoutBlob, 600);
      return { dataUrl: framedUrl, bgRemoved: true };
    } catch (err) {
      console.warn('AI background removal unavailable, falling back to cropped portrait:', err);
    }
  }

  options?.onProgress?.('Optimizing photo...');
  try {
    const resized = await resizeToSquareWebp(file, 600);
    return { dataUrl: resized, bgRemoved: false };
  } catch {
    const rawUrl = await blobToDataUrl(file);
    return { dataUrl: rawUrl, bgRemoved: false };
  }
}
