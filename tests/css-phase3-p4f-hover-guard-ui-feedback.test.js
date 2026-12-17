// CSS Phase 3 P3-4f: every `:hover` rule in ui-feedback.css now sits
// inside `@media (hover: hover)` — touch devices no longer get stuck
// hover states (hover used to apply on tap and linger until the next
// tap), while desktop hover is unchanged: same selectors, same bodies,
// same order (this slice moves rules only — it changes no declaration).
//
// Counts (re-derived at base 56cbae10, P3-4e merge; prep said 4 sites
// and that is exact): ui-feedback.css has 4 raw `:hover` occurrences,
// all 4 in rule selectors across 4 single-selector rules, 0 in comments,
// 0 already guarded, 0 nested inside another @media, 0 mixed with
// `:active`/`:focus` partners — so all 4 wrapped whole, 0 split.
// `:active` (1, the profile-edit press) and `:focus` (2 raw / 2 stripped,
// the toast action/close `:focus-visible` outlines) are pinned unchanged
// — neither moved.
//
// Touch-reachability: no hover body reveals anything (no display,
// visibility or opacity in any hover body — only background, colour and
// a transform reset), so no action is stranded on touch. No real
// customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const uiFeedbackCss = read('ui-feedback.css');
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

const uiFeedback = parseRules(uiFeedbackCss);
const hoverRules = uiFeedback.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}


test('P3-4f: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  assert.equal(occurrences(uiFeedbackCss, ':hover'), 5); // G43i: +1 guarded dark edit-button hover
  assert.equal(occurrences(uiFeedbackCss, ':active'), 1);
  assert.equal(occurrences(uiFeedbackCss, ':focus'), 2);
});

test('P3-4f: comment-stripped counts — 4 :hover, 1 :active, 2 :focus', () => {
  assert.equal(occurrences(uiFeedback.clean, ':hover'), 5); // G43i
  assert.equal(occurrences(uiFeedback.clean, ':active'), 1);
  assert.equal(occurrences(uiFeedback.clean, ':focus'), 2);
});

test('P3-4f: all 4 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 5); // G43i
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // 4 wrapped + 0 split = 4 guard blocks, one per moved rule.
  assert.equal(occurrences(uiFeedbackCss, '@media (hover: hover)'), 5); // G43i
  assert.equal(hoverRules.filter((r) => r.media.length > 1).length, 0);
});

test('P3-4f: no :active/:focus rule inside any hover guard; press + focus outlines stay unguarded', () => {
  const trapped = uiFeedback.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
  const press = uiFeedback.rules.find(
    (r) => r.selector === '#editProfileButton.profile-edit-button:active',
  );
  assert.ok(press, 'profile-edit :active press rule still present');
  assert.equal(isGuarded(press), false, 'profile-edit :active press rule is unguarded');
  assert.equal(press.body, 'transform: translateY(1px); box-shadow: 0 2px 6px color-mix(in srgb, var(--color-brand-600) 28%, transparent);'); // G13j6: brand rgba -> color-mix, same value
  const focus = uiFeedback.rules.find(
    (r) => r.selector === '.tsx .toast-action-btn:focus-visible, .tsx-close:focus-visible',
  );
  assert.ok(focus, 'toast :focus-visible rule still present');
  assert.equal(isGuarded(focus), false, 'toast :focus-visible rule is unguarded');
  assert.equal(focus.body, 'outline: 3px solid var(--color-emerald-light); outline-offset: 2px;'); // G45a token
});

test('P3-4f: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility|opacity)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility/opacity');
});

test('P3-4f: all 4 hover rules are guarded with bodies intact, order preserved', () => {
  const expected = [
    ['.tsx-close:hover', 'background: color-mix(in srgb, var(--color-neutral-0) 8%, transparent); color: var(--white);'], // G42b; G13j9 white rgba to neutral-0 color-mix, same value
    ['#editProfileButton.profile-edit-button:hover', 'background: var(--green-dark); border-color: var(--green-dark);'],
    ['.profile-delete-btn.profile-delete-btn.profile-delete-btn:hover', 'background: var(--color-danger-bg);'], // G13u2: flag demoted, class tripled
    ['.cust-compact .customer-item:hover', 'transform: none;'],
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

test('P3-4f: other files untouched — styles 131, nav 69, dashboard 33, components 22, screen-router 8 raw :hover, guards intact', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded hover selectors
  assert.equal(occurrences(navCss, ':hover'), 70) /* topbar-icons guarded hover */;
  assert.equal(occurrences(dashboardCss, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  assert.equal(occurrences(screenRouterCss, ':hover'), 8);
  for (const [name, css, guarded] of [['styles.css', stylesCss, 110], ['nav.css', navCss, 68] /* topbar-icons */, ['dashboard.css', dashboardCss, 35], ['components.css', componentsCss, 14], ['screen-router.css', screenRouterCss, 8]]) {
    const parsed = parseRules(css);
    assert.equal(
      parsed.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
      guarded,
      `${name}: earlier hover guards intact`,
    );
  }
});

test('P3-4f: ui-feedback.css is all-LF (no CRLF churn from the transform)', () => {
  assert.equal(uiFeedbackCss.includes('\r'), false, 'no CR bytes in ui-feedback.css');
});
