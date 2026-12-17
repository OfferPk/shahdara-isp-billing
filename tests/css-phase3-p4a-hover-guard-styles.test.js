// CSS Phase 3 P3-4a: every `:hover` rule in styles.css now sits inside
// `@media (hover: hover)` — touch devices no longer get stuck hover states
// (hover used to apply on tap and linger until the next tap), while desktop
// hover is unchanged: same selectors, same bodies, same order, same
// durations/easing (this slice moves rules only — it changes no declaration).
//
// Counts (re-derived at base 25f1a023, P3-3c merge; prep said 122 at the old
// base 7215a8af): styles.css has 126 raw `:hover` occurrences = 121 in rule
// selectors + 5 in comments (P3-2a why-comment lines + one more comment);
// 106 `:hover` rules, 1 already guarded (P3-2a primary lift), 105 moved.
// Raw counts are pinned because moving a rule cannot change them; the
// comment-stripped counts are pinned too so a future comment edit cannot
// silently shift the numbers. `:active` (61 raw / 52 stripped) and `:focus`
// (116 raw / 105 stripped) are pinned unchanged — neither was moved.
// G18 update: simulator-form focus rule adds 3 `:focus` selectors
// (.form-select/.fdt-input/.form-control), so :focus is now
// 119 raw / 108 stripped; hover/active counts unchanged.
// G20 update: unstyled-misc pass adds 5 guarded `:hover` selectors
// in 4 rules (button trio, filter pill, whatsapp), 4 `:active`
// press selectors and 5 `:focus-visible` selectors, so counts are
// now :hover 131 raw / 126 stripped in 110 rules, :active 65 / 56,
// :focus 124 / 113. Every new hover sits inside the guard.
//
// The 6 mixed rules were SPLIT, not wrapped whole: the `:focus` /
// `:focus-visible` / `[aria-selected]` partner stays unguarded (keyboard and
// selected states must keep working on touch) and only the `:hover` part
// moves into the guard, with a byte-identical body. 2 rules nest the guard
// inside `@media(max-width:620px)` so both conditions still apply.
//
// Touch-reachability: no hover body reveals anything (no display/visibility
// in any hover body) — the only opacity change is `.donut-slice:hover`
// dimming to 0.88, not a reveal — so no action is stranded on touch.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const dashboardCss = read('dashboard.css');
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
// and enclosing @media stack. Handles the minified line 1 (rules separated
// by `}` on one line) and nested @media blocks.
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

const styles = parseRules(stylesCss);
const hoverRules = styles.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}

test('P3-4a: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded, see header
  assert.equal(occurrences(stylesCss, ':active'), 65); // G20: +4 press selectors
  assert.equal(occurrences(stylesCss, ':focus'), 124); // G18 +3, G20 +5 focus-visible
});

test('P3-4a: comment-stripped counts — 126 :hover, 56 :active, 113 :focus', () => {
  assert.equal(occurrences(styles.clean, ':hover'), 126); // G20: +5 guarded
  assert.equal(occurrences(styles.clean, ':active'), 56); // G20: +4 press
  assert.equal(occurrences(styles.clean, ':focus'), 113); // G18 +3, G20 +5
});

test('P3-4a: all 110 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 110); // G20: +4 guarded rules
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // The P3-2a primary hover lift was already guarded before this slice.
  const lift = hoverRules.find((r) => r.selector === '.icon-button:hover,.primary-button:hover');
  assert.ok(lift, 'P3-2a primary lift rule still present');
  assert.ok(isGuarded(lift), 'P3-2a primary lift still guarded');
});

test('P3-4a: the 6 split partners stay unguarded with byte-identical bodies', () => {
  // [hover selector, keep selector] pairs; both parts must exist with the
  // same body, the hover part guarded and the keep part unguarded.
  const pairs = [
    ['.global-result-option:hover', '.global-result-option:focus'],
    ['[data-theme="dark"] .global-result-option:hover', '[data-theme="dark"] .global-result-option:focus'],
    ['.statement-row:hover td', '.statement-row:focus td'],
    ['[data-theme="dark"] .statement-row:hover td', '[data-theme="dark"] .statement-row:focus td'],
    ['.qc-customer-card:hover', '.qc-customer-card:focus-visible'],
    ['.qos-combobox-option:hover', '.qos-combobox-option[aria-selected="true"]'],
  ];
  assert.equal(pairs.length, 6);
  for (const [hoverSel, keepSel] of pairs) {
    const hover = hoverRules.find((r) => r.selector === hoverSel);
    assert.ok(hover, `guarded hover part exists: ${hoverSel}`);
    assert.ok(isGuarded(hover), `${hoverSel} is guarded`);
    const keep = styles.rules.find((r) => r.selector === keepSel);
    assert.ok(keep, `unguarded keep part exists: ${keepSel}`);
    assert.ok(!isGuarded(keep), `${keepSel} stays unguarded`);
    assert.equal(keep.body, hover.body, `${keepSel} body identical to its hover part`);
  }
});

test('P3-4a: 2 guards nest inside @media(max-width:620px); no :active/:focus inside any hover guard', () => {
  const nested = hoverRules.filter((r) => r.media.some((m) => m.includes('620px')));
  assert.equal(nested.length, 2);
  assert.ok(nested.some((r) => r.selector === '.mobile-more-menu button:hover'));
  const trapped = styles.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
});

test('P3-4a: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility');
});

test('P3-4a: other files untouched — nav 69, dashboard 36, components 22 raw :hover, components now guarded', () => {
  assert.equal(occurrences(navCss, ':hover'), 70) /* topbar-icons guarded hover */;
  assert.equal(occurrences(dashboardCss, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  // P3-4b (2026-12-11): nav.css now HAS its hover guard (66 guarded rules),
  // P3-4c (2026-12-11): dashboard.css now HAS its hover guard (32 guarded
  // rules), and P3-4d (2026-12-11): components.css now HAS its hover guard
  // (14 guarded rules) — each pinned by its own
  // tests/css-phase3-p4*-hover-guard-*.test.js file.
  for (const [name, css, guarded] of [['components.css', componentsCss, 14]]) {
    const { rules } = parseRules(css);
    assert.equal(
      rules.filter((r) => r.selector.includes(':hover') && r.media.some((m) => m.includes('hover'))).length,
      guarded,
      `${name}: P3-4d guards intact`,
    );
  }
});

test('P3-4a: minified line-1 base rules intact', () => {
  // The transform legitimately breaks line 1 at each wrapped rule (the guard
  // block opens a new line), so later base rules now sit on later lines.
  // What must hold: line 1 still starts with :root, and every line-1 base
  // rule still exists in the file, unchanged.
  const line1 = stylesCss.split('\n')[1]; // G09: the layer wrapper sits above the minified head
  assert.ok(line1.startsWith(":root{font-family:var(--font-sans)"), 'minified head still starts with :root'); // G33h: dead family now rides the token
  assert.ok(line1.includes('.icon-button{'), 'line 1 still holds .icon-button{ (before the first wrap)');
  for (const sel of ['.icon-button{', '.customer-select{', '.search-box{', '.topbar{']) {
    assert.ok(stylesCss.includes(sel), `file still holds ${sel}`);
  }
});
