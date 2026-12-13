// CSS Phase 4 G42a — nav hex-to-token slice. Exact token-value
// matches (theme-stable, light-exact in base rules, dark-exact in
// dark-scoped rules) and measured near-duplicates in nav.css now
// reference defined tokens; var() fallbacks naming a hex for an
// already-defined token are dropped (the fallback never rendered,
// tokens.css loads first), so both themes render the token value.
// Remaining hex has no defined token within a small delta and stays
// for a later slice. No new hex; CRLF line endings preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42a: nav distinct hex fence shrank to the migrated census', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 19, `nav.css has ${distinct.size} distinct hex, fence is 19` /* G42e: 87 -> 19 dark/base token migration */);
});

test('G42a: no hex fallback remains for a defined token', () => {
  const bad = [...css.matchAll(/var\(\s*(--[\w-]+)\s*,\s*#[0-9a-fA-F]{3,8}\s*\)/g)]
    .filter((m) => defined.has(m[1]))
    .map((m) => m[0]);
  assert.deepEqual(bad, []);
});

test('G42a: undefined primary fallbacks migrated to exact tokens', () => {
  const prim = [...css.matchAll(/var\(--primary,\s*#[0-9a-fA-F]{6}\)/g)];
  assert.equal(prim.length, 1, 'only the teal primary fallback with no token remains');
  assert.ok(css.includes('var(--color-brand-600)'));
  assert.ok(css.includes('var(--color-emerald-dark)'));
});

test('G42a: migrated tokens are defined in tokens.css', () => {
  for (const t of ['--white', '--color-brand-600', '--color-emerald', '--color-emerald-light',
    '--color-emerald-dark', '--color-success', '--ds-line', '--ink', '--ds-card', '--surface',
    '--muted', '--mint', '--ds-border', '--text-muted', '--ds-nested', '--text', '--ds-divider',
    '--bg-soft', '--surface-subtle', '--ds-label', '--ds-danger', '--ds-warning', '--line-strong',
    '--ds-strip-amber', '--qc-high-border', '--border', '--bg-card', '--dk-line', '--ds-brand']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
    assert.ok(css.includes(`var(${t})`), `nav.css uses var(${t})`);
  }
});

test('G42a: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
