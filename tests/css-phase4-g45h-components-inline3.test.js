// CSS Phase 4 G45h — components inline 3. The annual-summary KPI
// grid/table and balance-reply pre-wrap paragraph (the G45f tail),
// plus the same 12px note, 13px part-payment note, stack spacing
// and total-row inline styles across the neighbouring panels, now
// ride ds-* classes in components.css. Print documents untouched.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = ['annual-summary.js', 'balance-reply.js', 'payment-slip.js',
  'at-risk-signals.js', 'change-requests.js', 'collector-performance.js',
  'dispute-cases.js', 'disputed-balance.js', 'month-close.js',
  'save-conversations.js', 'unusual-payment-flags.js', 'winback-queue.js',
  'part-payment-rules.js', 'part-payment-receipt-note.js'];

test('G45h: migrated modules carry no inline styles left', () => {
  for (const f of FILES) {
    assert.ok(!read(f).includes('style="'), `${f} inline-free`);
    assert.ok(!read(f).includes("style='"), `${f} inline-free single-quote`);
  }
});

test('G45h: annual KPI grid, churn meta and table ride classes', () => {
  const src = read('annual-summary.js');
  assert.ok(src.includes('<div class="ds-kpi-grid">'));
  assert.ok(src.includes('<div class="ds-stat-box__meta">'));
  assert.ok(src.includes('<table class="ds-compact-table ds-compact-table--collapse">'));
  assert.ok(read('change-requests.js').includes('<table class="ds-compact-table">'));
});

test('G45h: pre-wrap drafts and note family ride ds-note-text', () => {
  for (const f of ['balance-reply.js', 'payment-slip.js']) {
    assert.ok(read(f).includes('<p class="ds-note-text ds-note-text--prewrap">'), f);
  }
  const all = FILES.map(read).join('\n');
  assert.equal((all.match(/class="ds-note-text"/g) || []).length, 20); // Batch33 rabta satar +1
  assert.equal((all.match(/class="ds-note-text ds-note-text--md"/g) || []).length, 5);
  assert.equal((all.match(/class="ds-note-text ds-note-text--prewrap"/g) || []).length, 2);
});

test('G45h: stack, tight-list and total-row classes are used', () => {
  assert.ok(read('at-risk-signals.js').includes('<div class="ds-stack-item">'));
  assert.ok(read('at-risk-signals.js').includes('<ul class="ds-tight-list">'));
  const all = FILES.map(read).join('\n');
  assert.equal((all.match(/class="ds-stack-block"/g) || []).length, 2);
  assert.ok(read('collector-performance.js').includes(`' class="ds-total-row"'`));
});

test('G45h: class values match inline declarations, tokens defined, hex-free', () => {
  const css = strip(read('components.css'));
  for (const rule of [
    // G13ci: ds-kpi-grid anywhere, stack/tight break-word now; values unchanged.
    '.ds-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); margin: var(--space-2) 0; overflow-wrap: anywhere; }',
    // G13ae: ds-stat-box__meta also break-word now; values unchanged.
    '.ds-stat-box__meta { font-size: var(--text-xs); color: var(--muted); overflow-wrap: break-word; }',
    '.table-scroll table.ds-compact-table, table.ds-compact-table { font-size: var(--text-xs); }',
    '.ds-compact-table--collapse { border-collapse: collapse; }',
    // G13k0: clip54 added overflow-wrap anywhere to this note line; size unchanged.
    '.ds-note-text--md { font-size: 13px; overflow-wrap: anywhere; }',
    '.ds-stack-item { margin-bottom: var(--space-2-5); overflow-wrap: break-word; }',
    '.ds-stack-block { margin: var(--space-2-5) 0; overflow-wrap: break-word; }',
    '.ds-tight-list { margin: var(--space-1) 0; overflow-wrap: break-word; }',
    // G13ae: ds-total-row also break-word now; weight unchanged.
    '.ds-total-row { font-weight: 700; overflow-wrap: break-word; }',
  ]) assert.ok(css.includes(rule), rule);
  const tokens = strip(read('tokens.css'));
  for (const t of ['--space-1', '--space-2', '--space-2-5', '--text-xs', '--muted']) {
    assert.ok(new RegExp(t + '\\s*:').test(tokens), `${t} defined`);
  }
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
