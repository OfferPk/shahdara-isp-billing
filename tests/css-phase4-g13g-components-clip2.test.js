// CSS Phase 4 G13g — components clip + text tail 2 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// Next prose/meta lines that had no overflow-wrap now wrap between
// words (break-word, the G13c/G13e sentence-line treatment); the
// velocity row label gets min-width: 0 + ellipsis so it truncates
// inside its fixed grid column instead of overflowing into the bar;
// the QR khata link moves from word-break: break-all to
// overflow-wrap: anywhere (link treatment, breaks only when needed).
// Design-pinned one-line ellipsis (mohalla card name, roster pill
// label, search-chip query) and amount/pill nowrap sites stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const WRAP_SELECTORS = [
  '.ds-empty',
  '.shop-settlement-empty',
  '.shop-settlement-split-hint',
  '.billing-cycle-intro',
  '.billing-cycle-confirm-note',
  '.month-end-wizard-intro',
  '.month-end-wizard-note',
  '.complaint-register-intro',
  '.complaint-register-summary-line',
  '.complaint-register-empty',
];

test('G13g-1: prose/meta lines without wrap now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13g-2: velocity row label truncates inside its grid column', () => {
  const body = ruleBody('.vel-row-label');
  assert.match(body, /white-space:\s*nowrap;/);
  assert.match(body, /min-width:\s*0;/);
  assert.match(body, /overflow:\s*hidden;/);
  assert.match(body, /text-overflow:\s*ellipsis;/);
});

test('G13g-3: QR khata link uses anywhere, no break-all remains', () => {
  assert.match(ruleBody('.qr-khata-link'), /overflow-wrap:\s*anywhere;/);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13g-4: wrap census pinned, design ellipsis kept', () => {
  // G13o: +12 more prose lines break-word (160 total).
  // G13q: +12 more prose lines break-word (172 total).
  // G13t: +12 more prose lines break-word (184 total).
  // G13ae: +12 more prose lines break-word (220 total).
  // G13ai: +12 more prose lines break-word (232 total).
  // G13al: +10 prose lines break-word, +2 flex lines anywhere (314 total).
  // G13aq: +12 more prose lines break-word (314 total).
  // G13at: +12 more prose lines break-word (314 total).
  // G13ba: +12 more prose lines break-word (314 total).
  // G13bb: +12 more prose lines break-word (314 total).
  // G13be: +12 more prose lines break-word (314 total).
  // G13bj: +10 more prose lines break-word (312 total).
  // G13bo: +9 more prose lines break-word (321 total).
  // G13br: +9 more prose lines break-word (330 total).
  // G13bw: +8 more prose lines break-word (338 total).
  // G13ca: +4 more prose lines break-word (342 total).
  // G13ce: +2 status prose lines break-word (344 total).
  // G13ci: +9 ds stack/list/card container lines break-word (353 total).
  // G13cn: +7 stat/label/banner lines break-word (360 total).
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13al: +2 flex prose lines anywhere (40 total).
  // G13bj: +2 grid label lines anywhere (42 total).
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
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
});

test('G13g-5: no hard-coded hex outside comments in components.css', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
