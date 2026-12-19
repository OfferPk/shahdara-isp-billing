// Dues JS batch: speed-addon + shared-router-contributors + home-today.
// Pattern-fake data only. Probe orig 0/20, patched 20/20.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSpeedBoost, addSpeedBoost, speedBoostStatus, isSpeedBoostExpired,
  planAddonChargeSettlement, settleAddonCharges, unsettleAddonChargesForPayment
} from '../speed-addon.js';
import {
  sanitizeSubContributors, sanitizePaidByContributorStamp, contributorSplitStatus
} from '../shared-router-contributors.js';
import {
  calculateHomeTodaySummary, normalizeWhatsAppNumber, generateOwnerDailySummaryWhatsAppText
} from '../home-today.js';

const cust = { id: 'cust-1', speedBoosts: [] };
const BOOST = { boostMbps: 15, durationDays: 10, addonFeePKR: 500, startDate: '2026-10-05' };
const withBoost = { id: 'cust-1', speedBoosts: [{ boostId: 'BST-101', boostMbps: 15, durationDays: 10, addonFeePKR: 500, startDate: '2026-10-05', expiryDate: '2026-10-15', chargePaid: false, chargePaidAt: '', chargePaymentId: '' }] };

test('A1 boost create: bool/hex/scientific never a fee, speed, or day count', () => {
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, addonFeePKR: true }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, addonFeePKR: '0x1f4' }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, addonFeePKR: '5e2' }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, boostMbps: true }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, durationDays: true }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, durationDays: '0x2' }));
});
test('A2 boost create: Urdu/comma digits fold', () => {
  const b = createSpeedBoost(cust, { boostMbps: '۱۵', durationDays: '۱۰', addonFeePKR: '۵۰۰', startDate: '2026-10-05' });
  assert.equal(b.boostMbps, 15); assert.equal(b.durationDays, 10); assert.equal(b.addonFeePKR, 500);
  assert.equal(createSpeedBoost(cust, { ...BOOST, addonFeePKR: '1,500' }).addonFeePKR, 1500);
});
test('A3 sub-paisa fee / sub-centi speed never rounds to a free zero boost', () => {
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, addonFeePKR: 0.004 }));
  assert.throws(() => createSpeedBoost(cust, { ...BOOST, boostMbps: 0.004 }));
});
test('A4 archived/free flag spellings: false stays live, true blocks', () => {
  const st = (o) => ({ customers: [{ id: 'cust-1', speedBoosts: [], ...o }] });
  assert.doesNotThrow(() => addSpeedBoost(st({ archived: 'false' }), 'cust-1', BOOST));
  assert.throws(() => addSpeedBoost(st({ isFreeConnection: 'true' }), 'cust-1', BOOST), /FREE/);
  assert.throws(() => addSpeedBoost(st({ archived: 'yes' }), 'cust-1', BOOST), /Archived/);
  assert.doesNotThrow(() => addSpeedBoost(st({ isFreeConnection: 'false' }), 'cust-1', BOOST));
});
test('A5 malformed boost status is unknown, never a crash or invented expiry', () => {
  assert.equal(speedBoostStatus(null, '2026-10-15'), 'unknown');
  assert.equal(speedBoostStatus({ startDate: 'junk', expiryDate: 'junk' }, '2026-10-15'), 'unknown');
  assert.equal(isSpeedBoostExpired(null, '2026-10-15'), false);
});
test('A6 settle needs a readable payment id and exact strict amount; bad date stamps empty', () => {
  assert.equal(settleAddonCharges(withBoost, [{ boostId: 'BST-101', amount: 500 }], 12345, '2026-10-15').speedBoosts[0].chargePaid, false);
  assert.equal(settleAddonCharges(withBoost, [{ boostId: 'BST-101', amount: true }], 'pay-1', '2026-10-15').speedBoosts[0].chargePaid, false);
  assert.equal(settleAddonCharges(withBoost, [{ boostId: 'BST-101', amount: 500 }], 'pay-1', 'junk').speedBoosts[0].chargePaidAt, '');
});
test('A7 unsettle without a readable payment id never reopens another payment', () => {
  const paid = { id: 'cust-1', speedBoosts: [{ ...withBoost.speedBoosts[0], chargePaid: true, chargePaidAt: '2026-10-15', chargePaymentId: 'pay-9' }] };
  assert.equal(unsettleAddonChargesForPayment(paid, { id: 123, addonCharges: [{ boostId: 'BST-101', amount: 500 }] }).reopened.length, 0);
  assert.equal(unsettleAddonChargesForPayment(paid, { addonCharges: [{ boostId: 'BST-101', amount: 500 }] }).reopened.length, 0);
  assert.equal(unsettleAddonChargesForPayment(paid, { id: 'pay-9', addonCharges: [{ boostId: 'BST-101', amount: 500 }] }).reopened.length, 1);
});
test('A8 settlement budget is type-strict with Urdu digit fold', () => {
  assert.equal(planAddonChargeSettlement(withBoost, true).totalCents, 0);
  assert.equal(planAddonChargeSettlement(withBoost, '0xC350').totalCents, 0);
  assert.equal(planAddonChargeSettlement(withBoost, '۵۰۰۰۰').totalCents, 50000);
});
test('S1 contributor share type-strict, sub-paisa drops, Urdu folds', () => {
  assert.equal(sanitizeSubContributors([
    { name: 'Pattern A', sharePKR: true }, { name: 'Pattern B', sharePKR: '0x3e8' }, { name: 'Pattern C', sharePKR: 0.004 }
  ]).length, 0);
  assert.equal(sanitizeSubContributors([{ name: 'Pattern A', sharePKR: '۱۰۰۰' }])[0].sharePKR, 1000);
});
test('S2 placeholder/invisible contributor names drop; phone object never prints', () => {
  assert.equal(sanitizeSubContributors([
    { name: 'N/A', sharePKR: 100 }, { name: 'Not set', sharePKR: 100 },
    { name: '-', sharePKR: 100 }, { name: '‎‏', sharePKR: 100 }
  ]).length, 0);
  assert.equal(sanitizeSubContributors([{ name: 'Pattern A', sharePKR: 100, phone: {} }])[0].phone, '');
});
test('S3 SC-0 and leading-zero ids are not canonical', () => {
  assert.equal(sanitizePaidByContributorStamp({ id: 'SC-0', name: 'Pattern A' }), null);
  assert.equal(sanitizeSubContributors([{ id: 'SC-001', name: 'Pattern A', sharePKR: 100 }])[0].id, 'SC-1');
});
const scCust = { name: 'Pattern Main', subContributors: [{ id: 'SC-1', name: 'Pattern A', sharePKR: 1000, phone: '' }] };
const bill = (payments) => ({ month: '2026-10', dueAmount: 2000, payments });
test('S4 split: voided spellings excluded, false stays live', () => {
  const r = contributorSplitStatus(scCust, bill([
    { amount: 1000, voided: 'true', paidByContributor: { id: 'SC-1', name: 'Pattern A' } },
    { amount: 500, voided: 'false', paidByContributor: { id: 'SC-1', name: 'Pattern A' } }
  ]), { price: 2000 });
  assert.equal(r.rows[0].paid, 500); assert.equal(r.rows[0].remaining, 500);
});
test('S5 split money type-strict, Urdu amount counts, duplicate payment id once', () => {
  const r = contributorSplitStatus(scCust, bill([
    { id: 'pay-1', amount: true, paidByContributor: { id: 'SC-1', name: 'Pattern A' } },
    { id: 'pay-2', amount: '0x3e8', paidByContributor: { id: 'SC-1', name: 'Pattern A' } },
    { id: 'pay-3', amount: '۵۰۰', paidByContributor: { id: 'SC-1', name: 'Pattern A' } },
    { id: 'pay-3', amount: '۵۰۰', paidByContributor: { id: 'SC-1', name: 'Pattern A' } }
  ]), { price: true });
  assert.equal(r.rows[0].paid, 500); assert.equal(r.price, 2000);
});
test('S6 stamp placeholder name refused', () => {
  assert.equal(sanitizePaidByContributorStamp({ id: 'SC-1', name: 'N/A' }), null);
});
const REF = new Date('2026-10-15T12:00:00Z');
const homeCust = (o = {}) => ({ id: 'cust-1', customerNumber: 101, name: 'Pattern A', phone: '03001234567', mohalla: 'Pattern Mohalla', archived: false, monthlySellingAmount: 2000, connectionDate: '2026-09-01', bills: [{ month: '2026-10', dueAmount: 2000, status: 'pending', payments: [] }], ...o });
test('H1 archived spellings: false stays live, true skips', () => {
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ archived: 'false' })] }, REF).monthBilled, 2000);
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ archived: 'true' })] }, REF).monthBilled, 0);
});
test('H2 duplicate customer id counted once', () => {
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust(), homeCust()] }, REF).monthBilled, 2000);
});
test('H3 month billed strict money with Urdu fold', () => {
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ bills: [{ month: '2026-10', dueAmount: true, payments: [] }, { month: '2026-10', dueAmount: '0x7d0', payments: [] }] })] }, REF).monthBilled, 0);
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ bills: [{ month: '2026-10', dueAmount: '۲۰۰۰', payments: [] }] })] }, REF).monthBilled, 2000);
});
test('H4 month collected: voided spellings, strict/Urdu amount, duplicate payment once, impossible date out', () => {
  const c = homeCust({ bills: [{ month: '2026-10', dueAmount: 2000, payments: [
    { id: 'p1', amount: 1000, date: '2026-10-10', voided: 'true' },
    { id: 'p2', amount: true, date: '2026-10-10' },
    { id: 'p3', amount: '۵۰۰', date: '2026-10-10' },
    { id: 'p3', amount: '۵۰۰', date: '2026-10-10' },
    { id: 'p4', amount: 700, date: '2026-10-99' }] }] });
  assert.equal(calculateHomeTodaySummary({ customers: [c] }, REF).monthCollected, 500);
});
test('H5 connection-date placeholder/impossible falls back to addedOn', () => {
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ connectionDate: 'N/A', addedOn: '2026-10-03' })] }, REF).newCustomersThisMonth, 1);
  assert.equal(calculateHomeTodaySummary({ customers: [homeCust({ connectionDate: '2026-10-99', addedOn: '2026-09-03' })] }, REF).newCustomersThisMonth, 0);
});
test('H6 WhatsApp Urdu digits fold; malformed summary text safe', () => {
  assert.equal(normalizeWhatsAppNumber('۰۳۰۰۱۲۳۴۵۶۷'), '923001234567');
  const txt = generateOwnerDailySummaryWhatsAppText(null);
  assert.ok(!txt.includes('NaN') && !txt.includes('undefined'));
});
