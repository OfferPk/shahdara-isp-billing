// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G42i: short white literal rides the neutral token; pins assert token spelling, same value.
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Customers Cards Compact (user request 2026-11-14, item B — PILL
// EVERYTHING + NO EMPTY SPACE): compact cards for the Customers list —
// TOP header row ([#N] badge + Bold Name + status pill + Paid/Due pill
// or Clear-dues), a conditional badge strip, pill rows (Father/ref +
// mohalla · package; Lifetime + tenure; Health), the Outstanding row
// only when owed, and the card ENDS at the action row
// [Call] | [Collect] | [Full Profile →] (Collect flex:1).
//
// ROUND 2 (user request 2026-11-17 — ultra-compact): the Father/ref +
// mohalla pills become ONE muted text line; the ＋ Additional button
// becomes a 24px micro-pill on the health row (which moves OUT of the
// outer <button> into .customer-card-rows, D2a); the Health pill
// colours by CATEGORY (Risk → amber, Critical → rose, D3a/D4); the
// action bar tightens to 36px with a "Profile" button (IdCard icon,
// D6). The health row is the ONE space-between row on the card — a
// deliberate B2 reversal (parent D2), scoped to the --spread modifier;
// the base pill rows stay flex-start.
//
// REMOVED with the old card: the `Customer N` pill, the wide grey
// input-box name style, the two stat boxes, the Payment + Health label
// rows, the open-hint button, and the health-reasons <details> — the
// reasons live in the profile's Billing tab only (B2). Pill rows sit
// flex-start (adjacent), NEVER space-between — a trailing tail is NOT
// a dead band, pills are never stretched to fill the row.
//
// Fixtures are generic placeholders only ("Customer A", pattern-fake
// phone 03012345678 family) — no real customer data from any screenshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  addManualBaqayaEntry,
  calculatePaymentAllocations,
  addPayment,
  saveBillMonth
} from '../core.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import { TRANSLATIONS } from '../nav-language.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const components = read('components.css');
const dark = read('dark-contrast.css');

const cardStart = app.indexOf('function customerCardMarkup(');
assert.ok(cardStart > -1, 'customerCardMarkup exists');
const cardEnd = app.indexOf('\n}\n', cardStart);
const card = app.slice(cardStart, cardEnd);

const REF = new Date('2026-10-15T10:00:00Z');
const MONTH = '2026-10';

function baseCustomer(overrides = {}) {
  return {
    id: 'cust-1',
    customerNumber: 101,
    name: 'Customer A',
    phone: '03012345678',
    area: 'Test Area',
    archived: false,
    isFreeConnection: false,
    monthlyPriceSchedule: [],
    relocationLog: [],
    pauseSkippedMonths: [],
    bills: [],
    incidents: [],
    installmentPlans: [],
    ...overrides
  };
}

function stateWithBill({ paid = false } = {}) {
  let state = { version: 1, nextCustomerNumber: 102, customers: [baseCustomer()] };
  state = saveBillMonth(state, 'cust-1', { month: MONTH, dueAmount: 3000, status: 'pending' }, REF);
  if (paid) state = addPayment(state, 'cust-1', MONTH, { date: '2026-10-05', amount: 3000, method: 'Cash' }, REF);
  return state;
}

// ---------- TOP: compact header ----------

test('cards: header comes before badge strip before pill rows before actions — and the card ENDS at the action row', () => {
  const badgeAt = card.indexOf('customer-service-badge');
  const stripAt = card.indexOf('customer-card-badge-strip');
  const pillRowAt = card.indexOf('customer-card-pill-row');
  const healthAt = card.indexOf('customer-card-health-pill');
  const rowsAt = card.indexOf('customer-card-rows');
  const actionsAt = card.indexOf('customer-card-actions');
  assert.ok(badgeAt > -1 && stripAt > badgeAt, 'service badge (header) before the badge strip');
  assert.ok(pillRowAt > stripAt, 'pill rows after the badge strip');
  // Round 2 (D2a): the health pill moved OUT of the outer <button>
  // into .customer-card-rows — so it now sits AFTER the rows div
  // opens, before the Outstanding row and the actions.
  assert.ok(healthAt > rowsAt, 'health pill lives inside the rows div');
  assert.ok(healthAt > pillRowAt, 'health pill after the other pill rows');
  assert.ok(actionsAt > rowsAt, 'action row after the rows — the card ends here');
  assert.ok(card.indexOf('customer-card-actions', actionsAt + 1) === -1, 'one action row only');
  // The old card's blocks are all gone — nothing may render after the
  // action row, and the deleted elements must not appear anywhere.
  for (const gone of ['customer-card-stats', 'customer-card-open-hint', 'customer-health-reasons', 'customer-name-pill', 'customer-card-subline', 'customer-card-health-value']) {
    assert.ok(!card.includes(gone), `deleted element is gone from the card: ${gone}`);
  }
  assert.ok(!card.includes("t('cust_card_customer_number'"), 'Customer N key is gone from the card');
  assert.ok(!card.includes("t('cust_card_row_payment'"), 'Payment row label is gone from the card');
  assert.ok(!card.includes("t('cust_card_row_health'"), 'Health score row label is gone from the card');
});

