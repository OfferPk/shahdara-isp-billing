// CSS Phase 4 G45k — components inline 4. The last static inline
// styles in the neighbouring panels (voice listening note, saved
// filter chip pair, route-load id, operator-mode actions, collect
// setup done button, advance empty note) now ride ds-* classes in
// components.css. Dynamic width/colour inline styles and print
// documents stay inline by design. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = ['voice-payment.js', 'saved-search-filters.js',
  'route-balancing.js', 'operator-modes.js', 'collect-setup.js',
  'advance-allocation.js'];

test('G45k: migrated modules carry no inline styles left', () => {
  for (const f of FILES) {
    assert.ok(!read(f).includes('style="'), `${f} inline-free`);
    assert.ok(!read(f).includes("style='"), `${f} inline-free single-quote`);
  }
});

test('G45k: voice note, chip pair and route id ride classes', () => {
  assert.ok(read('voice-payment.js').includes('<span class="voice-note ds-flush">'));
  assert.ok(read('saved-search-filters.js').includes('<span class="ds-chip-pair">'));
  assert.ok(read('route-balancing.js').includes('<span class="ds-muted-text">'));
});

test('G45k: operator actions, done button and advance note ride classes', () => {
  assert.ok(read('operator-modes.js').includes('<div class="ds-action-row">'));
  assert.ok(read('collect-setup.js').includes(
    'id="collectSetupDoneBtn" class="primary-button cs-apply ds-done-btn"'));
  assert.ok(read('advance-allocation.js').includes(
    '<p class="ds-note-text ds-note-text--md">No advances recorded yet.</p>'));
});

test('G45k: dynamic and print inline styles stay by design', () => {
  assert.ok(read('owner-ui.js').includes('style="width:'));
  assert.ok(read('wada-dashboard.js').includes('style="background:conic-gradient('));
  assert.ok(read('info-sheet.js').includes('info-sheet-print'));
});

test('G45k: class values match inline declarations, tokens defined, hex-free', () => {
  const css = strip(read('components.css'));
  for (const rule of [
    // G13ci: ds-flush break-word, ds-done-btn anywhere now; values unchanged.
    '.ds-flush { margin: 0; overflow-wrap: break-word; }',
    // G13ce: exact rules now also carry the clip-tail overflow-wrap.
    '.ds-chip-pair { display: flex; align-items: center; gap: 2px; overflow-wrap: anywhere; }',
    // G13ca: muted text also wraps long words (clip tail 23).
    '.ds-muted-text { color: var(--muted); overflow-wrap: break-word; }',
    '.ds-action-row { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-2) 0; overflow-wrap: anywhere; }',
    '.ds-done-btn { background: var(--color-success); margin-top: var(--space-2); overflow-wrap: anywhere; }',
  ]) assert.ok(css.includes(rule), rule);
  const tokens = strip(read('tokens.css'));
  for (const t of ['--space-2', '--muted', '--color-success']) {
    assert.ok(new RegExp(t + '\\s*:').test(tokens), `${t} defined`);
  }
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
