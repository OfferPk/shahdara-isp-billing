// Issue 355: the top-bar fast-search trigger had no base style and kept
// the browser-default light-grey box, glaring in dark mode. It must
// carry the same chrome as the neighbouring top-bar icon buttons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const nav = readFileSync(new URL('../nav.css', import.meta.url), 'utf8');

test('355: .mobile-search-trigger has a base rule with themed background/border', () => {
  const base = nav.match(/\.mobile-search-trigger \{[^}]*\}/s);
  assert.ok(base, 'base rule exists');
  assert.match(base[0], /background:\s*var\(--surface/);
  assert.match(base[0], /border:\s*var\(--border-width\) solid var\(--line/); // G13r3: 1px width rides the exact token
  assert.match(base[0], /border-radius:\s*var\(--radius-xs\)/); // G39a: 8px radius token
});

test('355: dark theme gives the trigger the same dark chrome as its neighbours', () => {
  const dark = nav.match(/\[data-theme="dark"\] \.mobile-search-trigger \{[^}]*\}/s);
  assert.ok(dark, 'dark rule exists');
  // G43b: the dark background declaration only repeated the base
  // surface token (which carries its dark value) and was stripped;
  // the base rule above pins it. Dark keeps the line border.
  assert.ok(!/background:/.test(dark[0]), 'dark twin carries no repeated background');
  assert.match(dark[0], /border-color:\s*var\(--ds-line\)/); // G42a: dark-exact line token
});
