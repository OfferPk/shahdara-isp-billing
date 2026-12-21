// Add Customer SLA/partnership/custody/daisy re-audit 1031: alias, canonical-id,
// punctuated-placeholder, slash/dot-date, getter guards. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../commercial-sla.js';
import * as P from '../partnership-note.js';
import * as H from '../hardware-custody.js';
import * as D from '../daisy-chain-tree-view.js';

const vip = (o = {}) => ({ id: 'C-01', name: 'Plaza Test', connectionType: 'commercial_vip', ...o });
const item = (o = {}) => ({ id: 'Q-01', customerId: 'C-01', status: 'Open', priority: 'Normal', ...o });
const note = (o = {}) => ({ id: 'PN-01', partner: 'Corner Shop', type: 'Referral agent', terms: 'Refers customers', startDate: '2026-01-05', contact: '03001234567', recordedBy: 'Owner Test', ...o });
const cust = (o = {}) => ({ id: 'C-01', customerNumber: 42, name: 'Test Customer', archived: true, routerOwnership: 'isp-owned', ...o });
const dc = (id, num, o = {}) => ({ id, customerNumber: num, name: 'Home ' + id, mohalla: 'BARRIAN', splitterBoxId: 'DB-01', upstreamCustomerId: '', archived: false, ...o });
const allNodes = (tree) => { const out = []; const walk = (n) => { out.push(n); n.children.forEach(walk); }; tree.zones.forEach((z) => z.boxes.forEach((b) => b.roots.forEach(walk))); return out; };
const boom = (obj, key) => Object.defineProperty(obj, key, { get() { throw new Error('getter boom'); } });

test('1 commercial connectionType alias reads VIP, stored value untouched', () => {
  for (const v of ['Commercial VIP', 'commercial-vip', 'COMMERCIAL_VIP.', 'commercial vip']) {
    assert.equal(C.normalizeConnectionType(v), 'commercial_vip', v);
    assert.equal(C.isCommercialVip(vip({ connectionType: v })), true, v);
  }
  assert.equal(C.normalizeConnectionType('vip'), 'residential');
});

test('2 commercial status/priority alias punctuation and separators', () => {
  for (const s of ['open.', 'in-progress', 'in_progress', 'In Progress!']) assert.equal(C.isOpenQueueItem(item({ status: s })), true, s);
  assert.equal(C.effectiveQueuePriority(item({ customerId: 'x', priority: 'urgent.' }), []), 'Urgent');
  assert.equal(C.priorityForNewQueueItem({ connectionType: 'residential' }, 'urgent!'), 'Urgent');
});

test('3 commercial canonical customer matching array/Map/object', () => {
  assert.equal(C.queueItemCustomer([vip()], item({ customerId: 'c 01' }))?.id, 'C-01');
  assert.equal(C.queueItemCustomer(new Map([['C-01', vip()]]), item({ customerId: 'c 01' }))?.id, 'C-01');
  assert.equal(C.queueItemCustomer({ 'C-01': vip() }, item({ customerId: 'c 01' }))?.id, 'C-01');
  assert.equal(C.isSlaPinned(item({ customerId: 'c 01' }), [vip()]), true);
});

test('4 commercial sort dedupe canonical and numeric id', () => {
  const out = C.sortQueueBySla([item(), item({ id: 'q 01' }), item({ id: 7 }), item({ id: '7' }), item({ id: 'Q-02' })], [vip()]);
  assert.deepEqual(out.map((r) => String(r.id)), ['Q-01', '7', 'Q-02']);
});

test('5 commercial deleted item/customer never open or pinned', () => {
  assert.equal(C.isOpenQueueItem(item({ deleted: 'yes' })), false);
  assert.equal(C.isOpenQueueItem(item({ archived: true })), false);
  assert.equal(C.isCommercialVip(vip({ deleted: true })), false);
  assert.equal(C.isSlaPinned(item(), [vip({ deleted: 'true' })]), false);
});

test('6 partnership punctuated placeholder refused, tatweel/SHY stripped', () => {
  for (const v of ['N/A.', '(none)', 'unknown:', '[not set]']) assert.equal(P.normalizePartnershipNote(note({ partner: v })), null, v);
  const n = P.normalizePartnershipNote(note({ partner: 'Cor\u0640ner\u00ad Shop' }));
  assert.equal(n.partner, 'Corner Shop');
});

