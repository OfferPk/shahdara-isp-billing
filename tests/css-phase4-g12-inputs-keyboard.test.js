// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// CSS Phase 4 G12 — inputs/keyboard (styles.css + ui-feedback.css +
// index.html viewport meta).
// Fixes: 4g-2 (no sub-16px input/select/textarea font-size left in
// the lane files — iOS focus-zoom guard; base rule already 16px),
// 36-1 (dialog dvh/vh order), 4g-5 (daily-closing modal dvh cap),
// 4b-10 (interactive-widget viewport meta; save bars already carry
// safe-area bottom padding — audited, no change needed),
// 4ad-2 (safe-area top/side insets in a new ui-feedback block).
// Out-of-lane sub-16 input rules remain in dashboard/nav/components/
// payments-list — named in the PR body for their lane PRs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const uiFeedbackCss = read('ui-feedback.css');
const indexHtml = read('index.html');

// Classes that are applied to input/select elements but whose selector
// carries no element name. (.customer-select is a list button and
// .splitter-port-input-label is a label — deliberately excluded.)
const INPUT_CLASSES = [
  'qc-area-select', 'qc-input', 'kyc-select', 'kyc-input',
  'splitter-port-loss-input', 'target-month-select', 'aging-search-input',
  'aging-area-select', 'defaulter-month-select', 'defaulter-level-select',
  'dc-date-input', 'table-filter-select', 'receipt-img-note',
];

function sub16InputRules(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = [];
  for (const m of noComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    const isInput = /(^|[\s>+~,])(input|select|textarea)(?=[\s>+~:.\[#]|$)/.test(sel)
      || INPUT_CLASSES.some((c) => new RegExp('\\.' + c + '(?![\\w-])').test(sel));
    if (!isInput) continue;
    for (const fm of m[2].matchAll(/font-size\s*:\s*([\d.]+)px/g)) {
      if (parseFloat(fm[1]) < 16) bad.push(sel.slice(-80) + ' :: ' + fm[0]);
    }
    for (const fm of m[2].matchAll(/font\s*:[^;{}]*?\b([\d.]+)px/g)) {
      if (parseFloat(fm[1]) < 16) bad.push(sel.slice(-80) + ' :: ' + fm[0]);
    }
  }
  return bad;
}

test('4g-2: no sub-16px input font-size left in styles.css', () => {
  assert.deepEqual(sub16InputRules(stylesCss), []);
});

test('4g-2: no sub-16px input font-size left in ui-feedback.css', () => {
  assert.deepEqual(sub16InputRules(uiFeedbackCss), []);
  // Payment form keeps its 48px height, size now 16. G44a dropped the
  // flag: this later equal-specificity rule already beats styles.css.
  assert.ok(uiFeedbackCss.includes(
    '.payment-form input, .payment-form select { min-height: 48px; font-size: var(--text-md); }')); // G13j0: 16px via --text-md, value unchanged;
});

test('4g-2: base input rule and 44px floor untouched', () => {
  assert.ok(stylesCss.includes(
    'input, select, textarea {\n  min-width: 0;\n  min-height: 44px;'));
  assert.ok(stylesCss.includes('.global-search-control input::placeholder { font-size: 16px;'));
});

test('36-1: dialog max-height lists vh fallback before dvh', () => {
  const vh = stylesCss.indexOf('max-height: calc(100vh - 32px) !important;');
  const dvh = stylesCss.indexOf('max-height: calc(100dvh - 32px) !important;');
  assert.ok(vh !== -1 && dvh !== -1 && vh < dvh, 'vh first, dvh wins where supported');
});

test('4g-5: daily-closing modal cap gains dvh after vh', () => {
  assert.ok(stylesCss.includes(
    '.daily-closing-modal {\n    width: 100vw;\n    margin: 0;\n    max-height: 100vh;\n    max-height: 100dvh;'));
});

test('4b-10: viewport meta resizes content for the keyboard', () => {
  assert.ok(indexHtml.includes(
    'content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"'));
  // Save bars audited: both already carry safe-area bottom padding.
  assert.ok(uiFeedbackCss.includes(
    'padding: var(--space-2-5) var(--space-1) calc(var(--space-2-5) + env(safe-area-inset-bottom, 0px));' /* G49a: calc component on spacing token too, value identical */));
  assert.ok(stylesCss.includes('padding: var(--space-2-5) 0 max(14px, env(safe-area-inset-bottom));'));
});

test('4ad-2: safe-area side insets on body, top inset on topbar', () => {
  assert.ok(uiFeedbackCss.includes('padding-left: env(safe-area-inset-left, 0px);'));
  assert.ok(uiFeedbackCss.includes('padding-right: env(safe-area-inset-right, 0px);'));
  assert.ok(uiFeedbackCss.includes(
    'height: calc(78px + env(safe-area-inset-top, 0px));'));
  assert.ok(uiFeedbackCss.includes(
    'height: calc(58px + env(safe-area-inset-top, 0px));'));
  // Toast stack keeps its own insets (fixed positioning, no double inset).
  // G49f: exact offset rides the spacing token, same value.
  assert.ok(uiFeedbackCss.includes('top: calc(var(--space-2) + env(safe-area-inset-top, 0px));'));
});
