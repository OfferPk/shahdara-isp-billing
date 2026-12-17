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

// CSS Phase 4 G22i7 (content-words slice 140): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22I7 = {
  'Joint Location / FAT Box:': 'جوائنٹ مقام / FAT بکس:',
  'Shahdara Field Preset:': 'شاہدرہ فیلڈ پری سیٹ:',
  'Left Fiber (Feeder / Trunk):': 'بائیں فائبر (فیڈر / ٹرنک):',
  'Right Fiber (Drop / Pigtail):': 'دائیں فائبر (ڈراپ / پگ ٹیل):',
  'Splicer Alignment System:': 'اسپلائسر الائنمنٹ سسٹم:',
  'Cleave Tilt Angle (θ):': 'کلیو جھکاؤ زاویہ (θ):',
  'Left Concentricity Error (µm):': 'بائیں ہم مرکزیت خرابی (µm):',
  'Right Concentricity Error (µm):': 'دائیں ہم مرکزیت خرابی (µm):',
  'Technician / Splicer Lead:': 'ٹیکنیشن / اسپلائسر سربراہ:',
  'Joint Location / Closure ID:': 'جوائنٹ مقام / کلوزر ID:'
};

const G22I7_ARIA = {
  'Paste the QR link or code text': 'QR لنک یا کوڈ متن چسپاں کریں',
  'VER code or receipt number': 'VER کوڈ یا رسید نمبر',
  'Scorecard month': 'اسکور کارڈ مہینہ',
  'Wallet ledger month': 'والٹ کھاتہ مہینہ',
  'Filter by wallet': 'والٹ کے مطابق چھانٹیں',
  'Filter by verification status': 'تصدیق حالت کے مطابق چھانٹیں'
};

test('G22i7: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22I7)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22i7: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22I7)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22i7: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22I7_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22i7: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand four hundred sixty-five visible entries
  // before this slice, ten added here; eight hundred
  // ten aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2135); // G22p3 slice 206 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22i7: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Paste the QR link or code text');
  const meterEl = ariaEl('Filter by verification status');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'QR لنک یا کوڈ متن چسپاں کریں');
  assert.equal(meterEl.attrs['aria-label'], 'تصدیق حالت کے مطابق چھانٹیں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Paste the QR link or code text');
  assert.equal(meterEl.attrs['aria-label'], 'Filter by verification status');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