test('7 partnership slash/dot date normalizes, absurd year refused, strict valid stays ISO', () => {
  assert.equal(P.normalizePartnershipNote(note({ startDate: '2026/01/05' })).startDate, '2026-01-05');
  assert.equal(P.normalizePartnershipNote(note({ startDate: '2026.01.05' })).startDate, '2026-01-05');
  assert.equal(P.validPartnershipNoteDate('2026/01/05'), false);
  assert.equal(P.validPartnershipNoteDate('0001-01-05'), false);
  assert.equal(P.normalizePartnershipNote(note({ startDate: '9999-01-05' })), null);
});

test('8 partnership record duplicate partner+type+date bypass closed', () => {
  const out = P.recordPartnershipNote([note()], note({ id: 'PN-02', partner: 'corner shop.' }));
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'PN-01');
});

test('9 partnership canonical id/partner matching', () => {
  assert.equal(P.normalizePartnershipNoteList([note(), note({ id: 'pn 01', partner: 'Other Shop' })]).length, 1);
  assert.equal(P.findPartnershipNote([note()], 'pn 01')?.id, 'PN-01');
  assert.equal(P.removePartnershipNote([note()], 'pn 01').length, 0);
  assert.equal(P.partnershipNotesForPartner([note()], 'Corner Shop.').length, 1);
  assert.deepEqual(P.partnershipPartners([note(), note({ id: 'PN-02', partner: 'corner-shop', type: 'Other', startDate: '2026-02-01' })]), ['Corner Shop']);
});

test('10 partnership CSV pipe/percent formula guarded', () => {
  const csv = P.partnershipNoteCsv([note({ partner: '|cmd' }), note({ id: 'PN-02', partner: '%cmd', type: 'Other', startDate: '2026-02-01' })]);
  assert.ok(csv.includes("'|cmd"), csv);
  assert.ok(csv.includes("'%cmd"), csv);
});

test('11 custody archived spelling variants count disconnected', () => {
  for (const v of ['yes', 1, 'true', 'archived']) {
    assert.equal(H.isDisconnected(cust({ archived: v })), true, String(v));
    assert.equal(H.isPendingHardwareRecovery(cust({ archived: v })), true, String(v));
  }
  assert.equal(H.isDisconnected(cust({ archived: 'no' })), false);
});

test('12 custody ownership punctuated alias', () => {
  assert.equal(H.normalizeCustodyFields({ routerOwnership: 'ISP owned!' }).routerOwnership, 'isp-owned');
  assert.equal(H.normalizeCustodyFields({ routerOwnership: 'isp_owned.' }).routerOwnership, 'isp-owned');
  assert.equal(H.normalizeCustodyFields({ mediaConverterOwnership: 'customer purchased.' }).mediaConverterOwnership, 'customer-owned');
});

test('13 custody slash/dot date normalizes, absurd year refused', () => {
  assert.equal(H.markHardwareRecovered(cust(), 'router', '2026/01/05').hardwareRecovered.router, '2026-01-05');
  assert.equal(H.normalizeCustodyFields({ hardwareRecovered: { router: '2026.01.05' } }).hardwareRecovered.router, '2026-01-05');
  assert.throws(() => H.markHardwareRecovered(cust(), 'router', '9999-01-05'), /valid recovery date/);
  assert.equal(H.normalizeCustodyFields({ hardwareRecovered: { router: '0001-01-05' } }).hardwareRecovered.router, null);
});

test('14 custody serial punctuated placeholder refused, tatweel/SHY stripped', () => {
  for (const v of ['(none)', 'unknown:', 'N/A.']) assert.equal(H.normalizeCustodyFields({ serialNumber: v }).serialNumber, '', v);
  assert.equal(H.normalizeCustodyFields({ serialNumber: 'SN\u0640-12\u00ad3' }).serialNumber, 'SN-123');
});

