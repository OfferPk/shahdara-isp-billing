// CSS Phase 4 G43e — components dark tail 2. Eight rules paired a
// flipping surface/pending background with the non-flipping overdue
// text token, so dark red text sat on dark surfaces; dark twins ride
// the flipping ds-danger text (the ds-chip--overdue precedent in
// dark-contrast.css) and light is untouched. The solid
// success/whatsapp buttons took --surface text, which flips dark and
// put dark text on solid green in dark mode; they now take --white,
// identical in light. Green pairings keep --surface because --green
// flips lighter in dark. No new hex; components.css stays hex-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
const ruleFor = (sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(esc + ' \\{[^}]*\\}').exec(code)?.[0] || '';
};

test('G43e: overdue text on flipping surfaces gets a dark twin', () => {
  assert.ok(code.includes('[data-theme="dark"] :is(.ds-btn--danger, .ticket-priority-urgent, .reassign-channel, .void-payment, .bci-chip-error, .manual-baqaya-status-pending, .manual-baqaya-badge, .additional-pending-warning) {\n  color: var(--ds-danger);\n}'), 'overdue dark twin');
  assert.ok(code.includes('[data-theme="dark"] :is(.ds-btn--danger, .ticket-priority-urgent) {\n  border-color: var(--ds-danger);\n}'), 'overdue border twin');
});

test('G43e: light pairings are untouched', () => {
  for (const sel of ['.ds-btn--danger', '.ticket-priority-urgent', '.reassign-channel', '.void-payment', '.bci-chip-error', '.manual-baqaya-status-pending', '.manual-baqaya-badge', '.additional-pending-warning']) {
    assert.ok(ruleFor(sel).includes('color: var(--color-overdue)'), sel + ' light overdue text kept');
  }
});

test('G43e: solid success/whatsapp buttons take white text', () => {
  for (const sel of ['.ds-btn--success', '.ds-btn--whatsapp', '.shift-weekday-pill.is-on']) {
    const rule = ruleFor(sel);
    assert.ok(rule.includes('color: var(--white)'), sel + ' white text');
    assert.ok(!rule.includes('color: var(--surface)'), sel + ' no flipping surface text');
  }
});

test('G43e: green pairings keep surface text (green flips lighter)', () => {
  assert.ok(ruleFor('.ds-btn--primary').includes('color: var(--surface)'), 'primary keeps surface text');
  assert.ok(ruleFor('.expense-source-chip.is-active').includes('color: var(--color-neutral-0)'), 'expense chip white kept');
});

test('G43e: no hex in components.css', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'hex-free');
});
