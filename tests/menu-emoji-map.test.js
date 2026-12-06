// Menu emoji map (29th) — the left nav drawer's monochrome outline icons
// become unique colourful emojis (user spec 2026-12-06, BIG WHALE). This is
// a deliberate, user-ordered exception to the app's SVG-icon direction,
// scoped to the drawer menu + footer buttons only (prep
// ~/workspace/menu-emoji-map-prep.md, base 8ea50774). The emoji live in the
// icon span; the label span is the i18n target and is untouched, so no key
// changes and no parity re-pin. Pattern-fake counts only: badge counts are
// live data and are never asserted here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { operatorModeToggleLabel } from '../operator-modes.js';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const html = read('index.html');
const navCss = read('nav.css');

// [row key, emoji] — the user's map, in drawer order. 🗺 carries U+FE0F.
const MAPPED = [
  ['data-nav-target="home"', '🏠'],
  ['data-nav-target="customers"', '👥'],
  ['data-nav-target="transactions"', '💳'],
  ['data-nav-target="easypaisa"', '📥'],
  ['data-nav-target="bills"', '🧾'],
  ['data-nav-target="reports"', '📊'],
  ['id="navPendingActionsBtn"', '⏳'],
  ['data-nav-target="analytics"', '🗺️'],
  ['data-nav-target="inventory"', '📦'],
  ['data-nav-target="expenses"', '💸'],
  ['data-nav-target="homeBudget"', '🏡'],
  ['data-nav-target="waTemplates"', '💬'],
  ['data-nav-target="assistant"', '🤖'],
];

const rowLine = (key) => {
  const line = html.split('\n').find((l) => l.includes(key));
  assert.ok(line, `no drawer row for ${key}`);
  return line;
};

const iconSpan = (line) => {
  const m = line.match(/<span class="nav-drawer-icon" aria-hidden="true">([\s\S]*?)<\/span>/);
  assert.ok(m, 'row must carry a .nav-drawer-icon span');
  return m[1];
};

for (const [key, emoji] of MAPPED) {
  test(`menu emoji: ${key} carries ${emoji}`, () => {
    const icon = iconSpan(rowLine(key));
    assert.equal(icon, emoji, `${key} icon must be exactly ${emoji}`);
    assert.ok(!icon.includes('<svg'), `${key} must not still carry an SVG`);
  });
}

test('menu emoji: zero repeats across the 15 assignments', () => {
  const all = [...MAPPED.map(([, e]) => e), '👑', '💾'];
  assert.equal(new Set(all).size, all.length, 'every emoji must be used exactly once');
});

test('menu emoji: unmapped top-level rows keep their SVG', () => {
  for (const key of ['data-nav-target="alerts"', 'data-nav-target="recovery"', 'data-nav-target="backup"', 'data-nav-target="field-tools"']) {
    const icon = iconSpan(rowLine(key));
    assert.ok(icon.includes('<svg'), `${key} must keep its SVG icon`);
  }
});

test('menu emoji: footer Backup carries the 💾 span', () => {
  const line = rowLine('id="navDrawerBackupButton"');
  assert.ok(
    line.includes('<span class="nav-drawer-icon" aria-hidden="true">💾</span>'),
    'Backup button must lead with the 💾 icon span',
  );
  assert.ok(line.includes('>Backup</button>'), 'Backup label must stay');
});

test('menu emoji: Mode label carries the 👑', () => {
  assert.equal(operatorModeToggleLabel('owner'), '👑 Mode: Owner');
  assert.equal(operatorModeToggleLabel('collector'), '👑 Mode: Collector');
});

test('menu emoji: scoped 28px rule exists and the bare rule stays 22px', () => {
  assert.ok(
    navCss.includes('.nav-drawer-list > .nav-drawer-item > button .nav-drawer-icon,'),
    'scoped rule must target top-level drawer buttons',
  );
  assert.ok(
    navCss.includes('.nav-drawer-footer-mode-row .nav-drawer-icon {'),
    'scoped rule must cover the footer row',
  );
  const at = navCss.indexOf('.nav-drawer-list > .nav-drawer-item > button .nav-drawer-icon,');
  const scoped = navCss.slice(at, at + 400);
  for (const prop of ['width: 28px;', 'height: 28px;', 'font-size: 18px;', 'line-height: 1;']) {
    assert.ok(scoped.includes(prop), `scoped rule must set ${prop}`);
  }
  // Bare rule stays 22px (fallback for the 🔧 summary + sublist rows).
  const bare = navCss.match(/\.nav-drawer-icon \{\r?\n\s*display: grid;[^}]*\}/);
  assert.ok(bare, 'bare .nav-drawer-icon rule must exist');
  assert.ok(bare[0].includes('width: 22px;'), 'bare rule must stay 22px wide');
  assert.ok(bare[0].includes('height: 22px;'), 'bare rule must stay 22px tall');
});