test('15 custody canonical duplicate customer pending and refund sync once', () => {
  const list = H.pendingHardwareRecovery([cust(), cust({ id: 'c 01' })]);
  assert.equal(list.length, 1);
  const mk = (id, amt) => ({ id, name: 'Test', customerNumber: 1, depositSettlement: { settledAt: '2026-01-05', securityDeposit: amt, refundAmount: amt, roznamchaRefund: true } });
  const r = H.syncDepositRefundRoznamcha([], [mk('C-01', 300), mk('c 01', 900)]);
  const outs = r.days.flatMap((d) => d.outflows);
  assert.equal(outs.length, 1);
  assert.equal(outs[0].amount, 300);
  assert.equal(outs[0].id, 'deposit-refund-C-01');
});

test('16 custody itemKey alias, stored key canonical', () => {
  assert.equal(H.markHardwareRecovered(cust(), 'router.', '2026-01-05').hardwareRecovered.router, '2026-01-05');
  const mc = cust({ routerOwnership: '', mediaConverterOwnership: 'isp-owned' });
  assert.equal(H.markHardwareRecovered(mc, 'media-converter', '2026-01-05').hardwareRecovered.mediaConverter, '2026-01-05');
  assert.equal(H.recoveryStockMovement(cust({ hardwareRecovered: { router: '2026-01-05' } }), 'Router')?.itemId, 'router');
});

test('17 daisy punctuated placeholder refused, tatweel/SHY stripped', () => {
  const tree = D.buildDaisyChainTree([dc('(none)', 1), dc('C-01', 2, { name: 'Ho\u0640me\u00ad Test', splitterBoxId: 'unknown:' })]);
  const nodes = allNodes(tree);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].name, 'Home Test');
  assert.equal(tree.zones[0].boxes[0].boxId, '');
});

test('18 daisy canonical id/upstream/box matching, display id kept', () => {
  const tree = D.buildDaisyChainTree([
    dc('C-01', 1, { splitterBoxId: 'BOX-01' }),
    dc('C-02', 2, { upstreamCustomerId: 'c 01', splitterBoxId: 'box 01' }),
    dc('c 01', 3),
  ]);
  assert.equal(tree.totals.placed, 2);
  assert.equal(tree.totals.roots, 1);
  assert.equal(allNodes(tree).find((n) => n.id === 'C-02').hop, 2);
  assert.equal(tree.zones[0].boxes.length, 1);
  assert.equal(tree.zones[0].boxes[0].boxId, 'BOX-01');
});

test('19 daisy customerNumber guard and render cycle terminates', () => {
  const tree = D.buildDaisyChainTree([dc('C-01', -5), dc('C-02', 42.7), dc('C-03', 9999999)]);
  assert.deepEqual(allNodes(tree).map((n) => n.customerNumber).sort((a, b) => a - b), [0, 0, 0]);
  const a = { id: 'C-01', name: 'Home A', customerNumber: 1, hop: 1, children: [] };
  const b = { id: 'C-02', name: 'Home B', customerNumber: 2, hop: 2, children: [a] };
  a.children = [b];
  const html = D.renderDaisyChainTreeHtml({ totals: { placed: 2, roots: 1, deepChain: 0, cycleLinks: 0, cycleRoots: 0 }, zones: [{ zoneKey: 'barrian', zoneLabel: 'BARRIAN', boxes: [{ boxId: 'DB-01', roots: [a] }] }] }, 'en');
  assert.ok(html.includes('Home A') && html.includes('Home B'));
  assert.equal((html.match(/Home A/g) || []).length, 1);
});

test('20 throwing getters never crash the four modules', () => {
  assert.equal(C.isCommercialVip(boom({}, 'connectionType')), false);
  assert.equal(C.isOpenQueueItem(boom({ status: 'Open' }, 'deleted')), true);
  assert.equal(P.normalizePartnershipNote(boom(note(), 'partner')), null);
  assert.equal(H.normalizeCustodyFields(boom({}, 'routerOwnership')).routerOwnership, '');
  assert.equal(H.isDisconnected(boom({}, 'archived')), false);
  const tree = D.buildDaisyChainTree([boom(dc('C-01', 1), 'name'), dc('C-02', 2)]);
  assert.equal(tree.totals.placed, 2);
});
