import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, saveBillMonth, addPayment, calculatePaymentAllocations, listTransactions } from '../core.js';
import { PROFILE_FIELD_SAVE_MAP } from '../profile-field-save.js';
import { currentBillPresentation, contactActionTargets, buildGlobalLedgerSearch, createReceiptWhatsAppDraft, createWhatsAppFollowupDraft, resolveReceiptWhatsAppAction } from '../profile-ui.js';
import { receiptTermsNoteText } from '../receipt-terms.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const index = read('index.html');
const app = read('app.js');
const helper = read('profile-ui.js');
const ownerUi = read('owner-ui.js');
const styles = read('styles.css');

function syntheticCustomer(bill) {
  return {
    id:'synthetic-customer-1',
    customerNumber:1,
    name:'Synthetic Test Customer',
    monthlySellingAmount:1200,
    phone:'',
    bills:bill ? [bill] : []
  };
}
function present(bill) {
  const customer = syntheticCustomer(bill);
  const allocations = calculatePaymentAllocations({ customers:[customer] });
  return currentBillPresentation(customer, '2026-09', allocations);
}

// Plan 561: the draft's amount line is one label on both branches —
// "Amount Received", matching the Quick Collect draft. The paid draft
// used to say "Amount Paid" here.
const fullPaidTemplate = `🧾 SHAHDARA ISP — PAYMENT RECEIPT

👤 Customer: Test Customer 03
🆔 Customer #: 3
📍 Area: Not recorded

💰 Amount Received: PKR 2,000
📅 Received date: Oct 5 2026
💳 Method: Cash
📆 Billing Month: Oct 2026
📦 Package date: Oct 1 2026 (renewal day: 1st of every month)

✅ Status: PAID
💵 Outstanding: PKR 0

━━━━━━━━━━━━━━
📅 Next Bill Due: Nov 5 2026

⚠️ Please pay by the 5th to avoid service interruption. thanks 🥰` + '\n\n' + receiptTermsNoteText();

// Receipt polish 7: the approved template above is the draft with the
// terms block appended — the exact terms wording is pinned in
// polish7-receipt-terms.test.js, so this file never re-types the
// support number (the privacy ratchet allows it only in
// receipt-terms.js itself).

test('customer profiles open in read-only mode and existing fields are revealed only by Edit', () => {
  assert.match(index, /id="customerProfileView"[^>]*class="customer-profile-view"/);
  assert.match(index, /id="customerProfileForm"[^>]*hidden/);
  // Polish #24 — Edit moved out of the re-rendered view heading into the
  // static header action group, so it is keyed static markup in
  // index.html (data-i18n), not a t() render in app.js.
  // Profile redesign: the Edit button carries the Pencil icon hook
  // ahead of the label span.
  assert.match(index, /id=\"editProfileButton\"[^>]*>(?:<span class=\"ds-action-icon\"[^>]*><\/span>)?<span data-i18n=\"prof_view_edit\">Edit<\/span><\/button>/);
  assert.match(index, /id="cancelProfileEditButton"/);
  assert.match(app, /profileEditMode = true;[\s\S]*?customerProfileView'\)\.hidden = true[\s\S]*?customerProfileForm'\)\.hidden = false/);
  // Plan 499 — Cancel now confirms first when unsaved edits exist, but
  // the close itself is unchanged: exit edit mode and re-render.
  assert.match(app, /cancelProfileEditButton'\)\.addEventListener\('click', async \(\) => \{[\s\S]*?profileEditMode = false; renderDetail\(\);/);
  assert.match(app, /profileEditMode = false;\s*save\(\); renderDetail\(\)/);
});

test('customer profiles show receipt-based CLV and clearly label future value as an estimate', () => {
  assert.match(app, /buildCustomerLifetimeValue\(state, customer, new Date\(\)\)/);
  // phase 3: CLV strings render via t() (English values pinned in urdu-auto-phase3.test.js)
  assert.match(app, /t\('prof_clv_heading'\)/);
  assert.match(app, /t\('prof_clv_revenue'\)/);
  assert.match(app, /t\('prof_clv_avg_revenue'\)/);
  assert.match(app, /t\('prof_clv_delay'\)/);
  assert.match(app, /t\('prof_clv_future_value'\)/);
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // the <p class="customer-lifetime-note"> (prof_clv_note) is deleted —
  // the estimate tile carries one concise subtitle instead.
  assert.doesNotMatch(app, /t\('prof_clv_note'\)/);
  assert.match(app, /customer-lifetime-subtitle/);
  assert.match(app, /t\('prof_clv_tenure_basis_none'\)/);
  assert.match(styles, /\.customer-lifetime-grid/);
});

test('current bill status and net due use only saved bill values and existing receipt/credit allocations', () => {
  const pending = present({ id:'synthetic-bill-1', month:'2026-09', dueAmount:1200, payments:[] });
  assert.equal(pending.billAmount, 1200);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.statusLabel, 'Pending');
  assert.equal(pending.balanceDueCents, 120000);
  assert.equal(pending.balanceDueLabel, 'PKR 1,200');

  const partial = present({ id:'synthetic-bill-2', month:'2026-09', dueAmount:1200, payments:[{ id:'synthetic-receipt-1', date:'2026-09-02', amount:300, method:'Cash' }] });
  assert.equal(partial.status, 'partial');
  assert.equal(partial.balanceDueCents, 90000);
  assert.equal(partial.balanceDueLabel, 'PKR 900');

  const paid = present({ id:'synthetic-bill-3', month:'2026-09', dueAmount:1200, payments:[{ id:'synthetic-receipt-2', date:'2026-09-02', amount:1200, method:'Cash' }] });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.statusLabel, 'Paid');
  assert.equal(paid.balanceDueCents, 0);
  assert.equal(paid.balanceDueLabel, 'PKR 0');
});

