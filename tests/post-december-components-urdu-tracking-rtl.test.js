// Post-December components Urdu-tracking ride (local-only prep,
// 2026-12-18; GitHub API rate-limit hard stop, PR 2702/2703
// untouched). Physical cluster is closed (item33-39 + tail);
// fresh dimension: letter-spacing. components.css carries 12
// tracked rules and no Urdu reset — the .eyebrow case was fixed
// in nav.css/urdu-font.css, but these nine translated label
// rules still inherit English tracking in Urdu mode, and WebKit
// applies letter-spacing inside cursive Arabic script, breaking
// letter joins. Family overlap check first: item33-39 + tail
// patches carry no letter-spacing/lang-ur additions (only
// context lines), and every candidate declaration is present
// unchanged in pending work copies slot5g (2702) and slot5h
// (2703) — no duplicate. Pin grep first (full tests/):
// g13cr pins .morning-pill-label tracking, g13m6 pins
// .qr-khata-isp — both base rules stay byte-identical, so no
// pin update rides; g14c7 letter-spacing census reads the nine
// small sheets, not components; clip censuses read
// overflow-wrap/ellipsis only. Five fixes, one reset rule:
// DS KPI/stat labels, table heads, mohalla name, pill/stat/
// heading labels, speed-entry head. Deliberate pins excluded:
// .owner-pin-input (numeric PIN), .qr-khata-isp (unkeyed Latin
// proper noun), .register-reference (Latin/digit code).
// English tracking untouched; no new hex/token/weight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const RESET = bare.slice(bare.indexOf('[dir="rtl"] :is(.ds-kpi__label'));
const GROUPS = [
  ['ds labels', ['.ds-kpi__label', '.ds-stat-box__label']],
  ['table heads', ['.ds-table-card th',
    '.daily-method-matrix-table thead th']],
  ['mohalla name', ['.mohalla-card-name']],
  ['pill/stat/heading labels', ['.morning-pill-label',
    '.uptime-stat > span', '.fleet-uptime-lowest-heading']],
  ['speed-entry head', ['.speed-entry-head']],
];

for (const [name, sels] of GROUPS) {
  test(`urdu-tracking: ${name} reset in rtl + lang-ur`, () => {
    assert.ok(RESET.length > 0, 'reset rule exists');
    for (const sel of sels) {
      assert.ok(RESET.includes(sel), `${sel} in reset family`);
    }
    assert.match(RESET, /letter-spacing:\s*normal;/);
    assert.ok(bare.includes('.lang-ur :is(.ds-kpi__label'),
      'lang-ur twin selector present');
  });
}

test('urdu-tracking: census + deliberate pins + English intact', () => {
  // 12 tracked base rules + 1 reset declaration (comments stripped).
  assert.equal((bare.match(/letter-spacing:/g) || []).length, 15 /* slot2-css-2130 payroll reset +1; slot2-css-0646 Urdu label reset +1 */);
  assert.equal((bare.match(/letter-spacing:\s*normal;/g) || []).length, 1);
  // English tracking sources unchanged.
  assert.match(bare, /\.ds-kpi__label \{[^}]*letter-spacing: 1\.1px;/);
  assert.match(bare, /\.mohalla-card-name \{[^}]*letter-spacing: \.2px;/);
  assert.match(bare, /\.morning-pill-label \{[^}]*letter-spacing: 0\.02em;/s);
  // Deliberate pins stay tracked and out of the reset family.
  assert.match(bare, /\.owner-pin-input \{ letter-spacing: 0\.35em;/);
  assert.match(bare, /\.qr-khata-isp \{[^}]*letter-spacing: 0\.02em;/);
  assert.match(bare, /\.register-reference \{[^}]*letter-spacing: \.2px;/);
  for (const sel of ['.owner-pin-input', '.qr-khata-isp',
    '.register-reference']) {
    assert.ok(!RESET.includes(sel), `${sel} not reset`);
  }
  // Fences: no hex, reset after every base rule it overrides.
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.ok(bare.indexOf('[dir="rtl"] :is(') >
    bare.indexOf('.speed-entry-head {'),
    'reset sits after the last base rule in the same layer');
});