test('cards: service status rides the meta line as the bare word, with the full status in its aria-label', () => {
  // Phase 1: the service badge leaves the heading (its width was the
  // heading's hog — the name truncated to 0px at 320px) and rides the
  // meta line as a plain status segment. The bare word + the full
  // status aria-label are preserved; only the location and the badge
  // chrome change. The status is a bare span, NOT
  // .customer-service-badge: the dark-theme !important badge
  // backgrounds would survive any contextual strip.
  assert.ok(!card.includes('customer-service-${serviceStatus}'), 'the heading badge is gone from the card');
  assert.ok(card.includes('customer-card-meta-status'), 'the status rides the meta line as a plain segment');
  assert.ok(card.includes("aria-label=\"${escapeHtml(serviceAria)}\""), 'the status segment carries the full-status aria-label');
  assert.ok(!card.includes('customer-manual-state'), 'the old 92px "Service status: …" pill is gone from the card');
  assert.ok(card.includes("const serviceStatus = ['active', 'offline', 'not-set'].includes(customer.serviceStatus) ? customer.serviceStatus : 'not-set'"), 'unknown/missing status falls back to not-set, never an undefined class');
});

test('cards: header is [#N] badge + Bold Name + status pill + billing pill, badges in a strip below', () => {
  // The Customer N pill is retired (D-B1/B2): the [#N] badge keeps the
  // ID-pill rotation, the name is bold plain text (no pill, no grey
  // input-box look), and the status + billing pills sit at the right.
  assert.ok(card.includes('customer-id-pill'), 'header keeps the [#N] badge with the ID-pill rotation');
  assert.ok(card.includes('customer-card-name'), 'name is a plain bold element, not a pill');
  assert.ok(card.includes('dir="auto"'), 'name carries dir="auto" for Urdu names');
  assert.equal(TRANSLATIONS.en.cust_card_customer_number, undefined, 'Customer N key deleted from the English dict');
  assert.equal(TRANSLATIONS.ur.cust_card_customer_number, undefined, 'Customer N key deleted from the Urdu dict');
  // Number-line badges (FREE, prepaid, suspension, loyalty, same-name,
  // archived, manual-baqaya) live in the conditional strip under the
  // header — the strip renders nothing when there is no badge (R1).
  assert.ok(card.includes('badgeStripInner'), 'badge strip is built from the number-line badges');
  assert.ok(card.includes('badgeStripInner.trim() ?'), 'strip renders only when a badge exists');
  for (const kept of ['cust_card_archived', 'free-connection-badge', 'prepaidUntilBadgeHtml', 'suspensionShieldBadgeHtml', 'loyaltyBadgeHtml', 'sameNameBadgeHtml', 'manualBaqayaCardBadgeMarkup']) {
    assert.ok(card.includes(kept), `number-line badge preserved in the strip: ${kept}`);
  }
  // Round 2: the known-as name is a segment of the ONE muted text
  // line under the header, not a pill. The label key is chosen by a
  // ternary (father field vs nickname), so the card carries the bare
  // key strings, not a t('…') call. D9: 'cust_card_father_ref_short'
  // ('Father / Ref') is DELETED — the line says 'Ref:' now, via the
  // new 'cust_card_ref_short' key; 'cust_card_alias_short' ('AKA')
  // is kept for the nickname case.
  assert.ok(card.includes('knownAsNameFor(customer)'), 'known-as name comes from knownAsNameFor');
  assert.ok(card.includes("'cust_card_ref_short'"), 'muted line uses the Ref short label');
  assert.ok(card.includes("'cust_card_alias_short'"), 'muted line uses the alias short label');
  assert.equal(TRANSLATIONS.en.cust_card_ref_short, 'Ref');
  assert.equal(TRANSLATIONS.en.cust_card_alias_short, 'AKA');
  assert.equal(TRANSLATIONS.en.cust_card_father_ref_short, undefined, 'Father/Ref key deleted from the English dict (Round 2 D9)');
  assert.equal(TRANSLATIONS.ur.cust_card_father_ref_short, undefined, 'Father/Ref key deleted from the Urdu dict (Round 2 D9)');
  assert.match(TRANSLATIONS.ur.cust_card_ref_short, /[\u0600-\u06FF]/, 'Urdu Ref label carries Urdu script');
  assert.match(TRANSLATIONS.ur.cust_card_alias_short, /[\u0600-\u06FF]/, 'Urdu alias label carries Urdu script');
});

test('cards: muted line is Father/ref + Mohalla · package in one line, mohalla in Title Case', () => {
  // Round 2: the two meta-pills become ONE muted text line
  // (customer-card-meta-line) — `Charyaa • 3Mbps/100GB • Ref: …` (Customers List Cards polish: colour-coded chips now, same segments, no ' • ' join).
  assert.ok(card.includes('customer-card-meta-line'), 'muted-line class exists');
  assert.ok(!card.includes('customer-card-meta-pill'), 'meta-pill class is gone from the card');
  // Batch29 Customers: card mohalla shared customerAreaDisplayText
  // se aata hai (mohalla -> area -> zone, placeholder/non-string
  // bahar) aur label resolveAreaFilter se — purani seedhi chain
  // placeholder 'unknown' ko asal mohalla dikha deti thi.
  assert.ok(card.includes('const mohallaRaw = customerAreaDisplayText(customer);'), 'mohalla falls back to zone via shared display helper');
  assert.ok(card.includes('resolveAreaFilter(mohallaRaw)?.label'), 'mohalla casing comes from resolveAreaFilter().label (Title Case, not the ALL-CAPS recovery labels)');
  assert.ok(card.includes("customer.packageSpeed || t('cust_card_package_not_set')"), 'package fallback stays exactly "Package not set"');
});

// ---------- MIDDLE: condensed pills ----------

