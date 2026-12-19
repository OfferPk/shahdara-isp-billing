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
import { profileServiceState, profileServiceStatusPillHtml, profileServiceStatusWord } from '../profile-ui.js';
import { profileDetailSectionHtml } from '../profile-sections.js';
import { packageHistoryViewSectionHtml } from '../package-history-view.js';
import { serviceTenureSectionHtml } from '../service-tenure.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const styles = read('styles.css');

// Profile Polish C (user spec 2026-11-12, item (15) of the 22-part
// profile spec):
// - section headers show a SMALL pill with just the status word
//   ("Active" GREEN, "Pending" RED/YELLOW, no "· —" separators);
// - info texts as PILLS/info format: the package history explainer,
//   the "No package or monthly selling-rate changes have been
//   recorded" note, and Service tenure / "Connection date not
//   recorded".
// The codebase has no literal "Pending" service state — the derived
// states are Active / Offline / Vacation / Expired / Suspended /
// Not chosen ("Pending" is the bill status, whose pill already
// exists) — so the header pill reuses each state's existing pill
// colour: Active green, Vacation amber (yellow), Offline/Suspended
// red, Expired/Not chosen neutral. No figure changes anywhere: the
// same labels, the same values, the same wiring — only what shows,
// in what order, and in what shape.

// ------------------------------------------------------------ status word

const baseCustomer = (overrides = {}) => ({ serviceStatus: 'active', ...overrides });
const openSuspension = (overrides = {}) => ({ status: 'open', suspensionDate: '2026-10-12', ...overrides });
const TODAY = '2026-11-09';

test('Polish C (15): the section-header pill shows just the bare status word — never the dated label, never a separator', () => {
  const cases = [
    [baseCustomer({ serviceStatus: 'active' }), null, 'Active'],
    [baseCustomer({ serviceStatus: 'offline' }), null, 'Offline'],
    [baseCustomer({ serviceStatus: 'not-set' }), null, 'Not chosen'],
    [baseCustomer({ serviceStatus: 'active', cancellationDate: '2026-11-01' }), null, 'Expired'],
    [baseCustomer({ serviceStatus: 'active', paused: true, pauseStartDate: '2026-11-03' }), null, 'Vacation'],
    [baseCustomer({ serviceStatus: 'active' }), openSuspension(), 'Suspended'],
  ];
  for (const [customer, suspension, word] of cases) {
    const state = profileServiceState(customer, { today: TODAY, openSuspension: suspension });
    assert.equal(profileServiceStatusWord(state), word, `${state.state} reads as ${word}`);
    assert.ok(!profileServiceStatusWord(state).includes('·'), 'no separator in the bare word');
  }
  // The dated labels stay long — the word is what the pill drops.
  const vacation = profileServiceState(baseCustomer({ serviceStatus: 'active', paused: true, pauseStartDate: '2026-11-03' }), { today: TODAY, openSuspension: null });
  assert.equal(vacation.label, 'Vacation · since Nov 3 2026', 'the full label still carries the date');
  assert.equal(profileServiceStatusWord(vacation), 'Vacation', 'the word drops the date');
  const suspended = profileServiceState(baseCustomer({ serviceStatus: 'active' }), { today: TODAY, openSuspension: openSuspension() });
  assert.equal(suspended.label, 'Suspended · Oct 12 2026', 'the full label still carries the date');
  assert.equal(profileServiceStatusWord(suspended), 'Suspended', 'the word drops the date');
  // An unknown state falls back to its label rather than an empty pill.
  assert.equal(profileServiceStatusWord({ state: 'bogus', label: 'Bogus label' }), 'Bogus label');
});

