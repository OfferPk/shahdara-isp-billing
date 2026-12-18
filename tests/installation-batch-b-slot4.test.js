// Installation Batch B (Slot 4): tracker/gate one-hand CSS.
// Pins the scoped 44px close (flag only on min-height, where the
// styles.css 34px floor defeater lives), the full-width month row,
// sticky tracker submits, full-row cancel/gate actions and the
// phone-width summary/list grids. Shared 34px close rule untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('Batch B close: both modals 44px, flag only on min-height', () => {
  const m = code.match(/#installTrackerModal \.modal-close, #installGateModal \.modal-close \{([^}]*)\}/);
  assert.ok(m, 'scoped close rule exists');
  assert.ok(m[1].includes('width: 44px;') && m[1].includes('min-width: 44px;'));
  assert.ok(m[1].includes('min-height: 44px !important;'));
  assert.equal((m[1].match(/!important/g) || []).length, 1, 'only min-height is flagged');
  // Shared rule still 34px for every other modal.
  const shared = code.match(/\.close-button,[\s\S]*?\.sheet-close-btn \{([^}]*)\}/);
  assert.ok(shared && shared[1].includes('width: 34px;'));
});

test('Batch B month: label own line, input full width', () => {
  assert.ok(code.includes('#installTrackerModal .modal-body > label { display: block;'));
  assert.ok(code.includes('#installTrackerMonth { width: 100%; }'));
});

test('Batch B sticky: both tracker submits stick full-width at modal foot', () => {
  const m = code.match(/#installTrackerModal \.install-tracker-form \.daily-slip-btn \{([^}]*)\}/);
  assert.ok(m, 'sticky submit rule exists');
  assert.ok(m[1].includes('position: sticky;') && m[1].includes('bottom: 0;'));
  assert.ok(m[1].includes('width: 100%;'));
  assert.ok(m[1].includes('background: var(--modal-surface);'), 'opaque token surface over scrolling text');
  assert.ok(!/z-index/.test(m[1]), 'no z-index: components census allows only the named token site');
});

test('Batch B actions: cancel-edit and gate buttons full-row', () => {
  assert.ok(code.includes('#installRequestCancelEditBtn { width: 100%;'));
  assert.ok(code.includes('.install-gate-actions button { flex: 1; min-width: 0; }'));
});

test('Batch B grids: summary two columns and list one at phone width', () => {
  assert.ok(code.includes('.install-tracker-summary-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }'));
  assert.ok(code.includes('.install-tracker-list { grid-template-columns: minmax(0, 1fr); }'));
});
