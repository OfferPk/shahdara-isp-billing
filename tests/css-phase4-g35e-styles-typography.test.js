// CSS Phase 4 G35e — styles typography slice 1.
// Label/hint/meta/caption/subtitle/help/note text sits at the 12px
// label step (badges, pills, tags, chips and icons keep deliberate
// small sizes); clear amount/total values sit at the 16px step bold;
// description body text sits at the 14px step; exact-scale gaps
// resolve to space tokens, value-identical. The minified head
// (first eleven lines) is untouched, so sweeps start after it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const rest = css.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n');
const code = rest.replace(/\/\*[\s\S]*?\*\//g, '');

test('G35e label-like selectors have no sub-12px font-size', () => {
  const labelish = /label|hint|meta|caption|subtitle|help|note|eyebrow|kicker/i;
  const excluded = /badge|pill|tag|chip|icon/i;
  const small = /font-size:\s*(?:8|8\.5|9|9\.5|10|11|11\.5)px|font-size:\s*0\.(?:69|7|72)rem/;
  const offenders = [];
  for (const m of code.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (labelish.test(m[1]) && !excluded.test(m[1]) && small.test(m[2])) {
      offenders.push(m[1].trim().split('\n').pop().trim().slice(0, 80));
    }
  }
  assert.deepEqual(offenders, [], `sub-12 label text remains: ${offenders.slice(0, 8).join(' | ')}`);
});

test('G35e amounts and totals are 16px step, bold where added', () => {
  for (const sel of ['.recovery-amount>strong', '.home-budget-item-amount', '.totals-row.grand-total', '.mig-total-val', '#fhlFullHistoryList .payment-amount', '#fhlFullHistoryList .hist-amount', '.phv-price']) {
    const block = code.slice(code.indexOf(sel));
    const rule = block.slice(0, block.indexOf('}'));
    assert.ok(rule.includes('font-size:var(--text-md)') || rule.includes('font-size: var(--text-md)'), `${sel} at text-md`);
  }
  const strong = code.slice(code.indexOf('.customer-card-row-amount strong'));
  const rule = strong.slice(0, strong.indexOf('}'));
  assert.ok(rule.includes('font-size: var(--text-md)'), 'row amount at text-md');
  assert.ok(rule.includes('font-weight: 700'), 'row amount bold');
});

test('G35e description body text is 14px step', () => {
  for (const sel of ['.hea-annotation-form > p', '.digital-settings-desc']) {
    const block = code.slice(code.indexOf(sel));
    assert.ok(block.slice(0, block.indexOf('}')).includes('font-size: var(--text-sm)'), `${sel} at text-sm`);
  }
});

test('G35e exact-scale gaps resolve to space tokens', () => {
  const hard = [...code.matchAll(/(?:row-|column-)?gap:\s*([^;{}]+)[;}]/g)]
    .map((m) => m[1].trim())
    .filter((v) => v.split(/\s+/).every((t) => /^(?:0|4|8|10|12|16|20|24|28|32)(?:px)?$/.test(t)) && v.includes('px'));
  assert.deepEqual(hard, [], `hard exact gaps remain: ${hard.slice(0, 8).join(' | ')}`);
  assert.ok((code.match(/gap:\s*var\(--space-/g) || []).length >= 500, 'gaps tokenised');
});

test('G35e styles hex fence does not grow', () => {
  const distinct = new Set(code.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 625, `styles distinct hex ${distinct.size}`);
});
