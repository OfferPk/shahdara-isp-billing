import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGateAccessInstruction, normalizeGateAccessInstructionList, loadGateAccessInstructionList,
  recordGateAccessInstruction, gateAccessInstructionForCustomer, gateAccessInstructionSectionHtml,
  gateAccessInstructionText,
} from '../gate-access-instruction.js';
import {
  normalizeMohallaChangeEntry, normalizeMohallaChangeList, recordMohallaChangeEntry,
  annotateMohallaChangeEntry, mohallaChangesForCustomer, mohallaChangeRowText,
  mohallaChangeRecordSectionHtml,
} from '../mohalla-change-record.js';
import {
  normalizeMoveHistoryEntry, normalizeMoveHistoryList, recordMoveHistoryEntry,
  annotateMoveHistoryEntry, moveHistoryForCustomer, moveHistoryRowText,
  moveHouseHistorySectionHtml,
} from '../move-house-history.js';

// Pattern-fake fixtures only, never a real customer.
const g = { id: 'GAI-1', customerId: 'CUST-1', instruction: 'Call first', notedBy: 'Saad', notedDate: '2026-12-01' };
const m = { id: 'MCR-1', customerId: 'CUST-1', oldMohalla: 'Mohalla A', newMohalla: 'Mohalla B', changeDate: '2026-12-01', recordedBy: 'Saad', annotations: [] };
const v = { id: 'MVH-1', customerId: 'CUST-1', oldMohalla: 'Mohalla A', oldAddress: 'House 1', newMohalla: 'Mohalla B', newAddress: 'House 2', moveDate: '2026-12-01', annotations: [] };

