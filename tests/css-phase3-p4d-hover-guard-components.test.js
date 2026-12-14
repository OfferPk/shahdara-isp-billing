// CSS Phase 3 P3-4d: every `:hover` rule in components.css now sits inside
// `@media (hover: hover)` — touch devices no longer get stuck hover states
// (hover used to apply on tap and linger until the next tap), while desktop
// hover is unchanged: same selectors, same bodies, same order (this slice
// moves rules only — it changes no declaration).
//
// Counts (re-derived at base 702aff44, P3-4c merge; prep said 22 sites and
// that is the raw occurrence count): components.css has 22 raw `:hover`
// occurrences = 20 in rule selectors across 14 rules (13 single-selector
// rules + the close-button rule holding 7) + 2 in comments. 14 `:hover`
// rules, 0 already guarded, 0 nested inside another @media, 13 wrapped
// whole + 1 SPLIT: the close-button rule mixed 7 `:hover` selectors with
// their 7 `:active` partners in one selector list, so the `:active` part
// stays unguarded at the original position (press feedback must keep
// working on touch) and the `:hover` part moved into a guard right after
// it, same body (`background: var(--ds-line)` — identical for hover and
// active, so the split cannot change the desktop press rendering). The
// close-button sweep comment preceding that rule stays outside the guard,
// before the `:active` part. `:active` (17 raw / 11 stripped) and
// `:focus` (22 raw / 19 stripped) are pinned unchanged — neither moved.
//
// Touch-reachability: no hover body reveals anything (no display,
// visibility or opacity in any hover body — only background, border-color,
// underline, filter brightness and shadow/lift changes), so no action is
// stranded on touch. No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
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

const components = parseRules(componentsCss);
const hoverRules = components.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}


test('P3-4d: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  assert.equal(occurrences(componentsCss, ':active'), 17);
  assert.equal(occurrences(componentsCss, ':focus'), 22);
});

test('P3-4d: comment-stripped counts — 20 :hover, 11 :active, 19 :focus', () => {
  assert.equal(occurrences(components.clean, ':hover'), 20);
  assert.equal(occurrences(components.clean, ':active'), 11);
  assert.equal(occurrences(components.clean, ':focus'), 19);
});

test('P3-4d: all 14 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 14);
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // 13 wrapped + 1 split = 14 guard blocks, one per moved rule.
  assert.equal(occurrences(componentsCss, '@media (hover: hover)'), 14);
  assert.equal(hoverRules.filter((r) => r.media.length > 1).length, 0);
});

test('P3-4d: no :active/:focus rule inside any hover guard; close-button :active part stays unguarded', () => {
  const trapped = components.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
  const activeSel = '.close-button:active, .modal-close-btn:active, .billing-modal-close:active, .modal-close:active, .close-btn:active, .field-tools-close-btn:active, .sheet-close-btn:active';
  const active = components.rules.find((r) => r.selector === activeSel);
  assert.ok(active, 'close-button :active part still present after the split');
  assert.equal(isGuarded(active), false, 'close-button :active part is unguarded (touch press feedback)');
  assert.equal(active.body, 'background: var(--ds-line);');
  // The sweep comment preceding the mixed rule survives, outside the guard.
  assert.ok(componentsCss.includes('Global close-button sweep (2026-12-06)'), 'close-button sweep comment preserved');
});

test('P3-4d: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility|opacity)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility/opacity');
});

test('P3-4d: representative hover rules are guarded with bodies intact', () => {
  const expected = [
    ['.ds-btn--primary:hover', 'background: var(--green-dark);'],
    ['.close-button:hover, .modal-close-btn:hover, .billing-modal-close:hover, .modal-close:hover, .close-btn:hover, .field-tools-close-btn:hover, .sheet-close-btn:hover', 'background: var(--ds-line);'],
    ['.mohalla-card:hover', 'border-color: var(--green);'],
    ['.roster-pill[data-roster-pill]:hover', 'filter: brightness(0.97);'],
    ['.btn-neon-glass:hover', 'box-shadow: 0 0 24px var(--btn-glass-glow-hover), inset 0 1px 1px var(--btn-glass-highlight); transform: translateY(-1px);'],
    ['.btn-glass-secondary:hover', 'border-color: var(--btn-glass-border-hover); box-shadow: 0 0 12px var(--btn-glass-glow-soft), inset 0 1px 0 var(--btn-glass-highlight-strong);'],
  ];
  for (const [sel, body] of expected) {
    const rule = hoverRules.find((r) => r.selector === sel);
    assert.ok(rule, `${sel} still present`);
    assert.ok(isGuarded(rule), `${sel} is guarded`);
    assert.equal(rule.body, body, `${sel} body unchanged`);
  }
  const order = ['.ds-btn--primary:hover', '.backup-health-badge:hover', '.mohalla-card:hover', '.roster-pill:hover', '.btn-glass-secondary:hover'];
  const idx = order.map((sel) => hoverRules.findIndex((r) => r.selector === sel));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b), 'hover rule order preserved');
});

test('P3-4d: other files untouched — styles 131, nav 69, dashboard 33 raw :hover, guards intact', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded hover selectors
  // G43j: +1 guarded dark hover twin (sheet-context-clear) in nav.css.
  assert.equal(occurrences(navCss, ':hover'), 69);
  assert.equal(occurrences(dashboardCss, ':hover'), 32); // G43d: redundant dark staff-perf hover twin deleted (base rule carries it), dashboard hover count drops by one.
  for (const [name, css, guarded] of [['styles.css', stylesCss, 110], ['nav.css', navCss, 67], ['dashboard.css', dashboardCss, 31]]) {
    const parsed = parseRules(css);
    assert.equal(
      parsed.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
      guarded,
      `${name}: earlier hover guards intact`,
    );
  }
});

test('P3-4d: components.css is all-LF (no CRLF churn from the transform)', () => {
  assert.equal(componentsCss.includes('\r'), false, 'no CR bytes in components.css');
});