test('cards: Lifetime + tenure are TWO condensed pills in one row', () => {
  assert.ok(card.includes('customer-card-lifetime-pill'), 'lifetime pill exists');
  assert.ok(card.includes('customer-card-tenure-pill'), 'tenure pill exists');
  assert.ok(card.includes("t('cust_card_lifetime_label'"), 'lifetime pill label exists');
  assert.equal(TRANSLATIONS.en.cust_card_lifetime_label, 'Lifetime');
  assert.match(TRANSLATIONS.ur.cust_card_lifetime_label, /[\u0600-\u06FF]/, 'Urdu lifetime label carries Urdu script');
  assert.ok(card.includes("t('cust_card_no_receipts'"), 'zero-receipts lifetime text stays');
  // The count is a bare (N) after the value — `Lifetime: <value> (N)` —
  // so the old '{count} recorded receipts' key has no user left and
  // was deleted with the stat boxes.
  assert.ok(card.includes('(${receipts.receiptCount})'), 'receipts count rides bare in the lifetime pill');
  assert.equal(TRANSLATIONS.en.cust_card_recorded_receipts, undefined, 'recorded-receipts key deleted from the English dict');
  assert.equal(TRANSLATIONS.ur.cust_card_recorded_receipts, undefined, 'recorded-receipts key deleted from the Urdu dict');
  assert.ok(card.includes("t('cust_card_tenure_months_short'"), 'tenure months label exists');
  // Customers List Cards polish (D8): the tenure is just "N mos" — the
  // "(Mon 'YY)" suffix leaves the card; the months key stays for the
  // "N mos" text.
  assert.ok(!card.includes("t('cust_card_tenure_since_short'"), 'tenure since label is gone from the card');
  assert.equal(TRANSLATIONS.en.cust_card_tenure_months_short, '{n} mos');
  assert.equal(TRANSLATIONS.en.cust_card_tenure_since_short, undefined, 'tenure since key deleted from the English dict (Round 2 D9)');
  assert.equal(TRANSLATIONS.ur.cust_card_tenure_since_short, undefined, 'tenure since key deleted from the Urdu dict (Round 2 D9)');
  assert.match(TRANSLATIONS.ur.cust_card_tenure_months_short, /[\u0600-\u06FF]/, 'Urdu tenure months label carries Urdu script');
  // The old stat-box keys are deleted with the boxes.
  assert.equal(TRANSLATIONS.en.cust_card_actually_received_lifetime, undefined, 'lifetime stat-box key deleted from the English dict');
  assert.equal(TRANSLATIONS.ur.cust_card_actually_received_lifetime, undefined, 'lifetime stat-box key deleted from the Urdu dict');
});

// ---------- BOTTOM: header billing pill + Outstanding row ----------

test('cards: header pill says Due for the pending state, card-only — the Payment row is gone', () => {
  assert.ok(card.includes("pending: 'cust_bill_due'"), 'card CUST_BILL_WORDS maps pending to the Due key');
  assert.equal(TRANSLATIONS.en.cust_bill_due, 'Due');
  assert.match(TRANSLATIONS.ur.cust_bill_due, /[\u0600-\u06FF]/, 'Urdu Due carries Urdu script');
  // The shared Pending word is untouched — reports, filters and the
  // profile keep saying Pending.
  assert.equal(TRANSLATIONS.en.cust_bill_pending, 'Pending');
  // D-B1: the Payment label is DROPPED — the header pill IS the payment
  // state. The Clear-dues button moves into the header pill's seat.
  assert.equal(TRANSLATIONS.en.cust_card_row_payment, undefined, 'Payment row key deleted from the English dict');
  assert.equal(TRANSLATIONS.ur.cust_card_row_payment, undefined, 'Payment row key deleted from the Urdu dict');
  assert.ok(card.includes('customer-card-clear-dues'), 'Clear-dues sits in the header pill seat');
  assert.ok(card.includes('data-clear-dues-card'), 'Clear-dues keeps its card gate');
  // Display-only: no inline-edit hook on the card any more.
  assert.ok(!card.includes('data-inline-bill-edit'), 'billing badge is display-only on the card (edit lives in the profile)');
  assert.ok(!card.includes('cust_card_bill_badge_aria'), 'no edit-action aria-label on the display pill');
});

test('cards: outstanding row is gated on total > 0, with the baqaya breakdown as its sub-line', () => {
  assert.ok(card.includes('outstanding.totalCents > 0'), 'Outstanding row renders only when something is owed');
  assert.ok(card.includes("t('cust_card_row_outstanding')"), 'Outstanding row label exists');
  assert.equal(TRANSLATIONS.en.cust_card_row_outstanding, 'Outstanding');
  assert.match(TRANSLATIONS.ur.cust_card_row_outstanding, /[\u0600-\u06FF]/, 'Urdu Outstanding label carries Urdu script');
  assert.ok(card.includes("t('addpend_breakdown'"), 'baqaya breakdown uses the existing addpend_breakdown key');
  // The gate reads totalOutstandingFigures (bills + baqaya, the same
  // figure the profile shows) — pin the helper with fixtures:
  // bill dues only -> owed; baqaya only -> owed; neither -> nothing.
  const billOnly = stateWithBill();
  assert.equal(totalOutstandingFigures(billOnly.customers[0], calculatePaymentAllocations(billOnly)).total, 3000);
  const baqayaOnly = addManualBaqayaEntry(stateWithBill({ paid: true }), 'cust-1', { amount: 1500, date: '2026-09-10', note: 'Last month balance' }, REF);
  assert.equal(totalOutstandingFigures(baqayaOnly.customers[0], calculatePaymentAllocations(baqayaOnly)).total, 1500);
  const paidUp = stateWithBill({ paid: true });
  assert.equal(totalOutstandingFigures(paidUp.customers[0], calculatePaymentAllocations(paidUp)).total, 0);
});

