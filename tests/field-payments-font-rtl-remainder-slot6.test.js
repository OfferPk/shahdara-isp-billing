// Slot6 deliberate-remainder close-out: field-view + payments-list
// re-audited 1-1 (physical sides, mask/gradient direction, shadow-x,
// letter-spacing, caret/transform direction, float, background
// position). No real bug: both sheets are already fully logical or
// symmetric. inter-font + urdu-font audited the same way as the next
// collision-free sheets; also clean. This fence pins the deliberate
// remainders so a later sweep does not flip them, and fails if a
// physical/directional declaration creeps back into any of the four.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/url\(data:[^)]*\)/g, 'url(data:)'); // font payloads are not CSS direction
const field = read('field-view.css');
const payments = read('payments-list.css');
const inter = read('inter-font.css');
const urdu = read('urdu-font.css');

const PHYSICAL = /(margin|padding|border)-(left|right)\s*:/;
const INSET_SIDE = /(^|[;{\s])(left|right)\s*:/m;
const DIRECTIONAL = /mask|linear-gradient|radial-gradient|conic-gradient|caret|background-position|float\s*:|clear\s*:|translateX|scaleX|text-align\s*:\s*(left|right)/;

test('slot6x: field-view has no physical or directional declaration', () => {
  for (const re of [PHYSICAL, INSET_SIDE, DIRECTIONAL]) assert.ok(!re.test(field), String(re));
  assert.equal((field.match(/letter-spacing/g) || []).length, 0);
  assert.equal((field.match(/box-shadow|text-shadow/g) || []).length, 0);
  assert.equal((field.match(/transform\s*:/g) || []).length, 0);
  // Inline padding is symmetric shorthand, so RTL needs no mirror.
  assert.ok(field.includes('padding: 0 14px;'));
  assert.ok(field.includes('padding: var(--space-3) 14px;'));
});

test('slot6x: payments-list deliberate remainders stay pinned', () => {
  for (const re of [PHYSICAL, INSET_SIDE, DIRECTIONAL]) assert.ok(!re.test(payments), String(re));
  assert.equal((payments.match(/letter-spacing/g) || []).length, 0);
  // Chevron glyph is a down triangle (app.js tx-chevron); rotate(180)
  // flips it up on expand. Vertical flip, direction-free in RTL.
  assert.equal((payments.match(/transform\s*:/g) || []).length, 1);
  assert.ok(payments.includes('.tx-compact.is-expanded .tx-chevron { transform: rotate(180deg); }'));
  // Only shadow is the filter popover, x-offset 0: direction-free.
  assert.equal((payments.match(/box-shadow/g) || []).length, 1);
  assert.ok(payments.includes('box-shadow: 0 10px 24px'));
  // flex-start / order follow the inline direction, so they mirror
  // in RTL by construction; grid columns do the same.
  assert.equal((payments.match(/justify-content:\s*flex-start/g) || []).length, 1);
  assert.ok(payments.includes('order: 10;'));
  assert.ok(payments.includes('text-align: start;'));
  assert.ok(payments.includes('inset-inline-start: 0;'));
  assert.ok(payments.includes('padding-inline-start: 58px;'));
});

test('slot6x: font sheets carry no directional declaration', () => {
  for (const css of [inter, urdu]) {
    for (const re of [PHYSICAL, INSET_SIDE, DIRECTIONAL]) assert.ok(!re.test(css), String(re));
    assert.equal((css.match(/box-shadow|text-shadow|transform\s*:/g) || []).length, 0);
  }
  assert.equal((inter.match(/letter-spacing/g) || []).length, 0);
  // Urdu sheet's only tracking declaration is the eyebrow reset that
  // keeps Nastaliq joins intact on WebKit; it must stay normal.
  assert.equal((urdu.match(/letter-spacing\s*:/g) || []).length, 1);
  assert.ok(urdu.includes('html.lang-ur .eyebrow'));
  assert.ok(urdu.includes('letter-spacing: normal;'));
});
