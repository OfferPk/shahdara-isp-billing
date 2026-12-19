import test from 'node:test';
import assert from 'node:assert/strict';
import {
  numberChangeDigits, isStrictNumberChangeDate, normalizeNumberChangeEntry,
  normalizeNumberChangeList, annotateNumberChangeEntry, numberChangeRowText,
  numberChangeSummaryText, numberChangeLogSectionHtml,
} from '../number-change-log.js';
import {
  isStrictMohallaChangeDate, normalizeMohallaChangeEntry,
  annotateMohallaChangeEntry, mohallaChangeRowText, mohallaChangeSummaryText,
  mohallaChangeRecordSectionHtml,
} from '../mohalla-change-record.js';
import {
  isStrictMoveHistoryDate, normalizeMoveHistoryEntry, annotateMoveHistoryEntry,
  moveHistoryRowText, moveHistorySummaryText, moveHouseHistorySectionHtml,
  currentAddressForCustomer,
} from '../move-house-history.js';

// Pattern-fake fixtures only — never a real customer.
const BIDI = '\u202E';
const ZW = '\u200B';
const urdu = (s) => s.replace(/[0-9]/g, (d) => String.fromCharCode(0x06F0 + Number(d)));

function ncl(overrides = {}) {
  return {
    id: 'NCL-1', customerId: 'CUST-1', oldNumber: '03012345678',
    newNumber: '03019876543', changeDate: '2026-11-06', recordedBy: 'Saad',
    annotations: [], ...overrides,
  };
}
function mcr(overrides = {}) {
  return {
    id: 'MCR-1', customerId: 'CUST-1', oldMohalla: 'Mohalla A',
    newMohalla: 'Mohalla B', changeDate: '2026-11-06', recordedBy: 'Saad',
    annotations: [], ...overrides,
  };
}
function mvh(overrides = {}) {
  return {
    id: 'MVH-1', customerId: 'CUST-1', oldMohalla: 'Mohalla A',
    oldAddress: 'House 1', newMohalla: 'Mohalla B', newAddress: 'House 2',
    moveDate: '2026-11-02', annotations: [], ...overrides,
  };
}

// 1. Number digits: non-string forgeries rejected, Urdu digits fold.
test('1 number digits reject forgeries and fold Urdu digits', () => {
  assert.equal(numberChangeDigits(['03012345678']), '');
  assert.equal(numberChangeDigits({ toString: () => '03012345678' }), '');
  assert.equal(numberChangeDigits(3012345678), '');
  assert.equal(numberChangeDigits(true), '');
  assert.equal(numberChangeDigits(urdu('03012345678')), '3012345678');
  // Same number in Urdu digits is not a change.
  assert.equal(normalizeNumberChangeEntry(ncl({ newNumber: urdu('03012345678') })), null);
});

// 2. Number placeholders never become a recorded change.
test('2 number placeholders are refused, placeholder recorder is blank', () => {
  assert.equal(normalizeNumberChangeEntry(ncl({ oldNumber: 'Not set' })), null);
  assert.equal(normalizeNumberChangeEntry(ncl({ newNumber: 'N/A' })), null);
  assert.equal(normalizeNumberChangeEntry(ncl({ id: 'unknown' })), null);
  assert.equal(normalizeNumberChangeEntry(ncl({ customerId: '-' })), null);
  assert.equal(normalizeNumberChangeEntry(ncl({ recordedBy: 'Not set' })).recordedBy, '');
});

// 3. Bidi/zero-width marks and doubled spaces cannot forge a second record.
test('3 number bidi marks strip and duplicate ids dedupe', () => {
  const kept = normalizeNumberChangeEntry(ncl({
    id: `NCL${BIDI}-1`, customerId: `CUST${ZW}-1`,
    newNumber: `0301${BIDI}  9876543`, recordedBy: 'Saad   Khan',
  }));
  assert.equal(kept.id, 'NCL-1');
  assert.equal(kept.customerId, 'CUST-1');
  assert.equal(kept.newNumber, '0301 9876543');
  assert.equal(kept.recordedBy, 'Saad Khan');
  const list = normalizeNumberChangeList([ncl(), ncl({ id: `ncl${ZW}-1`, newNumber: '03015550001' })]);
  assert.equal(list.length, 1);
});

