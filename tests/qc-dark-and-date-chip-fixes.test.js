// Quick Collect phone/dark fixes (bug-log 2026-12-17, slot4):
// date-chip label overflow at 360px, step/method badges and the
// Other method button unreadable in dark, and the dark filter
// pill selected state lost to later tint rules. The overrides
// live in bulk-collect.css (Plan 548 already hosts QC rules
// there; it loads after styles.css so equal-specificity ties
// win) while styles.css is busy in other slots. Token-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const bulk = strip(read('bulk-collect.css'));
const styles = strip(read('styles.css'));
const index = read('index.html');
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('QC date chip wraps instead of overflowing its cell on phones', () => {
  assert.ok(bulk.includes('@media (max-width: 480px) {\n  #quickCollectModal .qc-date-chip {\n    white-space: normal;'));
  assert.ok(bulk.includes('line-height: var(--leading-1-15);'));
  assert.ok(bulk.includes('padding-inline: var(--space-1);'));
  // Base rule keeps nowrap for wider screens (quick-collect-polish pin).
  assert.ok(styles.includes('white-space: nowrap;\n  border-radius: 6px;'));
});

test('QC step and Cash/Other method badges ride the flipping slate fill', () => {
  assert.ok(bulk.includes('.qc-step-badge, .qc-method-badge--cash, .qc-method-badge--other {\n  background: var(--color-slate-100);\n}'));
  // Light value is the old fixed fill; dark value flips to a dark surface.
  assert.ok(tokens.includes('--color-slate-100: #f1f5f9;'));
  assert.ok(tokens.includes('--color-slate-100: #1e293b;'));
});

test('QC Other method button is readable in dark, active state kept', () => {
  assert.ok(bulk.includes('[data-theme="dark"] .bwb-other:not(.is-active) {\n  background: var(--dk-bg);\n  color: var(--dk-ink);\n}'));
  assert.ok(styles.includes('.bwb-other.is-active {'));
});

test('QC dark filter pill selected state beats the later tint rules', () => {
  const rule = '[data-theme="dark"] #quickCollectModal .quick-collect-filter-chip.is-active {\n  background: var(--ds-brand);\n  border-color: var(--ds-brand);\n  color: var(--color-neutral-0);\n}';
  assert.ok(bulk.includes(rule));
  // Same specificity as the styles.css tints, so load order decides:
  // bulk-collect.css must stay linked after styles.css.
  assert.ok(index.indexOf('bulk-collect.css') > index.indexOf('styles.css'));
  assert.ok(styles.includes('[data-theme="dark"] #quickCollectModal .quick-collect-filter-chip.qc-filter-high {'));
});

test('QC override tokens stay defined, no hex enters bulk-collect', () => {
  for (const t of ['--leading-1-15', '--space-1', '--color-slate-100',
    '--dk-bg', '--dk-ink', '--ds-brand', '--color-neutral-0']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
  assert.equal((bulk.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
