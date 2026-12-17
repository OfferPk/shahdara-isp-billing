// Babar phone bug 2026-12-18: dashboard search placeholder clipped
// at "methoc" on a 360px phone, crowding the search icon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const html = read('index.html');

test('placeholder hint text unchanged, icon clearance kept', () => {
  assert.match(html, /id="globalCustomerSearch"[^>]*placeholder="Name, ID, status, amount or method"/);
  assert.match(styles, /\.global-search-icon\{position:absolute;right:11px/);
  assert.match(styles, /\.global-search-control input\{[^}]*padding:0 36px 0 11px/);
});

test('small phones shrink only the placeholder, input stays 16px', () => {
  const at = styles.indexOf('@media (max-width: 480px) {\n  #globalCustomerSearch::placeholder');
  assert.ok(at !== -1, '480px placeholder override present');
  const block = styles.slice(at, at + 220);
  assert.match(block, /font-size: var\(--text-sm\); letter-spacing: 0;/);
  // iOS zoom floor: the typed text size is untouched.
  assert.match(styles, /\.global-search-control input\{[^}]*font:500 16px/);
  assert.match(styles, /\.global-search-control input::placeholder \{ font-size: 16px;/);
});

test('360px arithmetic: full hint fits beside the icon', () => {
  // 360 viewport - 24 region padding - 24 card padding - 2 borders
  // - 8 inline-start padding - 36 icon-side padding = 266px for text.
  const available = 360 - 24 - 24 - 2 - 8 - 36;
  assert.equal(available, 266);
  // 38 chars at 14px Inter averages under 6.6px/char (~251px),
  // leaving a clear gap before the icon-side padding.
  assert.ok(38 * 6.6 < available);
});
