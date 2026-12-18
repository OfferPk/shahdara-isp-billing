// CSS Phase 4 G13m9 — tokens small font.
// The exact off-scale px font sizes the small sheets already
// rendered with (12.5/17/18/19/22/26/30px, 21 sites) are named
// in tokens.css as --text-px-* and every site rides its token
// at the identical value, so nothing renders differently in
// either theme. The five semantic-blocked 15px longhand sites
// stay literal (G13j4 audit: the only 15px tokens are the
// card-name and profile-header value sizes), as do the
// on-scale px shorthand literals and the rem family, which
// need their own slices. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const TOKENS = {
  '--text-px-12-5': '12.5px', '--text-px-17': '17px',
  '--text-px-18': '18px', '--text-px-19': '19px',
  '--text-px-22': '22px', '--text-px-26': '26px',
  '--text-px-30': '30px',
};
const count = (css, t) => css.split(t).length - 1;

test('G13m9-1: exact px font tokens defined once, never for dark', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of Object.entries(TOKENS)) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13m9-2: no off-scale px font-size literal remains in small lane', () => {
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(/font-size:\s*([\d.]+)px/g)) {
      assert.equal(m[1], '15', `${f}: font-size ${m[1]}px literal remains`);
    }
    assert.ok(!/font:\s*\d+ (12\.5|17|18|19|22|26|30)px/.test(css), f);
  }
});

test('G13m9-3: all 21 sites ride their exact token', () => {
  const all = SMALL.map((f) => strip(read(f))).join('\n');
  const rides = {
    '--text-px-12-5': 3, '--text-px-17': 6, '--text-px-18': 6,
    '--text-px-19': 1, '--text-px-22': 4, '--text-px-26': 1, // G13o6: +1 clamp floor
    '--text-px-30': 2, // G13o6: +1 clamp cap
  };
  let total = 0;
  for (const [name, n] of Object.entries(rides)) {
    assert.equal(count(all, 'var(' + name + ')'), n, name);
    total += n;
  }
  assert.equal(total, 23); // G13o6: +2 profile clamp rides
});

test('G13m9-4: semantic-blocked 15px sites ride --text-px-15', () => {
  const all = SMALL.map((f) => strip(read(f))).join('\n');
  assert.equal(count(all, 'font-size: 15px;'), 0); // G13o6
  assert.equal(count(all, 'font-size: var(--text-px-15);'), 5); // G13o6
  // The dead compact card-name rule is removed; no site remains.
  assert.equal(count(all, 'font-size: var(--text-card-name)'), 0);
  assert.ok(!all.includes('font-size: var(--text-phs-value)'));
});

test('G13m9-5: sample rules keep weight and value spelling via token', () => {
  assert.ok(read('screen-router.css').includes(
    'font: 800 var(--text-px-22)/var(--leading-1-15) var(--font-sans);'));
  assert.ok(read('ui-feedback.css').includes(
    'font: 800 var(--text-px-18)/var(--leading-1-25) var(--font-sans);'));
  assert.ok(read('payments-list.css').includes(
    'font-size: var(--text-px-12-5);'));
  assert.ok(read('field-view.css').includes('font-size: var(--text-px-30);'));
});