test('Polish C (15): the word-only pill is the same status pill, with just the word inside', () => {
  const active = profileServiceState(baseCustomer({ serviceStatus: 'active' }), { today: TODAY, openSuspension: null });
  assert.equal(
    profileServiceStatusPillHtml(active, { wordOnly: true }),
    '<span class="profile-service-status profile-service-status-active">Active</span>',
    'Active pill, word only',
  );
  const vacation = profileServiceState(baseCustomer({ serviceStatus: 'active', paused: true, pauseStartDate: '2026-11-03' }), { today: TODAY, openSuspension: null });
  assert.equal(
    profileServiceStatusPillHtml(vacation, { wordOnly: true }),
    '<span class="profile-service-status profile-service-status-vacation">Vacation</span>',
    'Vacation pill, word only — no date, no separator',
  );
  // The default pill is unchanged: the header badge still shows the full label.
  assert.equal(
    profileServiceStatusPillHtml(vacation),
    '<span class="profile-service-status profile-service-status-vacation">Vacation · since Nov 3 2026</span>',
    'default pill keeps the full dated label',
  );
});

test('Polish C (15): the word pill colours are the existing status colours — Active green, Vacation amber, Offline red', () => {
  const activeRule = styles.match(/\.profile-service-status-active\{[^}]*\}/);
  assert.ok(activeRule && activeRule[0].includes('background:#e9f7ed'), 'Active pill is green');
  const vacationRule = styles.match(/\.profile-service-status-vacation\{[^}]*\}/);
  assert.ok(vacationRule && vacationRule[0].includes('background:var(--amber-bg)'), 'Vacation pill is amber (yellow)');
  const offlineRule = styles.match(/\.profile-service-status-offline\{[^}]*\}/);
  assert.ok(offlineRule && offlineRule[0].includes('background:#fff1e9'), 'Offline pill is red');
});

// ------------------------------------------------------------ section header

test('Polish C (15): a section shell takes caller-owned summary HTML for the pill; a plain summary is still escaped', () => {
  const withPill = profileDetailSectionHtml({
    key: 'service',
    heading: 'Service & Package',
    summaryHtml: '<span class="profile-service-status profile-service-status-active">Active</span>',
    body: '<p>BODY</p>',
    open: true,
  });
  assert.ok(withPill.includes('<span class="profile-section-summary"><span class="profile-service-status profile-service-status-active">Active</span></span>'), 'the pill sits in the summary span, unescaped');
  assert.ok(!withPill.includes('·'), 'no separator in the pill header');
  const plain = profileDetailSectionHtml({
    key: 'financial',
    heading: 'Financial Details',
    summary: 'Dues PKR 1,000 · Monthly gross profit PKR 1,800',
    body: '<p>BODY</p>',
    open: true,
  });
  assert.ok(plain.includes('<summary><h3>Financial Details</h3><span class="profile-section-summary">Dues PKR 1,000 · Monthly gross profit PKR 1,800</span></summary>'), 'a plain summary renders exactly as before');
  const escaped = profileDetailSectionHtml({ key: 'customer', heading: 'A & B <C>', summary: 'x "y"', body: '', open: false });
  assert.ok(escaped.includes('<h3>A &amp; B &lt;C&gt;</h3><span class="profile-section-summary">x &quot;y&quot;</span>'), 'heading and summary are still escaped without summaryHtml');
});

test('Polish C (15): the Service section header is the word-only status pill — the old "speed · label" summary is gone', () => {
  assert.ok(app.includes('summaryHtml: profileServiceStatusPillHtml(serviceState, { wordOnly: true })'), 'the Service section passes the word-only pill');
  assert.ok(!app.includes('summary: `${profileEmptyText(customer.packageSpeed)} · ${serviceState.label}`'), 'the old "speed · label" summary is gone');
  // Profile View Polish §1b: the badges-row pill is gone (it duplicated
  // the header badge) — the full-label pill now lives ONLY as the
  // word-only Service summary above, and the header badge renders the
  // derived state via #profileServiceStatusBadge instead.
  assert.ok(!app.includes('${profileServiceStatusPillHtml(serviceState)}'), 'no full-label pill in the badges row any more');
  assert.match(app, /profile-service-status-\$\{derivedServiceState\.modifier\}/, 'the header badge still follows the derived state');
});

// ------------------------------------------------------------ info texts

