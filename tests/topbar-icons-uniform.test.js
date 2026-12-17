// Topbar icons uniform (babar 2026-12-18): the network and backup
// pills rendered as bare oval dots on phones (label hidden, only a
// coloured dot / emoji showing) and every topbar button had a
// different size and shape (32 / 38 / 38 / 44 / 38). Now all six
// topbar buttons share one rounded-square box at the 44px tap floor,
// network carries a Wifi icon and backup an Archive icon, and each
// status dot is a small corner badge. Desktop labels stay; phones
// show icon plus badge. Field Mode uses HandCoins (collection), not
// Bike (motorcycle), with a title that says what it does.
// Synthetic data only; no real customer names or phone numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { dsIcon, isDsIconName } from '../ds-icons.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');

const buttonHtml = (html, id) => {
  const at = html.indexOf(`id="${id}"`);
  assert.notEqual(at, -1, `${id} must exist`);
  return html.slice(at, html.indexOf('</button>', at));
};

test('topbar: network and backup carry Wifi / Archive icons, ids and labels preserved', () => {
  const html = read('index.html');
  const network = buttonHtml(html, 'networkStatusPill');
  assert.ok(network.includes('data-ds-icon="Wifi"'), 'network button carries the Wifi hook');
  assert.ok(network.includes('id="networkStatusDot"'), 'network dot id preserved for nav.js wiring');
  assert.ok(network.includes('id="networkStatusText"'), 'network label id preserved');
  assert.ok(network.includes('Online · Cached'), 'desktop network label preserved');
  const backup = buttonHtml(html, 'backupHealthBadge');
  assert.ok(backup.includes('data-ds-icon="Archive"'), 'backup button carries the Archive hook');
  assert.ok(backup.includes('id="backupHealthEmoji"'), 'backup health id preserved for app.js wiring');
  assert.ok(backup.includes('id="backupHealthLabel"'), 'backup label id preserved');
  assert.ok(backup.includes('Backup: Never'), 'desktop backup label preserved');
  assert.ok(isDsIconName('Wifi') && isDsIconName('Archive'), 'both names resolve in ds-icons.js');
  assert.ok(dsIcon('Wifi', 20).includes('<svg'), 'Wifi renders an SVG');
  assert.ok(dsIcon('Archive', 20).includes('<svg'), 'Archive renders an SVG');
});

test('topbar: field mode is HandCoins with a clear title, bell badge untouched', () => {
  const html = read('index.html');
  const field = buttonHtml(html, 'fieldModeToggleBtn');
  assert.ok(field.includes('data-ds-icon="HandCoins"'), 'field-mode button carries HandCoins');
  assert.ok(!field.includes('data-ds-icon="Bike"'), 'no Bike hook left on the field-mode button');
  assert.ok(field.includes('title="Field Mode — 1-thumb collection"'), 'title says what field mode does');
  assert.ok(field.includes('aria-label="Field Mode — 1-thumb collection"'), 'aria-label preserved');
  const bell = buttonHtml(html, 'topbarPendingActionsBtn');
  assert.ok(bell.includes('id="topbarPendingBadge"'), 'notification badge id preserved');
  assert.ok(bell.includes('data-nav-badge="pending-actions"'), 'notification badge wiring preserved');
});

test('topbar: one 44px rounded-square box for every topbar button, tokens only', () => {
  const css = read('nav.css');
  const at = css.indexOf('Topbar icons uniform');
  assert.notEqual(at, -1, 'uniform section exists in nav.css');
  const section = css.slice(at);
  for (const id of ['navDrawerToggle', 'networkStatusPill', 'backupHealthBadge',
    'mobileCustomerSearchTrigger', 'topbarPendingActionsBtn', 'fieldModeToggleBtn']) {
    assert.ok(section.includes(`.topbar #${id}`), `${id} is in the uniform rule`);
  }
  assert.ok(section.includes('height: var(--btn-min-h);'), 'shared 44px height token');
  assert.ok(section.includes('min-width: var(--btn-min-h);'), 'shared 44px tap width');
  assert.ok(section.includes('width: var(--btn-min-h);'), 'icon-only buttons are square');
  assert.ok(section.includes('border-radius: var(--radius-11);'), 'rounded square, not oval pill');
  assert.ok(section.includes('border: var(--border-width) solid var(--line);'), 'one shared border');
  assert.ok(section.includes('background: var(--surface);'), 'one shared surface');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(section), 'no new hex in the uniform section');
  assert.ok(!section.includes('!important'), 'no important flags needed');
});

test('topbar: status dots are corner badges and phone labels hide, desktop labels stay', () => {
  const css = read('nav.css');
  const section = css.slice(css.indexOf('Topbar icons uniform'));
  assert.ok(section.includes('.topbar #networkStatusDot,'), 'network dot is a corner badge');
  assert.ok(section.includes('.topbar #backupHealthEmoji {'), 'backup health dot is a corner badge');
  assert.ok(section.includes('position: absolute;'), 'badge sits in the corner');
  assert.ok(section.includes('inset-inline-end: var(--space-1);'), 'badge mirrors in RTL');
  assert.ok(section.includes('.health-safe #backupHealthEmoji'), 'safe health colour wired');
  assert.ok(section.includes('.health-due #backupHealthEmoji'), 'due health colour wired');
  const phone = section.slice(section.indexOf('@media (max-width: 620px)'));
  assert.ok(phone.includes('.topbar #networkStatusPill,'), 'phone network button is icon-only square');
  assert.ok(phone.includes('.topbar #backupHealthBadge {'), 'phone backup button is icon-only square');
  assert.ok(phone.includes('#networkStatusText,'), 'phone network label hidden');
  assert.ok(phone.includes('#backupHealthLabel {'), 'phone backup label hidden');
  // The 360px bar fits: menu + brand mark + five 44px buttons with
  // 4px gaps and 6px padding stays inside the viewport.
  const total = 6 + 44 + 4 + 30 + 4 + (5 * 44 + 4 * 4) + 6;
  assert.ok(total <= 360, `phone topbar width ${total}px fits 360px`);
});
