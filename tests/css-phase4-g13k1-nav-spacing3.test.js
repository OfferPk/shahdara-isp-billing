// CSS Phase 4 G13k1 — nav spacing tail 3. The gap family rode
// its tokens in G13i9 and padding in G13j3; this slice takes
// the last convertible family: every literal 1/2/6px inside a
// margin or offset declaration in nav.css now rides its
// half-step token, value-identical. That exhausts the spacing
// lane — the remaining spacing px are off-scale (14px is the
// largest family) and stay literal unless a token is approved.
// The font census for the next nav family is pinned here too.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function marginOffsetDecls() {
  return [...css.matchAll(/(?<![-\w])(?:margin(?:-[a-z]+)?|top|right|bottom|left|inset(?:-[a-z]+)*)\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1]);
}

test('G13k1: half-step tokens carry the exact margin/offset values', () => {
  assert.ok(tokens.includes('--space-0-25: 1px;'));
  assert.ok(tokens.includes('--space-0-5: 2px;'));
  assert.ok(tokens.includes('--space-1-5: 6px;'));
});

test('G13k1: no literal 1/2/6px remains inside a margin/offset declaration', () => {
  for (const value of marginOffsetDecls()) {
    const outside = value.replace(/var\([^()]*\)/g, '');
    assert.ok(!/(?<![\d.])(?:1px|2px|6px)(?![\d])/.test(outside), value);
  }
});

test('G13k1: token margins/offsets replace the literals one for one', () => {
  const joined = marginOffsetDecls().join(';');
  assert.equal((joined.match(/var\(--space-0-5\)/g) || []).length, 16);
  assert.equal((joined.match(/var\(--space-1-5\)/g) || []).length, 10);
  assert.equal((joined.match(/var\(--space-0-25\)/g) || []).length, 1);
});

test('G13k1: spacing census drops to off-scale only, font census pinned', () => {
  const prop = /^\s*(margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left|margin-[a-z]+|padding-[a-z]+|inset-[a-z-]+|scroll-[a-z-]+|text-indent)\s*:\s*([^;]+);/;
  const scale = new Set([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32]);
  let total = 0; let convertible = 0;
  for (const line of css.split('\n')) {
    const m = prop.exec(line);
    if (!m) continue;
    const outside = m[2].replace(/var\([^()]*\)/g, '');
    for (const px of outside.matchAll(/(-?[\d.]+)px/g)) {
      total += 1;
      if (scale.has(Math.abs(Number(px[1])))) convertible += 1;
    }
  }
  // Was 156 spacing px / 27 convertible before this slice.
  assert.equal(total, 41); // G14i9: 8 off-scale gaps ride --nav-gap-3/5/7 // G14i4: pull-bar margin rides --btn-min-h-lg // G14g5: final 31 spacing components ride half steps // G14g3: 24 spacing components ride half steps // G14g0: 24 spacing components ride half steps
  assert.equal(convertible, 0);

  // Font census for the next nav family: font-size literals plus
  // the size step of font shorthands, var() spans excluded.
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
  // G13k5 took the 12px family (46 font-size + 11 shorthand)
  // onto --text-xs and G13l1 the 16px family (24 + 7) onto
  // --text-md, so the font census drops by both batches.
  assert.equal(fontSize, 0); // G13t8: 11.5px + 13.5px ride exact tokens, px font census closed // G13t1: 15px x2 ride --text-px-15
  assert.equal(shorthand, 0); // G13t8: shorthand 11.5px x3 ride --text-px-11-5 // G13o2
  assert.equal(generic, 0); // G13l3: generic scale closed
  assert.equal(tab13, 0); // G13l3: tab role tokenised
  assert.equal(semantic15, 0); // G13t1: shortcuts button + swipe arrow ride --text-px-15
  assert.equal(tableHead11, 0); // G13l7: table-head family tokenised
});

test('G13k1: off-scale spacing stays, CRLF preserved, no new hex', () => {
  assert.ok(css.includes('margin: var(--space-3-5) 0 var(--space-1-5);')); // G14g0 ride
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
