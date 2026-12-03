import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { drawTeacherStampOnCanvas } from './stamp.ts';
import type { StudentRow, TeacherStampConfig } from './types.ts';

/**
 * Canonical QR payload for a student — derived directly from their Student ID
 * so any standard QR scanner or AcademiSheet attendance scanner resolves the ID.
 */
export function getStudentQrValue(studentId: string): string {
  return studentId.trim().toUpperCase();
}

/**
 * Extracts a normalized Student ID from raw scanned QR text.
 * Supports bare IDs ("STU-1001"), prefixed IDs ("ACADEMISHEET:STU-1001"),
 * query strings ("id=STU-1001"), or JSON payloads ({"studentId":"STU-1001"}).
 */
export function parseStudentIdFromQr(rawPayload: string): string {
  const trimmed = rawPayload.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { studentId?: unknown; id?: unknown };
      const candidate =
        typeof parsed.studentId === 'string'
          ? parsed.studentId
          : typeof parsed.id === 'string'
          ? parsed.id
          : '';
      if (candidate.trim()) return candidate.trim().toUpperCase();
    } catch {
      // Fall through to plain parsing
    }
  }

  const prefixMatch = trimmed.match(/^ACADEMISHEET:([a-zA-Z0-9_-]+)$/i);
  if (prefixMatch) {
    return prefixMatch[1].toUpperCase();
  }

  const queryMatch = trimmed.match(/(?:studentId|id)=([a-zA-Z0-9_-]+)/i);
  if (queryMatch) {
    return queryMatch[1].toUpperCase();
  }

  return trimmed.toUpperCase();
}