test('1 punctuated placeholder refused in all three modules', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, instruction: '(unknown)' }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, newMohalla: '[not set]' }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, oldMohalla: '', oldAddress: '', newMohalla: '***', newAddress: '' }), null);
});
test('2 compound placeholder refused in all three modules', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, instruction: 'not recorded yet' }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, newMohalla: 'to be confirmed' }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, oldMohalla: '', oldAddress: '', newMohalla: 'pending verification', newAddress: '' }), null);
});
test('3 extended invisible marks are cleaned in all three modules', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, instruction: 'Call\u034F first' }).instruction, 'Call first');
  assert.equal(normalizeMohallaChangeEntry({ ...m, newMohalla: 'Mohalla\uFE0F B' }).newMohalla, 'Mohalla B');
  assert.equal(normalizeMoveHistoryEntry({ ...v, newAddress: 'House\u061D 2' }).newAddress, 'House 2');
});
test('4 digit-script dates fold to the stored ISO date', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, notedDate: '२०२६-१२-०१' }).notedDate, '2026-12-01');
  assert.equal(normalizeMohallaChangeEntry({ ...m, changeDate: '২০২৬-১২-০১' }).changeDate, '2026-12-01');
  assert.equal(normalizeMoveHistoryEntry({ ...v, moveDate: '੨੦੨੬-੧੨-੦੧' }).moveDate, '2026-12-01');
});
test('5 bracket, unicode-minus, spaced and datetime dates store canonically', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, notedDate: '[2026-12-01]' }).notedDate, '2026-12-01');
  assert.equal(normalizeMohallaChangeEntry({ ...m, changeDate: '2026\u221212\u221201' }).changeDate, '2026-12-01');
  assert.equal(normalizeMoveHistoryEntry({ ...v, moveDate: '2026 - 12 - 01' }).moveDate, '2026-12-01');
  assert.equal(normalizeMohallaChangeEntry({ ...m, changeDate: '2026-12-01T10:00:00Z' }).changeDate, '2026-12-01');
});
test('6 canonical id lookup: hash, zero-pad, comma and decimal match, stored id unchanged', () => {
  assert.equal(gateAccessInstructionForCustomer([g], '# cust-001').id, 'GAI-1');
  assert.equal(mohallaChangesForCustomer([{ ...m, customerId: '1000' }], '1,000').length, 1);
  assert.equal(moveHistoryForCustomer([v], '#cust-001').length, 1);
  assert.equal(mohallaChangesForCustomer([{ ...m, customerId: '101' }], '101.0')[0].customerId, '101');
  assert.equal(annotateMohallaChangeEntry([m], '# mcr-001', 'Confirmed', '2026-12-02')[0].annotations.length, 1);
});
test('7 zero and negative ids are refused, numeric ids still kept', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, id: 0 }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, customerId: 0 }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, id: -1 }), null);
  assert.ok(normalizeMohallaChangeEntry({ ...m, id: 7, customerId: 101 }));
});
test('8 gone fields are refused, including punctuated gone status', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, isDeleted: true }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, deletedAt: '2026-12-02' }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, status: 'archived' }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, status: '(deleted)' }), null);
  assert.equal(normalizeMohallaChangeList([m, { ...m, id: 'MCR-2', newMohalla: 'Mohalla C', state: 'deleted' }]).length, 1);
});
test('9 a single-object list (and single-object storage) still loads', () => {
  assert.equal(normalizeGateAccessInstructionList(g).length, 1);
  assert.equal(normalizeMohallaChangeList(m).length, 1);
  assert.equal(normalizeMoveHistoryList(v).length, 1);
  assert.equal(loadGateAccessInstructionList({ getItem: () => JSON.stringify(g) }).length, 1);
  assert.equal(normalizeMohallaChangeList({}).length, 0);
});
test('10 a single annotation object is kept as one annotation', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...m, annotations: { text: 'Confirmed', date: '2026-12-02' } }).annotations.length, 1);
  assert.equal(normalizeMoveHistoryEntry({ ...v, annotations: { text: 'Keys handed over', date: '2026-12-02' } }).annotations.length, 1);
});
test('11 snake_case field aliases load in all three modules', () => {
  assert.ok(normalizeGateAccessInstruction({ id: 'GAI-1', customer_id: 'CUST-1', instruction: 'Call first', noted_by: 'Saad', noted_date: '2026-12-01' }));
  assert.ok(normalizeMohallaChangeEntry({ id: 'MCR-1', customer_id: 'CUST-1', old_mohalla: 'Mohalla A', new_mohalla: 'Mohalla B', change_date: '2026-12-01', recorded_by: 'Saad' }));
  assert.ok(normalizeMoveHistoryEntry({ id: 'MVH-1', customer_id: 'CUST-1', old_mohalla: 'Mohalla A', old_address: 'House 1', new_mohalla: 'Mohalla B', new_address: 'House 2', move_date: '2026-12-01' }));
});
test('12 accent-fold same mohalla refused and accent annotation deduped', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...m, oldMohalla: 'Café Mohalla', newMohalla: 'cafe mohalla' }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, oldMohalla: 'Café Mohalla', oldAddress: '', newMohalla: 'cafe mohalla', newAddress: '' }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...m, annotations: [{ text: 'Café confirmed', date: '2026-12-02' }, { text: 'cafe confirmed', date: '2026-12-02' }] }).annotations.length, 1);
});
test('13 throwing getter element, annotation element and label never break the list or section', () => {
  const a = [g, 'x']; Object.defineProperty(a, '1', { get() { throw new Error('x'); } });
  const b = [m, 'x']; Object.defineProperty(b, '1', { get() { throw new Error('x'); } });
  const ann = [{ text: 'Confirmed', date: '2026-12-02' }, 'x']; Object.defineProperty(ann, '1', { get() { throw new Error('x'); } });
  const labels = {}; Object.defineProperty(labels, 'heading', { get() { throw new Error('x'); } });
  assert.equal(normalizeGateAccessInstructionList(a).length, 1);
  assert.equal(normalizeMohallaChangeList(b).length, 1);
  assert.equal(normalizeMoveHistoryEntry({ ...v, annotations: ann }).annotations.length, 1);
  assert.ok(gateAccessInstructionSectionHtml({ id: 'CUST-1' }, [g], labels).includes('gai-current'));
});
test('14 section html finds the customer by alias id in all three modules', () => {
  assert.ok(gateAccessInstructionSectionHtml({ customerId: 'CUST-1' }, [g]).includes('gai-current'));
  assert.ok(mohallaChangeRecordSectionHtml({ customer_id: 'CUST-1' }, [m]).includes('Mohalla B'));
  assert.ok(moveHouseHistorySectionHtml({ customer_id: 'CUST-1' }, [v]).includes('House 2'));
});
test('15 formula-leading text is refused, never a row or instruction', () => {
  assert.equal(mohallaChangeRowText({ ...m, newMohalla: '=Mohalla B' }), '');
  assert.equal(moveHistoryRowText({ ...v, newMohalla: '', newAddress: '=House 2' }), '');
  assert.equal(gateAccessInstructionText({ ...g, instruction: '=Call first' }), '');
});
test('16 punctuated or compound noted-by and recorded-by read as empty', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, notedBy: '(unknown)' }).notedBy, '');
  assert.equal(normalizeMohallaChangeEntry({ ...m, recordedBy: 'not recorded' }).recordedBy, '');
});
test('17 same mohalla with trailing punctuation or brackets is not a change', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...m, oldMohalla: 'Mohalla A.', newMohalla: 'Mohalla A' }), null);
  assert.equal(normalizeMoveHistoryEntry({ ...v, oldMohalla: '[Mohalla A]', oldAddress: '', newMohalla: 'Mohalla A', newAddress: '' }), null);
});
test('18 bracketed paste shapes store unwrapped', () => {
  assert.equal(normalizeGateAccessInstruction({ ...g, instruction: '[Call first]' }).instruction, 'Call first');
  assert.equal(normalizeMohallaChangeEntry({ ...m, newMohalla: '(Mohalla B)' }).newMohalla, 'Mohalla B');
  assert.equal(normalizeMoveHistoryEntry({ ...v, newAddress: '[House 2]' }).newAddress, 'House 2');
});
test('19 annotation aliases, placeholder drop and canonical annotate date and id', () => {
  const entry = normalizeMohallaChangeEntry({ ...m, annotations: [{ note: 'Confirmed', notedDate: '[2026-12-02]' }, { text: '(unknown)', date: '2026-12-02' }] });
  assert.deepEqual(entry.annotations, [{ text: 'Confirmed', date: '2026-12-02' }]);
  assert.equal(annotateMoveHistoryEntry([v], '# mvh-001', 'Keys handed over', '2026\u221212\u221202')[0].annotations.length, 1);
});
test('20 duplicate record with punctuation refused and canonical gate replace stays one', () => {
  assert.equal(recordMohallaChangeEntry([m], { ...m, id: 'MCR-2', newMohalla: 'Mohalla B.' }).length, 1);
  assert.equal(recordMoveHistoryEntry([v], { ...v, id: 'MVH-2', newAddress: 'House 2.' }).length, 1);
  const replaced = recordGateAccessInstruction([g], { ...g, id: 'GAI-2', customerId: '#cust-001', instruction: 'Ring twice' });
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].instruction, 'Ring twice');
});
