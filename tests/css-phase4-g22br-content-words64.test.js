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

// CSS Phase 4 G22br (content-words slice 64): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BR = {
  'MTTR (Hours)': 'اوسط مرمت وقت (گھنٹے)',
  'Latency (Jitter)': 'تاخیر (جٹر)',
  'Unit CAC': 'فی صارف حصول لاگت',
  'Avg ARPU': 'اوسط ARPU',
  'Realized Rev': 'حاصل شدہ آمدنی',
  'Net ROI': 'خالص ROI',
  'Objective': 'مقصد',
  'Overdue Window': 'بقایا مدت',
  'Overdue Dues': 'بقایا رقوم',
  'Action Protocol': 'کارروائی طریقہ'
};

const G22BR_ARIA = {
  'Review CSV Customer Import': 'CSV گاہک درآمد جائزہ',
  'CSV import conflicts and errors': 'CSV درآمد تصادم اور غلطیاں',
  'Add manual baqaya': 'دستی بقایا شامل کریں',
  'Additional Pending': 'اضافی زیر التوا',
  'Add a customer': 'گاہک شامل کریں',
  'Possible matching customer records': 'ممکنہ مماثل گاہک ریکارڈ'
};

test('G22br: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BR)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22br: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BR)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22br: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BR_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    // Add Customer F2 keyed the two dialog aria-labels properly
    // (addcust_title / addcust_dup_list_aria); the map entries stay
    // for the switch-time pass, and every other label stays unkeyed.
    const keyedByF2 = en === 'Add a customer' || en === 'Possible matching customer records';
    assert.ok(tags.every(tag => keyedByF2
      ? tag.includes('data-i18n-aria-label="addcust_')
      : !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} keying matches its lane`);
  }
});

test('G22br: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Six hundred ninety-five visible entries before this slice,
  // ten added here; three hundred forty-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2415); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22br: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Review CSV Customer Import');
  const meterEl = ariaEl('Add a customer');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'CSV گاہک درآمد جائزہ');
  assert.equal(meterEl.attrs['aria-label'], 'گاہک شامل کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Review CSV Customer Import');
  assert.equal(meterEl.attrs['aria-label'], 'Add a customer');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
