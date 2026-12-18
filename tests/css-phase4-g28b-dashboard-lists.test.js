// CSS Phase 4 G28b — dashboard list performance (4b-9, 31-2) +
// status tail. Every dashboard scroll container contains its
// overscroll; long-list rows get content-visibility: auto with
// contain-intrinsic-size auto <probe-measured content-box height>
// so offscreen rows skip rendering and the browser remembers each
// row's real height after first paint. Dashboard status badges take
// the ds-status variant colours (components.css) with local
// geometry kept; the ds tokens carry dark values, so the legacy
// dark twins are gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}

const dash = () => rules(read('dashboard.css'));

test('G28b: every dashboard scroll container contains its overscroll', () => {
  const missing = [];
  for (const [sel, body] of dash()) {
    if (/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(body)
      && !/overscroll-behavior/.test(body)) {
      missing.push(sel);
    }
  }
  assert.deepEqual(missing, []);
});

test('G28b: x-containers contain x, y-containers contain both', () => {
  const all = dash();
  const bySel = { get: (sel) => (all.find(([s2, b]) => s2 === sel
    && /overscroll-behavior/.test(b)) || [])[1] };
  for (const sel of ['.dashboard-charts-tabs', '.chart-actions-scroll',
    '.otdr-modal-chart-wrap', '.worklist-tabs', '.staff-perf-svg-host',
    '.staff-perf-table-wrap', '.recent-payments-filters']) {
    assert.match(bySel.get(sel), /overscroll-behavior-x:\s*contain/, sel);
  }
  for (const sel of ['.dashboard-modal-table-wrap', '.briefing-slip-wrapper',
    '#worklistRulesPane', '.worklist-list', '.staff-perf-modal-body']) {
    assert.match(bySel.get(sel), /overscroll-behavior:\s*contain/, sel);
  }
});

test('G28b: long-list rows skip offscreen rendering', () => {
  const rows = [
    ['.worklist-item', 'calc\\(var\\(--btn-min-h\\) - var\\(--space-0-25\\)\\)'], // G14g7: exact sum
    ['.advance-holder-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.expired-hold-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.hwaudit-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.revleak-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.upsell-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.winback-row', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
    ['.power-outage-item', 'calc\\(var\\(--space-8\\) \\+ var\\(--space-1-5\\)\\)'], // slot4 intrinsic 38px
  ];
  const all = dash();
  const bySel = { get: (sel) => (all.find(([s2, b]) => s2 === sel
    && /content-visibility/.test(b)) || [])[1] };
  for (const [sel, size] of rows) {
    const body = bySel.get(sel);
    assert.ok(body, `${sel} rule exists`);
    assert.match(body, /content-visibility:\s*auto/, `${sel} cv auto`);
    assert.match(
      body,
      new RegExp(`contain-intrinsic-size:\\s*auto ${size}`),
      `${sel} intrinsic ${size}`,
    );
  }
});

test('G28b: dashboard badges take ds-status variant colours', () => {
  const all = dash();
  const bySel = { get: (sel) => (all.find(([s2]) => s2 === sel) || [])[1] };
  const pairs = [
    ['.worklist-tag-cleared', '--ds-success-bg', '--ds-success'],
    ['.worklist-tag-overdue', '--ds-danger-bg', '--ds-danger'],
    ['.status-pill.status-active', '--ds-success-bg', '--ds-success'],
    ['.status-pill.status-offline', '--ds-danger-bg', '--ds-danger'],
    ['.worklist-cust-badge', '--surface-soft', '--muted'],
  ];
  for (const [sel, bg, fg] of pairs) {
    const body = bySel.get(sel);
    assert.ok(body, `${sel} rule exists`);
    assert.match(body, new RegExp(`background:\\s*(?:color-mix\\(in srgb, )?var\\(${bg}\\)`), `${sel} bg`); // slot4 badge pairs: status-active bg rides the 60% mix
    assert.match(body, new RegExp(`color:\\s*var\\(${fg}\\)`), `${sel} color`);
  }
});

test('G28b: legacy dark twins deleted, ds tokens carry dark', () => {
  const css = read('dashboard.css');
  for (const sel of ['.worklist-cust-badge', '.worklist-tag-overdue',
    '.worklist-tag-cleared', '.status-pill.status-active',
    '.status-pill.status-offline']) {
    assert.ok(
      !css.includes(`[data-theme="dark"] ${sel} {`),
      `no dark twin for ${sel}`,
    );
  }
});
