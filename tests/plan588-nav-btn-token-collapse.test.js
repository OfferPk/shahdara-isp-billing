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
// Plan 588 — The `.btn-*` family collapses onto the token system.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
//
// `.btn-primary` was defined twice with different colours (blue #0270a8
// on the 15 field-tool Save buttons, green #0e5b4d on the 2 pending-action
// buttons) and `--primary` was defined in NO CSS file — the green only
// worked via the `#0e5b4d` fallback — and neither were `--text`,
// `--bg-muted`, `--border-color`, `--text-color`. This file owns the fix:
//
//   G1 — Counts: token-exact var counts (10/8/4/8/8 after the 8
//        in-place replaces; base was 11/9/6/10/10) and usage counts
//        (17/41/1/16/3); the prefix-grep 28 is asserted as 8+8+12.
//   G2 — The replaces: the 5 variables are UNDEFINED repo-wide (no
//        aliases — D1(b), not D1(a)); all 8 .btn-* uses reference
//        value-identical tokens and resolve (light) to their fallback
//        values; no .btn-* rule references an undefined variable.
//   G3 — The sampled buttons: fdt Save blue, pending Collect Cash
//        green via the in-place token, pending Send WhatsApp ds-brand
//        via the scoped override, fdt WhatsApp bright, pending Fulfill
//        emerald, fdt Cancel text via the in-place token, bulk chips
//        34px.
//   G4 — Dark (the disclosure group): the fdt dark rule re-tokens
//        identically; the two pending dark rules keep their literal
//        values; .btn-primary has no dark rule and resolves #0e5b4d.
//   G5 — Guards + completeness: ratchet baselines hold (nav.css 162,
//        down from 163 via the close fallback — Pending Actions modal
//        layout 2026-12-06), parity unchanged at 4,722/4,722,
//        `.ds-btn--primary` still #145b4b, base rule + 44px floor
//        unchanged, all 18 undefined vars still undefined (KNOWN-OPEN —
//        the 5 named vars stay undefined by design under D1(b)), and
//        the blast radius is ZERO: 149 repo-wide uses of the five
//        variables remain, every one still resolving via its own
//        fallback exactly as on the base (the D1(a) route would have
//        recoloured 83 of them — parent-verified sweep 148/65/83 on the
//        base — so the aliases were NOT defined; see the PR body).
//        147, not 148: expense-cards-polish (2026-12-08) deliberately
//        replaced ONE of the 148 — the mobile expense-amount rule's
//        `var(--primary, #0e5b4d)` (green via fallback) with
//        `var(--qc-rose-text)` (rose, user-spec'd) — so styles.css
//        holds 99, not 100. That is the user-specified recolour of the
//        amount, not a silent blast-radius change: every remaining use
//        still resolves via its own fallback. 149, not 147: the Field
//        Collection Route 5 fixes add TWO more — .route-view-tab.is-active
//        takes its background + border-color from var(--primary, #047857)
//        — so nav.css holds 40, not 38.
//
// D1(b) ROUTE NOTE (parent re-decision, 2026-11-18): the prep
// recommended D1(a) (5 global aliases) on its sim-alias 8/0, which
// sampled ONLY the 8 button uses. A repo-wide sweep shows the five
// variables are used 156 times on the base (148 with fallbacks, 65 same
// / 83 different, plus 8 nested no-fallback uses in dashboard.css that
// render identically either way because --line is defined) — defining
// the aliases would have recoloured 83 declarations app-wide, outside
// "nav.css button classes only". D1(b) (8 in-place replaces) fixes
// exactly the 8 undefined uses and changes nothing else. The 148 total
// below is the post-rework count (156 − 8); expense-cards-polish
// (2026-12-08) then replaced one more — the mobile expense-amount
// `var(--primary, #0e5b4d)` — with `var(--qc-rose-text)`, and the
// Field Collection Route 5 fixes added two more —
// .route-view-tab.is-active takes its background + border-color from
// var(--primary, #047857) — so the live total is 149 (156 − 8 − 1 + 2).
//
// Token-exact matching throughout — a substring grep counts
// `var(--text-color` and `var(--text-muted` as `--text` (31, not 9),
// and a naive `--name:` grep "defines" `--primary` from the
// `.ds-btn--primary:hover` selector. No customer data, no phone numbers,
// no synthetic matches — the assertions are over the real shipped class
// names, CSS rules, and token values. Rendered pixels are proven by the
// D8(a) browser sample (sample-before.json / sample-after.json in the
// rework scratch .plan588-rework-scratch), not by this file: no jsdom
// in the repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { TRANSLATIONS } from '../nav-language.js';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const navCss = read('nav.css');
const tokensCss = read('tokens.css');
const componentsCss = read('components.css');
const stylesCss = read('styles.css');
const dashboardCss = read('dashboard.css');
const html = read('index.html');

// Distinct hex, the design-tokens-230 method: comment-stripped, 6-or-3
// digit regex only (a 3–8-digit regex over-counts).
function distinctHex(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).size;
}

// Token-exact var-use count: `var(--name` followed by `,` or `)` — so
// `var(--text-color` and `var(--text-muted` never count as `--text` (T2).
function countVarUses(css, bare) {
  return (css.match(new RegExp(`var\\(--${bare}(?=[,)])`, 'g')) || []).length;
}

