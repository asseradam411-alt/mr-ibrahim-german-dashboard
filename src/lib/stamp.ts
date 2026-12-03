import type { StampInkColor, StampStyle, TeacherStampConfig } from './types.ts';

export const MAX_STAMP_IMAGE_DATA_URL_LENGTH = 150_000;

export const STAMP_INK_PALETTE: Record<
  StampInkColor,
  { label: string; stroke: string; softBg: string }
> = {
  crimson: {
    label: 'German Crimson',
    stroke: '#C8102E',
    softBg: 'rgba(200, 16, 46, 0.08)',
  },
  navy: {
    label: 'Official Navy',
    stroke: '#1D4ED8',
    softBg: 'rgba(29, 78, 216, 0.08)',
  },
  gold: {
    label: 'Deutsch Gold',
    stroke: '#D97706',
    softBg: 'rgba(217, 119, 6, 0.10)',
  },
  black: {
    label: 'Classic Ink',
    stroke: '#18181B',
    softBg: 'rgba(24, 24, 27, 0.08)',
  },
};

export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function getStampInkHex(
  inkColor: StampInkColor,
  onDarkBackground = false
): string {
  if (onDarkBackground) {
    if (inkColor === 'crimson') return '#FB7185';
    if (inkColor === 'navy') return '#60A5FA';
    if (inkColor === 'gold') return '#FFCE00';
    return '#E4E4E7';
  }
  return STAMP_INK_PALETTE[inkColor]?.stroke ?? STAMP_INK_PALETTE.crimson.stroke;
}

export function createDefaultTeacherStamp(_ownerEmail?: string): TeacherStampConfig {
  return {
    enabled: true,
    title: 'أسر أسلام',
    subtitle: 'DEUTSCHLEHRER · DEUTSCHKURS',
    badgeText: 'GEPRÜFT',
    style: 'circular',
    inkColor: 'crimson',
  };
}

export function createDefaultSecondaryStamp(): TeacherStampConfig {
  return {
    enabled: true,
    title: 'yala_code',
    subtitle: 'CODING & TECH ACADEMY',
    badgeText: 'VERIFIED',
    style: 'rectangular',
    inkColor: 'navy',
  };
}

export function isValidStampImageDataUrl(url: string): boolean {
  if (!url) return true;
  if (url.length > MAX_STAMP_IMAGE_DATA_URL_LENGTH) return false;
  return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(url);
}

export function normalizeTeacherStamp(
  raw: unknown,
  fallbackOwnerEmail?: string,
  slot: 'primary' | 'secondary' = 'primary'
): TeacherStampConfig {
  const defaults =
    slot === 'secondary'
      ? createDefaultSecondaryStamp()
      : createDefaultTeacherStamp(fallbackOwnerEmail);

  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : defaults.enabled;

  const rawTitle = typeof obj.title === 'string' ? obj.title.trim().slice(0, 60) : '';
  const title = rawTitle || defaults.title;

  const subtitle =
    typeof obj.subtitle === 'string'
      ? obj.subtitle.trim().slice(0, 80)
      : defaults.subtitle;

  const badgeText =
    typeof obj.badgeText === 'string'
      ? obj.badgeText.trim().slice(0, 32)
      : defaults.badgeText;

  const style: StampStyle =
    obj.style === 'rectangular' || obj.style === 'circular'
      ? obj.style
      : defaults.style;

  const inkColor: StampInkColor =
    obj.inkColor === 'crimson' ||
    obj.inkColor === 'navy' ||
    obj.inkColor === 'gold' ||
    obj.inkColor === 'black'
      ? obj.inkColor
      : defaults.inkColor;

  const rawImage =
    typeof obj.customImageDataUrl === 'string' ? obj.customImageDataUrl.trim() : '';

  const normalized: TeacherStampConfig = {
    enabled,
    title,
    subtitle,
    badgeText,
    style,
    inkColor,
  };

  if (rawImage && isValidStampImageDataUrl(rawImage)) {
    normalized.customImageDataUrl = rawImage;
  }

  return normalized;
}

export function sanitizeStampForFirestore(
  stamp: TeacherStampConfig,
  slot: 'primary' | 'secondary' = 'primary'
): TeacherStampConfig {
  const normalized = normalizeTeacherStamp(stamp, undefined, slot);
  const payload: TeacherStampConfig = {
    enabled: normalized.enabled,
    title: normalized.title,
    subtitle: normalized.subtitle,
    badgeText: normalized.badgeText,
    style: normalized.style,
    inkColor: normalized.inkColor,
  };
  if (normalized.customImageDataUrl) {
    payload.customImageDataUrl = normalized.customImageDataUrl;
  }
  return payload;
}

