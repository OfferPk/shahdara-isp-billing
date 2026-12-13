// CSS Phase 4 G42b — small-files hex-to-token slice. Exact token
// matches (theme-stable, light-exact in base rules, dark-exact in
// dark-scoped rules) and measured near-duplicates in the small CSS
// files now reference defined tokens; var() fallbacks naming a hex
// for an already-defined token are dropped (the fallback never
// rendered, tokens.css loads first). Remaining hex has no defined
// token within a small measured delta (toast palette, offline
// tints, badge blues) and stays for a later slice. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// G45a lowered the fences again (inline + hex tail); values below are
// the post-G45a census, intent unchanged.
const FILES = {
  'bulk-collect.css': 0, 'customer-import.css': 0, 'screen-router.css': 0,
  'ui-feedback.css': 0, 'dark-contrast.css': 1, 'payments-list.css': 0,
  'payments-inbox.css': 0,
};
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42b: small-file distinct hex fences shrank to the migrated census', () => {
  for (const [file, fence] of Object.entries(FILES)) {
    const distinct = new Set(strip(read(file)).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
    assert.ok(distinct.size <= fence, `${file} has ${distinct.size} distinct hex, fence is ${fence}`);
  }
});

test('G42b: no hex fallback remains for a defined token', () => {
  for (const file of Object.keys(FILES)) {
    const bad = [...strip(read(file)).matchAll(/var\(\s*(--[\w-]+)\s*,\s*#[0-9a-fA-F]{3,8}\s*\)/g)]
      .filter((m) => defined.has(m[1]))
      .map((m) => m[0]);
    assert.deepEqual(bad, [], `${file} still carries defined-token hex fallbacks`);
  }
});

test('G42b: migrated tokens are defined in tokens.css', () => {
  for (const t of ['--white', '--color-brand-600', '--mint', '--line', '--muted', '--ink',
    '--surface', '--ds-line', '--ds-danger', '--ds-warning', '--ds-success', '--ds-success-bg',
    '--ds-warning-bg', '--ds-card', '--ds-nested', '--ds-tabs-bg', '--dk-line', '--dk-subtle',
    '--color-danger', '--color-warning', '--amber', '--amber-bg', '--surface-soft']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});

test('G42b: dark status colours ride the ds tokens in dark-contrast.css', () => {
  const css = strip(read('dark-contrast.css'));
  // G44h demoted the status-pair flags (badge group demoted
  // with them); the ds token values are unchanged.
  assert.ok(css.includes('color: var(--ds-success);'));
  assert.ok(css.includes('background: var(--ds-success-bg);'));
  assert.ok(css.includes('color: var(--ds-danger);'));
  assert.ok(css.includes('color: var(--ds-warning);'));
});

test('G42b: toast accent fallback stays (token is per-type, not global)', () => {
  const css = strip(read('ui-feedback.css'));
  assert.ok(!defined.has('--tsx-accent'));
  assert.ok(css.includes('var(--tsx-accent,'));
});
