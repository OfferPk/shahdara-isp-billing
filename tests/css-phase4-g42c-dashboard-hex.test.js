// CSS Phase 4 G42c — dashboard hex-to-token + backdrop tail.
// Defined-token var() hex fallbacks dropped (never rendered,
// tokens.css loads first); the undefined primary alias now points at
// the accent token with the same value. Dark-scoped surfaces, lines
// and text ride the dk/line/muted tokens (exact or measured
// near-duplicates, a few units per channel); base status colours
// ride theme-stable or dark-twin-covered tokens. The three
// per-dialog backdrop overrides are deleted so every dashboard
// dialog uses the one global backdrop from G17a. Remaining hex has
// no defined token within a small measured delta (navy chart-card
// family, darker nested surfaces, accent one-offs, print slip) and
// stays for a later slice. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42c: dashboard distinct hex fence shrank to the migrated census', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 33, `dashboard.css has ${distinct.size} distinct hex, fence is 33`);
});

test('G42c: no hex fallback remains for a defined token', () => {
  const bad = [...css.matchAll(/var\(\s*(--[\w-]+)\s*,\s*#[0-9a-fA-F]{3,8}\s*\)/g)]
    .filter((m) => defined.has(m[1]))
    .map((m) => m[0]);
  assert.deepEqual(bad, [], 'dashboard.css still carries defined-token hex fallbacks');
  assert.ok(!css.includes('var(--primary'), 'undefined primary alias is gone');
});

test('G42c: migrated tokens are defined in tokens.css', () => {
  for (const t of ['--accent', '--dk-bg', '--dk-surface', '--dk-surface-2', '--dk-line',
    '--dk-ink', '--line', '--muted', '--surface-soft', '--qc-blue-bg', '--color-pending',
    '--ds-danger-strong', '--color-info', '--td-risk-moderate-deep', '--td-risk-moderate',
    '--roster-waada-active', '--roster-all-active', '--ds-warning', '--ds-strip-blue']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});

test('G42c: dashboard backdrop overrides deleted, global backdrop owns it', () => {
  for (const sel of ['.dashboard-modal::backdrop', '#workListModal::backdrop',
    '#staffPerformanceModal::backdrop']) {
    assert.ok(!css.includes(sel), `${sel} override must stay deleted`);
  }
  const styles = strip(read('styles.css'));
  assert.ok(styles.includes('dialog::backdrop'), 'global dialog backdrop stays in styles.css');
});

test('G42c: dark chart cards and quick actions ride dk tokens', () => {
  assert.ok(css.includes('[data-theme="dark"] .dashboard-chart-card'));
  assert.ok(css.includes('background: var(--dk-surface)'));
  assert.ok(css.includes('border-color: var(--dk-line)'));
  assert.ok(css.includes('background: var(--dk-bg)'));
});
