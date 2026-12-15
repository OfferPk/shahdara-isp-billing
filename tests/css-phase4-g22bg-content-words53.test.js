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

// CSS Phase 4 G22bg (content-words slice 53): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BG = {
  'Dated follow-up correction': 'تاریخ والی پیروی تصحیح',
  'Stock Book': 'اسٹاک کتاب',
  'Filter by month': 'مہینے کے مطابق چھانٹیں',
  'Inspect Area Customers': 'علاقہ گاہک دیکھیں',
  'Avg Loss': 'اوسط نقصان',
  'Search Certificates': 'سرٹیفکیٹ تلاش کریں',
  'Certificate ID': 'سرٹیفکیٹ شناخت',
  'Anchor Hardware': 'اینکر ہارڈویئر',
  'Span Route': 'اسپین راستہ',
  'Save anyway': 'پھر بھی محفوظ کریں'
};

const G22BG_ARIA = {
  'How vacation and seasonal holds work': 'چھٹی اور موسمی روک کیسے کام کرتی ہے',
  'Holds and resume queue': 'روک اور دوبارہ شروع قطار',
  'How the hold expiry and resume queue works': 'روک میعاد ختم اور دوبارہ شروع قطار کیسے کام کرتی ہے',
  'How non-payment suspensions work': 'عدم ادائیگی معطلیاں کیسے کام کرتی ہیں',
  'How the hold fair-use guard works': 'روک منصفانہ استعمال حفاظتی نظام کیسے کام کرتا ہے',
  'How the near-duplicate payment warning works': 'قریب نقل ادائیگی انتباہ کیسے کام کرتا ہے'
};

test('G22bg: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BG)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bg: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BG)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bg: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BG_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bg: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred ninety-five visible entries before this slice,
  // ten added here; two hundred eighty-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bg: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('How vacation and seasonal holds work');
  const meterEl = ariaEl('How the near-duplicate payment warning works');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'چھٹی اور موسمی روک کیسے کام کرتی ہے');
  assert.equal(meterEl.attrs['aria-label'], 'قریب نقل ادائیگی انتباہ کیسے کام کرتا ہے');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'How vacation and seasonal holds work');
  assert.equal(meterEl.attrs['aria-label'], 'How the near-duplicate payment warning works');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
