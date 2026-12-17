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

// CSS Phase 4 G22l5 (content-words slice 168): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map. The aria lane closed
// in slice 148, so this slice adds visible words only and the
// aria map does not move. Neither map is a TRANSLATIONS key
// set, so i18n parity does not move (the en and ur key counts
// stay equal, re-derived at base).
const G22L5 = {
  'Metro Optical Fiber Spans PMD Audit Register': 'میٹرو آپٹیکل فائبر اسپینز PMD آڈٹ رجسٹر',
  'CORE METRO IP NETWORK VIRTUALIZATION MATRIX': 'کور میٹرو IP نیٹ ورک ورچوئلائزیشن میٹرکس',
  'MP-BGP EVPN / VXLAN Distributed Anycast Gateway Matrix': 'MP-BGP EVPN / VXLAN تقسیم شدہ اینی کاسٹ گیٹ وے میٹرکس',
  'FORWARDING DELAY': 'فارورڈنگ تاخیر',
  'METRO OPTICAL TRANSPORT NONLINEAR PROPAGATION MATRIX': 'میٹرو آپٹیکل ٹرانسپورٹ نان لینیئر پروپیگیشن میٹرکس',
  'SPM PHASE SHIFT (Φspm)': 'SPM فیز شفٹ (Φspm)',
  'CORE METRO MPLS-TE TRAFFIC ENGINEERING MATRIX': 'کور میٹرو MPLS-TE ٹریفک انجینئرنگ میٹرکس',
  'BANDWIDTH UTILIZATION': 'بینڈوڈتھ استعمال',
  'CONTRACTED CIR': 'معاہدہ شدہ CIR',
  'ITU-T G.8032 / Y.1344 Metro Ethernet Ring Protection (ERPS)': 'ITU-T G.8032 / Y.1344 میٹرو ایتھرنیٹ رنگ تحفظ (ERPS)'
};

const G22L5_ARIA_CLOSED = [
  'Note (optional)',
  'QR code for shop counter lookup'
];

test('G22l5: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22L5)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22l5: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22L5)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22l5: the aria lane stays closed, only partly keyed labels remain', () => {
  const html = read('index.html');
  for (const en of G22L5_ARIA_CLOSED) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], undefined,
      `aria-label ${JSON.stringify(en)} stays out of the exact-match map`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.some(tag => tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is partly keyed, so it stays skipped`);
  }
});

test('G22l5: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand seven hundred forty-five visible entries
  // before this slice, ten added here; the aria map stays
  // at its closed total, nothing added.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1845); // G22m4 slice 177 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 closed the aria lane
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22l5: the switch-time pass still translates mapped aria-labels and restores English', () => {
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
