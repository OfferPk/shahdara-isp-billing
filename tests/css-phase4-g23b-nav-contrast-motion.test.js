// CSS Phase 4 G23b: nav contrast + motion leftovers (30-1, 4d-2 nav
// part, 36-5 nav part, 4l-1 nav part, 35-5, 4d-4, 4v-1/2/3 nav part).
// Nav lane only: the in-app Wazeh rang settings toggle and the other
// lanes' pulse/duration tails are documented in the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nav = readFileSync(join(root, 'nav.css'), 'utf8');
const tokens = readFileSync(join(root, 'tokens.css'), 'utf8');
const rule = (sel) => {
  const m = nav.match(new RegExp(`^\\${sel} \\{([^}]*)\\}`, 'm'));
  assert.ok(m, `${sel} rule exists`);
  return m[1];
};

test('G23b 36-5: pass/fail text uses defined ds tokens with dark values', () => {
  assert.match(rule('.text-pass.text-pass.text-pass'), /color: var\(--ds-success\);/);
  assert.match(rule('.text-fail.text-fail.text-fail'), /color: var\(--ds-danger\);/);
  assert.match(rule('.status-pass'), /background: var\(--ds-success-bg\);/);
  assert.match(rule('.status-pass'), /color: var\(--ds-success\);/);
  assert.match(rule('.status-fail'), /background: var\(--ds-danger-bg\);/);
  assert.match(rule('.status-fail'), /color: var\(--ds-danger\);/);
  // Tokens are defined in both themes, so dark follows automatically.
  assert.ok((tokens.match(/--ds-success:/g) || []).length >= 2);
  assert.ok((tokens.match(/--ds-danger:/g) || []).length >= 2);
});

test('G23b 30-1/4d-2: forced-colors and prefers-contrast nav blocks', () => {
  const fc = nav.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}\n/);
  assert.ok(fc, 'forced-colors block exists');
  for (const sel of ['button[aria-current="page"]', '.palette-item.is-selected',
    '.queue-filter-btn.is-active', '.wizard-step-pill.is-active',
    '.route-filter-tab.is-active', '.pending-actions-tab.active',
    '.nav-slider-indicator']) {
    assert.ok(fc[1].includes(sel), `forced-colors covers ${sel}`);
  }
  assert.match(fc[1], /outline: var\(--border-width-2\) solid Highlight;/); // G14f6: 2px rides the border token
  assert.match(fc[1], /border: var\(--border-width\) solid CanvasText;/);
  assert.doesNotMatch(nav, /forced-color-adjust:\s*none/,
    'no blanket forced-color-adjust none');
  const pc = nav.match(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}\n/);
  assert.ok(pc, 'prefers-contrast block exists');
  assert.match(pc[1], /\.breadcrumb-separator \{\s*opacity: 1;/);
  assert.match(pc[1], /color: var\(--ink\);/);
});

test('G23b 4l-1: faded working info raised in nav lane', () => {
  assert.match(rule('.work-order-card.is-resolved'), /opacity: 0\.85;/);
  assert.match(rule('.conflict-card.is-resolved'), /opacity: 0\.85;/);
  assert.match(rule('.offline-sync-dismiss'), /opacity: 0\.85;/);
  assert.doesNotMatch(rule('.offline-sync-btn-outline'), /opacity:/,
    'outline button text no longer faded');
});

test('G23b 35-5/4d-4/4v-3: no always-on will-change or pulse in nav', () => {
  assert.doesNotMatch(nav, /will-change:/, 'both will-change sites removed');
  assert.doesNotMatch(rule('.health-live-dot'), /animation:/,
    'health dot still while online');
  assert.match(rule('.health-stat-card.is-offline .health-live-dot'),
    /animation: pulse-warn 2s infinite ease-in-out;/,
    'health dot pulses only offline (warning)');
  assert.doesNotMatch(nav, /syncPulse/, 'second nav pulse deleted');
  assert.match(rule('.network-status-dot.syncing'),
    /animation: pulse-warn 1\.2s ease-in-out infinite;/,
    'syncing dot reuses the one nav pulse');
  const pulses = [...nav.matchAll(/@keyframes ([\w-]*[Pp]ulse[\w-]*)/g)].map((m) => m[1]);
  assert.deepEqual(pulses, ['pulse-warn'], 'one pulse keyframe in nav lane');
});

test('G23b 4v-1/4v-2: navFadeIn defined; exact durations tokenized', () => {
  assert.match(nav, /@keyframes navFadeIn \{/);
  assert.equal((nav.match(/animation: navFadeIn var\(--motion-slow\) ease-out;/g) || []).length, 2,
    'both navFadeIn uses run on the slow token');
  assert.doesNotMatch(nav, /\b0\.15s\b/, 'no literal med duration left in nav');
  assert.doesNotMatch(nav, /\b0\.2s\b/, 'no literal slow duration left in nav');
  assert.match(tokens, /--motion-med:\s*150ms;/, 'med token is the old literal');
  assert.match(tokens, /--motion-slow:\s*200ms;/, 'slow token is the old literal');
});
