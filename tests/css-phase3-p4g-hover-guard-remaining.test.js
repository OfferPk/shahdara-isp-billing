// CSS Phase 3 P3-4g: every remaining unguarded `:hover` rule — in the
// five small files left after P3-4a-f — now sits inside
// `@media (hover: hover)`, so touch devices no longer get stuck hover
// states while desktop hover is unchanged (same selectors, same bodies,
// same order; this slice moves rules only, it changes no declaration).
// This completes the hover-guard sweep: after this slice no CSS file in
// the tree has an unguarded `:hover` rule.
//
// Counts (re-derived at base 0ce11c18, the P3-4f merge): 7 raw `:hover`
// occurrences across 5 files — customer-import.css 1, dark-contrast.css
// 2, payments-inbox.css 2, payments-list.css 1, profile-ui.css 1 — all
// in single-selector rules, 0 in comments, 0 already guarded, 0 nested
// inside another @media, 0 mixed with `:active`/`:focus` partners, so
// all 7 wrapped whole, 0 split. Every other CSS file already had 0
// unguarded hover rules (styles/nav/dashboard/components/screen-router/
// ui-feedback guarded by P3-4a-f; bulk-collect, field-view, inter-font,
// new-customer-tag, tokens, urdu-font have no `:hover` at all).
//
// Touch-reachability: no hover body reveals anything (no display,
// visibility or opacity — only background, border, shadow and a filter
// brightness), so no action is stranded on touch. No real customer
// data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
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

// Char-walk parser: every rule with its selector, whitespace-collapsed
// body, and enclosing @media stack.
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

function occurrences(text, token) {
  return (text.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
}

const isGuarded = (r) => r.media.some((m) => m.includes('hover'));

// [file, raw :hover, raw :active, raw :focus] at base — moving rules
// cannot change any of these counts.
// CSS Phase 4 G03 (32-1): three @supports-not color-mix fallback
// rules in customer-import.css add 4 :focus occurrences
// (.ci-text, .ci-f input, .bog-f select + input), 8 -> 12.
// :hover/:active counts — the guard this file pins — are unchanged.
const FILES = [
  ['customer-import.css', 1, 0, 12],
  // G23a: five guarded dark hover rules added (secondary group, danger,
  // QC WA, WhatsApp, receipt actions) — 2 -> 7, all inside guards.
  ['dark-contrast.css', 7, 0, 0],
  ['payments-inbox.css', 2, 0, 0],
  ['payments-list.css', 1, 0, 1],
  ['profile-ui.css', 1, 0, 0],
];
const parsed = new Map(FILES.map(([name]) => {
  const css = read(name);
  return [name, { css, ...parseRules(css) }];
}));
const hoverRulesOf = (name) => parsed.get(name).rules.filter((r) => r.selector.includes(':hover'));

test('P3-4g: raw pseudo-class counts unchanged in all five files', () => {
  for (const [name, hover, active, focus] of FILES) {
    const { css } = parsed.get(name);
    assert.equal(occurrences(css, ':hover'), hover, `${name} :hover`);
    assert.equal(occurrences(css, ':active'), active, `${name} :active`);
    assert.equal(occurrences(css, ':focus'), focus, `${name} :focus`);
  }
});

test('P3-4g: comment-stripped counts match raw (no :hover hides in a comment)', () => {
  for (const [name, hover, active, focus] of FILES) {
    const { clean } = parsed.get(name);
    assert.equal(occurrences(clean, ':hover'), hover, `${name} stripped :hover`);
    assert.equal(occurrences(clean, ':active'), active, `${name} stripped :active`);
    assert.equal(occurrences(clean, ':focus'), focus, `${name} stripped :focus`);
  }
});

test('P3-4g: all 12 :hover rules sit inside @media (hover: hover), none unguarded, none nested', () => {
  let total = 0;
  for (const [name, hover] of FILES) {
    const rules = hoverRulesOf(name);
    total += rules.length;
    assert.equal(rules.length, hover, `${name} hover rule count`);
    assert.equal(rules.filter((r) => !isGuarded(r)).length, 0, `${name} unguarded`);
    assert.equal(rules.filter((r) => r.media.length > 1).length, 0, `${name} nested`);
    // Wrapped whole, 0 split: one guard block per moved rule.
    assert.equal(occurrences(parsed.get(name).css, '@media (hover: hover)'), hover, `${name} guard blocks`);
  }
  assert.equal(total, 12); // G23a: 7 + 5 new guarded dark hover rules
});

test('P3-4g: no :active/:focus rule inside any hover guard; focus outlines stay unguarded', () => {
  for (const [name] of FILES) {
    const trapped = parsed.get(name).rules.filter(
      (r) => (r.selector.includes(':active') || r.selector.includes(':focus')) && isGuarded(r),
    );
    assert.equal(trapped.length, 0, `${name}: no :active/:focus rule in a hover guard`);
  }
  const focus = parsed.get('customer-import.css').rules.find(
    (r) => r.selector === '.ci-open-btn:focus-visible, .ci-remove:focus-visible',
  );
  assert.ok(focus, 'customer-import :focus-visible rule still present');
  assert.equal(isGuarded(focus), false, 'customer-import :focus-visible rule is unguarded');
});

test('P3-4g: no hover body reveals anything (touch-reachability)', () => {
  for (const [name] of FILES) {
    const revealing = hoverRulesOf(name).filter((r) => /\b(display|visibility|opacity)\s*:/.test(r.body));
    assert.equal(revealing.length, 0, `${name}: no hover body uses display/visibility/opacity`);
  }
});

test('P3-4g: all 12 hover rules are guarded with bodies intact, order preserved per file', () => {
  const expected = {
    'customer-import.css': [
      ['.ci-open-btn:hover', 'background: var(--mint);'], // G42b fallback dropped
    ],
    'dark-contrast.css': [
      // G44h demoted the glass-secondary hover flags (the flagged
      // button group governs the resting surface; the shadow win
      // never needed the flag).
      ['[data-theme="dark"] .btn-glass-secondary:hover', 'border-color: rgba(16, 185, 129, 0.7); box-shadow: 0 0 12px rgba(16, 185, 129, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.8);'],
      // G44g demoted this hover flag (dark selector outranks the
      // light hover rule); the guarded body is what this pin guards.
      ['[data-theme="dark"] .customer-select.customer-profile-card-open:hover', 'background: linear-gradient(145deg, var(--ds-line) 0%, var(--dk-surface-2) 100%);'],
    ],
    'payments-inbox.css': [
      ['.easypaisa-row:hover', 'background: color-mix(in srgb, var(--color-brand-600) 2%, transparent);'], // G13j6: brand rgba -> color-mix, same value
      ['.btn-record-payment:hover', 'filter: brightness(1.08);'],
    ],
    'payments-list.css': [
      ['[data-theme="dark"] .tx-details :is(.receipt-phone-help, .receipt-whatsapp-action):hover', 'background: var(--dk-line); border-color: var(--color-muted-soft);'], // G45a token
    ],
    'profile-ui.css': [
      ['.profile-name-edit-btn:hover', 'background: var(--mint);'],
    ],
  };
  for (const [name, list] of Object.entries(expected)) {
    const rules = hoverRulesOf(name);
    for (const [sel, body] of list) {
      const rule = rules.find((r) => r.selector === sel);
      assert.ok(rule, `${name} ${sel} still present`);
      assert.ok(isGuarded(rule), `${name} ${sel} is guarded`);
      assert.equal(rule.body, body, `${name} ${sel} body unchanged`);
    }
    const idx = list.map(([sel]) => rules.findIndex((r) => r.selector === sel));
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b), `${name} hover order preserved`);
  }
});

