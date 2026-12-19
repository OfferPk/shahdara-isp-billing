/**
 * customers-satisfaction-quality-parts-js.test.js — Customers list JS
 * batch: satisfaction.js + quality-log.js + fault-parts.js guards.
 * Pattern-fake data only; no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validSatisfactionDate, validSatisfactionMonth, normalizeSatisfactionNote,
  findSatisfactionNote, upsertSatisfactionNote, satisfactionEligibleTicketIds,
  buildMonthlySatisfaction, satisfactionCsv,
} from '../satisfaction.js';
import {
  normalizeQualityEntry, qualityEntriesWithComparison, qualityLogSummary,
  qualityLogSummaryText, qualityLogCsv,
} from '../quality-log.js';
import {
  validFaultPartDate, normalizeFaultPart, normalizeFaultPartList,
  findFaultPart, partsForTicket, sumPartsForPeriod, faultPartCsv,
} from '../fault-parts.js';

test('S1 rating spellings fold to the canonical three', () => {
  assert.equal(normalizeSatisfactionNote({ ticketId: 't-1', rating: ' Satisfied ' }).rating, 'satisfied');
  assert.equal(normalizeSatisfactionNote({ ticketId: 't-1', rating: 'UN-HAPPY' }).rating, 'unhappy');
  assert.equal(normalizeSatisfactionNote({ ticketId: 't-1', rating: 'delighted' }), null);
});

test('S2 stored status spellings fold for eligibility', () => {
  assert.deepEqual(
    satisfactionEligibleTicketIds([
      { id: 't-1', status: 'Resolved' }, { id: 't-2', status: ' CLOSED ' }, { id: 't-3', status: 'Open' },
    ]),
    ['t-1', 't-2'],
  );
});

test('S3 category spellings fold to the plan label', () => {
  const view = buildMonthlySatisfaction(
    [{ ticketId: 't-1', rating: 'satisfied', recordedDate: '2026-11-05' }],
    [{ id: 't-1', mohalla: 'Bani', category: 'Slow Speed', status: 'resolved' }],
    '2026-11',
  );
  assert.equal(view.byCategory[0].name, 'Slow speed');
});

test('S4 placeholder ticket ids name nobody', () => {
  assert.equal(normalizeSatisfactionNote({ ticketId: 'unknown', rating: 'satisfied' }), null);
  assert.equal(normalizeSatisfactionNote({ ticketId: '-', rating: 'satisfied' }), null);
  assert.deepEqual(satisfactionEligibleTicketIds([{ id: 'n/a', status: 'resolved' }]), []);
});

test('S5 duplicate note for one ticket counts once, last wins', () => {
  const view = buildMonthlySatisfaction([
    { ticketId: 't-1', rating: 'unhappy', recordedDate: '2026-11-01' },
    { ticketId: 't-1', rating: 'satisfied', recordedDate: '2026-11-02' },
  ], [], '2026-11');
  assert.equal(view.totals.total, 1);
  assert.equal(view.totals.satisfied, 1);
  assert.equal(view.allNotes, 1);
});

test('S6 Urdu digits fold in date/month, year 0000 refused', () => {
  assert.equal(validSatisfactionDate('۲۰۲۶-۱۱-۰۵'), '2026-11-05');
  assert.equal(validSatisfactionMonth('۲۰۲۶-۱۱'), '2026-11');
  assert.equal(validSatisfactionDate('0000-01-01'), null);
  assert.equal(validSatisfactionMonth('0000-01'), null);
});

test('S7 numeric and string ticket ids are one group', () => {
  assert.equal(normalizeSatisfactionNote({ ticketId: 101, rating: 'neutral' }).ticketId, '101');
  assert.equal(findSatisfactionNote([{ ticketId: '101', rating: 'neutral' }], 101).rating, 'neutral');
  assert.equal(upsertSatisfactionNote([], { ticketId: 101, rating: 'neutral' }, [101]).length, 1);
});

test('S8 satisfaction CSV formula cells are guarded, quoted too', () => {
  const view = buildMonthlySatisfaction(
    [{ ticketId: 't-1', rating: 'satisfied', note: '=2+2,evil', recordedDate: '2026-11-05' }],
    [{ id: 't-1', mohalla: '+Bani', category: 'slow_speed', status: 'resolved' }],
    '2026-11',
  );
  const csv = satisfactionCsv(view);
  assert.ok(csv.includes(`"'=2+2,evil"`));
  assert.ok(csv.includes(`mohalla,'+Bani,`));
});

const QENTRY = { id: 'q-1', customerId: 'c-1', date: '2026-11-02', downloadMbps: 12, uploadMbps: 4, location: 'near router' };

test('Q9 Urdu digits fold in speed and date', () => {
  const entry = normalizeQualityEntry({ ...QENTRY, date: '۲۰۲۶-۱۱-۰۲', downloadMbps: '۱۲.۵', uploadMbps: '۴' });
  assert.equal(entry.downloadMbps, 12.5);
  assert.equal(entry.uploadMbps, 4);
  assert.equal(entry.date, '2026-11-02');
});

test('Q10 placeholder customer refused, placeholder link/id become null', () => {
  assert.equal(normalizeQualityEntry({ ...QENTRY, customerId: 'unknown' }), null);
  assert.equal(normalizeQualityEntry({ ...QENTRY, linkedTicketId: '-' }).linkedTicketId, null);
  assert.equal(normalizeQualityEntry({ ...QENTRY, id: 'n/a' }).id, null);
});

test('Q11 duplicate entry id counts once, last wins', () => {
  const summary = qualityLogSummary([
    { ...QENTRY, downloadMbps: 10 }, { ...QENTRY, downloadMbps: 20 },
  ], 15);
  assert.equal(summary.count, 1);
  assert.equal(summary.averageDownloadMbps, 20);
});

test('Q12 hex, scientific and absurd speeds are damage, refused', () => {
  assert.equal(normalizeQualityEntry({ ...QENTRY, downloadMbps: '0x10' }), null);
  assert.equal(normalizeQualityEntry({ ...QENTRY, downloadMbps: '1e3' }), null);
  assert.equal(normalizeQualityEntry({ ...QENTRY, downloadMbps: 1e308 }), null);
  assert.equal(normalizeQualityEntry({ ...QENTRY, downloadMbps: '12.5' }).downloadMbps, 12.5);
});

test('Q13 package speed zero means not set, never a beaten target', () => {
  const rows = qualityEntriesWithComparison([QENTRY], 0);
  assert.equal(rows[0].comparison, 'unknown');
  assert.equal(rows[0].packageSpeedMbps, null);
  assert.ok(qualityLogSummaryText([QENTRY], 0).includes('package speed not set'));
});

test('Q14 quality CSV formula cells are guarded, quoted too', () => {
  const csv = qualityLogCsv([{ ...QENTRY, location: '=evil', note: '@cmd,evil' }], 15);
  assert.ok(csv.includes(`,'=evil,`));
  assert.ok(csv.includes(`"'@cmd,evil"`));
});

const FENTRY = (over = {}) => ({ id: 'FP-1', ticketId: 'T-1', part: 'ONU', quantity: 2, date: '2026-11-05', ...over });

test('F15 placeholder id, ticket and part are refused', () => {
  assert.equal(normalizeFaultPart(FENTRY({ id: '-' })), null);
  assert.equal(normalizeFaultPart(FENTRY({ ticketId: 'unknown' })), null);
  assert.equal(normalizeFaultPart(FENTRY({ part: 'n/a' })), null);
});

test('F16 duplicate entry id counts once, first wins', () => {
  const sums = sumPartsForPeriod([FENTRY(), FENTRY({ quantity: 9 })], '2026-11-01', '2026-11-30');
  assert.deepEqual(sums, [{ part: 'ONU', quantity: 2 }]);
  assert.equal(normalizeFaultPartList([FENTRY(), FENTRY({ quantity: 9 })]).length, 1);
});

test('F17 part spacing collapses so one part sums together', () => {
  const sums = sumPartsForPeriod([
    FENTRY({ part: 'ONU  box' }), FENTRY({ id: 'FP-2', part: 'onu box', quantity: 3 }),
  ], '2026-11-01', '2026-11-30');
  assert.deepEqual(sums, [{ part: 'ONU box', quantity: 5 }]);
});

test('F18 year 0000 refused, Urdu digit date folds', () => {
  assert.equal(validFaultPartDate('0000-01-01'), null);
  assert.equal(validFaultPartDate('۲۰۲۶-۱۱-۰۵'), '2026-11-05');
});

test('F19 fault-parts CSV formula cells are guarded, quoted too', () => {
  const csv = faultPartCsv([FENTRY({ part: '=ONU', note: '+cmd,evil' })]);
  assert.ok(csv.includes(`,'=ONU,`));
  assert.ok(csv.includes(`"'+cmd,evil"`));
});

test('F20 numeric and string ids are one group', () => {
  const entry = FENTRY({ id: 7, ticketId: 101 });
  assert.equal(normalizeFaultPart(entry).id, '7');
  assert.ok(findFaultPart([entry], '7'));
  assert.equal(partsForTicket([entry], 101).length, 1);
});
