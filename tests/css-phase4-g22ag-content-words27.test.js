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

// CSS Phase 4 G22ag (content-words slice 27): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// diagram aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AG = {
  'Recipients': 'وصول کنندگان',
  'Notes for one customer': 'ایک گاہک کے نوٹس',
  'Part reference': 'پرزہ حوالہ',
  'Claim reference': 'دعویٰ حوالہ',
  'Filter by bill': 'بل سے منتخب کریں',
  'Case': 'کیس',
  'Connector': 'کنیکٹر',
  'Movement': 'حرکت',
  'All zones': 'تمام زون',
  'All Sectors': 'تمام سیکٹر'
};

const G22AG_ARIA = {
  'OSC Telemetry and Remote Loopback Schematic Diagram': 'او ایس سی خاکہ نمائش',
  'Metro Ethernet QinQ Frame and LACP Trunk Member Status Diagram': 'میٹرو ایتھرنیٹ خاکہ نمائش',
  'Carrier SyncE Topology and Phase Error Waveform Diagram': 'کیریئر سنک خاکہ نمائش',
  'ROADM Flex-Grid WSS Switching and Optical Spectrum Analyzer Diagram': 'آر او اے ڈی ایم خاکہ نمائش',
  'Micro-OTDR Reflectometry Power vs Distance Trace Diagram': 'مائیکرو او ٹی ڈی آر خاکہ نمائش',
  'MC-LAG Dual-Chassis Forwarding Topology Diagram': 'ایم سی لیگ خاکہ نمائش'
};

test('G22ag: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AG)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ag: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AG)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ag: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AG_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ag: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Three hundred thirty-five visible entries before this slice,
  // ten added here; one hundred thirty-two aria entries before, six
  // added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ag: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('OSC Telemetry and Remote Loopback Schematic Diagram');
  const meterEl = ariaEl('MC-LAG Dual-Chassis Forwarding Topology Diagram');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'او ایس سی خاکہ نمائش');
  assert.equal(meterEl.attrs['aria-label'], 'ایم سی لیگ خاکہ نمائش');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'OSC Telemetry and Remote Loopback Schematic Diagram');
  assert.equal(meterEl.attrs['aria-label'], 'MC-LAG Dual-Chassis Forwarding Topology Diagram');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
