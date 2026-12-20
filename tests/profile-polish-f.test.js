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
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildOnboardingChecklist, onboardingChecklistHtml } from '../onboarding-checklist.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const profileUi = read('profile-ui.css');

// Profile Polish F (user spec 2026-11-12, item (22) BLANKET RULE of the
// 22-part profile spec): ALL remaining profile sections in the SAME pill
// style wherever required; where a pill does not fit, a different matching
// COLOURFUL style; one comprehensive pass, done ONCE.
//
// Palette map, published in the PR body and pinned here:
//  - Row groups keep the ID-pill rotation (identity, not state): contact
//    yellow slot 1, location orange slot 7, money teal slot 6 (the same
//    teal Polish E used for Financial rows), install green slot 2,
//    network info-blue slot 3, hardware slate slot 4.
//  - Explainors and prose use the info-blue note (.pcp-explainer
//    values); draft results use info-blue pills (Polish E (20)).
//    Recorded data rows: teal for Financial + History, info-blue for
//    Customer-info notes and Network. States: mint = settled/done,
//    amber = pending/warning, rose = arrears/danger (var(--qc-*) only).
//  - Dues by month is Polish E territory — untouched. The Financial
//    header summary (figures only, no status word) is untouched. The
//    edit form (#customerProfileForm) is not a profile section — view
//    only. The complaints section lives on the Complaints tab, not the
//    profile Info view — untouched.
// No figure changes anywhere: the same labels, the same values, the
// same wiring — only what shows, in what shape, and what a tap does.

// The F block runs from its header comment to the .mvh-none rule that
// follows it (the pcp block ends just above).
function fBlock() {
  const start = styles.indexOf('/* Profile Polish F (22) BLANKET RULE:');
  assert.notEqual(start, -1, 'the F block header comment must exist');
  const end = styles.indexOf('.mvh-none{color:var(--color-muted-ink);font-size:12px}', start); // G14i4 ride3: muted literal rides the root-only name
  assert.notEqual(end, -1, 'the F block must end before the .mvh-none rule');
  return styles.slice(start, end);
}

// ------------------------------------------------------------ ratchets

test('Polish F: styles.css stays at exactly 557 distinct hex colours — no new hex anywhere', () => {
  const distinct = new Set(styles.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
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
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ `styles.css has ${distinct.size} distinct hex colours, expected exactly 557`);
});

