// Add Customer IP/MAC/GPS-pin JS batch — 20 verified fixes.
// Pattern-fake data only: synthetic IPs, MACs and coordinates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidIpv4, ipv4HintState } from '../ipv4-validation.js';
import { isFullMacAddress, isRandomizedMac, macOuiVendor, normalizeMacHex } from '../mac-oui-lookup.js';
import {
  captureCurrentPosition,
  clearSplitterBoxPin,
  formatGpsDistance,
  getSplitterBoxPin,
  normalizeGpsPin,
  sanitizeSplitterBoxGps,
  setSplitterBoxPin,
  sortEntriesByNearest,
  SPLITTER_BOX_GPS_STORAGE_KEY
} from '../gps-pin-helper.js';

const INV = '\u202E';
const ZW = '\u200B';

// --- ipv4-validation.js -------------------------------------------------

test('fix 1: IPv4 rejects non-string forgeries (array/object/number/bool)', () => {
  assert.equal(isValidIpv4(['192.168.1.1']), false);
  assert.equal(isValidIpv4({ toString: () => '192.168.1.1' }), false);
  assert.equal(isValidIpv4(19216811), false);
  assert.equal(ipv4HintState(['192.168.1.1']).valid, false);
  assert.equal(isValidIpv4('192.168.1.1'), true);
  assert.equal(isValidIpv4(' 192.168.1.10 '), true);
});

test('fix 2: IPv4 folds Urdu/Arabic digits and separator variants', () => {
  assert.equal(isValidIpv4('۱۹۲.۱۶۸.۱.۱'), true);
  assert.equal(ipv4HintState('١٩٢.١٦٨.١.١').valid, true);
  assert.equal(isValidIpv4('192。168。1。1'), true);
  assert.equal(isValidIpv4('192٫168٫1٫1'), true);
  assert.equal(isValidIpv4('۱۹۲.168.01.1'), false);
});

test('fix 3: IPv4 strips bidi/zero-width forgeries', () => {
  assert.equal(isValidIpv4(`192.168.1.1${INV}`), true);
  assert.equal(ipv4HintState(`192.168.${ZW}1.1`).valid, true);
});

test('fix 4: IPv4 placeholder reads as empty hint, never malformed', () => {
  for (const value of ['Not set', 'N/A', '-', 'unknown', 'none']) {
    assert.deepEqual(ipv4HintState(value), { empty: true, valid: false, tip: false }, value);
    assert.equal(isValidIpv4(value), false, value);
  }
});

test('fix 5: IPv4 partial tip only when appending can finish it', () => {
  assert.equal(ipv4HintState('192..1').tip, false);
  assert.equal(ipv4HintState('.192').tip, false);
  assert.equal(ipv4HintState('.').tip, false);
  assert.equal(ipv4HintState('192.168.1.').tip, true);
  assert.equal(ipv4HintState('192.168.1').tip, true);
  assert.equal(ipv4HintState('999.1.1.1').tip, false);
});

// --- mac-oui-lookup.js --------------------------------------------------

test('fix 6: MAC rejects non-string forgeries', () => {
  assert.equal(macOuiVendor(['C8:3A:35:11:22:33']), null);
  assert.equal(normalizeMacHex({ toString: () => 'C83A35112233' }), null);
  assert.equal(normalizeMacHex(true), null);
  assert.equal(macOuiVendor('C8:3A:35:11:22:33'), 'Tenda');
});

test('fix 7: MAC separator grouping is strict, typing states preserved', () => {
  for (const bad of [
    'C8::3A::35::11::22::33', ':C8:3A:35:11:22:33', 'C8:3A:35:11:22:33:',
    'C8-3A:35.11 22 33', 'C:83:A3:51:12:23:3', 'C83.A35.112.233', '02::'
  ]) {
    assert.equal(normalizeMacHex(bad), null, bad);
    assert.equal(macOuiVendor(bad), null, bad);
  }
  assert.equal(isRandomizedMac('02::'), false);
  // Accepted formats and still-typing states keep working.
  assert.equal(macOuiVendor('C83A.3511.2233'), 'Tenda');
  assert.equal(macOuiVendor('C8 3A 35 11 22 33'), 'Tenda');
  assert.equal(normalizeMacHex('C8:'), 'C8');
  assert.equal(normalizeMacHex('C8:3'), 'C83');
  assert.equal(isRandomizedMac('02:'), true);
  assert.equal(isFullMacAddress('C8:3A:35:11:22:33'), true);
});

