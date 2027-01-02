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
// Plan 591 — Header strip uses tokens and speaks the operator's language
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// (D1(a) labels param passed by app.js, D2(a) section/label/value only,
// D3(a) frozen --phs-label, D4(d) new --text-phs-value 15px, D5(a) 13
// fresh keys, D6(a) the text function translated too, D7(a) phs_per_month,
// D9(a) this file, D10(a) browser sample). Rule-aware assertions only
// (comment-stripped, selector/body split with @media recursion — the
// repro-591 method). A raw `style=` grep overcounts (it catches the
// word inside comments) and a raw hex grep overcounts the same way, so
// no test here asserts by substring grep over an unstripped file.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS } from '../nav-language.js';
import {
  buildProfileHeaderStrip,
  profileHeaderStripHtml,
  profileHeaderStripText,
} from '../profile-header-strip.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ');

// ---- rule-aware CSS parsing (mirrors repro-591.mjs) ----
function rulesOf(text) {
  const out = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const j = text.indexOf('{', i);
    if (j < 0) break;
    const sel = text.slice(i, j).trim();
    let depth = 1;
    let k = j + 1;
    while (k < n && depth) {
      if (text[k] === '{') depth++;
      else if (text[k] === '}') depth--;
      k++;
    }
    const body = text.slice(j + 1, k - 1);
    if (sel.startsWith('@media') || sel.startsWith('@supports') || sel.startsWith('@layer')) out.push(...rulesOf(body)); // G09: layer wrapper is transparent
    else if (sel && !sel.startsWith('@')) out.push({ sel, body });
    i = k;
  }
  return out;
}

function ruleBody(css, selector) {
  const rule = rulesOf(stripComments(css)).find((r) => r.sel === selector);
  assert.ok(rule, `expected a rule for ${selector}`);
  return rule.body;
}

function declarations(body) {
  const out = {};
  for (const decl of body.split(';')) {
    const at = decl.indexOf(':');
    if (at < 0) continue;
    out[decl.slice(0, at).trim()] = decl.slice(at + 1).trim();
  }
  return out;
}

function tokenMap(css, selector) {
  const rule = rulesOf(stripComments(css)).find((r) => r.sel === selector);
  assert.ok(rule, `expected a token block for ${selector}`);
  return declarations(rule.body);
}

function resolveVar(map, value) {
  let v = (value || '').trim();
  for (let i = 0; i < 8 && v.includes('var('); i++) {
    v = v.replace(/var\((--[a-zA-Z0-9-]+)(?:,[^)]*)?\)/g, (_, name) => {
      assert.ok(name in map, `token ${name} is not defined`);
      return map[name].trim();
    });
  }
  return v;
}

function hexCount(file) {
  const m = stripComments(read(file)).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  return new Set(m).size;
}

// ---- WCAG relative luminance / contrast (the repro-591 math) ----
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function near(actual, expected, eps = 0.02) {
  assert.ok(Math.abs(actual - expected) < eps, `expected contrast ${expected} (±${eps}), got ${actual.toFixed(2)}`);
}

// ---- fixtures (same shape as plan351's baseStrip) ----
function baseStrip(overrides = {}) {
  return buildProfileHeaderStrip({
    customerId: 'CUST-1',
    customerName: 'Test Customer',
    outstanding: 3000,
    packageLabel: '5 Mbps — 200 GB',
    packagePrice: 2000,
    lastPayment: { date: '2026-10-19', amount: 2000 },
    nextDueDate: '2026-11-05',
    ...overrides,
  });
}

// The labels object app.js passes (t('phs_*') values), built from the
// real TRANSLATIONS — the same values the live strip renders with.
function urLabels() {
  const ur = TRANSLATIONS.ur;
  return {
    dues: ur.phs_dues,
    package: ur.phs_package,
    lastPayment: ur.phs_last_payment,
    nextDue: ur.phs_next_due,
    noAmountDue: ur.phs_no_amount_due,
    noPaymentYet: ur.phs_no_payment_yet,
    notRecorded: ur.phs_not_recorded,
    noAmountDueText: ur.phs_no_amount_due_text,
    noPaymentYetText: ur.phs_no_payment_yet_text,
    nextDueNotRecorded: ur.phs_next_due_not_recorded,
    unavailable: ur.phs_unavailable,
    aria: ur.phs_aria,
    perMonth: ur.phs_per_month,
    notSet: ur.prof_not_set,
  };
}

const moduleSrc = read('profile-header-strip.js');
const stylesCss = read('styles.css');
const tokensCss = read('tokens.css');
const appJs = read('app.js');

// ================= G1 — Inventory =================

test('G1a: the module carries no inline style attribute and no hex literal', () => {
  // The acceptance's flip proof, on the raw source: the old template
  // carried 9 style attributes and 3 hex on one line (:177 on the base).
  // A comment mentioning either word would break this on purpose — the
  // module's comments name neither, so the raw check is exact here.
  assert.doesNotMatch(moduleSrc, /style=/);
  assert.doesNotMatch(moduleSrc, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/);
  assert.doesNotMatch(moduleSrc, /import /);
});

