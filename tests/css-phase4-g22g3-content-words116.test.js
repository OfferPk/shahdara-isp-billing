import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ARIA_LABEL_TEXT_UR,
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  translateVisibleElements,
  translateVisibleText
} from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22g3 (content-words slice 116): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G3 = {
  'Insertion Micro-Bow Deflection (1.0 - 2.0mm):': 'انسرشن مائیکرو بو انحراف (1.0 - 2.0 ملی میٹر):',
  'OTDR Launch Setup Preset:': 'OTDR لانچ سیٹ اپ پیش سیٹ:',
  'OTDR Specialist:': 'OTDR ماہر:',
  'OTDR Pulse Width (Dead Zone):': 'OTDR پلس چوڑائی (ڈیڈ زون):',
  'Fiber Type:': 'فائبر قسم:',
  'Test Wavelength:': 'ٹیسٹ طول موج:',
  'Launch Cable Dummy Spool:': 'لانچ کیبل ڈمی سپول:',
  'Fiber Under Test (FUT) Span:': 'زیر ٹیسٹ فائبر (FUT) اسپین:',
  'Receive Tail Fiber Spool:': 'وصولی ٹیل فائبر سپول:',
  'Near-End Return Loss / Reflectance:': 'قریبی سرا واپسی نقصان / عکاسی:'
};

const G22G3_ARIA = {
  'Back to customer list': 'گاہک فہرست پر واپس',
  'Suggested quick amounts': 'تجویز کردہ فوری رقمیں',
  'Loose change round-note tenders': 'کھلے پیسے راؤنڈ نوٹ ادائیگیاں',
  'Other payment method': 'دیگر ادائیگی طریقہ',
  'Override reason (no Transaction ID)': 'اوور رائیڈ وجہ (کوئی ٹرانزیکشن ID نہیں)',
  'Payment Confirmation and Receipt': 'ادائیگی تصدیق اور رسید'
};

test('G22g3: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G3)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g3: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G3)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g3: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G3_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g3: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred twenty-five visible entries before
  // this slice, ten added here; six hundred sixty-six aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1585); // G22j8 slice 151 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g3: the switch-time pass translates the new aria-labels and restores English', () => {
  const ariaEl = label => {
    const attrs = { 'aria-label': label };
    return {
      dataset: {}, children: [], childNodes: [], textContent: '',
      querySelectorAll: () => [],
      getAttribute: name => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => { attrs[name] = value; },
      hasAttribute: name => name in attrs,
      attrs
    };
  };
  const closeEl = ariaEl('Back to customer list');
  const meterEl = ariaEl('Payment Confirmation and Receipt');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'گاہک فہرست پر واپس');
  assert.equal(meterEl.attrs['aria-label'], 'ادائیگی تصدیق اور رسید');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Back to customer list');
  assert.equal(meterEl.attrs['aria-label'], 'Payment Confirmation and Receipt');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
