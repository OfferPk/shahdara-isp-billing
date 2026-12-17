import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const js = fs.readFileSync(new URL('../dashboard-top-defaulters.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const block = (sel) => {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel + ' rule exists');
  return css.slice(i, css.indexOf('}', i));
};

test('card header is a strict 2-column flex row; name never breaks mid-word', () => {
  const top = block('.defaulter-card-top');
  assert.match(top, /display: flex/);
  assert.match(top, /justify-content: space-between/);
  assert.match(top, /align-items: flex-start/);
  assert.match(top, /gap: var\(--space-3\)/);
  const id = block('.defaulter-card-id');
  assert.match(id, /flex: 1/);
  assert.match(id, /min-width: 0/);
  assert.match(id, /word-break: normal/);
  assert.match(id, /overflow-wrap: break-word/);
  assert.doesNotMatch(id, /overflow-wrap: anywhere/);
  assert.match(block('.defaulter-card-name'), /word-break: normal/);
  assert.ok(js.includes('class="defaulter-card-name"'));
});

test('right column holds only total + overdue; breakdown is a full-width strip below', () => {
  const due = block('.defaulter-card-due');
  assert.match(due, /flex-shrink: 0/);
  assert.match(due, /text-align: right/);
  assert.match(due, /white-space: nowrap/);
  const dueStart = js.indexOf('class="defaulter-card-due"');
  const dueEnd = js.indexOf('</div>', js.indexOf('d overdue', dueStart));
  assert.ok(!js.slice(dueStart, dueEnd).includes('addpend_breakdown'), 'breakdown out of right column');
  const strip = js.indexOf('class="defaulter-card-breakdown"');
  assert.ok(strip > dueEnd, 'breakdown strip below the header row');
  assert.match(block('.defaulter-card-breakdown'), /width: 100%/);
});

test('Bill Reminder + Add amount pair on one soft-tinted row, no black borders', () => {
  assert.ok(js.includes('defaulter-card-actions defaulter-card-actions-pair'));
  const pair = js.slice(js.indexOf('defaulter-card-actions-pair'), js.indexOf('defaulter-card-actions-block'));
  assert.ok(pair.indexOf('defaulter-bill-reminder-btn') < pair.indexOf('defaulter-add-amount-btn'), 'reminder first, add amount second');
  const grid = block('.defaulter-card-actions-pair');
  assert.match(grid, /display: grid/);
  assert.match(grid, /grid-template-columns: 1fr 1fr/);
  assert.match(grid, /gap: var\(--space-2\)/);
  const reminder = block('.defaulter-card-actions-pair .defaulter-bill-reminder-btn');
  assert.match(reminder, /background: var\(--qc-purple-bg\)/);
  assert.match(reminder, /border-color: var\(--qc-purple-border\)/);
  assert.match(reminder, /color: var\(--qc-purple-text\)/);
  assert.match(reminder, /font-weight: 600/);
  const add = block('.defaulter-card-actions-pair .defaulter-add-amount-btn');
  assert.match(add, /background: var\(--surface-soft\)/);
  assert.match(add, /border-color: var\(--ds-line\)/);
  assert.match(add, /font-weight: 600/);
  assert.doesNotMatch(reminder + add, /#000/);
});

test('Temporary Block own compact row; uniform 10px radius on card actions', () => {
  assert.ok(js.includes('defaulter-card-actions defaulter-card-actions-block'));
  const blockBtn = block('.defaulter-card-actions-block .defaulter-block-btn');
  assert.match(blockBtn, /border-color: var\(--ds-line/);
  assert.match(blockBtn, /border-radius: var\(--radius-sm\)/);
  assert.match(block('.defaulter-reminder-btn,\n.defaulter-collect-btn'), /border-radius: var\(--radius-sm\)/);
});

test('manual-add accordion summary is vertically centred, no stray whitespace', () => {
  const s = block('.due-manual-add > summary.secondary-button');
  assert.match(s, /display: flex/);
  assert.match(s, /align-items: center/);
  assert.match(s, /gap: var\(--space-2\)/);
  assert.match(s, /padding: var\(--space-3\) 14px/);
  assert.match(s, /margin: 0/);
});
