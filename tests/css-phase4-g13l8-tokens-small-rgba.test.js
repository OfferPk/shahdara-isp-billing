// CSS Phase 4 G13l8 — tokens small rgba.
// The sixteen remaining small-sheet rgba hues are named
// in tokens.css at their exact rendered values and the
// sites ride color-mix at identical alphas. Each token
// is defined in :root only and never redefined in a
// dark block, so the mixed value equals the old rgba in
// both themes (the slate scale flips in dark and the
// dark surfaces exist only as dark-scoped tokens, which
// is why frozen names were needed). The bulk-collect
// G03 focus-ring fallback stays literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, t) => strip(read(f)).split(t).length - 1;
const TOKENS = {
  '--small-shadow-inbox': '#123026',
  '--small-shadow-router': '#16342b',
  '--small-shadow-search': '#18392d',
  '--small-slate-frozen': '#64748b',
  '--small-dark-header': '#14241f',
  '--small-dark-sheet': '#182d27',
  '--small-mint-badge': '#3fbf9f',
  '--small-pale-border': '#dfe8e3',
  '--small-whatsapp-bright': '#25d366',
  '--small-material-green': '#2e7d32',
};

test('G13l8: hues named once in :root, never redefined', () => {
  const tokens = read('tokens.css');
  for (const [name, hex] of Object.entries(TOKENS)) {
    assert.equal(tokens.split(name + ':').length - 1, 1, name);
    assert.ok(tokens.includes(name + ': ' + hex + ';'), name);
  }
});

test('G13l8: shadow families ride their tokens', () => {
  assert.equal(count('payments-inbox.css',
    'color-mix(in srgb, var(--small-shadow-inbox)'), 3);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-shadow-router)'), 3);
  assert.equal(count('ui-feedback.css',
    'color-mix(in srgb, var(--small-shadow-search) 8%, transparent)'), 1);
  for (const f of SMALL) {
    assert.equal(/rgba\(\s*(18|22|24)\s*,/.test(strip(read(f))), false, f);
  }
});

test('G13l8: slate, dark surfaces, mint, pale, whatsapp, material', () => {
  assert.equal(count('payments-inbox.css',
    'color-mix(in srgb, var(--small-slate-frozen) 4%, transparent)'), 1);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-dark-header) 95%, transparent)'), 1);
  assert.equal(count('ui-feedback.css',
    'color-mix(in srgb, var(--small-dark-sheet) 85%, transparent)'), 1);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-mint-badge) 20%, transparent)'), 2);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-pale-border) 60%, transparent)'), 1);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-whatsapp-bright)'), 2);
  assert.equal(count('screen-router.css',
    'color-mix(in srgb, var(--small-material-green) 20%, transparent)'), 1);
});

test('G13l8: small-lane rgba census, G03 fallback only, hex 0', () => {
  const rgba = SMALL.reduce((n, f) =>
    n + (strip(read(f)).match(/rgba?\(/g) || []).length, 0);
  // 17 - 16 converted; only the bulk G03 fallback stays.
  assert.equal(rgba, 1);
  assert.equal(count('bulk-collect.css',
    'rgba(5, 150, 105, 0.14)'), 1);
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});

test('G13l8: alphas preserved per site', () => {
  const inbox = strip(read('payments-inbox.css'));
  for (const a of ['4%', '5%', '16%']) {
    assert.ok(inbox.includes(
      'var(--small-shadow-inbox) ' + a + ', transparent)'), a);
  }
  const router = strip(read('screen-router.css'));
  for (const a of ['8%', '4%', '6%']) {
    assert.ok(router.includes(
      'var(--small-shadow-router) ' + a + ', transparent)'), a);
  }
  assert.ok(router.includes(
    'var(--small-whatsapp-bright) 15%, transparent)'));
  assert.ok(router.includes(
    'var(--small-whatsapp-bright) 30%, transparent)'));
});
