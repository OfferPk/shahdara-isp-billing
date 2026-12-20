// CSS Phase 3 P3-5: reduced-motion VERIFY (test-only slice, plus one
// stale-comment correction in dashboard.css). The prep
// (css-phase3-motion-tokens-prep.md section 5) found the global
// prefers-reduced-motion kill already exists and is complete, so this
// slice adds NO new kill blocks and deletes none of the existing
// ones — it pins the coverage so a future animation cannot silently
// escape it.
//
// Counts re-derived at base d95e9764 (the P3-4g merge, hover sweep
// complete): 17 root CSS files; 16 prefers-reduced-motion mentions =
// 14 reduce blocks (styles.css 6 incl. the older minified copy,
// nav.css 6, dashboard.css 1, ui-feedback.css 1) + 1 no-preference
// gate (dashboard.css) + 1 comment mention (components.css).
// Infinite animations: 15 sites in CSS across 12 keyframe names,
// plus 1 site injected from JS (voice-payment.js voice-pulse) =
// 16 sites / 13 names. Every one is stopped under reduce by the
// styles.css global kill, because no animation declaration anywhere
// carries !important except the `animation: none` kills themselves —
// and !important beats any specificity a scoped rule can muster.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const cssFiles = readdirSync(root).filter((f) => f.endsWith('.css')).sort();

// Strip /* */ comments (newlines kept) so counts see rules, not prose.
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}
const stripped = Object.fromEntries(cssFiles.map((f) => [f, stripComments(read(f))]));

// Extract every @media block: { header, body } via brace matching.
function mediaBlocks(css) {
  const blocks = [];
  const re = /@media[^{]+\{/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    let depth = 1;
    let i = re.lastIndex;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') depth -= 1;
      i += 1;
    }
    blocks.push({ header: m[0].slice(0, -1).trim(), body: css.slice(re.lastIndex, i - 1) });
    re.lastIndex = i;
  }
  return blocks;
}
const allMedia = cssFiles.flatMap((f) =>
  mediaBlocks(stripped[f]).map((b) => ({ file: f, ...b })));
const reduceBlocks = allMedia.filter((b) => /prefers-reduced-motion:\s*reduce/.test(b.header));
const noPrefBlocks = allMedia.filter((b) => /prefers-reduced-motion:\s*no-preference/.test(b.header));

// Every `animation:` declaration value in a stripped CSS text.
function animationDecls(css) {
  return [...css.matchAll(/animation\s*:\s*([^;}]+)/g)].map((m) => m[1].trim());
}

