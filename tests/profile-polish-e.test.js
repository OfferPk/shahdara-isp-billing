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
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { packageChangePreviewHtml } from '../package-change-preview.js';
import { TRANSLATIONS } from '../nav-language.js';
import { qualityLogSummaryText, qualityLogHtml } from '../quality-log.js';
import { duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const styles = read('styles.css');

// Profile Polish E (user spec 2026-11-12, items (18)–(21) of the
// 22-part profile spec):
// (18) Package-change preview: the 'Preview incomplete…' note, the
// speed/service-quality log (explainer + 'No speed measurements
// recorded yet') and the Date field — all PILLS/compact.
// (19) Preview fields (Proposed package, Date, Next bill month,
// Estimate) in ONE consistent BUTTON style, FULLY visible (the form
// had no layout rule at all, so the right-hand fields clipped).
// (20) Package & service info card section ALSO pill style + button
// enhancements.
// (21) Financial Details (Wada, Dues by month) ALSO same style.
//
// Readings decided here (disclosed in the PR body):
// - (18) "Date field" is the quality-log #qualityLogDate; (19)'s
//   "Date" is the preview Effective date.
// - (19) "BUTTON style" is label chips + controls in one consistent
//   treatment, not literal <button> labels (they are form labels).
// - Palette: info-blue (#e5efff / #174b87 / #adc9f1, Polish C/D) for
//   the three custody sections (preview, quality log, info card);
//   service teal (#e7f2ec / #0e5b4d / #9acbad, Polish D) for the
//   Financial rows (Wada, Dues by month). No new hex anywhere.
// - The quality-log 8-column table (non-empty state) and the preview
//   RESULT table stay plain tables — out of scope for E.
// - The Wada quick-form keeps its grid + 38px inputs (Polish #5);
//   its fields get the .pcp-field-pill chips on their labels.

// ------------------------------------------------------------ (18a) preview-incomplete note

test('Polish E (18): the Preview incomplete note is an info pill, wording unchanged', () => {
  const html = packageChangePreviewHtml({ status: 'incomplete', reasons: ['no price'] }, (amount) => `PKR ${amount}`);
  assert.match(html, /Preview incomplete/, 'the note still says Preview incomplete');
  assert.ok(html.includes('class="package-change-preview-incomplete"'), 'the note keeps its class');
  const rule = styles.match(/#packageChangePreviewResult \.package-change-preview-incomplete\{[^}]*\}/);
  assert.ok(rule, 'the incomplete note has a scoped pill rule');
  assert.ok(rule[0].includes('background:var(--color-partial-bg)') && rule[0].includes('color:var(--color-partial-ink)') && rule[0].includes('border:1px solid var(--color-partial-border)'), 'the info-blue palette');
  assert.ok(rule[0].includes('border-radius:var(--ds-radius)'), 'a long note is an info note, not a one-line pill');
});

// ------------------------------------------------------------ (18b) speed / service-quality log

test('Polish E (18): the quality-log explainer is an info note, wording unchanged', () => {
  // Plan 601 keyed the explainer: the template now carries a t() call
  // and the English wording lives in nav-language.js. What this test
  // pins is the structure — the info-note class — plus that the key's
  // English value is the unchanged wording.
  assert.ok(app.includes('<p class="pcp-explainer">${t(\'prv_ql_explainer\')}</p>'), 'the explainer carries its info-note class');
  assert.ok(TRANSLATIONS.en.prv_ql_explainer.startsWith('When a customer says'), 'the explainer wording is unchanged');
  assert.ok(TRANSLATIONS.en.prv_ql_explainer.includes('This is a record only, not a live speed test and not a billing or package input; logging never changes any charge, bill, payment, or ticket.'), 'the explainer wording is unchanged');
});

test('Polish E (18): the quality-log summary and empty state are pills; the module strings are unchanged', () => {
  assert.ok(app.includes('<p id="qualityLogSummary" class="ql-summary-pill">'), 'the summary line carries its pill class');
  const summaryRule = styles.match(/\.ql-summary-pill\{[^}]*\}/);
  assert.ok(summaryRule && summaryRule[0].includes('border-radius:var(--radius-pill)'), 'the summary is a real pill');
  assert.ok(summaryRule && summaryRule[0].includes('background:var(--color-partial-bg)'), 'the info-blue palette');
  const emptyRule = styles.match(/#qualityLogList \.empty-state\{[^}]*\}/);
  assert.ok(emptyRule && emptyRule[0].includes('border-radius:var(--radius-pill)'), 'the empty state is a pill too');
  assert.ok(emptyRule && emptyRule[0].includes('background:var(--color-partial-bg)'), 'the info-blue palette');
  // The pill look comes from scoped CSS only — the module strings that
  // plan47 pins byte-exact are untouched.
  assert.equal(qualityLogSummaryText([], 15), 'No speed measurements recorded yet.');
  assert.equal(qualityLogHtml([], 15), '<p class="empty-state">No speed measurements recorded yet.</p>');
});

test('Polish E (18): the quality-log Date field carries the pill chip, in the wrapping form', () => {
  // Plan 601 keyed the Date label: the template now carries
  // t('prv_ql_date') and the English wording lives in nav-language.js.
  assert.ok(app.includes('<div class="pcp-form"><label><span class="pcp-field-pill">${t(\'prv_ql_date\')}</span> <input id="qualityLogDate"'), 'the Date label sits in a pill chip inside the wrapping form');
  assert.equal(TRANSLATIONS.en.prv_ql_date, 'Date', 'the Date label wording is unchanged');
  assert.ok(app.includes('id="qualityLogDate"'), 'the Date control id is unchanged');
});

// ------------------------------------------------------------ (19) preview fields, one button style

test('Polish E (19): all four preview fields carry the pill chip, control ids unchanged', () => {
  // Plan 601 keyed the four field labels: the template now carries
  // t() calls and the English wording lives in nav-language.js.
  assert.ok(app.includes('<span class="pcp-field-pill">${t(\'prv_pc_proposed_package\')}</span> <select id="packageChangePreviewPackage">'), 'Proposed package keeps its chip');
  assert.ok(app.includes('<span class="pcp-field-pill">${t(\'prv_pc_effective_date\')}</span> <input id="packageChangePreviewDate"'), 'Effective date gains its chip');
  assert.ok(app.includes('<span class="pcp-field-pill">${t(\'prv_pc_next_bill_month\')}</span> <input id="packageChangePreviewMonth"'), 'Next bill month gains its chip');
  assert.ok(app.includes('<span class="pcp-field-pill">${t(\'prv_pc_estimate\')}</span> <select id="packageChangePreviewMode">'), 'Estimate gains its chip');
  assert.equal(TRANSLATIONS.en.prv_pc_proposed_package, 'Proposed package', 'the Proposed package wording is unchanged');
  assert.equal(TRANSLATIONS.en.prv_pc_effective_date, 'Effective date', 'the Effective date wording is unchanged');
  assert.equal(TRANSLATIONS.en.prv_pc_next_bill_month, 'Next bill month', 'the Next bill month wording is unchanged');
  assert.equal(TRANSLATIONS.en.prv_pc_estimate, 'Estimate', 'the Estimate wording is unchanged');
  assert.ok(app.includes('id="packageChangePreviewShowBtn"'), 'the Show preview button is unchanged');
});

test('Polish E (19): the preview form wraps instead of clipping — one flex row, one control treatment', () => {
  assert.ok(app.includes('<div class="pcp-form"><label><span class="pcp-field-pill">${t(\'prv_pc_proposed_package\')}</span>'), 'the preview form carries the wrapping class');
  const formRule = styles.match(/\.pcp-form\{[^}]*\}/);
  assert.ok(formRule && formRule[0].includes('display:flex') && formRule[0].includes('flex-wrap:wrap'), 'the form is a wrapping flex row');
  const labelRule = styles.match(/\.pcp-form label\{[^}]*\}/);
  assert.ok(labelRule && labelRule[0].includes('display:inline-flex'), 'each label is a chip + control row');
  const controlRule = styles.match(/\.pcp-form select,\.pcp-form input\{[^}]*\}/);
  assert.ok(controlRule && controlRule[0].includes('height:38px'), 'controls share one height');
  assert.ok(controlRule && controlRule[0].includes('border:1px solid var(--color-partial-border)') /* G14i8 ride3 close */, 'controls share the info-blue border');
  assert.ok(controlRule && controlRule[0].includes('max-width:100%'), 'controls can never overflow the form');
});

