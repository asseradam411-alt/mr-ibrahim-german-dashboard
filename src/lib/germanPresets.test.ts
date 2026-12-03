import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GERMAN_CEFR_LEVELS,
  buildAbsentFollowUpSummary,
  mergeLevelSuggestions,
} from './germanPresets.ts';

test('GERMAN_CEFR_LEVELS includes A1 through C1 with clean codes', () => {
  assert.deepEqual(
    GERMAN_CEFR_LEVELS.map((l) => l.levelName),
    ['A1', 'A2', 'B1', 'B2', 'C1']
  );
});

test('mergeLevelSuggestions preserves existing levels first without case duplicates', () => {
  const merged = mergeLevelSuggestions(['a1', '1. Sekundarstufe']);
  assert.equal(merged[0], 'a1');
  assert.equal(merged[1], '1. Sekundarstufe');
  assert.equal(
    merged.filter((item) => item.toLowerCase() === 'a1').length,
    1
  );
  assert.ok(merged.includes('B2'));
});

test('buildAbsentFollowUpSummary formats absent students with parent phones and notes', () => {
  const report = buildAbsentFollowUpSummary({
    date: '2026-12-03',
    courseTitle: 'Deutsch B1 Konversation',
    absentMarks: [
      {
        studentId: 'STU-1001',
        studentName: 'Lukas Müller',
        studentLevel: 'B1',
        note: 'Krankmeldung',
      },
    ],
    students: [
      {
        studentId: 'STU-1001',
        parentName: 'Sabine Müller',
        parentPhone: '+49 170 5550199',
      },
    ],
  });

  assert.match(report, /Deutsch B1 Konversation \(2026-12-03\)/);
  assert.match(report, /Lukas Müller \[STU-1001 · B1\]/);
  assert.match(report, /Sabine Müller \(\+49 170 5550199\)/);
  assert.match(report, /Note: Krankmeldung/);
});