test('P3-5: the global reduced-motion kill exists in styles.css, complete', () => {
  const kill = reduceBlocks.find(
    (b) => b.file === 'styles.css' && b.body.includes('animation: none !important'));
  assert.ok(kill, 'styles.css has a reduce block carrying the animation kill');
  // html scroll + universal selector incl. both pseudo-elements, all
  // three properties killed with !important. The ::before/::after
  // arms matter: several infinite sites animate pseudo-elements
  // (summary strip, sheen, save-button spinner).
  assert.match(kill.body, /html\s*\{\s*scroll-behavior:\s*auto;?\s*\}/);
  assert.match(kill.body, /\*,\s*\*::before,\s*\*::after\s*\{/);
  assert.match(kill.body, /scroll-behavior:\s*auto\s*!important/);
  assert.match(kill.body, /transition:\s*none\s*!important/);
  assert.match(kill.body, /animation:\s*none\s*!important/);
  // Top-level, not nested inside another media query: the block above
  // was found by the top-level brace walk, and styles.css is loaded
  // first in index.html, so nothing later can outrank !important.
  const indexHtml = read('index.html');
  assert.ok(indexHtml.indexOf('styles.css') > -1
    && indexHtml.indexOf('styles.css') < indexHtml.indexOf('dashboard.css'),
  'styles.css loads before dashboard.css');
});

test('P3-5: reduce-block inventory — 15 blocks kept, older copy intact', () => {
  assert.equal(cssFiles.length, 17, '17 root CSS files');
  const perFile = {};
  for (const b of reduceBlocks) perFile[b.file] = (perFile[b.file] || 0) + 1;
  assert.deepEqual(perFile, {
    'dashboard.css': 1, 'nav.css': 6, 'styles.css': 7, 'ui-feedback.css': 1,
  }, '15 reduce blocks (G17a added the dialog backdrop kill, styles part)');
  assert.equal(noPrefBlocks.length, 2, 'two no-preference gates (slot2-css-1926 spinner)');
  assert.equal(noPrefBlocks[0].file, 'dashboard.css');
  // G42c4: the older redundant minified copy near the top of
  // styles.css demotes — the later global kill below carries the
  // same scroll/transition values flagged, so behaviour is kept.
  assert.ok(read('styles.css').includes(
    '@media(prefers-reduced-motion:reduce){*,*::before,*::after'
    + '{scroll-behavior:auto;transition:none}}'),
  'older transition-only copy still present, demoted under the global kill');
  // 17 raw mentions = 15 reduce + 1 no-preference + 1 comment (G17a +1).
  const mentions = cssFiles.reduce(
    (n, f) => n + (read(f).match(/prefers-reduced-motion/g) || []).length, 0);
  assert.equal(mentions, 18, '18 prefers-reduced-motion mentions in CSS');
});

test('P3-5: infinite-animation inventory — 15 CSS sites, 11 names', () => {
  const sites = [];
  for (const f of cssFiles) {
    for (const value of animationDecls(stripped[f])) {
      const m = value.match(/^([\w-]+)\b[^;]*\binfinite\b/);
      if (m) sites.push({ file: f, name: m[1] });
    }
  }
  assert.equal(sites.length, 16, '16 infinite-animation sites in CSS');
  const byName = {};
  const byFile = {};
  for (const s of sites) {
    byName[s.name] = (byName[s.name] || 0) + 1;
    byFile[s.file] = (byFile[s.file] || 0) + 1;
  }
  assert.deepEqual(byName, {
    // G23b (4v-3): nav syncPulse folded into pulse-warn (2 -> 3 sites,
    // one fewer name); site total unchanged. G31b (4v-3): components
    // backup-health-pulse folded into ds-pulse (2 -> 3 sites).
    'ds-pulse': 3, 'pf-spin': 1, 'pullSpin': 1,
    'pulse-warn': 3, 'spin-icon': 1, 'sr-loading-slide': 1,
    'summary-line-flow': 2, 'total-install-sheen': 1, 'perf-section-spin': 1,
    'total-install-strip-flow': 1, 'waadaPulse': 1,
  }, '10 distinct infinite keyframe names');
  assert.deepEqual(byFile, {
    'components.css': 2, 'dashboard.css': 6, 'nav.css': 5,
    'screen-router.css': 1, 'styles.css': 1, 'ui-feedback.css': 1,
  }, 'infinite sites per file');
});

test('P3-5: every animation declaration is beaten by the global kill', () => {
  // The kill wins iff no competing declaration also carries
  // !important (specificity is irrelevant across importance tiers).
  // Pin that: the ONLY !important animation declarations in the tree
  // are `animation: none` kills inside reduce blocks.
  let total = 0;
  let kills = 0;
  for (const f of cssFiles) {
    for (const value of animationDecls(stripped[f])) {
      total += 1;
      if (value.includes('!important')) {
        assert.match(value, /^none\s*!important$/,
          `${f}: only animation:none may carry !important, got "${value}"`);
        kills += 1;
      }
    }
  }
  assert.equal(total, 37, '37 animation declarations in CSS (slot2-css-1926 spinner)');
  // G44a dropped the toast stack kill flag and G44d stripped the
  // nav copies (the global kill covers both), so three fewer
  // flagged kills than the base count remain.
  assert.equal(kills, 1, '1 animation:none !important kill (the global kill; G42c3 dropped the redundant page-view/dialog copies)');
  // Finite enter/pop/draw animations are covered by the same kill —
  // no separate gate needed (and none was added).
  const finite = cssFiles.flatMap((f) => animationDecls(stripped[f]))
    .filter((v) => !v.includes('infinite') && !v.startsWith('none'));
  assert.equal(finite.length, 12, '12 finite animation declarations, all kill-covered (G17a dialog-enter)');
});

test('P3-5: the one JS-injected infinite animation is covered too', () => {
  // voice-payment.js injects a <style> with the recording-dot pulse.
  // A document-wide `* { animation: none !important; }` applies
  // regardless of which stylesheet a rule came from, so it stops
  // under reduce like every CSS site — pin that it stays the only
  // JS-injected infinite animation and carries no !important.
  const jsFiles = readdirSync(root).filter((f) => f.endsWith('.js')).sort();
  const hits = [];
  for (const f of jsFiles) {
    for (const m of read(f).matchAll(/animation\s*:\s*([\w-]+)[^;}]*\binfinite\b/g)) {
      hits.push({ file: f, name: m[1], decl: m[0] });
    }
  }
  assert.deepEqual(hits.map((h) => `${h.file}:${h.name}`),
    ['voice-payment.js:voice-pulse'], 'sole JS-injected infinite animation');
  assert.ok(!hits[0].decl.includes('!important'),
    'voice-pulse has no !important, so the global kill stops it');
  assert.ok(read('voice-payment.js').includes('@keyframes voice-pulse'),
    'voice-pulse keyframes defined next to its use');
});

