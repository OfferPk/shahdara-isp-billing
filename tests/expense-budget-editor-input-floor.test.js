// Expense budget editor input floor: the Dashboard P&L modal
// budget input was 14px/36px, below the app-wide input floor
// (16px font so iPhone tap does not zoom, 44px tap target).
// Pins the input at var(--text-md) (16px) and min-height 44px,
// and the category name shrinkable so the row cannot collide
// at 360px. Synthetic only, no customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css').replace(/\/\*[\s\S]*?\*\//g, '');
const block = (sel) => {
  const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}'));
  assert.ok(m, sel + ' block exists');
  return m[1];
};

test('input floor: 16px font token and 44px min-height', () => {
  const b = block('.expense-budget-editor-input');
  assert.match(b, /font-size:\s*var\(--text-md\)/);
  assert.match(b, /min-height:\s*44px/);
  assert.doesNotMatch(b, /font-size:\s*var\(--text-sm\)/);
  assert.doesNotMatch(b, /min-height:\s*36px/);
  // --text-md is the 16px token (iPhone no-zoom floor).
  assert.match(tokens, /--text-md:\s*16px/);
});

test('row: category name can shrink and wrap at 360px', () => {
  const name = block('.expense-budget-editor-name');
  assert.match(name, /min-width:\s*0/);
  const row = block('.expense-budget-editor-row');
  // Row already carries overflow-wrap: anywhere, which the
  // name inherits; min-width: 0 lets it shrink and wrap.
  assert.match(row, /overflow-wrap:\s*anywhere/);
  assert.match(row, /display:\s*flex/);
  assert.match(row, /justify-content:\s*space-between/);
});
