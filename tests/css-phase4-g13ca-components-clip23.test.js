// CSS Phase 4 G13ca — components clip + text tail 23 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The ops-info summary and caption, the ds muted text and the
// mohalla rate text prose lines had no overflow-wrap; they now
// wrap between words (break-word, the earlier G13 sentence-line
// treatment) so a long unbroken word cannot push the card
// sideways at 360px. The revstream row and total, calculation
// rules summary, mohalla card head, status and rate rows, the
// mohalla analytics title row and the area analytics jump row
// flex lines gain anywhere, since break-word cannot shrink a
// flex item's min-content. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const WRAP_SELECTORS = [
  '.ops-info summary',
  '.ops-info .chart-caption',
  '.ds-muted-text',
  '.mohalla-rate-text',
];

const ANYWHERE_SELECTORS = [
  '.revstream-row',
  '.revstream-total',
  '.calculation-rules summary',
  '.mohalla-card-head',
  '.mohalla-card-status',
  '.mohalla-card-rate',
  '.mohalla-analytics-title-row',
  '.area-analytics-jump',
];

test('G13ca-1: ops-info/muted/rate prose lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13ca-2: flex row/summary/head/status/rate/title/jump lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ca-3: wrap census pinned after the twelve new lines', () => {
  // G13ca: +4 prose lines break-word (342 total).
  // G13ce: +2 status prose lines break-word (344 total).
  // G13ci: +9 ds stack/list/card container lines break-word (353 total).
  // G13cn: +7 stat/label/banner lines break-word (360 total).
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13ca: +8 flex row/summary/head lines anywhere (60 total).
  // G13ce: +10 flex control/chip/action lines anywhere (70 total).
  // G13ci: +3 ds kpi-grid/done-btn/register-row lines anywhere (73 total).
  // G13cn: +5 summary/filter flex lines anywhere (78 total).
  // G13cr: +6 summary/banner/label flex lines anywhere (84 total).
  // G13cu: +6 label/summary flex-grid lines anywhere (90 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13ca-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13ca-5: lines keep their size/colour, only wrap added; no hex', () => {
  assert.match(ruleBody('.revstream-total'), /font-weight:\s*700;/);
  assert.match(ruleBody('.ds-muted-text'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.mohalla-rate-text'), /font-weight:\s*700;/);
  assert.match(ruleBody('.ops-info summary'), /font-size:\s*12px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
