import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_STAMP_IMAGE_DATA_URL_LENGTH,
  containsArabic,
  createDefaultSecondaryStamp,
  createDefaultTeacherStamp,
  getStampInkHex,
  isValidStampImageDataUrl,
  normalizeTeacherStamp,
  sanitizeStampForFirestore,
} from './stamp.ts';

test('default stamps include both أسر أسلام and yala_code', () => {
  const primary = createDefaultTeacherStamp('asser.adam411@gmail.com');
  assert.equal(primary.enabled, true);
  assert.equal(primary.title, 'أسر أسلام');
  assert.equal(primary.subtitle, 'DEUTSCHLEHRER · DEUTSCHKURS');
  assert.equal(primary.badgeText, 'GEPRÜFT');
  assert.equal(primary.style, 'circular');
  assert.equal(primary.inkColor, 'crimson');

  const secondary = createDefaultSecondaryStamp();
  assert.equal(secondary.enabled, true);
  assert.equal(secondary.title, 'yala_code');
  assert.equal(secondary.subtitle, 'CODING & TECH ACADEMY');
  assert.equal(secondary.badgeText, 'VERIFIED');
  assert.equal(secondary.style, 'rectangular');
  assert.equal(secondary.inkColor, 'navy');
});

test('containsArabic accurately distinguishes Arabic and Latin stamp labels', () => {
  assert.equal(containsArabic('أسر أسلام'), true);
  assert.equal(containsArabic('yala_code'), false);
});

test('normalizeTeacherStamp supports secondary slot fallback and rejects unsafe URLs', () => {
  const fallbackSecondary = normalizeTeacherStamp(undefined, undefined, 'secondary');
  assert.equal(fallbackSecondary.title, 'yala_code');
  assert.equal(fallbackSecondary.style, 'rectangular');

  const validPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const normalizedValid = normalizeTeacherStamp({
    enabled: false,
    title: '  yala_code  ',
    subtitle: 'Coding Lab',
    badgeText: 'OFFICIAL',
    style: 'rectangular',
    inkColor: 'gold',
    customImageDataUrl: validPng,
  });

  assert.equal(normalizedValid.enabled, false);
  assert.equal(normalizedValid.title, 'yala_code');
  assert.equal(normalizedValid.style, 'rectangular');
  assert.equal(normalizedValid.inkColor, 'gold');
  assert.equal(normalizedValid.customImageDataUrl, validPng);

  const oversized = `data:image/png;base64,${'A'.repeat(MAX_STAMP_IMAGE_DATA_URL_LENGTH)}`;
  assert.equal(isValidStampImageDataUrl(oversized), false);
  assert.equal(isValidStampImageDataUrl('javascript:alert(1)'), false);

  const sanitized = sanitizeStampForFirestore({
    enabled: true,
    title: 'yala_code',
    subtitle: 'Sub',
    badgeText: 'OK',
    style: 'rectangular',
    inkColor: 'navy',
    customImageDataUrl: 'https://evil.example/stamp.png',
  }, 'secondary');
  assert.equal(sanitized.customImageDataUrl, undefined);
});

test('getStampInkHex adapts ink contrast between light cards and dark UI', () => {
  assert.equal(getStampInkHex('crimson', false), '#C8102E');
  assert.equal(getStampInkHex('gold', true), '#FFCE00');
  assert.equal(getStampInkHex('navy', true), '#60A5FA');
});