// 4. Urdu-digit dates fold to the stored ISO date.
test('4 number Urdu-digit date folds', () => {
  assert.equal(isStrictNumberChangeDate(urdu('2026-11-06')), true);
  assert.equal(isStrictNumberChangeDate(urdu('2025-02-29')), false);
  assert.equal(normalizeNumberChangeEntry(ncl({ changeDate: urdu('2026-11-06') })).changeDate, '2026-11-06');
});

// 5. Duplicate annotations are kept once; re-adding is a no-op.
test('5 number duplicate annotations dedupe', () => {
  const note = { text: 'Customer confirmed', date: '2026-11-07' };
  const kept = normalizeNumberChangeEntry(ncl({ annotations: [note, { ...note }, { text: ' customer   confirmed ', date: '2026-11-07' }] }));
  assert.equal(kept.annotations.length, 1);
  const before = [ncl({ annotations: [note] })];
  assert.equal(annotateNumberChangeEntry(before, 'NCL-1', 'Customer confirmed', '2026-11-07'), before);
});

// 6. Summary/row/section never masquerade from junk.
test('6 number summary and row count only real entries', () => {
  assert.equal(numberChangeSummaryText([{}, null, 'junk']), 'No number change recorded yet.');
  assert.equal(numberChangeSummaryText([ncl(), {}]), '1 number change recorded.');
  assert.equal(numberChangeRowText([]), '');
  assert.equal(numberChangeRowText({}), '');
  assert.equal(numberChangeLogSectionHtml([], []), '');
});

// 7. Mohalla placeholders refused.
test('7 mohalla placeholders are refused, placeholder recorder is blank', () => {
  assert.equal(normalizeMohallaChangeEntry(mcr({ oldMohalla: 'Not set' })), null);
  assert.equal(normalizeMohallaChangeEntry(mcr({ newMohalla: 'unknown' })), null);
  assert.equal(normalizeMohallaChangeEntry(mcr({ id: 'N/A' })), null);
  assert.equal(normalizeMohallaChangeEntry(mcr({ customerId: '--' })), null);
  assert.equal(normalizeMohallaChangeEntry(mcr({ recordedBy: 'none' })).recordedBy, '');
});

// 8. Mohalla bidi/space forge: same mohalla is still not a change.
test('8 mohalla bidi and space forgeries collapse', () => {
  assert.equal(normalizeMohallaChangeEntry(mcr({ newMohalla: `Mohalla${BIDI}  A` })), null);
  const kept = normalizeMohallaChangeEntry(mcr({ newMohalla: `Mohalla${ZW}   B`, recordedBy: 'Saad  Khan' }));
  assert.equal(kept.newMohalla, 'Mohalla B');
  assert.equal(kept.recordedBy, 'Saad Khan');
});

// 9. Mohalla Urdu-digit date folds.
test('9 mohalla Urdu-digit date folds', () => {
  assert.equal(isStrictMohallaChangeDate(urdu('2026-11-06')), true);
  assert.equal(normalizeMohallaChangeEntry(mcr({ changeDate: urdu('2026-11-06') })).changeDate, '2026-11-06');
});

// 10. Mohalla duplicate annotations dedupe.
test('10 mohalla duplicate annotations dedupe', () => {
  const note = { text: 'Move confirmed', date: '2026-11-07' };
  assert.equal(normalizeMohallaChangeEntry(mcr({ annotations: [note, { ...note }] })).annotations.length, 1);
  const before = [mcr({ annotations: [note] })];
  assert.equal(annotateMohallaChangeEntry(before, 'MCR-1', 'Move confirmed', '2026-11-07'), before);
});

// 11. Mohalla summary/row masquerade guard.
test('11 mohalla summary and row count only real entries', () => {
  assert.equal(mohallaChangeSummaryText([{}, 'junk']), 'No mohalla change recorded yet.');
  assert.equal(mohallaChangeSummaryText([mcr(), {}]), '1 mohalla change recorded.');
  assert.equal(mohallaChangeRowText([]), '');
  assert.equal(mohallaChangeRowText({}), '');
});

