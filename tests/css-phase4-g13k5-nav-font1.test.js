// CSS Phase 4 G13k5 — nav font tail 1. The spacing lane closed
// in G13k1 with the font census pinned; this slice takes the
// largest generic-scale family: every literal 12px font size
// in nav.css (46 font-size declarations and the size step of
// 11 font shorthands) now rides --text-xs, value-identical.
// The remaining generic scale (16/14/20/10px), the 13px tab
// role and the 11px/15px semantic families stay for later
// slices. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13k5: --text-xs carries the exact 12px value', () => {
  assert.ok(tokens.includes('--text-xs: 12px;'));
});

test('G13k5: no literal 12px font size remains in nav.css', () => {
  assert.ok(!/font-size\s*:\s*12px(?![\d.])/.test(css));
  for (const line of css.split('\n')) {
    if (/^\s*font\s*:/.test(line)) {
      assert.ok(!/(?<![\d.])12px(?![\d])/.test(line), line);
    }
  }
});

test('G13k5: token sizes replace the literals one for one', () => {
  assert.equal((css.match(/font-size: var\(--text-xs\);/g) || []).length, 103);
  const shorthand = css.split('\n')
    .filter((line) => /^\s*font\s*:/.test(line) && line.includes('var(--text-xs)'));
  assert.equal(shorthand.length, 11);
});

test('G13k5: font census drops by the 12px batch only', () => {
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
  // Was 144 font-size / 58 shorthand / 105 generic before;
  // G13l1 then took the 16px family (24 + 7) onto --text-md.
  assert.equal(fontSize, 0); // G13t8: 11.5px + 13.5px ride exact tokens, px font census closed // G13t1: 15px x2 ride --text-px-15 // G13o2: 18/26/12.5px ride --text-px-* // G13l7: 11px + 15px title/value families tokenised // G13l3: generic + tab families tokenised
  assert.equal(shorthand, 0); // G13t8: shorthand 11.5px x3 ride --text-px-11-5 // G13o2
  assert.equal(generic, 0); // G13l3: generic scale closed
  assert.equal(tab13, 0); // G13l3: tab role tokenised
  assert.equal(semantic15, 0); // G13t1: shortcuts button + swipe arrow ride --text-px-15
  assert.equal(tableHead11, 0); // G13l7: table-head family tokenised
});

test('G13k5: other families stay literal, CRLF and hex unchanged', () => {
  assert.ok(css.includes('font-size: var(--text-sm);')); // G13l3: 14px family tokenised
  assert.ok(css.includes('font-size: var(--text-tab);')); // G13l3: 13px tab family tokenised
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
