// CSS Phase 4 G13j9 — small sheets rgba tail 1.
// The white, black, emerald and whatsapp rgba sites in
// the small lane now use color-mix at the same alpha:
// white on the neutral-0 token, black on the colour
// keyword (dashboard precedent, no black token exists),
// emerald and whatsapp on their tokens. Neutral-0,
// emerald and whatsapp are each defined once and never
// redefined for dark, so the mixed value equals the old
// rgba in both themes. The slate tint stays literal:
// slate-500 is redefined for dark, so mixing it would
// change the dark value. The green-tinted shadow
// colours have no exact token and stay. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, t) => strip(read(f)).split(t).length - 1;

test('G13j9: source tokens defined once, never redefined', () => {
  const tokens = read('tokens.css');
  for (const t of ['--color-neutral-0:', '--color-emerald:',
    '--color-whatsapp:']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G13j9: white rgba gone, neutral-0 color-mix in', () => {
  for (const f of SMALL) {
    assert.equal(/rgba\(255/.test(strip(read(f))), false, f);
  }
  const mix = 'color-mix(in srgb, var(--color-neutral-0)';
  assert.equal(count('screen-router.css', mix), 2); // 96% header, 4% dark summary
  assert.equal(count('ui-feedback.css', mix), 3); // 35% border, 8% hover, 85% fade
});

test('G13j9: black rgba gone, black color-mix in', () => {
  for (const f of SMALL) {
    assert.equal(/rgba\(0\s*,\s*0\s*,\s*0/.test(strip(read(f))), false, f);
  }
  const mix = 'color-mix(in srgb, black';
  assert.equal(count('screen-router.css', mix), 2); // 20% + 25% dark shadows
  assert.equal(count('ui-feedback.css', mix), 1); // 28% toast shadow
  assert.equal(count('payments-list.css', mix), 1); // 12% shadow
  assert.equal(count('profile-ui.css', mix), 1); // 18% sticky-save shadow
});

test('G13j9: emerald + whatsapp singletons converted', () => {
  assert.equal(count('payments-inbox.css',
    'color-mix(in srgb, var(--color-emerald) 3%, transparent)'), 1);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--color-whatsapp) 30%, transparent)'), 1);
  for (const f of SMALL) {
    assert.equal(strip(read(f)).includes('rgba(16, 185, 129'), false, f);
    assert.equal(strip(read(f)).includes('rgba(14, 122, 61'), false, f);
  }
});

test('G13j9: small-lane rgba census after slice 1, hex 0', () => {
  const rgba = SMALL.reduce((n, f) =>
    n + (strip(read(f)).match(/rgba?\(/g) || []).length, 0);
  // 29 - 12 converted; left: bulk G03 fallback 1, inbox
  // shadow tint 3 + slate 1, screen-router 10, ui 2.
  assert.equal(rgba, 17);
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