test('P3-4g: earlier slices intact and zero-hover files still zero — sweep complete', () => {
  // [file, raw :hover, guarded hover rules] for the P3-4a-f files.
  const earlier = [
    ['styles.css', 131, 110], // G20: +5 guarded selectors in 4 rules
    ['nav.css', 70, 68], // topbar-icons guarded hover
    ['dashboard.css', 36, 35], // G43k: +4 guarded dark hover twin rules
    ['components.css', 22, 14],
    ['screen-router.css', 8, 8],
    ['ui-feedback.css', 5, 5], // G43i: +1 guarded dark edit-button hover
  ];
  for (const [name, raw, guarded] of earlier) {
    const css = read(name);
    assert.equal(occurrences(css, ':hover'), raw, `${name} raw :hover`);
    const { rules } = parseRules(css);
    const hover = rules.filter((r) => r.selector.includes(':hover'));
    assert.equal(hover.filter((r) => isGuarded(r)).length, guarded, `${name} guarded`);
    assert.equal(hover.filter((r) => !isGuarded(r)).length, 0, `${name} unguarded`);
  }
  for (const name of ['bulk-collect.css', 'field-view.css', 'inter-font.css', 'new-customer-tag.css', 'tokens.css', 'urdu-font.css']) {
    assert.equal(occurrences(read(name), ':hover'), 0, `${name} has no :hover`);
  }
});

test('P3-4g: all five files are all-LF (no CRLF churn from the transform)', () => {
  for (const [name] of FILES) {
    assert.equal(parsed.get(name).css.includes('\r'), false, `no CR bytes in ${name}`);
  }
});
