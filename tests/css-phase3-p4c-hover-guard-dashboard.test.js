// CSS Phase 3 P3-4c: every `:hover` rule in dashboard.css now sits inside
// `@media (hover: hover)` — touch devices no longer get stuck hover states
// (hover used to apply on tap and linger until the next tap), while desktop
// hover is unchanged: same selectors, same bodies, same order, same
// durations/easing (this slice moves rules only — it changes no declaration).
//
// Counts (re-derived at base f5f5302a, P3-4b merge; prep said 33 at the old
// base and the count held exactly): dashboard.css has 33 raw `:hover`
// occurrences = 32 in rule selectors (one rule, `.bar-billed:hover,
// .bar-collected:hover`, holds 2) + 0 in comments — no comment mentions
// :hover, and no comment precedes any hover rule. 32 `:hover` rules, 0
// already guarded, 32 moved, 0 mixed (no `:focus`/`:active`/selected
// partner shares a selector list with a hover rule), 0 nested inside
// another @media. Raw counts are pinned because moving a rule cannot change
// them; the comment-stripped counts are pinned too so a future comment edit
// cannot silently shift the numbers. `:active` (4 raw / 3 stripped — one
// :active lives in a comment) and `:focus` (9 raw / 9 stripped) are pinned
// unchanged — neither was moved.
//
// Touch-reachability: no hover body reveals anything (no display/visibility
// in any hover body) — the only opacity changes are dims (0.85–0.95, all
// from visible bases), not reveals — so no action is stranded on touch.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const dashboardCss = read('dashboard.css');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const componentsCss = read('components.css');

// Strip /* */ comments but keep offsets (newlines preserved, other chars
// blanked) so rule positions stay comparable to the raw file.
function stripComments(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '/' && s[i + 1] === '*') {
      const j = s.indexOf('*/', i + 2);
      const end = j === -1 ? s.length : j + 2;
      out += s.slice(i, end).replace(/[^\n]/g, ' ');
      i = end;
    } else {
      out += s[i];
      i += 1;
    }
  }
  return out;
}

// Char-walk parser: every rule with its selector, whitespace-collapsed body,
// and enclosing @media stack.
function parseRules(css) {
  const clean = stripComments(css);
  const stack = [];
  const mediaStack = [];
  const rules = [];
  let headerStart = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (c === '{') {
      const header = clean.slice(headerStart, i);
      if (header.trim().startsWith('@media')) {
        stack.push({ kind: 'media', header: header.trim() });
        mediaStack.push(header.trim());
      } else if (header.trim().startsWith('@')) {
        stack.push({ kind: 'at', header: header.trim() });
      } else {
        stack.push({ kind: 'rule', header, open: i, media: [...mediaStack] });
      }
      headerStart = i + 1;
    } else if (c === '}') {
      const fr = stack.pop();
      if (fr && fr.kind === 'media') mediaStack.pop();
      else if (fr && fr.kind === 'rule') {
        rules.push({
          selector: fr.header.split(/\s+/).join(' ').trim(),
          body: css.slice(fr.open + 1, i).split(/\s+/).join(' ').trim(),
          media: fr.media,
        });
      }
      headerStart = i + 1;
    } else if (c === ';' && stack.length === 0) {
      headerStart = i + 1;
    }
  }
  return { clean, rules };
}

const dashboard = parseRules(dashboardCss);
const hoverRules = dashboard.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}

test('P3-4c: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  assert.equal(occurrences(dashboardCss, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(dashboardCss, ':active'), 4);
  assert.equal(occurrences(dashboardCss, ':focus'), 14); // slot4 focus ring: five inset-ring selectors
});

test('P3-4c: comment-stripped counts — 32 :hover, 3 :active, 9 :focus', () => {
  assert.equal(occurrences(dashboard.clean, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(dashboard.clean, ':active'), 3);
  assert.equal(occurrences(dashboard.clean, ':focus'), 14); // slot4 focus ring
});

test('P3-4c: all 31 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 35); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // 32 wrapped + 0 split = 32 guard blocks, one per moved rule.
  assert.equal(occurrences(dashboardCss, '@media (hover: hover)'), 32); // G43k: one shared guard block for the 4 dark hover twins.
  // No guard nests inside another @media in dashboard.css (none of the
  // hover rules lived inside one at base).
  assert.equal(hoverRules.filter((r) => r.media.length > 1).length, 0);
});