test('fix 8: MAC folds Urdu/Arabic digits', () => {
  assert.equal(macOuiVendor('C۸:3A:35:11:22:33'), 'Tenda');
  assert.equal(normalizeMacHex('۰۲:۱۱:۲۲:۳۳:۴۴:۵۵'), '021122334455');
  assert.equal(isRandomizedMac('۰۲:۱۱:۲۲:۳۳:۴۴:۵۵'), true);
});

test('fix 9: MAC strips bidi/zero-width forgeries', () => {
  assert.equal(macOuiVendor(`C8:3A:35:11:22:33${INV}`), 'Tenda');
  assert.equal(normalizeMacHex(`C8${ZW}:3A:35:11:22:33`), 'C83A35112233');
});

test('fix 10: MAC folds fullwidth separators', () => {
  assert.equal(macOuiVendor('C8：3A：35：11：22：33'), 'Tenda');
  assert.equal(macOuiVendor('C8－3A－35－11－22－33'), 'Tenda');
  assert.equal(macOuiVendor('C83A．3511．2233'), 'Tenda');
});

// --- gps-pin-helper.js --------------------------------------------------

test('fix 11: blank-string coordinates are no pin, never 0,0', () => {
  assert.equal(normalizeGpsPin({ gpsLat: ' ', gpsLng: ' ' }), null);
  assert.equal(normalizeGpsPin({ gpsLat: '', gpsLng: '' }), null);
  assert.deepEqual(normalizeGpsPin({ gpsLat: 0, gpsLng: 0 }), { lat: 0, lng: 0 });
});

test('fix 12: coordinate forgeries rejected (bool/array/object/array source)', () => {
  assert.equal(normalizeGpsPin({ gpsLat: true, gpsLng: false }), null);
  assert.equal(normalizeGpsPin({ gpsLat: [33.766], gpsLng: [73.135] }), null);
  assert.equal(normalizeGpsPin({ gpsLat: [], gpsLng: [] }), null);
  assert.equal(normalizeGpsPin({ gpsLat: { valueOf: () => 33.766 }, gpsLng: 73.135 }), null);
  const arraySource = [];
  arraySource.lat = 33.766;
  arraySource.lng = 73.135;
  assert.equal(normalizeGpsPin(arraySource), null);
  assert.deepEqual(normalizeGpsPin({ gpsLat: '33.766', gpsLng: 73.135 }), { lat: 33.766, lng: 73.135 });
});

test('fix 13: coordinates fold Urdu digits and strip bidi marks', () => {
  assert.deepEqual(normalizeGpsPin({ gpsLat: '۳۳.۷۶۶', gpsLng: '۷۳.۱۳۵' }), { lat: 33.766, lng: 73.135 });
  assert.deepEqual(normalizeGpsPin({ gpsLat: `33.766${INV}`, gpsLng: 73.135 }), { lat: 33.766, lng: 73.135 });
});

test('fix 14: hex/scientific/placeholder coordinate strings rejected', () => {
  assert.equal(normalizeGpsPin({ gpsLat: '0x21', gpsLng: '0x49' }), null);
  assert.equal(normalizeGpsPin({ gpsLat: '3.3766e1', gpsLng: 73.135 }), null);
  assert.equal(normalizeGpsPin({ gpsLat: 'Not set', gpsLng: 'Not set' }), null);
  assert.deepEqual(normalizeGpsPin({ gpsLat: '+33.766', gpsLng: '73.135' }), { lat: 33.766, lng: 73.135 });
});

test('fix 15: distance label never masquerades from forged input', () => {
  assert.equal(formatGpsDistance(' '), '—');
  assert.equal(formatGpsDistance(true), '—');
  assert.equal(formatGpsDistance([500]), '—');
  assert.equal(formatGpsDistance('0x10'), '—');
  assert.equal(formatGpsDistance('۵۰۰'), '500 m');
  assert.equal(formatGpsDistance(240.4), '240 m');
  assert.equal(formatGpsDistance(999.6), '1.0 km');
  assert.equal(formatGpsDistance(null), '—');
});

test('fix 16: nearest sort survives junk customer rows without throwing', () => {
  const sorted = sortEntriesByNearest(
    [{ id: 'a' }],
    [null, undefined, 'junk', { id: 'a', gpsLat: 33.766, gpsLng: 73.135 }],
    { lat: 33.766, lng: 73.135 }
  );
  assert.equal(sorted[0].distanceMeters, 0);
});

