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

// CSS Phase 4 G22f5 (content-words slice 108): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22F5 = {
  'Estimated Monthly EBITDA Delta:': 'تخمینی ماہانہ EBITDA فرق:',
  'Scrubbing Center Cap:': 'اسکر بنگ سینٹر حد:',
  'Pump Launch Power:': 'پمپ لانچ پاور:',
  'Injected Congestion / Load:': 'داخل کردہ بھیڑ / بوجھ:',
  'Induced Mechanical Strain:': 'پیدا شدہ مکینیکل کھچاؤ:',
  'Traffic Surge Factor:': 'ٹریفک اضافہ عنصر:',
  'Underlay Switch MTU:': 'انڈرلے سوئچ MTU:',
  'Channel Launch Power:': 'چینل لانچ پاور:',
  'Active DWDM Channels:': 'فعال DWDM چینلز:',
  'Ingress Offered Rate:': 'اندر آنے والی پیش کردہ شرح:'
};

const G22F5_ARIA = {
  'Equipment Retrieval Manifest Table': 'آلات واپسی منشور جدول',
  'Close splicing inspection modal': 'سپلائسنگ معائنہ موڈل بند کریں',
  'Fiber Splicing QA Inspection Table': 'فائبر سپلائسنگ QA معائنہ جدول',
  'Close plan migration modal': 'پلان منتقلی موڈل بند کریں',
  'Plan Migration History Audit Ledger': 'پلان منتقلی تاریخ آڈٹ لیجر',
  'Close optical acceptance dialog': 'آپٹیکل قبولیت ڈائیلاگ بند کریں'
};

test('G22f5: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22F5)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22f5: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22F5)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22f5: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22F5_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22f5: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand one hundred forty-five visible entries before
  // this slice, ten added here; six hundred eighteen aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1565); // G22j6 slice 149 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22f5: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close splicing inspection modal');
  const meterEl = ariaEl('Close optical acceptance dialog');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'سپلائسنگ معائنہ موڈل بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'آپٹیکل قبولیت ڈائیلاگ بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close splicing inspection modal');
  assert.equal(meterEl.attrs['aria-label'], 'Close optical acceptance dialog');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