// 12. Mohalla labels forge falls back to defaults; array customer refused.
test('12 mohalla label forgeries fall back to defaults', () => {
  const html = mohallaChangeRecordSectionHtml({ id: 'CUST-1' }, [], {
    heading: { toString: () => 'Forged heading' }, save: ['Forged save'], current: 42,
  });
  assert.ok(html.includes('Mohalla change record'));
  assert.ok(!html.includes('Forged heading'));
  assert.ok(!html.includes('Forged save'));
  assert.ok(!html.includes('[object Object]'));
  assert.equal(mohallaChangeRecordSectionHtml([], [], {}), '');
  const arrayLabels = mohallaChangeRecordSectionHtml({ id: 'CUST-1' }, [], ['x']);
  assert.ok(arrayLabels.includes('Mohalla change record'));
});

// 13. Move placeholders: placeholder-only is no move; placeholders blank out.
test('13 move placeholders never become the current address', () => {
  assert.equal(normalizeMoveHistoryEntry(mvh({
    oldMohalla: 'Not set', oldAddress: 'N/A', newMohalla: 'unknown', newAddress: '-',
  })), null);
  const kept = normalizeMoveHistoryEntry(mvh({ newMohalla: 'Not set', newAddress: 'House 9' }));
  assert.equal(kept.newMohalla, '');
  assert.deepEqual(
    currentAddressForCustomer([mvh({ newMohalla: 'Not set', newAddress: 'House 9' })], 'CUST-1'),
    { mohalla: '', address: 'House 9' },
  );
  assert.equal(normalizeMoveHistoryEntry(mvh({ id: 'unknown' })), null);
});

// 14. Move bidi/space forge; identical old and new is not a move.
test('14 move bidi forgeries collapse and same-address is refused', () => {
  assert.equal(normalizeMoveHistoryEntry(mvh({
    newMohalla: `Mohalla${BIDI}  A`, newAddress: `House${ZW} 1`,
  })), null);
  const kept = normalizeMoveHistoryEntry(mvh({ newAddress: 'House   2' }));
  assert.equal(kept.newAddress, 'House 2');
});

// 15. Move Urdu-digit date folds.
test('15 move Urdu-digit date folds', () => {
  assert.equal(isStrictMoveHistoryDate(urdu('2026-11-02')), true);
  assert.equal(normalizeMoveHistoryEntry(mvh({ moveDate: urdu('2026-11-02') })).moveDate, '2026-11-02');
});

// 16. Move duplicate annotations dedupe.
test('16 move duplicate annotations dedupe', () => {
  const note = { text: 'Keys handed over', date: '2026-11-03' };
  assert.equal(normalizeMoveHistoryEntry(mvh({ annotations: [note, { ...note }] })).annotations.length, 1);
  const before = [mvh({ annotations: [note] })];
  assert.equal(annotateMoveHistoryEntry(before, 'MVH-1', 'Keys handed over', '2026-11-03'), before);
});

// 17. Move summary/row masquerade guard.
test('17 move summary and row count only real entries', () => {
  assert.equal(moveHistorySummaryText([{}, 'junk']), 'No move recorded yet.');
  assert.equal(moveHistorySummaryText([mvh(), {}]), '1 move recorded.');
  assert.equal(moveHistoryRowText([]), '');
  assert.equal(moveHistoryRowText({}), '');
});

// 18. Move annotate refusal returns the very list, like its siblings.
test('18 move annotate refusal returns the same list reference', () => {
  const before = [mvh()];
  assert.equal(annotateMoveHistoryEntry(before, 'MVH-9', 'Note', '2026-11-03'), before);
  assert.equal(annotateMoveHistoryEntry(before, 'MVH-1', '   ', '2026-11-03'), before);
  assert.equal(annotateMoveHistoryEntry(before, 'MVH-1', 'Note', '2025-02-29'), before);
  assert.equal(moveHouseHistorySectionHtml([], []), '');
});
