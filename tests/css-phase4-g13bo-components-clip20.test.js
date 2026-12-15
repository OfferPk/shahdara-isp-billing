// CSS Phase 4 G13bo — components clip + text tail 20 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The install gate summary, row label and note, expense budget
// editor and alerts titles and alert line, pole registry card
// head and system health totals and heading prose lines had no
// overflow-wrap; they now wrap between words (break-word, the
// earlier G13 sentence-line treatment) so a long unbroken word
// cannot push the card sideways at 360px. The expense budget
// name (flex row head child), letterhead field label and pole
// registry summary flex row gain anywhere, since break-word
// cannot shrink a flex item's min-content. Pill/badge/amount
// nowrap and design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[},])\\s*${esc}[^{]*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const WRAP_SELECTORS = [
  '.install-gate-summary',
  '.install-gate-row-label',
  '.install-gate-note',
  '.expense-budget-editor-title',
  '.expense-budget-alerts-title',
  '.expense-budget-alert-line',
  '.pole-registry-card-head',
  '.system-health-totals',
  '.system-health-heading',
];

const ANYWHERE_SELECTORS = [
  '.expense-budget-name',
  '.letterhead-field',
  '.pole-registry-summary p',
];

test('G13bo-1: install-gate/budget/pole/health prose lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13bo-2: flex name/field/summary lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13bo-3: wrap census pinned after the twelve new lines', () => {
  // G13bo: +9 prose lines break-word (321 total).
  // G13br: +9 more prose lines break-word (330 total).
  // G13bw: +8 more prose lines break-word (338 total).
  // G13ca: +4 more prose lines break-word (342 total).
  // G13ce: +2 status prose lines break-word (344 total).
  // G13ci: +9 ds stack/list/card container lines break-word (353 total).
  // G13cn: +7 stat/label/banner lines break-word (360 total).
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13bo: +3 flex label/row lines anywhere (45 total).
  // G13br: +3 flex label/title lines anywhere (48 total).
  // G13bw: +4 flex/grid heading/row/drawer/small lines anywhere (52 total).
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

test('G13bo-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13bo-5: prose lines keep their size/colour, only wrap added; no hex', () => {
  assert.match(ruleBody('.install-gate-note'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.expense-budget-editor-title'), /font-size:\s*var\(--text-md\);/);
  assert.match(ruleBody('.system-health-heading'), /color:\s*var\(--ink\);/);
  assert.match(ruleBody('.letterhead-field'), /color:\s*var\(--muted\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
