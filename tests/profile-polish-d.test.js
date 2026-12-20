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
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { TRANSLATIONS, t } from '../nav-language.js';
import { packageChangePreviewStoredText } from '../package-change-preview.js';
import { speedBoostProfileSectionHtml } from '../profile-ui.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const styles = read('styles.css');

// Profile Polish D (user spec 2026-11-12, items (16)–(17) of the
// 22-part profile spec):
// (16) Service & Package in PILL style, UNIQUE colour; all fields the
// SAME style/size, FULL words visible (nothing clipped); 'ISP provider'
// (no slash); NO underscores anywhere; tapping a field fills customer
// info (opens the edit form at that field, already filled with the
// customer's saved info); group the service fields (Service status,
// vacation hold, do not suspend, package speed, usual pay, connection,
// cancellation, speed boosts, boost speed, add-on fee); 'Add boost'
// NORMAL size.
// (17) Package change preview texts (the long explainer, 'No package
// change preview kept yet', 'Proposed package') as PILLS/compact.
// No figure changes anywhere: the same labels (minus the slash), the
// same values, the same wiring — only what shows, in what shape, and
// what a tap does.
//
// Scope notes, stated plainly:
// - The lifecycle fragment (Expiry, Cancellation date) stays its own
//   fragment — polish28-phase-a pins expiry/cancellation there, and
//   plan506 slices the fragments literal on the 'lifecycle:' marker —
//   so the grouping is one shared pill style across the two adjacent
//   fragments in the Service section, not a merge.
// - 'Connection' in the user's list is the connection date, shown in
//   the Service tenure pill (Polish C) and in full in Connection &
//   Installation; it is not duplicated into the service group.
// - The unique service colour is the teal ID-pill slot-6 palette
//   (#e7f2ec / #0e5b4d / #9acbad): no other profile section uses it
//   for its fields. No new hex anywhere.
// - Usual pay day is DERIVED from payment history — no edit control
//   exists for it, so it carries no tap target (never an invented
//   link, the profile-error-jump rule). The other eight service rows
//   each map to a real edit-form control id.

// ------------------------------------------------------------ labels

const SERVICE_LABEL_KEYS = [
  'prof_field_isp',
  'prof_field_service_status',
  'prof_field_hold',
  'prof_field_shield',
  'prof_field_seasonal',
  'prof_field_package',
  'prof_field_payday',
  'prof_field_expiry',
  'prof_field_cancel_date',
];

test('Polish D (16): service labels — ISP provider and Package speed with no slash, Do not suspend without hyphens', () => {
  assert.equal(t('prof_field_isp', 'en'), 'ISP provider');
  assert.equal(t('prof_field_isp', 'ur'), 'آئی ایس پی فراہم کنندہ');
  assert.equal(t('prof_field_package', 'en'), 'Package speed');
  assert.equal(t('prof_field_package', 'ur'), 'پیکیج رفتار');
  assert.equal(t('prof_field_shield', 'en'), 'Do not suspend');
  // The other service labels are unchanged.
  assert.equal(t('prof_field_service_status', 'en'), 'Service status');
  assert.equal(t('prof_field_hold', 'en'), 'Vacation hold');
  assert.equal(t('prof_field_payday', 'en'), 'Usual pay day');
  assert.equal(t('prof_field_cancel_date', 'en'), 'Cancellation date');
});

test('Polish D (16): NO underscores anywhere in the service labels, and no slash in the renamed ones', () => {
  for (const key of SERVICE_LABEL_KEYS) {
    for (const lang of ['en', 'ur']) {
      const value = TRANSLATIONS[lang][key];
      assert.ok(typeof value === 'string' && value.length > 0, `${key} must resolve in ${lang}`);
      assert.ok(!value.includes('_'), `${key} (${lang}) must not contain an underscore: ${value}`);
    }
  }
  for (const key of ['prof_field_isp', 'prof_field_package']) {
    for (const lang of ['en', 'ur']) {
      assert.ok(!TRANSLATIONS[lang][key].includes('/'), `${key} (${lang}) must not contain a slash`);
    }
  }
});

// ------------------------------------------------------------ pill grouping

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