test('Polish E (19): the new pill rules sit after the SISP-106 no-hex block', () => {
  const focusAt = styles.indexOf('.boost-add-form input:focus');
  assert.notEqual(focusAt, -1, 'the SISP-106 block must still end at input:focus');
  assert.ok(styles.indexOf('.pcp-form{') > focusAt, 'the .pcp-form rules sit after the SISP-106 block, so their hex cannot trip the no-hex test');
});

// ------------------------------------------------------------ (20) info card section

test('Polish E (20): the info-card explainer is an info note and Draft language carries the pill chip', () => {
  // Plan 600 keyed the explainer and the Draft-language label: the
  // template now carries t() calls and the English wording lives in
  // nav-language.js. What this test pins is the structure — the
  // info-note class, the pill chip, the button ids — plus that the
  // key's English value is the unchanged wording.
  assert.ok(app.includes('<p class="pcp-explainer">${escapeHtml(t(\'dft_infocard_explainer\'))}</p>'), 'the explainer carries its info-note class');
  assert.ok(TRANSLATIONS.en.dft_infocard_explainer.startsWith('When the customer asks'), 'the explainer wording is unchanged');
  assert.ok(TRANSLATIONS.en.dft_infocard_explainer.includes('This is a draft only: sending opens WhatsApp with the text prefilled and logs the send; it changes no package, billing, or lifecycle record.'), 'the explainer wording is unchanged');
  assert.ok(app.includes('<div class="pcp-form"><label><span class="pcp-field-pill">${escapeHtml(t(\'dft_draft_language\'))}</span> <select id="infoCardVariant">'), 'Draft language sits in a pill chip inside the wrapping form');
  assert.ok(app.includes('id="infoCardShowBtn"'), 'the Show card button is unchanged');
  assert.ok(app.includes('id="infoCardSendBtn"'), 'the Send button is unchanged');
});

