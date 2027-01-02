// Batch34 (Chief idea 2026-12-31): Router/device register.
// Pattern-fake sirf, asal serial/customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRouterRegister, routerRegisterHtml, maskSerial, deviceAgeDays } from '../router-register.js';
import { TRANSLATIONS } from '../nav-language.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const customers = [
  { id: 'C-1', name: 'Test Customer 1', mohalla: 'Test Mohalla', routerModel: 'TestRouter X1', serialNumber: 'TESTSERIAL1234', connectionDate: '2022-06-15' },
  { id: 'C-2', name: 'Test Customer 2', mohalla: 'Test Mohalla', routerModel: '', serialNumber: '', addedOn: '2026/12/01' },
  { id: 'C-3', name: 'Test Customer 3', archived: 'yes', routerModel: 'Old', serialNumber: 'TEST9999', connectionDate: '2020-01-01' },
];

test('B34 core: register model/serial masked/umar, archived bahar, purani device pehle', () => {
  const view = buildRouterRegister(customers, '2026-12-31');
  assert.equal(view.rows.length, 2);
  assert.equal(view.rows[0].customerId, 'C-1');
  assert.equal(view.rows[0].serialMasked, '••••1234');
  assert.equal(view.rows[0].oldDevice, true);
  assert.deepEqual(view.summary, { total: 2, withModel: 1, withSerial: 1, withDate: 2, missing: 1, oldDevices: 1 });
  const html = routerRegisterHtml(view, {});
  assert.ok(!html.includes('TESTSERIAL1234'), 'poora serial kabhi nahi');
  assert.ok(html.includes('••••1234'));
});

test('B34: khaali record imaandari se khaali, andaza nahi, password kabhi nahi', () => {
  const view = buildRouterRegister([{ id: 'C-9', name: 'Test Customer 9', wifiPassword: 'secret-test', routerAdminPassword: 'secret-test' }], '2026-12-31');
  assert.equal(view.rows[0].model, '');
  assert.equal(view.rows[0].ageDays, null);
  const html = routerRegisterHtml(view, {});
  assert.ok(html.includes('Not recorded'));
  assert.ok(!html.includes('secret-test'));
  assert.equal(routerRegisterHtml({ rows: [] }, {}).includes('No active customer'), true);
});

test('B34 enhancements: canonical tareekh, mask, umar hisaab, duplicate nahi', () => {
  assert.equal(deviceAgeDays('2026/12/01', '2026-12-31'), 30);
  assert.equal(deviceAgeDays('۲۰۲۶-۱۲-۰۱', '2026-12-31'), 30);
  assert.equal(deviceAgeDays('kachra', '2026-12-31'), null);
  assert.equal(deviceAgeDays('2027-01-01', '2026-12-31'), null, 'mustaqbil ki tareekh umar nahi');
  assert.equal(maskSerial('AB12'), '••••');
  assert.equal(buildRouterRegister([customers[0], customers[0]], '2026-12-31').rows.length, 1);
});

test('B34 wiring/i18n: app section, 13 keys parity', () => {
  assert.ok(app.includes('renderRouterRegister()'));
  assert.ok(app.includes("from './router-register.js'"));
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6354 + 327);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6354 + 327);
  for (const key of ['routerreg_heading', 'routerreg_note', 'routerreg_old', 'routerreg_summary']) {
    assert.ok(TRANSLATIONS.en[key] && TRANSLATIONS.ur[key], key);
  }
});
