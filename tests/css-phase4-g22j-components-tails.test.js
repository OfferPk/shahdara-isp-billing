// CSS Phase 4 G22j: components tails.
// - G24 tail: #quickCollectUptimeLine (.qc-uptime-line) is an
//   aria-live region; its :empty rule was display:none, which drops
//   an empty region from the accessibility tree so screen readers
//   can miss the first inserted text. It now uses the G24 sr-only
//   clip: no visual box while empty, region stays announceable.
// - commission-badge (G22e tail) migrated onto the .ds-status
//   neutral base via the grouped selector at the definition site;
//   only its border + inline alignment stay local.
// - Disabled-state zoo (components census): field-mode action and
//   loose-chip disabled at opacity .55, prelock send at .65 — now
//   one shared rule at .55 + default cursor, geometry untouched.
//   .qc-late-fee-waiver-row.is-disabled is a row, not a control:
//   muted + not-allowed stays local by design (pinned below).
// Tail: roster-pill / backup-health-badge (buttons) and
// mohalla-status stay unmigrated per G22e; styles/nav/dashboard
// status + disabled lanes are later groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'components.css'), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (s) => bare.split(s).length - 1;

test('G22j qc-uptime-line empty live region uses sr-only clip, not display:none', () => {
  const at = bare.indexOf('.qc-uptime-line:empty');
  assert.ok(at >= 0, 'qc-uptime-line:empty rule missing');
  const rule = bare.slice(at, bare.indexOf('}', at));
  assert.ok(!rule.includes('display: none'), 'live region must not be display:none while empty');
  for (const decl of ['position: absolute', 'width: 1px', 'height: 1px',
    'overflow: hidden', 'clip: rect(0, 0, 0, 0)', 'white-space: nowrap'])
    assert.ok(rule.includes(decl), `sr-only clip missing ${decl}`);
});

test('G22j commission-badge rides the ds-status neutral base', () => {
  const baseAt = bare.indexOf('.ds-status,');
  const base = bare.slice(baseAt, bare.indexOf('{', baseAt));
  assert.ok(base.includes('.commission-badge'), 'ds-status base group missing .commission-badge');
  // Local rule keeps only border + alignment; legacy geometry/colour gone.
  // Twice: end of the ds-status base group + the local border rule.
  assert.equal(count('.commission-badge {'), 2);
  const at = bare.lastIndexOf('.commission-badge {');
  const rule = bare.slice(at, bare.indexOf('}', at));
  // G13w6: border rides var(--border-width), exactly 1px.
  assert.ok(rule.includes('border: var(--border-width) solid var(--line)'));
  assert.ok(!rule.includes('font-size'), 'legacy 11px font must not return');
  assert.ok(!rule.includes('padding'), 'legacy padding must not return');
});

test('G22j disabled controls share one rule; no stray opacity values', () => {
  assert.equal(count('opacity: .55'), 1, 'shared disabled opacity appears once');
  // .65 survives only on non-disabled dimming (archived/done cards).
  assert.ok(!bare.includes('prelock-send-btn[disabled] { opacity: 0.65'), 'prelock .65 unified away');
  const at = bare.indexOf('.field-mode-action-btn:disabled');
  assert.ok(at >= 0);
  const group = bare.slice(at, bare.indexOf('{', at));
  for (const sel of ['.field-mode-loose-chip:disabled',
    '.prelock-row .prelock-send-btn[disabled]'])
    assert.ok(group.includes(sel), `shared disabled group missing ${sel}`);
  const rule = bare.slice(at, bare.indexOf('}', at));
  assert.ok(rule.includes('cursor: default'));
});

test('G22j qc late-fee waiver row disabled state stays local by design', () => {
  const at = bare.indexOf('.qc-late-fee-waiver-row.is-disabled');
  assert.ok(at >= 0);
  const rule = bare.slice(at, bare.indexOf('}', at));
  assert.ok(rule.includes('color: var(--muted)'));
  assert.ok(rule.includes('cursor: not-allowed'));
});