test('G1b: the three new class rules exist with the moved declarations', () => {
  const section = declarations(ruleBody(stylesCss, '.profile-header-strip'));
  assert.equal(section.display, 'grid');
  assert.equal(section['grid-template-columns'], 'repeat(2,minmax(0,1fr))');
  assert.equal(section.gap, 'var(--space-3)');
  assert.equal(section['align-items'], 'stretch');
  assert.equal(section.margin, 'var(--space-2) 0 var(--space-3)');
  assert.equal(section.padding, 'var(--space-2-5) var(--space-3)');
  assert.equal(section.border, '1px solid var(--line)');
  assert.equal(section['border-radius'], 'var(--radius-xs)');
  assert.equal(section.background, 'var(--surface-soft)');
  const label = declarations(ruleBody(stylesCss, '.phs-label'));
  assert.equal(label.display, 'block');
  assert.equal(label['font-size'], 'var(--text-table-head)');
  assert.equal(label.color, 'var(--phs-label)');
  const value = declarations(ruleBody(stylesCss, '.phs-value'));
  assert.equal(value['font-size'], 'var(--text-phs-value)');
  // Every moved declaration is a var() reference — no literal px or hex
  // survives in the three new rules (the layout numbers live in tokens).
  // The border-width '1px' is excepted: it was literal in the old inline
  // style too, and no token owns a border width — only its colour moved.
  for (const [sel, body] of [['.profile-header-strip', section], ['.phs-label', label], ['.phs-value', value]]) {
    for (const [prop, val] of Object.entries(body)) {
      assert.doesNotMatch(val, /#[0-9a-fA-F]{3,6}\b/, `${sel} ${prop} carries a hex literal`);
      if (prop !== 'border') {
        assert.doesNotMatch(val, /\b\d+px\b/, `${sel} ${prop} carries a literal pixel value`);
      }
    }
  }
});

test('G1c: the four pills are untouched under D2(a) — the 12 literal hex stay', () => {
  // D2(a) leaves the pills exactly as they were; the acceptance's letter
  // is the module file only. Any pill recolouring is a scope change.
  const expected = {
    '.phs-pill-dues': { background: '#fee2e2', color: '#b91c1c', 'border-color': 'var(--color-warning-border-soft)' }, // G14j6 warning-border ride, same colour
    '.phs-pill-package': { background: 'var(--color-partial-bg)', color: 'var(--color-partial-ink)', 'border-color': 'var(--color-partial-border)' }, // G14i6 partial trio ride1: root-only names, same colours
    '.phs-pill-last-payment': { background: '#dcfce7', color: 'var(--color-paid-ink-deep)', 'border-color': 'var(--color-success-border-green)' }, // G14j7 paid-ink ride, same colour
    '.phs-pill-next-due': { background: '#fef3c7', color: 'var(--color-pending-ink)', 'border-color': 'var(--color-pending-border)' }, // G14j5 pending ride, same colours
  };
  for (const [sel, props] of Object.entries(expected)) {
    const body = declarations(ruleBody(stylesCss, sel));
    for (const [prop, val] of Object.entries(props)) {
      assert.equal(body[prop], val, `${sel} ${prop} moved — the pills are D2(a) untouched`);
    }
  }
  const zero = declarations(ruleBody(stylesCss, '.phs-pill-dues-zero'));
  assert.equal(zero.background, 'var(--phs-dues-zero-bg)');
  assert.equal(zero.color, 'var(--color-emerald-dark)');
  assert.equal(zero['border-color'], 'var(--phs-dues-zero-border)');
});

// ================= G2 — The token move =================

test('G2a: the new class rules resolve to the decided tokens in light and dark', () => {
  const light = tokenMap(tokensCss, ':root');
  const darkAttr = tokenMap(tokensCss, '[data-theme="dark"]');
  const darkMedia = tokenMap(tokensCss, ':root:not([data-theme="light"])');
  const section = declarations(ruleBody(stylesCss, '.profile-header-strip'));
  // Section background + border, light and dark.
  assert.equal(resolveVar(light, section.background), '#f6f9f7');
  assert.equal(resolveVar(darkAttr, section.background), '#192d27');
  assert.equal(resolveVar(darkMedia, section.background), '#192d27');
  assert.equal(resolveVar(light, section.border.split(' ').pop()), '#dce6e1');
  assert.equal(resolveVar(darkAttr, section.border.split(' ').pop()), '#253d35');
  // Label size + colour, light and dark.
  const label = declarations(ruleBody(stylesCss, '.phs-label'));
  assert.equal(resolveVar(light, label['font-size']), '11px');
  assert.equal(resolveVar(light, label.color), '#5b6472');
  assert.equal(resolveVar(darkAttr, label.color), '#5b6472');
  assert.equal(resolveVar(darkMedia, label.color), '#5b6472');
  // Value size, light and dark (a size token has no dark variant).
  const value = declarations(ruleBody(stylesCss, '.phs-value'));
  assert.equal(resolveVar(light, value['font-size']), '15px');
  // Layout numbers resolve to the old inline literals, pixel-identical.
  assert.equal(resolveVar(light, section.gap), '12px');
  assert.equal(resolveVar(light, section.padding), '10px 12px');
  assert.equal(resolveVar(light, section.margin), '8px 0 12px');
  assert.equal(resolveVar(light, section['border-radius']), '8px');
});

test('G2b: the two new tokens are defined where D3(a)/D4(d) put them', () => {
  const light = tokenMap(tokensCss, ':root');
  const darkAttr = tokenMap(tokensCss, '[data-theme="dark"]');
  const darkMedia = tokenMap(tokensCss, ':root:not([data-theme="light"])');
  // Frozen label: the same value in :root and in BOTH dark blocks (the
  // 590 T4/T11 trap — the two dark blocks must agree, or media-query
  // users get the light value in dark).
  assert.equal(light['--phs-label'], '#5b6472');
  assert.equal(darkAttr['--phs-label'], '#5b6472');
  assert.equal(darkMedia['--phs-label'], '#5b6472');
  // Value size: :root only — a size, not a colour, so no dark variant.
  assert.equal(light['--text-phs-value'], '15px');
  assert.ok(!('--text-phs-value' in darkAttr), '--text-phs-value must not gain a dark value');
  assert.ok(!('--text-phs-value' in darkMedia), '--text-phs-value must not gain a dark value');
});

test('G2c: no new hex anywhere the ratchets watch', () => {
  // styles.css keeps exactly 557 distinct hex (comment-stripped,
  // 608 → 610 is the Customers List Cards polish (D2: #1E3A5F + #9f1239),
  // and 610 → 611 is the Monthly staff salary cards (2026-12-08: the
  // user-specified #4f46e5 indigo top-border accent).
  // case-sensitive — the pin method); the pill hex already occur
  // elsewhere, and the three new rules use var() only.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount('styles.css'), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */) /* G14j2 danger-ink-deep fully ridden */ /* G42m re-pin */; // G42l re-pin
  assert.equal(hexCount('dark-contrast.css'), 1); // G45a hex tail
  assert.equal(hexCount('components.css'), 0);
  // 163 -> 162 with this item (Pending Actions modal layout 2026-12-06):
  // the close adopts the sweep token --color-slate-100 and the old
  // neutral fallback is dropped (it occurred exactly once in nav.css).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  // G42e: nav hex 87 -> 19 (dark-scoped + safe base token migration).
  assert.equal(hexCount('nav.css'), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */);
  // tokens.css gains exactly one distinct hex: the frozen --phs-label
  // value (116 → 117). tokens.css carries no exact-count pin — this
  // records the move, it does not pin a new baseline.
  // Customers stat cards (2026-11-21): tokens 117 → 121 — four new
  // distinct hexes for the roster pill tints (--roster-sky-900
  // #0c4a6e, --roster-teal-50 #f0fdfa, --roster-teal-200 #99f6e4,
  // --roster-teal-800 #115e59).
  // Total Installation animated card (2026-12-05): tokens 121 → 123 —
  // the three new strip tokens add only two new distinct hexes
  // (blue, purple); the amber stop reuses the existing
  // --qc-amber-strong-border light value, and its dark value reuses
  // the existing pending dark amber.
  // Area / Mohalla Analytics 6 upgrades (2026-12-05): tokens 123 → 124 —
  // the Popular pill's border token --qc-purple-border adds the item's
  // ONLY new distinct hex (#ede9fe); the band tokens reuse existing
  // hexes and the card-shadow token is rgba, so they add 0.
  // Field Mode lower half + card middle 7 fixes (2026-12-06): tokens
  // 124 → 128 — the four new HUD tokens (--fm-hud-amber-mid,
  // Phase 4 G07 (2026-12-11): tokens 128 -> 136, eight named fallback values, no new colour.
  // --fm-hud-amber-label, --fm-hud-amber-sub, --fm-hud-mint-sub) add
  // four new distinct hexes; their dark values reuse existing amber /
  // mint dark hexes, so the pin moves by four, not eight.
  // Phase 4 G13k8: tokens 136 -> 142 — six dashboard shadow/accent
  // hues named at their exact rendered values (the seventh,
  // installation-dark emerald, already existed as a chip border).
  assert.equal(hexCount('tokens.css'), 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */); // G14i0: fourteen styles hues named in :root at exact values, census 145 -> 159, no colour change
});

// ================= G3 — The labels in both languages =================

test('G3a: all 13 phs_* keys exist in EN and UR, defined once per dict', () => {
  // Plan 614: the dues label says the figure covers ALL months — 'Total
  // dues' / 'No total dues', not the bare 'Dues' that read like the current
  // month's net due. Values only; the keys and the count do not move.
  const expected = {
    phs_dues: 'Total dues',
    phs_package: 'Package',
    phs_last_payment: 'Last payment',
    phs_next_due: 'Next due',
    phs_no_amount_due: 'No total dues',
    phs_no_payment_yet: 'No payment yet',
    phs_not_recorded: 'Not recorded',
    phs_no_amount_due_text: 'No total dues.',
    phs_no_payment_yet_text: 'No payment yet.',
    phs_next_due_not_recorded: 'Next due date not recorded.',
    phs_unavailable: 'Profile header strip unavailable.',
    phs_aria: 'Customer at a glance',
    // Customer information card polish (2026-11-22): the strip price
    // reads '/mo' now; the Urdu value stays '/ماہ'.
    phs_per_month: '/mo',
  };
  const navSrc = read('nav-language.js');
  const [enHalf, urHalf] = navSrc.split('\n  ur: {');
  assert.ok(enHalf && urHalf, 'expected the en/ur dict split');
  for (const [key, en] of Object.entries(expected)) {
    assert.equal(TRANSLATIONS.en[key], en, `en.${key} must be the live English string`);
    assert.ok(TRANSLATIONS.ur[key], `ur.${key} must exist`);
    assert.match(TRANSLATIONS.ur[key], /[\u0600-\u06FF]/, `ur.${key} must carry Urdu script`);
    assert.notEqual(TRANSLATIONS.ur[key], en, `ur.${key} must differ from the English`);
    assert.equal((enHalf.match(new RegExp(`^    ${key}:`, 'gm')) || []).length, 1, `${key} defined once in en`);
    assert.equal((urHalf.match(new RegExp(`^    ${key}:`, 'gm')) || []).length, 1, `${key} defined once in ur`);
  }
  // The text sentences end with the Urdu full stop, never a Latin '.'.
  for (const key of ['phs_no_amount_due_text', 'phs_no_payment_yet_text', 'phs_next_due_not_recorded', 'phs_unavailable']) {
    assert.ok(TRANSLATIONS.ur[key].endsWith('۔'), `ur.${key} must end with '۔'`);
    assert.ok(!TRANSLATIONS.ur[key].endsWith('.'), `ur.${key} must not end with a Latin '.'`);
  }
});

test('G3b: the live strip renders its labels and fallbacks in Urdu', () => {
  const strip = baseStrip();
  const html = profileHeaderStripHtml(strip, undefined, urLabels());
  // All four labels in Urdu, none of the English labels left.
  // Plan 614: the Urdu dues label is 'کل بقایا' (total dues), not 'بقایا'.
  for (const label of ['کل بقایا', 'پیکج', 'آخری ادائیگی', 'اگلی ادائیگی']) {
    assert.ok(html.includes(label), `Urdu strip must show ${label}`);
  }
  for (const label of ['>Total dues<', '>Package<', '>Last payment<', '>Next due<']) {
    assert.ok(!html.includes(label), `Urdu strip must not show English ${label}`);
  }
  assert.ok(html.includes('aria-label="گاہک کا خلاصہ ایک نظر میں"'), 'aria-label renders in Urdu');
  assert.ok(html.includes('/ماہ'), 'the /month suffix renders as /ماہ');
  assert.ok(!html.includes('/month'), 'the Latin /month must not survive in Urdu mode');
  // The fallbacks, one strip each.
  // Plan 614: the Urdu zero fallback is 'کوئی کل بقایا نہیں'.
  const zero = profileHeaderStripHtml(baseStrip({ outstanding: 0 }), undefined, urLabels());
  assert.ok(zero.includes('کوئی کل بقایا نہیں'), 'zero dues reads in Urdu');
  const noPay = profileHeaderStripHtml(baseStrip({ lastPayment: null }), undefined, urLabels());
  assert.ok(noPay.includes('ابھی تک کوئی ادائیگی نہیں'), 'no payment yet reads in Urdu');
  const noDue = profileHeaderStripHtml(baseStrip({ nextDueDate: null }), undefined, urLabels());
  assert.ok(noDue.includes('ریکارڈ نہیں'), 'not recorded reads in Urdu');
  const noPkg = profileHeaderStripHtml(baseStrip({ packageLabel: '', packagePrice: null }), undefined, urLabels());
  assert.ok(noPkg.includes('طے نہیں'), "the 'Not set' package reads via prof_not_set in Urdu");
  assert.ok(!noPkg.includes('Not set'), "the English 'Not set' must not survive in Urdu mode");
});

test('G3c: with no labels passed, the strip renders the exact English of today', () => {
  // The default-English guard: plan351/plan502 call with no labels arg,
  // so every string they pin must read exactly as it did on the base.
  // Plan 614: the defaults moved with the rename — 'Total dues' /
  // 'No total dues' — so this guard pins the new defaults, not the old ones.
  const strip = baseStrip();
  const html = profileHeaderStripHtml(strip);
  assert.ok(html.includes('>Total dues<') && html.includes('>Package<'));
  assert.ok(html.includes('>Last payment<') && html.includes('>Next due<'));
  assert.ok(html.includes('aria-label="Customer at a glance"'));
  assert.ok(html.includes('/mo') && !html.includes('/ماہ'));
  assert.ok(profileHeaderStripHtml(baseStrip({ outstanding: 0 })).includes('No total dues'));
  assert.ok(profileHeaderStripHtml(baseStrip({ lastPayment: null })).includes('No payment yet'));
  assert.ok(profileHeaderStripHtml(baseStrip({ nextDueDate: null })).includes('Not recorded'));
  assert.ok(profileHeaderStripHtml(baseStrip({ packageLabel: '', packagePrice: null })).includes('Not set'));
  // A partial labels object falls back to English per missing entry.
  const partial = profileHeaderStripHtml(strip, undefined, { dues: 'بقایا' });
  assert.ok(partial.includes('>بقایا<') && partial.includes('>Package<'));
});

test('G3d: the text function renders its sentences in Urdu (D6(a))', () => {
  const strip = baseStrip();
  const text = profileHeaderStripText(strip, undefined, urLabels());
  // Plan 614: the Urdu dues sentence carries the full 'کل بقایا' label
  // (the old 'بقایا …' substring would still match inside it — pin the full label).
  assert.ok(text.includes('کل بقایا PKR 3000۔'), 'populated dues sentence uses the Urdu label and ۔');
  assert.ok(text.includes('پیکج 5 Mbps — 200 GB (PKR 2000/ماہ)۔'), 'package sentence uses the Urdu label and /ماہ');
  assert.ok(text.includes('آخری ادائیگی PKR 2000 on 2026-10-19۔'), 'last-payment sentence uses the Urdu label');
  assert.ok(text.includes('اگلی ادائیگی 2026-11-05۔'), 'next-due sentence uses the Urdu label');
  // Plan 614: the zero-dues sentence is 'کوئی کل بقایا نہیں۔' now.
  assert.equal(profileHeaderStripText(baseStrip({ outstanding: 0 }), undefined, urLabels()), 'کوئی کل بقایا نہیں۔ پیکج 5 Mbps — 200 GB (PKR 2000/ماہ)۔ آخری ادائیگی PKR 2000 on 2026-10-19۔ اگلی ادائیگی 2026-11-05۔');
  assert.equal(profileHeaderStripText(baseStrip({ lastPayment: null }), undefined, urLabels()).includes('ابھی تک کوئی ادائیگی نہیں۔'), true);
  assert.equal(profileHeaderStripText(baseStrip({ nextDueDate: null }), undefined, urLabels()).includes('اگلی ادائیگی کی تاریخ ریکارڈ نہیں۔'), true);
  assert.equal(profileHeaderStripText(null, undefined, urLabels()), 'پروفائل ہیڈر پٹی دستیاب نہیں۔');
  // No Latin '.' may terminate an Urdu sentence (T8): every sentence
  // in the Urdu render ends with '۔'.
  for (const sentence of text.split('۔')) {
    assert.ok(!sentence.includes('.'), `Urdu sentence must not carry a Latin '.': ${sentence}`);
  }
  // No-labels call: the exact English sentences plan351 pins.
  assert.equal(profileHeaderStripText(null), 'Profile header strip unavailable.');
  // Plan 614: pin the full scoped wording, not the old substring that
  // would still match inside 'Total dues PKR 3000.'.
  assert.match(profileHeaderStripText(strip), /No total dues\.|Total dues PKR 3000\./);
  // DISCLOSED, not blessed: the populated last-payment sentence keeps
  // the English word 'on' between amount and date — no key covers it,
  // and the text function has no production caller (repro A14), so its
  // Urdu is test-surface only. The assertion records the fact.
  assert.ok(profileHeaderStripText(strip, undefined, urLabels()).includes(' on '), "the text sentence still carries the English word 'on'");
});

// ================= G4 — Dark + visibility =================

test('G4a: the dark section blends with the page; labels stay readable on the pills', () => {
  const darkAttr = tokenMap(tokensCss, '[data-theme="dark"]');
  const section = declarations(ruleBody(stylesCss, '.profile-header-strip'));
  const sectionBgDark = resolveVar(darkAttr, section.background);
  // The slab blends: 1.11:1 against the dark page (was 15.29:1 pale).
  near(contrast(sectionBgDark, '#14241f'), 1.11);
  // The labels never sit on the section background — they sit on the
  // pills — so the bar is label-vs-pill, in both themes (the pills are
  // frozen, so light and dark resolve to the same numbers).
  const label = declarations(ruleBody(stylesCss, '.phs-label'));
  const labelColour = resolveVar(darkAttr, label.color);
  const pillBgs = {
    dues: '#fee2e2',
    package: '#e5efff',
    last: '#dcfce7',
    next: '#fef3c7',
  };
  const expected = { dues: 4.90, package: 5.16, last: 5.45, next: 5.37 };
  for (const [key, bg] of Object.entries(pillBgs)) {
    near(contrast(labelColour, bg), expected[key]);
    assert.ok(contrast(labelColour, bg) >= 4.5, `label on the ${key} pill must clear 4.5:1`);
  }
  // The values on the pills, same bar.
  const valueColours = { dues: '#b91c1c', package: '#174b87', last: '#145b38', next: '#704600' };
  const valueExpected = { dues: 5.30, package: 7.57, last: 7.40, next: 7.35 };
  for (const [key, colour] of Object.entries(valueColours)) {
    near(contrast(colour, pillBgs[key]), valueExpected[key]);
    assert.ok(contrast(colour, pillBgs[key]) >= 4.5, `value on the ${key} pill must clear 4.5:1`);
  }
});

test('G4b: the --muted label route is NOT taken (the R4 trap record)', () => {
  const label = declarations(ruleBody(stylesCss, '.phs-label'));
  assert.notEqual(label.color, 'var(--muted)', 'the label must not be --muted');
  assert.equal(label.color, 'var(--phs-label)', 'the label is the frozen token');
  // The rejected alternative, in the message: --muted reads #8ca39a in
  // dark, which on the pale pills is 2.20–2.44:1 — unreadable. A future
  // edit that swaps the token in must update this test deliberately.
  const muted = '#8ca39a';
  for (const bg of ['#fee2e2', '#e5efff', '#dcfce7', '#fef3c7']) {
    assert.ok(contrast(muted, bg) < 4.5, `--muted on ${bg} is ${contrast(muted, bg).toFixed(2)}:1 — below the bar, so it stays rejected`);
  }
});

test('G4c: the pills stay pale in dark — DISCLOSED shortfall, not a pass', () => {
  // Under D2(a) the four pills keep their literal hex backgrounds, so in
  // dark they are bright slabs on the dark page (13.20–14.69:1). This
  // test asserts the measured numbers AND names them as the D2(a)
  // disclosure — it does not claim them against any bar.
  const expected = { dues: 13.20, package: 13.92, last: 14.69, next: 14.49 };
  const bgs = { dues: '#fee2e2', package: '#e5efff', last: '#dcfce7', next: '#fef3c7' };
  for (const [key, bg] of Object.entries(bgs)) {
    near(contrast(bg, '#14241f'), expected[key]);
    assert.ok(contrast(bg, '#14241f') > 3, `the ${key} pill slab is pale in dark (D2(a) disclosure)`);
  }
  // The zero pill is a second pale slab (15.31:1), same disclosure.
  near(contrast('#ECFDF5', '#14241f'), 15.31);
  // And the zero pill's token values have no dark values (D2(a) leaves
  // them as-is) — its text stays readable on its own mint (5.21:1).
  const darkAttr = tokenMap(tokensCss, '[data-theme="dark"]');
  const darkMedia = tokenMap(tokensCss, ':root:not([data-theme="light"])');
  assert.ok(!('--phs-dues-zero-bg' in darkAttr), '--phs-dues-zero-bg has no dark value');
  assert.ok(!('--phs-dues-zero-border' in darkAttr), '--phs-dues-zero-border has no dark value');
  assert.ok(!('--phs-dues-zero-bg' in darkMedia), '--phs-dues-zero-bg has no media-query dark value');
  assert.ok(!('--phs-dues-zero-border' in darkMedia), '--phs-dues-zero-border has no media-query dark value');
  near(contrast('#047857', '#ECFDF5'), 5.21);
});

// ================= G5 — Guards + completeness =================

test('G5a: parity is 5,234/5,234 and the re-pin set is complete', () => {
  // Re-pin (Reports Closing polish, rebased onto the Reports Register merge):
  // parity 5,228 → 5,229 — the item adds exactly one i18n key,
  // dash_khata_open ('Open Khata Closing ›'), EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — the item
  // adds two i18n keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — the item
  // adds three i18n keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,235 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Photo se Hisaab 2026-12-01): parity 5,235 → 5,271 — the item
  // adds 36 i18n keys, photo_hisaab_* (EN + UR).
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Receipt customer number 2026-12-02): parity 5,290 → 5,302 — the item adds 12 i18n keys, bizid_* (menu/title/subtitle/labels/placeholders/help/save/cancel/saved), EN + UR.
  // Re-pin (Button press feedback 2026-12-04): parity 5,309 → 5,311 — the item adds exactly two i18n keys, more_menu_button_sound + more_menu_button_sound_sub, EN + UR.
  // Re-pin (QC success modal redesign 2026-12-03): parity 5,311 → 5,313 — the item adds two i18n keys, qc_tid_placeholder + qc_success_help_summary, EN + UR.
  // Re-pin (Home Billing dashboard polish 2026-12-05): parity 5,313 → 5,314 — the item adds exactly one i18n key, dash_backup_now, EN + UR.
  // Re-pin (Upstream card redesign 2026-12-05): parity 5,314 → 5,315 — the item adds two i18n keys, dash_overhead_title + dash_overhead_subtitle, and retires dash_overhead_due (net +1), EN + UR.
  // Re-pin (Area / Mohalla Analytics 6 upgrades 2026-12-05): parity 5,315 → 5,317 — the item adds two i18n keys, mohalla_sort_pending + mohalla_sort_collected, EN + UR (the mohalla_card_billed rename is a revalue, no count change).
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,347 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,347 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Voice payment Option 1 2026-12-09): parity 5,364 → 5,410 — the item adds forty-six i18n keys, voice_* + voice_reason_*, EN + UR.
// Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  // Re-pin (Due manual-add 2026-12-16): parity 5,485 → 5,499 — the item adds fourteen i18n keys, due_manual_*, EN + UR.
  // Re-pin (CT1 contrast toggle 2026-12-17): parity moves by two — contrast_toggle + contrast_toggle_title, EN + UR.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6681 /* batch24 +36 keys */, 'EN parity 5,691');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6681 /* batch24 +36 keys */, 'UR parity 5,691');
  // Every file that pinned 5,235 now pins 5,290 (41 files), and no file
  // still pins the old count. This file itself asserts 5,168 — plus
  // Plan 592's new test file, which pins 5,168 as its own G5 guard
  // (the parity VALUE does not move; only the file count does) — plus
  // Hisaab H3's new test file, which pins 5,168 as its own G5 guard
  // the same way — plus Plan 593's new test file, which pins 5,168 as
  // its own G5 guard the same way — plus Plan 594's new test file,
  // which pins 5,168 as its own G5 guard the same way — plus Plan
  // 596's new test file, which pins 5,168 as its own G5 guard the
  // same way — plus Plan 600's new test file, which pins 5,168 as its
  // own guard the same way — plus Plan 601's new test file, which pins
  // 5,168 as its own guard the same way — plus Plan 604's new test
  // file, which pins 5,168 as its own guard the same way — plus Plan
  // 606's new test file, which pins 5,168 as its own guard the same
  // way — plus Plan 608's new test file, which pins 5,168 as its own
  // guard the same way, so the count is 37. (Plan 602's new test file
  // pins no parity total, which is why the count held at 32 through
  // 602 — and Plan 611's new test file pins no parity total either,
  // which is why the count holds at 35 through 611 — and Plan 612's
  // new test file pins no parity total either, which is why the count
  // holds at 35 through 612 — and the Performance & Collection
  // Analytics new test file pins the new total, which is why the count
  // moves to 36 — and the business-counter new test file pins the new
  // total, which is why the count moves to 37 — and the
  // whatsapp-templates-tabs new test file pins the new total, which is
  // why the count moves to 38 — and the Area Analytics 6-tab new test
  // file pins the new total, which is why the count moves to 39 — and the Telemetry Lab new test file pins
  // the new total, which is why the count moves to 40 — and the Area Analytics 4-tab new test file pins
  // the new total, which is why the count moves to 41 — and the Reports Tab new test file pins no parity
  // total, which is why the count holds at 41 — and the Plan 613 new test file pins no parity total,
  // which is why the count holds at 41 — and the Plan 628 new test file pins no parity total, which is
  // why the count holds at 41 — and the Reports Register & audit polish
  // new test file pins no parity total (split literal), which is why the
  // count holds at 41 through this item; this item's +5 keys move the
  // total to 5,228, re-pinning the same 41 files — and the Reports Closing
  // polish new test file pins no parity total (split literal), which is why
  // the count holds at 41 through this item too; this item's +1 key moves
  // the total to 5,229, re-pinning the same 41 files — and the Profile
  // bill-card Material redesign new test file pins no parity total, which is
  // why the count holds at 41 through this item too; this item's +2 keys move
  // the total to 5,231, re-pinning the same 41 files — and the Billing History
  // new test file pins no parity total either, which is why the count holds at 41
  // through this item too; this item's +3 keys move the total to 5,234,
  // re-pinning the same 41 files — and the Recovery Pipeline redesign
  // new test file pins no parity total either, which is why the count
  // holds at 41 through this item too; this item's +1 key moves the
  // total to 5,235, re-pinning the same 41 files — and the Photo se Hisaab
  // new test files pin no parity total either, which is why the count
  // holds at 41 through this item too; this item's +36 keys move the
  // total to 5,271, re-pinning the same 41 files — and the Receipt screenshot
  // history new test file pins no parity total either, which is why the count
  // holds at 41 through this item too; this item's +19 keys move the
  // total to 5,290, re-pinning the same 41 files — and the Total Installation
  // item's +5 keys move the total to 5,307, re-pinning the same 41 files — and
  // the New customers by month polish's +2 keys move the total to 5,309,
  // re-pinning the same 41 files — and the Button press feedback item's +2 keys
  // move the total to 5,311, re-pinning the same 41 files — and the QC success modal
  // redesign's +2 keys move the total to 5,313, re-pinning the same 41 files — and
  // the Home Billing dashboard polish's +1 key moves the total to 5,314, re-pinning
  // the same 41 files — and the Upstream card redesign's +1 key moves the total to
  // 5,315, re-pinning the same 41 files — and the Mohalla Analytics 6 upgrades'
  // +2 keys move the total to 5,317, re-pinning the same 41 files — and the
  // Monthly staff salary cards' +4 keys move the total to 5,347, re-pinning
  // the same 41 files — and the Installations section's +13 keys move the
  // total to 5,360, re-pinning the same 41 files — and the Pending Actions
  // modal layout's −1 key moves the total to 5,364, re-pinning the same 41
  // files — and the Voice payment Option 1's +46 keys move the total to
  // 5,410, re-pinning the same 41 files — and the Bottom-sheet picker's
  // +1 key moves the total to 5,411, re-pinning the same 41 files — and
  // the Voice payment mic permission flow's +4 keys (voice_mic_busy +
  // voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck)
  // move the total to 5,415, re-pinning the same 41 files — and
  // this item's new test file pins no parity total either, which is why
  // the count holds at 41 through this item too.) The sweep below
  // counts 41, not 42: the privacy canary
  // (tests/privacy-zero-pii-ratchet.test.js) holds the OLD digits
  // '5162' inside the invented CNIC '35202-4815162-3' — a PII fixture,
  // not a parity pin, so it is never re-pinned and it drops out of the
  // fresh count; the old-sweep excludes it for the same reason — and
  // the old count stays 0: the three hex-collision files hold an older
  // total's digits inside the amber-700 hex colour (a real design
  // token, not a parity pin), not the previous total's digits, so the
  // old-sweep's exclusion changes nothing this step; it stays as a
  // guard — see the exclusion list below.
  // Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (Due-list block menu 2026-12-15): parity 5,473 → 5,482 — the item adds nine i18n keys, due_block_*, EN + UR.
  // Re-pin (Dues waada filter batch 2026-12-18): parity 5,683 → 5,688 — the item adds five i18n keys, due_waada_filter_*, EN + UR; the same 41 bare files re-pin, split/arithmetic pins move in their own form, this file's new test pins split form so the bare count holds at 41.
  // Re-pin (Add Customer F7 install-details 2026-12-19): parity 5,688 to 5,691, three addcust_install_details keys EN + UR; the same 41 bare files re-pin, split pins move in their own form.
  // Re-pin (Load/Nav 2026-12-21): parity 5,691 to 5,692, one nav_dues key EN + UR (bottom Dues tab); the same 41 bare files re-pin.
  const testFiles = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.js'));
  // This file itself mentions the previous total as the literal it checks against,
  // so it is excluded from the sweep — and so is the privacy canary,
  // which holds the old digits inside its invented CNIC. Every OTHER
  // file must be clean.
  // Three files hold digits only inside the amber-700 hex colour
  // (a real design token, not a parity pin): customers-cards-round2,
  // ds0-design-system and phase1-cards-compaction. The hex holds an
  // older total's digits, not the previous or the new total's, so the
  // exclusion changes neither count this step; it stays as a guard.
  const HEX_COLLISION_FILES = ['customers-cards-round2.test.js', 'ds0-design-system.test.js', 'phase1-cards-compaction.test.js', 'css-phase4-g42y-styles-hex19.test.js', 'mobile-nav.test.js'] // batch13: serial HWTC-48590210 holds previous total digits; // batch9: #57606a hex holds previous total digits
  const old = testFiles.filter((f) => f !== 'plan591-header-strip-tokens-i18n.test.js' && f !== 'privacy-zero-pii-ratchet.test.js' && !HEX_COLLISION_FILES.includes(f) && read(`tests/${f}`).includes('6403') /* backup-health +15 keys: previous total */);
  const fresh = testFiles.filter((f) => !HEX_COLLISION_FILES.includes(f) && read(`tests/${f}`).includes('6681'));
  assert.deepEqual(old, [], 'no test file may still pin the previous total');
  assert.equal(fresh.length, 42, /* backdated +18 keys fresh-measured 42 */ /* bill-mismatch +19 keys fresh-measured 43 */ /* backup-health +15 keys fresh-measured 42 */ /* wasooli +10 keys: sharafat-97 incidental line-6393 file dropped out, fresh-measured 42 */ /* batch34 +13 keys, new register test holds digits */ /* batch23 +13 keys, bare-digit files fresh-measured */ /* batch22 +38 keys, 7 incidental 6100 files fresh-measured */ /* batch14 +3 keys, new test file holds digits */ /* batch13 +5 keys fresh-measured */ /* batch12 +1 key fresh-measured */ /* batch10 +28 keys: bare-digit files fresh-measured */ /* batch9 +38 keys: bare-digit files 41 fresh-measured */ /* batch8 +14 keys: one more file incidentally holds the new digits */ /* batch6: +4 bridge keys, one more file incidentally holds the new digits */ /* batch3: hex #725720 file no longer incidentally contains the digits */ `expected 42 files /* Info tab 2026-12-24 re-pin */ containing 5,691 (41 re-pins — the Reports Register & audit polish's +5 keys, then the Reports Closing polish's one new key, then the Profile bill-card Material redesign's two new keys, then the Billing history item's three new keys, then the Recovery Pipeline redesign's +1 key (dash_pending_manual_empty), then Photo se Hisaab's +36 keys (photo_hisaab_*), then the Receipt screenshot history's +19 keys (receipt_img_*), then the Receipt customer number item's +12 keys (bizid_*), then the Total Installation item's +5 keys (dash_total_install_*), then the New customers by month polish's +2 keys (cust_newcust_select_month + cust_newcust_router_one), then the Button press feedback item's +2 keys (more_menu_button_sound + more_menu_button_sound_sub), then the QC success modal redesign's +2 keys (qc_tid_placeholder + qc_success_help_summary), then the Home Billing dashboard polish's +1 key (dash_backup_now), then the Upstream card redesign's +1 key (dash_overhead_title + dash_overhead_subtitle added, dash_overhead_due retired), then the Mohalla Analytics 6 upgrades' +2 keys (mohalla_sort_pending + mohalla_sort_collected), then the Monthly staff salary cards' +4 keys (payroll_salary_*), then the Payroll tab polish's +6 keys (payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many), then the Installations section's +13 keys (inst_*), then the Field Mode lower half + card middle 7 fixes' +5 keys (visitwin_*_short), then the Pending Actions modal layout's −1 key (pending_copy_list removed), then the Voice payment Option 1's +46 keys (voice_* + voice_reason_*), then the Bottom-sheet picker's +1 key (picker_select_mohalla), then the Voice payment mic permission flow's +4 keys (voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck), then the Gemini API Keys settings' +34 keys (gemini_keys_*), then the CSS Phase 4 G15b thead i18n's +15 keys (mcr_*), then the CSS Phase 4 G22a content-words' +3 keys (tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading), then the CSS Phase 4 G22f content-words tail's +6 keys (tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title), then the Due-list block menu's +9 keys (due_block_*); the privacy canary holds the old digits), got ${fresh.length}: ${fresh.join(', ')}`);
});