test('an absent bill is Not set even when a monthly selling price exists', () => {
  const absent = present(null);
  assert.equal(absent.billAmount, null);
  assert.equal(absent.billAmountLabel, 'Not set');
  assert.equal(absent.status, 'not-set');
  assert.equal(absent.statusLabel, 'Not set');
  assert.equal(absent.balanceDueCents, null);
  assert.equal(absent.balanceDueLabel, 'Not set');
});

test('help disclosures and profile tabs have accessible names, relationships, and keyboard support', () => {
  // Urdu phase 2 annotated this summary with data-i18n-aria-label (same
  // aria-label value, translated in Urdu mode); [^>]* allows that attribute
  // after aria-controls instead of pinning exact adjacency.
  assert.match(index, /<details class="help-tip[^\"]*"><summary class="help-icon" aria-label="Billing dashboard guidance" aria-controls="dashboardGuidance"[^>]*>/);
  assert.match(index, /id="dashboardGuidance" class="help-tip-content" role="tooltip"/);
  assert.match(index, /id="filterGuidance" class="help-tip-content" role="tooltip"/);
  for (const [tabId,panelId,label] of [
    ['profileTabBilling','profilePanelBilling','Billing'],
    ['profileTabInfo','profilePanelInfo','Info'],
    ['profileTabComplaints','profilePanelComplaints','Complaints'],
    ['profileTabBaqaya','profilePanelBaqaya','Baqaya']
  ]) {
    assert.match(index, new RegExp(`id="${tabId}"[^>]*role="tab"[^>]*aria-controls="${panelId}"`));
    assert.match(index, new RegExp(`id="${panelId}"[^>]*role="tabpanel"[^>]*aria-labelledby="${tabId}"`));
    assert.ok(index.includes(label));
  }
  assert.match(app, /event\.key === 'ArrowRight'/);
  assert.match(app, /event\.key === 'ArrowLeft'/);
  assert.match(app, /event\.key === 'Home'/);
  assert.match(app, /event\.key === 'End'/);
});

