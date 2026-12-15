// CSS Phase 4 G45a — small inline + hex tail. The bulk duplicate
// dialog heading layout moved from inline styles in bulk-collect.js
// into a class in bulk-collect.css, and the remaining small-file hex
// (toast palette, badge blues, offline tints, WA teal, paid-name
// blue) now rides defined tokens. One offline border tint in
// dark-contrast.css has no token within a small delta and stays.
// No new hex; no hex in this comment.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = {
  'bulk-collect.css': 0, 'customer-import.css': 0, 'screen-router.css': 0,
  'ui-feedback.css': 0, 'dark-contrast.css': 1, 'payments-list.css': 0,
  'payments-inbox.css': 0,
};
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G45a: small-file distinct hex fences shrank to the migrated census', () => {
  for (const [file, fence] of Object.entries(FILES)) {
    const distinct = new Set(strip(read(file)).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
    assert.ok(distinct.size <= fence, `${file} has ${distinct.size} distinct hex, fence is ${fence}`);
  }
});

test('G45a: bulk duplicate heading carries no inline style', () => {
  const js = read('bulk-collect.js');
  assert.ok(js.includes('class="modal-heading bc-dup-heading"'));
  assert.ok(!js.includes('style="'), 'bulk-collect.js inline styles migrated to classes');
  const css = strip(read('bulk-collect.css'));
  assert.ok(css.includes('.bc-dup-heading { display: flex; justify-content: space-between; align-items: center;'));
  assert.ok(css.includes('#bulkDuplicateDialog .bc-dup-heading h2 { margin: 0; overflow-wrap: break-word; overflow-wrap: anywhere; }')); // G13f1 clip41: anywhere upgrade, fallback kept
});

test('G45a: migrated tokens are defined in tokens.css', () => {
  for (const t of ['--muted', '--dk-bg', '--dk-accent', '--dk-line', '--dk-ink', '--dk-muted',
    '--ds-warning', '--ds-warning-border', '--ds-danger', '--ds-danger-strong', '--ds-danger-border',
    '--ds-success', '--ds-strip-amber', '--ds-strip-blue', '--color-warning', '--color-warning-bg',
    '--color-danger-bg', '--color-info-bg', '--color-info-strong', '--color-success-bg',
    '--color-emerald-light', '--color-brand-dark', '--color-ink-soft', '--color-muted-soft',
    '--roster-all-active', '--roster-kist-active', '--space-2']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});

test('G45a: toast accents ride tokens, fallback is a token not a hex', () => {
  const css = strip(read('ui-feedback.css'));
  assert.ok(css.includes('--tsx-accent: var(--color-emerald-light);'));
  assert.ok(css.includes('--tsx-accent: var(--ds-strip-amber);'));
  assert.ok(css.includes('var(--tsx-accent, var(--color-emerald-light))'));
});

test('G45a: dark offline pair rides danger tokens', () => {
  const css = strip(read('dark-contrast.css'));
  // G44g demoted the service-choice-offline flags (dark selector
  // outranks every light rule); the token pair is what this guards.
  assert.ok(css.includes('background: var(--color-danger-bg); color: var(--ds-danger);'));
  assert.ok(css.includes('color: var(--color-info-strong) !important;'));
});
