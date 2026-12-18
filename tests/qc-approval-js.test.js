import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validApprovalDate, normalizeTier, normalizeTierList, upsertTier, removeTier, findTier,
  tierForAmount, normalizeApproval, normalizeApprovalList, addApproval, findApproval,
  approvalsForCustomer, approvalExpired, approvalsForReview, checkPosting,
  approvalSummaryText, tierHtml, approvalHtml, approvalCsv,
} from '../approval-limits.js';
import {
  normalizeLargeCashThresholdCents, requiresLargeCashApproval,
  normalizeLargeCashApproval, largeCashApprovalOf,
} from '../large-cash-approval.js';

const tiers = () => ([
  { id: 'collector', role: 'Collector', upToCents: 50000 },
  { id: 'owner', role: 'Owner', upToCents: 500000 },
]);
const ap = (o = {}) => ({
  id: 'APPR-1', customerId: 'CUST-76', customerName: 'Fake Customer', kind: 'discount',
  tierId: 'owner', approver: 'Owner', reason: 'Goodwill', amountCents: 200000,
  date: '2026-11-04', expiresDate: '2026-12-31', ...o,
});
const posting = (o = {}) => checkPosting({
  tiers: tiers(), operatorTierId: 'collector', amountCents: 200000, kind: 'discount',
  reason: 'Goodwill', approvals: [ap()], date: '2026-11-04', ...o,
});

