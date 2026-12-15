// CSS Phase 4 G13e — components clip + text tail (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// Remaining prose/meta lines that had no overflow-wrap at all now wrap
// between words (break-word, the G13c sentence-line treatment); the
// search-chip query gets min-width: 0 so its ellipsis can actually
// truncate inside the flex chip; the additional-pending breakdown
// sentence drops nowrap so large amounts wrap instead of clipping at
// 360px; the two exact 0.75rem font sizes ride the --text-xs token
// (12px, value-identical). Amount/value/table/receipt anywhere sites
// from G13c are untouched. No new hex.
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
  '.pending-card-phone-line',
  '.manual-baqaya-hint',
  '.manual-baqaya-empty',
  '.manual-baqaya-locked',
  '.additional-pending-warning',
  '.uptime-note',
  '.dfib-cable-meta',
  '.dfib-core-color',
  '.dfib-core-status',
];

test('G13e-1: prose/meta lines without wrap now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13e-2: search-chip query can truncate inside the flex chip', () => {
  const body = ruleBody('.global-search-chip-query');
  assert.match(body, /min-width:\s*0;/);
  assert.match(body, /text-overflow:\s*ellipsis;/);
  assert.match(body, /white-space:\s*nowrap;/);
});

test('G13e-3: additional-pending breakdown wraps instead of clipping', () => {
  const body = ruleBody('.additional-pending-breakdown');
  assert.doesNotMatch(body, /white-space:\s*nowrap;/);
  assert.match(body, /overflow-wrap:\s*break-word;/);
  assert.match(body, /min-width:\s*0;/);
});

test('G13e-4: exact rem font sizes ride the text token, census pinned', () => {
  assert.match(ruleBody('.additional-pending-btn'), /font-size:\s*var\(--text-xs\);/);
  assert.match(ruleBody('.pending-add-phone-btn'), /font-size:\s*var\(--text-xs\);/);
  assert.equal((bare.match(/font-size:\s*0\.75rem;/g) || []).length, 0);
  // G13g: +10 prose lines break-word (112 total).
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
  // G13g: qr-khata-link break-all -> anywhere (38 total).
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
});

test('G13e-5: no hard-coded hex outside comments in components.css', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
