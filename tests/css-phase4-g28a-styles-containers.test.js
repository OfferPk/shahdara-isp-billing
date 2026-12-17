// CSS Phase 4 G28a — styles containers (content-visibility lists +
// overscroll contain, styles.css slice of G28). Long repeated lists
// skip offscreen rendering on screen only, so print still renders
// every row; inner scrollers stop chaining scroll to the page.
// No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const ITEMS = {
  '.customer-item': '132px',
  '.archived-customer-item': '64px',
  '.transaction-card': '104px',
  '.report-row': '76px',
  '.payment-row': '68px',
  '.incident-card': '132px',
  '.wada-card': '104px',
  '.recovery-customer-card': '176px',
  '.receipt-month-row': '60px',
};

const SCROLLERS = [
  '.customer-list', '.global-customer-results', '.archived-customers-panel',
  '.qos-combobox-list', '.fcs-results-container', '.wada-list-container',
  '.customer-table-scroll', '.csv-preview-table-wrap', '.new-customers-list',
  '.reminder-history-list', '.table-scroll', 'dialog',
];

function rules() {
  return [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].replace(/\s+/g, ' ').trim(),
    body: m[2].replace(/\s+/g, ' ').trim(),
  }));
}

test('G28a-1: nine list item types skip offscreen rendering with a remembered size', () => {
  const hits = rules().filter((r) => r.body.includes('content-visibility: auto'));
  assert.equal(hits.length, Object.keys(ITEMS).length);
  for (const [sel, size] of Object.entries(ITEMS)) {
    const rule = hits.find((r) => r.selector === sel);
    assert.ok(rule, `${sel} has a content-visibility rule`);
    assert.ok(rule.body.includes(`contain-intrinsic-size: auto ${size}`),
      `${sel} intrinsic estimate ${size} with auto memory`);
  }
});

test('G28a-2: content-visibility is screen-only so print renders every row', () => {
  const screenAt = bare.lastIndexOf('@media screen');
  assert.ok(screenAt > 0, 'screen media block present');
  const block = bare.slice(screenAt);
  assert.equal((block.match(/content-visibility: auto/g) || []).length,
    Object.keys(ITEMS).length, 'every skip rule sits inside the screen block');
  assert.equal((bare.match(/content-visibility/g) || []).length,
    Object.keys(ITEMS).length, 'no content-visibility outside the screen block');
});

test('G28a-3: twelve inner scrollers contain overscroll', () => {
  const rule = rules().find((r) => r.body === 'overscroll-behavior: contain;'
    && r.selector.includes('.customer-list'));
  assert.ok(rule, 'grouped overscroll rule present');
  for (const sel of SCROLLERS) {
    assert.ok(rule.selector.split(',').map((s) => s.trim()).includes(sel),
      `${sel} contains overscroll`);
  }
});

test('G28a-4: overscroll census grows without removing the earlier sites', () => {
  const plain = (bare.match(/overscroll-behavior: contain/g) || []).length;
  const xOnly = (bare.match(/overscroll-behavior-x: contain/g) || []).length;
  assert.equal(plain, 6, 'four earlier plain contain sites plus the grouped rule plus top-defaulters scroll body');
  assert.equal(xOnly, 2, 'the two x-only sites stay as they were');
});

test('G28a-5: no table row or sticky header is skipped', () => {
  for (const rule of rules().filter((r) => r.body.includes('content-visibility'))) {
    assert.ok(!/(^|[,\s])(tr|td|th|thead|tbody)\b/.test(rule.selector),
      `no table internals skipped: ${rule.selector}`);
    assert.ok(!rule.selector.includes('sticky'), `no sticky skipped: ${rule.selector}`);
  }
});
