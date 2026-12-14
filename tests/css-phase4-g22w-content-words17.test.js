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

// CSS Phase 4 G22w (content-words slice 17): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22v tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22W = {
  'All Statuses': 'تمام حیثیتیں',
  'QA Verdict': 'جانچ کا فیصلہ',
  'Outstanding': 'بقایا',
  'Contact': 'رابطہ',
  'Sector / Area': 'سیکٹر / علاقہ',
  'Wada': 'وعدہ',
  'Service': 'سروس',
  'Tick step': 'مرحلہ نشان لگائیں',
  'Untick step': 'مرحلہ نشان ہٹائیں',
  'Apply action': 'عمل لاگو کریں'
};

const G22W_ARIA = {
  'Pending Actions Center': 'زیر التوا کاموں کا مرکز',
  'Keyboard shortcuts': 'کی بورڈ شارٹ کٹ',
  'Scan QR Card': 'کیو آر کارڈ اسکین کریں',
  'Open navigation menu': 'نیویگیشن مینو کھولیں',
  'Operator mode — owner or collector': 'آپریٹر موڈ — مالک یا وصول کنندہ',
  'Search customers for field collection': 'فیلڈ وصولی کے لیے گاہک تلاش کریں'
};

test('G22w: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22W)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22w: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22W)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22w: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22W_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22w: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Two hundred thirty-five visible entries before this slice, ten
  // added here; seventy-two aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22w: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Pending Actions Center');
  const meterEl = ariaEl('Search customers for field collection');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'زیر التوا کاموں کا مرکز');
  assert.equal(meterEl.attrs['aria-label'], 'فیلڈ وصولی کے لیے گاہک تلاش کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Pending Actions Center');
  assert.equal(meterEl.attrs['aria-label'], 'Search customers for field collection');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
