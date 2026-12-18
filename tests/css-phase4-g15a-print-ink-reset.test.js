// CSS Phase 4 G15a — print ink reset (batch 38-3). The statement,
// invoice, audit and register print flows force a white modal
// background in styles.css, but dark-theme tokens and literal dark
// descendant colours still resolved light-on-white in print.
// Fix: tokens.css resets the flipped tokens to their light values
// on the four flow roots in print only; dark-contrast.css (loaded
// after styles.css) corrects the literal dark descendant colours
// in dark-theme print. styles.css untouched (dark lane active).
// Fences: no new hex in either file, receipt/batch/reminder/
// thermal flows get no selector, light-theme print unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = root('tokens.css');
const dark = root('dark-contrast.css');

function g15aBlock(css) {
  const bare = strip(css);
  const at = bare.indexOf('body.printing-statement #accountStatementModal');
  assert.ok(at > -1, 'G15a flow root exists');
  const start = bare.lastIndexOf('@media print', at);
  assert.ok(start > -1, 'inside a print block');
  let depth = 0;
  for (let i = bare.indexOf('{', start); i < bare.length; i++) {
    if (bare[i] === '{') depth++;
    if (bare[i] === '}' && --depth === 0) return bare.slice(start, i + 1);
  }
  throw new Error('unbalanced print block');
}
const tokenBlock = g15aBlock(tokens);
const darkBlock = g15aBlock(dark);
const ROOTS = [
  'body.printing-statement #accountStatementModal',
  'body.printing-invoice #customerBillInvoiceModal',
  'body.printing-audit #customerLedgerAuditModal',
  'body.printing-daily-register #dailyCashRegisterModal',
  'body.printing-register #dailyCashRegisterModal',
];

test('G15a-1: flipped tokens reset to light values on all four flow roots', () => {
  for (const sel of ROOTS) assert.ok(tokenBlock.includes(sel), `reset scope includes ${sel}`);
  for (const decl of [
    '--ink: var(--color-neutral-900);',
    '--muted: var(--color-neutral-500);',
    '--line: var(--color-neutral-200);',
    '--surface: var(--color-neutral-0);',
    '--dk-ink: var(--color-neutral-900);',
    '--dk-muted: var(--color-neutral-500);',
    '--ds-line: #e2e8f0;',
    '--color-slate-900: #0f172a;',
    '--text: var(--color-slate-900);', // G14c0: print duplicate literal aliases the canonical reset token, same resolved ink
    'color: var(--ink);',
  ]) assert.ok(tokenBlock.includes(decl), `reset carries ${decl}`);
});

test('G15a-2: reset values are the light root values, no new hex', () => {
  const rootBlock = strip(tokens).slice(0, strip(tokens).indexOf('[data-theme="dark"]'));
  const hexes = new Set([...tokenBlock.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((x) => x[0].toLowerCase()));
  assert.ok(hexes.size > 0, 'reset reuses light hex values');
  for (const hex of hexes) {
    assert.ok(rootBlock.toLowerCase().includes(hex), `${hex} already a light root value`);
  }
  const all = new Set([...tokens.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((x) => x[0].toLowerCase()));
  assert.ok(all.size <= 238, `tokens distinct hex ${all.size} within the 238 fence`); // G14k16: Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named in :root, fence 230 -> 238
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(darkBlock), 'dark-contrast block carries no hex literal');
});

test('G15a-3: literal dark descendant colours corrected in dark print', () => {
  for (const sel of [
    '.customer-account-statement',
    '.statement-info-box',
    '.statement-table th',
    '.statement-overdue-badge',
    '.invoice-modal-card',
    '.audit-kpi-card',
    '.audit-discrepancy-box.has-discrepancies',
    '.reg-kpi-card',
    '.reg-table-el th',
  ]) assert.ok(darkBlock.includes(sel), `descendant correction includes ${sel}`);
  assert.match(darkBlock, /color: var\(--ink\);/);
  assert.match(darkBlock, /background: var\(--surface-soft\);/);
  assert.match(darkBlock, /border-color: var\(--line\);/);
  assert.ok(!darkBlock.includes('!important'), 'no new important flags');
});

test('G15a-4: descendant corrections are dark-scoped, light print unchanged', () => {
  for (const chunk of darkBlock.split('{')) {
    const sels = chunk.split('}').pop();
    if (!sels.includes(',')) continue;
    for (const sel of sels.split(',')) {
      const s = sel.trim();
      if (s && !s.startsWith('@')) {
        assert.ok(s.startsWith('[data-theme="dark"] body.printing-'), `dark-scoped selector: ${s}`);
      }
    }
  }
});

test('G15a fences: receipt, batch, reminder and thermal flows untouched', () => {
  for (const flow of ['printing-receipt', 'printing-batch', 'printing-reminder', 'printing-thermal', 'receiptPrintArea']) {
    assert.ok(!tokenBlock.includes(flow), `${flow} absent from token reset`);
    assert.ok(!darkBlock.includes(flow), `${flow} absent from descendant corrections`);
  }
});
