// CSS Phase 3 P3-7 — success check-pop verify (verify-only slice).
//
// The Quick Collect success tick (Polish 17 + 21) pops once and draws
// itself on every showing. polish17-qc-success-tick.test.js and
// polish21-qc-success-tick-inline.test.js already pin the triggered
// animation rules, the keyframes, the showStep re-trigger order and
// the local reduced-motion block's presence. This file pins what
// those two do not — the end-to-end guarantees Phase 3 cares about:
//
//  1. Reduced motion REALLY stops the pop. Two layers exist: the
//     global kill (* { animation: none !important }) and the local
//     Polish 17 block. P3-7 found the local block's bare
//     .qc-success-check selector (0,1,0) lost to the triggered rule
//     (1,3,0), so its animation:none never applied — the global kill
//     was the operative layer (probe-proven: animation-name none,
//     dashoffset 0, transform none under emulated reduce). G06 landed
//     the recorded fix (triggered selectors named in the local
//     block); the pin below now guards that fix.
//  2. No layout shift: the pop keyframes animate transform only and
//     the tick box is a fixed 24px flex-shrink:0 slot, so the
//     heading row cannot move while the tick plays.
//  3. Rest state is the finished tick: forwards fill ends at
//     scale(1) / dashoffset 0, never stuck mid-pop.
//  4. The tick is decorative (aria-hidden) in both languages — the
//     heading carries the meaning — and no dark-theme rule hides or
//     recolours it away (the mint circle reads on the dark banner).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const darkSrc = read('dark-contrast.css');
const pageSrc = read('index.html');

function extractBalanced(css, marker) {
  const start = css.indexOf(marker);
  assert.ok(start >= 0, `missing block ${marker}`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  assert.fail(`unbalanced block at ${marker}`);
  return '';
}

function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// The Polish 17 block starts at its banner comment; the local
// reduced-motion block is the one inside it.
const polishStart = stylesSrc.indexOf('Polish 17 — Quick Collect success screen');
assert.ok(polishStart >= 0, 'Polish 17 block missing');
const polishCss = stylesSrc.slice(polishStart);

test('P3-7: global reduced-motion kill stops every animation with !important (the layer that always covered the pop)', () => {
  const globalKill = extractBalanced(stylesSrc, '@media (prefers-reduced-motion: reduce)');
  assert.ok(globalKill.includes('*, *::before, *::after'),
    'global kill must target every element and pseudo-element');
  assert.ok(globalKill.includes('animation: none !important'),
    'global kill must remove animations with !important so it beats the triggered pop rule (1,3,0)');
  assert.ok(globalKill.includes('transition: none !important'),
    'global kill must also remove transitions');
});

test('P3-7: local reduced-motion block shows the drawn, unscaled tick (specificity fix landed in G06)', () => {
  const local = extractBalanced(polishCss, '@media (prefers-reduced-motion: reduce)');
  // G06 landed the recorded P3-7 fix: the triggered selectors are
  // named explicitly, so this block's animation:none now beats the
  // triggered rules (1,3,0) on its own instead of relying on the
  // global kill. Pin the triggered selectors so the trap cannot
  // silently return.
  assert.ok(local.includes('#quickCollectModal.qc-success-open .qc-success-check.qc-tick-play,'),
    'local block must name the triggered pop selector');
  assert.ok(local.includes('#quickCollectModal.qc-success-open .qc-success-check.qc-tick-play .qc-check-draw,'),
    'local block must name the triggered draw selector');
  assert.ok(local.includes('.qc-check-draw, .qc-success-check {'),
    'local block keeps the bare selectors for the untriggered state');
  assert.ok(local.includes('animation: none'),
    'local block must declare animations off (effective once specificity is fixed)');
  assert.ok(local.includes('stroke-dashoffset: 0'),
    'reduced motion must show the fully drawn check, not the hidden dashoffset 24 start');
  assert.ok(local.includes('transform: none'),
    'reduced motion must show the tick unscaled');
});

test('P3-7: pop keyframes animate transform only — no layout property, so no layout shift', () => {
  const pop = extractBalanced(stylesSrc, '@keyframes qc-check-pop');
  assert.ok(pop.includes('transform: scale(.6)'), 'pop starts scaled down');
  assert.ok(pop.includes('transform: scale(1.08)'), 'pop overshoots once');
  assert.ok(pop.includes('transform: scale(1)'), 'pop rests at natural size');
  for (const layoutProp of ['width', 'height', 'margin', 'padding', 'top', 'left', 'font-size']) {
    assert.ok(!new RegExp(`(^|[;{\\s])${layoutProp}\\s*:`).test(pop),
      `pop keyframes must not animate ${layoutProp} (layout shift)`);
  }
});

test('P3-7: tick box is a fixed 24px slot that never squeezes in the heading row', () => {
  const size = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check {');
  assert.ok(size.includes('width: 24px') && size.includes('height: 24px'),
    'success tick keeps its fixed 24px box before, during and after the pop');
  const row = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-heading-row .qc-success-check {');
  assert.ok(row.includes('flex-shrink: 0'),
    'tick must not squeeze against a long Urdu/English heading');
});

test('P3-7: both animations run once and hold the finished tick (forwards fill, no infinite loop)', () => {
  const pop = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check.qc-tick-play {');
  assert.ok(pop.includes('forwards'), 'pop holds scale(1) after finishing');
  assert.ok(!pop.includes('infinite'), 'pop must not loop');
  const draw = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check.qc-tick-play .qc-check-draw {');
  assert.ok(draw.includes('forwards'), 'draw holds dashoffset 0 after finishing');
  assert.ok(!draw.includes('infinite'), 'draw must not loop');
});

test('P3-7: base tick rules carry no animation — it cannot run once at page load behind the hidden step', () => {
  const base = ruleBlock(stylesSrc, '.qc-success-check {');
  assert.ok(!base.includes('animation'),
    'base .qc-success-check must stay animation-free; only .qc-tick-play triggers the pop');
  const drawBase = ruleBlock(stylesSrc, '.qc-check-draw {');
  assert.ok(!drawBase.includes('animation'),
    'base .qc-check-draw must stay animation-free');
});

test('P3-7: tick is decorative in both languages — aria-hidden, heading carries the meaning', () => {
  assert.ok(pageSrc.includes('<span class="qc-success-check" aria-hidden="true">'),
    'tick span must stay aria-hidden so screen readers hear the heading, not the ornament');
  assert.ok(pageSrc.includes('id="quickCollectSuccessHeading"'),
    'success heading must exist beside the tick');
});

test('P3-7: no dark-theme rule hides or recolours the tick away', () => {
  assert.ok(!darkSrc.includes('.qc-success-check'),
    'dark-contrast.css must not override the tick — the mint circle + green check read on the dark banner as-is');
  const base = ruleBlock(stylesSrc, '.qc-success-check {');
  assert.ok(base.includes('border-radius: 50%'),
    'tick keeps its circular badge shape in both themes');
});