test('P3-4c: no :active/:focus rule inside any hover guard', () => {
  const trapped = dashboard.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
});

test('P3-4c: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility');
  // The only opacity changes are dims (0.85–0.95 from visible bases),
  // never a hidden -> visible reveal.
  const opacityRules = hoverRules.filter((r) => /\bopacity\s*:/.test(r.body));
  assert.equal(opacityRules.length, 6);
  assert.deepEqual(
    opacityRules.map((r) => r.selector).sort(),
    [
      '.bar-billed:hover, .bar-collected:hover',
      '.cohort-card:hover',
      '.donut-slice:hover',
      '.heatmap-area-row:hover',
      '.margin-row:hover rect',
      '.method-legend-row:hover',
    ],
  );
});

test('P3-4c: representative hover rules are guarded with bodies intact', () => {
  // Spot-checks across the file (top, middle, bottom + dark variant):
  // same selectors, same bodies as at base, now guarded.
  const expected = [
    ['.quick-action-tile:hover', 'transform: translateY(calc(-1 * var(--space-0-5))); border-color: var(--green); box-shadow: var(--dash-shadow-6-16-brand9);'], // G14g1: nudge rides the step; G13t0: exact-value dash-shadow token, same computed shadow
    ['[data-theme="dark"] .quick-action-tile:hover', 'background: var(--surface-soft); border-color: var(--color-brand-500); box-shadow: var(--dash-shadow-6-18-black35);'], // G13t0: exact-value dash-shadow token, same computed shadow
    ['.home-primary-btn:hover', 'transform: translateY(calc(-1 * var(--space-0-5))); box-shadow: var(--dash-shadow-6-18-brand12);'], // G13t5: exact-value dash-shadow token, same computed shadow
    ['.worklist-item:hover', 'border-color: var(--line-strong);'],
  ];
  for (const [sel, body] of expected) {
    const rule = hoverRules.find((r) => r.selector === sel);
    assert.ok(rule, `${sel} still present`);
    assert.ok(isGuarded(rule), `${sel} is guarded`);
    assert.equal(rule.body, body, `${sel} body unchanged`);
  }
  // Order preserved: rules appear in the same order as at base.
  const order = ['.quick-action-tile:hover', '.daily-slip-btn:hover', '.home-primary-btn:hover', '.worklist-item:hover', '.staff-perf-table tr:hover'];
  const idx = order.map((sel) => hoverRules.findIndex((r) => r.selector === sel));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b), 'hover rule order preserved');
});

test('P3-4c: other files untouched — styles 131, nav 69, components 22 raw :hover', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded hover selectors
  // G43j: +1 guarded dark hover twin (sheet-context-clear) in nav.css.
  assert.equal(occurrences(navCss, ':hover'), 70) /* topbar-icons guarded hover */;
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  // styles.css keeps its 110 guarded hover rules from P3-4a + G20, nav.css its
  // 66 from P3-4b, and components.css its 14 from P3-4d (2026-12-11) —
  // components' guard is pinned by
  // tests/css-phase3-p4d-hover-guard-components.test.js.
  const styles = parseRules(stylesCss);
  assert.equal(
    styles.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
    110, // G20: +4 guarded rules
    'styles.css: P3-4a guards intact',
  );
  const nav = parseRules(navCss);
  assert.equal(
    nav.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
    68, /* topbar-icons guarded hover */
    'nav.css: P3-4b guards intact',
  );
  const components = parseRules(componentsCss);
  assert.equal(
    components.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
    14,
    'components.css: P3-4d guards intact',
  );
});

test('P3-4c: dashboard.css is all-LF (no CRLF churn from the transform)', () => {
  assert.equal(dashboardCss.includes('\r'), false, 'no CR bytes in dashboard.css');
});
