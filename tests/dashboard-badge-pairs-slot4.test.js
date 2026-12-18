// Slot 4 dashboard badge pairs: the ds success/info badge pairs
// read 4.47/4.24:1 in light at 12px/700 (dark passed 8.11/9.61,
// which is why the dark audits left them — dark pass is not light
// proof). The eight dashboard badge/pill rules on those pairs now
// ride a 60% background mix toward the flipping surface token:
// 4.68/4.58 light, 8.84/10.68 dark. Warning (4.51 light) and
// danger (5.30 light) pairs already passed and stay untouched.
// No new hex, no dark twin needed (surface flips).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));

function rule(sel) {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel + ' present');
  return css.slice(i, css.indexOf('}', i));
}

const SUCCESS = ['.badge-exceeded', '.status-pill.status-active',
  '.badge-expansion', '.acquisition-roi-pill--rapid', '.badge-good'];
const INFO = ['.badge-stable', '.acquisition-roi-pill--standard', '.badge-normal'];

test('slot4: success badge pair rides the 60% surface mix', () => {
  for (const sel of SUCCESS) {
    const body = rule(sel);
    assert.ok(body.includes(
      'background: color-mix(in srgb, var(--ds-success-bg) 60%, var(--surface));'), sel);
    assert.ok(body.includes('color: var(--ds-success);'), sel);
  }
});

test('slot4: info badge pair rides the 60% surface mix', () => {
  for (const sel of INFO) {
    const body = rule(sel);
    assert.ok(body.includes(
      'background: color-mix(in srgb, var(--color-info-bg) 60%, var(--surface));'), sel);
    assert.ok(body.includes('color: var(--color-info-strong);'), sel);
  }
});

test('slot4: passing warning/danger pairs and no dark twin', () => {
  assert.ok(rule('.badge-on-track').includes('background: var(--ds-warning-bg);'));
  assert.ok(rule('.badge-below-target').includes('background: var(--ds-danger-bg);'));
  for (const sel of [...SUCCESS, ...INFO]) {
    assert.ok(!css.includes('[data-theme="dark"] ' + sel + ' {'), sel + ' dark twin');
  }
});