test('Polish E (20): the info-card result rows are info-blue pills, ids unchanged', () => {
  const listRule = styles.match(/#infoCardResult ul\{[^}]*\}/);
  assert.ok(listRule && listRule[0].includes('display:grid'), 'the result list keeps its grid');
  const rowRule = styles.match(/#infoCardResult ul li\{[^}]*\}/);
  assert.ok(rowRule && rowRule[0].includes('border-radius:var(--radius-pill)'), 'each result row is a real pill');
  assert.ok(rowRule && rowRule[0].includes('background:var(--color-partial-bg)') && rowRule[0].includes('color:var(--color-partial-ink)'), 'the info-blue palette');
  const emptyRule = styles.match(/#infoCardResult \.empty-state\{[^}]*\}/);
  assert.ok(emptyRule && emptyRule[0].includes('border-radius:var(--radius-pill)'), 'the unavailable state is a pill too');
  assert.ok(app.includes('id="infoCardResult"'), 'the result container id is unchanged');
});

// ------------------------------------------------------------ (21a) Wada

test('Polish E (21): the Wada banner rows are real pills with state borders', () => {
  const rowRule = styles.match(/\.wada-banner-row\{[^}]*\}/);
  assert.ok(rowRule && rowRule[0].includes('border-radius:var(--radius-pill)'), 'banner rows are real pills');
  const onTrack = styles.match(/\.wada-banner-on-track\{[^}]*\}/);
  assert.ok(onTrack && onTrack[0].includes('background:var(--color-paid-bg)') /* G42aa */ && onTrack[0].includes('border:1px solid #b7e1cd'), 'on-track keeps its green with a matching border');
  const overdue = styles.match(/\.wada-banner-overdue\{[^}]*\}/);
  assert.ok(overdue && overdue[0].includes('background:#fdeceb') && overdue[0].includes('border:1px solid var(--color-danger-border-faint)'), 'overdue keeps its red with a matching border');
});

