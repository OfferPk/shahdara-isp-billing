// Chief idea 2027-01-01 (22:01 hourly): mohalla wasooli raftaar
// board — sirf aggregate feesad, sust mohalla pehle, zaati
// customer data board par nahi. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMohallaWasooliBoard, mohallaWasooliBoardHtml } from '../mohalla-wasooli-board.js';
import { TRANSLATIONS } from '../nav-language.js';

const summary = {
  month: '2027-01',
  rows: [
    { key: 'a', label: 'Test Tez Mohalla', collectedCents: 90000, dueCents: 10000, collectedPercent: 90 },
    { key: 'b', label: 'Test Sust Mohalla', collectedCents: 20000, dueCents: 80000, collectedPercent: 20 },
    { key: 'c', label: 'Test Darmiyana Mohalla', collectedCents: 60000, dueCents: 40000, collectedPercent: 60 },
    { key: 'd', label: 'Test Khaali Mohalla', collectedCents: 0, dueCents: 0, collectedPercent: 0 },
    { key: 'e', label: 'Test Sust Doosra', collectedCents: 10000, dueCents: 90000, collectedPercent: 10 },
  ],
  totalCollectedCents: 180000,
  totalDueCents: 220000,
  mohallaCount: 5,
};

test('board: sust pehle, band, reminder-pehle nishan, majmooi feesad', () => {
  const view = buildMohallaWasooliBoard(summary);
  assert.deepEqual(view.rows.map((r) => r.label), [
    'Test Sust Doosra', 'Test Sust Mohalla', 'Test Darmiyana Mohalla',
    'Test Tez Mohalla', 'Test Khaali Mohalla',
  ]);
  assert.deepEqual(view.rows.map((r) => r.percent), [10, 20, 60, 90, null]);
  assert.deepEqual(view.rows.map((r) => r.band), ['sust', 'sust', 'darmiyana', 'tez', 'nodue']);
  assert.equal(view.rows[0].reminderFirst, true);
  assert.equal(view.rows[1].reminderFirst, true);
  assert.equal(view.rows[2].reminderFirst, false);
  assert.equal(view.summary.sust, 2);
  assert.equal(view.summary.active, 4);
  assert.equal(view.summary.overallPercent, 45);
  // Raqam board ke data mein bhi nahi rehti.
  assert.ok(!('dueCents' in view.rows[0]));
});

test('board html: sirf feesad, naam/raqam nahi, khaali imaandari', () => {
  const html = mohallaWasooliBoardHtml(buildMohallaWasooliBoard(summary));
  assert.match(html, /Test Sust Doosra<\/strong> — <bdi>10%<\/bdi> collected · Slow · <strong>Reminder first<\/strong>/);
  assert.match(html, /aria-valuenow="10"/);
  assert.match(html, /No dues/);
  assert.ok(!/PKR|Rs |90000|80000/.test(html), 'raqam board par nahi');
  assert.match(mohallaWasooliBoardHtml(buildMohallaWasooliBoard({ rows: [] })), /No collection record/);
  assert.match(
    mohallaWasooliBoardHtml(buildMohallaWasooliBoard({ rows: [{ label: 'X', collectedCents: 0, dueCents: 0 }] })),
    /No collection record/,
  );
});

test('wiring/i18n: analytics section, 10 keys parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderMohallaWasooliBoard\(\)/);
  assert.match(app, /mohallaWasooliSection/);
  assert.match(app, /calculateMohallaBars\(state, new Date\(\)\)/);
  for (const key of ['wasooli_heading', 'wasooli_summary', 'wasooli_empty', 'wasooli_note', 'wasooli_sust', 'wasooli_darmiyana', 'wasooli_tez', 'wasooli_reminder_first', 'wasooli_no_due', 'wasooli_collected']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
