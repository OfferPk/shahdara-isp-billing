// CSS Phase 4 G42g — nav hex tail 3. The remaining deliberate tail
// from G42e now rides tokens: exact stable tokens for the mint text
// and offline border, dark-value tokens inside dark rules (ds
// success/warning-bg/danger-bg), stable tokens for the always-dark
// simulator wraps and sky border, and light tokens where a dark
// override already governs. Only sky text with no near token and
// the WhatsApp brand hex remain. No new hex; CRLF preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42g: nav distinct hex fence is the migrated census', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0, `nav.css has ${distinct.size} distinct hex`); // G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0
});

test('G42g: exact/stable families ride their tokens', () => {
  for (const t of ['--phs-dues-zero-border', '--td-risk-moderate-deep',
    '--color-info', '--color-emerald-light', '--ds-strip-blue',
    '--color-neutral-900', '--color-success']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
    assert.ok(css.includes(`var(${t})`), `nav.css uses var(${t})`);
  }
});

test('G42g: dark-rule and overridden-base families ride ds/text tokens', () => {
  for (const t of ['--ds-success', '--ds-warning-bg', '--ds-danger-bg',
    '--ds-danger-strong', '--text', '--color-danger']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
    assert.ok(css.includes(`var(${t})`), `nav.css uses var(${t})`);
  }
});

test('G42g: deliberate hex tail stays, migrated hex is gone', () => {
  // G13s0: sky tail migrated to named tokens, hex census now zero.
  for (const h of ['#93c5fd', '#7dd3fc']) {
    assert.ok(!css.toLowerCase().includes(h), `${h} migrated in G13s0`);
  }
  for (const h of ['#a7f3d0', '#5eead4', '#38bdf8', '#090d16', '#0b1329',
    '#111827', '#9b2c2c', '#0d9488', '#f87171', '#78350f', '#5c2020']) {
    assert.ok(!css.toLowerCase().includes(h), `${h} migrated away`);
  }
});

test('G42g: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
