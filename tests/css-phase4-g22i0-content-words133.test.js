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

// CSS Phase 4 G22i0 (content-words slice 133): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22I0 = {
  'Transmission Optical Wavelength:': 'ترسیل آپٹیکل طول موج:',
  'Target Line Rate Application:': 'ہدف لائن شرح اطلاق:',
  'Fiber PMD Coefficient:': 'فائبر PMD گتانک:',
  'Field Engineer Dispersion Certification Notes:': 'فیلڈ انجینئر ڈسپرشن تصدیق نوٹس:',
  '1310nm Loss (dB):': '1310nm نقصان (dB):',
  '1550nm Loss (dB):': '1550nm نقصان (dB):',
  'Δ(1550-1310) Diff:': 'Δ(1550-1310) فرق:',
  'QA Status Verdict:': 'QA حیثیت فیصلہ:',
  'Fiber Specification (ITU-T):': 'فائبر تفصیل (ITU-T):',
  'Curvature Radius:': 'خم رداس:'
};

const G22I0_ARIA = {
  'Linked customer': 'منسلک گاہک',
  'Phone': 'فون',
  'Request date': 'درخواست تاریخ',
  'Payment reference': 'ادائیگی حوالہ',
  'Pending request': 'زیر التوا درخواست',
  'Router model': 'راؤٹر ماڈل'
};

test('G22i0: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22I0)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22i0: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22I0)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22i0: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22I0_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22i0: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand three hundred ninety-five visible entries
  // before this slice, ten added here; seven hundred
  // sixty-eight aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2095); // G22o9 slice 202 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22i0: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Linked customer');
  const meterEl = ariaEl('Router model');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'منسلک گاہک');
  assert.equal(meterEl.attrs['aria-label'], 'راؤٹر ماڈل');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Linked customer');
  assert.equal(meterEl.attrs['aria-label'], 'Router model');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
