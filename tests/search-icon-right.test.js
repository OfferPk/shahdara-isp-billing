// User 2026-12-15: global search magnifier must sit on the RIGHT side
// of the search bar; on the left it cut typed words (the <=380px rule
// also reset the input padding, so text ran under the icon at 360px).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const styles = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

test('search icon right: icon is physical-right inside its own field wrapper', () => {
  assert.ok(page.includes('<div class="global-search-field"><span class="global-search-icon"'),
    'icon+input wrapped so the icon anchors to the input, not the Clear button');
  assert.ok(styles.includes('.global-search-field{position:relative;flex:1 1 auto;min-width:0;display:flex}'));
  assert.ok(styles.includes('.global-search-icon{position:absolute;right:11px;'),
    'icon 11px from the right edge in both LTR and RTL');
  assert.ok(!styles.includes('.global-search-icon{position:absolute;inset-inline-start'),
    'old start-edge icon position gone');
});

test('search icon right: input text clears the icon on the right', () => {
  const inputRule = styles.slice(styles.indexOf('.global-search-control input{'),
    styles.indexOf('}', styles.indexOf('.global-search-control input{')) + 1);
  assert.ok(inputRule.includes('padding:0 36px 0 11px'),
    '36px right padding: 11px offset + 15px icon + 10px clear');
});

test('search icon right: 360px rule keeps the right clearance', () => {
  // G13v8: the 360 topbar block aligned to 380, so anchor on the
  // DS-0 380 block that carries the search rule, not the first 380.
  const small = styles.slice(styles.indexOf('@media (max-width: 380px) {\n  .topbar { padding: 0 6px;'));
  const rule = small.match(/\.global-search-control input \{([^}]*)\}/)[1];
  assert.match(rule, /padding-right: 36px;/);
  assert.ok(!rule.includes('padding-inline:'), 'no shorthand reset that cuts words under the icon');
});

test('search icon right: Clear button preserved beside the field', () => {
  assert.ok(page.includes('</div><button id="clearGlobalSearch"'),
    'Clear stays a sibling after the field wrapper');
  assert.ok(styles.includes('#clearGlobalSearch[hidden]{display:none}'));
});
