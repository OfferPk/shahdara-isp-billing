// Info tab (Chief 2026-12-24): OLT SFP price note + router signal range.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCREENS, parseRoute } from '../screen-router.js';
import { TRANSLATIONS } from '../nav-language.js';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const router = readFileSync(new URL('../screen-router.js', import.meta.url), 'utf8');

test('Info tab exists in view nav, More menu and as its own view', () => {
  assert.match(index, /id="showInfoButton" class="view-nav-button"/);
  assert.match(index, /data-mobile-more="info" id="mobileMoreInfoBtn"/);
  assert.match(index, /<section id="infoView" class="phase3-view"[^>]*hidden>/);
  assert.match(app, /info:\['infoView','showInfoButton'\]/);
  assert.match(app, /showInfoButton'\)\?\.addEventListener\('click',\(\)=>\{switchView\('info'\)/);
});

test('Info route is registered and synced', () => {
  assert.equal(SCREENS.info.view, 'infoView');
  assert.equal(SCREENS.info.tab, 'showInfoButton');
  assert.deepEqual(parseRoute('#/info'), { screen: 'info' });
  assert.match(router, /\['infoView', 'showInfoButton'\]/);
  assert.match(router, /info: 'infoView'/);
});

test('Chief malomat is present in Urdu and English', () => {
  assert.match(TRANSLATIONS.ur.info_olt_body, /5 dBm.*کم قیمت/);
  assert.match(TRANSLATIONS.ur.info_olt_body, /7 dBm.*مہنگی/);
  assert.match(TRANSLATIONS.ur.info_router_body, /-8 dBm/);
  assert.match(TRANSLATIONS.ur.info_router_body, /-24 dBm/);
  assert.match(TRANSLATIONS.ur.info_router_body, /-27 dBm.*دعویٰ/);
  assert.match(TRANSLATIONS.en.info_olt_body, /5 dBm SFP.*lower price/);
  assert.match(TRANSLATIONS.en.info_olt_body, /7 dBm SFP.*more expensive/);
  assert.match(TRANSLATIONS.en.info_router_body, /-27 dBm.*only the company claim/);
  for (const key of Object.keys(TRANSLATIONS.en).filter(k => k.startsWith('info_'))) {
    assert.ok(TRANSLATIONS.ur[key], `ur missing ${key}`);
  }
});

test('signal checker verdicts follow Chief ranges exactly', () => {
  const fn = app.slice(app.indexOf('function infoSignalVerdict'), app.indexOf('if (typeof window', app.indexOf('function infoSignalVerdict')));
  const verdict = new Function(`${fn}; return infoSignalVerdict;`)();
  assert.equal(verdict(-8), 'good');
  assert.equal(verdict(-20), 'good');
  assert.equal(verdict(-24), 'good');
  assert.equal(verdict(-24.1), 'claim');
  assert.equal(verdict(-27), 'claim');
  assert.equal(verdict(-27.1), 'outside');
  assert.equal(verdict(-7), 'outside');
  assert.equal(verdict(''), 'invalid');
  assert.equal(verdict('abc'), 'invalid');
});

test('Info tab holds no customer data and keeps share text exact', () => {
  const section = index.slice(index.indexOf('id="infoView"'), index.indexOf('id="waTemplatesView"'));
  assert.doesNotMatch(section, /customer(Name|Phone|Id)|03055669955/);
  assert.match(app, /infoShareText/);
  assert.doesNotMatch(app.slice(app.indexOf('// Info tab')), /\bOLT\b/);
});
