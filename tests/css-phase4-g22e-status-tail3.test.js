// CSS Phase 4 G22e (4e-1): status tail migration slice 3.
// - Shop-aging (+ remind pill), month-end wizard status, sla-vip and
//   register-advance badges migrated onto .ds-status variants via
//   grouped selectors at the definition site (top of components.css):
//   paid = shop-aging-remind-pill / wizard --pass / register-advance;
//   baqaya = shop-aging-badge / wizard --warn; overdue =
//   shop-aging-badge--red; waada = sla-vip; neutral base =
//   month-end-wizard-status.
// - Legacy colour rules are gone; bordered badges keep only their
//   border locally, re-pointed to the ds border tokens (geometry
//   preserved, sla-badge precedent from G22b).
// - The legacy text tokens these badges used had no dark value, so
//   red/green text sat deep on dark surfaces and the solid sla-vip
//   pairing showed dark text on blue in dark theme; soft ds variants
//   carry dark values in tokens.css and follow the theme.
// - Morning-pill is a KPI card, not a badge: geometry untouched, only
//   its value/dot status colours re-point to the ds tokens.
// - Not migrated: roster-pill / backup-health-badge (buttons with
//   pressed/hover states) and mohalla-status (dot + text, deliberate
//   band token) — geometry must not migrate onto the badge base.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'components.css'), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (s) => bare.split(s).length - 1;

test('G22e slice-3 classes ride the ds-status base geometry', () => {
  const baseAt = bare.indexOf('.ds-status,');
  const base = bare.slice(baseAt, bare.indexOf('{', baseAt));
  for (const sel of [
    '.shop-aging-badge', '.shop-aging-remind-pill',
    '.month-end-wizard-status', '.sla-vip-badge',
    '.register-advance-badge',
  ]) assert.ok(base.includes(sel), `ds-status base group missing ${sel}`);
});

test('G22e variants: paid/baqaya/overdue/waada mapping', () => {
  assert.ok(bare.includes('.shop-aging-remind-pill, .month-end-wizard-status--pass,'));
  assert.ok(bare.includes('.register-advance-badge { background: var(--ds-success-bg); color: var(--ds-success); }'));
  assert.ok(bare.includes('.shop-aging-badge, .month-end-wizard-status--warn { background: var(--ds-warning-bg); color: var(--ds-warning); }'));
  assert.ok(bare.includes('.shop-aging-badge--red { background: var(--ds-danger-bg); color: var(--ds-danger); }'));
  assert.ok(bare.includes('.sla-vip-badge { background: var(--color-info-bg); color: var(--color-info-strong); }'));
});

test('G22e legacy colour rules deleted, borders kept locally', () => {
  for (const gone of [
    '.shop-aging-badge { display: inline-flex',
    '.shop-aging-badge--red { color: var(--color-overdue)',
    '.month-end-wizard-status--pass { color: var(--color-paid)',
    '.month-end-wizard-status--warn { color: var(--amber)',
    '.sla-vip-badge { background: var(--color-info); color: var(--surface); }',
    '.register-advance-badge { display: inline-block',
  ]) assert.ok(!bare.includes(gone), `legacy rule still present: ${gone}`);
  // G13w6: these local borders ride var(--border-width)
  // (exactly 1px); the kept-locally intent is unchanged.
  for (const kept of [
    '.shop-aging-badge { border: var(--border-width) solid var(--ds-warning-border); overflow-wrap: break-word; }',
    '.shop-aging-badge--red { border-color: var(--ds-danger-border); }',
    '.shop-aging-remind-pill { color: var(--ds-success); border: var(--border-width) solid var(--ds-success-border); text-decoration: none; }',
    '.month-end-wizard-status { border: var(--border-width) solid var(--line); }',
    '.month-end-wizard-status--pass { border-color: var(--ds-success-border); }',
    '.month-end-wizard-status--warn { border-color: var(--ds-warning-border); }',
    '.register-advance-badge { margin-inline-start: 6px; vertical-align: middle; }',
  ]) assert.ok(bare.includes(kept), `local rule missing: ${kept}`);
  // Borderless sla-vip appears only in the two grouped selectors,
  // plus the G31d forced-colors/prefers-contrast edges (+2 each).
  assert.equal(count('.sla-vip-badge'), 4);
  assert.equal(count('.register-advance-badge'), 5);
});

test('G22e morning-pill colours re-pointed, geometry untouched', () => {
  for (const kept of [
    '.morning-pill.pill-safe .morning-pill-value { color: var(--ds-success); }',
    '.morning-pill.pill-due .morning-pill-value { color: var(--ds-warning); }',
    '.morning-pill.pill-never .morning-pill-value { color: var(--ds-danger); }',
    '.morning-pill.pill-safe .backup-status-dot { background: var(--ds-success); }',
    '.morning-pill.pill-due .backup-status-dot { background: var(--ds-warning); }',
  ]) assert.ok(bare.includes(kept), `morning-pill rule missing: ${kept}`);
  const at = bare.indexOf('.ds-status,');
  const block = bare.slice(at, bare.indexOf('.ds-status svg', at));
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(block),
    'ds-status grouped rules must stay token-only');
});
