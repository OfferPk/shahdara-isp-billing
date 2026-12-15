// CSS Phase 4 G13db — components clip + text tail 29 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// The xest/roznamcha labels, field-mode not-available note and
// overheads template small line had no overflow-wrap; they now wrap
// between words (break-word, the earlier G13 sentence-line treatment)
// so a long unbroken word cannot push the card sideways at 360px.
// The visits/install/pending summary-card lines, charity/mmx labels,
// overheads banner/template info, QR continuous label, roznamcha
// note-row label and template small are flex/grid lines and gain
// anywhere (probe-caught: break-word left them 502/518px at 360px),
// since break-word cannot shrink
// a flex/grid item's min-content. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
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
  '.xest-field label',
  '.field-mode-notavail-note',
];

const ANYWHERE_SELECTORS = [
  '.saad-visits-summary-cards p',
  '.install-tracker-summary-cards p',
  '.pending-works-summary-cards p',
  '.charity-reserve-label',
  '.overheads-due-banner',
  '.mmx-control-label',
  '.qr-scanner-continuous label',
  '.overheads-template-info',
  '.roznamcha-note-row label',
  '.overheads-template-info small',
];

test('G13db-1: label/note/small lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13db-2: summary/label/banner flex-grid lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13db-3: wrap census pinned after the twelve new lines', () => {
  // G13db: +2 label/note lines break-word (374 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13db: +10 summary/label/banner flex-grid lines anywhere (100 total);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13db-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13db-5: lines keep their layout/size, only wrap added; no hex', () => {
  assert.match(ruleBody('.saad-visits-summary-cards p'), /display:\s*flex;/);
  assert.match(ruleBody('.charity-reserve-label'), /display:\s*grid;/);
  assert.match(ruleBody('.xest-field label'), /font-size:\s*var\(--text-sm\);/);
  assert.match(ruleBody('.qr-scanner-continuous label'), /font-size:\s*14px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
