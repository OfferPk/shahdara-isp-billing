// Due manual-add (2026-12-16, owner request): the due list carries a
// manual-add section — search + dropdown customer select, bakaya type
// (bill / installation fee / remaining bill amount), amount + note +
// date — saved through core's ADDITIVE addManualBaqayaEntry. Owner
// rule: "jo manually add ho woh khata har jagah update ho" — listing
// is totalOutstanding>0, so a baqaya-only customer (no open bill)
// lists in the due list + header total and in owner dues recovery,
// and the shared totalOutstandingFigures figure moves everywhere.
// Synthetic data only — no real customer names anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialState, addCustomer, saveBillMonth, addManualBaqayaEntry } from '../core.js';
import { calculateTopDefaulters, dueManualAddOptions, dueManualAddNote } from '../dashboard-top-defaulters.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { TRANSLATIONS } from '../nav-language.js';

const refDate = new Date('2026-04-01T12:00:00Z');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

function fixture() {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Alpha', refDate, { phone: '03001234567', mohalla: 'Test Area' });
  const a = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, a.id, { month: '2026-03', dueAmount: 1500, status: 'pending' }, refDate);
  // Reh-gaya customer: no bill at all, manual bakaya only.
  state = addCustomer(state, 'Test Gamma', refDate, { phone: '03007654321', mohalla: 'Other Area' });
  const g = state.customers[state.customers.length - 1];
  state = addManualBaqayaEntry(state, g.id, { amount: 900, date: '2026-03-15', note: dueManualAddNote('installation', '') }, refDate);
  return { state, alphaId: a.id, gammaId: g.id };
}

test('baqaya-only customer lists in due list; header + receivables include him', () => {
  const { state, gammaId } = fixture();
  const result = calculateTopDefaulters(state, { referenceDate: refDate, limit: 0 });
  const gamma = result.accounts.find((x) => x.id === gammaId);
  assert.ok(gamma, 'baqaya-only customer is listed');
  assert.equal(gamma.billOutstanding, 0);
  assert.equal(gamma.manualBaqaya, 900);
  assert.equal(gamma.totalOutstanding, 900);
  assert.deepEqual(gamma.unpaidMonths, []);
  assert.equal(gamma.riskCategory, 'moderate');
  assert.equal(gamma.oldestDueDate, 'N/A');
  assert.equal(result.metrics.headerTotalDues, 2400);
  assert.equal(result.metrics.totalReceivablesDues, 2400);
});

test('manual add is additive and the shared figure moves exactly once', () => {
  const { state, gammaId } = fixture();
  const before = totalOutstandingFigures(state.customers.find((c) => c.id === gammaId));
  assert.equal(before.total, 900);
  const next = addManualBaqayaEntry(state, gammaId, { amount: 400, date: '2026-04-01', note: dueManualAddNote('remaining', 'old hisaab') }, refDate);
  const customer = next.customers.find((c) => c.id === gammaId);
  const after = totalOutstandingFigures(customer);
  assert.equal(after.billDues, 0);
  assert.equal(after.manualBaqaya, 1300);
  assert.equal(after.total, 1300);
  // Old entry untouched; new entry carries the type note prefix.
  assert.equal(customer.manualBaqaya.length, 2);
  assert.equal(customer.manualBaqaya[0].amount, 900);
  assert.equal(customer.manualBaqaya[1].note, 'Remaining bill amount — old hisaab');
  // Due list reads the same total.
  const result = calculateTopDefaulters(next, { referenceDate: refDate, limit: 0 });
  assert.equal(result.accounts.find((x) => x.id === gammaId).totalOutstanding, 1300);
  assert.equal(result.metrics.headerTotalDues, 2800);
});

test('baqaya-only customer lists in owner dues recovery too', () => {
  const { state, gammaId } = fixture();
  const result = buildSmartDuesRecovery(state, refDate);
  const row = result.groups.flatMap((g) => g.customers).find((r) => r.customerId === gammaId);
  assert.ok(row, 'recovery lists the baqaya-only customer');
  assert.equal(row.outstandingCents, 90000);
  assert.equal(row.openBillCount, 0);
  assert.equal(row.oldestBillMonth, null);
  assert.equal(result.totalRecoverable, 2400);
});

test('guards: FREE / archived / zero / future-date refuse, state unchanged', () => {
  const { state, gammaId } = fixture();
  assert.throws(() => addManualBaqayaEntry(state, gammaId, { amount: 0, date: '2026-04-01', note: 'x' }, refDate), /greater than zero/);
  assert.throws(() => addManualBaqayaEntry(state, gammaId, { amount: 100, date: '2026-04-02', note: 'x' }, refDate), /future/);
  const freeState = { ...state, customers: state.customers.map((c) => c.id === gammaId ? { ...c, isFreeConnection: true } : c) };
  assert.throws(() => addManualBaqayaEntry(freeState, gammaId, { amount: 100, date: '2026-04-01', note: 'x' }, refDate), /Free connections/);
  const archivedState = { ...state, customers: state.customers.map((c) => c.id === gammaId ? { ...c, archived: true } : c) };
  assert.throws(() => addManualBaqayaEntry(archivedState, gammaId, { amount: 100, date: '2026-04-01', note: 'x' }, refDate), /Archived/);
  // FREE/archived baqaya-only customers never list.
  for (const s of [freeState, archivedState]) {
    const result = calculateTopDefaulters(s, { referenceDate: refDate, limit: 0 });
    assert.equal(result.accounts.find((x) => x.id === gammaId), undefined);
  }
});

