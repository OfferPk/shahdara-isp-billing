// CSS Phase 4 G44j — dark-contrast important-flag tail, slice 5 (final).
// Census at base: 33 important declarations after G44h. Per-family
// proof against every rival leaves three demotable flags:
//  - The three .ds-chip border-colours: no sheet sets a rival chip
//    border outside the forced-colors / prefers-contrast edges in
//    components.css, which now take their intended colour; the
//    chip carries no border width/style in normal themes.
// Everything else stays load-bearing and pinned: heading/label/
// card/button sweeps + hover restorations (later-sheet rivals),
// service-choice-not-set + customer-card-open-hint (flagged sweep
// rivals), btn-neon-glass (the primary-button dark rule's :is()
// carries an ID argument, outranking the neon rule at normal
// tier — probe-caught), WhatsApp + text-danger + business-health-next-step +
// QC success pills (important-tier light rules), ds-chip
// background/colour (components aria-pressed rival, later sheet,
// equal specificity), tx-method (payments-list dark twin).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const declCount = (rel) => strip(read(rel)).split('!important').length - 1;
const dark = strip(read('dark-contrast.css'));
const ruleBody = (css, sel) => {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, `rule ${sel} exists`);
  return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
};

test('G44j: dark-contrast important census drops to the load-bearing remainder', () => {
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch +3 load-bearing */);
});

test('G44j: neon-glass flag stays (primary :is() ID rival)', () => {
  assert.ok(dark.includes('[data-theme="dark"] .btn-neon-glass { color: var(--dk-ink) !important; }'));
  assert.ok(dark.includes(':is(.primary-button, #srPrimaryAction, .skip-link)'));
});

test('G44j: ds-chip borders demoted, background/colour flags stay', () => {
  for (const sel of [':is(.ds-chip--paid, .ds-chip--success)',
    '.ds-chip--overdue', '.ds-chip--info']) {
    const body = ruleBody(dark, `[data-theme="dark"] ${sel}`);
    assert.ok(/border-color: [^;]+;/.test(body), `${sel} keeps border colour`);
    assert.ok(!/border-color: [^;]*!important/.test(body), `${sel} border demoted`);
    assert.ok(body.includes('background:') && body.includes('!important'),
      `${sel} background flag stays (aria-pressed rival)`);
  }
  const comp = strip(read('components.css'));
  assert.ok(comp.includes('.ds-chip[aria-pressed="true"] { background: var(--ds-brand); color: var(--white); }'));
  assert.ok(comp.includes('border: var(--border-width) solid CanvasText;')); // G13z9: width rides exact token
});

test('G44j: important-tier light rivals stay flagged in dark', () => {
  const styles = strip(read('styles.css'));
  // G42d8 demoted the WhatsApp light rule (tripled class); the
  // flagged dark rule below is what governs dark mode.
  assert.ok(!ruleBody(styles, '.whatsapp-button.whatsapp-button.whatsapp-button').includes('!important'));
  // G42b8 demoted the sow pill background flag: its ID selector
  // (1,3,0) still outranks the tint and dark rivals (probe-identical).
  assert.ok(styles.includes('.sow-still-owes { background: var(--color-neutral-0);'));
  assert.ok(dark.includes('background: var(--roster-kist-active) !important;'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .text-danger').includes('!important'));
  assert.ok(dark.includes('.business-health-next-step { color: var(--dk-accent) !important; }'));
});

test('G44j: sweep and twin-rival flags stay load-bearing', () => {
  assert.ok(dark.includes('color: var(--dk-ink) !important;')); // heading sweep
  assert.ok(dark.includes('color: var(--dk-muted) !important;')); // label/muted sweeps
  assert.ok(dark.includes('background: var(--dk-surface) !important;')); // card sweep
  assert.ok(dark.includes('background: var(--dk-surface-2) !important;')); // button sweep
  assert.ok(dark.includes('.service-choice-not-set { background: var(--dk-surface-2); color: var(--dk-muted) !important;'));
  assert.ok(dark.includes('[data-theme="dark"] .customer-card-open-hint { color: var(--dk-accent) !important; }'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] :is(.tx-method-cash, .tx-method-easypaisa)')
    .includes('!important'));
  const payments = strip(read('payments-list.css'));
  assert.ok(payments.includes('[data-theme="dark"] .tx-method-chip'));
});