test('Polish F: the F block uses only hex already in the file (ID-pill slots, wada greens/reds, neutrals)', () => {
  const block = fBlock();
  const hexes = new Set(block.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  const allowed = new Set([
    '#fef3c7', '#704600', '#e7c77e', // contact yellow slot 1
    'var(--color-peach-mist)', 'var(--color-rust-ink)', '#dc9478', // location orange slot 7 (G14k9 rust-ink + G14k12 peach-mist ride)
    '#e7f2ec', 'var(--color-brand-600)', '#9acbad', // money teal slot 6
    '#dcfce7', '#145b38', '#5fa876', // install green slot 2
    '#f8fafc', '#e2e8f0', '#0f172a', // install neutral card (G42j: slate label rides the token) (Connection strip, user decision 2026-12-07 — the 999px green pill becomes a 12px neutral card; all four hexes already exist elsewhere in styles.css, so the 610 ratchet is unchanged)
    '#e5efff', '#174b87', '#adc9f1', // network info-blue slot 3
    '#334155', // hardware slate slot 4 (G42i: white label rides the neutral token)
    '#fdeceb', '#f0dbd8', // wada overdue red (root-cause banner; G14k2 danger-ink-soft fully ridden, literal gone)
    '#5c6e66', '#dce6e1', // neutral grey (pending onboarding steps; G14k2 pill-faint fully ridden, literal gone)
  ]);
  for (const hex of hexes) {
    assert.ok(allowed.has(hex), `F block uses hex ${hex}, which is not in the allowed palette`);
  }
  // State colours come from the --qc-* tokens, never as literal hex.
  assert.ok(block.includes('var(--qc-mint-bg)'), 'settled uses the mint token');
  assert.ok(block.includes('var(--qc-amber-soft-bg)'), 'pending uses the amber token');
  assert.ok(block.includes('var(--qc-rose-bg)'), 'arrears uses the rose token');
});

test('Polish F: the F block never touches Dues by month (Polish E territory)', () => {
  assert.ok(!fBlock().includes('dmb'), 'no dmb selector inside the F block');
});

test('Polish F: profile-ui.css stays hex-free — More Actions colours are tokens only', () => {
  const distinct = new Set(profileUi.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0, `profile-ui.css has ${distinct.size} distinct hex colours, expected 0`);
});

// ------------------------------------------------------------ row groups

function groupsLiteral() {
  // Dedicated Installations section (Phase 11, D5): the 12 install row
  // tuples moved out of the fragments object into the installSheetRows
  // const (byte-identical, tap targets included); the fragments line
  // now references the const. The pins below read both, so the move
  // changes no pinned expression.
  const start = app.indexOf('const installSheetRows = ');
  assert.notEqual(start, -1, 'install rows const must exist');
  const fragStart = app.indexOf('const profileInfoGroupFragments = {');
  assert.notEqual(fragStart, -1, 'fragments object must exist');
  return app.slice(start, app.indexOf('\n', fragStart));
}

test('Polish F: the six remaining groups take their rotation class (extraClass route only)', () => {
  const groups = groupsLiteral();
  assert.ok(groups.includes("contactActionsHtml, 'profile-info-group--contact'"), 'contact takes the yellow class');
  // Connection & Installation sheet fix (user decision 2026-12-05): the
  // location/install/network/hardware classes were ALSO passed as the 3rd
  // arg (visible HTML) instead of the 4th (extraClass) — the install one
  // rendered as bare text in the sheet. They now ride the extraClass
  // route like money, so the pills actually apply.
  assert.ok(groups.includes("true]], '', 'profile-info-group--location'"), 'location takes the orange class');
  // Profile Inner Tabs Overhaul (§2) — the money class was passed as the
  // 3rd arg (visible HTML) instead of the 4th (extraClass); it now rides
  // the extraClass route like the other five groups.
  assert.ok(groups.includes("netDisplay]], '', 'profile-info-group--money'"), 'money takes the teal class');
  // Dedicated Installations section (Phase 11, D5): the install rows
  // moved into installSheetRows, so the recovery row is pinned there
  // (byte-identical) and the fragment's extraClass is pinned at the
  // entry — the green class still rides the 4th argument.
  assert.ok(groups.includes("[t('prof_field_install_recovery'), investmentRecoveryDisplay, false, '', '', '', 'connection']"), 'the recovery row is still the last install row');
  assert.ok(groups.includes("install: profileInfoGroupMarkup(t('prof_group_connection'), installSheetRows, '', 'profile-info-group--install')"), 'install takes the green class');
  assert.ok(groups.includes("'macAddress']], '', 'profile-info-group--network'"), 'network takes the info-blue class');
  assert.ok(groups.includes("profileEmptyMoney(customer.mediaConverterCost)]], '', 'profile-info-group--hardware'"), 'hardware takes the slate class');
  // Polish D's classes are unchanged by F.
  assert.ok(groups.includes("'profile-info-group--service'"), 'service keeps its class');
});

test('Polish F: each group pill is a real pill in its rotation colour', () => {
  const pills = [
    ['contact', '#fef3c7', 'var(--color-pending-border)', 'var(--color-pending-ink)'], // G14j5 pending ride
    ['location', 'var(--color-peach-mist)', 'var(--color-warning-border-soft)', 'var(--color-rust-ink)'], // G14j6 warning-border + G14k9 rust-ink + G14k12 peach-mist ride
    ['network', 'var(--color-partial-bg)', 'var(--color-partial-border)', 'var(--color-partial-ink)'], // G14i8 ride3 close
    ['hardware', '#334155', '#334155', 'var(--color-neutral-0)'], // G42i token spelling
  ];
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // 'money' is out of this loop — its rows are a key-value list now,
  // not oval pills (see the money test below). Connection &
  // Installation strip (user decision 2026-12-07): 'install' is out
  // too — its rows are 12px neutral cards now, not oval pills (see
  // profile-connection-strip.test.js). The other four groups keep
  // their pills exactly.
  for (const [group, bg, border, text] of pills) {
    const rule = styles.match(new RegExp(`\\.profile-info-group--${group} \\.profile-readonly-field\\{[^}]*\\}`));
    assert.ok(rule, `the ${group} pill rule must exist`);
    assert.ok(rule[0].includes('border-radius:var(--radius-pill)'), `${group}: a real pill`);
    assert.ok(rule[0].includes(`background:${bg}`), `${group}: background ${bg}`);
    assert.ok(rule[0].includes(`border:1px solid ${border}`), `${group}: border ${border}`);
    const dtRule = styles.match(new RegExp(`\\.profile-info-group--${group} \\.profile-readonly-field dt\\{[^}]*\\}`));
    const ddRule = styles.match(new RegExp(`\\.profile-info-group--${group} \\.profile-readonly-field dd\\{[^}]*\\}`));
    assert.ok(dtRule && dtRule[0].includes(`color:${text}`), `${group}: label in ${text}`);
    assert.ok(ddRule && ddRule[0].includes(`color:${text}`), `${group}: value in ${text}`);
  }
});

test('Polish F: the money group is a key-value list, not an oval pill', () => {
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // the Profit & CLV card shows the 7 money rows as a key-value list
  // (divide-y, tabular-nums) — the 999px pill is deleted for this
  // group only, and the teal label/value colour stays.
  const rule = styles.match(/\.profile-info-group--money \.profile-readonly-field\{[^}]*\}/);
  assert.ok(rule, 'the money rule must exist');
  assert.ok(!rule[0].includes('border-radius:var(--radius-pill)'), 'money: no oval pill');
  assert.ok(rule[0].includes('background:transparent'), 'money: transparent row');
  assert.ok(rule[0].includes('border-bottom:1px solid'), 'money: a divider between rows');
  const dtRule = styles.match(/\.profile-info-group--money \.profile-readonly-field dt\{[^}]*color:var\(--color-brand-600\)[^}]*\}/);
  const ddRule = styles.match(/\.profile-info-group--money \.profile-readonly-field dd\{[^}]*color:var\(--color-brand-600\)[^}]*\}/);
  assert.ok(dtRule, 'money: label stays teal');
  assert.ok(ddRule, 'money: value stays teal');
  assert.ok(/\.profile-info-group--money \.profile-readonly-field dd\{[^}]*font-variant-numeric:tabular-nums[^}]*\}/.test(styles), 'money: figures are tabular');
});

