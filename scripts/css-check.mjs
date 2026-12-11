// CSS Phase 4 G01 — CSS checker + token-name guard (4m-3 + 4i-6).
//
// Why this exists: Phase 4 is ~88-120 grouped PRs touching the same
// 17 stylesheets. Two classes of bug already shipped silently and
// were only found by plan-file audits:
//   * invalid values the browser drops without a word —
//     `margin: 0 -var(--space-4)` (batch 35-1, bulk-collect.css) and
//     `background: linear-space(...)` (batch 37-5, styles.css);
//   * var(--token) references to tokens defined nowhere — with a
//     fallback they quietly use the fallback forever, without one
//     the whole declaration is dropped (43 such tokens at G01 time;
//     defining them is G07 / 4u-1, not this PR).
//
// Rules:
//   ERROR   invalid-function — unknown CSS function name, `-var(`
//           unary-minus var(), or malformed var() argument.
//   ERROR   undefined-token-no-fallback — var(--x) with no fallback
//           where --x is defined in no root stylesheet and is not
//           set inline by JS. The declaration is dropped by the
//           browser, so this is a real visual bug, not style.
//   WARNING undefined-token-with-fallback — defined nowhere, but
//           every use carries a fallback (G07 defines these).
//   WARNING duplicate-selector / important-count / hex-count —
//           per-file totals for the Phase 4 programmes that shrink
//           them (4c-6, !important reductions, hex migration).
//           Warning-first by design: counts move as parallel lanes
//           land, so they are reported, never hard-pinned.
//
// Baseline allowlists below record the violations that already exist
// on main so the checker is green today WITHOUT hiding them: the CLI
// prints every allowlisted finding, and any NEW violation (or growth
// past a recorded count) is an error. When the owning PR fixes one
// (G03 bulk-collect, G06 styles, G07 token definitions), delete its
// baseline entry in that PR.
//
// Usage: node scripts/css-check.mjs [--strict]
//   exit 0  no unallowlisted errors (warnings may exist)
//   exit 1  unallowlisted errors, or any warning under --strict
// CI runs it warning-first (continue-on-error); the unit test in
// tests/css-phase4-g01-checker-token-test.test.js is the hard gate
// for new errors and new undefined token names.
//
// Tooling only: never imported by app code, not in build.mjs entries.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Tokens set inline by JS renderers, so CSS legitimately references
// them without a stylesheet definition:
//   --hop           daisy-chain-tree-view.js sets style="--hop:N"
//   --summary-depth app.js location-summary rows set it inline
export const JS_SET_TOKENS = ['--hop', '--summary-depth'];

// Existing invalid values on main (2026-12-11, ac4ec433). Key is
// `file:detail`, value is the exact count found. G03 fixes the
// bulk-collect -var( pair; G06 fixes the styles linear-space typo.
export const BASELINE_INVALID = {
  'bulk-collect.css:-var(': 2,
  'styles.css:linear-space(': 1,
};

// Existing undefined tokens used WITHOUT a fallback on main — each
// such declaration is silently dropped today. Value is the exact
// no-fallback use count. G07 (4u-1 token definitions) owns fixing
// these; until then the count may shrink but never grow.
export const BASELINE_UNDEFINED_NO_FALLBACK = {
  '--border': 1,
  '--border-color': 8,
  '--border-width': 1,
  '--color-partial': 2,
  '--ds-muted': 5,
  '--ds-surface': 1,
  '--ds-tab-active-bg': 1,
  '--ds-tab-active-text': 1,
  '--space-sm': 3,
  '--space-xs': 1,
  '--space-xxs': 1,
  '--surface-2': 10,
};

// Every token referenced by root CSS but defined in none of it
// (excluding JS_SET_TOKENS), at G01 time. A var() naming a token
// outside defined ∪ JS-set ∪ this list is a NEW undefined token and
// fails the token-name test — define it in tokens.css instead.
// G07 deletes entries from this list as it defines them.
export const BASELINE_UNDEFINED_TOKENS = [
  '--accent', '--amber-strong', '--badge-bg', '--bg', '--bg-card',
  '--bg-card-subtle', '--bg-hover', '--bg-muted', '--bg-soft',
  '--bg-subtle', '--bg-surface', '--border', '--border-color',
  '--border-width', '--card-bg', '--color-partial', '--ds-muted',
  '--ds-surface', '--ds-tab-active-bg', '--ds-tab-active-text',
  '--input-bg', '--line-strong', '--primary-dark', '--primary-light',
  '--space-sm', '--space-xs', '--space-xxs', '--surface-2',
  '--surface-alt', '--surface-bg', '--surface-bg-subtle',
  '--surface-muted', '--surface-secondary', '--surface-subtle',
  '--surface-sunken', '--text', '--text-color', '--text-main',
  '--text-muted', '--text-primary', '--topbar-height',
];