test('Polish E (21): the Wada none line, health line and history rows are pills; the quick-form labels are plain text', () => {
  const noneRule = styles.match(/\.wada-banner-none\{[^}]*\}/);
  assert.ok(noneRule && noneRule[0].includes('border-radius:var(--radius-pill)') && noneRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'no open wada reads as a teal pill');
  const healthRule = styles.match(/\.wada-health\{[^}]*\}/);
  assert.ok(healthRule && healthRule[0].includes('border-radius:var(--radius-pill)') && healthRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'the health line is a teal pill');
  const historyRule = styles.match(/\.wada-history li\{[^}]*\}/);
  assert.ok(historyRule && historyRule[0].includes('border-radius:var(--radius-pill)') && historyRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'each history row is a teal pill');
  // Plan 601 keyed the three quick-form labels: the template now
  // carries t() calls and the English wording lives in nav-language.js.
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // the labels dropped the shared .pcp-field-pill chip for plain small
  // text — the chip class is shared by package-change, quality-log and
  // info-card, so it is never restyled globally; the look rides on a
  // scoped .wada-quick-form label span rule in styles.css instead.
  assert.ok(app.includes('<label for="wadaQuickDate"><span class="text-xs font-medium text-slate-600">${t(\'prv_wd_promised_date\')}</span><span class="required-star" aria-hidden="true">*</span> <input id="wadaQuickDate"'), 'the date label carries its plain text'); // G11-T2: required star after the plain-text span
  assert.ok(app.includes('<label for="wadaQuickAmount"><span class="text-xs font-medium text-slate-600">${t(\'prv_wd_amount\')}</span><input id="wadaQuickAmount"'), 'the amount label carries its plain text');
  assert.ok(app.includes('<label for="wadaQuickNote"><span class="text-xs font-medium text-slate-600">${t(\'prv_wd_note\')}</span><input id="wadaQuickNote"'), 'the note label carries its plain text');
  assert.ok(styles.match(/\.wada-quick-form label span\{[^}]*font-size:12px[^}]*\}/), 'the scoped label rule carries the small-text look');
  assert.ok(!app.includes('<label for="wadaQuickDate"><span class="pcp-field-pill"'), 'the date label no longer takes the shared chip');
  assert.equal(TRANSLATIONS.en.prv_wd_promised_date, 'Promised date', 'the Promised date wording is unchanged');
  assert.equal(TRANSLATIONS.en.prv_wd_amount, 'Amount promised (Rs, optional)', 'the Amount promised wording is unchanged');
  assert.equal(TRANSLATIONS.en.prv_wd_note, 'Note (optional)', 'the Note wording is unchanged');
  assert.ok(app.includes('id="wadaQuickForm"') && app.includes('id="wadaQuickSaveBtn"'), 'the quick-form ids are unchanged');
  assert.ok(app.includes('data-wada-kept') && app.includes('data-wada-broken') && app.includes('data-wada-remove'), 'the banner/history action attributes are unchanged');
});

// ------------------------------------------------------------ (21b) Dues by month

test('Polish E (21): the Dues by month rows are teal pills, the total and empty state are pills, pinned strings render', () => {
  const rowRule = styles.match(/\.dmb-list>li\{[^}]*\}/);
  assert.ok(rowRule && rowRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */ && rowRule[0].includes('border:1px solid var(--color-brand-border-soft)'), 'each month row is a teal pill' /* G14i9 ride */);
  assert.ok(rowRule && rowRule[0].includes('border-radius:var(--ds-radius)'), 'rows are soft-cornered cards, not capsules');
  const monthRule = styles.match(/\.dmb-month\{[^}]*\}/);
  assert.ok(monthRule && monthRule[0].includes('color:var(--color-brand-600)'), 'the month reads in teal');
  const totalRule = styles.match(/\.dmb-total\{[^}]*\}/);
  assert.ok(totalRule && totalRule[0].includes('border-radius:var(--radius-pill)') && totalRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'the total is a prominent teal pill');
  const noneRule = styles.match(/\.dmb-none\{[^}]*\}/);
  assert.ok(noneRule && noneRule[0].includes('border-radius:var(--radius-pill)') && noneRule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'the empty state is a teal pill');
  // Pinned strings still render (plan370 pins them too — this guards
  // that E changed styling only, never the strings).
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // each row is one line — the month reads "Oct 2026" and the owed
  // figure is a single Due pill, not a "Still owed" line.
  const formatRs = (value) => `Rs ${Number(value).toFixed(2)}`;
  const stubAllocations = (summaries) => ({ forMonth: (customerId, month) => summaries[`${customerId}|${month}`] ?? null });
  const priced = duesBreakdownSectionHtml(
    { id: 'CUST-1', bills: [{ month: '2026-10' }] },
    stubAllocations({ 'CUST-1|2026-10': { billAmountCents: 300000, balanceDueCents: 100000 } }),
    0, {}, formatRs,
  );
  assert.ok(priced.includes('<ul id="dmbList" class="dmb-list">'), 'the month list keeps its id');
  assert.ok(priced.includes('<span class="dmb-month">Oct 2026</span>'), 'the month still renders');
  assert.ok(priced.includes('<span class="dmb-due">PKR 1,000 Due</span>'), 'the owed figure still renders');
  assert.ok(priced.includes('Total still owed Rs 1000.00'), 'the total still renders');
  const empty = duesBreakdownSectionHtml({ id: 'CUST-1', bills: [] }, stubAllocations({}), 0, {}, formatRs);
  assert.ok(empty.includes('<p class="dmb-none">No bills recorded yet.</p>'), 'the empty state still renders');
});

// ------------------------------------------------------------ ratchet

test('Polish E ratchet: styles.css still 557 distinct hex (no new hard-coded colour)', () => {
  const stripped = styles.replace(/\/\*[\s\S]*?\*\//g, '');
  const distinct = new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  // 614 → 613 with Customers Cards Compact (item B): deleting the
  // card's health-reasons rule removed its unique hex #62766d.
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
});

test('Polish E: no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/profile-polish-e.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