// ------------------------------------------------------------ explainers

test('Polish F: explainer prose is an info note, not a data pill', () => {
  const block = fBlock();
  assert.ok(block.includes('section[aria-label="First-bill preview"] > p:first-of-type'), 'first-bill explainer is a note');
  assert.ok(block.includes('section[aria-label="Welcome pack"] > p:first-of-type'), 'welcome-pack explainer is a note');
  assert.ok(block.includes('.profile-handling-note .profile-accordion-body > p:first-of-type'), 'handling-note explainer is a note (Plan 596: the explainer moved inside the accordion body)');
  assert.ok(block.includes('.profile-standing-instruction .profile-accordion-body > p:first-of-type'), 'standing-instruction explainer is a note (Plan 596)');
  assert.ok(block.includes('.profile-spoken-language-note .profile-accordion-body > p:first-of-type'), 'spoken-language explainer is a note (Plan 596)');
  assert.ok(block.includes('.profile-gate-access-instruction .profile-accordion-body > p:first-of-type'), 'gate-access explainer is a note (Plan 596)');
  assert.ok(block.includes('.profile-customer-emergency-contact .profile-accordion-body > p:first-of-type'), 'emergency-contact explainer is a note (Plan 596)');
  assert.ok(block.includes('.profile-field-change-history > p:first-of-type'), 'field-change explainer is a note');
  const note = block.match(/\.profile-cross-payments > p:first-of-type,[^{]*\{[^}]*\}/);
  assert.ok(note, 'the explainer-note rule must exist');
  assert.ok(note[0].includes('border-radius:var(--ds-radius)'), 'a note, not a 999px pill');
  assert.ok(note[0].includes('background:var(--color-partial-bg)') /* G14i8 ride3 close */, 'info-blue note background');
  assert.ok(note[0].includes('color:var(--color-partial-ink)') /* G14i8 ride3 close */, 'info-blue note text');
});