test('profile tabs mirror ArrowLeft/ArrowRight in RTL and keep Home/End first/last', () => {
  // Sharafat 78 — the keydown handler reads the document direction live
  // and swaps the arrow deltas under RTL; Home/End are NOT mirrored
  // (first/last in the logical tab order in both directions, per the
  // WAI-ARIA APG Tabs pattern). The flex row follows `dir`, so in Urdu
  // mode ArrowRight is visually the previous tab and ArrowLeft the next.
  const start = app.indexOf("$('.profile-tabs').addEventListener('keydown'");
  assert.ok(start >= 0, 'the profile-tabs keydown handler must exist');
  const bodyStart = app.indexOf('{', app.indexOf('event =>', start));
  let depth = 0; let end = -1;
  for (let i = bodyStart; i < app.length; i++) {
    if (app[i] === '{') depth++;
    else if (app[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  assert.ok(end > bodyStart, 'the keydown callback body must close');
  const body = app.slice(bodyStart, end + 1);
  assert.match(body, /const isRtl = document\.documentElement\.dir === 'rtl';/, 'the handler must read the document direction at keydown time');
  // ArrowRight moves +1 in LTR and −1 (names.length − 1) in RTL; ArrowLeft the reverse.
  assert.match(body, /if \(event\.key === 'ArrowRight'\) next = \(current \+ \(isRtl \? names\.length - 1 : 1\)\) % names\.length;/, 'ArrowRight must move forward in LTR and backward in RTL');
  assert.match(body, /else if \(event\.key === 'ArrowLeft'\) next = \(current \+ \(isRtl \? 1 : names\.length - 1\)\) % names\.length;/, 'ArrowLeft must move backward in LTR and forward in RTL');
  // Home/End are first/last in the logical order in BOTH directions — no isRtl on those lines.
  const homeLine = body.split('\n').find(line => line.includes("event.key === 'Home'"));
  const endLine = body.split('\n').find(line => line.includes("event.key === 'End'"));
  assert.ok(homeLine && homeLine.includes('next = 0') && !homeLine.includes('isRtl'), 'Home must stay the first tab in both directions');
  assert.ok(endLine && endLine.includes('next = names.length - 1') && !endLine.includes('isRtl'), 'End must stay the last tab in both directions');
  // The wrap still holds under RTL: ArrowRight on the first tab lands on
  // the last (current + names.length − 1) and ArrowLeft on the last wraps
  // to the first (current + 1) — the modulo math above covers both.
  assert.match(body, /activateProfileTab\(names\[next\], true\)/, 'arrows keep moving focus and activation together');
});

test('complaints tab mounts existing incident records and empty state without a new storage model', () => {
  assert.match(index, /id="incidentList" class="incident-list"/);
  assert.match(index, /id="incidentEmptyNote" class="incident-empty"/);
  assert.match(app, /complaints:\['\.incident-section:not\(\.uptime-section\)'\]/);
  assert.match(app, /addIncident\(state, selectedCustomerId, fields\)/);
  assert.match(app, /updateIncident\(state, selectedCustomerId, data\.get\('incidentId'\), fields\)/);
  assert.match(app, /deleteIncident\(state, customerId, incidentId\)/);
  assert.doesNotMatch(helper, /localStorage|STORAGE_KEY|incidents\s*=\s*\[\]/);
});

test('saved-phone shortcuts normalise a Pakistani mobile to +92 for WhatsApp and never guess a country code for anything else', () => {
  assert.equal(contactActionTargets(''), null);
  assert.equal(contactActionTargets('   '), null);
  assert.equal(contactActionTargets('extension only'), null);
  assert.deepEqual(contactActionTargets('+92 (300) 123-4567'), {
    tel:'tel:+923001234567',
    whatsapp:'https://wa.me/923001234567'
  });
  // Dues Recovery Overhaul: a saved 03xx Pakistani mobile normalises
  // to +92 for the WhatsApp link (the same rule the receipt share
  // already used) — calls still dial the saved local form, and a
  // number that is neither international nor a Pakistani mobile
  // still gets no WhatsApp link.
  assert.deepEqual(contactActionTargets('0300-1234567'), { tel:'tel:03001234567', whatsapp:'https://wa.me/923001234567' });
  assert.equal(contactActionTargets('0511234567').whatsapp, null);
  assert.equal(contactActionTargets('+92 300 123 4567 ext 9'), null);
  assert.equal(contactActionTargets('+9999999999999999').whatsapp, null);
  // Plan 511 — the Call/WhatsApp anchors moved from an inline template
  // into the shared contactShortcutActions helper (one stable order);
  // these pins assert the same wiring: the render builds its shortcuts
  // from the resolved targets, and both WhatsApp actions open in a new
  // tab while Call dials the resolved tel target.
  assert.match(app, /contactShortcutActions\(\{ phoneTargets, alternateTargets,/);
  assert.match(app, /<a class="secondary-button" href="\$\{escapeHtml\(action\.href\)\}"/);
  assert.match(app, /action\.kind === 'whatsapp' \|\| action\.kind === 'whatsapp-alternate' \? ' target="_blank" rel="noopener noreferrer"'/);
  assert.match(index, /Phone \/ WhatsApp number/);
});

test('global search preview shows exact partial and paid bill state and actual receipt entries', () => {
  const referenceDate = new Date(2026, 8, 29, 12);
  let state = createInitialState(['Synthetic Partial','Synthetic Paid']);
  state = saveBillMonth(state, 'seed-001', { month:'2026-09', dueAmount:'1200', status:'pending' }, referenceDate);
  state = addPayment(state, 'seed-001', '2026-09', { date:'2026-09-12', amount:'300', method:'Easypaisa' }, referenceDate);
  state = saveBillMonth(state, 'seed-002', { month:'2026-09', dueAmount:'800', status:'pending' }, referenceDate);
  state = addPayment(state, 'seed-002', '2026-09', { date:'2026-09-13', amount:'800', method:'JazzCash' }, referenceDate);

  const partial = buildGlobalLedgerSearch(state, 'Synthetic Partial', '2026-09');
  assert.equal(partial.length, 1);
  assert.equal(partial[0].billing.statusLabel, 'Partial');
  assert.equal(partial[0].billing.billAmountLabel, 'PKR 1,200');
  assert.equal(partial[0].billing.receivedAmountLabel, 'PKR 300');
  assert.equal(partial[0].billing.balanceDueLabel, 'PKR 900');
  assert.equal(partial[0].receipts[0].date, '2026-09-12');
  assert.equal(partial[0].receipts[0].method, 'Easypaisa');
  const paid = buildGlobalLedgerSearch(state, 'Paid', '2026-09');
  assert.deepEqual(paid.map(result => result.customer.id), ['seed-002']);
  assert.equal(paid[0].billing.statusLabel, 'Paid');
});

test('each actual profile-history receipt has one customer-bound draft action and a direct phone-field route when needed', () => {
  const start = app.indexOf('const payments = (bill?.payments ?? []).map(payment => {');
  const end = app.indexOf("    }).join('');", start);
  assert.ok(start >= 0 && end > start, 'profile payment row renderer is present');
  const paymentRenderer = app.slice(start, end);
  assert.equal((paymentRenderer.match(/receiptWhatsAppActionMarkup\(/g) ?? []).length, 1);
  assert.match(paymentRenderer, /customerId:customer\.id/);
  assert.match(paymentRenderer, /paymentId:payment\.id/);
  assert.match(app, /receiptWhatsAppActionMarkup\(customer,\s*\{\s*\.\.\.transaction/);
  assert.match(app, /billStatus:receiptBillStatus/);
  assert.match(app, /balanceDueCents:receiptData\?\.balanceDueCents/);
  assert.match(app, /function bindReceiptPhoneActions\(container\)/);
  assert.match(app, /bindReceiptPhoneActions\(historyContainer\)/);
  assert.match(app, /bindReceiptPhoneActions\(transactionList\)/);
  assert.match(app, /selectCustomer\(customerId\);[\s\S]*?profileEditMode = true;[\s\S]*?activateProfileTab\('info'\);[\s\S]*?phoneInput\.focus\(\)/);
  assert.match(app, /class="receipt-phone-help"/);
  assert.match(styles, /\.receipt-whatsapp-action,\.receipt-phone-help\{[^}]*min-height:44px/);
  assert.match(app, /class="receipt-network-note">Internet required to open WhatsApp\./);
  assert.match(app, /an internet connection is required to open WhatsApp/);
});

test('receipt draft safely encodes actual customer and payment fields', () => {
  const draft = createReceiptWhatsAppDraft('+92 (300) 123-4567', {
    customerName:"O'Brien & Sons\nsecond line",
    customerNumber:7,
    amount:1250,
    date:'2026-09-12',
    method:'Easypaisa',
    month:'2026-09'
  });
  assert.ok(draft);
  const url = new URL(draft.url);
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/923001234567');
  assert.equal(url.searchParams.get('text'), draft.message);
  assert.match(draft.url, /%0A/);
  assert.match(draft.url, /%26/);
  assert.match(draft.url, /%F0%9F/);
  for (const detail of ["O'Brien & Sons second line", 'Customer #: 7', 'Amount Received: PKR 1,250', 'Received date: Sep 12 2026', 'Method: Easypaisa', 'Billing Month: Sep 2026', 'Package date: Sep 1 2026 (renewal day: 1st of every month)']) assert.ok(draft.message.includes(detail));
  assert.doesNotMatch(draft.message, /\nsecond line|Other Customer|Other receipt/);
});

test('fully-paid draft exactly matches the approved receipt template and calculates the next fifth from bill month', () => {
  const receipt = {
    customerName:'Test Customer 03', customerNumber:3, amount:2000, date:'2026-10-05', method:'Cash', month:'2026-10',
    billStatus:'paid', billAmount:2000, balanceDueCents:0, billDueDate:'2026-10-05'
  };
  const original = JSON.stringify(receipt);
  const draft = createReceiptWhatsAppDraft('+92 300 123 4567', receipt);
  assert.equal(JSON.stringify(receipt), original, 'draft creation does not mutate the saved receipt context');
  assert.equal(draft.message, fullPaidTemplate);
  assert.doesNotMatch(draft.message, /automatically|scheduled|performed/i, 'the receipt states a package date, not an automatic renewal action');
  const url = new URL(draft.url);
  assert.equal(url.searchParams.get('text'), fullPaidTemplate);

  const yearBoundaryDraft = createReceiptWhatsAppDraft('+92 300 123 4567', {
    ...receipt, date:'2027-01-20', month:'2026-12', billDueDate:'2026-12-05'
  });
  assert.match(yearBoundaryDraft.message, /📅 Next Bill Due: Jan 5 2027/);
  assert.doesNotMatch(yearBoundaryDraft.message, /Feb 5 2027/);
});

test('partial receipt shows actual received amount, outstanding balance, saved due date and the 5th-day reminder', () => {
  const draft = createReceiptWhatsAppDraft('+92 300 123 4567', {
    customerName:'Synthetic Test Customer', customerNumber:1, amount:300, date:'2026-10-10', method:'Cash', month:'2026-10',
    billStatus:'partial', billAmount:1200, balanceDueCents:90000, billDueDate:'2026-10-05'
  });
  for (const detail of ['💰 Amount Received: PKR 300', '📅 Received date: Oct 10 2026', '📆 Billing Month: Oct 2026', '📦 Package date: Oct 1 2026 (renewal day: 1st of every month)', '🟠 Status: PARTIAL', '💵 Outstanding: PKR 900', '💳 Bill Amount: PKR 1,200', '📅 Current Bill Due: Oct 5 2026', '⚠️ Please pay by the 5th to avoid service interruption. thanks 🥰']) {
    assert.ok(draft.message.includes(detail), `partial receipt contains ${detail}`);
  }
  assert.doesNotMatch(draft.message, /Status: PAID|Outstanding: PKR 0|Next Bill Due:/);
  assert.doesNotMatch(draft.message, /possible after|after (?:Oct|Sep) 12/i);
  assert.doesNotMatch(draft.message, /automatically|scheduled|performed/i, 'a partial receipt does not claim a network-side renewal action');

  const contradictoryPaidDraft = createReceiptWhatsAppDraft('+92 300 123 4567', {
    customerName:'Synthetic Test Customer', customerNumber:1, amount:300, date:'2026-10-10', method:'Cash', month:'2026-10',
    billStatus:'paid', billAmount:1200, balanceDueCents:90000, billDueDate:'2026-10-05'
  });
  assert.doesNotMatch(contradictoryPaidDraft.message, /Status: PAID|Outstanding: PKR 0|Next Bill Due:/);
});

test('late receipt date remains distinct from the package date derived from the selected bill month', () => {
  const draft = createReceiptWhatsAppDraft('+92 300 123 4567', {
    customerName:'Synthetic Test Customer', customerNumber:1, amount:300, date:'2026-10-15', method:'Cash', month:'2026-09',
    billStatus:'partial', billAmount:1200, balanceDueCents:90000, billDueDate:'2026-09-05'
  });
  for (const detail of ['📅 Received date: Oct 15 2026', '📆 Billing Month: Sep 2026', '📦 Package date: Sep 1 2026 (renewal day: 1st of every month)', '📅 Current Bill Due: Sep 5 2026', '⚠️ Please pay by the 5th to avoid service interruption. thanks 🥰']) {
    assert.ok(draft.message.includes(detail), `late-payment receipt contains ${detail}`);
  }
  assert.doesNotMatch(draft.message, /possible after|after (?:Oct|Sep) 12/i);
  assert.doesNotMatch(draft.message, /automatically|scheduled|performed|Package date: Oct 1 2026/i);
});

test('receipt action uses the selected customer phone/name/number and rejects a cross-customer receipt', () => {
  const customer = { id:'synthetic-owner-3', name:'Test Customer 03', customerNumber:3, phone:'+92 300 123 4567' };
  const receipt = {
    customerId:'synthetic-owner-3', paymentId:'synthetic-payment-3', customerPhone:'+1 202 555 0199',
    customerName:'Wrong Customer', customerNumber:99, amount:2000, date:'2026-10-05', method:'Cash', month:'2026-10', paidBy:'Tanveer',
    billStatus:'paid', billAmount:2000, balanceDueCents:0
  };
  const action = resolveReceiptWhatsAppAction(customer, receipt);
  assert.equal(action.type, 'draft');
  const url = new URL(action.draft.url);
  assert.equal(url.pathname, '/923001234567', 'the target comes only from the owning profile');
  // Polish #12: the Area line now sits between Customer # and Paid by, so
  // the payer insertion anchors on the Area line, not on the old blank line.
  const expectedWithPayer = fullPaidTemplate.replace('📍 Area: Not recorded\n\n', '📍 Area: Not recorded\nPaid by: Tanveer\n\n');
  assert.equal(action.draft.message, expectedWithPayer);
  assert.doesNotMatch(action.draft.message, /Wrong Customer|Customer #: 99|202 555 0199/);

  const mismatch = resolveReceiptWhatsAppAction(customer, { ...receipt, customerId:'synthetic-other-owner' });
  assert.deepEqual(mismatch, { type:'unavailable', reason:'customer-mismatch' });
});

test('missing or invalid saved phone returns a profile-field route instead of targeting another customer', () => {
  const receipt = { customerId:'synthetic-owner', amount:10, date:'2026-09-12', method:'Cash', month:'2026-09', customerNumber:1 };
  const missing = resolveReceiptWhatsAppAction({ id:'synthetic-owner', name:'Synthetic Customer', customerNumber:1, phone:'' }, receipt);
  assert.deepEqual(missing, { type:'phone-required', hasSavedPhone:false });
  for (const phone of ['not-a-number', '+92 300 123 4567 ext 9']) {
    const action = resolveReceiptWhatsAppAction({ id:'synthetic-owner', name:'Synthetic Customer', customerNumber:1, phone }, receipt);
    assert.deepEqual(action, { type:'phone-required', hasSavedPhone:true });
  }
  // Dues Recovery Overhaul: a saved 03xx number is a usable WhatsApp
  // number now (normalised to +92), so it drafts instead of asking
  // for a phone; only a genuinely unusable number still routes to
  // the phone field.
  const local = resolveReceiptWhatsAppAction({ id:'synthetic-owner', name:'Synthetic Customer', customerNumber:1, phone:'0300-1234567' }, receipt);
  assert.equal(local.type, 'draft');
  assert.match(local.draft.url, /^https:\/\/wa\.me\/923001234567\?text=/);
  assert.ok(createReceiptWhatsAppDraft('0300-1234567', { ...receipt, customerName:'Synthetic Customer' }));
  assert.equal(createReceiptWhatsAppDraft('not-a-number', { ...receipt, customerName:'Synthetic Customer' }), null);
  assert.match(app, /data-edit-receipt-phone=/);
  assert.match(app, /function editCustomerPhoneFromReceipt\(customerId\)/);
  assert.match(app, /activateProfileTab\('info'\)/);
});

test('drafts reject invalid receipt fields and never auto-send or call a WhatsApp API', () => {
  const receipt = { customerName:'Synthetic Customer', customerNumber:1, amount:10, date:'2026-09-12', method:'Cash', month:'2026-09' };
  assert.equal(createReceiptWhatsAppDraft('+92 300 123 4567', { ...receipt, date:'2026-02-30' }), null);
  assert.equal(createReceiptWhatsAppDraft('+92 300 123 4567', { ...receipt, amount:0 }), null);
  assert.equal(createReceiptWhatsAppDraft('+92 300 123 4567', { ...receipt, customerNumber:null }), null);
  assert.equal(createReceiptWhatsAppDraft('+92 300 123 4567', { ...receipt, method:'Unknown' }), null);
  assert.match(app, /href="\$\{escapeHtml\(action\.draft\.url\)\}" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(app, /fetch\([^)]*wa\.me|window\.open\([^)]*wa\.me|sendText|autoSend/i);
});

test('transaction receipt drafts retain saved partial status, balance, payer and due date', () => {
  const referenceDate = new Date('2026-10-10T00:00:00.000Z');
  let state = createInitialState(['Synthetic Receipt QA']);
  state = saveBillMonth(state, 'seed-001', { month:'2026-10', dueAmount:'1200', dueDate:'2026-10-05', status:'pending' }, referenceDate);
  state = addPayment(state, 'seed-001', '2026-10', { date:'2026-10-10', amount:'300', method:'Easypaisa', paidBy:'Tanveer' }, referenceDate);
  const [row] = listTransactions(state, {}, referenceDate);
  assert.equal(row.status, 'partial');
  assert.equal(row.billAmount, 1200);
  assert.equal(row.balanceDueCents, 90000);
  assert.equal(row.billDueDate, '2026-10-05');
  assert.equal(row.paidBy, 'Tanveer');
  const customer = { ...state.customers[0], phone:'+92 300 123 4567' };
  const action = resolveReceiptWhatsAppAction(customer, row);
  assert.equal(action.type, 'draft');
  assert.match(action.draft.message, /Paid by: Tanveer/);
  assert.match(action.draft.message, /Status: PARTIAL/);
  assert.match(action.draft.message, /Outstanding: PKR 900/);
  assert.match(action.draft.message, /Current Bill Due: Oct 5 2026/);
  assert.doesNotMatch(action.draft.message, /Status: PAID|Next Bill Due:/);
});

test('new-payment and correction forms expose an optional, non-autofilled payer field', () => {
  assert.match(app, /for="date-\$\{month\}">\$\{t\('prof_hist_pay_date_label'\)\} <span class="required-star" aria-hidden="true">\*<\/span><\/label><input id="date-\$\{month\}"[^>]*name="date" type="date" max="\$\{localDate\(\)\}"/); // phase 3: payment date label renders via t(); G11-T2: required star after the label
  assert.match(app, /for="edit-date-\$\{escapeHtml\(payment\.id\)\}">Payment date <span class="required-star" aria-hidden="true">\*<\/span><\/label><input id="edit-date-\$\{escapeHtml\(payment\.id\)\}"[^>]*name="date" type="date" max="\$\{localDate\(\)\}"/); // G11-T2: required star after the label
  assert.match(app, /t\('prof_paid_by_label'\)/); // phase 3: payer label renders via t()
  assert.match(app, /autocomplete="off"/);
  assert.match(app, /paidBy:data\.get\('paidBy'\)/);
  assert.match(app, /paidBy:payment\.paidBy/);
  assert.match(app, /receiptWhatsAppActionMarkup\(customer,\s*\{\s*\.\.\.transaction/);
  assert.match(app, /correctPayment\(state,[^\n]*paidBy:data\.get\('paidBy'\)/);
  assert.match(app, /function paymentPayerMarkup\(payment\)/);
  assert.match(app, /Paid by: \$\{escapeHtml\(paidBy\)\}/);
});


test('customer profile uses an identity-first card with separate manual service and billing states', () => {
  const cardStart = index.indexOf('<section class="customer-profile-card"');
  const cardEnd = index.indexOf('</section>', cardStart);
  assert.ok(cardStart >= 0 && cardEnd > cardStart, 'profile summary card wraps its identity and current bill');
  const card = index.slice(cardStart, cardEnd);
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES the
  // Profile Info-tab redesign (user decision 2026-11-22): Delete is
  // back in the header action group as static markup beside Archive,
  // not a row rendered by app.js into #customerProfileView. Edit stays
  // in the header action group; Profile redesign D6 REMOVES + New
  // customer from the header, so the card test pins the remaining
  // buttons here.
  for (const id of ['detailCustomerNumber','detailName','profileServiceStatusBadge','archiveStateBadge','currentBillPaymentShortcut','editProfileButton','archiveCustomerButton','unarchiveCustomerButton','deleteCustomerButton','customerCurrentBillSummary']) {
    assert.ok(card.includes(`id="${id}"`), `${id} remains inside the profile card`);
  }
  assert.ok(index.includes('id="deleteCustomerButton"'), 'Delete is static markup in the header action group');
  assert.ok(!app.includes('id="deleteCustomerButton"'), 'app.js renders no Delete button');
  assert.ok(!card.includes('id="profileAvatar"'), 'profile avatar is gone from the profile card');
  assert.ok(!index.includes('id="profileAvatar"'), 'no profileAvatar anywhere in the page');
  assert.ok(!app.includes("$('#profileAvatar')"), 'renderDetail no longer touches profileAvatar');
  assert.match(index, /class="customer-profile-card" aria-label="Customer profile card"/);
  assert.match(index, /class="profile-action-group" role="group" data-i18n-aria-label="prof_actions_aria" aria-label="Customer quick actions"/); // phase 3: group label keyed for Urdu
  // Plan 510: the static service badge reads "Not chosen", not "Not set"
  // — "Not set" read as if the service itself were unset.
  assert.match(index, /id="profileServiceStatusBadge"[^>]*Manual service status: Not chosen; not monitored/);
  assert.ok(index.indexOf('id="customerCurrentBillSummary"') < index.indexOf('id="profileTabBilling"'), 'current-bill summary precedes the section tabs');
  assert.match(app, /profileServiceStatusBadge'[\s\S]*?profile-service-status-\$\{derivedServiceState\.modifier\}/); // profile redesign: the badge class follows the DERIVED state, not the stored status
  assert.match(app, /t\('prof_service_badge_derived_aria'/); // profile redesign: service badge aria renders the derived-state key via t()
  assert.match(styles, /\.profile-action-group>button\{min-height:44px/);
  assert.match(styles, /\.profile-action-group \.current-payment-shortcut\{min-height:48px/);
  assert.match(styles, /@media\(max-width:800px\)\{\.profile-action-group\{/);
  assert.match(styles, /@media\(max-width:620px\)\{\.detail-head\{margin-bottom:0\}/);
  assert.ok(styles.includes('.profile-tab-button:focus-visible,.profile-action-group button:focus-visible,.back-button:focus-visible{outline:3px solid'), 'profile tabs and quick actions retain a visible keyboard focus ring');
});

test('follow-up center drafts all four customer-bound WhatsApp templates for review only', () => {
  const customer = { name:'Synthetic Customer\nInjected text' };
  const details = { outstanding:2500, previousBalance:1000, dueDate:'2026-10-05', packageName:'5 Mbps' };
  for (const [template,phrase] of [['friendly','friendly reminder'],['overdue','overdue'],['final','Final reminder'],['payment-confirmation','payment of PKR 500']]) {
    const draft=createWhatsAppFollowupDraft('+92 300 123 4567',customer,{...details,paymentAmount:500,paymentDate:'2026-10-07'},template);
    assert.ok(draft,`${template} draft is available for an explicitly international number`);
    assert.ok(draft.message.includes(phrase));
    assert.match(draft.message,/balance: PKR 2,500|balance of PKR 2,500/);
    assert.match(draft.message,/Previous balance: PKR 1,000/);
    assert.match(draft.message,/Due date: Oct 5 2026/);
    assert.match(draft.message,/Package: 5 Mbps/);
    assert.match(draft.message,/Synthetic Customer Injected text,/);
    assert.doesNotMatch(draft.message,/Synthetic Customer\nInjected text/);
    const url=new URL(draft.url);
    assert.equal(url.origin,'https://wa.me');
    assert.equal(url.searchParams.get('text'),draft.message);
  }
  // Dues Recovery Overhaul: a saved 03xx number drafts now (it
  // normalises to +92); only an unknown template or a confirmation
  // without a real payment still returns null.
  const localDraft=createWhatsAppFollowupDraft('0300-1234567',customer,details,'friendly');
  assert.ok(localDraft,'a saved 03xx number drafts after normalisation');
  assert.match(localDraft.url,/^https:\/\/wa\.me\/923001234567\?text=/);
  assert.equal(createWhatsAppFollowupDraft('+92 300 123 4567',customer,details,'unknown'),null);
  assert.equal(createWhatsAppFollowupDraft('+92 300 123 4567',customer,details,'payment-confirmation'),null,'confirmation requires a real saved payment amount and date');
  assert.match(ownerUi,/recovery_send_whatsapp/);
  assert.match(ownerUi,/data-recovery-template/);
  assert.doesNotMatch(ownerUi,/fetch\s*\(|sendBeacon|window\.open\s*\(|sendText|autoSend/i);
});

test('Sharafat 77: renderDetail skips value writes for fields the operator has changed, and still refreshes the view', () => {
  // While the edit form is open, a re-render (a new payment arriving,
  // a ticket event, a toast) must not clobber what the operator has
  // typed. renderDetail computes the dirty set ONCE, after the
  // no-customer return, and only while editing — the Plan 499/500
  // dirty tracking already imported at app.js:53.
  const start = app.indexOf('function renderDetail() {');
  const end = app.indexOf('  renderProfileShareDraft();\n}', start);
  assert.ok(start >= 0 && end > start, 'renderDetail is present');
  const body = app.slice(start, end);
  const bodyLines = body.split('\n');
  assert.ok(body.indexOf('const dirtyFormKeys') > body.indexOf('if (!customer) return;'), 'dirty set is computed after the no-customer return');
  assert.match(
    body,
    /const dirtyFormKeys = profileEditMode\s*\? new Set\(dirtyProfileFieldKeys\(customer, profileFieldControls\(\), profileCancelOpenValues\)\)\s*: new Set\(\);/,
    'dirty set is computed only while editing, empty in view mode',
  );
  assert.equal(
    body.split('dirtyProfileFieldKeys(customer, profileFieldControls(), profileCancelOpenValues)').length - 1,
    1,
    'the dirty set is computed exactly once per render',
  );
  // Every one of the 70 mapped fields is dirty-guarded at its write:
  // the guard sits on the write line itself, so a re-render mid-edit
  // never clobbers typed input. The two select rebuilds have two
  // guarded lines each (options + selected value).
  const selectWriteNeedles = {
    upstreamCustomerId: ['upstreamSelect.innerHTML', 'upstreamSelect.value'],
    fiberZone: ['fiberZoneSelect.innerHTML', 'fiberZoneSelect.value'],
  };
  for (const [inputId, key] of Object.entries(PROFILE_FIELD_SAVE_MAP)) {
    const needles = selectWriteNeedles[key] ?? [`$('#${inputId}').value`, `$('#${inputId}').checked`];
    const idxs = needles
      .map((needle) => bodyLines.findIndex((line) => line.includes(needle)))
      .filter((i) => i !== -1);
    assert.equal(idxs.length, selectWriteNeedles[key] ? 2 : 1, `${inputId} must have its write(s) in renderDetail`);
    for (const idx of idxs) {
      const window = bodyLines.slice(Math.max(0, idx - 3), idx + 1).join('\n');
      assert.ok(window.includes(`dirtyFormKeys.has('${key}')`), `${inputId} write must be dirty-guarded for '${key}'`);
    }
  }
  // The staff-name field is reset to blank on every render — that
  // blanking is itself guarded, so a typed name survives a re-render.
  assert.match(body, /if \(!dirtyFormKeys\.has\('packageChangeStaffName'\)\) \$\('#packageChangeStaffNameInput'\)\.value = '';/);
  // View-only writes still refresh unguarded: the header name and the
  // tab counts are not form input.
  const nameIdx = bodyLines.findIndex((line) => line.includes('detailNameEl.textContent = shownName'));
  assert.notEqual(nameIdx, -1, 'header name write must exist');
  assert.equal(bodyLines.slice(Math.max(0, nameIdx - 3), nameIdx + 1).join('\n').includes('dirtyFormKeys'), false, 'header name must refresh unguarded');
  const countsIdx = bodyLines.findIndex((line) => line.includes('updateProfileTabCounts(customer)'));
  assert.notEqual(countsIdx, -1, 'tab counts refresh must exist');
  assert.equal(bodyLines.slice(Math.max(0, countsIdx - 3), countsIdx + 1).join('\n').includes('dirtyFormKeys'), false, 'tab counts must refresh unguarded');
  // The complaints-changed handler still re-renders the profile, and
  // save / cancel still clear edit mode before re-rendering.
  assert.match(app, /const handleRegisterComplaintsChanged = \(\) => \{[\s\S]*?renderDetail\(\);/);
  assert.match(app, /cancelProfileEditButton'\)\.addEventListener\('click', async \(\) => \{[\s\S]*?profileEditMode = false; renderDetail\(\);/);
  assert.match(app, /profileEditMode = false;\s*save\(\); renderDetail\(\)/);
});
