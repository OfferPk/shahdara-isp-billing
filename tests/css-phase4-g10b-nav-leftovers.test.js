// CSS Phase 4 G10b-nav — nav.css leftovers.
// 1. Sub-16px input rules named as out-of-lane in the G12 PR body
//    raised to 16px (iOS focus-zoom guard). Sweep covers element
//    selectors and class-named controls, font-size and font:
//    shorthand. Labels, buttons and titles keep their sizes.
// 2. Rare breakpoints from the G27 remaining list consolidated:
//    field-tools dialog 600 -> 620, van split grid 768 -> 800
//    (de-facto set {380, 480, 620, 640, 700, 900, 1150} plus the
//    800 step G26 adopted for dashboard). The max-1023/min-1024
//    drawer pair is a deliberate complementary switch, pinned as
//    the named exception.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const navCss = fs.readFileSync(path.join(ROOT, 'nav.css'), 'utf8');
const noComments = navCss.replace(/\/\*[\s\S]*?\*\//g, '');

// Classes applied to input/select/textarea elements whose selector
// carries no element name.
const INPUT_CLASSES = [
  'command-palette-input', // G21: live class name 'wizard-input', 'wizard-select', 'wizard-textarea',
  'diag-input', 'diag-select', 'route-select', 'route-input',
  'work-order-select', 'work-order-input', 'work-order-textarea',
  'optical-num-input', 'van-select-input', 'van-text-input',
  'van-qty-input', 'fdt-select',
];

function sub16InputRules(css) {
  const bad = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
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

test('G10b-nav: no sub-16px input font-size left in nav.css', () => {
  assert.deepEqual(sub16InputRules(noComments), []);
});

test('G10b-nav: raised controls are exactly 16px', () => {
  // G13l1: the 16px family rides --text-md (exact 16px), so the
  // raised controls still compute 16px; spelling is the token.
  assert.ok(navCss.includes('font: 600 var(--text-md)/var(--leading-1-3) var(--font-sans)')); // command-palette-input (G21 repoint; G33e: dead Manrope name now rides --font-sans, same rendered stack; G13n9: 1.3 leading rides --leading-1-3, same value)
  assert.ok(navCss.includes('font: 500 var(--text-md)/var(--leading-1-4) var(--font-sans)')); // wizard trio (G33e dead-name cleanup; G13n9: 1.4 leading rides --leading-1-4, same value)
  assert.equal((navCss.match(/font: 600 var\(--text-md\) var\(--font-sans\)/g) || []).length, 2); // diag + route (G33e dead-name cleanup)
  assert.ok(navCss.includes("font: 600 var(--text-md)/var(--leading-1-2) var(--font-sans);")); // optical-num-input (G33e: dead DM Sans/monospace stack never rendered, body rule already forced Inter; G13n2: 1.2 leading rides --leading-1-2, same value)
  // 8 raised here + 15 pre-existing + 1 G44d flag strip (pending
  // close) + 2 pre-existing token sites; G13l1 tokenised all 24
  // literals onto --text-md, so the token count is 26.
  assert.equal((navCss.match(/font-size: var\(--text-md\);/g) || []).length, 26);
});

test('G10b-nav: field-tools breakpoint 600 consolidated to 620', () => {
  assert.ok(!noComments.includes('@media (max-width: 600px)'));
  assert.match(noComments, /@media \(max-width: 620px\) \{\s*\.field-tools-dialog \{/);
});

test('G10b-nav: van split-grid breakpoint 768 consolidated to 800', () => {
  assert.ok(!noComments.includes('@media (max-width: 768px)'));
  assert.match(noComments, /@media \(max-width: 800px\) \{\s*\.van-details-split-grid \{/);
});

test('G10b-nav: every nav media width is de-facto or the drawer pair', () => {
  const widths = [...noComments.matchAll(/@media[^{]*/g)].flatMap((m) =>
    [...m[0].matchAll(/(?:max|min)-width:\s*(\d+)px/g)].map((w) => Number(w[1])));
  const allowed = new Set([380, 480, 620, 640, 700, 800, 900, 1150, 1024]);
  assert.deepEqual(widths.filter((w) => !allowed.has(w)), []);
  // Drawer desktop switch stays a complementary pair; G25 closed
  // the fractional gap with the range form below 1024.
  assert.ok(noComments.includes('@media (width < 1024px)'));
  assert.deepEqual(widths.filter((w) => w === 1024), [1024]);
});