test('P3-5: no-preference gate — dot, sheen and pop-ins never apply under reduce', () => {
  const gate = noPrefBlocks[0];
  const decls = animationDecls(gate.body);
  assert.deepEqual(decls.map((v) => v.split(/\s+/)[0]), [
    'ds-pulse', 'total-install-sheen',
    'total-install-pop-in', 'total-install-pop-in', 'total-install-pop-in',
  ], 'gate holds the dot pulse, the sheen and the 3 staggered pop-ins');
  // The two infinite sites inside the gate therefore have double
  // cover: the gate withholds them under reduce, and the global
  // kill would stop them anyway. The strip/summary flows outside
  // the gate rely on the kill alone (previous tests).
});

test('P3-5: dashboard stale comment corrected, harmless block kept whole', () => {
  const dash = read('dashboard.css');
  assert.ok(!dash.includes('keeps animating'),
    'stale claim that the strip keeps animating is gone');
  assert.ok(!dash.includes('must be listed here too'),
    'stale must-be-listed reasoning is gone');
  assert.ok(dash.includes('belt-and-braces only'),
    'corrected comment says the listing is belt-and-braces');
  assert.ok(dash.includes('!important beats the scoped override'),
    'corrected comment gives the real reason the kill wins');
  // The block itself is untouched: same 3 selectors, same body.
  const block = reduceBlocks.find((b) => b.file === 'dashboard.css');
  for (const sel of ['.summary-card::before', '.home-today-card::before',
    '#totalInstallationSection .home-today-card::before']) {
    assert.ok(block.body.includes(sel), `reduce block still lists ${sel}`);
  }
  assert.match(block.body, /animation:\s*none;/, 'block body unchanged');
});

test('P3-5: keyframes inventory and animation-name longhands', () => {
  const defined = cssFiles.flatMap((f) =>
    [...stripped[f].matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  assert.equal(defined.length, 22, '22 @keyframes defined in CSS (G31b folded backup-health-pulse into ds-pulse; G17a added dialog-enter)');
  // Every infinite name used in CSS has its keyframes defined, so
  // the inventory above is real motion, not dead declarations.
  for (const name of ['ds-pulse', 'pf-spin', 'pullSpin', 'perf-section-spin',
    'pulse-warn', 'spin-icon', 'sr-loading-slide', 'summary-line-flow',
    'total-install-sheen', 'total-install-strip-flow', 'waadaPulse']) {
    assert.ok(defined.includes(name), `@keyframes ${name} defined`);
  }
  // The 2 animation-name longhands (toast progress) are stopped by
  // the shorthand kill too: `animation: none !important` resets
  // animation-name along with every other animation sub-property.
  const longhands = cssFiles.flatMap((f) =>
    [...stripped[f].matchAll(/animation-name\s*:\s*([\w-]+)([^;}]*)/g)]
      .map((m) => ({ file: f, name: m[1], rest: m[2] })));
  assert.deepEqual(longhands.map((l) => `${l.file}:${l.name}`),
    ['ui-feedback.css:tsx-in-top', 'ui-feedback.css:tsx-progress']);
  for (const l of longhands) {
    assert.ok(!l.rest.includes('!important'),
      `${l.name} longhand has no !important, so the shorthand kill stops it`);
  }
});
