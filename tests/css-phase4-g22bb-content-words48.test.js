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

// CSS Phase 4 G22bb (content-words slice 48): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BB = {
  'Format': 'فارمیٹ',
  'Note reference': 'نوٹ حوالہ',
  'Show order': 'ترتیب دکھائیں',
  'Save checklist': 'چیک لسٹ محفوظ کریں',
  'Step number': 'مرحلہ نمبر',
  'Tick step done': 'مرحلہ مکمل نشان لگائیں',
  'App version': 'ایپ ورژن',
  'Look up': 'تلاش کریں',
  'KPI name': 'کے پی آئی نام',
  'Record reference': 'ریکارڈ حوالہ'
};

const G22BB_ARIA = {
  'Optical Fiber Kerr Nonlinear Effects and Spectral Intermodulation Chart': 'آپٹیکل فائبر کیر غیر خطی اثرات اور طیفی بین ماڈیولیشن چارٹ',
  'Core MPLS-TE Topology and Bandwidth Headroom Chart': 'کور ایم پی ایل ایس ٹی ای خاکہ اور بینڈوتھ گنجائش چارٹ',
  'Carrier Ethernet Bandwidth Profile and Token Bucket Chart': 'کیریئر ایتھرنیٹ بینڈوتھ پروفائل اور ٹوکن بکٹ چارٹ',
  'Metro Ethernet Ring Protection Topology and Switching Chart': 'میٹرو ایتھرنیٹ رنگ تحفظ خاکہ اور سوئچنگ چارٹ',
  'Carrier Ethernet OAM and Performance Monitoring Chart': 'کیریئر ایتھرنیٹ او اے ایم اور کارکردگی نگرانی چارٹ',
  'Carrier MPLS Pseudowire Encapsulation and Playout Buffer Chart': 'کیریئر ایم پی ایل ایس سیوڈووائر انکیپسولیشن اور پلے آؤٹ بفر چارٹ'
};

test('G22bb: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BB)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bb: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BB)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bb: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BB_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bb: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred forty-five visible entries before this slice,
  // ten added here; two hundred fifty-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bb: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Optical Fiber Kerr Nonlinear Effects and Spectral Intermodulation Chart');
  const meterEl = ariaEl('Carrier MPLS Pseudowire Encapsulation and Playout Buffer Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'آپٹیکل فائبر کیر غیر خطی اثرات اور طیفی بین ماڈیولیشن چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر ایم پی ایل ایس سیوڈووائر انکیپسولیشن اور پلے آؤٹ بفر چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Optical Fiber Kerr Nonlinear Effects and Spectral Intermodulation Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier MPLS Pseudowire Encapsulation and Playout Buffer Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
