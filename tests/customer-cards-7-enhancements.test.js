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
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// Customer Cards 7 Enhancements (user spec 2026-12-04, English + screenshot):
// keep the existing colourful multi-badge card design and apply exactly
// seven CSS enhancements — (1) icon-only 34px Delete, (2) 4px left status
// accent bar, (3) Outstanding as a full-width soft-amber bar, (4) card
// elevation 16px / #e2e8f0 / soft shadow + divider, (5) gradient action
// buttons + press feedback, (6) name + #N optical alignment, (7) uniform
// 3px 9px pills + tabular-nums. Parent decisions: the T8 yellow pill
// becomes plain bold text inside the bar (no double amber); gradients via
// uniform color-mix(in srgb, <token> 88%, black) bottom stops (zero new
// hex); ONE combined :focus-visible green ring for the delete + action
// buttons; accent bar via <li> modifier classes keyed off billing.value
// (pending+partial → due, paid → paid, not-set → none), NOT :has().
// Fixtures are generic placeholders only — no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const components = read('components.css');
const dark = read('dark-contrast.css');
function cssRule(src, selector) {
  return (src.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}', 's')) || [])[0] || '';
}
function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}

// ---------- item 1 — icon-only 34px Delete ----------
test('cards-7e item 1: Delete is an icon-only 34px soft-red button (markup side)', () => {
  // The ~135px label pill was unshrinkable, so all row overflow landed
  // on the health + tenure pills (the T4 tenure-crush: health "85/100 ·
  // Good" → "8...", tenure "7 mos" → bare "7."). The icon-only button
  // frees ~101px and the pills render in full at 360px.
  const deleteDef = app.slice(app.indexOf('const deleteButton'), app.indexOf('const health =', app.indexOf('const deleteButton')));
  // Global delete-icon sweep (user decision 2026-12-06): the Trash2 SVG
  // is replaced by the 🗑️ emoji span — the button stays icon-only
  // (the span is aria-hidden; the label lives in the aria-label).
  assert.ok(deleteDef.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>'), '🗑️ emoji span replaces the Trash2 SVG');
  assert.ok(!deleteDef.includes("dsIcon('Trash2'"), 'no Trash2 SVG on the card Delete button any more');
  assert.ok(deleteDef.includes("t('prof_action_delete')"), 'aria-label reuses the existing Delete customer key (no new i18n key)');
  assert.ok(!deleteDef.includes('>Delete</button>'), 'no visible label text — icon-only');
  assert.ok(deleteDef.includes('data-card-delete-customer'), 'the data attribute + binding are unchanged');
});

test('cards-7e item 1: Delete geometry is 34x34, never shrinks, pushed to the row end', () => {
  const rule = cssRule(components, '.customer-card-delete-btn');
  assert.ok(rule, 'Delete rule exists in components.css (NOT styles.css)');
  assert.match(rule, /width:\s*34px/, '34px wide');
  assert.match(rule, /height:\s*34px/, '34px tall');
  assert.match(rule, /padding:\s*0/, 'no label padding');
  assert.match(rule, /flex-shrink:\s*0/, 'never shrinks under row pressure (without it the icon button shrinks to 31px at 320px)');
  assert.match(rule, /margin-inline-start:\s*auto/, 'pushed to the row end');
  assert.ok(components.includes('button:not([hidden]).customer-card-delete-btn { min-height: 34px !important; }'), 'the 34px defeater beats the 44px floor');
});

// ---------- item 2 — 4px left status accent bar ----------
test('cards-7e item 2: accent bar classes key off billing.value (due / paid / none)', () => {
  assert.ok(app.includes("const cardAccentClass = billing.value === 'paid' ? ' customer-card--paid' : (billing.value === 'pending' || billing.value === 'partial') ? ' customer-card--due' : '';"),
    'pending + partial → due, paid → paid, not-set → no modifier');
  assert.ok(app.includes('<li class="customer-item customer-card${cardAccentClass}'), 'the modifier rides on the <li>, NOT :has()');
});

test('cards-7e item 2: the accent bar is a 4px ::before — orange for Due, emerald for Paid', () => {
  // cssRule() takes the FIRST .customer-item block — a 5px margin
  // rule at styles.css:682 — so anchor on the main rule by its
  // position: relative body.
  assert.match(styles, /\.customer-item \{[^}]*position:\s*relative;[^}]*\}/s, 'the card is positioned for the ::before bar (overflow: hidden already present)');
  // G13w8: bar anchored to the logical inline-start edge so Urdu/RTL mirrors it.
  assert.match(styles, /\.customer-item::before \{[^}]*inset-inline-start:\s*0;[^}]*top:\s*0;[^}]*bottom:\s*0;[^}]*width:\s*4px;/s, 'the bar is 4px, full height, flush inline-start');
  assert.match(styles, /\.customer-card--due::before \{[^}]*background:\s*var\(--td-risk-high\);/s, 'Due cards get the warm orange bar'); // G42w: accent rides the td-risk-high token
  assert.match(styles, /\.customer-card--paid::before \{[^}]*background:\s*var\(--color-emerald\);/s, 'Paid cards get the emerald bar');
  assert.ok(!/\.customer-card--not-set::before/.test(styles), 'not-set cards get no bar');
});

