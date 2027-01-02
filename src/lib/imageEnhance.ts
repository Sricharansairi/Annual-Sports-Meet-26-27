/**
 * Browser-side Image Enhancer & Upscaler for Gallery Photos:
 * - Upscales small/soft images cleanly up to 1600px wide (high-quality smoothing)
 * - Applies a gentle unsharp-mask sharpen pass to fix mild motion/focus blur
 * - Adds a subtle contrast + saturation clarity boost for outdoor sports photos
 */
export async function enhanceGalleryImage(sourceUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image for enhancement.'));
    el.src = sourceUrl;
  });

  // Upscale soft images to crisp ~1440px-1600px wide (capped so memory stays light)
  const targetMax = 1600;
  const minUpscale = 1280;
  const longest = Math.max(img.width, img.height);
  let scale = 1;
  if (longest < minUpscale) scale = Math.min(2, minUpscale / longest);
  else if (longest > targetMax) scale = targetMax / longest;

  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Subtle clarity/color lift
  ctx.filter = 'contrast(1.07) brightness(1.03) saturate(1.12)';
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = 'none';

  // Gentle unsharp-mask sharpen convolution (enhances blurred edges cleanly)
  try {
    const imageData = ctx.getImageData(0, 0, w, h);
    const src = imageData.data;
    const out = new Uint8ClampedArray(src.length);
    const amount = 0.28; // natural crispness without halos

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          out[i] = src[i];
          out[i + 1] = src[i + 1];
          out[i + 2] = src[i + 2];
          out[i + 3] = src[i + 3];
          continue;
        }
        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;

        for (let c = 0; c < 3; c++) {
          const avg = (src[up + c] + src[dn + c] + src[lf + c] + src[rt + c]) * 0.25;
          const sharpened = src[i + c] + (src[i + c] - avg) * (amount * 2.2);
          out[i + c] = Math.max(0, Math.min(255, sharpened));
        }
        out[i + 3] = src[i + 3];
      }
    }
    ctx.putImageData(new ImageData(out, w, h), 0, 0);
  } catch {
    // CORS-tainted canvas fallback — filter lift already applied
  }

  return canvas.toDataURL('image/webp', 0.9);
}

/**
 * Converts a portrait (or any) photo into a crisp 1600x1000 landscape canvas
 * by placing the full uncropped photo sharply in the center over a softly blurred,
 * slightly dimmed ambient copy of itself on the left & right edges.
 * Zero cropped heads, zero distortion, instant and 100% free in-browser.
 */
export async function convertPortraitToLandscape(
  sourceUrl: string,
  targetW = 1600,
  targetH = 1000
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image for landscape conversion.'));
    el.src = sourceUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Blurred ambient cover backdrop filling the entire landscape canvas
  const bgScale = Math.max(targetW / img.width, targetH / img.height);
  const bgW = img.width * bgScale * 1.08;
  const bgH = img.height * bgScale * 1.08;
  const bgX = (targetW - bgW) / 2;
  const bgY = (targetH - bgH) / 2;

  ctx.save();
  ctx.filter = 'blur(34px) brightness(0.84) saturate(1.12)';
  ctx.drawImage(img, bgX, bgY, bgW, bgH);
  ctx.restore();

  // 2. Crisp uncropped foreground photo centered with subtle drop shadow
  const fgScale = Math.min(targetW / img.width, targetH / img.height);
  const fgW = img.width * fgScale;
  const fgH = img.height * fgScale;
  const fgX = (targetW - fgW) / 2;
  const fgY = (targetH - fgH) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
  ctx.shadowBlur = 32;
  ctx.drawImage(img, fgX, fgY, fgW, fgH);
  ctx.restore();

  return canvas.toDataURL('image/webp', 0.9);
}
