/**
 * Client-side image resizing & WebP/JPEG compression (Instagram/Facebook style).
 * Shrinks multi-megabyte camera/upload photos to lightweight base64 data URLs
 * before persisting to MongoDB.
 */

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageFile(
  file,
  { maxWidth = 1280, maxHeight = 1280, quality = 0.82 } = {}
) {
  if (!file || !file.type?.startsWith('image/')) {
    return readFileAsDataUrl(file);
  }
  // Keep GIFs/SVGs untouched so animations/vectors are preserved
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return readFileAsDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = objectUrl;
    });

    let { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return readFileAsDataUrl(file);

    const scale = Math.min(1, maxWidth / w, maxHeight / h);
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return readFileAsDataUrl(file);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP for ~30% smaller payloads; fallback to JPEG if browser returns PNG
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
