// CSS Phase 3 P3-4b: every `:hover` rule in nav.css now sits inside
// `@media (hover: hover)` — touch devices no longer get stuck hover states
// (hover used to apply on tap and linger until the next tap), while desktop
// hover is unchanged: same selectors, same bodies, same order, same
// durations/easing (this slice moves rules only — it changes no declaration).
//
// Counts (re-derived at base 2738d2eb, P3-4a merge; prep said 67 at the old
// base): nav.css has 68 raw `:hover` occurrences = 66 in rule selectors +
// 2 in comments (P3-3a why-comment + Plan 588 why-comment); 66 `:hover`
// rules, 0 already guarded, 66 moved. Raw counts are pinned because moving
// a rule cannot change them; the comment-stripped counts are pinned too so
// a future comment edit cannot silently shift the numbers. `:active`
// (5 raw / 3 stripped) and `:focus` (38 raw / 36 stripped) are pinned
// unchanged — neither was moved.
//
// The 6 mixed rules were SPLIT, not wrapped whole: the `:focus-visible` /
// `.is-selected` partner stays unguarded (keyboard and selected states must
// keep working on touch) and only the `:hover` part moves into the guard,
// with a byte-identical body. No rule nests inside another @media in
// nav.css, so no guard nests.
//
// Touch-reachability: no hover body reveals anything (no display/visibility
// in any hover body) — the only opacity changes are dims (`.offline-sync-btn`
// to 0.9, `.offline-sync-btn-outline` / `.offline-sync-dismiss` to 1 from
// 0.85 / 0.7 bases), not reveals — so no action is stranded on touch.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const navCss = read('nav.css');
const stylesCss = read('styles.css');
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

const nav = parseRules(navCss);
const hoverRules = nav.rules.filter((r) => r.selector.includes(':hover'));
const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}

test('P3-4b: raw pseudo-class counts unchanged (moving rules cannot change them)', () => {
  // G43j: +1 guarded dark hover twin (sheet-context-clear) in nav.css.
  assert.equal(occurrences(navCss, ':hover'), 70); // topbar-icons: one guarded hover
  assert.equal(occurrences(navCss, ':active'), 5);
  assert.equal(occurrences(navCss, ':focus'), 31); // G43b: 8 redundant dark focus-visible twins deleted
});

test('P3-4b: comment-stripped counts — 67 :hover, 3 :active, 29 :focus', () => {
  assert.equal(occurrences(nav.clean, ':hover'), 68);
  assert.equal(occurrences(nav.clean, ':active'), 3);
  assert.equal(occurrences(nav.clean, ':focus'), 29); // G43b dark focus twins deleted
});

test('P3-4b: all 67 :hover rules sit inside @media (hover: hover), none unguarded', () => {
  assert.equal(hoverRules.length, 68);
  assert.equal(hoverRules.filter((r) => !isGuarded(r)).length, 0);
  // 60 wrapped + 6 split = 66 guard blocks, one per moved rule.
  assert.equal(occurrences(navCss, '@media (hover: hover)'), 68);
  // No guard nests inside another @media in nav.css (none of the hover
  // rules lived inside one at base).
  assert.equal(hoverRules.filter((r) => r.media.length > 1).length, 0);
});

test('P3-4b: the 6 split partners stay unguarded with byte-identical bodies', () => {
  // [hover selector, keep selector] pairs; both parts must exist with the
  // same body, the hover part guarded and the keep part unguarded.
  const pairs = [
    ['.speed-dial-action:hover', '.speed-dial-action:focus-visible'],
    ['[data-theme="dark"] .speed-dial-action:hover', '[data-theme="dark"] .speed-dial-action:focus-visible'],
    ['.field-tools-btn:hover', '.field-tools-btn:focus-visible'],
    ['[data-theme="dark"] .field-tools-btn:hover', '[data-theme="dark"] .field-tools-btn:focus-visible'],
    ['.palette-item:hover', '.palette-item.is-selected'],
    ['[data-theme="dark"] .palette-item:hover', '[data-theme="dark"] .palette-item.is-selected'],
  ];
  assert.equal(pairs.length, 6);
  for (const [hoverSel, keepSel] of pairs) {
    const hover = hoverRules.find((r) => r.selector === hoverSel);
    assert.ok(hover, `guarded hover part exists: ${hoverSel}`);
    assert.ok(isGuarded(hover), `${hoverSel} is guarded`);
    const keep = nav.rules.find((r) => r.selector === keepSel);
    assert.ok(keep, `unguarded keep part exists: ${keepSel}`);
    assert.ok(!isGuarded(keep), `${keepSel} stays unguarded`);
    assert.equal(keep.body, hover.body, `${keepSel} body identical to its hover part`);
  }
});

