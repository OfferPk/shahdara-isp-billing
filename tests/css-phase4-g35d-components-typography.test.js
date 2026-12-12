// CSS Phase 4 G35d — components typography + spacing tokens.
// Label/meta floor: no components text below the 12px label step
// (table heads keep the deliberate table-head token). Amounts sit
// at the 16px step, bold. Exact-scale gap/padding/margin/radius
// values resolve to tokens, value-identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'components.css'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('G35d no components font declaration below the label floor', () => {
  const small = code.match(/font(?:-size)?:\s*(?:\d+\s+)?(?:[0-9]|10|11)(?:\.\d+)?px/g) || [];
  assert.deepEqual(small, [], `sub-12px declarations remain: ${small.join(', ')}`);
});

test('G35d amounts and totals are 16px step, bold', () => {
  for (const cls of ['commission-totals', 'billing-register-totals', 'collection-velocity-total', 'vel-row-amount', 'field-dispatch-total', 'field-mode-advance-amount']) {
    const block = code.slice(code.indexOf(`.${cls} {`));
    const rule = block.slice(0, block.indexOf('}'));
    assert.ok(rule.includes('font-size: var(--text-md)'), `${cls} at text-md`);
  }
  const strong = code.slice(code.indexOf('.billing-cycle-totals p strong {'));
  assert.ok(strong.slice(0, strong.indexOf('}')).includes('font-size: var(--text-md)'), 'cycle total strong at text-md');
  assert.ok(strong.slice(0, strong.indexOf('}')).includes('font-weight: 700'), 'cycle total strong bold');
});

test('G35d exact-scale spacing resolves to space tokens', () => {
  const hard = code.match(/(?:gap|padding|margin)(?:-[a-z]+)?:\s*[^;{}]*\b(?:4|8|10|12|16|20|24|28|32)px/g) || [];
  assert.deepEqual(hard, [], `hard exact spacing remains: ${hard.slice(0, 8).join(' | ')}`);
  assert.ok((code.match(/gap: var\(--space-2\)/g) || []).length >= 100, '8px gaps tokenised');
});

test('G35d exact-scale radius resolves to radius tokens', () => {
  const hard = code.match(/border(?:-[a-z]+)*-radius:\s*[^;{}]*\b(?:8|10|12|14|18|24|999|9999)px/g) || [];
  assert.deepEqual(hard, [], `hard exact radius remains: ${hard.slice(0, 8).join(' | ')}`);
});

test('G35d components hex stays zero', () => {
  const distinct = new Set(code.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0, `components distinct hex ${distinct.size}`);
});
