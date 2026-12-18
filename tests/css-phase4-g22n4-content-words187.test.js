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

// CSS Phase 4 G22n4 (content-words slice 187): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map. The aria lane closed
// in slice 148, so this slice adds visible words only and the
// aria map does not move. Neither map is a TRANSLATIONS key
// set, so i18n parity does not move (the en and ur key counts
// stay equal, re-derived at base).
const G22N4 = {
  'CUSTOMER QUESTIONS': 'کسٹمر کے سوالات',
  'Inbound enquiry log and unanswered-enquiry queue': 'آنے والی استفسارات کا لاگ اور غیر جواب شدہ استفسارات کی قطار',
  'Questions from WhatsApp or phone, worked oldest first.': 'واٹس ایپ یا فون سے سوالات، سب سے پرانے پہلے نمٹائے جاتے ہیں۔',
  'Record enquiry': 'استفسار درج کریں',
  'Reopen enquiry': 'استفسار دوبارہ کھولیں',
  'Remove enquiry': 'استفسار ہٹائیں',
  'EQUIPMENT DEPOSITS': 'آلات کی ضمانتی رقوم',
  'Customer equipment deposit register': 'کسٹمر آلات ضمانتی رقم رجسٹر',
  'One record per device held against a refundable deposit.': 'قابل واپسی ضمانتی رقم کے بدلے رکھے گئے ہر آلے کا ایک ریکارڈ۔',
  'Record deposit': 'ضمانتی رقم درج کریں'
};

const G22N4_ARIA_CLOSED = [
  'Note (optional)',
  'QR code for shop counter lookup'
];

test('G22n4: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22N4)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22n4: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22N4)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22n4: the aria lane stays closed, only partly keyed labels remain', () => {
  const html = read('index.html');
  for (const en of G22N4_ARIA_CLOSED) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], undefined,
      `aria-label ${JSON.stringify(en)} stays out of the exact-match map`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.some(tag => tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is partly keyed, so it stays skipped`);
  }
});

test('G22n4: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand nine hundred thirty-five visible entries
  // before this slice, ten added here; the aria map stays
  // at its closed total, nothing added.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2395); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 closed the aria lane
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22n4: the switch-time pass still translates mapped aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Connection fee');
  const meterEl = ariaEl('Router price');
  const otherEl = ariaEl('QR code for shop counter lookup'); // partly keyed, stays unmapped
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کنکشن فیس');
  assert.equal(meterEl.attrs['aria-label'], 'راؤٹر قیمت');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Connection fee');
  assert.equal(meterEl.attrs['aria-label'], 'Router price');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