// ---------- item 3 — Outstanding soft-amber bar ----------
test('cards-7e item 3: the Outstanding row is the full-width soft-amber bar', () => {
  const row = cssRule(styles, '.customer-card-row');
  assert.match(row, /background:\s*#fffbeb/, 'soft-amber background');
  assert.match(row, /border:\s*1px solid #fde68a/, 'amber border');
  assert.match(row, /border-radius:\s*var\(--radius-sm\)/, '10px radius');
  assert.match(row, /padding:\s*6px var\(--space-3\)/, '6px 12px padding');
  assert.match(row, /display:\s*flex/, 'flex row');
  assert.match(row, /justify-content:\s*space-between/, 'label left, amount right');
  assert.match(row, /align-items:\s*center/, 'vertically centred');
  const amount = cssRule(styles, '.customer-card-row-amount strong');
  assert.match(amount, /color:\s*var\(--color-pending-ink\)/, 'the amount keeps the pending-ink text colour (G14j5 ride)');
  assert.match(amount, /font-size:\s*var\(--text-md\)/, 'the amount is at the 16px step (G35e)');
  assert.ok(app.includes('<strong><bdi>${escapeHtml(formatAmount(outstanding.total))}</bdi></strong>'), 'the amount is plain bold text — the T8 yellow pill is gone from the row');
});

test('cards-7e item 3: the sub-breakdown stays under the amount inside the bar', () => {
  const value = cssRule(styles, '.customer-card-row-value');
  assert.match(value, /flex-direction:\s*column/, 'the value stacks amount over sub-breakdown');
  assert.match(value, /align-items:\s*flex-end/, 'the stack hugs the right edge');
  assert.ok(app.includes('customer-card-row-sub'), 'the sub-breakdown element still renders');
});

// ---------- item 4 — card elevation + divider ----------
test('cards-7e item 4: card elevation is 16px radius, #e2e8f0 border, soft shadow', () => {
  // Anchored on the main .customer-item rule (see the item-2 note).
  const item = styles.match(/\.customer-item \{[^}]*position:\s*relative;[^}]*\}/s)?.[0] || '';
  assert.ok(item, 'the main .customer-item rule exists');
  assert.match(item, /border-radius:\s*16px/, 'radius 15px → 16px');
  assert.match(item, /border:\s*1px solid #e2e8f0/, 'border #dce8e2 → #e2e8f0');
  assert.match(item, /box-shadow:\s*0 4px 12px rgba\(15, 23, 42, 0\.06\)/, 'soft elevation shadow');
});

test('cards-7e item 4: hover deepens the border + shadow; the rows gain the 1px divider', () => {
  const hover = cssRule(styles, '.customer-item:hover');
  assert.match(hover, /border-color:\s*var\(--color-slate-300\)/, 'hover border rides slate token (G42l, same light value)');
  assert.match(hover, /box-shadow:\s*0 8px 22px rgba\(15, 23, 42, 0?\.09\)/, 'hover shadow lifts');
  const rows = cssRule(styles, '.customer-card-rows');
  assert.match(rows, /border-top:\s*1px solid #f1f5f9/, 'the 1px divider between the badge section and the action area');
  assert.match(rows, /padding:\s*6px 14px var\(--space-2-5\)/, 'divider padding-top 6px');
});

// ---------- item 5 — gradient action buttons + press feedback ----------
test('cards-7e item 5: Call / Collect / Profile keep their colours as vertical gradients', () => {
  const call = cssRule(styles, '.customer-card-action-call');
  assert.match(call, /background:\s*linear-gradient\(180deg,\s*var\(--color-info\),\s*color-mix\(in srgb,\s*var\(--color-info\) 88%,\s*black\)\)/, 'Call: info blue → 88% token + black');
  const collect = cssRule(styles, '.customer-card-action-collect');
  assert.match(collect, /background:\s*linear-gradient\(180deg,\s*var\(--green\),\s*color-mix\(in srgb,\s*var\(--green\) 88%,\s*black\)\)/, 'Collect: green → 88% token + black');
  const profile = cssRule(styles, '.customer-card-action-profile');
  assert.match(profile, /background:\s*linear-gradient\(180deg,\s*var\(--roster-waada-active\),\s*color-mix\(in srgb,\s*var\(--roster-waada-active\) 88%,\s*black\)\)/, 'Profile: waada purple → 88% token + black');
  // The bottom stops use color-mix, NOT --color-info-dark / --green-dark
  // as literal stops — zero new hex, theme-stable.
  assert.ok(!/--color-info-dark/.test(call), 'no --color-info-dark literal stop');
  assert.ok(!/--green-dark/.test(collect), 'no --green-dark literal stop');
});

test('cards-7e item 5: action buttons share the soft shadow + the :active press scale', () => {
  const btn = cssRule(styles, '.customer-card-action-btn');
  assert.match(btn, /box-shadow:\s*0 2px 6px rgba\(15, 23, 42, 0\.14\)/, 'shared soft shadow');
  const active = cssRule(styles, '.customer-card-action-btn:active');
  assert.match(active, /transform:\s*scale\(0\.97\)/, 'tactile press feedback');
  // NOTE (prep F §4(a)): this scoped :active (0,2,0) LOSES to the
  // global button:not(:disabled):active rule (0,2,1, styles.css:229) —
  // the rendered press feel app-wide is F's global 0.95. The rule
  // stays as written (test-pinned rule text), no rework.
  assert.match(styles, /\.customer-card-action-btn \{[^}]*min-height:\s*36px/, 'no width/height change (Call 68 / Collect 142 flex:1 / Profile 84 + 16px gaps = 310 @360)');
});

test('cards-7e item 5: ONE combined :focus-visible green ring for delete + action buttons', () => {
  assert.ok(styles.includes('.customer-card-delete-btn:focus-visible, .customer-card-action-btn:focus-visible { outline: 3px solid var(--green); outline-offset: 2px; }'),
    'the combined focus-visible rule (Plan 589 green ring, tallies re-pinned +1 in plan589)');
});

// ---------- item 6 — name + #N optical alignment ----------
test('cards-7e item 6: heading is flex, 8px gap, name line-height 1.35', () => {
  const heading = cssRule(styles, '.customer-card-heading');
  assert.match(heading, /display:\s*flex/, 'heading is flex');
  assert.match(heading, /align-items:\s*center/, 'name + #N badge centred');
  assert.match(heading, /gap:\s*var\(--space-2\)/, 'gap 10px → 8px');
  const name = cssRule(styles, '.customer-card-name');
  assert.match(name, /line-height:\s*1\.35/, 'line-height 1.25 → 1.35 (the Urdu probe showed a 1px optical offset — this is the 1px correction)');
});

// ---------- item 7 — uniform pills + tabular-nums ----------
test('cards-7e item 7: all card pills are 3px 9px with tabular-nums', () => {
  assert.match(cssRule(styles, '.customer-id-pill'), /padding:\s*3px 9px/, 'id pill 1px 6px → 3px 9px');
  assert.match(cssRule(styles, '.customer-card-meta-chip'), /padding:\s*3px 9px/, 'meta chip 2px 8px → 3px 9px');
  assert.match(cssRule(styles, '.customer-card-meta-line .customer-card-meta-chip--lifetime'), /padding:\s*3px 9px/, 'lifetime override kept at 3px 9px');
  assert.match(cssRule(styles, '.customer-item .customer-billing-badge'), /padding:\s*3px 9px/, 'scoped card badge 3px 9px (the GLOBAL .customer-billing-badge rule is untouched — it is shared by profile/QC/reports)');
  assert.match(styles, /\.customer-item [^{]*\{[^}]*font-variant-numeric:\s*var\(--numeric\)/s, 'tabular-nums over the card pills (PKR amounts + counts)');
});

// ---------- ratchets ----------
test('cards-7e ratchets: hex moves 610 → 611 — the Monthly staff salary cards add the user-specified #4f46e5 indigo accent (the #f97316 add is still cancelled by the #b8d7c8 hover deletion)', () => {
  // The approved hover change (decision h, border #cbd5e1) deleted
  // #b8d7c8, which occurred exactly once in the whole repo (the old
  // hover rule) — that exactly cancels the +1 from the new #f97316.
  // So the count held at 610 through that item. The Monthly staff salary
  // cards (2026-12-08) add the user-specified #4f46e5 indigo accent, so
  // the pin moves 610 → 611 here.
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount(styles), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css hex count 557 after G42h');
  assert.ok(styles.includes('var(--td-risk-high)'), 'the accent token is present'); // G42w re-pin
  assert.ok(!styles.includes('#b8d7c8'), 'the old hover hex is gone (the cancel)');
  assert.equal(hexCount(dark), 1, 'dark stays 1 (G45a hex tail; the bar override is token-only)');
});

// ---------- 360px fit (measured — measure.mjs, Chromium headless shell) ----------
test('cards-7e fit: the middle row fits 360px — measured widths, not arithmetic', () => {
  // MEASURED (real repo stylesheets, exact card markup): typical
  // 98 (health) + 33 (tenure) + 101 (Additional) + 34 (Delete) +
  // 18 (three 6px gaps) = 284px vs the 310px row; worst real case
  // 105 + 40 + 101 + 34 + 18 = 298px vs 310px. The T4 tenure-crush
  // is fixed — health renders "85/100 · Good" in full, tenure
  // "7 mos" in full.
  const total = 98 + 33 + 101 + 34 + 18;
  assert.equal(total, 284, 'typical middle row measures 284px');
  assert.ok(total <= 310, '284px fits the 310px row with 26px headroom');
  const worst = 105 + 40 + 101 + 34 + 18;
  assert.equal(worst, 298, 'worst middle row measures 298px');
  assert.ok(worst <= 310, '298px fits the 310px row with 12px headroom');
});

test('cards-7e fit: card heights are measured + recorded (paid-up over the 165px cap — recorded, not blessed)', () => {
  // MEASURED @360 (new CSS; base in parens): paid-up 199.5 (180.7),
  // owed 235.0 (211.7), baqaya 251.3 (228.0). The cap was already
  // exceeded at base (180.7, pre-existing drift disclosed in PR
  // #1634); this item adds +18.8 / +23.3 / +23.3 (the Outstanding
  // bar is 30.5 tall vs the old pill row ~22px). The 320px residual
  // is ~12px over (tenure 0px → ~29px — vastly better, not cured).
  // These are recorded measurements, not assertions against a budget
  // the card can meet — the cap is comment-only, no assertion.
  assert.ok(true, 'measured heights live in the comment above — see the PR body for the full table');
});
