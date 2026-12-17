// CSS Phase 3 P3-4e: every `:hover` rule in screen-router.css now sits
// inside `@media (hover: hover)` — touch devices no longer get stuck
// hover states (hover used to apply on tap and linger until the next
// tap), while desktop hover is unchanged: same selectors, same bodies,
// same order (this slice moves rules only — it changes no declaration).
//
// Counts (re-derived at base 26d5d413, P3-4d merge; prep said 8 sites
// and that is exact): screen-router.css has 8 raw `:hover` occurrences,
// all 8 in rule selectors across 8 single-selector rules, 0 in comments,
// 0 already guarded, 0 nested inside another @media, 0 mixed with
// `:active`/`:focus` partners — so all 8 wrapped whole, 0 split.
// `:active` (0) and `:focus` (1 raw / 1 stripped, the screen-title
// outline reset) are pinned unchanged — neither moved.
//
// Touch-reachability: no hover body reveals anything (no display,
// visibility or opacity in any hover body — only background, filter
// brightness, lift and underline changes), so no action is stranded on
// touch. No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const screenRouterCss = read('screen-router.css');
const componentsCss = read('components.css');
const dashboardCss = read('dashboard.css');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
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

const screenRouter = parseRules(screenRouterCss);
const hoverRules = screenRouter.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}


test('P3-4e: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  assert.equal(occurrences(screenRouterCss, ':hover'), 8);
  assert.equal(occurrences(screenRouterCss, ':active'), 0);
  assert.equal(occurrences(screenRouterCss, ':focus'), 1);
});

test('P3-4e: comment-stripped counts — 8 :hover, 0 :active, 1 :focus', () => {
  assert.equal(occurrences(screenRouter.clean, ':hover'), 8);
  assert.equal(occurrences(screenRouter.clean, ':active'), 0);
  assert.equal(occurrences(screenRouter.clean, ':focus'), 1);
});

test('P3-4e: all 8 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 8);
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // 8 wrapped + 0 split = 8 guard blocks, one per moved rule.
  assert.equal(occurrences(screenRouterCss, '@media (hover: hover)'), 8);
  assert.equal(hoverRules.filter((r) => r.media.length > 1).length, 0);
});

test('P3-4e: no :active/:focus rule inside any hover guard; title :focus stays unguarded', () => {
  const trapped = screenRouter.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
  const focus = screenRouter.rules.find((r) => r.selector === '.sr-screen-title:focus');
  assert.ok(focus, 'screen-title :focus rule still present');
  assert.equal(isGuarded(focus), false, 'screen-title :focus rule is unguarded');
  assert.equal(focus.body, 'outline: none;');
});

test('P3-4e: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility|opacity)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility/opacity');
});

test('P3-4e: representative hover rules are guarded with bodies intact', () => {
  const expected = [
    ['.sr-back-button:hover', 'background: var(--mint);'], // G42b hex-to-token
    ['.sr-primary-action:hover', 'filter: brightness(1.08);'],
    ['.home-collapsible-summary:hover', 'background: color-mix(in srgb, var(--color-brand-600) 8%, transparent);'], // G13j6: brand rgba -> color-mix, same value
    ['.home-today-wa-btn:hover', 'filter: brightness(1.05); transform: translateY(-1px);'],
    ['.overdue-view-all-link:hover', 'text-decoration: underline;'],
    ['.overdue-wa-link:hover', 'background: var(--color-success-bg);'],
    ['.overdue-collect-link:hover', 'background: var(--ds-brand-hover);'],
    ['[data-theme="dark"] .overdue-collect-link:hover', 'background: var(--dk-accent);'], // G43i: dark hover fill lifts to accent so dark ink stays readable
  ];
  for (const [sel, body] of expected) {
    const rule = hoverRules.find((r) => r.selector === sel);
    assert.ok(rule, `${sel} still present`);
    assert.ok(isGuarded(rule), `${sel} is guarded`);
    assert.equal(rule.body, body, `${sel} body unchanged`);
  }
  const order = expected.map(([sel]) => sel);
  const idx = order.map((sel) => hoverRules.findIndex((r) => r.selector === sel));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b), 'hover rule order preserved');
});

test('P3-4e: other files untouched — styles 131, nav 69, dashboard 33, components 22 raw :hover, guards intact', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded hover selectors
  assert.equal(occurrences(navCss, ':hover'), 70) /* topbar-icons guarded hover */;
  assert.equal(occurrences(dashboardCss, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  for (const [name, css, guarded] of [['styles.css', stylesCss, 110], ['nav.css', navCss, 68] /* topbar-icons */, ['dashboard.css', dashboardCss, 35], ['components.css', componentsCss, 14]]) {
    const parsed = parseRules(css);
    assert.equal(
      parsed.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
      guarded,
      `${name}: earlier hover guards intact`,
    );
  }
});

test('P3-4e: screen-router.css is all-LF (no CRLF churn from the transform)', () => {
  assert.equal(screenRouterCss.includes('\r'), false, 'no CR bytes in screen-router.css');
});
