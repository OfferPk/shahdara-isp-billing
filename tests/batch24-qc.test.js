// Batch24 QC (2026-12-30): draft proof in a separate device key,
// async compression race guard, split leg-2 proof + confirm thumb,
// per-customer draft map max 5. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseQuickCollectDraftMap, upsertQuickCollectDraft,
  parseQuickCollectDraftProofMap, upsertQuickCollectDraftProof,
  createQuickCollectProofRaceGuard, quickCollectDraftDetail,
  quickCollectConfirmExtraLines, quickCollectConfirmProofHtml,
  executeQuickCollection, QUICK_COLLECT_DRAFT_MAX,
  QUICK_COLLECT_DRAFT_KEY, QUICK_COLLECT_DRAFT_PROOF_KEY
} from '../nav-quick-collect.js';
import { executeSplitTenderCollection } from '../split-tender-collect.js';
import { saveBillMonth } from '../core.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const NOW = new Date('2026-12-30T10:44:00+05:00').getTime();
const PROOF1 = 'data:image/jpeg;base64,FAKEPROOFONE';
const PROOF2 = 'data:image/jpeg;base64,FAKEPROOFTWO';
const draft = (id, savedAt, fields = {}) => ({ customerId: id, savedAt, fields: { amount: '1500', ...fields } });

test('Batch24 QC4: per-customer draft map — other customer survives, cap 5 evicts oldest', () => {
  let map = {};
  map = upsertQuickCollectDraft(map, draft('fake-a', NOW - 5000));
  map = upsertQuickCollectDraft(map, draft('fake-b', NOW - 4000));
  // Editing B never wipes A (the old single-draft bug).
  map = upsertQuickCollectDraft(map, draft('fake-b', NOW - 3000, { amount: '2000' }));
  assert.equal(map['fake-a'].fields.amount, '1500');
  assert.equal(map['fake-b'].fields.amount, '2000');
  for (let i = 0; i < 5; i++) map = upsertQuickCollectDraft(map, draft(`fake-c${i}`, NOW - 2000 + i * 100));
  assert.equal(Object.keys(map).length, QUICK_COLLECT_DRAFT_MAX);
  assert.equal(map['fake-a'], undefined, 'oldest falls past the cap');
  assert.ok(map['fake-c4'], 'newest stays');
});

test('Batch24 QC4: legacy single draft migrates, expired/corrupt entries drop singly', () => {
  const legacy = JSON.stringify(draft('fake-a', NOW - 1000));
  assert.equal(parseQuickCollectDraftMap(legacy, NOW)['fake-a'].fields.amount, '1500');
  const mixed = JSON.stringify({
    'fake-a': draft('fake-a', NOW - 1000),
    'fake-old': draft('fake-old', NOW - 25 * 60 * 60 * 1000),
    'fake-future': draft('fake-future', NOW + 60_000),
    'fake-bad': { nope: true }
  });
  assert.deepEqual(Object.keys(parseQuickCollectDraftMap(mixed, NOW)), ['fake-a']);
  assert.deepEqual(parseQuickCollectDraftMap('{bad json', NOW), {});
  assert.deepEqual(parseQuickCollectDraftMap(null, NOW), {});
});

test('Batch24 QC1: proof map separate key shape — validated, TTL, cap, remove', () => {
  let map = upsertQuickCollectDraftProof({}, 'fake-a', { leg1: PROOF1, leg2: PROOF2, savedAt: NOW - 1000 });
  assert.deepEqual(map['fake-a'], { leg1: PROOF1, leg2: PROOF2, savedAt: NOW - 1000 });
  // Non-image / oversized values never store.
  map = upsertQuickCollectDraftProof(map, 'fake-b', { leg1: 'not-an-image', leg2: '', savedAt: NOW });
  assert.equal(map['fake-b'], undefined);
  // Removing both proofs removes the entry.
  map = upsertQuickCollectDraftProof(map, 'fake-a', { leg1: '', leg2: '', savedAt: NOW });
  assert.deepEqual(map, {});
  const parsed = parseQuickCollectDraftProofMap(JSON.stringify({
    'fake-a': { leg1: PROOF1, leg2: 'junk', savedAt: NOW - 1000 },
    'fake-old': { leg1: PROOF1, leg2: '', savedAt: NOW - 25 * 60 * 60 * 1000 }
  }), NOW);
  assert.deepEqual(Object.keys(parsed), ['fake-a']);
  assert.equal(parsed['fake-a'].leg2, '');
  assert.notEqual(QUICK_COLLECT_DRAFT_KEY, QUICK_COLLECT_DRAFT_PROOF_KEY);
});