test('fix 17: nearest sort duplicate id first-wins and id type folds', () => {
  const origin = { lat: 33.766, lng: 73.135 };
  const dup = sortEntriesByNearest(
    [{ id: 'a' }],
    [{ id: 'a', gpsLat: 33.766, gpsLng: 73.135 }, { id: 'a' }],
    origin
  );
  assert.equal(dup[0].distanceMeters, 0);
  const folded = sortEntriesByNearest(
    [{ id: 5 }],
    [{ id: '5', gpsLat: 33.766, gpsLng: 73.135 }],
    origin
  );
  assert.equal(folded[0].distanceMeters, 0);
  const mapFolded = sortEntriesByNearest(
    [{ id: '5' }],
    new Map([[5, { gpsLat: 33.766, gpsLng: 73.135 }]]),
    origin
  );
  assert.equal(mapFolded[0].distanceMeters, 0);
});

test('fix 18: sanitize box pins — proto key kept, placeholder/bidi/dup handled', () => {
  const input = JSON.parse('{"__proto__":{"lat":33.766,"lng":73.135},"Not set":{"lat":1,"lng":2}}');
  input[`DB-01${INV}`] = { lat: 1, lng: 2 };
  input[' DB-02 '] = { lat: 1, lng: 2 };
  input['DB-02'] = { lat: 3, lng: 4 };
  const pins = sanitizeSplitterBoxGps(input);
  assert.equal(Object.hasOwn(pins, '__proto__'), true);
  assert.deepEqual(pins['__proto__'], { lat: 33.766, lng: 73.135 });
  assert.equal(Object.hasOwn(pins, 'Not set'), false);
  assert.deepEqual(pins['DB-01'], { lat: 1, lng: 2 });
  assert.deepEqual(pins['DB-02'], { lat: 1, lng: 2 });
  assert.equal(JSON.parse(JSON.stringify(pins))['__proto__'].lat, 33.766);
});

test('fix 19: box pin set/get/clear round-trips proto id, rejects forged ids', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
  assert.deepEqual(setSplitterBoxPin('__proto__', { lat: 33.766, lng: 73.135 }, storage), { lat: 33.766, lng: 73.135 });
  assert.deepEqual(getSplitterBoxPin('__proto__', storage), { lat: 33.766, lng: 73.135 });
  assert.match(data.get(SPLITTER_BOX_GPS_STORAGE_KEY), /__proto__/);
  assert.equal(clearSplitterBoxPin('__proto__', storage), true);
  assert.equal(getSplitterBoxPin('__proto__', storage), null);
  assert.equal(setSplitterBoxPin('Not set', { lat: 1, lng: 2 }, storage), null);
  assert.equal(setSplitterBoxPin(['DB-09'], { lat: 1, lng: 2 }, storage), null);
  assert.deepEqual(setSplitterBoxPin('DB-01', { lat: 1, lng: 2 }, storage), { lat: 1, lng: 2 });
  assert.deepEqual(getSplitterBoxPin(`DB-01${INV}`, storage), { lat: 1, lng: 2 });
});

test('fix 20: capture options clamped, null options safe, string error code folds', async () => {
  let seen = null;
  const geo = {
    getCurrentPosition(ok, err, opts) {
      seen = opts;
      ok({ coords: { latitude: 33.766, longitude: 73.135 } });
    }
  };
  assert.deepEqual(await captureCurrentPosition(geo, null), { ok: true, lat: 33.766, lng: 73.135 });
  assert.equal(seen.timeout, 15000);
  await captureCurrentPosition(geo, { timeout: -5, maximumAge: -1 });
  assert.equal(seen.timeout, 1000);
  assert.equal(seen.maximumAge, 0);
  await captureCurrentPosition(geo, { timeout: 1e12, maximumAge: 1e12 });
  assert.equal(seen.timeout, 60000);
  assert.equal(seen.maximumAge, 3600000);
  const denied = { getCurrentPosition(ok, err) { err({ code: '1' }); } };
  assert.deepEqual(await captureCurrentPosition(denied), { ok: false, reason: 'denied' });
  const boolCoords = { getCurrentPosition(ok) { ok({ coords: { latitude: true, longitude: false } }); } };
  assert.deepEqual(await captureCurrentPosition(boolCoords), { ok: false, reason: 'unavailable' });
});
