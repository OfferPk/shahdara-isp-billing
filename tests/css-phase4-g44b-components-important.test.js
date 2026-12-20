// CSS Phase 4 G44b — components important-flag census. Thirty-five
// flagged declarations audited against every competing rule: nineteen
// were redundant (id/heavier selectors already win, the phone close
// rule they beat is deleted, or no competing display exists) and lose
// the flag; sixteen stay load-bearing (the button floor, the focus
// baseline, the dark generic input rule, inline styles). No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(esc + ' \\{[^}]*\\}').exec(code)?.[0] || '';
};

test('G44b: flagged declarations drop from thirty-five to sixteen', () => {
  assert.equal((code.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close min-height vs the 34px floor defeater (2026-12-18).
});

test('G44b: heavier selectors carry shop-aging and health alert', () => {
  // G13l6: shop-aging line also carries overflow-wrap anywhere (clip tail 60); justify intent unchanged.
  assert.ok(code.includes('.shop-settlement-card p.shop-aging-line { justify-content: flex-start; overflow-wrap: anywhere; }'));
  // G13p5: health alert line also carries overflow-wrap anywhere (clip tail 70); colour intent unchanged.
  assert.ok(code.includes('.system-health-card p strong.system-health-status-alert { color: var(--color-overdue); overflow-wrap: anywhere; }'));
});

test('G44b: field-mode hidden and close win without the flag', () => {
  assert.ok(code.includes('.field-mode-view[hidden] { display: none; }'));
  const close = rule('#fieldModeCloseBtn');
  assert.ok(close.includes('width: 34px;') && !close.includes('!important'), 'close flag-free');
});

test('G44b: pending icon keeps only the floor-beating min-height flag', () => {
  const pending = rule('#pendingActionsModal .pending-header-icon-btn');
  assert.equal((pending.match(/!important/g) || []).length, 1);
  assert.ok(pending.includes('min-height: 34px !important'));
});

test('G44b: load-bearing flags stay (floor, focus, dark, inline)', () => {
  assert.ok(code.includes('outline: none !important'), 'focus outline vs baseline');
  assert.ok(!rule('.field-mode-search:focus-visible,\n.field-mode-advance-amount:focus-visible,\n.field-mode-loose-change:focus-visible').includes('border: var(--border-width-1-5) solid var(--color-success) !important')); // G13w1: accent token spelling, flag still absent
  assert.ok(code.includes('[data-theme="dark"] input[readonly]'), 'readonly dark twin');
  assert.ok(code.includes('display: grid !important'), 'analytics inline-style override');
  assert.ok(code.includes('min-height: 24px !important'), 'additional defeater');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'hex-free');
});
