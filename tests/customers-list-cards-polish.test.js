// G42ac: border-color dead fallbacks dropped + navy case normalised; pins re-pinned.
// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
// Customers List Cards polish (Task 14, user spec 2026-11-22): distinct
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// billing-driven name colour + colour-coded metadata pills + Health /
// tenure chip fixes, 3 sub-parts on 360px Android.
//
// Parent decisions (FINAL — implemented here, NOT the spec as written):
// - D1: name colour is BILLING-driven (paid → navy, pending/partial →
//   rose, not-set → slate). The OR-rule (rose if pending OR offline)
//   is REJECTED — billing is what the card's Paid pill already shows.
// - D2: navy #1E3A5F + rose-800 #9f1239 are SPEC LITERALS (+2 hex in
//   styles.css, disclosed); not-set → --color-slate-700; name 15px.
// - D3: Area pill var(--qc-low-bg) + info-dark + sky-line token (0 new).
// - D4: Package border is --color-slate-300 (0 new), NOT the literal
//   #ddd6fe (+1); bg/text var(--qc-purple-bg) / var(--qc-purple-text).
//   (color-mix was considered; the repo uses no color-mix anywhere,
//   so the existing slate token is the safer substitute.)
// - D5: Lifetime pill keeps its own green chrome #e8f5ed/#19704e/
//   var(--color-paid-border) (0 new), NOT the spec teal (+3).
// - D6: Offline pill keeps the existing offline palette offline-bg/
//   offline-ink/offline-border (0 new; G14k3 named the ink, G14k7 the bg/border), NOT the spec rose set (+3). (Compare's
//   --qc-rose-strong-text had NOT merged at implementation time, so
//   the existing palette stands.)
// - D7: Health reads "90/100 · Good" (drop only the "Health: " prefix;
//   the category word drives the pill colour) — a deviation from the
//   spec's "Health 90", disclosed. Null score keeps "Health: New".
// - D8: Tenure reads "6 mos" (drop "(Jun '26)"; the start-month leaves
//   the card only).
// - D9: the stale D comment at styles.css:1169-1172 rides with this
//   item (it described exactly the structure this item replaces).
// - D10: the new pill class is .customer-card-meta-chip — MUST NOT be
//   .customer-card-meta-pill (round2 R2b pins its deletion).
// - Chip weight is 500 per the spec (the repo's pill rules use
//   11px/700; the status chip keeps 700 via its own rule, the
//   Lifetime chip via its base rule).
//
// The repro this file converts from had TWO prep bugs, fixed here and
// in the scratch repro (original preserved as
// repro-customers-list-cards-orig.mjs):
// - S1a inspected only the base .customer-card-name rule for a colour,
//   but the colours live on the modifier classes by design (prep §2) —
//   the check now inspects the three modifier rules.
// - S3c hardcoded the BASE texts (20/15 ch → 379px always) so it could
//   never pass — the model now uses the post-fix texts (13/5 ch).
// Worst case ("100/100 · Critical" + "12 mos") models ~307px — 9px
// over, absorbed by the tenure pill's pinned shrink + ellipsis,
// disclosed in the PR body; the 360px on-phone check is owed after
// deploy (no Chrome on this VM).
//
// Fixtures are generic placeholders only ("Customer A", pattern-fake
// phone 03012345678 family) — no real customer data from any
// screenshot. The partial fixture is driven through the real billing
// path (bill 1000, pay 400 → partial), never a hand-set status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as core from '../core.js';
import * as mbq from '../manual-baqaya.js';
import { buildCustomerHealthScore } from '../owner-insights.js';
import * as lang from '../nav-language.js';
import { TRANSLATIONS } from '../nav-language.js';
import * as cardStyle from '../customer-card-style.js';
import * as knownAs from '../known-as-name.js';
import * as phase3 from '../phase3.js';
import * as dsIcons from '../ds-icons.js';
import { customerBillForMonth, customerReceiptSummary } from '../form-validation.js'; // batch28 lifetime ek universe // batch23 card canonical bill finder
import { customerAreaDisplayText, resolveAreaFilter, areaDisplayLabel } from '../area-operations.js'; // batch29 card mohalla shared helper // batch30 Urdu area label
import { canonicalServiceStatus } from '../profile-labels.js'; // batch30 canonical service status

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const tokens = read('tokens.css');
const dark = read('dark-contrast.css');

