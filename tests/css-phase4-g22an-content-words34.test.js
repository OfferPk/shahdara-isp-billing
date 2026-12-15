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

// CSS Phase 4 G22an (content-words slice 34): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AN = {
  'Concession reference': 'رعایت حوالہ',
  'Run month': 'رن مہینہ',
  'Filter by package': 'پیکیج کے مطابق چھانٹیں',
  'Date paid': 'ادائیگی تاریخ',
  'Record credit': 'کریڈٹ درج کریں',
  'Bill it settles': 'جو بل نمٹاتا ہے',
  'Instalments': 'اقساط',
  'Record schedule': 'شیڈول درج کریں',
  'Record sheet': 'شیٹ درج کریں',
  'Issue date': 'اجراء تاریخ'
};

const G22AN_ARIA = {
  'Install Shahdara ISP Billing app': 'شاہدرہ آئی ایس پی بلنگ ایپ انسٹال کریں',
  'Toggle dark/light theme': 'تاریک/روشن تھیم بدلیں',
  'Filter recent payments by method': 'حالیہ ادائیگیاں طریقے کے مطابق چھانٹیں',
  'Billing sections': 'بلنگ حصے',
  'Main mobile navigation': 'مرکزی موبائل نیویگیشن',
  'Quick Actions Sheet': 'فوری اعمال شیٹ'
};

test('G22an: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AN)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22an: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AN)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22an: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AN_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    // index.html escapes the ampersand in two of these labels.
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22an: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Four hundred five visible entries before this slice,
  // ten added here; one hundred seventy-four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22an: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Install Shahdara ISP Billing app');
  const meterEl = ariaEl('Quick Actions Sheet');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'شاہدرہ آئی ایس پی بلنگ ایپ انسٹال کریں');
  assert.equal(meterEl.attrs['aria-label'], 'فوری اعمال شیٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Install Shahdara ISP Billing app');
  assert.equal(meterEl.attrs['aria-label'], 'Quick Actions Sheet');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
