export interface CompressedImageResult {
  analysisDataUrl: string;
  thumbnailDataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
}

function loadImageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function drawResized(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width,
    height,
  };
}

export async function compressImageDataUrl(rawDataUrl: string): Promise<CompressedImageResult> {
  const img = await loadImageFromSource(rawDataUrl);
  const analysis = drawResized(img, 1280, 0.82);

  // Compress thumbnail strictly under 420,000 chars for Firestore document safety
  let thumb = drawResized(img, 680, 0.68).dataUrl;
  if (thumb.length > 420000) {
    thumb = drawResized(img, 520, 0.56).dataUrl;
  }
  if (thumb.length > 420000) {
    thumb = drawResized(img, 400, 0.48).dataUrl;
  }

  return {
    analysisDataUrl: analysis.dataUrl,
    thumbnailDataUrl: thumb,
    mimeType: 'image/jpeg',
    width: analysis.width,
    height: analysis.height,
  };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const isImageMime = file.type.startsWith('image/');
    const hasImageExt = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.name);
    if (!isImageMime && !hasImageExt) {
      reject(new Error('Please select a valid image photograph (JPEG, PNG, WebP, or HEIC).'));
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      reject(new Error('Image exceeds the 25MB upload limit.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  try {
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
    if (typeof ts === 'string') {
      return new Date(ts).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  } catch {
    return 'Recent';
  }
  return 'Recent';
}