// Standard CSS functions (values, selectors, at-rules). Anything
// else followed by `(` is treated as a typo like linear-space(.
// Vendor-prefixed forms are normalised by stripping the prefix.
const KNOWN_FUNCTIONS = new Set([
  'attr', 'blur', 'brightness', 'calc', 'circle', 'clamp', 'color',
  'color-mix', 'conic-gradient', 'contrast', 'counter', 'counters',
  'cross-fade', 'cubic-bezier', 'dir', 'drop-shadow', 'ellipse',
  'env', 'fit-content', 'format', 'grayscale', 'has', 'hsla', 'hsl',
  'hue-rotate', 'hwb', 'image-set', 'inset', 'invert', 'is', 'lab',
  'lang', 'layer', 'lch', 'linear', 'linear-gradient', 'local',
  'matrix', 'matrix3d', 'max', 'media', 'min', 'minmax', 'not',
  'nth-child', 'nth-last-child', 'nth-last-of-type', 'nth-of-type',
  'oklab', 'oklch', 'opacity', 'path', 'perspective', 'polygon',
  'radial-gradient', 'rect', 'repeat', 'repeating-conic-gradient',
  'repeating-linear-gradient', 'repeating-radial-gradient', 'rgb',
  'rgba', 'rotate', 'rotatex', 'rotatey', 'rotatez', 'saturate',
  'scale', 'scale3d', 'scalex', 'scaley', 'scalez', 'sepia',
  'skew', 'skewx', 'skewy', 'steps', 'supports', 'translate',
  'translate3d', 'translatex', 'translatey', 'translatez', 'url',
  'var', 'where', 'xywh',
]);

function blank(match) {
  return match.replace(/[^\n]/g, ' ');
}

// Strip comments, strings and url(...) bodies while preserving
// offsets and line numbers, so scans never see base64 font data,
// content strings, or commented-out code.
export function stripCss(src) {
  // url(...) first: font files carry ~200 KB base64 data URIs, and
  // running the string pattern over those is quadratic in practice.
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/url\([^)]*\)/gi, blank)
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, blank);
}

function lineOf(src, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (src[i] === '\n') line++;
  return line;
}

