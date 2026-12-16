// CSS Phase 4 G35c — dashboard typography + spacing tokens.
// Label/meta floor: no dashboard text below the 12px label step
// (table heads keep the deliberate 11px table-head token). Amounts
// sit at the 16px step, bold. Exact-scale gaps resolve to space
// tokens, value-identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'dashboard.css'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('G35c no dashboard font declaration below the label floor', () => {
  const small = code.match(/font(?:-size)?:\s*(?:\d+\s+)?(?:[0-9]|10|11)(?:\.\d+)?px/g) || [];
  assert.deepEqual(small, [], `sub-12px declarations remain: ${small.join(', ')}`);
  assert.ok(!/font-size:\s*11\.5px/.test(code), 'no 11.5px remains');
});

test('G35c table head keeps the deliberate table-head token', () => {
  // G13n1: leading rides its exact-value token; value unchanged.
  assert.ok(code.includes('font: 700 var(--text-table-head)/var(--leading-1-3)'), 'modal table head uses table-head token');
});

test('G35c amounts and totals are 16px step, bold', () => {
  for (const cls of ['recent-payment-amount', 'revleak-amount', 'advance-holder-amount', 'upsell-gain', 'advance-holders-total']) {
    const block = code.slice(code.indexOf(`.${cls} {`));
    const rule = block.slice(0, block.indexOf('}'));
    assert.ok(rule.includes('font-size: var(--text-md)'), `${cls} at text-md`);
    assert.ok(rule.includes('font-weight: 700'), `${cls} bold`);
  }
  for (const cls of ['upsell-total', 'revleak-total', 'winback-total']) {
    assert.ok(code.includes(`.${cls}`), cls);
    const block = code.slice(code.indexOf(`.${cls} {`));
    assert.ok(block.slice(0, block.indexOf('}')).includes('font: 700 var(--text-md)'), `${cls} shorthand text-md bold`);
  }
});

test('G35c exact-scale gaps resolve to space tokens', () => {
  const hard = code.match(/gap:\s*(?:4|8|10|12)px(?=\s*[;}])/g) || [];
  assert.deepEqual(hard, [], `hard exact gaps remain: ${hard.join(', ')}`);
  assert.ok((code.match(/gap: var\(--space-2-5\)/g) || []).length >= 20, '10px gaps tokenised');
});

test('G35c hex fence holds at the G28b level', () => {
  const distinct = new Set(code.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 81, `dashboard distinct hex ${distinct.size} exceeds fence`);
});