test('cards: health is ONE pill, reasons are deleted from the card but live in the profile', () => {
  // D-B2: `NN/100 · Good` (Customers List Cards polish: the "Health: " prefix drops; null score still "Health: New") — one pill, score band coloured; the
  // no-score case is a neutral meta-pill, never red. Round 2 (D3a):
  // the pill ALSO carries a CATEGORY class (.health-risk /
  // .health-critical) so the colour follows the word — the band class
  // stays alongside, additive, helper untouched.
  assert.ok(card.includes('customer-card-health-pill'), 'health pill exists');
  assert.ok(card.includes('healthPillText'), 'health pill text is built once');
  assert.ok(card.includes("t('cust_card_health')"), 'health pill label uses the Health key');
  assert.ok(card.includes('healthBandClass'), 'health pill carries the score-band class');
  assert.ok(card.includes('healthCatClass'), 'health pill carries the category class (Round 2 D3a)');
  assert.equal(TRANSLATIONS.en.cust_card_row_health, undefined, 'Health score row key deleted from the English dict');
  assert.equal(TRANSLATIONS.ur.cust_card_row_health, undefined, 'Health score row key deleted from the Urdu dict');
  // B2: the reasons <details> is DELETED from the card entirely — the
  // helper, the constant, the import, the CSS and the dark rule go with
  // it. The profile needs no change: it already renders the same
  // reasons in its Billing tab (profileReceiptSummaryMarkup).
  assert.ok(!card.includes('<details class="customer-health-reasons">'), 'health reasons expandable is gone from the card');
  assert.ok(!card.includes('healthReasons'), 'healthReasons variable is gone from the card');
  assert.ok(!card.includes('customerHealthReasonPillClass'), 'reason-pill helper is gone from the card');
  assert.ok(!app.includes('customerHealthReasonPillClass'), 'reason-pill helper import is gone from app.js');
  assert.ok(!styles.includes('.customer-health-reasons'), 'reasons rule is gone from styles.css');
  assert.ok(!styles.includes('.customer-health-reason-pill'), 'reason-pill rules are gone from styles.css');
  assert.ok(!dark.includes('.customer-health-reasons'), 'reasons rule is gone from dark-contrast.css');
  assert.ok(app.includes('(health?.reasons ?? []).map'), 'the profile still renders the health reasons (Billing tab)');
});

// ---------- What must NOT be on the card ----------

test('cards: no service-status control and no live-session line on the card', () => {
  assert.ok(!card.includes('data-set-service'), 'no service-status control on the card (it lives in the profile edit form)');
  assert.ok(!card.includes('service-choice-group'), 'no segmented service control on the card');
  assert.ok(!card.includes('liveSessionMarkup(customer)'), 'no live-session line on the card (it lives in the profile uptime panel)');
  // The concept mock's "Connection: Online" row is dropped, not built:
  // there is no live connectivity data anywhere in the app.
  assert.ok(!card.includes('Online'), 'no "Online" live-status string anywhere in the card markup');
});

test('cards: Additional stays on the card with the same dialog wiring', () => {
  assert.ok(card.includes('data-additional-pending'), 'Additional button keeps its dialog wiring');
  assert.ok(card.includes("t('addpend_add')"), '＋ Additional label preserved');
  assert.ok(card.includes("t('addpend_edit')"), '✎ edit aria-label preserved');
  assert.ok(card.includes('!archived && customer.isFreeConnection !== true'), 'archived / free connections show no Additional control');
  assert.ok(card.includes('data-unarchive-customer'), 'archived cards still show Unarchive');
  // ROUND 2 REVERSAL (parent D1/D2, user request 2026-11-17): the
  // button no longer rides the Outstanding row or its own paid-up row
  // — both branches are deleted. It rides on the HEALTH row (moved
  // out of the outer <button> into .customer-card-rows, next to the
  // Health pill) as a 24px micro-pill, for paid-up AND owed cards
  // alike; the ✎ edit variant moves with it (D5). The dialog wiring
  // is unchanged, and the control is still preserved on every card
  // with an outstanding balance. Sharafat 28's paid-up row (its own
  // compact row when paid up) is deleted by design — the health row
  // is its replacement.
  assert.ok(!card.includes('customer-card-additional-row'), 'no standalone Additional row class');
  assert.ok(!card.includes('canAddPending && outstanding.totalCents === 0'), 'the paid-up row branch is deleted');
  const healthRowAt = card.indexOf('customer-card-pill-row--spread');
  assert.ok(healthRowAt > -1, 'health row exists');
  const healthRow = card.slice(healthRowAt, card.indexOf('customer-card-actions'));
  assert.ok(healthRow.includes('${additionalButton}'), 'Additional lives on the health row');
  const outBranch = card.slice(card.indexOf('${outstanding.totalCents > 0 ?'), card.indexOf('customer-card-actions'));
  assert.ok(!outBranch.includes('${additionalButton}'), 'Additional is gone from the Outstanding row');
  const additionalDef = card.slice(card.indexOf('const additionalButton'));
  assert.ok(additionalDef.includes('data-additional-pending'), 'the Additional button variable carries the dialog wiring');
});

