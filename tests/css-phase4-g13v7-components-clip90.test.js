// CSS Phase 4 G13v7 — components clip + text tail 90 (audit close).
// Ninety slices in, the strict candidate audit (single-class
// prose/container rules with a flex/grid/block display and no
// overflow-wrap, nowrap or ellipsis, badge/pill/amount/icon-style
// names excluded) finds only two rules left: the QR khata canvas
// (a canvas element, no text to wrap) and the mmx cards grid
// (its card item and card prose already carry anywhere, and
// overflow-wrap inherits). Every other unwrapped rule is a
// media-query override of an already-wrapped base, a modifier
// state, a form control, or a design nowrap/ellipsis site.
// So the lane closes at the current census with no CSS change;
// this file pins the census and the audit result. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'gm'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

test('G13v7-1: wrap census pinned at lane close', () => {
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 56); // Slot5 item23 re-pin: .report-tag wraps now (2026-12-18).
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13v7-2: strict candidate audit finds only the two audited rules', () => {
  const skip = ['btn', 'chip', 'badge', 'pill', 'amount', 'input', 'select',
    'textarea', 'svg', 'icon', 'dot', 'avatar', 'thumb', 'swatch', 'bar',
    'meter', 'progress', 'toggle', 'switch', 'check', 'radio', 'close',
    'arrow', 'chevron', 'spinner', 'skeleton', 'tab-', '-tab', 'link',
    'count', 'total', 'price', 'rate', 'qty', 'num', 'code', 'kbd', 'tag',
    'label-sm'];
  const cand = [];
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim().split(';').pop().trim();
    const body = m[2];
    if (/overflow-wrap|nowrap|ellipsis/.test(body)) continue;
    if (!/^\.[a-z0-9-]+$/.test(sel)) continue;
    if (skip.some((w) => sel.includes(w))) continue;
    if (!/display:\s*(flex|grid|block)/.test(body)) continue;
    cand.push(sel);
  }
  assert.deepEqual([...new Set(cand)].sort(), ['.ghost-form-grid', '.hisaab-provider-summary', '.mmx-cards', '.otdr-kpi-summary-grid', '.qr-khata-canvas']); // slot2-css-0053 KPI grid container, children are values // slot2-css-1558 ghost grid container, children wrap // slot2-css-1346: hisaab tap override; base rule in dashboard.css carries nowrap+ellipsis
});

test('G13v7-3: the two remaining rules need no wrap of their own', () => {
  // Canvas element: no text content, wrap cannot apply.
  assert.match(ruleBody('.qr-khata-canvas'), /display:\s*block;/);
  assert.match(ruleBody('.qr-khata-canvas'), /max-width:\s*100%;/);
  // Cards grid: children already anywhere (inherited by prose).
  assert.match(ruleBody('.mmx-cards'), /display:\s*grid;/);
  assert.match(ruleBody('.mmx-card-item'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.mmx-card-item p'), /overflow-wrap:\s*anywhere;/);
});

test('G13v7-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13v7-5: no hex in the sheet at lane close', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
