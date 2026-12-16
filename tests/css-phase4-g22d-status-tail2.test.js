// CSS Phase 4 G22d (4e-1): status tail migration slice 2.
// - Payment-row badge cluster migrated onto .ds-status variants via
//   grouped selectors at the definition site (top of components.css):
//   paid = wallet-ledger verified / advance / split / free-connection /
//   prepaid; baqaya = suspension-shield / star-timely / loyalty /
//   same-name; overdue = wallet-ledger pending / void; waada =
//   mac-oui; neutral base = channel-lock / archived.
// - Legacy colour rules are gone; bordered badges keep only their
//   border locally, re-pointed to the ds border tokens (geometry
//   preserved, sla-badge precedent from G22b).
// - Solid white-text pairings (advance/free/void/wallet-pending) are
//   retired: soft ds backgrounds carry dark values in tokens.css, so
//   these badges now follow the theme like the G22b slice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'components.css'), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (s) => bare.split(s).length - 1;

test('G22d slice-2 classes ride the ds-status base geometry', () => {
  for (const sel of [
    '.wallet-ledger-badge', '.void-badge', '.channel-lock-note',
    '.advance-badge', '.archived-badge', '.split-badge',
    '.free-connection-badge', '.prepaid-until-badge',
    '.suspension-shield-badge', '.star-timely-payer-badge',
    '.mac-oui-badge', '.loyalty-badge', '.same-name-badge',
  ]) assert.ok(bare.includes(sel), `components.css missing ${sel}`);
  // Base group is the first ds-status rule; every slice-2 class is in it.
  const baseAt = bare.indexOf('.ds-status,');
  const base = bare.slice(baseAt, bare.indexOf('{', baseAt));
  for (const sel of [
    '.wallet-ledger-badge', '.void-badge', '.channel-lock-note',
    '.advance-badge', '.archived-badge', '.split-badge',
    '.free-connection-badge', '.prepaid-until-badge',
    '.suspension-shield-badge', '.star-timely-payer-badge',
    '.mac-oui-badge', '.loyalty-badge', '.same-name-badge',
  ]) assert.ok(base.includes(sel), `ds-status base group missing ${sel}`);
});

test('G22d variants: paid/baqaya/overdue/waada mapping', () => {
  assert.ok(bare.includes('.ds-status--paid, .ticket-status-resolved, .wallet-ledger-badge.verified,'));
  assert.ok(bare.includes('.advance-badge, .split-badge, .free-connection-badge, .prepaid-until-badge'));
  assert.ok(bare.includes('.suspension-shield-badge, .star-timely-payer-badge, .loyalty-badge, .same-name-badge'));
  assert.ok(bare.includes('.ds-status--overdue, .wallet-ledger-badge.pending, .void-badge'));
  assert.ok(bare.includes('.ds-status--waada, .ticket-status-progress, .mac-oui-badge'));
});

test('G22d legacy colour rules deleted, borders kept locally', () => {
  // No legacy solid pairings remain for the migrated badges.
  for (const gone of [
    '.wallet-ledger-badge.verified { background: var(--green)',
    '.wallet-ledger-badge.pending { background: var(--color-overdue)',
    '.void-badge { border-radius',
    '.advance-badge { border-radius',
    '.free-connection-badge { border-radius',
  ]) assert.ok(!bare.includes(gone), `legacy rule still present: ${gone}`);
  // Bordered badges keep exactly their border, ds border tokens.
  // G13y1: the 1px width rides var(--border-width) (exactly 1px);
  // the colour tokens are unchanged.
  for (const kept of [
    '.channel-lock-note { border: var(--border-width) solid var(--line); }',
    '.archived-badge { border: var(--border-width) solid var(--line); }',
    '.split-badge { border: var(--border-width) solid var(--ds-success-border); }',
    '.prepaid-until-badge { border: var(--border-width) solid var(--ds-success-border); }',
    '.suspension-shield-badge { border: var(--border-width) solid var(--ds-warning-border); }',
    '.star-timely-payer-badge { border: var(--border-width) solid var(--ds-warning-border); }',
    '.mac-oui-badge { border: var(--border-width) solid var(--color-info); }',
    '.loyalty-badge { border: var(--border-width) solid var(--ds-warning-border); }',
    '.same-name-badge { border: var(--border-width) solid var(--ds-warning-border); }',
  ]) assert.ok(bare.includes(kept), `border rule missing: ${kept}`);
  // Each migrated class appears only in grouped selectors + its border
  // rule (borderless ones only in the two groups), plus the G31d
  // forced-colors/prefers-contrast family edges at EOF (+2 each).
  assert.equal(count('.void-badge'), 4);
  assert.equal(count('.advance-badge'), 4);
  assert.equal(count('.free-connection-badge'), 4);
  assert.equal(count('.archived-badge'), 4);
  assert.equal(count('.loyalty-badge'), 5);
});

test('G22d no new hex in the migrated rules', () => {
  const at = bare.indexOf('.ds-status,');
  const block = bare.slice(at, bare.indexOf('.ds-status svg', at));
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(block),
    'ds-status grouped rules must stay token-only');
});
