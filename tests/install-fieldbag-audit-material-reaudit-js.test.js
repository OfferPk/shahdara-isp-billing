/**
 * install-fieldbag-audit-material-reaudit-js.test.js — Slot 6
 * Installation re-audit 2026-12-20: field-bag-stock (untouched
 * since SISP-127), inventory-audit and material-return.
 * 20 counted guards; dummy/pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  sanitizeFieldBagMovements,
  bagAvailableFor,
  transferToFieldBag,
  consumeTicketFromFieldBag,
  outstandingBagUsage,
  buildFieldBagReconciliation
} from '../field-bag-stock.js';
import { addMovement } from '../inventory-book.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import {
  normalizeAuditCycle,
  normalizeAuditCycleList,
  normalizeAuditLine,
  normalizeAuditLineList,
  auditCycleCsv
} from '../inventory-audit.js';
import {
  normalizeMaterialReturnList,
  addMaterialReturnFollowup,
  materialReturnsForItem
} from '../material-return.js';

const mv = (o) => ({
  id: 'BAG-101', itemId: 'rj45', kind: 'in', qty: 5, date: '2026-10-01',
  ticketId: '', note: '', createdAt: '2026-10-01T00:00:00.000Z', ...o
});
const mrRow = (o) => ({
  id: 'MR-1', jobRef: 'JOB-1', item: 'ONU', quantityReturned: 1, condition: 'ok',
  dateReturned: '2026-10-01', receivedBy: 'Test Receiver', ...o
});

test('bag1 impossible date is dropped, never stored as a neighbouring day', () => {
  assert.equal(sanitizeFieldBagMovements([mv({ date: '2026-02-30' })]).length, 0);
  assert.equal(sanitizeFieldBagMovements([mv({ date: '2026-02-28' })]).length, 1);
});

test('bag2 duplicate movement id (incl. leading-zero) counts once', () => {
  assert.equal(bagAvailableFor([mv({}), mv({ id: 'BAG-0101' })], 'rj45'), 5);
});

test('bag3 kind case/space canonicalises, usage row is not lost', () => {
  const rows = sanitizeFieldBagMovements([mv({}), mv({ id: 'BAG-102', kind: ' Usage ', qty: 2, ticketId: 'TKT-7' })]);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].kind, 'usage');
  assert.equal(bagAvailableFor(rows, 'rj45'), 3);
});

test('bag4 ticket id lowercase/space canonicalises and lookup matches', () => {
  const rows = sanitizeFieldBagMovements([mv({ kind: 'usage', qty: 2, ticketId: ' tkt-007 ' })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ticketId, 'TKT-7');
  assert.equal(outstandingBagUsage(rows, 'tkt-7')[0].qty, 2);
});

test('bag5 Urdu-digit qty and fullwidth item id canonicalise', () => {
  const rows = sanitizeFieldBagMovements([mv({ itemId: 'ｒｊ４５', qty: '۵' })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].itemId, 'rj45');
  assert.equal(rows[0].qty, 5);
  assert.equal(bagAvailableFor(rows, ' RJ45 '), 5);
});

test('bag6 placeholder/bidi note cleans and a getter row loses only itself', () => {
  const evil = {};
  Object.defineProperty(evil, 'itemId', { get() { throw new Error('boom'); } });
  const rows = sanitizeFieldBagMovements([evil, mv({ note: '—' }), mv({ id: 'BAG-103', note: 'ok\u202Eevil' })]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].note, '');
  assert.equal(rows[1].note.includes('\u202E'), false);
});

test('bag7 duplicate ticket lines aggregate and cannot over-draw the bag', () => {
  const seeded = transferToFieldBag(
    addMovement([], { itemId: 'rj45', kind: 'in', qty: 10, date: '2026-10-01' }),
    [], { itemId: 'rj45', qty: 5, date: '2026-10-02' }, addMovement
  ).bagMovements;
  const ticket = createTicket({
    customerId: 'c1', customerName: 'Test Customer 01',
    faultPreset: 'CAT6 / RJ45 Fault', technician: 'Test Lineman'
  }, []);
  const [resolved] = resolveTicket([ticket], ticket.id, {
    materialsUsed: [{ key: 'rj45', qty: 3, amount: 0 }, { key: 'rj45', qty: 3, amount: 0 }],
    billingType: 'free', stockSource: 'bag',
    resolvedAt: '2026-10-05T10:30', referenceDate: new Date('2026-10-05T10:30:00+05:00')
  });
  assert.throws(() => consumeTicketFromFieldBag(resolved, seeded), /does not hold enough/);
  assert.equal(bagAvailableFor(seeded, 'rj45'), 5);
});

test('bag8 absurd main qty and absurd BAG id stay finite', () => {
  const row = buildFieldBagReconciliation([{ id: 'rj45', available: Infinity }], [mv({})])
    .find((x) => x.id === 'rj45');
  assert.equal(Number.isFinite(row.mainStore), true);
  assert.equal(Number.isFinite(row.total), true);
  const seeded = transferToFieldBag(
    addMovement([], { itemId: 'rj45', kind: 'in', qty: 10, date: '2026-10-01' }),
    [mv({ id: 'BAG-99999999999999999999' })],
    { itemId: 'rj45', qty: 1, date: '2026-10-02' }, addMovement
  ).bagMovements;
  const last = seeded[seeded.length - 1];
  assert.match(last.id, /^BAG-\d+$/);
  assert.ok(Number(last.id.slice(4)) < 1e15);
});

test('aud9 placeholder auditor/item is refused', () => {
  assert.equal(normalizeAuditCycle({ id: 'A1', auditDate: '2026-10-01', auditor: '—', status: 'open' }), null);
  assert.equal(normalizeAuditLine({ id: 'L1', auditId: 'A1', item: 'N/A', recordedQty: 1, countedQty: 1 }), null);
});

test('aud10 Urdu/fullwidth digit counts are accepted', () => {
  const line = normalizeAuditLine({ id: 'L1', auditId: 'A1', item: 'ONU', recordedQty: '۵', countedQty: '４' });
  assert.equal(line.recordedQty, 5);
  assert.equal(line.countedQty, 4);
});

test('aud11 fullwidth/zero-width item duplicate dedupes to one line', () => {
  assert.equal(normalizeAuditLineList([
    { id: 'L1', auditId: 'A1', item: 'ONU', recordedQty: 5, countedQty: 5 },
    { id: 'L2', auditId: 'A1', item: 'ＯＮＵ', recordedQty: 5, countedQty: 5 },
    { id: 'L3', auditId: 'A1', item: 'ON\u200bU', recordedQty: 5, countedQty: 5 }
  ]).length, 1);
});

test('aud12 punctuated Completed stays completed, negation stays open', () => {
  const done = normalizeAuditCycle({
    id: 'A1', auditDate: '2026-10-01', auditor: 'Test Auditor',
    status: 'Completed.', completedDate: '2026-10-02'
  });
  assert.equal(done.status, 'completed');
  const open = normalizeAuditCycle({
    id: 'A2', auditDate: '2026-10-01', auditor: 'Test Auditor', status: 'not completed'
  });
  assert.equal(open.status, 'open');
});

test('aud13 getter row loses only itself and canonical id dedupes', () => {
  const evil = {};
  Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  const list = normalizeAuditCycleList([evil,
    { id: '001', auditDate: '2026-10-01', auditor: 'Test Auditor', status: 'open' },
    { id: '1', auditDate: '2026-10-01', auditor: 'Test Auditor', status: 'open' }]);
  assert.equal(list.length, 1);
});

test('aud14 absurd count is refused and disguised CSV formula neutralises', () => {
  assert.equal(normalizeAuditLine({
    id: 'L1', auditId: 'A1', item: 'ONU',
    recordedQty: Number.MAX_SAFE_INTEGER, countedQty: 1
  }), null);
  const csv = auditCycleCsv([{
    id: 'A1', auditDate: '2026-10-01', auditor: '\uFEFF=cmd', status: 'open'
  }], []);
  assert.equal(csv.includes('"\uFEFF='), false);
  assert.ok(csv.includes("'"));
});

test('mr15 placeholder job/item is refused', () => {
  assert.equal(normalizeMaterialReturnList([
    mrRow({ jobRef: '—' }),
    mrRow({ id: 'MR-2', item: 'N/A' })
  ]).length, 0);
});

test('mr16 Urdu-digit returned quantity is accepted', () => {
  const list = normalizeMaterialReturnList([mrRow({ quantityReturned: '۳' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].quantityReturned, 3);
});

test('mr17 follow-up before the return date is refused', () => {
  const base = [mrRow({ dateReturned: '2026-10-05' })];
  assert.equal(addMaterialReturnFollowup(base, 'MR-1', '2026-10-01', 'early note')[0].followups.length, 0);
  assert.equal(normalizeMaterialReturnList([{
    ...base[0], followups: [{ date: '2026-10-01', note: 'early' }]
  }])[0].followups.length, 0);
  assert.equal(addMaterialReturnFollowup(base, 'MR-1', '2026-10-06', 'later note')[0].followups.length, 1);
});

test('mr18 getter row loses only itself and canonical id dedupes', () => {
  const evil = {};
  Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  const row = mrRow({ id: 'MR-001' });
  assert.equal(normalizeMaterialReturnList([evil, row, { ...row, id: 'mr-1' }]).length, 1);
});

test('mr19 absurd returned quantity is refused so totals stay finite', () => {
  assert.equal(normalizeMaterialReturnList([
    mrRow({ quantityReturned: Number.MAX_SAFE_INTEGER })
  ]).length, 0);
});

test('mr20 fullwidth search matches and disguised follow-up duplicate dedupes', () => {
  const base = [mrRow({ followups: [{ date: '2026-10-02', note: 'checked' }] })];
  assert.equal(materialReturnsForItem(base, 'ＯＮＵ').length, 1);
  assert.equal(addMaterialReturnFollowup(base, 'MR-1', '2026-10-02', 'chec\u200bked')[0].followups.length, 1);
});