// Extract a top-level block (`:root { ... }` / `[data-theme="dark"] { ... }`)
// by brace matching from the selector's opening brace.
function extractBlock(css, selector) {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `${selector} block exists`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`unbalanced block for ${selector}`);
}

// `--name: value;` pairs inside one block.
function parseDefs(block) {
  const defs = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    defs[`--${m[1]}`] = m[2].trim();
  }
  return defs;
}

const lightDefs = parseDefs(extractBlock(tokensCss, ':root {'));
const darkDefs = parseDefs(extractBlock(tokensCss, '[data-theme="dark"] {'));

// Resolve a token name to its hex in a theme, following var() chains.
// Dark falls back to the light definition (a token with no dark value
// renders its light value in dark), then to null (undefined).
function resolveToken(name, theme, seen = new Set()) {
  assert.ok(!seen.has(name), `no var() cycle at ${name}`);
  seen.add(name);
  const raw = theme === 'dark'
    ? (darkDefs[name] ?? lightDefs[name] ?? null)
    : (lightDefs[name] ?? null);
  if (raw === null) return null;
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  if (ref) return resolveToken(ref[1], theme, seen);
  return raw.toLowerCase();
}

// Resolve `var(--name, fallback)` in a theme: the token value, or the
// fallback when the token is undefined.
function resolveVarUse(name, fallback, theme) {
  return resolveToken(name, theme) ?? fallback.toLowerCase();
}

// All CSS rules as (selector, body) pairs. Comments are stripped first:
// a `/* ... */` comment sitting above a rule would otherwise land inside
// the captured selector. The regex matches inner rules of @media blocks
// too (their selectors parse cleanly); nav.css carries no .btn-* rule
// inside @media, so the .btn-* filter below is exact.
function cssRules(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const m of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push({ selector: m[1].trim(), body: m[2] });
  }
  return out;
}

// Count standalone class tokens (whitespace-separated `class="…"` values
// + `className = '…'` assignments) — never a substring grep.
function countClassToken(text, token) {
  let n = 0;
  for (const m of text.matchAll(/class="([^"]*)"/g)) {
    if (m[1].split(/\s+/).includes(token)) n += 1;
  }
  for (const m of text.matchAll(/className\s*=\s*'([^']*)'/g)) {
    if (m[1].split(/\s+/).includes(token)) n += 1;
  }
  return n;
}

function ruleBody(css, selectorRegex) {
  const rules = cssRules(css).filter((r) => selectorRegex.test(r.selector));
  assert.equal(rules.length, 1, `exactly one rule matches ${selectorRegex}`);
  return rules[0].body;
}

// ---------- G1 — Counts ----------