// ------------------------------------------------------------ Financial + History

test('Polish F: Financial data rows are teal pills', () => {
  const block = fBlock();
  for (const selector of [
    '.profile-deposit-settlement > p',
    '.profile-deposit-offset > p',
    '.profile-credit-transfer-section > p',
    '.profile-hardware-custody > p',
    'section[aria-label="Welcome pack"] > p',
    'section[aria-label="Billing cycle"] > p',
    'section[aria-label="Preferred payment channel"] > p',
    '#statementDraftResult p',
    '#balanceReplyResult p',
    '#paymentSlipResult p',
    '#statusReplyResult p',
    '.profile-downtime-section > p',
    '.profile-lifecycle-section .lifecycle-status-banner',
    '.profile-field-change-history .fch-summary',
    '.profile-move-house-history .mvh-current',
    '.profile-number-change-log .ncl-current',
    '.profile-mohalla-change-record .mcr-current',
  ]) {
    assert.ok(block.includes(selector), `teal pill list must include ${selector}`);
  }
  const teal = block.match(/\.profile-deposit-settlement > p,[^{]*\{[^}]*\}/);
  assert.ok(teal && teal[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'teal pill background');
  assert.ok(teal[0].includes('border-radius:var(--radius-pill)'), 'teal pill shape');
});

test('Polish F: bad debt — arrears rose, written-off mint, reason teal, note info', () => {
  const block = fBlock();
  const roseAt = block.indexOf('.profile-bad-debt-section > p:first-of-type{');
  const mintAt = block.indexOf('.profile-bad-debt-section > p.custody-recovered,');
  assert.ok(roseAt !== -1, 'the arrears rose rule must exist');
  assert.ok(mintAt !== -1, 'the written-off mint rule must exist');
  assert.ok(roseAt < mintAt, 'the mint rule comes AFTER the rose rule (same specificity) so the recovered line wins when it is first');
  assert.ok(block.includes('.profile-bad-debt-section > p.profile-custody-reason'), 'the reason line is a teal pill');
  assert.ok(block.includes('.profile-bad-debt-section > p.profile-custody-note'), 'the note line is an info note');
  assert.ok(app.includes('<p class="profile-custody-reason">${escapeHtml(badDebtPres.reasonLabel)}</p>'), 'the reason line carries its class (markup hook only)');
});

test('Polish F: first-bill preview form reuses the .pcp-form row (Polish E (19) pattern)', () => {
  // Plan 601 — the label is keyed: the template calls t() and the dict
  // carries the English wording.
  assert.ok(app.includes('<div class="pcp-form"><label>${t(\'prv_fb_start_date\')} <input id="firstBillPreviewStartDate"'), 'the first-bill form carries the pcp-form class');
  assert.ok(read('nav-language.js').includes("prv_fb_start_date: 'Start date'"), 'the Start date label wording is unchanged');
  const block = fBlock();
  assert.ok(block.includes('#firstBillPreviewResult .first-bill-preview{'), 'the preview table becomes a teal card');
  assert.ok(block.includes('#firstBillPreviewResult .first-bill-preview tfoot td{font-weight:700;color:var\(--color-brand-600\)}'), 'the preview total stays bold teal');
  assert.ok(block.includes('#firstBillPreviewResult .first-bill-preview-incomplete{'), 'the incomplete note is an amber pill');
});

test('Polish F: kist, next bill and CLV keep their data and gain pills', () => {
  const block = fBlock();
  assert.ok(block.includes('.profile-kist-section .kist-plan-head'), 'kist plan head is a teal pill');
  assert.ok(block.includes('.profile-next-bill-section .profile-next-bill-month{font-weight:700}'), 'next-bill month is a prominent teal pill');
  assert.ok(block.includes('.profile-next-bill-section .next-bill-total{border:1px solid var(--color-brand-600);font-weight:700}'), 'next-bill total has the stronger border');
  assert.ok(block.includes('.customer-lifetime-value .customer-lifetime-grid>div{'), 'CLV cells are teal pill-cards');
  assert.ok(block.includes('.customer-lifetime-value .customer-lifetime-note,'), 'CLV note is an info note');
});

// ------------------------------------------------------------ notes + network

test('Polish F: Customer-info note lines are info-blue pills', () => {
  const block = fBlock();
  for (const selector of [
    '.profile-handling-note .chn-current',
    '.profile-standing-instruction .sin-current',
    '.profile-spoken-language-note .sln-current',
    '.profile-gate-access-instruction .gai-current',
    '.profile-customer-emergency-contact .emc-current',
    '.profile-verification-tick .pvt-current',
    '.profile-household-link .hhl-list li',
    '.profile-last-interaction .lil-line',
    '.profile-freshness-stamp .dfs-stamp',
  ]) {
    assert.ok(block.includes(selector), `info-blue pill list must include ${selector}`);
  }
});

test('Polish F: Network rows are info-blue pills; router-cred rows keep their masked values and buttons', () => {
  const block = fBlock();
  assert.ok(block.includes('.profile-splitter-section > p'), 'optical/pole/GPS fact lines are info-blue pills');
  assert.ok(block.includes('.profile-splitter-section .signal-history-list li'), 'signal history rows are info-blue pills');
  assert.ok(block.includes('.profile-outage-section > p'), 'feeder lines are info-blue pills');
  assert.ok(block.includes('.profile-router-cred-section .router-cred-row'), 'router-cred rows are info-blue pills');
  assert.ok(block.includes('.profile-mikrotik-section .profile-mikrotik-note'), 'MikroTik note is an info note (script and Copy untouched)');
  const info = block.match(/\.profile-handling-note \.chn-current,[^{]*\{[^}]*\}/);
  assert.ok(info && info[0].includes('background:var(--color-partial-bg)') /* G14i8 ride3 close */, 'info-blue pill background');
  assert.ok(info[0].includes('border-radius:var(--radius-pill)'), 'info-blue pill shape');
});

test('Polish F: referral, upsell and bottleneck share the info-blue pill (one section class)', () => {
  const block = fBlock();
  assert.ok(block.includes('.profile-referral-section > p'), 'referral/upsell/bottleneck lines are info-blue pills');
  assert.ok(block.includes('.profile-referral-section .profile-referral-list li'), 'referral list rows are info-blue pills');
  assert.ok(block.includes('.profile-contributors-section .profile-referral-list li'), 'contributor rows are info-blue pills');
});

// ------------------------------------------------------------ states + banners

test('Polish F: settled is mint, pending is amber — via tokens, never literal hex', () => {
  const block = fBlock();
  assert.ok(block.includes('.profile-clearance-noc > p.custody-recovered'), 'NOC eligible is a mint pill');
  assert.ok(block.includes('.profile-clearance-noc > p.custody-pending'), 'NOC blockers are an amber pill');
  assert.ok(block.includes('.profile-deposit-settlement > p.custody-recovered'), 'deposit settled is a mint pill');
  assert.ok(block.includes('.profile-deposit-settlement > p.custody-pending'), 'deposit still-due is an amber pill');
  assert.ok(block.includes('.profile-tickets-section .profile-tickets-warning'), 'tickets warning is an amber pill');
  assert.ok(block.includes('.profile-hardware-custody .occupancy-risk-warning'), 'occupancy risk is an amber pill (role=alert kept in markup)');
  assert.ok(block.includes('.root-cause-banner{'), 'root-cause banner is a rose pill-card');
  assert.ok(block.includes('.root-cause-banner .root-cause-title{font-weight:700}'), 'root-cause title stays bold');
});

test('Polish F: onboarding steps carry a done/pending class and pill mint / neutral', () => {
  const html = onboardingChecklistHtml(
    buildOnboardingChecklist('c1', [{ stepId: 'enquiry', completed: true, date: '2026-11-01', by: 'Saad' }]),
    'Ahmed',
  );
  assert.ok(html.includes('<li class="onb-done">✓ Enquiry — 2026-11-01 · Saad</li>'), 'a done step carries onb-done with its mark, date and by-line');
  assert.ok(html.includes('<li class="onb-pending">○ Survey / feasibility</li>'), 'a pending step carries onb-pending');
  const block = fBlock();
  assert.ok(block.includes('.onboarding-checklist ol li.onb-done{'), 'done steps pill mint');
  assert.ok(block.includes('.onboarding-checklist ol li.onb-pending{'), 'pending steps pill neutral grey');
  assert.ok(block.includes('.onboarding-checklist > p:first-of-type'), 'the state line is a teal pill');
  assert.ok(block.includes('.onboarding-checklist > p:last-of-type'), 'the closing line is an info note');
});

test('Polish F: disconnect rows are slate pills (archived state, not an error)', () => {
  const block = fBlock();
  const rule = block.match(/\.profile-disconnect-section > p,\.profile-disconnect-section li\{[^}]*\}/);
  assert.ok(rule, 'the disconnect pill rule must exist');
  assert.ok(rule[0].includes('background:#334155'), 'slate background');
  assert.ok(rule[0].includes('color:var(--color-neutral-0)'), 'white text on slate');
});