test('1 date: Urdu digits/spaces read and store folded; year 0000 refused', () => {
  assert.equal(validApprovalDate(' ۲۰۲۶-۱۱-۰۴ '), true);
  assert.equal(validApprovalDate('0000-01-01'), false);
  assert.equal(normalizeApproval(ap({ date: '۲۰۲۶-۱۱-۰۴' })).date, '2026-11-04');
});
test('2 plain amount: Urdu/grouped exact paisa; hex/exp/bool/array/bad-group refused', () => {
  assert.equal(normalizeApproval(ap({ amountCents: undefined, amount: '۱,۵۰۰.۵۰' })).amountCents, 150050);
  assert.equal(normalizeApproval(ap({ amountCents: undefined, amount: '1.005' })).amountCents, 101);
  for (const amount of ['0x10', '1e3', true, [5], {}, '15,00', '1,50,0']) {
    assert.equal(normalizeApproval(ap({ amountCents: undefined, amount })), null, String(amount));
  }
});
test('3 cents: strict integer text reads; fractional/bool/hex/unsafe refused, no fallback', () => {
  assert.equal(normalizeApproval(ap({ amountCents: '۲۰۰,۰۰۰' })).amountCents, 200000);
  for (const amountCents of [100.9, true, '0x10', '99999999999999999999', [100]]) {
    assert.equal(normalizeApproval(ap({ amountCents, amount: 5 })), null, String(amountCents));
  }
  assert.equal(normalizeTier({ id: 'o', role: 'Owner', upToCents: true }), null);
});
test('4 text: bool/object/array never stringified; numeric ids read; controls collapsed', () => {
  assert.equal(normalizeApproval(ap({ id: true })), null);
  assert.equal(normalizeApproval(ap({ reason: {} })), null);
  assert.equal(normalizeApproval(ap({ approver: ['Owner'] })), null);
  assert.equal(normalizeApproval(ap({ id: 76, customerId: 9 })).id, '76');
  assert.equal(normalizeApproval(ap({ reason: 'a\n\tb' })).reason, 'a b');
});
test('5 duplicate tier id space/case once; upsert/remove/find space/case', () => {
  assert.equal(normalizeTierList([...tiers(), { id: ' OWNER ', role: 'X', upToCents: 1 }]).length, 2);
  assert.equal(upsertTier(tiers(), { id: 'Owner', role: 'X', upToCents: 1 }).length, 2);
  assert.deepEqual(removeTier(tiers(), ' OWNER ').map((t) => t.id), ['collector']);
  assert.equal(findTier(tiers(), ' owner ').role, 'Owner');
});
test('6 duplicate approval id space/case once; add/find space/case', () => {
  assert.equal(normalizeApprovalList([ap(), ap({ id: ' appr-1 ' })]).length, 1);
  assert.equal(addApproval([ap()], ap({ id: 'APPR-1 ' })), null);
  assert.equal(findApproval([ap()], ' appr-1 ').approver, 'Owner');
});
test('7 kind case/space normalized; review kind filter case; unknown refused', () => {
  assert.equal(normalizeApproval(ap({ kind: ' Discount ' })).kind, 'discount');
  assert.equal(normalizeApproval(ap({ kind: 'WAIVER' })).kind, 'waiver');
  assert.equal(approvalsForReview([ap()], { kind: ' Discount ', onDate: '2026-11-04' }).length, 1);
  assert.equal(normalizeApproval(ap({ kind: true })), null);
});
test('8 customer match space/case in list and review filters', () => {
  assert.equal(approvalsForCustomer([ap()], ' cust-76 ').length, 1);
  assert.equal(approvalsForReview([ap()], { customerId: 'CUST-76 ', onDate: '2026-11-04' }).length, 1);
});
test('9 amountCents string is cents, not rupees x100; fractional/bool/hex refused', () => {
  assert.equal(tierForAmount(tiers(), '50000').id, 'collector');
  assert.equal(tierForAmount(tiers(), '۵۰,۰۰۰').id, 'collector');
  assert.equal(tierForAmount(tiers(), 50000.5), null);
  assert.equal(posting({ amountCents: '200000' }).allowed, true);
  assert.equal(posting({ amountCents: true }).allowed, false);
  assert.equal(posting({ amountCents: '0x10' }).allowed, false);
});
test('10 posting tier ids match space/case (operator and approval tier)', () => {
  assert.equal(posting({ operatorTierId: ' Collector ', approvals: [ap({ tierId: ' OWNER ' })] }).allowed, true);
});
test('11 future-dated approval does not cover an earlier posting', () => {
  assert.equal(posting({ approvals: [ap({ date: '2026-12-01' })] }).allowed, false);
  assert.equal(posting({ approvals: [ap({ date: '2026-11-04' })] }).allowed, true);
});
test('12 approval for another customer does not cover when customerId given', () => {
  assert.equal(posting({ customerId: 'CUST-99' }).allowed, false);
  assert.equal(posting({ customerId: ' cust-76 ' }).allowed, true);
});
test('13 expiry: Urdu onDate reads, boundary unchanged', () => {
  assert.equal(approvalExpired(ap(), '۲۰۲۶-۱۲-۳۱'), false);
  assert.equal(approvalExpired(ap(), '۲۰۲۷-۰۱-۰۱'), true);
});
test('14 money format: two decimals grouped', () => {
  assert.match(approvalSummaryText([ap({ amountCents: 100050 })]), /PKR 1,000\.50/);
  assert.match(tierHtml(tiers()[0]), /PKR 500\.00/);
});
test('15 HTML single quote escaped; damaged items never throw', () => {
  assert.match(approvalHtml(ap({ reason: "it's <b>" })), /it&#39;s &lt;b&gt;/);
  assert.equal(approvalHtml(ap({ reason: {} })), '');
  assert.equal(tierHtml({ id: true, role: {}, upToCents: 'x' }), '');
});
test('16 CSV formula/CR neutralized', () => {
  const csv = approvalCsv([ap({ reason: '=2+5', approver: '@fake' })]);
  assert.match(csv, /'@fake,'=2\+5/);
  assert.match(approvalCsv([ap({ reason: 'a\rb' })]), /a b/);
});
test('17 same-date approvals and same-limit tiers sort deterministically by id', () => {
  const rows = normalizeApprovalList([ap({ id: 'APPR-2' }), ap({ id: 'APPR-1' })]);
  assert.deepEqual(rows.map((r) => r.id), ['APPR-1', 'APPR-2']);
  const ts = normalizeTierList([
    { id: 'b-tier', role: 'B', upToCents: 100 }, { id: 'a-tier', role: 'A', upToCents: 100 }]);
  assert.deepEqual(ts.map((t) => t.id), ['a-tier', 'b-tier']);
});
test('18 array-shaped tier/approval records refused', () => {
  const t = []; t.id = 'o'; t.role = 'Owner'; t.upToCents = 100;
  assert.equal(normalizeTier(t), null);
  const a = []; Object.assign(a, ap());
  assert.equal(normalizeApproval(a), null);
});
test('19 large-cash grouped cents text reads for amount and threshold', () => {
  assert.equal(requiresLargeCashApproval(true, '1,500,000', 1000000), true);
  assert.equal(normalizeLargeCashThresholdCents('۱,۰۰۰'), 1000);
  assert.equal(requiresLargeCashApproval(true, '15,00,000', 1000000), false);
});
test('20 large-cash approver: numeric reads, cap never leaves lone surrogate', () => {
  assert.deepEqual(largeCashApprovalOf({ largeCashApproval: { by: 123 } }), { by: '123' });
  const by = normalizeLargeCashApproval({ by: `${'x'.repeat(99)}\u{1F600}y` }, {}).by;
  assert.equal([...by].length, 100);
  assert.equal(/[\uD800-\uDBFF]$/.test(by), false);
});