export async function resizeStampImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG stamp image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.src = objectUrl;
    });

    let maxDim = 240;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(24, Math.round((img.width || maxDim) * scale));
      const height = Math.max(24, Math.round((img.height || maxDim) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas is unavailable in this browser.');
      }

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= MAX_STAMP_IMAGE_DATA_URL_LENGTH && isValidStampImageDataUrl(pngUrl)) {
        return pngUrl;
      }

      const webpUrl = canvas.toDataURL('image/webp', 0.85);
      if (webpUrl.length <= MAX_STAMP_IMAGE_DATA_URL_LENGTH && isValidStampImageDataUrl(webpUrl)) {
        return webpUrl;
      }

      maxDim = Math.round(maxDim * 0.72);
    }

    throw new Error('Image is too large even after compression. Please use a simpler PNG.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  radius: number,
  isTop: boolean
): void {
  if (!text) return;

  // Never split Arabic characters individually along an arc; keep ligatures connected.
  if (containsArabic(text)) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.fillText(text, 0, isTop ? -radius * 0.88 : radius * 0.88);
    ctx.restore();
    return;
  }

  const chars = text.split('');
  const anglePerChar = Math.min(0.16, (Math.PI * 1.15) / Math.max(chars.length, 6));
  const totalAngle = anglePerChar * (chars.length - 1);

  ctx.save();
  for (let i = 0; i < chars.length; i += 1) {
    const offset = i * anglePerChar - totalAngle / 2;
    ctx.save();
    if (isTop) {
      ctx.rotate(offset);
      ctx.translate(0, -radius);
    } else {
      ctx.rotate(-offset);
      ctx.translate(0, radius);
    }
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export async function drawTeacherStampOnCanvas(
  ctx: CanvasRenderingContext2D,
  stamp: TeacherStampConfig,
  centerX: number,
  centerY: number,
  size = 112
): Promise<void> {
  if (!stamp.enabled) return;

  if (stamp.customImageDataUrl && isValidStampImageDataUrl(stamp.customImageDataUrl)) {
    const img = new Image();
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not load custom stamp image.'));
        img.src = stamp.customImageDataUrl!;
      });

      const scale = Math.min(size / (img.width || size), size / (img.height || size));
      const drawW = (img.width || size) * scale;
      const drawH = (img.height || size) * scale;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate((-7 * Math.PI) / 180);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
      return;
    } catch {
      // Fallback to vector stamp if custom image fails to decode
    }
  }

  const ink = getStampInkHex(stamp.inkColor, false);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;

  if (stamp.style === 'rectangular') {
    ctx.rotate((-5 * Math.PI) / 180);
    const boxW = size * 1.48;
    const boxH = size * 0.72;

    ctx.fillStyle = STAMP_INK_PALETTE[stamp.inkColor]?.softBg ?? 'rgba(200,16,46,0.08)';
    ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);

    ctx.lineWidth = 3;
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-boxW / 2 + 5, -boxH / 2 + 5, boxW - 10, boxH - 10);

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (containsArabic(stamp.title)) {
      ctx.direction = 'rtl';
    }
    ctx.font = `bold ${Math.round(size * 0.16)}px sans-serif`;
    ctx.fillText(stamp.title.slice(0, 26), 0, -boxH * 0.18);

    ctx.direction = containsArabic(stamp.subtitle) ? 'rtl' : 'ltr';
    ctx.font = `600 ${Math.round(size * 0.095)}px monospace`;
    ctx.fillText(stamp.subtitle.slice(0, 32), 0, boxH * 0.05);

    if (stamp.badgeText) {
      ctx.direction = containsArabic(stamp.badgeText) ? 'rtl' : 'ltr';
      ctx.font = `bold ${Math.round(size * 0.1)}px monospace`;
      ctx.fillText(`★ ${stamp.badgeText.slice(0, 18)} ★`, 0, boxH * 0.28);
    }

    ctx.restore();
    return;
  }

  // Circular stamp: if title has Arabic, place full connected Arabic in center banner
  // and put Latin subtitle/badge on top & bottom arcs for crisp rendering.
  ctx.rotate((-8 * Math.PI) / 180);
  const outerR = size * 0.48;
  const innerR = size * 0.41;
  const textR = size * 0.335;

  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.fillStyle = STAMP_INK_PALETTE[stamp.inkColor]?.softBg ?? 'rgba(200,16,46,0.08)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.setLineDash([2, 3]);
  ctx.arc(0, 0, size * 0.23, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  const titleHasArabic = containsArabic(stamp.title);
  const topArcText = titleHasArabic
    ? (stamp.subtitle || 'DEUTSCHKURS').slice(0, 28).toUpperCase()
    : stamp.title.slice(0, 24).toUpperCase();
  const bottomArcText = titleHasArabic
    ? (stamp.badgeText || 'GEPRÜFT').slice(0, 20).toUpperCase()
    : stamp.subtitle.slice(0, 28).toUpperCase();
  const centerBannerText = titleHasArabic
    ? stamp.title.slice(0, 22)
    : (stamp.badgeText || 'GEPRÜFT').slice(0, 16);

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(size * 0.085)}px sans-serif`;
  drawArcText(ctx, topArcText, textR, true);

  ctx.font = `bold ${Math.round(size * 0.08)}px monospace`;
  drawArcText(ctx, bottomArcText, textR, false);

  // Center banner
  const bannerW = outerR * 1.54;
  const bannerH = size * 0.23;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH);

  ctx.fillStyle = ink;
  ctx.direction = containsArabic(centerBannerText) ? 'rtl' : 'ltr';
  ctx.font = titleHasArabic
    ? `bold ${Math.round(size * 0.145)}px sans-serif`
    : `bold ${Math.round(size * 0.115)}px monospace`;
  ctx.fillText(centerBannerText, 0, 1);

  ctx.restore();
}
