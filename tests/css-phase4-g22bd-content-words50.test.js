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

// CSS Phase 4 G22bd (content-words slice 50): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BD = {
  'Show expenses': 'اخراجات دکھائیں',
  'Ticket reference': 'ٹکٹ حوالہ',
  'Claim status': 'دعویٰ حالت',
  'Promise reference': 'وعدہ حوالہ',
  'As of': 'بمطابق تاریخ',
  'Incident id': 'واقعہ شناخت',
  'Show trend': 'رجحان دکھائیں',
  'Record conversation': 'گفتگو درج کریں',
  'Record praise': 'تعریف درج کریں',
  'From connection': 'کنکشن سے'
};

const G22BD_ARIA = {
  'Carrier Segment Routing Flexible Algorithm Multi Plane Routing Chart': 'کیریئر سیگمنٹ روٹنگ لچکدار الگورتھم کثیر سطحی روٹنگ چارٹ',
  'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart': 'آپٹیکل فائبر ستارہ مجموعہ خطا ویکٹر مقدار اور انتشار میٹرکس چارٹ',
  'Optical Transport Network ITU-T G.709 Framing and FEC Telemetry Chart': 'آپٹیکل ٹرانسپورٹ نیٹ ورک آئی ٹی یو ٹی جی سات صفر نو فریمنگ اور ایف ای سی ٹیلی میٹری چارٹ',
  'Carrier MPLS-TP 1:1 Path Protection and Microsecond OAM Chart': 'کیریئر ایم پی ایل ایس ٹی پی ایک بہ ایک راستہ تحفظ اور مائیکرو سیکنڈ او اے ایم چارٹ',
  'Carrier BGP/MPLS IP VPN Multi-VRF Routing and Isolation Chart': 'کیریئر بی جی پی ایم پی ایل ایس آئی پی وی پی این کثیر وی آر ایف روٹنگ اور علیحدگی چارٹ',
  'Carrier DWDM Cascaded EDFA and DGE Telemetry Chart': 'کیریئر ڈی ڈبلیو ڈی ایم سلسلہ وار ای ڈی ایف اے اور ڈی جی ای ٹیلی میٹری چارٹ'
};

test('G22bd: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BD)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bd: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BD)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bd: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BD_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bd: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred sixty-five visible entries before this slice,
  // ten added here; two hundred seventy aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 575); // G22bd slice 50 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 276); // G22bd slice 50 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bd: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Carrier Segment Routing Flexible Algorithm Multi Plane Routing Chart');
  const meterEl = ariaEl('Carrier DWDM Cascaded EDFA and DGE Telemetry Chart');
  const otherEl = ariaEl('Carrier PTP Telecom Boundary Clock Phase Synchronization Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کیریئر سیگمنٹ روٹنگ لچکدار الگورتھم کثیر سطحی روٹنگ چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر ڈی ڈبلیو ڈی ایم سلسلہ وار ای ڈی ایف اے اور ڈی جی ای ٹیلی میٹری چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Carrier PTP Telecom Boundary Clock Phase Synchronization Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Carrier Segment Routing Flexible Algorithm Multi Plane Routing Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier DWDM Cascaded EDFA and DGE Telemetry Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Carrier PTP Telecom Boundary Clock Phase Synchronization Chart');
});
