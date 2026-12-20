// CSS Phase 4 G14i0 — tokens hex names A.
// The styles hex tail census found the pair lane
// closed: the remaining frequent hues have no exact
// token, so naming is the unlock. This slice names
// the fourteen hues at ten or more declaration sites
// in styles.css (three hundred twenty-one sites in
// all, muted ink alone at a hundred), each at its
// exact rendered value, defined once in :root beside
// the geometry names and never redefined for dark or
// print. Root-only names mean the styles consumer
// rides change no rendered colour in either theme.
// No near token is aliased: a close value is a
// different colour, so every name carries the exact
// literal it serves. Naming only: no consumer sheet
// changes, no visual change, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const styles = strip(read('styles.css')).toLowerCase();

// [name, exact value, styles.css declaration sites]
const NAMES = [
  ['--color-muted-ink', '#5c6e66', 0], // G14i5 ride4 close: all 100 sites ride the name
  ['--color-brand-border-soft', '#9acbad', 0], // G14i9 ride: all 28 sites ride the name
  ['--color-partial-ink', '#174b87', 0], // G14i8 ride3 close: all 25 sites ride
  ['--color-partial-border', '#adc9f1', 0], // G14i8 ride3 close: all 24 sites ride
  ['--color-partial-bg', '#e5efff', 0], // G14i8 ride3 close: all 23 sites ride
  ['--color-brand-bg-soft', '#e7f2ec', 0], // G14j0 ride: all 25 sites ride the name
  ['--color-focus-border', '#60a68d', 0], // G14j1 ride: all 15 sites ride the name
  ['--color-danger-ink-deep', '#991b1b', 0], // G14j2 ride: all 15 sites ride the name
  ['--color-danger-border-soft', '#fecaca', 0], // G14j3 ride: all 13 sites ride the name
  ['--color-success-border-soft', '#bbf7d0', 0], // G14j4 ride: all 13 sites ride the name
  ['--color-pending-ink', '#704600', 0], // G14j5 ride: all 10 sites ride the name
  ['--color-pending-border', '#e7c77e', 0], // G14j5 ride: all 10 sites ride the name
  ['--color-warning-border-soft', '#dc9478', 0], // G14j6 ride: all 10 sites ride the name
  ['--color-success-ink-deep', '#166534', 0], // G14j6 ride: all 10 sites ride the name
];

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14i0-1: the fourteen names are defined once at exact values, never redefined', () => {
  for (const [n, v] of NAMES) assert.deepEqual(defsOf(n), [v], n);
});

test('G14i0-2: each sits in order in :root, after the geometry names, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--geom-480:') < at('--color-muted-ink:'));
  for (let i = 1; i < NAMES.length; i++) {
    assert.ok(at(NAMES[i - 1][0] + ':') < at(NAMES[i][0] + ':'),
      NAMES[i][0]);
  }
  for (const [n] of NAMES) assert.ok(dark > at(n + ':'), n);
});

test('G14i0-3: the literals they serve still stand in styles.css at census counts', () => {
  let total = 0;
  for (const [, v, sites] of NAMES) {
    assert.equal(styles.split(v).length - 1, sites, v);
    total += sites;
  }
  assert.equal(total, 0); // G14j6 warning-border+success-ink ride: 20 fewer literals, Naming-A closed; G14j5 pending ink+border ride: 20 fewer literals; G14j4 success-border-soft ride: 13 fewer literals; G14j3 danger-border-soft ride: 13 fewer literals
});

test('G14i0-4: only muted ink, the partial trio, brand-border-soft, brand-bg-soft, focus-border, danger-ink-deep, danger-border-soft, success-border-soft, pending ink+border and warning-border+success-ink ride so far, in styles only', () => { // G14i9 brand-border-soft ride
  for (const f of ['styles.css', 'dashboard.css', 'nav.css',
    'components.css', 'index.html']) {
    const txt = strip(read(f));
    for (const [n] of NAMES) {
      if (f === 'styles.css' && n === '--color-muted-ink') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 101, f + ' ' + n); // Customers C3 row-sub joins
      } else if (f === 'styles.css' && n === '--color-brand-border-soft') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 28, f + ' ' + n); // G14i9 ride
      } else if (f === 'styles.css' && n === '--color-brand-bg-soft') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 25, f + ' ' + n); // G14j0 ride
      } else if (f === 'styles.css' && n === '--color-focus-border') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 15, f + ' ' + n); // G14j1 ride
      } else if (f === 'styles.css' && n === '--color-danger-ink-deep') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 14, f + ' ' + n); // G14j2 ride
      } else if (f === 'styles.css' && n === '--color-danger-border-soft') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 13, f + ' ' + n); // G14j3 ride
      } else if (f === 'styles.css' && n === '--color-success-border-soft') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 13, f + ' ' + n); // G14j4 ride
      } else if (f === 'styles.css' && (n === '--color-pending-ink' || n === '--color-pending-border')) {
        assert.equal(txt.split('var(' + n + ')').length - 1, 10, f + ' ' + n); // G14j5 ride
      } else if (f === 'styles.css' && n === '--color-warning-border-soft') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 10, f + ' ' + n); // G14j6 ride
      } else if (f === 'styles.css' && n === '--color-success-ink-deep') {
        assert.equal(txt.split('var(' + n + ')').length - 1, 8, f + ' ' + n); // QC payable batch: settled/advance ride ds-success
      } else if (f === 'styles.css' && n.startsWith('--color-partial-')) {
        assert.equal(txt.split('var(' + n + ')').length - 1,
          { '--color-partial-ink': 25, '--color-partial-border': 24,
            '--color-partial-bg': 23 }[n], f + ' ' + n); // G14i8 ride3 close
      } else if (f === 'components.css' && (n === '--color-muted-ink' || n === '--color-pending-ink')) {
        assert.equal(txt.split('var(' + n + ')').length - 1, 1, f + ' ' + n); // slot2-css-next chart-empty/golden (2026-12-20)
      } else {
        assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
      }
    }
  }
});

test('G14i0-5: neighbouring registry and near tokens unmoved, no aliasing', () => {
  assert.deepEqual(defsOf('--geom-480'), ['480px']);
  assert.deepEqual(defsOf('--modal-w-980'), ['980px']);
  // The near muted token keeps its own different value:
  // the new muted ink is exact, not an alias of it.
  assert.deepEqual(defsOf('--color-neutral-500'), ['#586e65']);
  assert.notEqual(defsOf('--color-muted-ink')[0],
    defsOf('--color-neutral-500')[0]);
  // Every new definition is a bare exact hex literal.
  for (const [n] of NAMES) {
    assert.match(defsOf(n)[0], /^#[0-9a-f]{6}$/, n);
  }
});
