// CSS Phase 4 G49a — small spacing tail. The last exact-scale
// padding, margin, gap and border-radius literals in the small
// lane ride the spacing and radius tokens, value-identical.
// Off-scale values (2, 6, 14px padding and friends) have no
// token and stay literal; positioning offsets are not spacing
// and stay literal too. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const SPACE = new Set(['4', '8', '10', '12', '16', '20', '24', '28', '32']);
const RADIUS = new Set(['3', '4', '5', '6', '8', '9', '10', '12', '14', '16', '18', '24', '999']); // G13l0: 5/6/9/16 named; G13l5: 3/4 named as radius tokens

test('G49a: no exact-scale spacing or radius literal remains in the small lane', () => {
  const decl = /(padding|margin|gap|row-gap|column-gap|border-radius|border-(?:top|bottom)-(?:left|right)-radius)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?\s*:\s*([^;{}]+)/g;
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(decl)) {
      const scale = m[1].includes('radius') ? RADIUS : SPACE;
      // Literals inside var()/env() fallbacks are not spacing values.
      const outside = m[2].replace(/(?:var|env)\([^)]*\)/g, '');
      for (const px of outside.matchAll(/(?<![\w.-])(\d+)px\b/g)) {
        assert.ok(!scale.has(px[1]), `${f}: ${m[1]} exact literal ${px[0]} in "${m[2].trim()}"`);
      }
    }
  }
});

test('G49a: new-customer-tag sites ride tokens', () => {
  const css = strip(read('new-customer-tag.css'));
  assert.ok(css.includes('border-radius: var(--ds-radius);'));
  assert.ok(!css.includes('border-radius: 12px'));
  assert.ok(css.includes('gap: var(--space-2-5);'));
  // G13cs clip tail 24: row badges also wrap anywhere
  assert.ok(css.includes('.nct-row-badges { display: flex; flex-wrap: wrap; gap: var(--space-1); overflow-wrap: anywhere; }'));
});

test('G49a: payments-inbox sites ride tokens', () => {
  const css = strip(read('payments-inbox.css'));
  assert.ok(css.includes('padding: 0 var(--space-4) var(--space-8);'));
  assert.ok(css.includes('padding: var(--space-2-5) var(--space-3);'));
  assert.ok(!css.includes('border-radius: 12px'));
});

test('G49a: field-view and ui-feedback sites ride tokens', () => {
  const field = strip(read('field-view.css'));
  assert.ok(field.includes('padding: var(--space-2-5) var(--space-3);'));
  assert.ok(field.includes('border-radius: var(--radius-sm);'));
  assert.ok(strip(read('ui-feedback.css')).includes('calc(var(--space-2-5) + env(safe-area-inset-bottom, 0px))'));
});

test('G49a: off-scale values stay literal', () => {
  assert.ok(strip(read('new-customer-tag.css')).includes('padding-inline: 42px 14px;')); // slot6 RTL: 42px icon room rides inline-start like bulk-collect; 14/42 off-scale, stay literal
  assert.ok(strip(read('payments-inbox.css')).includes('border-radius: var(--radius-16);')); // G13l0: named token, same 16px value
  assert.ok(strip(read('field-view.css')).includes('padding: var(--space-3) 14px;'));
});
