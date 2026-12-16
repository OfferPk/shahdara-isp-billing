// CSS Phase 4 G13o1 — components clip + text tail 67 (components.css only).
// The welcome slip section heading, QR scanner image label, register
// ticket cell label, prewrap note text, invalid shop settlement hint,
// complaint upchain warn title, backup checksum mismatch note, bulk
// import error status, mohalla offline-some status and the three power
// status lines had no overflow-wrap on these rules. They are prose/value
// lines whose long unbroken words cannot shrink min-content under
// break-word, so they gain anywhere. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.welcome-slip-section h5',
  '.qr-scanner-image-label',
  '.register-ticket-row .report-cell-label',
  '.ds-note-text--prewrap',
  '.shop-settlement-split-hint.is-invalid',
  '.complaint-upchain-banner-warn .complaint-upchain-title',
  '.backup-checksum-note.checksum-mismatch',
  '.bci-status[data-kind="error"]',
  '.mohalla-status-offline--some',
  '.power-card .power-status-ok',
  '.power-card .power-status-outage',
  '.power-card .power-status-depleted',
];

test('G13o1-1: heading/label/note/hint/title lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13o1-2: remaining checksum/error/offline/power lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13o1-3: wrap census pinned after the twelve new lines', () => {
  // G13o1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13o1: +12 prose/container rows anywhere (554 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 554);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13o1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13o1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.qr-scanner-image-label'), /cursor:\s*pointer;/);
  assert.match(ruleBody('.ds-note-text--prewrap'), /white-space:\s*pre-wrap;/);
  assert.match(ruleBody('.backup-checksum-note.checksum-mismatch'), /font-weight:\s*700;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