test('P3-4b: no :active/:focus rule inside any hover guard', () => {
  const trapped = nav.rules.filter(
    (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
  );
  assert.equal(trapped.length, 0, 'no :active/:focus rule was moved into a hover guard');
});

test('P3-4b: no hover body reveals anything (touch-reachability)', () => {
  const revealing = hoverRules.filter((r) => /\b(display|visibility)\s*:/.test(r.body));
  assert.equal(revealing.length, 0, 'no hover body uses display/visibility');
  // The only opacity changes are dims, never a hidden -> visible reveal:
  // .offline-sync-btn dims to 0.9; the outline/dismiss buttons rise to 1
  // from visible 0.85 / 0.7 bases.
  const opacityRules = hoverRules.filter((r) => /\bopacity\s*:/.test(r.body));
  assert.equal(opacityRules.length, 3);
  assert.deepEqual(
    opacityRules.map((r) => r.selector).sort(),
    ['.offline-sync-btn-outline:hover', '.offline-sync-btn:hover', '.offline-sync-dismiss:hover'],
  );
});

test('P3-4b: other files untouched — styles 131, dashboard 33, components 22 raw :hover', () => {
  assert.equal(occurrences(stylesCss, ':hover'), 131); // G20: +5 guarded hover selectors
  assert.equal(occurrences(dashboardCss, ':hover'), 36); // G43k: +4 guarded dark hover twins (chart-action wash, primary-action borders).
  assert.equal(occurrences(componentsCss, ':hover'), 22);
  // styles.css keeps its 110 guarded hover rules from P3-4a + G20; dashboard
  // keeps its 32 from P3-4c (2026-12-11) and components its 14 from
  // P3-4d (2026-12-11) — pinned by their own
  // tests/css-phase3-p4*-hover-guard-*.test.js files.
  const styles = parseRules(stylesCss);
  assert.equal(
    styles.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
    110, // G20: +4 guarded rules
    'styles.css: P3-4a guards intact',
  );
  const dashboard = parseRules(dashboardCss);
  assert.equal(
    dashboard.rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
    35, // G43k: +4 guarded dark hover twin rules
    'dashboard.css: P3-4c guards intact',
  );
  for (const [name, css, guarded] of [['components.css', componentsCss, 14]]) {
    const { rules } = parseRules(css);
    assert.equal(
      rules.filter((r) => r.selector.includes(':hover') && isGuarded(r)).length,
      guarded,
      `${name}: P3-4d guards intact`,
    );
  }
});

test('P3-4b: the 2 :hover comments survive (P3-3a + Plan 588 why-comments)', () => {
  assert.ok(navCss.includes('P3-3a: the .btn-accept/.btn-keep/.btn-merge :hover rules change only the'),
    'P3-3a why-comment still present');
  assert.ok(navCss.includes('Plan 588 (D5(b)): #059669 re-tokened to its value-identical token.'),
    'Plan 588 why-comment still present');
  // The Plan 588 comment lives inside the .btn-success:hover body, so it
  // now sits inside that rule's guard — with the rule, not displaced.
  const success = hoverRules.find((r) => r.selector === '.btn-success:hover');
  assert.ok(success, '.btn-success:hover still present');
  assert.ok(isGuarded(success), '.btn-success:hover is guarded');
  assert.ok(success.body.includes('Plan 588 (D5(b))'), 'Plan 588 comment stays in the .btn-success:hover body');
});
