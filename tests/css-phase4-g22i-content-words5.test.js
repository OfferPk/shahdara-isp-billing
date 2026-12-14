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

// CSS Phase 4 G22i (content-words slice 5): the G22h tail — form/table
// words and Close/Cancel buttons join the exact-match visible-text map,
// and aria-labels the keyed wiring never reached (close buttons,
// pagination) get their own exact-match map applied by the same
// switch-time pass. Neither map is a TRANSLATIONS key set, so i18n
// parity does not move.
const G22I = {
  'Date': 'تاریخ',
  'Note': 'نوٹ',
  'Notes': 'نوٹس',
  'Reason': 'وجہ',
  'Status': 'حیثیت',
  'Action': 'کارروائی',
  'Actions': 'کارروائیاں',
  'Close': 'بند کریں',
  'Cancel': 'منسوخ کریں',
  'Amount': 'رقم'
};

const G22I_ARIA = {
  'Close': 'بند کریں',
  'Close dialog': 'ڈائیلاگ بند کریں',
  'Note': 'نوٹ',
  'Notes': 'نوٹس',
  'Previous transactions page': 'پچھلا لین دین صفحہ',
  'Next transactions page': 'اگلا لین دین صفحہ'
};

test('G22i: every migrated form/table word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22I)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22i: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22I)) {
    assert.ok(html.includes(`>${en} <`) || html.includes(`>${en}<`),
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22i: every migrated aria-label occurs in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22I_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    assert.ok(html.includes(`aria-label="${en}"`),
      `index.html carries aria-label ${JSON.stringify(en)}`);
  }
  // The G22k slice added six more unkeyed aria-labels on top of these,
  // and each later slice (G22l through G22ab) six more after that.
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, Object.keys(G22I_ARIA).length + 150); // G22aj slice 30 grew the map
});

test('G22i: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred fifteen visible entries before this slice, ten added
  // here; the G22k slice added ten more label/header words on top, and
  // the G22l slice ten more button/label words after that, and
  // the G22n slice ten more answer/section words after that, and
  // the G22o slice ten more census label/header words after that.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22i: the switch-time pass translates aria-labels, skips keyed ones, restores English', () => {
  const ariaEl = (label, keyed = false) => {
    const attrs = { 'aria-label': label };
    if (keyed) attrs['data-i18n-aria-label'] = 'some_key';
    return {
      dataset: {}, children: [], childNodes: [], textContent: '',
      querySelectorAll: () => [],
      getAttribute: name => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => { attrs[name] = value; },
      hasAttribute: name => name in attrs,
      attrs
    };
  };
  const closeBtn = ariaEl('Close dialog');
  const prevBtn = ariaEl('Previous transactions page');
  const keyedBtn = ariaEl('Close', true);
  const otherBtn = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const ariaElements = [closeBtn, prevBtn, keyedBtn, otherBtn];
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? ariaElements : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeBtn.attrs['aria-label'], 'ڈائیلاگ بند کریں');
  assert.equal(prevBtn.attrs['aria-label'], 'پچھلا لین دین صفحہ');
  assert.equal(keyedBtn.attrs['aria-label'], 'Close', 'keyed aria-label left to its translation key');
  assert.equal(otherBtn.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeBtn.attrs['aria-label'], 'Close dialog');
  assert.equal(prevBtn.attrs['aria-label'], 'Previous transactions page');
  assert.equal(keyedBtn.attrs['aria-label'], 'Close');
  assert.equal(otherBtn.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