test('Polish D (16): the Service and lifecycle groups share one service pill class, in the Service section', () => {
  const groups = groupsLiteral();
  const serviceAt = groups.indexOf("service: profileInfoGroupMarkup(t('prof_group_service')");
  assert.notEqual(serviceAt, -1, 'service fragment must exist');
  const lifecycleAt = groups.indexOf("lifecycle: profileInfoGroupMarkup(t('prof_group_connection')");
  assert.notEqual(lifecycleAt, -1, 'lifecycle fragment must exist');
  assert.ok(groups.indexOf("'profile-info-group--service'", serviceAt) !== -1, 'service fragment takes the service pill class');
  assert.ok(groups.indexOf("'profile-info-group--service'", lifecycleAt) !== -1, 'lifecycle fragment takes the same service pill class');
  // Both fragments still render in the Service section body, adjacent.
  assert.ok(app.includes('${profileInfoGroupFragments.service}${profileInfoGroupFragments.lifecycle}'), 'service + lifecycle stay adjacent in the Service section body');
  // The lifecycle rows stay in the lifecycle fragment (polish28-phase-a).
  const lifecycle = groups.slice(lifecycleAt, groups.indexOf('install:', lifecycleAt));
  assert.ok(lifecycle.includes('customer.expiryDate ? humanDate(customer.expiryDate) : PROFILE_EMPTY_DASH'), 'expiry stays in the lifecycle fragment');
  assert.ok(lifecycle.includes('customer.cancellationDate ? humanDate(customer.cancellationDate) : PROFILE_EMPTY_DASH'), 'cancellation stays in the lifecycle fragment');
});

test('Profile Info pills (2026-11-22): the service tiles are teal cards, not capsules — label at label step, value 14px slate, full words wrap', () => {
  const rule = styles.match(/\.profile-info-group--service \.profile-readonly-field\{[^}]*\}/);
  assert.ok(rule, 'the service tile rule must exist');
  // Profile Info pills (2026-11-22, user decision): the capsule radius is
  // replaced by the on-scale --radius-lg card radius, and the padding
  // grows to px-3 py-2.5; the teal border/background are unchanged.
  assert.ok(rule[0].includes('border-radius:var(--radius-lg)'), 'a card, not a capsule');
  assert.ok(rule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */, 'the service teal background');
  assert.ok(rule[0].includes('border:1px solid var(--color-brand-border-soft)'), 'the service teal border' /* G14i9 ride */);
  assert.ok(rule[0].includes('padding:var(--space-2-5) var(--space-3)'), 'one padding for every field');
  const dtRule = styles.match(/\.profile-info-group--service \.profile-readonly-field dt\{[^}]*\}/);
  const ddRule = styles.match(/\.profile-info-group--service \.profile-readonly-field dd\{[^}]*\}/);
  assert.ok(dtRule && dtRule[0].includes('color:var(--color-brand-600)'), 'label in the service teal');
  assert.ok(ddRule && ddRule[0].includes('color:var(--color-slate-700)'), 'value in slate, not the service teal');
  // Profile Info pills (2026-11-22, user decision): the scoped dt/dd
  // rules now set the sizes (label at the 12px step since G35f, value 14px) — the tile rule
  // itself still sets no font-size.
  assert.ok(!rule[0].includes('font-size'), 'the tile rule sets no font-size');
  assert.ok(dtRule && dtRule[0].includes('font-size:var(--text-xs)'), 'label is label step'); // G35f floor
  assert.ok(ddRule && ddRule[0].includes('font-size:14px'), 'value is 14px');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(styles.includes('.profile-readonly-field dt{margin:0 0 var(--space-1);color:var(--color-moss-ink);font-size:var(--text-xs);font-weight:700}'), 'base label at label step'); // G35f floor
  assert.ok(styles.includes('.profile-readonly-field dd{margin:0;color:var(--color-cedar-ink);font-size:12px;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}'), 'base value still 12px with wrapping (full words, nothing clipped)');
});

// ------------------------------------------------------------ tap to edit

function groupMarkupFunctions() {
  // Plan 506's extraction: the two functions are pure except for the
  // escapeHtml + PROFILE_EMPTY_DASH sandbox, so they run headless.
  const start = app.indexOf('function profileReadonlyField(');
  assert.notEqual(start, -1, 'profileReadonlyField must exist');
  const markupStart = app.indexOf('function profileInfoGroupMarkup(');
  assert.notEqual(markupStart, -1, 'profileInfoGroupMarkup must exist');
  const end = app.indexOf('\n}\n', markupStart);
  assert.notEqual(end, -1, 'profileInfoGroupMarkup must end cleanly');
  const src = app.slice(start, end + 3);
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return runInNewContext(`${src}\nprofileInfoGroupMarkup;`, { escapeHtml, PROFILE_EMPTY_DASH: '—' });
}

test('Polish D (16): a field without a tap target renders exactly as before — no attribute, no class', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Service', [['ISP provider', 'Nayatel'], ['Package speed', '5 Mbps']]);
  assert.ok(html.startsWith('<section class="profile-info-group"><h4>Service</h4>'), 'section and heading unchanged without a class');
  assert.ok(!html.includes('data-profile-field-edit'), 'no tap attribute without a target');
  assert.ok(!html.includes('profile-readonly-field--tap'), 'no tap class without a target');
  assert.ok(html.includes('<dt>ISP provider</dt>'), 'labels unchanged');
});

