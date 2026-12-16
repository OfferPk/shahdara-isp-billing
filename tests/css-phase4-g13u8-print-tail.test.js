// CSS Phase 4 G13u8 — print tail (dashboard.css only).
// The G15a ink reset covered the statement, invoice, audit and
// register flows, but a plain dashboard print and the briefing
// slip still resolved dark-theme tokens on paper: near-white card
// text once the browser drops the dark backgrounds, and black
// slip text on the dark surface the slip forces with exact colour
// adjustment. The dashboard print block now resets the flipped
// tokens this sheet consumes to their light values on the
// dashboard section, print only, riding the fixed neutral and
// brand scale tokens so the sheet keeps its zero-hex census.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = root('dashboard.css');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function printBlock() {
  const start = bare.indexOf('@media print');
  assert.ok(start > -1, 'dashboard print block exists');
  assert.equal(bare.indexOf('@media print', start + 1), -1, 'exactly one dashboard print block');
  let depth = 0;
  for (let i = bare.indexOf('{', start); i < bare.length; i++) {
    if (bare[i] === '{') depth++;
    if (bare[i] === '}' && --depth === 0) return bare.slice(start, i + 1);
  }
  throw new Error('unbalanced print block');
}
const print = printBlock();

test('G13u8-1: print resets the flipped ink and surface tokens on the dashboard section', () => {
  const m = print.match(/#billingDashboard\s*\{([^}]*)\}/);
  assert.ok(m, 'dashboard print token reset exists');
  for (const decl of [
    '--ink: var(--color-neutral-900);',
    '--muted: var(--color-neutral-500);',
    '--line: var(--color-neutral-200);',
    '--surface: var(--color-neutral-0);',
    '--surface-soft: var(--color-neutral-50);',
    '--dk-bg: var(--color-neutral-0);',
    '--dk-surface: var(--color-neutral-50);',
    '--dk-line: var(--color-neutral-200);',
    '--dk-ink: var(--color-neutral-900);',
    '--dk-accent: var(--color-brand-600);',
    '--ds-card: var(--color-neutral-0);',
    'color: var(--color-neutral-900);',
  ]) {
    assert.ok(m[1].includes(decl), `reset includes ${decl}`);
  }
});

test('G13u8-2: slip title, signature and brand name print in ink and brand steps', () => {
  assert.match(print, /#billingDashboard \.briefing-slip-title,\s*#billingDashboard \.briefing-signature\s*\{\s*color: var\(--color-neutral-900\);\s*overflow-wrap: anywhere;\s*\}/); // G13y3: print slip prose wraps
  assert.match(print, /#billingDashboard \.briefing-brand-name\s*\{\s*color: var\(--color-brand-600\);\s*overflow-wrap: anywhere;\s*\}/); // G13y9: print brand name wraps
});

test('G13u8-3: the reset stays inside print — screen rules keep the flipping tokens', () => {
  const screen = bare.replace(print, '');
  assert.ok(!screen.includes('--ink: var(--color-neutral-900)'), 'no screen ink reset');
  assert.match(screen, /\[data-theme="dark"\] \.briefing-slip\s*\{[^}]*background: var\(--dk-surface\);/);
  assert.match(screen, /\.briefing-slip\s*\{[^}]*background: var\(--surface\);/);
});

test('G13u8-4: no new hex and no new important flag in the print tail', () => {
  const hexes = new Set((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).map((h) => h.toLowerCase()));
  assert.equal(hexes.size, 0, 'dashboard hex census stays zero');
  assert.equal((bare.match(/!important/g) || []).length, 19, 'important census unchanged');
});

test('G13u8-5: receipt and statement flows gain no selector from this sheet', () => {
  for (const flow of ['printing-receipt', 'printing-statement', 'printing-batch', 'printing-reminder']) {
    const hits = print.split(flow).length - 1;
    assert.equal(hits, 1, `${flow} appears only in the blanket guard`);
  }
  assert.ok(!print.includes('#receiptPrintArea'), 'receipt area untouched');
});