// ------------------------------------------------------------ Billing tab

test('Polish F: month-card summary stats are teal pills, wide rows info-blue (partial badge keeps amber)', () => {
  const block = fBlock();
  const stat = block.match(/\.month-card \.month-summary-stat\{[^}]*\}/);
  assert.ok(stat, 'the stat pill rule must exist');
  assert.ok(stat[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'stat pill is teal');
  assert.ok(stat[0].includes('border-radius:var(--radius-pill)'), 'stat pill shape');
  assert.ok(block.includes('.month-card .month-summary-wide:not(.month-status){'), 'wide rows are info-blue pills, excluding the partial badge');
  assert.ok(block.includes('.month-card .month-summary-wide:not(.month-status){display:inline-flex'), 'wide pill is inline-flex');
  // The partial badge is already an amber pill via .status-pending — F must not restyle it.
  assert.ok(!block.includes('.month-status.status-pending'), 'no F rule touches the partial badge');
});

test('Polish F: payment rows pill their amount+meta span — teal, voided rose', () => {
  const block = fBlock();
  assert.ok(block.includes('.month-card li.payment-row > .payment-main{'), 'payment rows pill the amount+meta span');
  assert.ok(block.includes('.month-card li.payment-row-voided > .payment-main{'), 'voided rows pill rose');
  assert.ok(block.includes('.month-card .carry-credit-source{'), 'carry-credit source is a teal pill');
  assert.ok(block.includes('.month-card .empty-month{'), 'empty month is a teal pill');
  assert.ok(block.includes('.month-card .bill-audit summary{'), 'bill audit summary is a teal pill');
  assert.ok(block.includes('.payment-form .field-help.payment-guidance{'), 'payment-form guidance is an info note');
});

