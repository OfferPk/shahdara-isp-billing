// CSS Phase 4 G14b — print pass A, styles part (styles.css only).
// Three grouped fixes in one new @media print block, scoped to the
// statement, invoice, audit and register print flows:
//  1. batch 30-3: status badges/pills opt into exact print colour
//     adjustment so status colour reaches paper.
//  2. batch 35-4: flow headings keep with the next line
//     (break-after avoid); p/li keep orphans/widows at 2.
//  3. batch 4h-2: table rows and statement summary cards do not
//     split across pages (break-inside avoid).
// Fences: no new hex, receipt/batch/reminder/thermal flows get no
// new selector, no blanket universal exact-colour rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = root('styles.css');
const page = root('index.html');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

// The G14b print block: the one carrying print-color-adjust.
function g14bBlock() {
  const at = bare.indexOf('print-color-adjust');
  assert.ok(at > -1, 'print-color-adjust exists in styles.css');
  const start = bare.lastIndexOf('@media print', at);
  assert.ok(start > -1, 'inside a print block');
  let depth = 0;
  for (let i = bare.indexOf('{', start); i < bare.length; i++) {
    if (bare[i] === '{') depth++;
    if (bare[i] === '}' && --depth === 0) return bare.slice(start, i + 1);
  }
  throw new Error('unbalanced print block');
}
const print = g14bBlock();
const FLOWS = ['printing-statement', 'printing-invoice', 'printing-audit', 'printing-daily-register', 'printing-register'];

test('G14b-1: status badges print with exact colour adjustment, scoped per flow', () => {
  const m = print.match(/([^{}]*)\{\s*print-color-adjust:\s*exact;\s*-webkit-print-color-adjust:\s*exact;/);
  assert.ok(m, 'exact colour rule with webkit twin exists');
  for (const sel of [
    'body.printing-statement .safety-badge',
    'body.printing-invoice .badge-warning',
    'body.printing-audit .audit-status-badge',
    'body.printing-daily-register .closing-badge',
    'body.printing-register .closing-badge',
  ]) {
    assert.ok(m[1].includes(sel), `exact-colour scope includes ${sel}`);
  }
  assert.ok(!/(^|[,\\s])\\*\\s*[,{]/.test(m[1]), 'no universal selector in exact-colour rule');
  assert.equal((bare.match(/print-color-adjust/g) || []).length, 2, 'one rule, standard + webkit twin only');
  for (const cls of ['safety-badge', 'audit-status-badge', 'closing-badge']) {
    assert.ok(page.includes(cls) || css.includes(`.${cls}`), `${cls} exists (selector reaches paper)`);
  }
});

test('G14b-2: flow headings are not stranded; text keeps 2-line orphans/widows', () => {
  for (const flow of FLOWS) {
    assert.ok(print.includes(`body.${flow} h2`), `${flow} h2 scoped`);
    assert.ok(print.includes(`body.${flow} p`), `${flow} p scoped`);
    assert.ok(print.includes(`body.${flow} li`), `${flow} li scoped`);
  }
  assert.match(print, /break-after:\s*avoid;\s*page-break-after:\s*avoid;/);
  assert.match(print, /orphans:\s*2;\s*widows:\s*2;/);
  // No bare heading/text selectors: every selector carries a flow class.
  for (const chunk of print.split('{')) {
    const sels = chunk.split('}').pop();
    if (!sels.includes(',')) continue;
    for (const sel of sels.split(',')) {
      const s = sel.trim();
      if (s) assert.ok(s.startsWith('body.printing-'), `scoped selector: ${s}`);
    }
  }
});

test('G14b-3: table rows and statement cards do not split across pages', () => {
  const m = print.match(/([^{}]*)\{\s*break-inside:\s*avoid;\s*page-break-inside:\s*avoid;/);
  assert.ok(m, 'break-inside rule exists in G14b block');
  for (const flow of FLOWS) {
    assert.ok(m[1].includes(`body.${flow} tr`), `${flow} rows do not split`);
  }
  assert.ok(m[1].includes('.statement-info-box'), 'statement info box does not split');
  assert.ok(m[1].includes('.statement-summary-strip'), 'statement summary strip does not split');
});

test('G14b fences: receipt, batch, reminder and thermal flows untouched', () => {
  for (const flow of ['printing-receipt', 'printing-batch', 'printing-reminder', 'printing-thermal', 'receiptPrintArea']) {
    assert.ok(!print.includes(flow), `${flow} absent from G14b block`);
  }
});

test('G14b fences: no new hex in styles.css', () => {
  const hexes = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\\b/g)].map((x) => x[0].toLowerCase()));
  assert.ok(hexes.size <= 557, `distinct hex ${hexes.size} within the 557 fence`);
  assert.ok(!/#[0-9a-fA-F]{3,8}\\b/.test(print), 'G14b block itself carries no hex literal');
});
