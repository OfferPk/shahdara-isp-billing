// CSS Phase 4 G13l7 — nav font tail 4. Font tails 1-3
// (G13k5/G13l1/G13l3) closed the generic scale and the tab
// role; this slice takes the two semantic families the census
// named. Every literal 11px font size in nav.css (22
// font-size declarations + 12 shorthand size steps) now rides
// --text-table-head, the only 11px token (the .btn-sm and
// profile-header-label precedent already rides it for
// non-table micro-labels). Of the nine 15px sites, the seven
// titles/stat values ride --text-card-name (the dashboard
// font tail 1 precedent); the drawer shortcuts button and
// the swipe-indicator arrow glyph stay literal — neither
// 15px token role matches a button or a glyph, the same
// semantic block the small sheets recorded. All conversions
// value-identical; no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13l7: the two tokens carry the exact literal values', () => {
  assert.ok(tokens.includes('--text-table-head: 11px;'));
  assert.ok(tokens.includes('--text-card-name: 15px;'));
});

test('G13l7: no literal 11px font size remains in nav.css', () => {
  assert.ok(!/font-size\s*:\s*11px(?![\d.])/.test(css), '11px font-size');
  for (const line of css.split('\n')) {
    if (/^\s*font\s*:/.test(line)) {
      assert.ok(!/(?<![\d.])11px(?![\d])/.test(line), line);
    }
  }
});

test('G13l7: token sizes replace the literals one for one', () => {
  assert.equal((css.match(/font-size: var\(--text-table-head\);/g) || []).length, 22);
  assert.equal((css.match(/font-size: var\(--text-card-name\);/g) || []).length, 2);
  const shorthand = (tok) => css.split('\n')
    .filter((line) => /^\s*font\s*:/.test(line) && line.includes(`var(${tok})`)).length;
  assert.equal(shorthand('--text-table-head'), 12);
  assert.equal(shorthand('--text-card-name'), 5);
});

test('G13l7: font census drops by the semantic batch only', () => {
  let fontSize = 0; let shorthand = 0; let generic = 0;
  let tab13 = 0; let semantic15 = 0; let tableHead11 = 0;
  const textScale = new Set([10, 12, 14, 16, 20, 24, 32]);
  const tally = (value) => {
    if (textScale.has(value)) generic += 1;
    else if (value === 13) tab13 += 1;
    else if (value === 15) semantic15 += 1;
    else if (value === 11) tableHead11 += 1;
  };
  for (const line of css.split('\n')) {
    let m = /^\s*font-size\s*:\s*([^;]+);/.exec(line);
    if (m) {
      for (const px of m[1].replace(/var\([^()]*\)/g, '').matchAll(/(-?[\d.]+)px/g)) {
        fontSize += 1; tally(Number(px[1]));
      }
      continue;
    }
    m = /^\s*font\s*:\s*([^;]+);/.exec(line);
    if (m) {
      const px = /(-?[\d.]+)px/.exec(m[1].replace(/var\([^()]*\)/g, ''));
      if (px) { shorthand += 1; tally(Number(px[1])); }
    }
  }
  // Was 38 font-size / 27 shorthand / 9 semantic-15 / 34 table-head-11.
  // G13o2: 18px/26px/12.5px sites ride --text-px-* tokens.
  assert.equal(fontSize, 0); // G13t8: 11.5px + 13.5px ride exact tokens, px font census closed // G13t1: 15px x2 ride --text-px-15
  assert.equal(shorthand, 0); // G13t8: shorthand 11.5px x3 ride --text-px-11-5
  assert.equal(generic, 0);
  assert.equal(tab13, 0);
  assert.equal(semantic15, 0); // G13t1
  assert.equal(tableHead11, 0);
});

test('G13l7: button/glyph 15px rides exact token (G13t1), CRLF and hex unchanged', () => {
  assert.equal((css.match(/font-size: var\(--text-px-15\);/g) || []).length, 2); // G13t1: exact-value token now exists
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
