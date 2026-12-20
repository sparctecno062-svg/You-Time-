export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\p{L}\p{N}_]{2,40}/gu) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    unique.add(m.slice(1).toLowerCase());
  }
  return Array.from(unique).slice(0, 15);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-zA-Z0-9_.]{3,30}/g) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    unique.add(m.slice(1).toLowerCase());
  }
  return Array.from(unique).slice(0, 10);
}

export function sanitizeUsername(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 30);
}

export function validateUsername(username: string): { valid: boolean; error?: string } {
  const clean = username.trim();
  if (clean.length < 3) {
    return { valid: false, error: 'Username бояд ҳадди ақал 3 аломат бошад.' };
  }
  if (clean.length > 30) {
    return { valid: false, error: 'Username набояд аз 30 аломат зиёд бошад.' };
  }
  if (!/^[a-z0-9_.]+$/.test(clean)) {
    return { valid: false, error: 'Танҳо ҳарфҳои лотинӣ, рақам, _ ва нуқта иҷозат аст.' };
  }
  return { valid: true };
}

export function validateSafeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? '' : trimmed;
  }
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function validateMediaUpload(mimeType: string, sizeBytes: number, maxBytes = 25 * 1024 * 1024): { valid: boolean; error?: string } {
  const allowedPrefixes = [
    'image/jpeg',
    'image/jpg',
    'image/pjpeg',
    'image/png',
    'image/x-png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/bmp',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'audio/webm',
    'audio/mpeg',
    'audio/ogg',
    'audio/wav',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
  ];
  if (!allowedPrefixes.includes(mimeType.toLowerCase())) {
    return { valid: false, error: 'Навъи файл дастгирӣ намешавад.' };
  }
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    return { valid: false, error: `Ҳаҷми файл бояд камтар аз ${Math.round(maxBytes / (1024 * 1024))} МБ бошад.` };
  }
  return { valid: true };
}

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|heic|heif|jfif|bmp|avif)$/i;

export function validateAvatarFile(
  mimeType: string,
  sizeBytes: number,
  maxBytes = 25 * 1024 * 1024,
  fileName = '',
): { valid: boolean; error?: string } {
  const mime = mimeType.toLowerCase().trim();
  const isImageMime = mime.startsWith('image/') && mime !== 'image/svg+xml';
  const isImageExt = !mime && IMAGE_EXTENSIONS.test(fileName);
  if (!isImageMime && !isImageExt) {
    return { valid: false, error: 'Лутфан файли расмро интихоб кунед (JPG, PNG, WebP, GIF, HEIC).' };
  }
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Ҳаҷми расм бояд камтар аз ${Math.round(maxBytes / (1024 * 1024))} МБ бошад.`,
    };
  }
  return { valid: true };
}

export function normalizeImageDimensions(
  width: number,
  height: number,
  maxSide = 1280,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxSide) {
    return { width: safeW, height: safeH };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

/**
 * Pure square-crop transform calculator for profile photo cropping.
 * offsetX/offsetY are normalized in [-1, 1] relative to the available pan range.
 */
export function computeAvatarCropRect(
  imgWidth: number,
  imgHeight: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): { sx: number; sy: number; size: number } {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const clampedZoom = Math.min(3, Math.max(1, zoom));
  const baseSide = Math.min(safeW, safeH);
  const cropSide = baseSide / clampedZoom;

  const maxShiftX = Math.max(0, (safeW - cropSide) / 2);
  const maxShiftY = Math.max(0, (safeH - cropSide) / 2);

  const clampedX = Math.min(1, Math.max(-1, offsetX));
  const clampedY = Math.min(1, Math.max(-1, offsetY));

  const sx = (safeW - cropSide) / 2 - clampedX * maxShiftX;
  const sy = (safeH - cropSide) / 2 - clampedY * maxShiftY;

  return {
    sx: Math.max(0, Math.min(safeW - cropSide, sx)),
    sy: Math.max(0, Math.min(safeH - cropSide, sy)),
    size: cropSide,
  };
}