test('Batch24 QC1: banner detail states proof attached from flag only', () => {
  const withProof = quickCollectDraftDetail(draft('fake-a', NOW - 1000, { proofAttached: true }));
  assert.match(withProof, /1,500/);
  assert.ok(withProof.includes('qc_draft_proof_attached') || /proof/i.test(withProof));
  const splitProof = quickCollectDraftDetail(draft('fake-a', NOW - 1000, { amount: '', splitProofAttached: true }));
  assert.ok(splitProof.length > 0);
  const plain = quickCollectDraftDetail(draft('fake-a', NOW - 1000));
  assert.ok(!plain.includes('qc_draft_proof_attached'));
});

test('Batch24 QC2: race guard — slow first pick never overwrites newer proof', async () => {
  const guard = createQuickCollectProofRaceGuard();
  let landed = '';
  const pick = (token, value, delay) => new Promise((resolve) => setTimeout(() => {
    if (guard.isCurrent(token)) landed = value;
    resolve();
  }, delay));
  const slow = pick(guard.next(), PROOF1, 30);
  const fast = pick(guard.next(), PROOF2, 5);
  await Promise.all([slow, fast]);
  assert.equal(landed, PROOF2);
  // Remove/reset invalidates an in-flight compression.
  const token = guard.next();
  guard.invalidate();
  assert.equal(guard.isCurrent(token), false);
});

test('Batch24 QC3: confirm lines + card thumbs per leg, empty stays empty', () => {
  const lines = quickCollectConfirmExtraLines({ proofAttached: true, splitProofAttached: true });
  assert.equal(lines.length, 2);
  assert.equal(quickCollectConfirmExtraLines({}).length, 0);
  const html = quickCollectConfirmProofHtml({ leg1Proof: PROOF1, leg2Proof: PROOF2 });
  assert.ok(html.includes(PROOF1) && html.includes(PROOF2));
  assert.equal((html.match(/<img/g) || []).length, 2);
  assert.equal(quickCollectConfirmProofHtml({ leg1Proof: 'junk', leg2Proof: '' }), '');
  assert.equal(quickCollectConfirmProofHtml({}), '');
});

test('Batch24 QC3: split proof records on the digital leg (cash leg1 + wallet leg2)', () => {
  const ref = new Date('2026-12-30T12:00:00+05:00');
  let state = {
    version: 1, nextCustomerNumber: 2,
    customers: [{ id: 'fake-a', customerNumber: 1, name: 'Fake One', phone: '03000000001', area: 'Fake', archived: false, bills: [] }]
  };
  state = saveBillMonth(state, 'fake-a', { month: '2026-12', dueAmount: 3000, status: 'pending' }, ref);
  const { nextState } = executeSplitTenderCollection(state, {
    customerId: 'fake-a', month: '2026-12', date: '2026-12-30', paidBy: 'Self',
    legs: [
      { amount: 2000, method: 'Cash' },
      { amount: 1000, method: 'Easypaisa', transactionId: 'FAKE99887766', screenshot: PROOF2 }
    ]
  }, { execute: executeQuickCollection, referenceDate: ref });
  const payments = nextState.customers[0].bills.find(b => b.month === '2026-12').payments;
  const cash = payments.find(p => p.method === 'Cash');
  const wallet = payments.find(p => p.method === 'Easypaisa');
  assert.equal(wallet.screenshot, PROOF2, 'leg-2 proof recorded on leg 2');
  assert.ok(!cash.screenshot, 'cash leg carries no proof');
});

test('Batch24 QC wiring pins: separate proof key, race guard, split picker, map restore', () => {
  const qc = read('nav-quick-collect.js');
  const app = read('app.js');
  // Draft + proof keys are device-only: never in app/backup code.
  assert.ok(!app.includes('shahdara_quick_collect_draft'), 'draft/proof keys never in app/backup code');
  assert.ok(qc.includes("QUICK_COLLECT_DRAFT_PROOF_KEY = 'shahdara_quick_collect_draft_proof_v1'"));
  assert.ok(qc.includes('wireProofPicker(1, screenshotInput, removeScreenshotBtn, proofRaceGuardLeg1)'));
  assert.ok(qc.includes('wireProofPicker(2, splitScreenshotInput, splitRemoveScreenshotBtn, proofRaceGuardLeg2)'));
  assert.ok(qc.includes("document.getElementById('quickCollectSplitScreenshotInput')"));
  assert.ok(qc.includes('screenshot: splitScreenshotDataUrl'));
  assert.ok(qc.includes('quickCollectConfirmProofHtml({'));
  assert.ok(qc.includes('readQuickCollectDraftMap()[customerId]'));
  assert.ok(qc.includes('readQuickCollectDraftProofMap()[customerId]'));
  // New i18n keys the integrator adds EN+UR (parity there, not here).
  for (const key of ['qc_draft_proof_attached', 'qc_confirm_proof_label', 'qc_confirm_split_proof_label',
    'qc_confirm_proof_attached', 'qc_split_proof_label', 'qc_proof_remove']) {
    assert.ok(qc.includes(`t('${key}')`), key);
  }
});