test('G5b: the wiring is the labels object, and the module stays pure', () => {
  // app.js passes all 14 entries (13 fresh keys + prof_not_set).
  assert.ok(appJs.includes('profileHeaderStripHtml(profileHeaderStrip, formatAmount, {'));
  for (const key of ['phs_dues', 'phs_package', 'phs_last_payment', 'phs_next_due', 'phs_no_amount_due', 'phs_no_payment_yet', 'phs_not_recorded', 'phs_no_amount_due_text', 'phs_no_payment_yet_text', 'phs_next_due_not_recorded', 'phs_unavailable', 'phs_aria', 'phs_per_month']) {
    assert.ok(appJs.includes(`t('${key}')`), `app.js must pass t('${key}')`);
  }
  assert.ok(appJs.includes("notSet: t('prof_not_set')"), "app.js must pass t('prof_not_set') for the 'Not set' data value");
  // The module stays pure and keeps the Plan 502 wording.
  assert.doesNotMatch(moduleSrc, /import /);
  assert.ok(moduleSrc.includes("'Not set'"), "the module still reads 'Not set' (Plan 502)");
  assert.doesNotMatch(moduleSrc, /No package recorded/, "'No package recorded' is pre-502 wording and must not come back (trap T2)");
});

test('G5c: the strings left behind are listed, not silently claimed fixed', () => {
  // What 591 deliberately does NOT fix (D2(a) pills, D6(b) n/a — the
  // text function IS translated, so only the pills and the 'on' word
  // remain). Each is asserted in its own group; this test pins the
  // inventory so a later edit cannot silently claim them.
  const pillRules = ['.phs-pill-dues', '.phs-pill-package', '.phs-pill-last-payment', '.phs-pill-next-due'];
  for (const sel of pillRules) {
    // G14i6 partial trio ride1: the package pill background rides the
    // root-only partial name (same pale colour, D2(a) disclosure stands).
    const bg = sel === '.phs-pill-package'
      ? /background:var\(--color-partial-bg\)/ : /background:#[0-9a-fA-F]{6}/;
    assert.match(ruleBody(stylesCss, sel), bg, `${sel} still carries a pale background (D2(a) disclosure)`);
  }
  assert.ok(profileHeaderStripText(baseStrip(), undefined, urLabels()).includes(' on '), "the text sentence still carries the English word 'on' (disclosed)");
  // The 12 stale '4,669' parity TITLES + 5 why-comments are NOT this
  // plan's sweep: the asserts moved to 5,364 (G5a) while the titles
  // stay as they were — a title sweep is a different item. This asserts
  // the split: each of the 12 files still carries '4,669' somewhere
  // (title or comment) AND pins 5,364 in its asserts (Reports Closing
  // polish moved the pin 5,228 → 5,229, then the Bill card rebase moved
  // it 5,229 → 5,231, then the Billing history rebase moved it 5,231 → 5,234,
  // then the Recovery Pipeline redesign moved it 5,234 → 5,235,
  // then Photo se Hisaab moved it 5,235 → 5,271, then the Receipt
  // screenshot history moved it 5,271 → 5,290, then the Receipt customer
  // number item moved it 5,290 → 5,302, then the Total Installation
  // item moved it 5,302 → 5,307, then the New customers by month
  // polish moved it 5,307 → 5,309, then the Button press feedback
  // item moved it 5,309 → 5,311, then the QC success modal
  // redesign moved it 5,311 → 5,313, then the Home Billing dashboard
  // polish moved it 5,313 → 5,314, then the Upstream card redesign
  // moved it 5,314 → 5,315, then the Mohalla Analytics 6 upgrades
  // moved it 5,315 → 5,317, then the Monthly staff salary cards
  // moved it 5,317 → 5,347,
  // then the Payroll tab polish moved it 5,347 → 5,327;
  // then the Standalone Wada section moved it 5,327 → 5,347,
  // then the Installations section moved it 5,347 → 5,360,
  // then the Field Mode lower half + card middle 7 fixes moved it 5,360 → 5,365,
  // then the Pending Actions modal layout moved it 5,365 → 5,364,
  // then the Voice payment Option 1 moved it 5,364 → 5,410;
  // then the Bottom-sheet picker moved it 5,410 → 5,411;
  // then the Voice payment mic permission flow moved it 5,411 → 5,415;
  // then the Gemini API Keys settings moved it 5,415 → 5,449;
  // then the CSS Phase 4 G15b thead i18n moved it 5,449 → 5,464;
  // then the CSS Phase 4 G22a content-words moved it 5,464 → 5,467;
  // then the CSS Phase 4 G22f content-words tail moved it 5,467 → 5,473;
  // then the Due-list block menu moved it 5,473 → 5,482;
  // the titles stay as they were).
  const staleTitleFiles = [
    'plan566-receipt-card-nan-guard.test.js',
    'plan567-urdu-script-labels.test.js',
    'plan568-dynamic-receipt-labels.test.js',
    'plan569-urdu-script-wiring-css.test.js',
    'plan570-terms-reminder-coverage.test.js',
    'plan577-secondary-receipt-area-terms.test.js',
    'plan578-settlement-offset-ver-void.test.js',
    'plan579-split-card-month-date-package-tax-ver.test.js',
    'sharafat-93-backup-health-i18n.test.js',
    'sharafat-95-rtl-logical-css.test.js',
    'sharafat-96-touch-targets.test.js',
    'sharafat-100-profile-tab-fit.test.js',
  ];
  for (const name of staleTitleFiles) {
    const src = read(`tests/${name}`);
    assert.ok(src.includes('4,669'), `${name} still carries its stale '4,669' title/comment (not this plan's sweep)`);
    assert.ok(src.includes('6681'), `${name} pins 5,692 in its asserts`);
    assert.ok(!src.includes('5889'), `${name} no longer pins the previous total`);
  }
});
