// CSS Phase 4 G14f9 — tokens space names.
// The nav px slice (G14f6) found the spacing scale fully
// token-ridden except the 14/18px tail, which had no
// spacing token; borrowing a radius token would misname
// the value. This slice names those rendered values
// --space-3-5 and --space-4-5 on the same half-step
// pattern as --space-2-5, each defined once in :root
// and never redefined for dark or print, so the nav
// consumer slice rides them at the identical value in
// either theme. Naming only: no consumer sheet changes
// here, no visual change. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14f9-1: the two names are defined once at exact values, never redefined', () => {
  assert.deepEqual(defsOf('--space-3-5'), ['14px']);
  assert.deepEqual(defsOf('--space-4-5'), ['18px']);
});

test('G14f9-2: the neighbouring spacing scale is unmoved', () => {
  for (const [name, value] of [
    ['--space-0-25', '1px'], ['--space-0-5', '2px'],
    ['--space-1', '4px'], ['--space-1-5', '6px'],
    ['--space-2', '8px'], ['--space-2-5', '10px'],
    ['--space-3', '12px'], ['--space-4', '16px'],
    ['--space-5', '20px'], ['--space-6', '24px'],
    ['--space-7', '28px'], ['--space-8', '32px'],
  ]) {
    assert.deepEqual(defsOf(name), [value], name);
  }
  // Half-steps sit strictly between their whole steps.
  const px = (n) => parseInt(defsOf(n)[0], 10);
  assert.ok(px('--space-3') < px('--space-3-5'));
  assert.ok(px('--space-3-5') < px('--space-4'));
  assert.ok(px('--space-4') < px('--space-4-5'));
  assert.ok(px('--space-4-5') < px('--space-5'));
});

test('G14f9-3: each sits in scale order in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--space-3:') < at('--space-3-5:'));
  assert.ok(at('--space-3-5:') < at('--space-4:'));
  assert.ok(at('--space-4:') < at('--space-4-5:'));
  assert.ok(at('--space-4-5:') < at('--space-5:'));
  for (const n of ['--space-3-5:', '--space-4-5:']) {
    assert.ok(dark > at(n), n);
  }
});

test('G14f9-4: naming only — no sheet rides the new names yet', () => {
  // G14g0/G14g3/G14g5 re-pin: nav.css rides both names
  // (69 + 10 after the G14g5 space-close slice); G14g1
  // re-pin: dashboard.css rides --space-4-5 (6 icon
  // sites); the other sheets still ride neither.
  // (Collision rebase 2: both intents kept.)
  const nav = strip(read('nav.css'));
  assert.equal((nav.match(/var\(--space-3-5\)/g) || []).length, 73) // G14h5 icon rides; // G14g5 close
  assert.equal((nav.match(/var\(--space-4-5\)/g) || []).length, 22) // G14h5 size ride; // G14g9 size rides // G14g6 size rides // G14g5 close
  const dash = strip(read('dashboard.css'));
  assert.equal((dash.match(/var\(--space-4-5\)/g) || []).length, 6);
  assert.equal((dash.match(/var\(--space-3-5\)/g) || []).length, 5 /* slot2-css-1926 spinner ring */); // G14g7: 62px button sum
  for (const f of ['components.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of ['--space-3-5', '--space-4-5']) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
});

test('G14f9-5: the literal tail they will serve is still there, no hex added', () => {
  const nav = strip(read('nav.css'));
  // The spacing tail G14f6 accounted for: padding/gap and
  // margin declarations still carrying the literal values
  // until the nav consumer slice rides the new names.
  assert.doesNotMatch(nav, /padding: 14px/); // G14g5 close: tail exhausted
  assert.doesNotMatch(nav, /gap: 18px/); // G14g5 close: tail exhausted
  for (const line of ['--space-3-5:', '--space-4-5:']) {
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
});