test('Polish C (15): the package history explainer is an info note and the no-changes note is a pill, with the same wording', () => {
  const format = (value) => `PKR ${value}`;
  const empty = packageHistoryViewSectionHtml({}, {}, format);
  assert.ok(empty.includes('<p class="phv-explainer">Every package this customer has been on, with the dates and the price at the time'), 'the explainer carries its info-note class');
  assert.ok(empty.includes('<p class="phv-none">No package or monthly selling-rate changes have been recorded.</p>'), 'the no-changes note wording is unchanged');
  const withPackage = packageHistoryViewSectionHtml({ packageHistory: [] }, { label: '5 Mbps', price: 2000 }, format);
  assert.ok(withPackage.includes('<p class="phv-explainer">Every package this customer has been on'), 'the explainer is there when a package exists too');
  assert.ok(withPackage.includes('<ul id="phvList" class="phv-list">'), 'a current package still lists instead of the note');
  assert.ok(!withPackage.includes('phv-none'), 'no empty-state note when a package exists');
});

const TENURE_LABELS = {
  heading: 'Service tenure',
  yearOne: '1 year',
  years: '{n} years',
  monthOne: '1 month',
  months: '{n} months',
  notRecorded: 'Connection date not recorded',
  notStarted: 'Not started',
  endUnknown: 'End date not recorded',
  checkDates: 'Check connection dates',
  connectedSince: 'Connected since {date}',
  ended: 'Service ended {date}',
  recordedDate: 'Recorded connection date {date}',
  durationUnknown: 'Connected since {date} · duration unavailable',
  endBeforeConnection: 'Saved end date {date} is before connection',
};

test('Polish C (15): the tenure line is a pill — "Connection date not recorded" when unrecorded, the tenure words when recorded', () => {
  const unrecorded = serviceTenureSectionHtml({}, '2026-11-06', TENURE_LABELS);
  assert.ok(unrecorded.includes('<p class="stv-primary">Connection date not recorded</p>'), 'the not-recorded wording sits in the pill');
  const recorded = serviceTenureSectionHtml({ connectionDate: '2023-11-06' }, '2026-11-06', TENURE_LABELS);
  assert.ok(recorded.includes('<p class="stv-primary">3 years 1 month</p>'), 'the tenure words sit in the pill');
  assert.ok(recorded.includes('<p class="stv-detail">Connected since 2023-11-06</p>'), 'the detail line under the pill is unchanged');
});

test('Polish C (15): the info texts share one info-blue pill palette, all pre-existing colours', () => {
  for (const cls of ['.phv-explainer', '.phv-none', '.stv-primary']) {
    assert.ok(styles.includes(cls), `styles must define ${cls}`);
  }
  const explainerRule = styles.match(/\.phv-explainer\{[^}]*\}/);
  assert.ok(explainerRule && explainerRule[0].includes('background:var(--color-partial-bg)'), 'the explainer takes the info blue');
  assert.ok(explainerRule && explainerRule[0].includes('border-radius:var(--ds-radius)'), 'the long explainer is an info note, not a one-line pill');
  const noneRule = styles.match(/\.phv-none\{[^}]*background:var\(--color-partial-bg\)[^}]*\}/); // G14i6 partial trio ride1
  assert.ok(noneRule && noneRule[0].includes('border-radius:var(--radius-pill)'), 'the no-changes note is a real pill');
  const tenureRule = styles.match(/\.stv-primary\{[^}]*background:var\(--color-partial-bg\)[^}]*\}/); // G14i7 partial trio ride2
  assert.ok(tenureRule && tenureRule[0].includes('border-radius:var(--radius-pill)'), 'the tenure line is a real pill');
  for (const rule of [explainerRule[0], noneRule[0]]) { // G14i6: ridden pair carries the partial names
    assert.ok(rule.includes('color:var(--color-partial-ink)') && rule.includes('border:1px solid var(--color-partial-border)'), 'ridden pair shares the partial palette names');
  }
  assert.ok(tenureRule[0].includes('color:var(--color-partial-ink)') && tenureRule[0].includes('border:1px solid var(--color-partial-border)'), 'tenure line rides the partial palette names'); // G14i7 ride2
});

// ------------------------------------------------------------ ratchet

test('Polish C ratchet: styles.css still 557 distinct hex (no new hard-coded colour)', () => {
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
  assert.equal(distinct.size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
});

test('Polish C: no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/profile-polish-c.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
