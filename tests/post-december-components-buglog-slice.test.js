// Post-December components bug-log slice (2026-12-18). Five
// verified bug-log fixes in the components lane, token-only:
// mmx select 16px floor, wada badge tones, overheads Post
// light contrast, checkbox geometry exemptions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function body(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('buglog: mmx select rides the 16px input floor', () => {
  assert.match(body('.mmx-select'), /font-size:\s*var\(--text-md\);/);
});

test('buglog: partial-paid and due-block badges carry token tones', () => {
  assert.match(body('.partial-paid-badge'), /background:\s*var\(--ds-success-bg\);/);
  assert.match(body('.partial-paid-badge'), /color:\s*var\(--ds-success\);/);
  assert.match(body('.due-block-badge'), /background:\s*var\(--ds-warning-bg\);/);
  assert.match(body('.due-block-badge'), /color:\s*var\(--ds-warning\);/);
});

test('buglog: overheads Post button background passes light contrast', () => {
  // --ds-warning is #b45309 in light (white text 5.02:1) and
  // #f6cf7a in dark (dark --ds-card text 9.79:1); the old
  // --qc-amber-strong-text #d97706 gave white text only 3.19:1.
  assert.match(body('.overheads-due-post'), /background:\s*var\(--ds-warning\);/);
  assert.match(body('.overheads-due-post'), /color:\s*var\(--ds-card\);/);
});

test('buglog: checkbox geometry exemptions beat the 44px floor leak', () => {
  assert.match(body('.partner-capex-toggle input'), /min-height:\s*20px;/);
  assert.match(body('.profile-deposit-roznamcha input'), /min-height:\s*18px;/);
  assert.match(body('.archive-eligible-row input[type="checkbox"]'), /min-height:\s*20px;/);
});

test('buglog: no hex enters components.css', () => {
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
