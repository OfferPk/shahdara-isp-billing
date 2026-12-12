// CSS Phase 4 G35b — nav typography floors + gap spacing tokens
// (4b-3 text sizes, G38 nav gap migration). Label and hint text in
// nav.css sits at the 12px floor token; summary amounts read at
// 16px bold. Every gap whose value matches a defined spacing token
// uses the token, value-identical, so the scale can move in one
// place. Non-scale gaps (2/3/5/6/7/14/18px) stay literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function rules(text) {
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}
const ALL = rules(css);
const bodyOf = (sel) => ALL.filter(([s]) => s.split(',').map((x) => x.trim()).includes(sel))
  .map(([, b]) => b).join('\n');

test('G35b: spacing and text tokens used by nav are defined', () => {
  for (const t of ['--space-1: 4px', '--space-2: 8px', '--space-2-5: 10px',
    '--space-3: 12px', '--space-4: 16px', '--space-5: 20px',
    '--text-xs: 12px', '--text-md: 16px']) {
    assert.ok(tokens.includes(t), `${t} must stay defined`);
  }
});

test('G35b: no exact-scale gap literal remains in nav.css', () => {
  const bad = [...css.matchAll(/(?<![-\w])gap\s*:\s*([^;}{]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => v.split(/\s+/).every((p) => ['4px', '8px', '10px', '12px', '16px', '20px', '24px'].includes(p)));
  assert.deepEqual(bad, []);
  const tokenGaps = [...css.matchAll(/(?<![-\w])gap\s*:\s*var\(--space-/g)].length;
  assert.ok(tokenGaps >= 180, `expected the migrated gap census, got ${tokenGaps}`);
});

test('G35b: label and hint text sits at the 12px floor token', () => {
  for (const sel of ['.diag-field label', '.route-metric-label', '.van-kpi-label',
    '.budget-field-group label', '.fdt-form-group label', '.metric-label',
    '.summary-label', '.nav-drawer-subtitle', '.wizard-hint',
    '.command-palette-footer', '.queue-item-time']) {
    assert.match(bodyOf(sel), /font-size:\s*var\(--text-xs\)/, `${sel} at floor token`);
    assert.doesNotMatch(bodyOf(sel), /font-size:\s*11(\.5)?px/, `${sel} below floor`);
  }
});

test('G35b: summary amount reads 16px bold, route value 16px', () => {
  assert.match(bodyOf('.summary-v'), /font-size:\s*var\(--text-md\)/);
  assert.match(bodyOf('.summary-v'), /font-weight:\s*700/);
  assert.match(bodyOf('.route-metric-value'), /font-size:\s*var\(--text-md\)/);
});

test('G35b: nav.css CRLF endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 322);
});
