import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApologyDraft, normalizeApologyDraftList } from '../apology-draft.js';
import { normalizeAnnouncementDraft, normalizeAnnouncementDraftList, announcementDraftCsv } from '../announcement-draft.js';
import { normalizeReferralOutcomeList, referralOutcomeCounts } from '../referral-outcome.js';

const apo = (o = {}) => ({ id: 'APO-1', topic: 'Slow speed', whatHappened: 'Line slow thi', whatNext: 'Check karenge', customerAction: 'Router restart karein', ...o });
const ann = (o = {}) => ({ id: 'ANN-1', packageName: 'Fiber 20', monthlyRate: 1500, description: 'Tez net', mohalla: 'Mohalla A', ...o });
const ref = (o = {}) => ({ id: 'REF-1', referrer: 'Customer A', referredCustomer: 'Customer B', outcome: 'joined', date: '2026-12-20', note: '', ...o });
const getter = (base, key) => { const o = { ...base }; Object.defineProperty(o, key, { get() { throw new Error('boom'); } }); return o; };

test('fix1 apology zero/placeholder id refused, stored id never rewritten', () => {
  assert.equal(normalizeApologyDraft(apo({ id: 0 })), null);
  assert.equal(normalizeApologyDraft(apo({ id: 'N/A' })), null);
  assert.equal(normalizeApologyDraft(apo({ id: 'APO-09' })).id, 'APO-09');
});
test('fix2 apology placeholder topic refused', () => {
  assert.equal(normalizeApologyDraft(apo({ topic: 'N.A.' })), null);
});
test('fix3 apology absurd sent year dropped, flag kept', () => {
  const d = normalizeApologyDraft(apo({ sent: true, sentDate: '0001-01-01' }));
  assert.equal(d.sent, true); assert.equal(d.sentDate, '');
});
test('fix4 apology slash sent date normalized', () => {
  assert.equal(normalizeApologyDraft(apo({ sent: true, sentDate: '2026/12/20' })).sentDate, '2026-12-20');
});
test('fix5 apology tatweel-split promise refused', () => {
  assert.equal(normalizeApologyDraft(apo({ whatNext: 'ref\u0640und milega' })), null);
});
test('fix6 apology fullwidth promise refused', () => {
  assert.equal(normalizeApologyDraft(apo({ whatNext: 'ｒｅｆｕｎｄ milega' })), null);
});
test('fix7 apology canonical 09/9 duplicate is one row, first spelling kept', () => {
  const rows = normalizeApologyDraftList([apo({ id: 'APO-09' }), apo({ id: 'apo-9' })]);
  assert.equal(rows.length, 1); assert.equal(rows[0].id, 'APO-09');
});
test('fix8 apology throwing getter does not crash', () => {
  assert.equal(normalizeApologyDraft(getter(apo(), 'id')), null);
});
test('fix9 announcement lakh-grouped rate read', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: '1,50,000' })).monthlyRate, 150000);
});
test('fix10 announcement fullwidth rate read', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: '１５００' })).monthlyRate, 1500);
});
test('fix11 announcement zero/placeholder id refused', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ id: '0' })), null);
  assert.equal(normalizeAnnouncementDraft(ann({ id: 'not-set' })), null);
});
test('fix12 announcement placeholder mohalla/package refused', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ mohalla: 'unknown.' })), null);
  assert.equal(normalizeAnnouncementDraft(ann({ packageName: 'N/A' })), null);
});
test('fix13 announcement slash sent date normalized, absurd year dropped', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ sent: true, sentDate: '20/12/2026' })).sentDate, '2026-12-20');
  assert.equal(normalizeAnnouncementDraft(ann({ sent: true, sentDate: '9999-12-31' })).sentDate, '');
});
test('fix14 announcement canonical package pair duplicate refused', () => {
  assert.equal(normalizeAnnouncementDraftList([ann({ id: 'A1', packageName: 'Pkg-09' }), ann({ id: 'A2', packageName: 'pkg-9' })]).length, 1);
});
test('fix15 announcement throwing getter does not crash', () => {
  assert.equal(normalizeAnnouncementDraft(getter(ann(), 'mohalla')), null);
});
test('fix16 announcement csv pipe formula escaped', () => {
  assert.ok(announcementDraftCsv([ann({ description: '|2+2' })]).includes("'|2+2"));
});
test('fix17 referral zero/placeholder id and referrer refused', () => {
  assert.equal(normalizeReferralOutcomeList([ref({ id: '0' })]).length, 0);
  assert.equal(normalizeReferralOutcomeList([ref({ referrer: 'unknown' })]).length, 0);
});
test('fix18 referral tatweel/fullwidth outcome read', () => {
  assert.equal(normalizeReferralOutcomeList([ref({ outcome: 'شام\u0640ل' })])[0].outcome, 'joined');
  assert.equal(normalizeReferralOutcomeList([ref({ outcome: 'ｊｏｉｎｅｄ' })])[0].outcome, 'joined');
});
test('fix19 referral dot date normalized', () => {
  assert.equal(normalizeReferralOutcomeList([ref({ date: '2026.12.20' })])[0].date, '2026-12-20');
});
test('fix20 referral throwing getter does not crash, placeholder counts ignored', () => {
  assert.equal(normalizeReferralOutcomeList([getter(ref(), 'referrer')]).length, 0);
  assert.equal(referralOutcomeCounts([ref()], 'Customer A', ['Customer B', 'N/A']).total, 1);
});