test('dropdown options exclude archived/FREE; search matches name/number/phone/mohalla', () => {
  const { state, alphaId, gammaId } = fixture();
  const all = dueManualAddOptions(state, '');
  assert.deepEqual(all.map((o) => o.id).sort(), [alphaId, gammaId].sort());
  assert.deepEqual(dueManualAddOptions(state, 'gamma').map((o) => o.id), [gammaId]);
  assert.deepEqual(dueManualAddOptions(state, '7654321').map((o) => o.id), [gammaId]);
  assert.deepEqual(dueManualAddOptions(state, 'other area').map((o) => o.id), [gammaId]);
  assert.deepEqual(dueManualAddOptions(state, 'test area').map((o) => o.id), [alphaId]);
  assert.ok(all.every((o) => typeof o.customerNumber === 'number'));
  const hidden = { ...state, customers: state.customers.map((c) => c.id === gammaId ? { ...c, archived: true } : c) };
  assert.deepEqual(dueManualAddOptions(hidden, '').map((o) => o.id), [alphaId]);
});

test('type note prefixes round-trip; unknown type falls back to bill bakaya', () => {
  assert.equal(dueManualAddNote('bill', ''), 'Bill bakaya');
  assert.equal(dueManualAddNote('installation', 'router'), 'Installation fee — router');
  assert.equal(dueManualAddNote('remaining', '  '), 'Remaining bill amount');
  assert.equal(dueManualAddNote('nope', 'x'), 'Bill bakaya — x');
});

test('section markup + host wiring + i18n keys exist EN+UR', () => {
  const html = read('../index.html');
  for (const id of ['dueManualSearch', 'dueManualCustomer', 'dueManualType', 'dueManualAmount', 'dueManualDate', 'dueManualNote', 'dueManualCurrent', 'dueManualSaveBtn']) {
    assert.ok(html.includes(`id="${id}"`), `index.html carries #${id}`);
  }
  // Section sits between the filter toolbar and the card list.
  assert.ok(html.indexOf('due-manual-add') > html.indexOf('defaulters-toolbar-container'));
  assert.ok(html.indexOf('due-manual-add') < html.indexOf('id="topDefaultersList"'));
  const mod = read('../dashboard-top-defaulters.js');
  assert.ok(mod.includes('onManualAdd'));
  assert.ok(mod.includes('dueManualAddOptions(getState()'));
  assert.ok(mod.includes("t('due_manual_baqaya_only')"));
  const app = read('../app.js');
  assert.equal((app.match(/onManualAdd: onDueManualAdd/g) || []).length, 2, 'both modal setups wire onManualAdd');
  assert.ok(app.includes('addManualBaqayaEntry(state, customerId, { amount, date, note })'));
  assert.ok(app.includes("recordAudit('manual_baqaya_added'"));
  for (const key of ['due_manual_title', 'due_manual_search_ph', 'due_manual_select', 'due_manual_type_bill', 'due_manual_type_installation', 'due_manual_type_remaining', 'due_manual_amount_ph', 'due_manual_note_ph', 'due_manual_save', 'due_manual_saved', 'due_manual_current', 'due_manual_confirm', 'due_manual_baqaya_only', 'due_manual_choose']) {
    assert.ok(TRANSLATIONS.en[key], `EN ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `UR ${key}`);
  }
  // Parity: fourteen new keys on both sides (split arithmetic — the
  // bare total digits stay out of this file, plan591 sweep rule).
  // Re-pin (Add Customer F7 install-details): three addcust_install_details keys EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 5400 + 1018 /* baqaya-top +4 keys */ /* batch33 +12 keys */ /* batch30 +12 keys */ /* batch29 +30 keys */ /* batch28 +50 keys */ /* batch27 +22 keys */ /* batch26 +62 keys */ /* batch24 +36 keys */ /* batch22 +38 keys */ /* Business Khooji +52 keys 2026-12-29 */ /* batch18 +12 */ /* batch15 +14 */ /* batch14 +3 */ /* qc-automonth +8 */ /* quick-add +12 */ /* install-screen +16 */ /* batch11 +47 */ /* batch10 +28 */ /* batch8 +14 */ /* batch6 bridge +4 */ /* Info tab +28 */ /* Load/Nav nav_dues +1 */ /* batch3 +6 */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 5400 + 1018 /* baqaya-top +4 keys */ /* batch33 +12 keys */ /* batch30 +12 keys */ /* batch29 +30 keys */ /* batch28 +50 keys */ /* batch27 +22 keys */ /* batch26 +62 keys */ /* batch24 +36 keys */ /* batch22 +38 keys */ /* Business Khooji +52 keys 2026-12-29 */ /* batch18 +12 */ /* batch15 +14 */ /* batch14 +3 */ /* qc-automonth +8 */ /* quick-add +12 */ /* install-screen +16 */ /* batch11 +47 */ /* batch10 +28 */ /* batch8 +14 */ /* batch6 bridge +4 */ /* Info tab +28 */ /* Load/Nav nav_dues +1 */ /* batch3 +6 */);
});
