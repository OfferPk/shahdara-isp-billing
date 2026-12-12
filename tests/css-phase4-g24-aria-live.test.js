// CSS Phase 4 G24 — aria-live + display:contents audit (39-2, 37-3b, 4h-5).
//
// Audit on base 26ba5811: 109 aria-live regions in index.html, 28 more
// occurrences in JS templates. The live region + :empty{display:none}
// overlap in styles.css was exactly four: .owner-command-answer,
// .performance-explanation, #expenseTableCount, .install-live-calc.
// display:none removes an empty region from the accessibility tree, so
// screen readers can miss the first text inserted into it. Those four
// now use the sr-only clip while empty: still no visual box, but the
// region stays present so the announcement fires. Non-live :empty
// rules keep display:none (nothing to announce).
//
// display:contents verdict (37-3b): exactly two real rules, both in
// styles.css, both the Quick Collect day-target host + inner wrapper,
// deliberate and commented there; pinned below so no new one sneaks in
// unreviewed (display:contents can drop semantics in some browsers).
//
// Known tails outside this lane, documented for the parent:
// - components.css .qc-uptime-line:empty{display:none} overlaps the
//   live #quickCollectUptimeLine (components lane).
// - Live regions that start with the hidden attribute (toast, offline
//   banner, several status lines) toggle hidden from JS; announcement
//   timing there is an HTML/JS question, not CSS.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const LIVE_EMPTY = [
  '.owner-command-answer:empty',
  '.performance-explanation:empty',
  '#expenseTableCount:empty',
  '.install-live-calc:empty',
];

test('G24: the four live regions are clipped while empty, never display:none', () => {
  for (const sel of LIVE_EMPTY) {
    const i = styles.indexOf(sel);
    assert.ok(i >= 0, sel + ' rule exists');
    const body = styles.slice(styles.indexOf('{', i) + 1, styles.indexOf('}', i));
    assert.ok(!/display\s*:\s*none/.test(body), sel + ' must not display:none a live region');
    assert.match(body, /position\s*:\s*absolute/, sel + ' clipped out of flow');
    assert.match(body, /clip\s*:\s*rect\(0,0,0,0\)/, sel + ' sr-only clip');
    assert.match(body, /width\s*:\s*1px/, sel + ' 1px box');
  }
});

test('G24: each clipped selector really is an aria-live region in index.html', () => {
  for (const id of ['ownerCommandAnswer', 'performanceExplanation', 'expenseTableCount', 'installLiveCalc']) {
    const tag = html.match(new RegExp('<[^>]*id="' + id + '"[^>]*>'));
    assert.ok(tag, id + ' present');
    assert.match(tag[0], /aria-live="polite"/, id + ' is a polite live region');
    assert.match(tag[0], /role="status"/, id + ' carries role=status');
  }
});

test('G24: no other styles.css :empty rule hides a live region', () => {
  const liveIds = new Set([...html.matchAll(/<[^>]*aria-live[^>]*>/g)]
    .map((m) => (m[0].match(/id="([^"]*)"/) || [])[1]).filter(Boolean));
  const liveClasses = new Set([...html.matchAll(/<[^>]*aria-live[^>]*>/g)]
    .flatMap((m) => ((m[0].match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/)).filter(Boolean));
  for (const m of styles.matchAll(/([^{}]+):empty\s*\{([^}]*)\}/g)) {
    if (!/display\s*:\s*none/.test(m[2])) continue;
    const sel = m[1].trim();
    for (const id of liveIds) assert.ok(!sel.includes('#' + id), sel + ' hides live #' + id);
    for (const cls of liveClasses) {
      assert.ok(!new RegExp('\\.' + cls + '(?![\\w-])').test(sel), sel + ' hides live .' + cls);
    }
  }
});

test('G24: non-live :empty rules keep display:none (no visual change)', () => {
  for (const sel of ['.backup-conflict-list:empty', '.package-history-list:empty',
    '.qc-handling-note-box:empty', '.analytics-card-badge:empty']) {
    const i = styles.indexOf(sel);
    assert.ok(i >= 0, sel + ' kept');
    assert.match(styles.slice(i, styles.indexOf('}', i)), /display\s*:\s*none/, sel + ' still hides');
  }
});

test('G24: display:contents stays exactly the two deliberate day-target rules', () => {
  const rules = [...styles.matchAll(/([^{}]+)\{\s*display:\s*contents;?\s*\}/g)]
    .map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim());
  assert.deepEqual(rules.sort(), [
    '.qc-round-banner #dtpDailyTargetProgress',
    '.qc-round-banner .dtp-daily-target-progress',
  ]);
});

test('G24: sr-only utility exists for icon-only names (4h-5 audit pin)', () => {
  assert.match(styles, /\.sr-only\{position:absolute;width:1px;height:1px/);
  const live = (html.match(/aria-live/g) || []).length;
  assert.ok(live >= 100, 'live-region census sane: ' + live);
});