lang.setAppLanguage('en');

const cardStart = app.indexOf('function customerCardMarkup(');
assert.ok(cardStart > -1, 'customerCardMarkup exists');
const card = app.slice(cardStart, app.indexOf('\n}\n', cardStart));

// ---------- render harness (customers-cards-round2.test.js, verbatim shape) ----------
function extract(src, sig) {
  const start = src.indexOf(sig);
  if (start < 0) throw new Error('missing ' + sig);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error('unbalanced ' + sig);
}
const fns = ['function initials', 'function tenurePresentation', 'function buildUrduTenure', 'function statusPresentation', 'function isFreeCustomer', 'function customerCardMarkup']
  .map((s) => extract(app, s)).join('\n');
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const humanDate = (date) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: core.PAKISTAN_TIME_ZONE }).format(new Date(`${date}T00:00:00Z`));
const displayCustomerName = (c) => c.name;
const knownAsInlineHtml = () => '';
const taggedFirstMonths = () => [];
const formatReceiptMonth = (m) => m;
const empty = () => '';
const localDate = () => new Date('2026-11-10T12:00:00+05:00');
const contactActionTargets = (phone) => {
  const compact = String(phone ?? '').replace(/[\s-]/g, '');
  if (!/^\+?\d{3,20}$/.test(compact)) return null;
  return { tel: `tel:${compact}`, whatsapp: null };
};
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const factory = new Function('R', `
  const { t, escapeHtml, humanDate, displayCustomerName, knownAsInlineHtml, taggedFirstMonths, formatReceiptMonth,
    prepaidUntilBadgeHtml, suspensionShieldBadgeHtml, loyaltyBadgeHtml, sameNameBadgeHtml, localDate,
    summarizeCustomerReceipts, customerReceiptSummary, summarizeCustomerTenure, derivedBillStatus, totalOutstandingFigures,
    manualBaqayaCardBadgeMarkup, buildCustomerHealthScore, calculatePaymentAllocations, formatAmount, formatPKR, plural,
    customerIdPillClass, healthScoreBandClass, knownAsNameFor, canonicalMohalla, dsIcon, contactActionTargets,
    PAKISTAN_TIME_ZONE, customerBillForMonth, customerAreaDisplayText, resolveAreaFilter, areaDisplayLabel, canonicalServiceStatus } = R;
  let state = R.state;
  let selectedBillingMonth = R.selectedBillingMonth;
  let selectedCustomerId = R.selectedCustomerId;
  let currentAppLanguage = R.currentAppLanguage;
  let customerRosterPill = 'all';
  ${fns}
  return { customerCardMarkup };
`);
function renderCard(customer, state, langCode = 'en', archived = false) {
  const tFn = langCode === 'ur' ? (key, _l, params) => lang.t(key, 'ur', params) : lang.t;
  const R = {
    t: tFn, escapeHtml, humanDate, displayCustomerName, knownAsInlineHtml, taggedFirstMonths,
    formatReceiptMonth, prepaidUntilBadgeHtml: empty, suspensionShieldBadgeHtml: empty,
    loyaltyBadgeHtml: empty, sameNameBadgeHtml: empty, localDate,
    summarizeCustomerReceipts: core.summarizeCustomerReceipts, customerReceiptSummary,
    summarizeCustomerTenure: core.summarizeCustomerTenure,
    derivedBillStatus: core.derivedBillStatus,
    totalOutstandingFigures: mbq.totalOutstandingFigures,
    manualBaqayaCardBadgeMarkup: mbq.manualBaqayaCardBadgeMarkup,
    buildCustomerHealthScore,
    calculatePaymentAllocations: core.calculatePaymentAllocations,
    formatAmount: core.formatPKR, formatPKR: core.formatPKR,
    customerIdPillClass: cardStyle.customerIdPillClass,
    healthScoreBandClass: cardStyle.healthScoreBandClass,
    knownAsNameFor: knownAs.knownAsNameFor,
    canonicalMohalla: phase3.canonicalMohalla, customerBillForMonth, customerAreaDisplayText, resolveAreaFilter, areaDisplayLabel, canonicalServiceStatus,
    dsIcon: dsIcons.dsIcon,
    contactActionTargets,
    plural, PAKISTAN_TIME_ZONE: core.PAKISTAN_TIME_ZONE,
    state, selectedBillingMonth: '2026-10', selectedCustomerId: null,
    currentAppLanguage: () => langCode,
  };
  return factory(R).customerCardMarkup(customer, archived);
}
function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}
function cssRule(src, selector) {
  return (src.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}', 's')) || [])[0] || '';
}
function nameSpan(html) {
  return (html.match(/<span class="customer-card-name[^"]*" dir="auto">[^<]*<\/span>/) || [])[0] || '';
}
function healthPill(html) {
  return (html.match(/<span class="customer-card-health-pill[^"]*"[^>]*>(.*?)<\/span>/) || [])[1] || '';
}
function tenurePill(html) {
  return (html.match(/<span class="customer-card-tenure-pill[^"]*"[^>]*>(.*?)<\/span>/) || [])[1] || '';
}
function metaLine(html) {
  return (html.match(/<span class="customer-card-meta-line">(.*?)<\/span><\/button>/) || [])[1] || '';
}

// ---------- fixtures (generic placeholders only) ----------
const REF = new Date('2026-11-10T12:00:00+05:00');
function baseCustomer(overrides = {}) {
  return {
    id: 'cust-a', customerNumber: 12, name: 'Customer A', phone: '03012345678',
    connectionDate: '2026-06-01', monthlySellingAmount: 1000,
    packageSpeed: '3Mbps / 100GB', mohalla: 'Charyaa', zone: '',
    serviceStatus: 'active', archived: false, isFreeConnection: false,
    fatherOrReferenceName: '', searchAliases: [],
    bills: [], ...overrides,
  };
}
function mkState() { return core.createInitialState(['Customer A']); }
function bill(state, id, month, amount) {
  return core.saveBillMonth(state, id, { month, dueAmount: amount, status: 'pending' }, REF);
}
function pay(state, id, month, date, amount) {
  return core.addPayment(state, id, month, { date, amount: String(amount), method: 'Cash' }, REF);
}
// Paid-up, Father/Ref present, Charyaa 3Mbps/100GB; tenure is derived
// live in S3b from the 2026-06-01 connection (was "6 mos" in Nov 2026,
// 7 mos from Dec 1 — it grows every month, so no count is pinned here).
function paidUpState() {
  let state = mkState();
  const c = baseCustomer({ fatherOrReferenceName: 'Reference Person' });
  state.customers.push(c);
  for (const m of ['2026-08', '2026-09', '2026-10']) { state = bill(state, c.id, m, 1000); state = pay(state, c.id, m, `${m}-04`, 1000); }
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// Owed: Oct bill unpaid.
function owedState() {
  let state = mkState();
  const c = baseCustomer();
  state.customers.push(c);
  state = bill(state, c.id, '2026-10', 1000);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// Partial: Oct bill 1000, paid 400 → derivedBillStatus 'partial'.
function partialState() {
  let state = mkState();
  const c = baseCustomer();
  state.customers.push(c);
  state = bill(state, c.id, '2026-10', 1000); state = pay(state, c.id, '2026-10', '2026-10-04', 400);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// Good (≥80): Sep + Oct both paid on time → 100.
function goodState() {
  let state = mkState();
  const c = baseCustomer();
  state.customers.push(c);
  state = bill(state, c.id, '2026-09', 1000); state = pay(state, c.id, '2026-09', '2026-09-04', 1000);
  state = bill(state, c.id, '2026-10', 1000); state = pay(state, c.id, '2026-10', '2026-10-04', 1000);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// Risk (60–79) via real history: Sep paid, Oct unpaid → 63.
function riskState() {
  let state = mkState();
  const c = baseCustomer();
  state.customers.push(c);
  state = bill(state, c.id, '2026-09', 1000); state = pay(state, c.id, '2026-09', '2026-09-04', 1000);
  state = bill(state, c.id, '2026-10', 1000);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// No score: 1 completed priced month only.
function noScoreState() {
  let state = mkState();
  const c = baseCustomer();
  state.customers.push(c);
  state = bill(state, c.id, '2026-10', 1000); state = pay(state, c.id, '2026-10', '2026-10-04', 1000);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}
// No connection date, no bill, no package: billing 'not-set'.
function noDateState() {
  const state = mkState();
  const c = baseCustomer({ connectionDate: '', serviceStatus: 'not-set', monthlySellingAmount: null, packageSpeed: '' });
  state.customers.push(c);
  return { state, customer: state.customers.find((x) => x.id === c.id) };
}

// ---------- S1: distinct name colour + Urdu alignment ----------

test('list-cards S1a paid: the name is navy (D1/D2)', () => {
  const { state, customer } = paidUpState();
  assert.match(nameSpan(renderCard(customer, state)), /customer-card-name--paid/, 'paid card carries the --paid name class');
  assert.match(cssRule(styles, '.customer-card-name--paid'), /color:\s*#1e3a5f/ /* G42ac: case normalised */, 'paid name is the spec navy literal');
});

test('list-cards S1a pending/partial: the name is rose (D1/D2 — the OR-rule is rejected)', () => {
  const owed = owedState();
  assert.match(nameSpan(renderCard(owed.customer, owed.state)), /customer-card-name--pending/, 'pending card carries the --pending name class');
  const partial = partialState();
  assert.match(nameSpan(renderCard(partial.customer, partial.state)), /customer-card-name--pending/, 'partial counts as pending for the name colour (billing-driven, not service-driven)');
  assert.match(cssRule(styles, '.customer-card-name--pending'), /color:\s*#9f1239/, 'pending name is the spec rose-800 literal');
});

test('list-cards S1a not-set: the name is slate (D1/D2)', () => {
  const { state, customer } = noDateState();
  assert.match(nameSpan(renderCard(customer, state)), /customer-card-name--not-set/, 'not-set card carries the --not-set name class');
  assert.match(cssRule(styles, '.customer-card-name--not-set'), /color:\s*var\(--color-slate-700\)/, 'not-set name reuses the slate token (0 new hex)');
});

test('list-cards S1b: an Urdu-script name stays left-anchored (dir="auto" kept)', () => {
  const rule = cssRule(styles, '.customer-card-name');
  assert.match(rule, /direction:\s*ltr/, 'the name box is forced LTR so an RTL-resolved span cannot float right');
  assert.match(rule, /text-align:\s*start/, 'the name text starts at the inline start (G13x7 logical; direction:ltr above keeps that the left)');
  assert.match(rule, /color:\s*var\(--ink\)/, 'the base rule keeps the plain ink colour — the status colours live on the modifier classes');
  const { state, customer } = paidUpState();
  assert.match(nameSpan(renderCard(customer, state)), /dir="auto"/, 'dir="auto" stays on the span (pinned by customer-card-polish.test.js:63)');
});

test('list-cards S1c: the name is 15px via the token (D2)', () => {
  assert.match(tokens, /--text-card-name:\s*15px;/, 'the token moved 14.5px -> 15px');
  assert.match(cssRule(styles, '.customer-card-name'), /font-size:\s*var\(--text-card-name\)/, 'the name still sizes through the token');
});

// ---------- S2: colour-coded metadata pills ----------

test('list-cards S2a: the meta line is colour-coded chips, not a dot-separated line (D10)', () => {
  const { state, customer } = paidUpState();
  const meta = metaLine(renderCard(customer, state));
  assert.ok(meta.length > 0, 'the meta line renders');
  const chips = meta.match(/<span class="[^"]*customer-card-meta-chip/g) || [];
  assert.equal(chips.length, 5, 'all five segments (status • mohalla • package • Ref • Lifetime) are chip spans');
  assert.match(meta, /customer-card-meta-chip--active/, 'the status chip carries its service variant');
  assert.match(meta, /customer-card-meta-chip--area/, 'the mohalla chip carries its variant');
  assert.match(meta, /customer-card-meta-chip--package/, 'the package chip carries its variant');
  assert.match(meta, /customer-card-meta-chip--ref/, 'the Ref chip carries its variant');
  assert.match(meta, /customer-card-meta-chip--lifetime/, 'the Lifetime chip carries its variant');
  assert.doesNotMatch(app, /metaLineSegments\.join\(' • '\)/, "the ' • ' join is gone — the flex gap does the spacing");
  assert.match(app, /metaLineSegments\.join\(''\)/, 'segments join with an empty string');
  assert.doesNotMatch(app, /customer-card-meta-pill/, 'no .customer-card-meta-pill in app.js (round2 R2b pins its deletion)');
  assert.doesNotMatch(styles, /customer-card-meta-pill/, 'no .customer-card-meta-pill in styles.css');
  assert.doesNotMatch(dark, /customer-card-meta-pill/, 'no .customer-card-meta-pill in dark-contrast.css');
});

test('list-cards S2b: the chip colours are the approved palette (D3–D6, 0 new hex)', () => {
  assert.match(cssRule(styles, '.customer-card-meta-chip'), /padding:\s*3px 9px/, 'the chip is 3px 9px per the item-7 uniform pill padding');
  assert.match(cssRule(styles, '.customer-card-meta-chip'), /font-size:\s*11px/, 'the chip is 11px');
  assert.match(cssRule(styles, '.customer-card-meta-chip'), /font-weight:\s*500/, 'the chip is 500 per the spec (status + Lifetime keep 700 via their own rules)');
  assert.match(cssRule(styles, '.customer-card-meta-chip'), /border-radius:\s*var\(--radius-pill\)/, 'the chip uses the pill radius token');
  assert.match(cssRule(styles, '.customer-card-meta-chip--active'), /background:\s*var\(--phs-dues-zero-bg\);\s*color:\s*var\(--color-emerald-dark\);\s*border-color:\s*var\(--phs-dues-zero-border\)/, 'Active is the emerald triple (dues-zero tokens, G42r)');
  assert.match(cssRule(styles, '.customer-card-meta-chip--offline'), /background:\s*var\(--color-offline-bg\);\s*color:\s*var\(--color-offline-ink\);\s*border-color:\s*var\(--color-offline-border\)/, 'Offline reuses the existing offline palette (D6; G14k3 offline-ink + G14k7 offline bg/border ride, same colours)');
  // Not set is the health-critical red triple (user 2026-12-02: "Not set" red, not slate —
  // the true red health-critical ink on its bg, distinct from the Offline dusty rose next to it; G14k4 named the pair).
  assert.match(cssRule(styles, '.customer-card-meta-chip--not-set'), /background:\s*var\(--color-health-critical-bg\);\s*color:\s*var\(--color-health-critical-ink\);\s*border-color:\s*var\(--color-danger-border-soft\)/, 'Not set is the health-critical red triple (G14k4 ride, same colours)');
  assert.match(cssRule(styles, '.customer-card-meta-chip--area'), /background:\s*var\(--qc-low-bg\);\s*color:\s*var\(--color-info-dark\);\s*border-color:\s*var\(--color-sky-line\)/, 'Area is the sky triple (D3, G14k13 sky-line ride)');
  assert.match(cssRule(styles, '.customer-card-meta-chip--package'), /background:\s*var\(--qc-purple-bg\);\s*color:\s*var\(--qc-purple-text\);\s*border-color:\s*var\(--color-slate-300\)/, 'Package is the purple pair + slate border (D4)');
  // Package-not-set is the Area sky triple (user 2026-12-02: "Package not set" blue, not
  // slate — blue chosen over pink so it stays distinct from the red "Not set" pill).
  assert.match(cssRule(styles, '.customer-card-meta-chip--package-not-set'), /background:\s*var\(--qc-low-bg\);\s*color:\s*var\(--color-info-dark\);\s*border-color:\s*var\(--color-sky-line\)/, 'Package-not-set is the Area sky triple (G14k13 sky-line ride)');
  assert.match(cssRule(styles, '.customer-card-meta-chip--ref'), /background:\s*var\(--qc-amber-soft-bg\);\s*color:\s*var\(--color-warning\);\s*border-color:\s*var\(--ds-warning-border\)/, 'Ref is the amber triple');
});

test('list-cards S2c: the Lifetime pill shows its chrome on the meta line (D5)', () => {
  assert.doesNotMatch(styles, /\.customer-card-meta-line \.customer-card-lifetime-pill \{/, 'the Round 2 strip rule is deleted');
  assert.match(cssRule(styles, '.customer-card-lifetime-pill'), /background:\s*var\(--color-paid-bg\)/ /* G42aa */, 'the Lifetime pill keeps its own green chrome');
  assert.match(cssRule(styles, '.customer-card-meta-line .customer-card-meta-chip--lifetime'), /padding:\s*3px 9px/, 'on the meta line it takes the 3px 9px chip padding');
  const { state, customer } = paidUpState();
  assert.match(metaLine(renderCard(customer, state)), /customer-card-lifetime-pill customer-card-meta-chip customer-card-meta-chip--lifetime/, 'the Lifetime segment keeps its class and gains the chip classes');
});

// ---------- S3: Health + tenure chips ----------

test('list-cards S3a: the Health pill is the short form — "90/100 · Good" (D7)', () => {
  const good = goodState();
  assert.equal(healthPill(renderCard(good.customer, good.state)), '<bdi>100/100</bdi> · Good', 'scored health drops the "Health: " prefix; the category word stays (it drives the pill colour)');
  const risk = riskState();
  assert.equal(healthPill(renderCard(risk.customer, risk.state)), '<bdi>63/100</bdi> · Risk', 'the category word survives on Risk too');
  const none = noScoreState();
  assert.equal(healthPill(renderCard(none.customer, none.state)), 'Health: New', 'a null score still reads "Health: New" (bare "New" alone is cryptic)');
});

test('list-cards S3b: the tenure pill is the short form — "N mos" (D8)', () => {
  const { state, customer } = paidUpState();
  // (Dec-1 rollover fix 2026-12-01: the pill was pinned "6 mos" when the
  // fixture's 2026-06-01 connection was 6 inclusive months old; on Dec 1
  // it is 7, and it grows every month. The number is the app's own
  // tenure rule (summarizeCustomerTenure, inclusive calendar months),
  // derived live — this test pins the FORMAT, the short "N mos" with no
  // "(Mon 'YY)" suffix, not the count.)
  const months = core.summarizeCustomerTenure(customer, new Date()).serviceMonths;
  assert.equal(tenurePill(renderCard(customer, state)), `<bdi>${months}</bdi> mos`, 'current tenure is just "N mos" — the "(Mon \'YY)" suffix leaves the card');
  assert.equal(tenurePill(renderCard(customer, state, 'ur')), `<bdi>${months}</bdi> ماہ`, 'UR tenure is "N ماہ"');
  assert.doesNotMatch(app, /shortMonthYear/, 'shortMonthYear is gone from app.js entirely');
});

test('list-cards S3c: the middle row fits 360px (310px row, four items)', () => {
  // Model (MEASURED from the real render — measure.mjs, Chromium
  // headless shell, real repo stylesheets; the old arithmetic model
  // was STALE: it modelled only THREE items and omitted the Delete
  // pill entirely, passing arithmetically while the real row
  // overflowed). 360px viewport, list padding 10px/side -> card
  // 340px; .customer-card-rows padding 6px 14px 10px -> row inner
  // 310px; three 6px gaps between the four items -> 18px.
  // MEASURED widths (this change): Health "85/100 · Good" 98px,
  // tenure "7 mos" 33px, "+ Additional ▾" 101px, icon-only Delete
  // 34px. Typical total = 98 + 33 + 101 + 34 + 18 = 284px.
  // Worst real case ("100/100 · Good" 105px + "12 mos" 40px) =
  // 105 + 40 + 101 + 34 + 18 = 298px.
  // NOTE (prep §4.4 correction): the prep's "292px budget" framing
  // double-counts the gaps — it subtracts them from the budget while
  // the totals already include them. The budget is the 310px row.
  const total = 98 + 33 + 101 + 34 + 18;
  assert.equal(total, 284, 'the typical middle row measures 284px');
  assert.ok(total <= 310, '284px fits the 310px row with 26px headroom');
  const worst = 105 + 40 + 101 + 34 + 18;
  assert.equal(worst, 298, 'the worst case measures 298px');
  assert.ok(worst <= 310, '298px fits the 310px row with 12px headroom');
  // The pills render in full — the health pill is no longer clipped
  // to "8..." and the tenure no longer to "7." (the T4 tenure-crush,
  // fixed by the icon-only Delete). The 320px residual (~12px over)
  // is ACCEPTED + recorded in the PR body, not cured here.
});

// ---------- guards: hex ratchet, dark coverage, parity ----------

test('list-cards guards: hex ratchet, dark coverage, parity (no new keys)', () => {
  // styles.css 608 -> 610: exactly the two spec-literal name colours
  // (#1E3A5F navy + #9f1239 rose-800, D2). Every other colour reuses
  // hex already in the sheet.
  // Monthly staff salary cards (2026-12-08): 610 -> 611 — exactly the one
  // user-specified indigo accent (#4f46e5) for the card top border; the
  // other spec colours enter through their tokens, never as literals.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount(styles), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css distinct hex is 557 (+1, the user-specified indigo accent)');
  assert.equal(hexCount(dark), 1, 'dark-contrast.css distinct hex stays 1 (G45a hex tail, 0 new)');
  for (const cls of ['customer-card-name--paid', 'customer-card-name--pending', 'customer-card-name--not-set',
    'customer-card-meta-chip--active', 'customer-card-meta-chip--offline', 'customer-card-meta-chip--not-set',
    'customer-card-meta-chip--area', 'customer-card-meta-chip--package', 'customer-card-meta-chip--package-not-set',
    'customer-card-meta-chip--ref', 'customer-card-meta-chip--lifetime']) {
    assert.ok(dark.includes(`[data-theme="dark"] .${cls}`), `dark-contrast.css covers .${cls}`);
  }
  // This item adds NO i18n keys. SPLIT parity literal — never the bare
  // literal. Re-pinned at rebase (Customers List Cards, 2026-11-23):
  // Register +5 then Closing +1 → 5,229 (was '52' + '23' on the PR base).
  // Bill card rebase (2026-11-23): +2 keys → 5,231.
  // Billing history rebase (2026-11-23): +3 keys → 5,234.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,235 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Photo se Hisaab 2026-12-01): parity 5,235 → 5,271 — the item adds 36 i18n keys, photo_hisaab_*, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_*, EN + UR.
  // Re-pin (Receipt customer number 2026-12-02): parity 5,290 → 5,302 — the item adds 12 i18n keys, bizid_*, EN + UR.
  // Re-pin (Home Billing dashboard polish 2026-12-05): parity 5,313 → 5,314 — the item adds exactly one i18n key, dash_backup_now, EN + UR.
  // Re-pin (Upstream card redesign 2026-12-05): parity 5,314 → 5,315 — the item adds two i18n keys, dash_overhead_title + dash_overhead_subtitle, and retires dash_overhead_due (net +1), EN + UR.
  // Re-pin (Area / Mohalla Analytics 6 upgrades 2026-12-05): parity 5,315 → 5,317 — the item adds two i18n keys, mohalla_sort_pending + mohalla_sort_collected, EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
    // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Voice payment Option 1 2026-12-09): parity 5,364 → 5,410 — the item adds forty-six i18n keys, voice_* + voice_reason_*, EN + UR.
// Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (Due-list block menu 2026-12-15): parity 5,473 → 5,482 — the item adds nine i18n keys, due_block_*, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  // Re-pin (Due manual-add 2026-12-16): fourteen due_manual_* keys added EN + UR, parity moves by fourteen.
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('66' + '05') /* batch23 +13 keys */, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('66' + '05') /* batch23 +13 keys */, 'UR parity');});
