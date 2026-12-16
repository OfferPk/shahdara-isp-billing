// CSS Phase 4 G45c — components inline. The monthly-review panels
// (exit reasons, satisfaction, churn, dispute letters, pre-close
// sweep, balance roll-forward) carried the same note/subhead inline
// styles in JS; they now ride ds-note-text / ds-subhead classes in
// components.css with identical values. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = ['exit-reasons.js', 'satisfaction.js', 'churn-summary.js',
  'dispute-letters.js', 'preclose-sweep.js', 'balance-rollforward.js'];

test('G45c: monthly-review modules carry no inline styles', () => {
  for (const f of FILES) {
    assert.ok(!read(f).includes('style="'), `${f} inline styles migrated to classes`);
  }
});

test('G45c: note and subhead classes are used across the panels', () => {
  const all = FILES.map(read).join('\n');
  assert.equal((all.match(/class="ds-note-text"/g) || []).length, 30);
  assert.equal((all.match(/class="ds-subhead"/g) || []).length, 10);
  assert.ok(all.includes('class="ds-note-text ds-note-text--prewrap"'));
  assert.ok(all.includes('class="ds-note-text ds-note-text--title"'));
  assert.equal((all.match(/class="ds-subhead ds-subhead--roomy"/g) || []).length, 2);
});

test('G45c: class values match the inline declarations they replace', () => {
  const css = strip(read('components.css'));
  // G13ae: ds-note-text also break-word now; size value unchanged.
  assert.ok(css.includes('.ds-note-text { font-size: var(--text-xs); overflow-wrap: break-word; }'));
  // G13o1: prewrap note also gains overflow-wrap anywhere (clip67).
  assert.ok(css.includes('.ds-note-text--prewrap { white-space: pre-wrap; overflow-wrap: anywhere; }'));
  // G13ci: ds-note-text--title also break-word now; values unchanged.
  assert.ok(css.includes('.ds-note-text--title { margin: var(--space-2) 0 2px; overflow-wrap: break-word; }'));
  // G13ae: ds-subhead also break-word now; size/margin unchanged.
  assert.ok(css.includes('.ds-subhead { font-size: 13px; margin: var(--space-2) 0 var(--space-1); overflow-wrap: break-word; }'));
  assert.ok(css.includes('.ds-subhead--roomy { margin-top: var(--space-2-5); }'));
});

test('G45c: tokens used are defined', () => {
  const tokens = strip(read('tokens.css'));
  for (const t of ['--text-xs', '--space-1', '--space-2', '--space-2-5']) {
    assert.ok(new RegExp(t + '\\s*:').test(tokens), `${t} defined`);
  }
});

test('G45c: components.css stays hex-free', () => {
  const distinct = new Set(strip(read('components.css')).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
