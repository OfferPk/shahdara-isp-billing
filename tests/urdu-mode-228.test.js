import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

import {
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  PLACEHOLDER_TEXT_UR,
  isEnglishOnlyVisibleText,
  isAllowlistedVisibleText,
  translateVisibleText,
  setBidiSafeText
} from '../nav-language.js';
import { ENTRY_FILES } from '../build.mjs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('#228 t() dictionary: every English key has an Urdu translation with Urdu script', () => {
  assert.deepEqual(Object.keys(TRANSLATIONS.ur).sort(), Object.keys(TRANSLATIONS.en).sort());
  for (const [key, value] of Object.entries(TRANSLATIONS.ur)) {
    assert.ok(typeof value === 'string' && value.length > 0, `ur.${key} is non-empty`);
  }
});

test('#228 visible-text dictionary covers the main-screen buttons and every value is Urdu', () => {
  for (const key of ['+ Add payment', 'Clear', 'Paid', 'Pending', 'Partial', 'Top Defaulters', 'Monthly Report', 'Export CSV', 'Download all payment details (.txt)']) {
    assert.ok(VISIBLE_TEXT_UR[key], `visible-text Urdu exists for ${JSON.stringify(key)}`);
  }
  for (const [en, ur] of Object.entries(VISIBLE_TEXT_UR)) {
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} -> ${JSON.stringify(ur)} contains Urdu script`);
    assert.notEqual(ur, en);
  }
  for (const ur of Object.values(PLACEHOLDER_TEXT_UR)) assert.ok(/[\u0600-\u06FF]/.test(ur));
});

test('#228 pattern translations: diagnostics, fleet audits, counters and customer cards', () => {
  assert.equal(translateVisibleText('BGP Diagnostics'), 'BGP تشخیص');
  assert.equal(translateVisibleText('CPE Fleet Audit'), 'CPE فلیٹ آڈٹ');
  assert.equal(translateVisibleText('Active 12'), 'فعال 12');
  assert.equal(translateVisibleText('Not set 74'), 'منتخب نہیں 74');
  assert.equal(translateVisibleText('N #1 Test Customer 01 Package not set'), 'N #1 Test Customer 01 پیکیج منتخب نہیں');
  assert.equal(translateVisibleText('Customers 74'), 'گاہک 74');
  assert.equal(translateVisibleText('Something Unlisted'), null);
});

test('#228 English-only detection and the allow-list (toggle label, brand)', () => {
  assert.equal(isEnglishOnlyVisibleText('Top Defaulters'), true);
  assert.equal(isEnglishOnlyVisibleText('بڑے نادہندگان'), false);
  assert.equal(isEnglishOnlyVisibleText('BGP تشخیص'), false);
  assert.equal(isEnglishOnlyVisibleText('🌐 English'), true);
  assert.equal(isAllowlistedVisibleText('🌐 English'), true);
  assert.equal(isAllowlistedVisibleText('Shahdara'), true);
  assert.equal(isAllowlistedVisibleText('Top Defaulters'), false);
});

test('#228 bidi: amounts and phone numbers are wrapped in <bdi> elements', () => {
  const created = [];
  const doc = {
    createElement: tag => {
      const el = { tag, textContent: '', children: [], appendChild(c) { this.children.push(c); } };
      created.push(el);
      return el;
    },
    createTextNode: text => ({ text })
  };
  const host = {
    ownerDocument: doc,
    textContent: '',
    children: [],
    appendChild(c) { this.children.push(c); }
  };
  setBidiSafeText(host, 'کل PKR 2,500 وصول');
  const bdi = host.children.find(c => c.tag === 'bdi');
  assert.ok(bdi, 'amount is wrapped in a bdi element');
  assert.equal(bdi.textContent, 'PKR 2,500');
  setBidiSafeText(host, 'رابطہ 0300 1234567 کریں');
  assert.ok(host.children.some(c => c.tag === 'bdi' && /0300/.test(c.textContent)), 'phone number is wrapped in a bdi element');
});

test('#228 self-hosted Nastaliq font: subset css exists, is built, loads only in Urdu mode', () => {
  assert.ok(existsSync(new URL('../urdu-font.css', import.meta.url)), 'urdu-font.css exists');
  const css = read('urdu-font.css');
  assert.match(css, /font-family: 'Noto Nastaliq Urdu'/);
  assert.match(css, /src: url\(data:font\/woff2;base64,/, 'font is self-hosted as an embedded subset, no CDN');
  assert.match(css, /html\.lang-ur button[^}]*line-height: 2 !important/, 'Urdu buttons get Nastaliq line-height ≈ 2');
  assert.match(css, /html\.lang-ur table[^}]*Noto Naskh/, 'dense tables use the Naskh-first stack');
  // Every element gets Nastaliq, not just controls: styles.css locks
  // `body *` to the Latin stack with !important, so headings/labels/amounts
  // otherwise render Urdu in the device fallback while buttons use the
  // embedded Nastaliq. Thermal receipts stay excluded (print unchanged),
  // and td/th keep the dense Naskh stack after the body * rule.
  assert.match(css, /html\.lang-ur body \*:not\(\.thermal-receipt\):not\(\.thermal-receipt \*\) \{[^}]*'Noto Nastaliq Urdu'[^}]*!important/, 'all Urdu-mode text uses embedded Nastaliq, thermal print excluded');
  const bodyStar = css.indexOf('html.lang-ur body *');
  const cells = css.indexOf('html.lang-ur td');
  assert.ok(bodyStar !== -1 && cells > bodyStar, 'td/th Naskh pin comes after the body * rule so cells stay dense');
  // The body * rule is (0,3,2): :not() counts its argument, so the cell
  // pin must mirror both thermal exclusions to tie and win by coming
  // later; a plain html.lang-ur td (0,1,2) would lose and cells would
  // render Nastaliq. Cell contents (span/button/input) are pinned too.
  for (const sel of ['td', 'th', 'td *', 'th *']) {
    assert.ok(css.includes(`html.lang-ur ${sel}:not(.thermal-receipt):not(.thermal-receipt *)`), `cell pin mirrors thermal exclusions: ${sel}`);
  }
  assert.match(css.slice(cells), /html\.lang-ur th \*:not\(\.thermal-receipt\):not\(\.thermal-receipt \*\) \{[^}]*'Noto Naskh Arabic'[^}]*!important/, 'table cells and contents keep Naskh-first stack');
  // Eyebrow labels carry English tracking (styles.css .eyebrow
  // letter-spacing: 1.1px). WebKit/Safari inserts letter-spacing between
  // Urdu letters and breaks the cursive joins, so translated eyebrows
  // render as disconnected fragments on iPhone. urdu-font.css loads only
  // in Urdu mode, so resetting tracking there leaves English untouched.
  assert.match(css, /html\.lang-ur \.eyebrow \{\s*letter-spacing: normal;\s*\}/, 'Urdu eyebrows drop English letter-spacing so Safari keeps letter joins');
  const styles = read('styles.css');
  assert.match(styles, /\.eyebrow\{[^}]*letter-spacing:1\.1px/, 'base eyebrow tracking stays for English mode');
  assert.ok(css.length > 100_000, 'subset font data is embedded');
  assert.ok(ENTRY_FILES.includes('urdu-font.css'), 'build ships urdu-font.css');
  const index = read('index.html');
  assert.ok(!index.includes('urdu-font.css'), 'index.html does not preload the Urdu font (English first load stays lean)');
  const lang = read('nav-language.js');
  assert.match(lang, /ensureUrduFont/, 'language module loads the font');
  assert.match(lang, /urduFontLink/, 'font link is injected once, in Urdu mode');
});

test('#228 RTL stylesheet uses logical properties and bidi isolation', () => {
  const navCss = read('nav.css');
  assert.match(navCss, /margin-inline-start/);
  assert.match(navCss, /margin-inline-end/);
  assert.match(navCss, /inset-inline-end/);
  assert.match(navCss, /unicode-bidi: plaintext/, 'mixed English paragraphs keep punctuation order in RTL');
  assert.match(navCss, /unicode-bidi: isolate/, 'bdi elements isolate numbers/amounts');
});