// files: Map/object of filename -> CSS source. Returns findings and
// per-file warning totals. Pure: the test feeds synthetic fixtures.
export function analyzeCss(files) {
  const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b));
  const stripped = new Map(entries.map(([name, src]) => [name, stripCss(src)]));

  const defined = new Set();
  for (const css of stripped.values()) {
    for (const m of css.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);
    for (const m of css.matchAll(/@property\s+(--[\w-]+)/g)) defined.add(m[1]);
  }

  const errors = [];
  const warnings = [];
  const perFile = {};
  const undefinedUses = new Map(); // token -> {uses, noFallback}

  for (const [name, css] of stripped) {
    // invalid-function: -var( and unknown function names.
    for (const m of css.matchAll(/-var\(/g)) {
      errors.push({ rule: 'invalid-function', file: name, line: lineOf(css, m.index), detail: '-var(' });
    }
    for (const m of css.matchAll(/(?<![\w-])(-?[a-zA-Z][a-zA-Z0-9-]*)\(/g)) {
      const fn = m[1].toLowerCase().replace(/^-(webkit|moz|ms|o)-/, '');
      if (m[1].toLowerCase() === '-var') continue; // -var( counted above
      if (!KNOWN_FUNCTIONS.has(fn)) {
        errors.push({ rule: 'invalid-function', file: name, line: lineOf(css, m.index), detail: `${m[1].toLowerCase()}(` });
      }
    }
    // malformed var(): argument is not a custom-property name.
    for (const m of css.matchAll(/var\(\s*([^,)\s]+)/g)) {
      if (!/^--[\w-]+$/.test(m[1])) {
        errors.push({ rule: 'invalid-function', file: name, line: lineOf(css, m.index), detail: `var(${m[1]}` });
      }
    }

    // token uses
    for (const m of css.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
      const token = m[1];
      if (defined.has(token) || JS_SET_TOKENS.includes(token)) continue;
      const rec = undefinedUses.get(token) || { uses: 0, noFallback: 0, files: new Set() };
      rec.uses++;
      if (!m[2]) rec.noFallback++;
      rec.files.add(name);
      undefinedUses.set(token, rec);
    }

    // warning totals
    const seen = new Map();
    let duplicateSelectors = 0;
    // Manual brace scan, not /([^{}]+)\{/ — that pattern backtracks
    // quadratically over the blanked base64 in the font stylesheets
    // (measured 63 s on urdu-font.css).
    let segmentStart = 0;
    for (let i = 0; i < css.length; i++) {
      const ch = css[i];
      if (ch === '{') {
        const sel = css.slice(segmentStart, i).split(';').pop().trim().replace(/\s+/g, ' ');
        if (sel && !sel.startsWith('@') && !/^(from|to|\d+(\.\d+)?%)$/.test(sel)) {
          if (seen.has(sel)) duplicateSelectors++;
          seen.set(sel, (seen.get(sel) || 0) + 1);
        }
        segmentStart = i + 1;
      } else if (ch === '}') {
        segmentStart = i + 1;
      }
    }
    perFile[name] = {
      duplicateSelectors,
      important: (css.match(/!important/g) || []).length,
      hex: (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length,
    };
  }

  for (const [token, rec] of [...undefinedUses].sort(([a], [b]) => a.localeCompare(b))) {
    if (rec.noFallback > 0) {
      errors.push({
        rule: 'undefined-token-no-fallback', token,
        detail: `${token} used ${rec.uses}x, ${rec.noFallback}x without fallback (${[...rec.files].join(', ')})`,
        noFallback: rec.noFallback,
      });
    } else {
      warnings.push({
        rule: 'undefined-token-with-fallback', token,
        detail: `${token} used ${rec.uses}x, always with fallback (${[...rec.files].join(', ')})`,
      });
    }
  }

  // Split errors into allowlisted baseline vs new. Baseline entries
  // are ceilings: at or under the recorded count is reported as a
  // known finding, anything past it is a new error.
  const known = [];
  const fresh = [];
  const invalidCounts = new Map();
  for (const e of errors) {
    if (e.rule === 'invalid-function') {
      const key = `${e.file}:${e.detail}`;
      invalidCounts.set(key, (invalidCounts.get(key) || 0) + 1);
      e.baselineKey = key;
      e.baselineIndex = invalidCounts.get(key);
    }
  }
  for (const e of errors) {
    if (e.rule === 'invalid-function') {
      const cap = BASELINE_INVALID[e.baselineKey] || 0;
      (e.baselineIndex <= cap ? known : fresh).push(e);
    } else if (e.rule === 'undefined-token-no-fallback') {
      const cap = BASELINE_UNDEFINED_NO_FALLBACK[e.token] || 0;
      if (e.noFallback <= cap) known.push(e);
      else fresh.push({ ...e, detail: `${e.detail} — baseline allows ${cap}` });
    } else {
      fresh.push(e);
    }
  }

  return {
    definedTokens: [...defined].sort(),
    undefinedTokens: [...undefinedUses.keys()].sort(),
    errors: fresh,
    knownErrors: known,
    warnings,
    perFile,
  };
}

export function readRootCss(root) {
  const files = {};
  for (const name of readdirSync(root).filter((f) => f.endsWith('.css')).sort()) {
    files[name] = readFileSync(path.join(root, name), 'utf8');
  }
  return files;
}

function main() {
  const strict = process.argv.includes('--strict');
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const result = analyzeCss(readRootCss(root));

  console.log('CSS check — root stylesheets');
  for (const [name, t] of Object.entries(result.perFile)) {
    console.log(`  ${name}: duplicate-selectors ${t.duplicateSelectors}, !important ${t.important}, hex ${t.hex}`);
  }
  for (const w of result.warnings) console.log(`  WARNING ${w.rule}: ${w.detail}`);
  for (const e of result.knownErrors) {
    console.log(`  KNOWN (baseline, owning PR in scripts/css-check.mjs): ${e.rule} ${e.file ? `${e.file}:${e.line} ` : ''}${e.detail}`);
  }
  for (const e of result.errors) {
    console.log(`  ERROR ${e.rule} ${e.file ? `${e.file}:${e.line} ` : ''}${e.detail}`);
  }
  console.log(`  undefined tokens: ${result.undefinedTokens.length} (baseline ${BASELINE_UNDEFINED_TOKENS.length}, JS-set ${JS_SET_TOKENS.length})`);
  console.log(`  errors: ${result.errors.length} new, ${result.knownErrors.length} known-baseline; warnings: ${result.warnings.length}`);

  if (result.errors.length > 0 || (strict && result.warnings.length > 0)) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
