// CSS Phase 4 G33g — nav italic deletion + hex audit. No italic
// @font-face exists and font-synthesis is none, so the three
// font-style: italic note lines already rendered upright; deleting
// them is a visual no-op. The WhatsApp brand hex now rides its
// exact token (defined once, never redefined for dark). The two
// dark-scoped sky hexes have no exact token and stay, disclosed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G33g: no italic remains in nav.css', () => {
  assert.ok(!/italic/.test(css), 'dead italic lines deleted');
  for (const sel of ['.route-visit-note', '.pending-promise-note',
    '.route-stop-note-info']) {
    assert.ok(css.includes(sel), `${sel} rule kept`);
  }
});

test('G33g: WhatsApp hex rides its exact token', () => {
  assert.ok(!css.toLowerCase().includes('#25d366'), 'literal gone');
  assert.ok(css.includes('background: var(--small-whatsapp-bright);'));
  const defs = tokens.match(/--small-whatsapp-bright\s*:/g) || [];
  assert.equal(defs.length, 1, 'token defined once, no dark redefinition');
  assert.ok(/--small-whatsapp-bright:\s*#25d366;/.test(tokens),
    'token holds the exact former literal');
});

test('G33g: nav distinct hex census is the audited tail', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  // G13s0: 2 -> 0, both sky hexes ride their named tokens.
  assert.equal(distinct.size, 0, `nav.css has ${distinct.size} distinct hex`);
  for (const h of ['#93c5fd', '#7dd3fc']) {
    assert.ok(!css.toLowerCase().includes(h),
      `${h} migrated to its named token in G13s0`);
  }
});

test('G33g: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G33g: nav important census unchanged', () => {
  // G13m4: 23 -> 21, two duplicate hidden guards removed.
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