export async function generateQrDataUrl(
  studentId: string,
  size = 240
): Promise<string> {
  const value = getStudentQrValue(studentId);
  if (!value) return '';
  return QRCode.toDataURL(value, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadStudentQrPng(
  studentId: string,
  studentName: string
): Promise<void> {
  const normalizedId = getStudentQrValue(studentId);
  const url = await generateQrDataUrl(normalizedId, 512);
  const safeName = studentName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  triggerPngDownload(
    url,
    `${normalizedId}${safeName ? `_${safeName}` : ''}_qr.png`
  );
}

export async function downloadStudentIdCardPng(
  student: StudentRow,
  primaryStamp?: TeacherStampConfig,
  secondaryStamp?: TeacherStampConfig
): Promise<void> {
  const normalizedId = getStudentQrValue(student.studentId);
  const qrDataUrl = await generateQrDataUrl(normalizedId, 260);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 430;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    await downloadStudentQrPng(student.studentId, student.studentName);
    return;
  }

  // Card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer border
  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  // Header strip (Schwarz) + tricolor German ribbon
  ctx.fillStyle = '#18181B';
  ctx.fillRect(0, 0, canvas.width, 72);
  ctx.fillStyle = '#DD0000';
  ctx.fillRect(0, 72, canvas.width / 2, 5);
  ctx.fillStyle = '#FFCE00';
  ctx.fillRect(canvas.width / 2, 72, canvas.width / 2, 5);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('AcademiSheet · Deutschkurs Pass', 32, 44);

  ctx.fillStyle = '#FFCE00';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(normalizedId, canvas.width - 32, 44);
  ctx.textAlign = 'left';

  // Left text block (compact vertical spacing leaves clear bottom-left zone for both stamps)
  ctx.fillStyle = '#64748B';
  ctx.font = '13px sans-serif';
  ctx.fillText('Student / Schüler', 32, 114);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(student.studentName.slice(0, 26), 32, 145);

  ctx.fillStyle = '#64748B';
  ctx.font = '13px sans-serif';
  ctx.fillText('German Level / Kursstufe', 32, 184);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(student.studentLevel.slice(0, 28), 32, 212);

  ctx.fillStyle = '#64748B';
  ctx.font = '13px sans-serif';
  ctx.fillText('Parent / Guardian Contact', 32, 250);

  ctx.fillStyle = '#334155';
  ctx.font = '15px sans-serif';
  ctx.fillText(
    `${student.parentName.slice(0, 24)} (${student.parentRelation})`,
    32,
    276
  );
  ctx.font = '15px monospace';
  ctx.fillText(student.parentPhone, 32, 300);

  // Right QR block
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Could not render QR image.'));
    qrImg.src = qrDataUrl;
  });

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(474, 102, 252, 252);
  ctx.drawImage(qrImg, 484, 112, 232, 232);

  ctx.fillStyle = '#64748B';
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SCAN ID: ${normalizedId}`, 600, 380);
  ctx.textAlign = 'left';

  const activeStamps = [primaryStamp, secondaryStamp].filter(
    (s): s is TeacherStampConfig => Boolean(s && s.enabled)
  );
  if (activeStamps.length === 2) {
    await drawTeacherStampOnCanvas(ctx, activeStamps[0], 116, 368, 96);
    await drawTeacherStampOnCanvas(ctx, activeStamps[1], 284, 368, 92);
  } else if (activeStamps.length === 1) {
    await drawTeacherStampOnCanvas(ctx, activeStamps[0], 160, 368, 98);
  }

  triggerPngDownload(canvas.toDataURL('image/png'), `${normalizedId}_id_card.png`);
}

export async function downloadStudentQrSheetPng(
  students: StudentRow[],
  label = 'all_students',
  primaryStamp?: TeacherStampConfig,
  secondaryStamp?: TeacherStampConfig
): Promise<void> {
  if (students.length === 0) return;

  const cols = 3;
  const rowsCount = Math.ceil(students.length / cols);
  const padding = 32;
  const headerH = 82;
  const gap = 20;
  const cardW = 340;
  const cardH = 310;

  const canvas = document.createElement('canvas');
  canvas.width = padding * 2 + cols * cardW + (cols - 1) * gap;
  canvas.height = padding * 2 + headerH + rowsCount * cardH + (rowsCount - 1) * gap;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top German tricolor ribbon
  const segW = canvas.width / 3;
  ctx.fillStyle = '#18181B';
  ctx.fillRect(0, 0, segW, 6);
  ctx.fillStyle = '#DD0000';
  ctx.fillRect(segW, 0, segW, 6);
  ctx.fillStyle = '#FFCE00';
  ctx.fillRect(segW * 2, 0, segW, 6);

  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`Deutschkurs QR Roster — ${label}`, padding, padding + 28);

  ctx.fillStyle = '#71717A';
  ctx.font = '14px monospace';
  ctx.fillText(
    `${students.length} student${students.length === 1 ? '' : 's'} · Scan ID for attendance`,
    padding,
    padding + 54
  );

  const activeStamps = [primaryStamp, secondaryStamp].filter(
    (s): s is TeacherStampConfig => Boolean(s && s.enabled)
  );
  if (activeStamps.length === 2) {
    await drawTeacherStampOnCanvas(
      ctx,
      activeStamps[0],
      canvas.width - padding - 208,
      padding + 40,
      86
    );
    await drawTeacherStampOnCanvas(
      ctx,
      activeStamps[1],
      canvas.width - padding - 76,
      padding + 40,
      82
    );
  } else if (activeStamps.length === 1) {
    await drawTeacherStampOnCanvas(
      ctx,
      activeStamps[0],
      canvas.width - padding - 82,
      padding + 40,
      88
    );
  }

  for (let i = 0; i < students.length; i += 1) {
    const stu = students[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padding + col * (cardW + gap);
    const y = padding + headerH + row * (cardH + gap);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, cardH);

    const normalizedId = getStudentQrValue(stu.studentId);
    const qrDataUrl = await generateQrDataUrl(normalizedId, 200);
    const qrImg = new Image();
    await new Promise<void>((resolve, reject) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => reject(new Error('Could not render QR sheet image.'));
      qrImg.src = qrDataUrl;
    });

    ctx.drawImage(qrImg, x + (cardW - 180) / 2, y + 18, 180, 180);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stu.studentName.slice(0, 26), x + cardW / 2, y + 228);

    ctx.fillStyle = '#C8102E';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(normalizedId, x + cardW / 2, y + 254);

    ctx.fillStyle = '#71717A';
    ctx.font = '13px sans-serif';
    ctx.fillText(stu.studentLevel.slice(0, 28), x + cardW / 2, y + 280);
    ctx.textAlign = 'left';
  }

  const safeLabel = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  triggerPngDownload(
    canvas.toDataURL('image/png'),
    `deutschkurs_qr_sheet_${safeLabel || 'roster'}.png`
  );
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = bitmapUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height);
    return code ? parseStudentIdFromQr(code.data) : null;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function decodeQrFromVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): string | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imageData.data, imageData.width, imageData.height);
  return code ? parseStudentIdFromQr(code.data) : null;
}
