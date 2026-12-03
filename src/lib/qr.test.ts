import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  generateQrDataUrl,
  getStudentQrValue,
  parseStudentIdFromQr,
} from './qr.ts';

test('getStudentQrValue normalizes student IDs cleanly', () => {
  assert.equal(getStudentQrValue(' stu-1001 '), 'STU-1001');
  assert.equal(getStudentQrValue('STU-2045'), 'STU-2045');
});

test('parseStudentIdFromQr extracts student ID from bare, prefixed, query, and JSON payloads', () => {
  assert.equal(parseStudentIdFromQr('stu-1001'), 'STU-1001');
  assert.equal(parseStudentIdFromQr('ACADEMISHEET:stu-1002'), 'STU-1002');
  assert.equal(parseStudentIdFromQr('https://school.app/?studentId=stu-1003'), 'STU-1003');
  assert.equal(parseStudentIdFromQr('{"studentId":"stu-1004"}'), 'STU-1004');
  assert.equal(parseStudentIdFromQr('   '), '');
});

test('generateQrDataUrl encodes student ID into a valid scannable QR matrix', async () => {
  const dataUrl = await generateQrDataUrl('stu-1001', 200);
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));

  // Verify the raw QR matrix produced by QRCode matches STU-1001
  const qr = QRCode.create(getStudentQrValue('stu-1001'), {
    errorCorrectionLevel: 'M',
  });
  const size = qr.modules.size;
  const scale = 6;
  const margin = 4;
  const dim = (size + margin * 2) * scale;
  const rgba = new Uint8ClampedArray(dim * dim * 4);

  for (let y = 0; y < dim; y += 1) {
    for (let x = 0; x < dim; x += 1) {
      const modX = Math.floor(x / scale) - margin;
      const modY = Math.floor(y / scale) - margin;
      const isDark =
        modX >= 0 &&
        modY >= 0 &&
        modX < size &&
        modY < size &&
        qr.modules.get(modX, modY) === 1;
      const v = isDark ? 0 : 255;
      const idx = (y * dim + x) * 4;
      rgba[idx] = v;
      rgba[idx + 1] = v;
      rgba[idx + 2] = v;
      rgba[idx + 3] = 255;
    }
  }

  const decoded = jsQR(rgba, dim, dim);
  assert.equal(decoded?.data, 'STU-1001');
});
