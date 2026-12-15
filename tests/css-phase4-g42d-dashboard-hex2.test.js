// CSS Phase 4 G42d — dashboard hex tail 2.
// The navy chart-card/modal/border family G42c left behind now rides
// the slate/border tokens, whose dark twins keep the same blue-grey
// hue a few units per channel away; dark green nested surfaces ride
// surface/ds-card; accent one-offs ride brand/dk/strip tokens. The
// only hex left is the print briefing slip (near-black border and
// black text on paper, deliberate). No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42d: dashboard distinct hex is only the print slip pair', () => {
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});

test('G42d: navy family rides slate and border tokens', () => {
  assert.ok(css.includes('[data-theme="dark"] .chart-card-qinq'));
  assert.ok((css.match(/background: var\(--color-slate-100\)/g) || []).length >= 20);
  assert.ok((css.match(/background: var\(--color-slate-50\)/g) || []).length >= 10);
  assert.ok((css.match(/border-color: var\(--border\)/g) || []).length >= 25);
});

test('G42d: dark nested surfaces ride surface and ds-card', () => {
  assert.ok(css.includes('[data-theme="dark"] .heatmap-filter-group'));
  assert.ok(css.includes('[data-theme="dark"] .chart-card-worklists'));
  assert.ok((css.match(/background: var\(--surface\)/g) || []).length >= 5);
  assert.ok((css.match(/background: var\(--ds-card\)/g) || []).length >= 2);
});

test('G42d: accent one-offs ride brand, dk and strip tokens', () => {
  for (const t of ['--color-brand-500', '--dk-accent', '--dk-muted', '--muted',
    '--color-pending', '--color-neutral-900', '--ds-strip-blue',
    '--ds-strip-purple', '--ds-danger', '--line-strong']) {
    assert.ok(css.includes(`var(${t})`), `${t} must be used`);
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});

test('G42d: print slip ink stays scoped to the briefing slip', () => {
  // G13k2: same print values respelled rgb()/black, hex census zero.
  const slip = css.slice(css.indexOf('rgb(24 46 42)') - 200);
  assert.ok(slip.slice(0, 600).includes('rgb(24 46 42)'));
  assert.ok(slip.slice(0, 600).includes('color: black !important;'));
  assert.equal((css.match(/rgb\(24 46 42\)/g) || []).length, 1);
});
