// G13p0: border width rides var(--border-width) (exactly 1px);
// exact-rule spelling updated, intent preserved.
// CSS Phase 4 G12b — dashboard sub-16 inputs + dashboard leftovers.
// 4g-2 dashboard lane: the four worklist input/select rules G12 named
// (13/13/13/12.5px) plus .otdr-select (600 12px shorthand on real
// <select> elements — missed by the G12 count) raised to 16px, the
// iOS focus-zoom guard, written as var(--text-md): 16px is a Plan A
// scale step and dashboard.css is a Plan A touched screen, so the
// literal fails plan-a-design-tokens (CI caught the first push).
// Labels/descriptions/buttons stay small by
// design; only form controls are swept.
// Leftover audit: .dashboard-modal-table-wrap is styled (scroll cap,
// border, radius, dark border) — verdict pinned, no change needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dashboardCss = fs.readFileSync(path.join(ROOT, 'dashboard.css'), 'utf8');

// Classes applied to select elements whose selector has no element name.
const INPUT_CLASSES = ['otdr-select'];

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

test('4g-2: no sub-16px input font-size left in dashboard.css', () => {
  assert.deepEqual(sub16InputRules(dashboardCss), []);
});

// G14f7: the 44px floor rides var(--btn-min-h) (exact touch step).
test('4g-2: raised sites keep 44px floor and geometry', () => {
  assert.ok(dashboardCss.includes(
    '.worklist-search-wrap input {\n  width: 100%;\n  padding: var(--space-2) var(--space-3);\n  border: var(--border-width) solid var(--line);\n  border-radius: var(--radius-xs);\n  font-size: var(--text-md);\n  min-height: var(--btn-min-h);'));
  assert.ok(dashboardCss.includes(
    '.worklist-filter-wrap select {\n  padding: var(--space-2) var(--space-3);\n  border: var(--border-width) solid var(--line);\n  border-radius: var(--radius-xs);\n  font-size: var(--text-md);\n  min-height: var(--btn-min-h);'));
  assert.ok(dashboardCss.includes(
    '.worklist-field input {\n  padding: var(--space-2) var(--space-3);\n  border: var(--border-width) solid var(--line);\n  border-radius: var(--radius-xs);\n  font-size: var(--text-md);\n  min-height: var(--btn-min-h);'));
  assert.ok(dashboardCss.includes(
    "#workListModal .worklist-filter-wrap select {\n    width: 100%;\n    padding: var(--space-2) var(--space-1-5);\n    font-size: var(--text-md);"));
  // G33d: dead DM Sans stack now rides var(--font-sans) (Inter already
  // rendered via the body lock); weight/size/leading intent unchanged.
  assert.ok(dashboardCss.includes(
    // G13n1: leading rides its exact-value token; value unchanged.
    ".otdr-select {\n  font: 600 var(--text-md)/var(--leading-1-3) var(--font-sans);"));
});

test('leftover: dashboard-modal-table-wrap styled, dark border present', () => {
  assert.ok(dashboardCss.includes(
    // G28b: overscroll contain added inside the rule (31-2).
    // G22m: overflow-x auto added (wide tables scroll, G19 pattern).
    // G13o7: border width rides --border-width (exact 1px).
    // G14h8: table cap rides --geom-380 (exact 380px).
    '.dashboard-modal-table-wrap {\n  max-height: var(--geom-380);\n  overflow-x: auto;\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  border: var(--border-width) solid var(--line);\n  border-radius: var(--radius-sm);\n}'));
  assert.ok(dashboardCss.includes(
    '[data-theme="dark"] .dashboard-modal-table-wrap {\n  border-color: var(--dk-line);\n}'));
});
