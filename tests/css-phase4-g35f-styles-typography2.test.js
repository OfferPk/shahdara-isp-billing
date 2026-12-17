// CSS Phase 4 G35f — styles typography slice 2.
// Remaining live label families (dt terms, empty/none states, summary
// lines, sub lines, lbl labels, known-as lines, field errors and
// profile instruction paragraphs) sit at the 12px label step.
// Dead sub-12 declarations that a later rule already overrides to
// 12px or more stay untouched, as do print, thermal, receipt,
// badge, pill, tag, chip and icon sizes. Three due/collected amount
// values move to the 16px step. The minified head (first eleven
// lines) is untouched, so sweeps start after it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const rest = css.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n');
const code = rest.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleFor(sel) {
  // Any rule whose selector list contains sel exactly and that sets
  // the expected step counts; earlier/later overrides for other
  // properties do not hide the typography rule.
  const want = sel.replace(/ \{$/, '');
  const bodies = [];
  for (const m of code.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const parts = m[1].split(',').map((x) => x.trim().split('\n').pop().trim());
    if (parts.includes(want)) bodies.push(m[2]);
  }
  assert.ok(bodies.length > 0, `${sel} exists`);
  return bodies.join('\n');
}

test('G35f dt, empty and summary families sit at the label step', () => {
  for (const sel of ['.backup-summary dt', '.profile-readonly-field dt', '.customer-lifetime-grid dt', '.installations-card-figures dt', '.empty-state', '.business-health-empty', '.oqs-empty', '.fch-summary', '.oqs-summary', '.profile-section-summary', '.area-intel-card-summary']) {
    assert.ok(ruleFor(sel).includes('font-size: var(--text-xs)') || ruleFor(sel).includes('font-size:var(--text-xs)'), `${sel} at text-xs`);
  }
});

test('G35f sub, lbl and known-as lines sit at the label step', () => {
  for (const sel of ['.customer-card-row-sub', '.aging-kpi-sub', '.mom-kpi-sub', '.pnl-kpi-sub', '.wada-cust-sub', '.billing-group-sub', '.preview-lbl', '.ribbon-lbl', '.mig-total-lbl', '.prorata-lbl', '.customer-known-as', '.global-result-known-as', '.fcs-known-as']) {
    assert.ok(ruleFor(sel).includes('font-size: var(--text-xs)') || ruleFor(sel).includes('font-size:var(--text-xs)'), `${sel} at text-xs`);
  }
});

test('G35f errors and profile instruction text sit at the label step', () => {
  for (const sel of ['.field-error', '.qc-phone-error', '.profile-gate-access-instruction p', '.profile-standing-instruction p', '.profile-freshness-stamp p', '.recovery-no-contact', '.global-result-no-match']) {
    assert.ok(ruleFor(sel).includes('font-size: var(--text-xs)') || ruleFor(sel).includes('font-size:var(--text-xs)'), `${sel} at text-xs`);
  }
});

test('G35f due and collected amounts sit at the 16px step', () => {
  for (const sel of ['.qc-due-val {', '.fcs-dues-val {', '.rqp-collected-amount {']) {
    assert.ok(ruleFor(sel).includes('font-size: var(--text-md)') || ruleFor(sel).includes('font-size:var(--text-md)'), `${sel} at text-md`);
  }
});

test('G35f styles hex fence does not grow', () => {
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).map((h) => h.toLowerCase()));
  assert.ok(distinct.size <= 644, `styles distinct hex ${distinct.size} within fence`);
});
