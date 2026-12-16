// CSS Phase 4 G13l3 — nav font tail 3. Font tail 1 (G13k5)
// took the 12px family and tail 2 (G13l1) the 16px family;
// this slice closes the generic scale and the tab role:
// every literal 14px, 20px and 10px font size in nav.css
// (11 + 3 font-size declarations and 2 + 1 shorthand size
// steps) now rides --text-sm / --text-lg / --text-2xs, and
// every literal 13px (22 font-size + 11 shorthand) rides
// --text-tab — all value-identical Plan A steps. The 11px
// table-head and 15px semantic families stay for a later
// audit. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13l3: the four tokens carry the exact literal values', () => {
  assert.ok(tokens.includes('--text-sm: 14px;'));
  assert.ok(tokens.includes('--text-lg: 20px;'));
  assert.ok(tokens.includes('--text-2xs: 10px;'));
  assert.ok(tokens.includes('--text-tab: 13px;'));
});

test('G13l3: no literal 14/20/10/13px font size remains in nav.css', () => {
  for (const px of [14, 20, 10, 13]) {
    assert.ok(!new RegExp(`font-size\\s*:\\s*${px}px(?![\\d.])`).test(css), `${px}px font-size`);
    for (const line of css.split('\n')) {
      if (/^\s*font\s*:/.test(line)) {
        assert.ok(!new RegExp(`(?<![\\d.])${px}px(?![\\d])`).test(line), line);
      }
    }
  }
});

test('G13l3: token sizes replace the literals one for one', () => {
  // 3 pre-existing --text-sm + 11 converted; 6 pre-existing
  // --text-tab + 22 converted.
  assert.equal((css.match(/font-size: var\(--text-sm\);/g) || []).length, 14);
  assert.equal((css.match(/font-size: var\(--text-lg\);/g) || []).length, 3);
  assert.equal((css.match(/font-size: var\(--text-tab\);/g) || []).length, 28);
  const shorthand = (tok) => css.split('\n')
    .filter((line) => /^\s*font\s*:/.test(line) && line.includes(`var(${tok})`)).length;
  assert.equal(shorthand('--text-sm'), 2);
  assert.equal(shorthand('--text-2xs'), 1);
  assert.equal(shorthand('--text-tab'), 11);
});

test('G13l3: font census drops by the generic + tab batch only', () => {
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
  // Was 74 font-size / 40 shorthand / 17 generic / 33 tab.
  assert.equal(fontSize, 0); // G13t8: 11.5px + 13.5px ride exact tokens, px font census closed // G13t1: 15px x2 ride --text-px-15 // G13o2: 18/26/12.5px ride --text-px-* // G13l7: 11px + 15px title/value families tokenised
  assert.equal(shorthand, 0); // G13t8: shorthand 11.5px x3 ride --text-px-11-5 // G13o2
  assert.equal(generic, 0);
  assert.equal(tab13, 0);
  assert.equal(semantic15, 0); // G13t1: shortcuts button + swipe arrow ride --text-px-15
  assert.equal(tableHead11, 0); // G13l7: table-head family tokenised
});

test('G13l3: semantic families stay literal, CRLF and hex unchanged', () => {
  assert.ok(css.includes('font-size: var(--text-table-head);')); // G13l7: 11px family tokenised
  assert.ok(css.includes('font-size: var(--text-px-15);')); // G13t1
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