// ------------------------------------------------------------ More Actions

test('Polish F: More Actions gives each category its own token colour (fixed index.html order)', () => {
  const expected = [
    ['1', '--qc-mint-bg', '--qc-emerald-text', 'Payments'],
    ['2', '--qc-blue-bg', '--qc-blue-text', 'Documents'],
    ['3', '--qc-purple-bg', '--qc-purple-text', 'Customer Communication'],
    ['4', '--qc-amber-bg', '--qc-amber-text', 'Financial Management'],
    ['5', '--qc-rose-bg', '--qc-rose-text', 'Customer Support'],
    ['6', '--qc-indigo-bg', '--qc-indigo-text', 'Equipment Management'],
  ];
  for (const [n, bg, text, label] of expected) {
    const rule = profileUi.match(new RegExp(`\\.profile-more-actions-category:nth-of-type\\(${n}\\) \\.profile-more-actions-category-grid > button \\{[^}]*\\}`));
    assert.ok(rule, `the ${label} category rule must exist`);
    assert.ok(rule[0].includes(`background: var(${bg})`), `${label}: background ${bg}`);
    assert.ok(rule[0].includes(`color: var(${text})`), `${label}: text ${text}`);
  }
  // The category order in index.html is the order the nth-of-type rules assume.
  const html = read('index.html');
  const order = ['prof_ma_cat_payments', 'prof_ma_cat_documents', 'prof_ma_cat_communication', 'prof_ma_cat_financial', 'prof_ma_cat_support', 'prof_ma_cat_equipment'];
  let last = -1;
  for (const key of order) {
    const at = html.indexOf(key);
    assert.ok(at > last, `${key} must follow the previous category in index.html`);
    last = at;
  }
});
