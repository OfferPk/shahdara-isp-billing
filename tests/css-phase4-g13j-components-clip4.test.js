// CSS Phase 4 G13j — components clip + text tail 4 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The optical / dfib / signal / area-signal / monthly-report /
// post-repair prose families named as the G13i tail had no
// overflow-wrap; their note, intro, summary-line and empty lines now
// wrap between words (break-word, the G13c/G13e/G13g/G13i sentence-line
// treatment) so a long unbroken word cannot push the card sideways at
// 360px. Pill/badge/amount nowrap and design-pinned one-line ellipsis
// stay. No hex.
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
  '.optical-budget-note',
  '.optical-budget-empty',
  '.dfib-intro',
  '.dfib-empty',
  '.signal-history-empty',
  '.area-signal-intro',
  '.area-signal-empty',
  '.monthly-report-intro',
  '.monthly-report-summary-line',
  '.monthly-report-empty',
  '.post-repair-checkin-intro',
  '.post-repair-checkin-empty',
];

test('G13j-1: optical/dfib/signal/area/monthly/post-repair prose lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13j-2: wrap census pinned after the twelve new lines', () => {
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
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13j-3: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13j-4: prose lines keep their muted colour, only wrap added', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /color:\s*var\(--muted\);/, sel);
  }
});

test('G13j-5: no hard-coded hex outside comments in components.css', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