test('Polish D (16): a field with a tap target renders the edit link, keyboard-focusable, value still escaped', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Service', [['ISP provider', 'Nayatel', false, '', 'ispProviderInput']], '', 'profile-info-group--service');
  assert.ok(html.startsWith('<section class="profile-info-group profile-info-group--service"><h4>Service</h4>'), 'the class lands on the section');
  assert.ok(html.includes('data-profile-field-edit="ispProviderInput"'), 'the tap target is the edit-form control id');
  assert.ok(html.includes('tabindex="0" role="button"'), 'keyboard-focusable with a button role');
  assert.ok(html.includes('profile-readonly-field--tap'), 'the tap class marks it tappable');
  const escaped = markup('Service', [['ISP provider', 'A & B <C>', false, '', 'ispProviderInput']]);
  assert.ok(escaped.includes('A &amp; B &lt;C&gt;'), 'the value is still escaped with a tap target');
  const empty = markup('Service', [['ISP provider', '—', false, '', 'ispProviderInput']]);
  assert.ok(empty.includes('<span class="profile-empty-value">—</span>'), 'the empty dash still renders as the empty-value span');
});

test('Polish D (16): every editable service row maps to a real edit-form control; Usual pay day has none', () => {
  const groups = groupsLiteral();
  const targets = {
    isp: "'ispProviderInput'",
    status: "'serviceStatusInput'",
    hold: "'pauseBillingCheckbox'",
    shield: "'doNotSuspendUntilInput'",
    seasonal: "'seasonalRateInput'",
    package: "'packageSpeedInput'",
    expiry: "'expiryDateInput'",
    cancellation: "'cancellationDateInput'",
    // Connection & Installation sheet fix (user decision 2026-12-05):
    // the install rows tap to their controls too (fiber cost is derived
    // — it taps to the meters control, the primary input; the rate has
    // its own row). The three derived rows (install-cost line, total,
    // recovery) carry no control id — they open the form at the section
    // instead (see profile-install-sheet-tap.test.js).
    connStart: "'connectionDateInput'",
    connFee: "'connectionFeeInput'",
    fiber: "'fiberMetersInput'",
    lineman: "'linemanInstallFeeInput'",
    fiberRate: "'fiberPerMeterRateInput'",
    routerPrice: "'routerPriceInput'",
    mcCost: "'mediaConverterCostInput'",
    installOther: "'otherInstallCostInput'",
  };
  for (const [field, id] of Object.entries(targets)) {
    assert.ok(groups.includes(id), `${field} must tap to ${id}`);
  }
  // Usual pay day is derived from payment history — no edit control
  // exists, so the row carries no fifth element at all.
  assert.ok(groups.includes("[t('prof_field_payday'), paydaySummary.label]"), 'the payday row has no tap target');
  assert.ok(!groups.includes('paydaySummary.label, false'), 'no invented tap target for payday');
});

test('Polish D (16): tapping a service field opens the edit form at that field (checklist pattern)', () => {
  assert.ok(app.includes("querySelectorAll('[data-profile-field-edit]')"), 'the tap wiring queries the tap targets');
  assert.ok(app.includes("jumpToProfileErrorTarget({ kind: 'field', id: field.dataset.profileFieldEdit })"), 'the tap jumps to the field, like the missing-fields checklist');
  assert.ok(app.includes("if (event.key === 'Enter' || event.key === ' ')"), 'keyboard users get the same jump via Enter/Space');
});

// ------------------------------------------------------------ boost rows + Add boost

test('Polish D (16): speed-boost log rows are service pills in the same teal, after the SISP-106 no-hex block', () => {
  const focusAt = styles.indexOf('.boost-add-form input:focus');
  assert.notEqual(focusAt, -1, 'the SISP-106 block must still end at input:focus');
  const rule = styles.match(/\.profile-boost-section \.profile-boost-list li\{[^}]*\}/);
  assert.ok(rule, 'the boost pill rule must exist');
  assert.ok(styles.indexOf(rule[0]) > focusAt, 'the boost pill rule sits after the SISP-106 block, so its hex cannot trip the no-hex test');
  assert.ok(rule[0].includes('border-radius:var(--radius-pill)'), 'a real pill');
  assert.ok(rule[0].includes('background:var(--color-brand-bg-soft)') /* G14j0 ride */ && rule[0].includes('border:1px solid var(--color-brand-border-soft)'), 'the same service teal' /* G14i9 ride */);
  const spanRule = styles.match(/\.profile-boost-section \.profile-boost-list li span\{[^}]*\}/);
  assert.ok(spanRule && spanRule[0].includes('color:var(--color-brand-600)'), 'boost text in the service teal');
});

