// Post-December components bug-log slice 2 (2026-12-18).
// Shield/vacation badge wrap, upstream Delete style + dark
// Edit, Unallocated pill / synced hint contrast. Token-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('buglog2: long shield/vacation badges wrap inside the pill', () => {
  assert.ok(bare.includes('.suspension-shield-badge, .vacation-hold-badge { white-space: normal; overflow-wrap: anywhere; max-width: 100%; }'));
});

test('buglog2: upstream Delete carries the soft-red token pair', () => {
  const m = bare.match(/#upstreamPanel \.delete-incident \{([^}]*)\}/);
  assert.ok(m, 'upstream delete rule exists');
  assert.match(m[1], /background:\s*var\(--ds-footer-bad\);/);
  assert.match(m[1], /color:\s*var\(--ds-danger-strong\);/);
});

test('buglog2: upstream Edit flips in dark', () => {
  assert.ok(bare.includes('[data-theme="dark"] #upstreamPanel .edit-payment { background: var(--surface-soft); color: var(--ink); border-color: var(--line); }'));
});

test('buglog2: Unallocated pill and synced hint contrast tokens', () => {
  assert.ok(bare.includes('.expense-area-unallocated { color: var(--color-slate-600); }'));
  assert.ok(bare.includes('.expense-roznamcha-hint { color: var(--muted); }'));
  assert.ok(bare.includes('[data-theme="dark"] .expense-roznamcha-hint { color: var(--muted); }'));
});

test('buglog2: no hex enters components.css', () => {
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
