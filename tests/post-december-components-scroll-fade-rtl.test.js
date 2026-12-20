// Post-December components scroll-fade RTL ride (local-only prep,
// 2026-12-18; GitHub API rate-limit hard stop, PR 2702/2703
// untouched). Physical + Urdu-tracking closed; fresh dimension:
// scroll affordance. Census first: scrollbar-width:none = 3 rows
// (field zone, field shift, roster count <=620px). Zone/shift
// carry the 96% right-edge fade with NO RTL mirror — in Urdu the
// fade sits on the start edge and the overflowing left end reads
// as the row end. Roster count row hides its scrollbar with no
// fade at all (its own comment calls the cue a follow-up). Area-
// analytics tabs overflow-x auto with nowrap tabs and no cue.
// Five fixes: zone mirror, shift mirror, roster fade, roster
// mirror (inside the 620px block, wrapped desktop row unfaded),
// area tabs fade+mirror+hidden scrollbar. Table wraps keep a
// visible scrollbar and stay unfaded. Mask alpha is theme-
// invariant; black keyword, no new hex/token/weight. Family
// overlap: item33-39 + tail + tracking patches carry no mask/
// scrollbar additions; candidate rules unchanged in slot5g/5h.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const RIGHT = 'linear-gradient(to right, black 96%, transparent)';
const LEFT = 'linear-gradient(to left, black 96%, transparent)';

test('census: hidden-scrollbar rows = 6, every one faded', () => {
  // Fifth row: Customers roster revenue grid (C2 batch). Sixth row:
  // Wada filter tabs fade + RTL mirror (slot2-css-1750 batch).
  assert.equal((bare.match(/scrollbar-width:\s*none/g) || []).length, 7); // slot2-css-0053 aging tabs row +1
  assert.equal((bare.match(/mask-image:/g) || []).length, 24); // slot2-css-0053 aging fade+mirror +4
  assert.equal(bare.split(RIGHT).length - 1, 14); // slot2-css-0053 aging +2
  assert.equal(bare.split(LEFT).length - 1, 10); // slot2-css-0053 aging mirror +2
});

test('zone+shift strips keep LTR fade, gain RTL mirror', () => {
  for (const id of ['#fieldModeZoneFilters', '#fieldModeShiftFilters']) {
    const base = bare.slice(bare.indexOf(`${id} {`));
    assert.ok(base.slice(0, 400).includes(RIGHT), id);
    assert.ok(bare.includes(`[dir="rtl"] ${id},`) ||
      bare.includes(`[dir="rtl"] ${id} {`), `${id} mirror`);
  }
});

test('roster count row fades inside 620px block only', () => {
  const anchor = bare.indexOf('.roster-pill-bar {\n    flex-wrap: wrap;');
  const media = bare.slice(bare.lastIndexOf('@media (max-width: 620px)', anchor));
  const block = media.slice(0, media.indexOf('@media', 10));
  assert.ok(block.includes('.roster-pill-row {'));
  assert.ok(block.includes(RIGHT) && block.includes(LEFT));
  assert.ok(block.includes('[dir="rtl"] .roster-pill-row {'));
  const baseRow = bare.slice(bare.indexOf('.roster-pill-row {'));
  assert.ok(!baseRow.slice(0, 200).includes('mask-image'),
    'wrapped desktop row stays unfaded');
});

test('area-analytics tabs fade, hide scrollbar, mirror in RTL', () => {
  const tabs = bare.slice(bare.indexOf('.area-analytics-tabs {'));
  const rule = tabs.slice(0, tabs.indexOf('}'));
  assert.ok(rule.includes('scrollbar-width: none'));
  assert.ok(rule.includes(RIGHT));
  assert.ok(bare.includes('.area-analytics-tabs::-webkit-scrollbar { display: none; }'));
  assert.ok(bare.includes('[dir="rtl"] .area-analytics-tabs {'));
});

test('table wraps stay unfaded, tail hex-free', () => {
  for (const sel of ['.mmx-table-wrap', '.daily-method-matrix-scroll',
    '#collectorPerformanceBody']) {
    const rule = bare.slice(bare.indexOf(sel));
    assert.ok(!rule.slice(0, rule.indexOf('}')).includes('mask-image'), sel);
  }
  const tail = bare.slice(bare.indexOf('[dir="rtl"] #fieldModeZoneFilters'));
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(tail), 'no new hex');
  assert.ok(!/font-weight:\s*800/.test(tail), 'no weight-800');
});
