// CSS Phase 4 G09 — cascade layer foundation.
// Every linked sheet except the Inter font sheet,
// plus the Urdu font sheet that the language module
// appends last, now lives inside one shared layer.
// A single shared layer keeps the cascade inside it
// exactly as it was: specificity first, then sheet
// order, so no winner changes anywhere. The layer
// order is declared once, up front, so later
// migrations can move one sheet at a time into its
// own layer as its own measured change.
// The Urdu sheet must stay wrapped: its important
// Nastaliq rules beat the Latin stack rule in the
// main sheet today, and layered important rules
// beat unlayered important rules, so leaving the
// Urdu sheet outside would silently break the Urdu
// font while every English check stayed green.
// The Inter sheet stays outside on purpose: it
// carries only a font face and no style rule.
// The boot skeleton style block in the page head
// also stays outside on purpose: it loads after
// the sheet links and wins by specificity where it
// overlaps, exactly as it did before the wrap.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const WRAPPED = [
  'tokens.css', 'styles.css', 'dashboard.css', 'nav.css',
  'screen-router.css', 'bulk-collect.css', 'new-customer-tag.css',
  'customer-import.css', 'ui-feedback.css', 'dark-contrast.css',
  'payments-list.css', 'profile-ui.css', 'payments-inbox.css',
  'components.css', 'field-view.css', 'urdu-font.css',
];
const DECLARATION = '@layer tokens, base, components, screens, utilities;';
const lines = (f) => read(f).split('\n');

test('G09-1: the layer order is declared once, on the first line of the token sheet', () => {
  assert.equal(lines('tokens.css')[0], DECLARATION);
  assert.equal(lines('tokens.css')[1], '@layer screens {');
  for (const f of WRAPPED.slice(1)) {
    assert.ok(!read(f).includes(DECLARATION), f);
  }
});

test('G09-2: every wrapped sheet opens with the shared layer and closes with its brace', () => {
  for (const f of WRAPPED) {
    const ls = lines(f);
    const open = f === 'tokens.css' ? ls[1] : ls[0];
    assert.equal(open, '@layer screens {', f);
    const tail = ls.filter((l) => l.trim() !== '');
    if (f === 'styles.css') {
      /* quick-add 2026-12-27 */ // qa-fields rules sit after the layer close; exact tail pinned
      assert.deepEqual(tail.slice(-4).map((l) => l.trim()), [
        "}",
        ".qa-fields{display:flex;gap:6px;flex-wrap:wrap;width:100%}",
        ".qa-fields input{flex:1 1 70px;min-width:0;min-height:44px;border:1px solid var(--line);border-radius:var(--ds-radius);padding:0 8px;font-size:16px;background:var(--surface,var(--color-neutral-0));color:var(--ink)}",
        ".qa-fields button{min-height:44px;padding:0 12px;border:1px solid var(--green);border-radius:var(--radius-pill);background:var(--green);color:var(--color-neutral-0);font:700 12px var(--font-sans);cursor:pointer}",
      ], f);
    } else {
      assert.equal(tail[tail.length - 1].trim(), '}', f);
    }
    const opens = (read(f).match(/@layer screens \{/g) || []).length;
    assert.equal(opens, 1, f);
  }
});

test('G09-3: the Urdu sheet is wrapped so its important rules keep winning', () => {
  const urdu = read('urdu-font.css');
  assert.ok(urdu.startsWith('@layer screens {\n'));
  assert.ok(urdu.includes('html.lang-ur'));
  assert.ok(urdu.includes('!important'));
  assert.ok(read('styles.css').includes('body *'));
});

test('G09-4: the Inter sheet and the boot skeleton block stay unlayered', () => {
  assert.ok(!read('inter-font.css').includes('@layer'));
  const index = read('index.html');
  assert.ok(index.includes('.boot-skeleton{'));
  assert.ok(!index.includes('@layer'));
  const linkAt = index.indexOf('field-view.css');
  const bootAt = index.indexOf('.boot-skeleton{');
  assert.ok(linkAt > -1 && bootAt > linkAt);
});

test('G09-5: the layer census is exactly the declaration plus one wrap per sheet', () => {
  let total = 0;
  for (const f of [...WRAPPED, 'inter-font.css']) {
    total += (read(f).match(/@layer/g) || []).length;
  }
  assert.equal(total, WRAPPED.length + 1);
});