test('cards: icon-only Delete button sits on the health row next to Additional (user decision 2026-12-02; 7 enhancements item 1)', () => {
  // The profile-bottom delete was hidden; the card now carries a
  // visible red Delete control in the empty space next to ＋ Additional,
  // on the SAME health row (no new row, no height added). Customer
  // Cards 7 enhancements (item 1): the ~135px label pill becomes a
  // compact 34px icon-only soft-red trash button — the label pill was
  // unshrinkable, so all row overflow landed on the health + tenure
  // pills (the T4 tenure-crush). It routes through the shared
  // profile-delete routine — one delete path, not a second
  // implementation.
  const healthRowAt = card.indexOf('customer-card-pill-row--spread');
  assert.ok(healthRowAt > -1, 'health row exists');
  const healthRow = card.slice(healthRowAt, card.indexOf('customer-card-actions'));
  assert.ok(healthRow.includes('${deleteButton}'), 'Delete lives on the health row');
  assert.ok(healthRow.indexOf('${deleteButton}') > healthRow.indexOf('${additionalButton}'), 'Delete sits after Additional');
  assert.ok(!card.includes('customer-card-delete-row'), 'no standalone Delete row (the button joins the existing row)');
  const deleteDef = card.slice(card.indexOf('const deleteButton'), card.indexOf('const health =', card.indexOf('const deleteButton')));
  assert.ok(deleteDef.includes('data-card-delete-customer'), 'the Delete button is keyed by data attribute');
  assert.ok(deleteDef.includes('customer-card-delete-btn'), 'the Delete button carries the rose button class');
  // Global delete-icon sweep (user decision 2026-12-06): the Trash2 SVG
  // is replaced by the 🗑️ emoji span — the button stays icon-only
  // (the span is aria-hidden; the label lives in the aria-label).
  assert.ok(deleteDef.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>'), '🗑️ emoji span replaces the Trash2 SVG');
  assert.ok(!deleteDef.includes("dsIcon('Trash2'"), 'no Trash2 SVG on the card Delete button any more');
  assert.ok(deleteDef.includes("t('prof_action_delete')"), 'Delete aria-label reuses the existing Delete customer key');
  assert.ok(!deleteDef.includes('>Delete</button>'), 'no visible label text — icon-only');
  assert.ok(card.includes('const deleteButton = !archived'), 'Delete renders on active cards only (archived cards keep Unarchive, delete stays on the profile)');
  assert.ok(!deleteDef.includes('canAddPending'), 'Delete is NOT gated on canAddPending');
  assert.ok(!deleteDef.includes('isFreeConnection'), 'Delete shows on free-connection cards too');
  assert.ok(!card.includes('id="deleteCustomerButton"'), 'the card never reuses the profile Delete id (the profile id lives in index.html, not in any card)');
  // The button markup lives in the deleteButton const (defined inside
  // the builder, before the return) and is interpolated as
  // ${deleteButton} inside the rows div — never inside the outer
  // whole-card <button> (a nested button would be closed early by the
  // parser and mangle the card).
  assert.ok(card.indexOf('${deleteButton}') > card.indexOf('</button><div class="customer-card-rows"'), 'Delete interpolates after the whole-card button closes, inside the rows div');
  // Bindings (renderCustomers, outside the card slice): stop
  // propagation FIRST, then the shared routine by customer id.
  const bindAt = app.indexOf("querySelectorAll('[data-card-delete-customer]')");
  assert.ok(bindAt > -1, 'Delete binding exists');
  const bindLine = app.slice(bindAt, bindAt + 400);
  assert.ok(bindLine.includes('event.stopPropagation()'), 'Delete tap stops propagation first (or the profile opens under the sheet)');
  assert.ok(bindLine.includes('requestDeleteCustomerFromCard(button.dataset.cardDeleteCustomer)'), 'Delete tap routes to the shared routine by card id');
});

test('cards: profile and card delete paths call the SAME shared routine', () => {
  const routineAt = app.indexOf('function requestDeleteCustomer(customer)');
  assert.ok(routineAt > -1, 'shared delete routine exists');
  const routine = app.slice(routineAt, app.indexOf('\n});', routineAt));
  assert.ok(routine.includes("collectorBlocked('customer-delete')"), 'the shared routine gates on the owner-only collector check');
  assert.ok(routine.includes('openProfileDeleteConfirmSheet'), 'the shared routine confirms via the profile bottom sheet');
  assert.ok(routine.includes('snapshotBeforeDestructiveAction'), 'the shared routine snapshots before deleting');
  assert.ok(routine.includes('purgeCustomerHistoryFromStorage'), 'the shared routine purges the per-customer history stores');
  assert.ok(routine.includes('deleteCustomer(state, customer.id)'), 'the shared routine hard-deletes the record');
  assert.ok(routine.includes("actionLabel:'Undo'"), 'the shared routine keeps the Undo toast');
  assert.ok(routine.includes('restoreCustomerHistoryToStorage'), 'Undo restores the purged history');
  // Both call sites route through it: the profile listener resolves
  // the selected record, the card entry point resolves the card id.
  assert.ok(app.includes("$('#deleteCustomerButton').addEventListener('click'"), 'profile Delete is wired once with a direct load-time listener');
  const handlerAt = app.indexOf("$('#deleteCustomerButton').addEventListener('click'");
  const handler = app.slice(handlerAt, app.indexOf('\n});', handlerAt));
  assert.ok(handler.includes('requestDeleteCustomer(customer)'), 'profile handler calls the shared routine');
  const entryAt = app.indexOf('function requestDeleteCustomerFromCard(customerId)');
  assert.ok(entryAt > -1, 'card entry point exists');
  const entry = app.slice(entryAt, app.indexOf('\n}', entryAt));
  assert.ok(entry.includes('state.customers.find(item => item.id === customerId)'), 'card entry point resolves the id to a state record');
  assert.ok(entry.includes('requestDeleteCustomer(customer)'), 'card entry point calls the shared routine');
});

// ---------- Action row + whole-card tap target ----------

test('cards: action row is [Call] | [Collect flex:1] | [Profile], Collect disabled on archived cards', () => {
  assert.ok(card.includes('customer-card-action-call'), 'Call action exists');
  assert.ok(card.includes('customer-card-action-collect'), 'Collect action exists');
  assert.ok(card.includes('customer-card-action-profile'), 'Profile action exists');
  assert.ok(card.includes("t('qc3_call')"), 'Call label reuses the Quick Collect key');
  assert.ok(card.includes("t('qc3_collect')"), 'Collect label reuses the Quick Collect key');
  assert.ok(card.includes("t('cust_card_open_profile')"), 'Profile label exists');
  assert.equal(TRANSLATIONS.en.cust_card_open_profile, 'Profile');
  assert.match(TRANSLATIONS.ur.cust_card_open_profile, /[\u0600-\u06FF]/, 'Urdu Profile label carries Urdu script');
  assert.ok(card.includes("dsIcon('Phone'"), 'Call icon is the existing Phone icon (zero new icons)');
  assert.ok(card.includes("dsIcon('CreditCard'"), 'Collect icon is the existing CreditCard icon');
  // Round 2 (D6): the Profile icon is the EXISTING IdCard (no new
  // ds-icons entry, no ds0 pin change) and the label shortens to
  // 'Profile' — 'Full Profile' was too long for the 36px action bar.
  assert.ok(card.includes("dsIcon('IdCard'"), 'Profile icon is IdCard');
  assert.ok(!card.includes("dsIcon('UserPlus'"), 'UserPlus is gone from the card');
  // D-B4: Collect is DISABLED on archived cards — it must not widen the
  // open #1393 record-on-archived trap. The Unarchive button stays
  // after the action row on archived cards only.
  assert.ok(card.includes('archived ? \' disabled aria-disabled="true"\''), 'Collect carries the archived-disabled gate');
  assert.ok(card.includes('data-unarchive-customer'), 'Unarchive stays after the action row on archived cards');
});

test('cards: whole card is still the tap target to the profile, action buttons stop propagation', () => {
  assert.ok(card.includes('customer-profile-card-open'), 'whole-card button class preserved');
  assert.ok(card.includes('data-customer-id="${escapeHtml(customer.id)}"'), 'whole-card button still carries the customer id');
  assert.ok(card.includes('<div class="customer-card-rows" data-customer-id="${escapeHtml(customer.id)}">'), 'the BOTTOM rows are a tap target too (the Additional button inside stops propagation)');
  // No action button carries its own data-customer-id (the whole-card
  // tap would fire twice) — each carries only its data-card-* key.
  const cardIds = (card.match(/data-customer-id/g) || []).length;
  assert.equal(cardIds, 2, 'exactly two data-customer-id carriers in the card (whole-card button + rows div)');
  assert.ok(card.includes('data-card-call'), 'Call button carries data-card-call');
  assert.ok(card.includes('data-card-collect'), 'Collect button carries data-card-collect');
  assert.ok(card.includes('data-card-open-profile'), 'Profile button carries data-card-open-profile');
  // Bindings (renderCustomers, outside the card slice): every action
  // stops propagation, Collect uses the existing bridge with the
  // selectCustomer fallback (global-search Add Payment pattern), and
  // Full Profile selects the customer explicitly.
  assert.ok(app.includes("querySelectorAll('[data-card-call]')"), 'Call binding exists');
  assert.ok(app.includes("querySelectorAll('[data-card-collect]')"), 'Collect binding exists');
  assert.ok(app.includes("querySelectorAll('[data-card-open-profile]')"), 'Full Profile binding exists');
  assert.ok(app.includes('window.quickCollectModalController?.selectAndOpen'), 'Collect uses the existing Quick Collect bridge');
  assert.ok(app.includes('else selectCustomer(customerId)'), 'Collect falls back to selectCustomer');
});

// ---------- Styles ----------

test('cards: compact styles — pill rows flex-start, action row, no deleted rules, no new hex', () => {
  assert.ok(styles.includes('.customer-card-name'), 'bold name rule exists');
  assert.ok(styles.includes('.customer-card-badge-strip'), 'badge-strip rule exists');
  assert.ok(styles.includes('.customer-card-pill-row'), 'pill-row rule exists');
  // Round 2 (D7/D8): the meta-pills become ONE muted text line
  // (.customer-card-meta-line) — Customers-tab polish: the line is a
  // wrapping flex row now, not ellipsis-truncated to 1 line.
  // the .customer-card-meta-pill rule is deleted.
  assert.ok(styles.includes('.customer-card-meta-line'), 'muted-line rule exists');
  assert.ok(!styles.includes('.customer-card-meta-pill'), 'meta-pill rule is gone from styles.css');
  assert.ok(styles.includes('.customer-card-lifetime-pill'), 'lifetime-pill rule exists');
  assert.ok(styles.includes('.customer-card-tenure-pill'), 'tenure-pill rule exists');
  assert.ok(styles.includes('.customer-card-health-pill'), 'health-pill rule exists');
  assert.ok(styles.includes('.customer-card-actions'), 'action-row rule exists');
  assert.ok(styles.includes('.customer-card-action-btn'), 'action-button rule exists');
  assert.ok(styles.includes('.customer-service-badge'), 'service badge rule exists');
  assert.ok(styles.includes('.customer-service-active'), 'service badge active variant exists');
  assert.ok(styles.includes('.customer-service-offline'), 'service badge offline variant exists');
  assert.ok(styles.includes('.customer-service-not-set'), 'service badge not-set variant exists');
  assert.ok(styles.includes('.customer-card-rows'), 'BOTTOM rows container rule exists');
  assert.ok(styles.includes('.customer-card-row'), 'BOTTOM row rule exists');
  // B2: pill rows are flex-start (adjacent), NEVER space-between — a
  // space-between row leaves a dead middle. Round 2 (D2): the health
  // row is the ONE deliberate exception — a --spread modifier that
  // space-betweens the Health pill and the ＋ Additional micro-pill.
  // The BASE rules stay flex-start; only the modifier spreads.
  // Customer Cards 7 enhancements (item 3): the Outstanding row is
  // the second deliberate exception — it becomes the full-width
  // soft-amber bar (space-between: label left, bold amount right),
  // so its rule moves to space-between with the bar geometry.
  assert.match(styles, /\.customer-card-row \{[^}]*justify-content: space-between/, 'the Outstanding row is the space-between bar (label left, amount right)');
  assert.match(styles, /\.customer-card-row \{[^}]*background: #fffbeb/, 'the bar is soft amber');
  assert.match(styles, /\.customer-card-row \{[^}]*border: 1px solid #fde68a/, 'the bar carries the amber border');
  assert.match(styles, /\.customer-card-row \{[^}]*border-radius: var\(--radius-sm\)/, 'the bar radius is 10px');
  assert.match(styles, /\.customer-card-row \{[^}]*padding: 6px var\(--space-3\)/, 'the bar padding is 6px 12px');
  assert.match(styles, /\.customer-card-pill-row \{[^}]*justify-content: flex-start/, 'pill rows are flex-start, not space-between');
  assert.ok(styles.includes('.customer-card-pill-row--spread'), 'health-row spread modifier exists');
  assert.match(styles, /\.customer-card-pill-row--spread \{[^}]*justify-content: space-between/, 'only the spread modifier space-betweens');
  // §3: Collect is flex:1 so the action row fills exactly.
  assert.match(styles, /\.customer-card-action-collect \{[^}]*flex: 1 1 0/, 'Collect is flex:1 in the action row');
  // Call + Profile are solid fills too (user ask 2026-12-02: the white
  // buttons should be colourful too, like Collect): info blue and
  // waada purple, both with white text — white buttons read as inactive.
  // Customer Cards 7 enhancements (item 5): each fill gains a subtle
  // vertical gradient (same hue family, 88% token + black at the
  // bottom via color-mix — zero new hex, theme-stable); the first stop
  // is still the token, so the colour identity is unchanged.
  assert.match(styles, /\.customer-card-action-call \{[^}]*background: linear-gradient\(180deg, var\(--color-info\), color-mix\(in srgb, var\(--color-info\) 88%, black\)/, 'Call is info blue with the subtle gradient');
  assert.match(styles, /\.customer-card-action-call \{[^}]*color: var\(--color-neutral-0\)/, 'Call text is white on the fill');
  assert.match(styles, /\.customer-card-action-profile \{[^}]*background: linear-gradient\(180deg, var\(--roster-waada-active\), color-mix\(in srgb, var\(--roster-waada-active\) 88%, black\)/, 'Profile is waada purple with the subtle gradient');
  assert.match(styles, /\.customer-card-action-profile \{[^}]*color: var\(--color-neutral-0\)/, 'Profile text is white on the fill');
  // Deleted rules are gone.
  for (const gone of ['.customer-card-stat ', '.customer-card-stats ', '.customer-card-subline', '.customer-card-open-hint', '.customer-name-pill', '.customer-health-reasons', '.customer-health-reason-pill', '.customer-card-health-value', '.customer-card-meta-pill']) {
    assert.ok(!styles.includes(gone), `deleted rule is gone from styles.css: ${gone}`);
  }
  assert.ok(!styles.includes('.customer-manual-state'), 'dead manual-state pill rule is gone');
  assert.ok(!styles.includes('.customer-card-package'), 'dead standalone package-line rule is gone');
  // Hex ratchet: 614 → 613 — the unique-hex .customer-health-reasons
  // rule (#62766d) was deleted with the card reasons; #526a61 survives
  // via .transactions-count, so the count is 613, not 612. The exact
  // pin lives in profile-polish-a.test.js; this cap guards the same
  // move from this side (no new hex).
  const distinct = new Set(styles.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 613, `styles.css has ${distinct.size} distinct hex colours, cap is 613 — no new hex`);
  const darkDistinct = new Set(dark.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(darkDistinct.size <= 8, `dark-contrast.css has ${darkDistinct.size} distinct hex colours, cap is 8 (G42b) — no new hex`);
  assert.ok(dark.includes('.customer-service-active'), 'dark theme styles the service badge');
});

test('cards: Delete is a 34px icon-only soft-red button (7 enhancements item 1, token-only)', () => {
  // Customer Cards 7 enhancements (item 1): the 24px label pill
  // becomes a compact 34px icon-only button (width/height 34px,
  // padding 0, flex-shrink: 0, margin-left: auto) with the rose tokens
  // the profile Delete row already uses — no new hex anywhere.
  // flex-shrink: 0 is REQUIRED — without it the icon button shrinks
  // to 31px at 320px (measured). 34px is below the 44px floor, same
  // recorded-deviation treatment as the 24px Additional (defeater
  // rule, comment, do-not-copy note — pinned in sharafat-96).
  assert.ok(components.includes('.customer-card-delete-btn'), 'Delete button rule exists');
  const ruleAt = components.indexOf('.customer-card-delete-btn');
  const rule = components.slice(ruleAt, components.indexOf('}', ruleAt));
  assert.ok(rule.includes('var(--qc-rose-border)'), 'rose border token');
  assert.ok(rule.includes('var(--qc-rose-bg)'), 'rose background token');
  assert.ok(rule.includes('var(--qc-rose-text)'), 'rose text token');
  assert.ok(rule.includes('padding: 0'), 'icon-only: no label padding');
  assert.ok(rule.includes('width: 34px'), '34px wide');
  assert.ok(rule.includes('height: 34px'), '34px tall');
  assert.ok(rule.includes('flex-shrink: 0'), 'never shrinks under row pressure');
  assert.ok(rule.includes('margin-inline-start: auto'), 'pushed to the row end (spec)');
  assert.ok(rule.includes('justify-content: center'), 'icon centred');
  assert.ok(rule.includes('font-weight: 800'), 'same pill weight as Additional');
  assert.ok(rule.includes('min-height: 34px'), '34px icon button like the 24px Additional was');
  assert.ok(!rule.includes('font-size'), 'no text size — the button carries no label');
  assert.ok(rule.includes('white-space: nowrap'), 'label never wraps');
  assert.ok(rule.includes('border-radius: var(--radius-pill)'), 'pill radius');
  assert.ok(components.includes('button:not([hidden]).customer-card-delete-btn { min-height: 34px !important; }'), 'the 34px defeater beats the 44px floor, same shape as Additional');
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(rule.replace(/\/\*[\s\S]*?\*\//g, '')), 'the Delete rule carries no hex (tokens only)');
});

// ---------- Measured heights (Chromium 360/320px, harness run — see PR body) ----------
// ROUND 2 CORRECTION: the "≈197px" figure this comment used to carry
// was WRONG — the harness-measured common paid-up card on base was
// 260.3px (the arithmetic omitted the 52px paid-up ＋ Additional row
// and used the stale 36px action-button height). Round 2 after-run
// (measure-after.mjs, post-99 base 18b185dd, Chromium headless shell):
// 360px — paid-up 195.7, owed 229.7, baqaya 278.0, archived 280.0,
// long-Urdu 229.7, worst-case 229.7, no-score 195.7, Urdu UI 195.7;
// 320px — paid-up 195.7, owed 245.8, baqaya 278.0, archived 307.7,
// long-Urdu 245.8, worst-case 245.8, no-score 211.8, Urdu UI 195.7.
// Every shape is ≤ its before-height at both widths; 0 errors, 0
// overflow. Risk (63) pill bg rgb(255,251,235), Critical (50) pill bg
// rgb(255,235,234) — computed, not source-level. Pitch ≈206px (10px
// list gap) → ≈2.5 cards in a 518px list area — Round 2 does NOT
// reach 3 cards/viewport (structural: heading + 3 pill rows +
// actions). Phone check after deploy.
// PHASE 1 (measure-p1-worktree.mjs, base 45362300 + this change,
// Chromium headless shell — the standalone lifetime/tenure pill row
// is deleted, Lifetime rides the meta line, tenure rides the health
// row, the service badge leaves the heading, the name is 15px (14.5px at measurement time):
// 360px — paid-up 158.7, paid-up+Ref 158.7, owed 189.7, baqaya 235.0,
// worst long name 189.7, Risk 63 / Critical 50 / Risk 75 189.7;
// 320px — paid-up 158.7, paid-up+Ref 158.7, owed 189.7, baqaya 235.0,
// worst long name 189.7, Risk 63 / Critical 50 / Risk 75 189.7.
// CUSTOMER CARDS 7 ENHANCEMENTS (measure.mjs, this change, Chromium
// headless shell — real repo stylesheets, exact card markup, generic
// placeholder data; the old-markup fixture measured under base CSS
// for the before figures):
// 360px — paid-up 199.5 (base 180.7, +18.8), owed 235.0 (base 211.7,
// +23.3), baqaya 251.3 (base 228.0, +23.3); middle row typical 284px
// vs 310px (health 98 full, tenure 33 full — the T4 tenure-crush is
// fixed), worst 298px vs 310px (health 105, tenure 40); Outstanding
// bar 30.5 tall (46.8 with the sub-breakdown); actions 68/142/84
// unchanged; Urdu heading centerDelta 0 (was -1px).
// 320px — paid-up 199.5, owed 235.0, baqaya 265.6; middle row
// typical ~12px over (health 88, tenure 29 — vastly better than the
// base 0px tenure, not cured; ACCEPTED + recorded in the PR body).
// Paid-up 199.5 EXCEEDS the 165px cap (D8) — the cap was already
// exceeded at base (180.7, pre-existing drift disclosed in PR #1634);
// this item adds +18.8. Recorded, not blessed. The Phase-1 "paid-up
// UNDER the cap" claim above is superseded by these figures (the cap
// was already broken at base by the T4 Delete pill — 180.7 — before
// this item). Still true from Phase 1: Additional 24px, 1 rect, both
// widths; name 95px at 320 (the floor). 0 errors, 0 overflow.
test('cards: card ends at the action row — no block may follow it', () => {
  const actionsAt = card.indexOf('customer-card-actions');
  const afterActions = card.slice(actionsAt);
  assert.ok(!afterActions.includes('customer-card-stats'), 'no stats block after the action row');
  assert.ok(!afterActions.includes('customer-health-reasons'), 'no reasons block after the action row');
  assert.ok(!afterActions.includes('customer-card-open-hint'), 'no open hint after the action row');
});
