// CSS Phase 4 G13o2 — nav font. The off-scale px sizes in
// nav.css that already have exact-value tokens from the small
// sheets lane (G13m9 --text-px-*) now ride them: 18px (6
// longhand + 3 shorthand), 26px (2 longhand) and 12.5px (2
// longhand + 3 shorthand) — 16 sites, value-identical, no
// visual change, no new token or hex. Remaining px literals
// stay: the two semantic-blocked 15px sites (G13l7) and the
// unmatched 11.5px x4 / 13.5px x1, which have no exact token
// yet. The rem family is a separate tail.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13o2: the three tokens carry the exact literal values', () => {
  assert.ok(tokens.includes('--text-px-12-5: 12.5px;'));
  assert.ok(tokens.includes('--text-px-18: 18px;'));
  assert.ok(tokens.includes('--text-px-26: 26px;'));
  for (const name of ['--text-px-12-5', '--text-px-18', '--text-px-26']) {
    assert.equal((tokens.match(new RegExp(`${name}:`, 'g')) || []).length, 1, name);
  }
});

test('G13o2: no literal 18px/26px/12.5px font size remains in nav.css', () => {
  assert.ok(!/font-size\s*:\s*(18|26|12\.5)px(?![\d.])/.test(css));
  for (const line of css.split('\n')) {
    if (/^\s*font\s*:/.test(line)) {
      assert.ok(!/(?<![\d.])(18|26|12\.5)px(?![\d])/.test(line), line);
    }
  }
});

test('G13o2: token sizes replace the literals one for one', () => {
  assert.equal((css.match(/font-size: var\(--text-px-18\);/g) || []).length, 6);
  assert.equal((css.match(/font-size: var\(--text-px-26\);/g) || []).length, 2);
  assert.equal((css.match(/font-size: var\(--text-px-12-5\);/g) || []).length, 2);
  const shorthand = (tok) => css.split('\n')
    .filter((line) => /^\s*font\s*:/.test(line) && line.includes(`var(${tok})`)).length;
  assert.equal(shorthand('--text-px-18'), 3);
  assert.equal(shorthand('--text-px-12-5'), 3);
});

test('G13o2: px font census drops to the blocked/unmatched tail', () => {
  let fontSize = 0; let shorthand = 0;
  for (const line of css.split('\n')) {
    let m = /^\s*font-size\s*:\s*([^;]+);/.exec(line);
    if (m) {
      fontSize += (m[1].replace(/var\([^()]*\)/g, '').match(/-?[\d.]+px/g) || []).length;
      continue;
    }
    m = /^\s*font\s*:\s*([^;]+);/.exec(line);
    if (m && /-?[\d.]+px/.test(m[1].replace(/var\([^()]*\)/g, ''))) shorthand += 1;
  }
  // Was 14 font-size / 9 shorthand before G13o2.
  assert.equal(fontSize, 0); // G13t8: 11.5px + 13.5px ride exact tokens
  assert.equal(shorthand, 0); // G13t8: shorthand 11.5px x3 ride --text-px-11-5
});

test('G13o2: tail literals ride exact tokens (G13t8), CRLF and hex unchanged', () => {
  assert.equal((css.match(/font-size: var\(--text-px-15\);/g) || []).length, 2); // G13t1
  assert.equal((css.match(/11\.5px/g) || []).length, 0); // G13t8
  assert.equal((css.match(/13\.5px/g) || []).length, 0); // G13t8
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