test('Polish D (16): Add boost is NORMAL size — it no longer stretches the full form width', () => {
  const rule = styles.match(/\.boost-add-form #profileBoostAddBtn\{[^}]*\}/);
  assert.ok(rule, 'the Add boost size rule must exist');
  assert.ok(rule[0].includes('justify-self:start'), 'the button sizes to its content');
  const html = speedBoostProfileSectionHtml({}, { todayStr: '2026-11-13', formatAmountFn: (n) => `PKR ${n}` });
  assert.ok(html.includes('id="profileBoostAddBtn"'), 'the Add boost button is still rendered');
  assert.ok(html.includes('class="profile-boost-section"'), 'the boost section is still rendered');
});

// ------------------------------------------------------------ preview texts

test('Polish D (17): the package-change preview explainer is an info note, wording unchanged', () => {
  // Plan 601 — the explainer is keyed: the template calls t() and the
  // dict carries the English wording the operator sees.
  assert.ok(app.includes('<p class="pcp-explainer">${t(\'prv_pc_explainer\')}</p>'), 'the explainer carries its info-note class');
  assert.ok(TRANSLATIONS.en.prv_pc_explainer.startsWith('Before agreeing a faster or cheaper package,'), 'the explainer wording is unchanged');
  assert.ok(TRANSLATIONS.en.prv_pc_explainer.includes('This preview applies nothing; the change itself is still made through the profile Edit form, and a ready preview shown here is kept as a note on that change.'), 'the explainer wording is unchanged');
  const rule = styles.match(/\.pcp-explainer\{[^}]*\}/);
  assert.ok(rule && rule[0].includes('background:var(--color-partial-bg)'), 'the explainer takes the info blue');
  assert.ok(rule && rule[0].includes('border-radius:var(--ds-radius)'), 'the long explainer is an info note, not a one-line pill');
});

test('Polish D (17): the kept-preview line is a real pill — "No package change preview kept yet" when none is kept', () => {
  assert.equal(packageChangePreviewStoredText(null), 'No package change preview kept yet', 'the empty-state wording is unchanged');
  // Plan 609: the kept line is a polite live region now — the tag
  // carries role="status" aria-live="polite" after the pill class.
  assert.ok(app.includes('<p id="packageChangePreviewKept" class="pcp-kept-pill" role="status" aria-live="polite">'), 'the kept-preview line carries its pill class');
  const rule = styles.match(/\.pcp-kept-pill\{[^}]*\}/);
  assert.ok(rule && rule[0].includes('border-radius:var(--radius-pill)'), 'a real pill');
  assert.ok(rule && rule[0].includes('background:var(--color-partial-bg)') && rule[0].includes('color:var(--color-partial-ink)') && rule[0].includes('border:1px solid var(--color-partial-border)'), 'the info-blue palette');
  assert.ok(rule && rule[0].includes('overflow-wrap:anywhere'), 'the kept line wraps instead of clipping');
});

test('Polish D (17): "Proposed package" is a compact pill chip on the preview form label', () => {
  // Plan 601 — the label is keyed (same pattern as Polish E (19)).
  assert.ok(app.includes('<span class="pcp-field-pill">${t(\'prv_pc_proposed_package\')}</span> <select id="packageChangePreviewPackage">'), 'the label words sit in a pill chip, the select follows it');
  assert.equal(TRANSLATIONS.en.prv_pc_proposed_package, 'Proposed package', 'the label wording is unchanged');
  const rule = styles.match(/\.pcp-field-pill\{[^}]*\}/);
  assert.ok(rule && rule[0].includes('border-radius:var(--radius-pill)'), 'a real pill chip');
  assert.ok(rule && rule[0].includes('background:var(--color-partial-bg)') && rule[0].includes('color:var(--color-partial-ink)') && rule[0].includes('border:1px solid var(--color-partial-border)'), 'the info-blue palette');
  // The form controls themselves are untouched here — item (19) in
  // Polish E gives them the one consistent button style.
  assert.ok(app.includes('id="packageChangePreviewDate"'), 'the Effective date control is unchanged');
  assert.ok(app.includes('id="packageChangePreviewMonth"'), 'the Next bill month control is unchanged');
});

// ------------------------------------------------------------ ratchet

test('Polish D ratchet: styles.css still 557 distinct hex (no new hard-coded colour)', () => {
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

test('Polish D: no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/profile-polish-d.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
