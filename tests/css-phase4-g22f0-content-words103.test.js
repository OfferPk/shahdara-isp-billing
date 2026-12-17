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

// CSS Phase 4 G22f0 (content-words slice 103): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22F0 = {
  'Destination (To):': 'منزل (کو):',
  'Material / Hardware:': 'سامان / ہارڈویئر:',
  'Quantity:': 'مقدار:',
  'Reason / Work Order Notes:': 'وجہ / ورک آرڈر نوٹس:',
  'Distribution Corridor:': 'تقسیم راہداری:',
  'Wavelength:': 'طولِ موج:',
  'Pulse Width:': 'نبض چوڑائی:',
  'Calibrated Sensor Measurement (dBm):': 'کیلیبریٹڈ سینسر پیمائش (dBm):',
  'Lineman Inspection Notes / Pole ID:': 'لائن مین معائنہ نوٹس / پول شناخت:',
  'Overall Cable Core Index (1 to Total):': 'مجموعی کیبل کور اشاریہ (1 سے کل):'
};

const G22F0_ARIA = {
  'Select Tool': 'اوزار منتخب کریں',
  'Select Contaminant': 'آلودگی منتخب کریں',
  'Humidity RH Percent': 'نمی RH فیصد',
  'Clicks or Swipes': 'کلک یا سوائپ',
  'Tech Name': 'ٹیکنیشن کا نام',
  'Close Dead Zone modal': 'ڈیڈ زون موڈل بند کریں'
};

test('G22f0: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22F0)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22f0: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22F0)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22f0: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22F0_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22f0: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand ninety-five visible entries before this slice,
  // ten added here; five hundred eighty-eight aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2205); // G22p9 slice 212 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22f0: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Tool');
  const meterEl = ariaEl('Close Dead Zone modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'اوزار منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'ڈیڈ زون موڈل بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Tool');
  assert.equal(meterEl.attrs['aria-label'], 'Close Dead Zone modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
