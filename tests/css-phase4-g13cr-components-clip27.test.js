// CSS Phase 4 G13cr — components clip + text tail 27 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The upchain banner, port-swap error, monthly summary text, overheads
// title and morning/QC label lines had no overflow-wrap; they
// now wrap between words (break-word, the earlier G13 sentence-line
// treatment) so a long unbroken word cannot push the card sideways at
// 360px. The upstream/splitter/roznamcha/fiber summary flex rows and the
// backup preaction banner and relocation label gain anywhere, since break-word cannot shrink
// a flex item's min-content. Pill/badge/amount nowrap and design-pinned
// one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const WRAP_SELECTORS = [
  '.complaint-upchain-banner',
  '.port-swap-error',
  '.monthly-report-summary-text',
  '.overheads-due-title',
  '.morning-pill-label',
  '.qc-amount-group-label',
];

const ANYWHERE_SELECTORS = [
  '.upstream-sla-summary p',
  '.splitter-map-summary p',
  '.roznamcha-summary p',
  '.fiber-drum-summary p',
  '.backup-preaction-banner',
  '.relocation-form label',
];

test('G13cr-1: banner/error/title/label lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13cr-2: summary/banner flex lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13cr-3: wrap census pinned after the twelve new lines', () => {
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13cr: +6 summary/banner/label flex lines anywhere (84 total).
  // G13cu: +6 label/summary flex-grid lines anywhere (90 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13cr-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13cr-5: lines keep their size/colour, only wrap added; no hex', () => {
  assert.match(ruleBody('.complaint-upchain-banner'), /border-left:\s*4px solid var\(--muted\);/);
  assert.match(ruleBody('.upstream-sla-summary p'), /display:\s*flex;/);
  assert.match(ruleBody('.overheads-due-title'), /font-weight:\s*700;/);
  assert.match(ruleBody('.morning-pill-label'), /letter-spacing:\s*0\.02em;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