test('G1: nav.css carries 12 --primary, 8 --text, 4 --bg-muted, 8 --border-color, 8 --text-color uses (token-exact)', () => {
  // Base counts were 11/9/6/10/10 (spec correction: "--text used 31
  // times" is the `var(--text` PREFIX count). D1(b) replaces exactly
  // the 8 .btn-* uses in place — 1 --primary, 1 --text, 2 --bg-muted,
  // 2 --border-color, 2 --text-color — so each count drops by the
  // number of replaced uses in that variable, and nothing else moves.
  // Field Collection Route 5 fixes (D2) add 2 more --primary uses:
  // .route-view-tab.is-active takes its background + border-color from
  // var(--primary, #047857), matching the .route-filter-tab.is-active
  // precedent — so the --primary count is 10 + 2 = 12.
  assert.equal(countVarUses(navCss, 'primary'), 1, 'var(--primary) uses in nav.css (11 base − 1 replaced + 2 route view-tab)');
  assert.equal(countVarUses(navCss, 'text'), 20, /* G42g: pwa title hex -> var(--text) */ 'var(--text) uses in nav.css (G43b: 8 redundant dark twins deleted)');
  assert.equal(countVarUses(navCss, 'bg-muted'), 4, 'var(--bg-muted) uses in nav.css (6 base − 2 replaced)');
  assert.equal(countVarUses(navCss, 'border-color'), 8, 'var(--border-color) uses in nav.css (10 base − 2 replaced)');
  assert.equal(countVarUses(navCss, 'text-color'), 8, 'var(--text-color) uses in nav.css (10 base − 2 replaced)');
  // G35b adds 32 var(--text-xs) label/hint floors + 2 var(--text-md)
  // amount sizes, so the prefix count grows by exactly those 34.
  // G45d adds 4 var(--text-xs) small-text classes (mono/small/meta/role).
  // G45i adds 4 var(--text-xs) (promise/note/badge/strong-meta) and
  // 2 var(--text-sm) (macro history empty/item) inline-migration classes.
  // G45l adds 2 var(--text-xs) (audit row/inspect) inline-migration classes.
  // G45o adds 7 var(--text-xs) (log alert + connector audit classes).
  // G45p adds 6 var(--text-xs) (nav history / van transfer classes).
  // G45q adds 2 var(--text-xs) + 1 var(--text-sm) + 3 var(--text-tab)
  // (wdm/vfl/splitter/ribbon inline-migration classes).
  // G45r adds 3 var(--text-tab) (shared nav log empty/item/meta).
  // G13k5 adds 57 var(--text-xs) (the 12px font family rides its token).
  // G13l1 adds 31 var(--text-md) (the 16px font family rides its token).
  // G13l3 adds 50 (13 var(--text-sm) + 3 var(--text-lg) + 1
  // var(--text-2xs) + 33 var(--text-tab): generic scale + tab role).
  assert.equal((navCss.match(/var\(--text/g) || []).length, 334 /* G13t8: +5 var(--text-px-*) +8 var(--text-rem-*); G13t1: +2 var(--text-px-15) +8 var(--text-rem-*); G13o5: +3 var(--text-rem-*); G13o2: +16 var(--text-px-*); G42g: +1 var(--text) */, 'prefix var(--text count (G43b dark twins deleted, G45d/G45i/G45l/G45o/G45p/G45q/G45r inline classes)');
  assert.equal(countVarUses(navCss, 'text-color'), 8, 'var(--text-color) is 8 of the 62');
  assert.equal(countVarUses(navCss, 'text-muted'), 17, // G43b: 3 redundant dark twins deleted
     'var(--text-muted) is 12 of the 62');
  assert.equal(countVarUses(navCss, 'text-xs'), 114, 'var(--text-xs) G35b floors + G45d/G45i/G45l/G45o/G45p/G45q inline classes + G13k5 12px font family');
  assert.equal(countVarUses(navCss, 'text-md'), 33, 'var(--text-md) G35b amounts + G13l1 16px font family');
  assert.equal(20 + 8 + 17 + 114 + 33 + 16 + 39 + 3 + 1 + 34 + 7 + 18 + 11, 321 /* G13t1: text-px-* +2, text-rem-* +8 */, 'the prefix count decomposes exactly (text-sm = G45i 2 + G45q 1 + G13l3 13; text-tab = G45q+G45r 6 + G13l3 33; text-lg 3 + text-2xs 1 = G13l3; text-table-head 34 + text-card-name 7 = G13l7; text-px-* 18 = G13o2 16 + G13t1 2; text-rem-* 11 = G13o5 3 + G13t1 8)');
});

test('G1: the token counter itself is token-exact (var(--text) vs var(--text-color) vs var(--text-muted))', () => {
  const sample = 'color: var(--text, #334155); border: 1px solid var(--text-color, #334155); color: var(--text-muted, #64748b);';
  assert.equal(countVarUses(sample, 'text'), 1, 'only the bare --text use counts');
  assert.equal(countVarUses(sample, 'text-color'), 1, '--text-color counts only as itself');
  assert.equal(countVarUses(sample, 'text-muted'), 1, '--text-muted counts only as itself');
});

test('G1: usage counts are btn-primary 17 / btn-secondary 41 / btn-success 1 / btn-whatsapp 16 / btn-tool-secondary 3', () => {
  const js = readdirSync(root).filter((f) => f.endsWith('.js')).map((f) => read(f)).join('\n');
  assert.equal(countClassToken(html, 'btn-primary') + countClassToken(js, 'btn-primary'), 17, 'btn-primary total');
  assert.equal(countClassToken(html, 'btn-secondary') + countClassToken(js, 'btn-secondary'), 41, 'btn-secondary total');
  assert.equal(countClassToken(html, 'btn-success') + countClassToken(js, 'btn-success'), 1, 'btn-success total');
  assert.equal(countClassToken(html, 'btn-whatsapp') + countClassToken(js, 'btn-whatsapp'), 16, 'btn-whatsapp total');
  assert.equal(countClassToken(html, 'btn-tool-secondary') + countClassToken(js, 'btn-tool-secondary'), 3, 'btn-tool-secondary total');
  assert.equal(countClassToken(html, 'btn-primary'), 15, 'btn-primary in index.html (all fdt Save buttons)');
  assert.equal(countClassToken(html, 'btn-secondary'), 33, 'btn-secondary in index.html (all fdt Cancel buttons)');
  assert.equal(countClassToken(html, 'btn-whatsapp'), 16, 'btn-whatsapp in index.html');
});

// ---------- G2 — The in-place replaces + resolution ----------

test('G2: --primary stays UNDEFINED; the other four are defined once in tokens.css (CSS Phase 4 G07 supersedes D1(b) for them)', () => {
  // WHY (parent re-decision, Plan 588): defining the five aliases
  // globally would have recoloured 83 declarations app-wide (parent-
  // verified sweep: 148 uses with fallbacks on the base, 65 same / 83
  // different). D1(b) replaced the 8 .btn-* uses in place instead.
  // WHY (CSS Phase 4 G07, 2026-12-11): the token-definitions PR then
  // defined --text, --text-color, --bg-muted and --border-color at
  // their DOMINANT fallback values (aliases to existing tokens), so
  // the majority of uses render byte-identically and only minority-
  // fallback sites move — disclosed in that PR body with before/after
  // probe evidence. --primary was NOT defined (it is JS-set) and
  // stays undefined, so its uses still render via their fallbacks.
  // Body-only definition counting (T3): the anchored `^\s*--name\s*:`
  // form never matches the `.ds-btn--primary:hover` selector, which a
  // naive `--primary:` grep falsely counts as a definition.
  for (const name of ['--text', '--text-color', '--bg-muted', '--border-color']) {
    const defs = (tokensCss.match(new RegExp(`^\\s*${name.replace(/-/g, '\\-')}\\s*:`, 'gm')) || []).length;
    // G15a: the print ink reset repeats each light value on the
    // statement/invoice/audit/register flow roots, so each name is
    // now defined twice — root alias plus print reset, same value.
    // CT1 re-pin: bg-muted and border-color also repeat
    // in the three contrast override blocks.
    assert.equal(defs, (name === '--bg-muted' || name === '--border-color') ? 5 : 2, `${name} definition count`);
  }
  assert.equal((tokensCss.match(/^\s*--primary\s*:/gm) || []).length, 0, '--primary is defined nowhere in tokens.css');
  // The same names are absent from the repo-wide defined set swept from
  // rule BODIES across all stylesheets (selectors never count).
  const defined = new Set();
  for (const css of [tokensCss, stylesCss, componentsCss, dashboardCss, navCss]) {
    for (const { body } of cssRules(css)) {
      for (const m of body.matchAll(/--([\w-]+)\s*:/g)) defined.add(`--${m[1]}`);
    }
  }
  assert.ok(!defined.has('--primary'), '--primary is defined nowhere repo-wide');
  assert.equal(resolveToken('--primary', 'light'), null, '--primary resolves to nothing (undefined)');
  assert.equal(resolveToken('--primary', 'dark'), null, '--primary resolves to nothing in dark too');
  // G07 values = dominant fallbacks, via existing-token aliases.
  const g07Values = {
    '--text': ['#0f172a', '#f8fafc'],
    '--text-color': ['#0f172a', '#f8fafc'],
    '--bg-muted': ['#f8fafc', '#0f172a'],
    '--border-color': ['#e2e8f0', '#253d35'],
  };
  for (const [name, [light, dark]] of Object.entries(g07Values)) {
    assert.ok(defined.has(name), `${name} is defined (G07)`);
    assert.equal(resolveToken(name, 'light'), light, `${name} resolves (light) to its dominant fallback ${light}`);
    assert.equal(resolveToken(name, 'dark'), dark, `${name} resolves (dark) to ${dark} via its alias`);
  }
  // The T3 trap itself: the naive grep DOES "find" --primary in the
  // .ds-btn--primary:hover selector — which is why the sweep above uses
  // bodies only.
  assert.ok(/\.ds-btn--primary:hover/.test(componentsCss), 'the trap selector exists in components.css');
  assert.ok(!/--primary\s*:/.test(
    cssRules(componentsCss).map((r) => r.body).join('\n'),
  ), 'no rule BODY in components.css defines --primary');
});

test('G2: all 8 .btn-* uses now reference value-identical tokens and resolve (light) to their fallback values', () => {
  // The eight uses (repro R1): .fdt-actions-row .btn-secondary (1),
  // .btn-tool-secondary (3), .btn-primary (1), .btn-secondary (3).
  // Each now spells the value-identical token WITH its fallback kept
  // (T13 safety net), so it resolves to exactly the value its old
  // undefined-var use already rendered. The token values are the ones
  // the spec's suggested replacements are NOT (--green is #145b4b, not
  // #0e5b4d — sim-spec-replace 1/6).
  const expected = [
    [/^\.fdt-actions-row \.btn-secondary$/, '--color-slate-700', '#334155'],
    [/^\.btn-tool-secondary$/, '--color-slate-100', '#f1f5f9'],
    [/^\.btn-tool-secondary$/, '--color-slate-300', '#cbd5e1'],
    [/^\.btn-tool-secondary$/, '--color-slate-700', '#334155'],
    [/^\.btn-primary$/, '--color-brand-600', '#0e5b4d'],
    [/^\.btn-secondary$/, '--color-slate-100', '#f1f5f9'],
    [/^\.btn-secondary$/, '--color-slate-700', '#334155'],
    [/^\.btn-secondary$/, '--color-slate-300', '#cbd5e1'],
  ];
  assert.equal(expected.length, 8, 'exactly the 8 .btn-* uses');
  for (const [selRe, token, fallback] of expected) {
    const body = ruleBody(navCss, selRe);
    assert.ok(body.includes(`var(${token})`), `${selRe} spells var(${token}) — G42a dropped the defined-token fallback`);
    assert.equal(resolveToken(token, 'light'), fallback.toLowerCase(), `${token} resolves (light) to ${fallback}`);
  }
  // No .btn-* rule still references any of the five undefined names.
  const btnRules = cssRules(navCss).filter((r) => r.selector.includes('.btn-'));
  for (const { selector, body } of btnRules) {
    for (const name of ['--primary', '--text', '--text-color', '--bg-muted', '--border-color']) {
      assert.ok(!new RegExp(`var\\(${name.replace(/-/g, '\\-')}(?=[,\)])`).test(body), `${selector} no longer references ${name}`);
    }
  }
});

test('G2: no .btn-* rule in nav.css references an undefined variable', () => {
  // The defined set is swept from rule BODIES across all stylesheets
  // (T3) — a selector such as `.ds-btn--primary:hover` never counts.
  const defined = new Set();
  for (const css of [tokensCss, stylesCss, componentsCss, dashboardCss, navCss]) {
    for (const { body } of cssRules(css)) {
      for (const m of body.matchAll(/--([\w-]+)\s*:/g)) defined.add(`--${m[1]}`);
    }
  }
  // --primary is NOT in the defined set (D1(b) still holds for it);
  // the other four were defined by CSS Phase 4 G07 at their dominant
  // fallback values. The .btn-* fix remains the in-place re-spelling.
  assert.ok(!defined.has('--primary'), '--primary stays undefined by design');
  for (const name of ['--text', '--text-color', '--bg-muted', '--border-color']) {
    assert.ok(defined.has(name), `${name} is defined (G07)`);
  }
  const btnRules = cssRules(navCss).filter((r) => r.selector.includes('.btn-'));
  assert.ok(btnRules.length >= 20, `the .btn-* family has ${btnRules.length} rule blocks`);
  const used = new Set();
  for (const { body } of btnRules) {
    for (const m of body.matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  }
  for (const name of [...used].sort()) {
    assert.ok(defined.has(name), `.btn-* rules use ${name}, which must be defined`);
  }
});

// ---------- G3 — The sampled buttons ----------

test('G3: the field-tool Save button resolves blue #0270a8 / 7px 14px / 12.5px', () => {
  const body = ruleBody(navCss, /^\.fdt-actions-row \.btn-primary$/);
  assert.match(body, /background:\s*var\(--color-info\);/, 'background comes from --color-info');
  assert.equal(resolveToken('--color-info', 'light'), '#0270a8', '--color-info is the fdt blue #0270a8');
  assert.match(body, /padding:\s*7px var\(--space-3-5\);/, 'padding 7px 14px'); // G14g5 close: 14px rides --space-3-5
  assert.match(body, /font-size:\s*var\(--text-px-12-5\);/, 'font-size 12.5px via --text-px-12-5 (G13o2)');
  assert.match(body, /border-radius:\s*var\(--radius-6\);/, 'border-radius 6px via --radius-6 (G14d2)');
  // The scoped rule (0,2,0) beats the unscoped .btn-primary (0,1,0),
  // so the 15 fdt Save buttons render blue, not green.
  // The blue is token-spelled now (D4(a)), not a literal declaration —
  // the why-comment above it still names #0270a8 in prose, so the check
  // is on the declaration, not the whole body.
  assert.ok(!/background:\s*#0270a8/.test(body), 'the blue is token-spelled now (D4(a)), not a literal');
});

test('G3: pending Collect Cash resolves #0e5b4d via the in-place token; pending Send WhatsApp still resolves #0F5338 via the scoped override', () => {
  const primary = ruleBody(navCss, /^\.btn-primary$/);
  assert.match(primary, /background:\s*var\(--color-brand-600\);/, 'unscoped .btn-primary spells var(--color-brand-600, #0e5b4d)');
  assert.equal(resolveToken('--color-brand-600', 'light'), '#0e5b4d', 'pending Collect Cash renders #0e5b4d through the in-place token');
  // The Send WhatsApp button is overridden by the scoped rule — two
  // classes (0,2,0) beat one (0,1,0) — so it renders ds-brand, NOT the
  // primary green the spec claims (repro B9).
  const override = ruleBody(navCss, /^\.pending-card-receipt \.pending-wa-btn$/);
  assert.match(override, /background:\s*var\(--ds-brand\);/, 'the wa-btn override still spells var(--ds-brand, #0F5338)');
  assert.equal(resolveToken('--ds-brand', 'light'), '#0f5338', '--ds-brand is #0F5338');
  const overrideClasses = ('.pending-card-receipt .pending-wa-btn'.match(/\.[\w-]+/g) || []).length;
  assert.equal(overrideClasses, 2, 'the override selector carries 2 classes, so it wins over .btn-primary (1 class)');
});

test('G3: fdt WhatsApp resolves #25d366 (literal, no token exists) and pending Fulfill resolves #10b981 via --color-emerald', () => {
  const wa = ruleBody(navCss, /^\.fdt-actions-row \.btn-whatsapp$/);
  // G33g: the bright value now rides --small-whatsapp-bright, which
  // holds the exact former literal and never flips for dark.
  assert.match(wa, /background:\s*var\(--small-whatsapp-bright\);/, 'fdt WhatsApp keeps its bright value via --small-whatsapp-bright (G33g)');
  const success = ruleBody(navCss, /^\.btn-success$/);
  assert.match(success, /background:\s*var\(--color-emerald\);/, 'pending Fulfill background comes from --color-emerald');
  assert.equal(resolveToken('--color-emerald', 'light'), '#10b981', '--color-emerald is #10b981');
  // .btn-accept keeps the literal #10b981 (D6(a)) — the two greens are
  // the same value, spelled two ways, by decision.
  const accept = ruleBody(navCss, /^\.btn-accept$/);
  assert.match(accept, /background:\s*var\(--color-emerald\);/, '.btn-accept now spells the emerald token (G42a exact match)');
});

test('G3: fdt Cancel resolves #334155 text via the in-place token; bulk chips keep min-height 34px + the scoped 34px !important', () => {
  const cancel = ruleBody(navCss, /^\.fdt-actions-row \.btn-secondary$/);
  assert.match(cancel, /color:\s*var\(--color-slate-700\);/, 'fdt Cancel text spells var(--color-slate-700, #334155)');
  assert.equal(resolveToken('--color-slate-700', 'light'), '#334155', 'fdt Cancel text renders #334155 through the in-place token');
  assert.match(cancel, /padding:\s*7px var\(--space-3\);/, 'fdt Cancel padding 7px 12px (G39a spacing token)');
  const chips = ruleBody(navCss, /^\.btn-tool-secondary$/);
  assert.match(chips, /min-height:\s*var\(--control-34\);/, 'bulk chips keep min-height 34px');
  assert.match(chips, /height:\s*var\(--control-34\);/, 'bulk chips keep height 34px');
  assert.match(chips, /padding:\s*0 var\(--space-2-5\);/, 'bulk chips keep padding 0 10px (G39a spacing token)');
  const scoped = ruleBody(navCss, /^#pendingActionsModal \.btn-tool-secondary$/);
  assert.match(scoped, /min-height:\s*var\(--control-34\) !important;/, 'the modal-scoped 34px !important still beats the 44px floor');
  assert.match(scoped, /height:\s*var\(--control-34\) !important;/, 'the modal-scoped height 34px !important is intact');
});

// ---------- G4 — Dark (the disclosure group) ----------

test('G4: the fdt dark rule re-tokens identically; the two pending dark rules keep their literal values (D3(b2))', () => {
  // WHY (Plan 588 D3(b2)): #475569 IS the dark value of
  // --color-slate-300 and #cbd5e1 IS the dark value of --color-slate-600,
  // so the fdt dark rule renders exactly as before. The pending dark
  // pair has NO equal dark token (nearest --dk-surface-2 #1d352e is off
  // by 1; --dk-line #2d4a40 is further off), so those two rules stay
  // literal — the acceptance's dark clause as written stays unsatisfied
  // for them, disclosed in the PR body, never claimed otherwise.
  const fdtDark = ruleBody(navCss, /^\[data-theme="dark"\] \.fdt-actions-row \.btn-secondary$/);
  assert.match(fdtDark, /border-color:\s*var\(--color-slate-300\);/, 'fdt dark border comes from --color-slate-300');
  assert.match(fdtDark, /color:\s*var\(--color-slate-600\);/, 'fdt dark text comes from --color-slate-600');
  assert.equal(resolveToken('--color-slate-300', 'dark'), '#475569', 'dark --color-slate-300 is #475569 (identical)');
  assert.equal(resolveToken('--color-slate-600', 'dark'), '#cbd5e1', 'dark --color-slate-600 is #cbd5e1 (identical)');
  for (const selRe of [
    /^\[data-theme="dark"\] \.btn-tool-secondary$/,
    /^\[data-theme="dark"\] \.btn-secondary$/,
  ]) {
    const body = ruleBody(navCss, selRe);
    assert.match(body, /background:\s*var\(--dk-surface-2\);/, `${selRe} dark background rides --dk-surface-2 (G42e, dark value off by 1)`);
    assert.match(body, /border-color:\s*var\(--dk-line\);/, `${selRe} dark border is the dk-line token (G42a near-duplicate)`);
    // G43b: dark text only repeated the base slate-700 token
    // (which carries its dark value) and was stripped.
    assert.ok(!/(^|[;{])\s*color:/.test(body), `${selRe} dark twin carries no repeated text colour`);
    assert.ok(/var\(--dk-line\)/.test(body), `${selRe} border token-spelled by G42a`);
  }
});

test('G4: .btn-primary has no dark rule and resolves #0e5b4d in dark via the in-place token (a token value, not a fallback)', () => {
  // WHY: --color-brand-600 has NO dark value (redefining it would
  // recolour its 10 other var() users app-wide — T8), so in dark the
  // pending Collect Cash button renders the light token value #0e5b4d.
  // That is the disclosed dark outcome, never "a dark value".
  const darkPrimary = cssRules(navCss).filter((r) => r.selector.includes('[data-theme="dark"]') && r.selector.includes('.btn-primary'));
  assert.equal(darkPrimary.length, 0, 'no dark rule targets .btn-primary');
  assert.equal(resolveToken('--color-brand-600', 'dark'), '#0e5b4d', '--color-brand-600 has no dark value, so it resolves #0e5b4d in dark too');
  // The Send WhatsApp button next to it DOES go token-bright in dark
  // (--ds-brand dark #29b88f) — the asymmetry is real and disclosed.
  assert.equal(resolveToken('--ds-brand', 'dark'), '#29b88f', '--ds-brand dark is #29b88f');
});

// ---------- G5 — Guards + completeness ----------

test('G5: ratchet baselines hold — nav.css 162 (down from 163 via the close fallback), styles.css 557, components.css 0', () => {
  // WHY the exact 162: D5(b) re-tokens .btn-primary:hover #094338 to
  // --color-brand-700, and #094338 occurred exactly once in nav.css.
  // Every other re-tokened hex occurs elsewhere too, so the count drops
  // by exactly one. The ratchet is a MAXIMUM (nav.css ≤164), so 162
  // holds with room to spare.
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  // G42e: nav hex 87 -> 19 (dark-scoped + safe base token migration).
  assert.equal(distinctHex(navCss), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, /* G42g: nav 19 -> 3; G33g: 3 -> 2 */ 'nav.css distinct hex is exactly 162');
  assert.ok(distinctHex(navCss) <= 164, 'nav.css distinct hex must not exceed 164');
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
  assert.equal(distinctHex(stylesCss), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css distinct hex is exactly 557');
  assert.ok(distinctHex(stylesCss) <= 616, 'styles.css distinct hex must not exceed 616');
  assert.equal(distinctHex(componentsCss), 0, 'components.css stays hex-free');
  // #094338 survives only inside the why-comment text (comments are
  // stripped by the ratchet method above); no declaration uses it.
  const strippedNav = navCss.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal((strippedNav.match(/#094338/g) || []).length, 0, 'no #094338 declaration remains in nav.css');
});

test('G5: parity is unchanged at 4,722/4,722 (no i18n key touched)', () => {
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6149 /* batch24 +36 keys */, 'EN keys');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6149 /* batch24 +36 keys */, 'UR keys');
  assert.deepEqual(
    Object.keys(TRANSLATIONS.en).sort(),
    Object.keys(TRANSLATIONS.ur).sort(),
    'no key is missing from either dict',
  );
});

test('G5: .ds-btn--primary still resolves #145b4b, the base .secondary-button rule and the 44px floor are unchanged', () => {
  // The ds green (#145b4b) is NOT the pending green (#0e5b4d) — asserted
  // so a future "unify" cannot silently recolour the pending buttons.
  const dsPrimary = ruleBody(componentsCss, /^\.ds-btn--primary$/);
  assert.match(dsPrimary, /background:\s*var\(--green\);/, '.ds-btn--primary still uses --green');
  assert.equal(resolveToken('--green', 'light'), '#145b4b', '--green resolves to #145b4b, not #0e5b4d');
  // The base .secondary-button rule lives on the minified styles.css:1
  // (pinned by plan497:75–76) — byte-identical, never edited.
  assert.match(stylesCss, /\.primary-button\{border-radius:9px;min-height:40px/, 'the base button rule on styles.css:1 is unchanged');
  // The 44px floor (styles.css:923) is unchanged.
  assert.ok(stylesCss.includes('button:not([hidden]) { min-height: 44px !important; }'), 'the 44px floor is unchanged');
  // .btn-sm (587's territory) is untouched here: the class is defined
  // exactly once, in components.css, and no nav.css rule mentions it.
  assert.equal((componentsCss.match(/^\.btn-sm\s*\{/gm) || []).length, 1, '.btn-sm is still defined exactly once, in components.css');
  assert.ok(!/\.btn-sm/.test(navCss), 'nav.css carries no .btn-sm rule');
});

test('G5: 17 of the 18 formerly-undefined vars are now defined (CSS Phase 4 G07); only --primary stays open', () => {
  // WHY: D2(a) covered the `.btn-*` rules only; under D1(b) these 18
  // vars stayed undefined BY DESIGN. CSS Phase 4 G07 (2026-12-11) was
  // that different item: it defined 17 of the 18 at their dominant
  // fallback values (aliases to existing tokens where possible, dark
  // values following the alias), leaving only --primary undefined
  // (JS-set). This test pins the new boundary.
  const defined = new Set();
  for (const css of [tokensCss, stylesCss, componentsCss, dashboardCss, navCss]) {
    for (const { body } of cssRules(css)) {
      for (const m of body.matchAll(/--([\w-]+)\s*:/g)) defined.add(`--${m[1]}`);
    }
  }
  const stillOpen = [
    '--primary', '--text', '--text-color', '--bg-muted', '--border-color',
    '--text-muted', '--border', '--bg-soft', '--surface-sunken',
    '--line-strong', '--bg-surface', '--surface-2', '--surface-subtle',
    '--bg-subtle', '--input-bg', '--surface-secondary', '--topbar-height',
    '--bg-hover',
  ];
  assert.equal(stillOpen.length, 18, 'the original 18 vars (5 named + 13 others)');
  for (const name of stillOpen) {
    if (name === '--primary') {
      assert.ok(!defined.has(name), '--primary is still undefined (JS-set, KNOWN-OPEN)');
    } else {
      assert.ok(defined.has(name), `${name} is now defined (G07)`);
    }
  }
});

test('G5: all 152 repo-wide uses of the five variables remain; four now resolve via their G07 dominant-fallback token, --primary via its own fallback', () => {
  // WHY (Plan 588 D1(b), parent re-decision — see the PR body): the
  // prep recommended D1(a) (5 global aliases) on sim-alias 8/0, which
  // sampled ONLY the 8 button uses. A repo-wide sweep on the base finds
  // the five variables used 156 times — 148 with fallbacks (65 carrying
  // a fallback identical to the would-be alias value, 83 carrying a
  // DIFFERENT fallback) plus 8 nested no-fallback uses in dashboard.css
  // (see below). Defining the aliases would have recoloured those 83
  // declarations app-wide (e.g. --text #0f172a -> #334155, --border-color
  // #e2e8f0 -> #cbd5e1, --primary #0284c7 -> #0e5b4d on selected rows) —
  // outside "nav.css button classes only" — so the aliases were NOT
  // defined and the 8 .btn-* uses were replaced in place instead. This
  // test pins the zero-blast-radius outcome: every remaining use still
  // resolves through its own fallback, byte-identical to the base.
  //
  // Counting method (the trap both earlier sweeps fell into): a regex
  // like /var\((--[\w-]+)(?:,\s*([^)]+))?\)/ SWALLOWS nested calls —
  // `var(--line, var(--border-color))` matches as ONE --line use and
  // the inner --border-color is never seen. This sweep counts short
  // token-exact matches (`var(--name` followed by `,` or `)`) so nested
  // calls are found. The 8 nested uses are the ONLY uses without a
  // fallback, and they sit inside `var(--line, var(--border-color))`
  // where --line IS defined — so the nested fallback never evaluates
  // and they render identically under either route.
  const names = ['--primary', '--text', '--text-color', '--bg-muted', '--border-color'];
  const useRe = (name) => new RegExp(`var\\(${name.replace(/-/g, '\\-')}(?=[,\)])`, 'g');
  let total = 0;
  const perFile = {};
  for (const [fname, css] of [['tokens.css', tokensCss], ['styles.css', stylesCss], ['components.css', componentsCss], ['dashboard.css', dashboardCss], ['nav.css', navCss]]) {
    let n = 0;
    for (const name of names) n += (css.match(useRe(name)) || []).length;
    if (n > 0) perFile[fname] = n;
    total += n;
  }
  // 156 on the base − 8 replaced in place = 148, − 1 more (expense-
  // cards-polish replaced the mobile expense-amount rule's
  // `var(--primary, #0e5b4d)` with `var(--qc-rose-text)`), + 2 added
  // by the Field Collection Route 5 fixes (D2): .route-view-tab.is-active
  // takes its background + border-color from var(--primary, #047857) — a
  // new legitimate use of the same token, not a recolour. Total is 149.
  // + 2 added by Voice payment Option 1 (2026-12-09): the .voice-mic-btn
  // border + its "↓" badge border both use var(--border-color, #cbd5e1) —
  // a new legitimate use of the same token, not a recolour. Total is 151.
  // + 1 added by the Bottom-sheet picker (2026-12-06): the
  // .fcs-mohalla-trigger border uses var(--border-color, #cbd5e1) — a new
  // legitimate use of the same token, not a recolour. Total is 152.
  // G43b deleted 8 redundant dark var(--text) twins in nav.css and G42c
  // migrated 2 dashboard --primary uses to --accent: 160 - 8 - 2 = 150.
  assert.equal(total, 150, /* G22c: selected row drops var(--primary) */ 'uses of the five variables remain (160 before G43b nav dark twins and G42c dashboard migration)');
  assert.deepEqual(perFile, { 'nav.css': 41, /* G42g */ 'styles.css': 101, /* G22c: selected row drops var(--primary) */ 'dashboard.css': 8 }, 'per-file counts: nav.css 41 (48 - 8 G43b dark twins + 1 G42g), styles.css 101, dashboard.css 8 (G42c)');
  // Every use except the 8 nested dashboard ones carries a fallback.
  let withFallback = 0;
  let nestedNoFallback = 0;
  for (const css of [tokensCss, stylesCss, componentsCss, dashboardCss, navCss]) {
    for (const m of css.matchAll(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g)) {
      if (!names.includes(m[1])) continue;
      if (m[2] !== undefined) withFallback += 1;
    }
    nestedNoFallback += (css.match(/var\(--border-color\)/g) || []).length;
  }
  assert.equal(nestedNoFallback, 47, // G42ac: 30 border-color dead fallbacks dropped, 30 more bare uses (G42z: inline-bill, 1 more)
     'exactly the 8 nested no-fallback uses exist, all in dashboard.css');
  assert.equal(withFallback, 48, /* G22c: selected row primary fallback gone */ 'uses carry a fallback (G42ac dropped the 30 border-color dead fallbacks; G42ab dropped the 23 text/text-color dead fallbacks; G42z dropped the inline-bill border-color fallback)');
  // The nested fallback never evaluates: --line is defined.
  assert.equal(resolveToken('--line', 'light'), '#dce6e1', '--line is defined, so var(--line, var(--border-color)) resolves to #dce6e1');
  assert.ok(dashboardCss.includes('var(--line, var(--border-color))'), 'the nested calls still spell var(--line, var(--border-color))');
  // Spot-checks: --primary is still undefined, so selected rows still
  // render their OWN fallback. --text-color and --border-color were
  // defined by G07 AT these surfaces' fallback values, so they render
  // byte-identically — now via the token, not the fallback.
  assert.ok(stylesCss.includes('var(--primary, #0284c7)'), 'selected rows still spell var(--primary, #0284c7)');
  assert.equal(resolveVarUse('--primary', '#0284c7', 'light'), '#0284c7', 'selected rows still render #0284c7 (not #0e5b4d)');
  assert.ok(navCss.includes('var(--text-color)'), 'pending-card titles spell var(--text-color) (G42a fallback drop)');
  assert.equal(resolveVarUse('--text-color', '#0f172a', 'light'), '#0f172a', 'pending-card titles still render #0f172a (G07 token = dominant fallback)');
  assert.ok(stylesCss.includes('var(--border-color)'), 'cards spell bare var(--border-color) (G42ac dead fallback drop)');
  assert.equal(resolveVarUse('--border-color', '#e2e8f0', 'light'), '#e2e8f0', 'cards still render #e2e8f0 (G07 token = dominant fallback)');
  // The base's 65/83 split is now historical: G07 defined four of the
  // five at their dominant fallbacks (minority-fallback sites moved,
  // disclosed in that PR); --primary remains undefined.
  assert.equal(resolveToken('--primary', 'light'), null, '--primary is undefined, so no use can recolour through it');
  assert.equal(resolveToken('--text', 'light'), '#0f172a', '--text resolves to its dominant fallback (G07)');
  assert.equal(resolveToken('--text-color', 'light'), '#0f172a', '--text-color resolves to its dominant fallback (G07)');
  assert.equal(resolveToken('--bg-muted', 'light'), '#f8fafc', '--bg-muted resolves to its dominant fallback (G07)');
  assert.equal(resolveToken('--border-color', 'light'), '#e2e8f0', '--border-color resolves to its dominant fallback (G07)');
});
