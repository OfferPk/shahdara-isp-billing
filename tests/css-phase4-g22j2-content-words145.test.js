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

// CSS Phase 4 G22j2 (content-words slice 145): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22J2 = {
  'Pitch Variation (µm):': 'پچ تبدیلی (µm):',
  'Arc Balance Factor (0.5 - 1.0):': 'آرک توازن عنصر (0.5 - 1.0):',
  'Drop Route / FAT Location:': 'ڈراپ راستہ / FAT مقام:',
  'Angular Cleave Mismatch (°):': 'زاویائی کلیو عدم مطابقت (°):',
  'Cable Slippage (mm):': 'کیبل پھسلن (mm):',
  'Subscriber / Trunk Demarcation:': 'صارف / ٹرنک حد بندی:',
  'Span Route / Pole IDs:': 'اسپین راستہ / پول شناخت:',
  'Lineworker / Rigger Name:': 'لائن ورکر / رگر نام:',
  'Environmental Loading State:': 'ماحولی بوجھ حالت:',
  'Right-of-Way Crossing Authority:': 'راستہ حق کراسنگ اتھارٹی:'
};

const G22J2_ARIA = {
  'اردو — Switch Language (English / اردو)': 'اردو — زبان بدلیں (English / اردو)',
  'Backup: Never. No off-device backup recorded. Tap to download a JSON backup.': 'بیک اپ: کبھی نہیں۔ کوئی آف ڈیوائس بیک اپ درج نہیں۔ JSON بیک اپ ڈاؤن لوڈ کرنے کے لیے دبائیں۔',
  'Opening cash float amount': 'ابتدائی نقد فلوٹ رقم',
  'Cash received at': 'نقد وصولی مقام',
  'Payment amount': 'ادائیگی رقم',
  'Amount paid': 'ادا شدہ رقم'
};

test('G22j2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22J2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22j2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22J2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22j2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22J2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22j2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand five hundred fifteen visible entries
  // before this slice, ten added here; eight hundred
  // forty aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1945); // G22n4 slice 187 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22j2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Cash received at');
  const meterEl = ariaEl('Payment amount');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'نقد وصولی مقام');
  assert.equal(meterEl.attrs['aria-label'], 'ادائیگی رقم');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Cash received at');
  assert.equal(meterEl.attrs['aria-label'], 'Payment amount');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
