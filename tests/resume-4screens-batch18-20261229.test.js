// Batch18 (2026-12-29): QC stale hidden form / typed-over pick /
// dues cents / draft ownership, Due labelled phone lines + face
// add/edit + Send anchor + aria, Customers table scroll / stale
// DOM / global-search page reset / focus, Dashboard perf health
// line / vacation selection / Recent pill focus.
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recoveryPhoneLines } from '../owner-ui.js';
import { quickCollectOneScreenDuesText } from '../quick-collect-one-screen.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');

test('Batch18 QC: one-screen save clears stale hidden form state first', () => {
  const qc = read('nav-quick-collect.js');
  const submit = qc.slice(qc.indexOf('function submitOneScreenPayment()'));
  const order = ['syncDateChips();', 'clearStaleHiddenFormState();', 'updateDigitalVisibility(draft.method);'];
  const positions = order.map((needle) => submit.indexOf(needle));
  assert.ok(positions.every((pos) => pos >= 0), 'all steps present');
  assert.ok(positions[0] < positions[1] && positions[1] < positions[2], 'reset between date sync and visibility');
  const helper = qc.slice(qc.indexOf('function clearStaleHiddenFormState()'), qc.indexOf('function submitOneScreenPayment()'));
  for (const needle of [
    'splitToggle.checked = false', 'waiverTicked = false',
    'selectedRemainderWaadaDate = null', 'cashReceivedInput.value = \'\'',
    'transactionIdInput.value = \'\'', 'overrideReasonInput.value = \'\'',
    'duplicateBypassedForTxnKey = null', 'currentScreenshotDataUrl = \'\'',
    'urduNoteInput.value = \'\'', 'crossPayerSelect.value = \'\'',
    'categoryTagSelect.value = \'collection\'', 'autoMonthManual = false',
  ]) assert.ok(helper.includes(needle), needle);
});

test('Batch18 QC: typing over a pick invalidates it, dues line in cents', () => {
  const qc = read('nav-quick-collect.js');
  assert.ok(qc.includes('let pickedComboboxLabel = \'\';'));
  assert.ok(qc.includes('query !== pickedComboboxLabel'));
  assert.ok(qc.includes('quickCollectOneScreenDuesText(Math.round(activeDefaults.suggestedAmount * 100))'));
  // PKR 1,000 of dues reads PKR 1,000, never PKR 10.
  assert.equal(quickCollectOneScreenDuesText(Math.round(1000 * 100)), 'Total payable: PKR 1,000');
});

test('Batch18 QC: a save only clears its own customer draft', () => {
  const qc = read('nav-quick-collect.js');
  assert.ok(qc.includes('const clearQuickCollectDraft = (expectedCustomerId = null)'));
  assert.ok(qc.includes('if (draft && draft.customerId !== expectedCustomerId) return;'));
  assert.ok((qc.match(/clearQuickCollectDraft\(activeCustomerId\)/g) || []).length >= 3);
});

test('Batch18 Due: labelled phone lines, dedupe, alternate-only', () => {
  const fake = (over) => ({ id: 'fake-1', ...over });
  assert.deepEqual(
    recoveryPhoneLines(fake({ phone: '0300-1234567', whatsappPhone: '+92 300 1234567' })),
    [{ kind: 'call-whatsapp', field: 'phone', value: '0300-1234567' }]);
  assert.deepEqual(
    recoveryPhoneLines(fake({ phone: '0300-1234567', whatsappPhone: '0321-7654321', alternatePhone: '0333-1112223' })).map((l) => l.kind),
    ['call', 'whatsapp', 'alternate']);
  assert.deepEqual(
    recoveryPhoneLines(fake({ alternatePhone: '0333-1112223' })).map((l) => l.kind),
    ['alternate']);
  assert.deepEqual(recoveryPhoneLines(fake({})), []);
  assert.deepEqual(recoveryPhoneLines(null), []);
});

test('Batch18 Due: face add/edit, Send anchor never destroyed, aria', () => {
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('data-recovery-edit-phone'));
  assert.ok(ui.includes('recoveryPhoneEditing?.field??receiptPhoneSaveField'));
  assert.ok(!ui.includes('anchor.outerHTML'), 'Send anchor is never destroyed');
  assert.ok(ui.includes("chosenTemplate==='payment-confirmation'&&!lastPaid?'due_no_saved_payment'"));
  for (const key of ['due_collect_aria', 'due_waada_aria', 'due_history_aria', 'due_send_whatsapp_aria', 'due_add_phone_aria', 'due_edit_phone_aria', 'due_call_aria']) {
    assert.ok(ui.includes(key), key);
    assert.ok(TRANSLATIONS.en[key] && TRANSLATIONS.ur[key], `${key} EN+UR`);
  }
  // Add Phone markup is built for the face, before the toggle.
  const card = ui.slice(ui.indexOf('const facePhoneHtml'));
  assert.ok(card.indexOf('facePhoneHtml') < card.indexOf('recovery-whatsapp-toggle'));
});

test('Batch18 Customers: visible scroll, stale DOM, page reset, focus', () => {
  const app = read('app.js');
  assert.ok(app.includes("customerViewMode === 'table' ? $('#customerTableWrap') : $('#customerList')"));
  assert.ok(!app.includes("$('#customerList') || $('#customerTableWrap')"), 'hidden-element scroll gone');
  assert.ok(app.includes('scroller.scrollLeft = 0'));
  assert.ok(app.includes("customerList.innerHTML = ''; } // Batch18"));
  assert.ok(app.includes("tableBody.innerHTML = ''; // Batch18"));
  assert.ok(app.includes("archivedTableBody.innerHTML = ''; // Batch18"));
  const globalHandler = app.slice(app.indexOf("$('#globalCustomerSearch').addEventListener('input'"));
  assert.ok(globalHandler.slice(0, 2500).includes('customerCurrentPage = 1;'));
  assert.ok(app.includes('const focusedPillId = bar.contains(document.activeElement)'));
  assert.ok(app.includes('function preservePaginationFocus(prevBtn, nextBtn, navHidden)'));
});

test('Batch18 Dashboard: perf line rewrite, vacation, pill focus', () => {
  const app = read('app.js');
  assert.ok(app.includes('function ispPerfRewriteHealthLine(startMs)'));
  assert.ok(app.includes('healthPeriodEl._ispPerfBase = healthPeriodEl.textContent;'));
  assert.ok(app.includes('ispPerfSnap.bootMs = Math.round(paintAt);'));
  assert.ok(TRANSLATIONS.en.dash_perf_render.includes('{paint}'));
  assert.ok(TRANSLATIONS.ur.dash_perf_render.includes('{paint}'));
  assert.ok(TRANSLATIONS.en.dash_perf_first.includes('{boot}'));
  assert.ok(TRANSLATIONS.ur.dash_perf_first.includes('{boot}'));
  const vacation = app.slice(app.indexOf('const prevChecked = new Set'));
  assert.ok(vacation.indexOf('prevChecked') < vacation.indexOf('listEl.innerHTML = expiredQueue.map'));
  assert.ok(app.includes('if (prevChecked.has(box.dataset.expiredHoldId)) box.checked = true;'));
  assert.ok(app.includes('const activePillKey = recentFiltersEl.contains(document.activeElement)'));
});

test('Batch18 i18n: new Due keys exist in both languages', () => {
  for (const key of ['due_phone_call', 'due_phone_whatsapp', 'due_phone_alternate', 'due_phone_call_whatsapp', 'due_edit_phone']) {
    assert.ok(TRANSLATIONS.en[key], `${key} en`);
    assert.ok(TRANSLATIONS.ur[key], `${key} ur`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
