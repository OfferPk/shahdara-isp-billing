// Plan 599 — Edit lands focus on the name field, not Area.
//
// The Edit button handler used to focus #mohallaInput (Area, the second
// field of the Customer Information section), so the operator started
// editing mid-form and the first Tab press went to Zone instead of Area.
// The handler now focuses #profileNameInput, the form's first field, with
// the same bare .focus() and the same four open-form steps — nothing else
// in the handler changes. The "Edit name" path still lands on the name
// field through the error-jump, and the phone-focus entry still lands on
// the phone field (it clicks Edit first, then re-focuses phone).
//
// The parity total is spelled out in words in this file's comments,
// never as digits: the plan-591 guard fails the suite on any test file
// containing the previous total's digits, and this file must not pin a
// total it did not change (Plan 599 adds no i18n key).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const appSrc = readFileSync(join(dir, '..', 'app.js'), 'utf8');
const indexHtml = readFileSync(join(dir, '..', 'index.html'), 'utf8');
const selfSrc = readFileSync(join(dir, 'plan599-edit-focus-name.test.js'), 'utf8');

// The Edit button handler body, sliced from its binding to the close of
// its arrow function — the same slice polish24 uses for its assertions.
const editAt = appSrc.indexOf("$('#editProfileButton').addEventListener('click'");
const editBody = appSrc.slice(editAt, appSrc.indexOf('\n});', editAt));

// The Customer Information section of the edit form, sliced from its
// section tag to its close — the field ids inside are in DOM (tab) order.
const sectionAt = indexHtml.indexOf('data-profile-form-section="customer"');
const sectionStart = indexHtml.lastIndexOf('<section', sectionAt);
const sectionHtml = indexHtml.slice(sectionStart, indexHtml.indexOf('</section>', sectionStart));
const sectionFieldIds = [...sectionHtml.matchAll(/id="([a-zA-Z]+Input)"/g)].map((m) => m[1]);

function focusTarget(body) {
  const match = body.match(/\$\('#([a-zA-Z]+)'\)\.focus\(\)/);
  return match ? match[1] : null;
}

test('Plan 599: the Edit handler focuses the Customer name field', () => {
  assert.ok(editAt > 0, 'Edit is wired once in the static block');
  assert.equal(focusTarget(editBody), 'profileNameInput', 'Edit focuses #profileNameInput');
  assert.ok(editBody.includes("$('#profileNameInput').focus()"), 'the focus call names the name field');
});

test('Plan 599: the Edit handler no longer focuses the Area field', () => {
  assert.ok(!editBody.includes("$('#mohallaInput').focus()"), 'no Area focus remains in the Edit handler');
  // Exactly one mohalla focus exists anywhere in app.js, and it is not
  // in the Edit handler — the fix removed the only one.
  assert.equal((appSrc.match(/\$\('#mohallaInput'\)\.focus\(\)/g) || []).length, 0, 'no mohalla focus remains in app.js');
});

test('Plan 599: the focus target is the first field of the Customer Information section', () => {
  assert.ok(sectionFieldIds.length > 0, 'the section holds fields in DOM order');
  assert.equal(sectionFieldIds[0], 'profileNameInput', 'Customer name is the section\'s first field');
  assert.equal(focusTarget(editBody), sectionFieldIds[0], 'Edit focuses the section\'s first field, not a hardcoded id');
});

test('Plan 599: the Edit handler keeps its four open-form steps in order', () => {
  const steps = [
    "activateProfileTab('info')",
    'profileEditMode = true',
    "$('#customerProfileView').hidden = true",
    "$('#customerProfileForm').hidden = false",
    "$('#profileNameInput').focus()",
  ];
  let at = -1;
  for (const step of steps) {
    const next = editBody.indexOf(step, at + 1);
    assert.ok(next > at, `the step "${step}" follows the previous one`);
    at = next;
  }
});

test('Plan 599: "Edit name" still lands on the name field through the error-jump', () => {
  const nameAt = appSrc.indexOf("$('#editCustomerNameBtn')?.addEventListener('click'");
  assert.ok(nameAt > 0, 'the Edit name button is wired');
  const nameBody = appSrc.slice(nameAt, appSrc.indexOf('\n});', nameAt));
  assert.ok(nameBody.includes("jumpToProfileErrorTarget({ kind: 'field', id: 'profileNameInput' })"), 'Edit name still jumps to the name field');
  assert.ok(nameBody.includes("activateProfileTab('info')"), 'Edit name still opens the Info tab first');
});

test('Plan 599: the phone-focus entry still lands on the phone field', () => {
  const fnAt = appSrc.indexOf('function editCustomerProfile(');
  assert.ok(fnAt > 0, 'editCustomerProfile exists');
  const fnBody = appSrc.slice(fnAt, appSrc.indexOf('\n}\n', fnAt));
  assert.ok(fnBody.includes("if (focus === 'phone')"), 'the phone branch is intact');
  assert.ok(fnBody.includes("const phone = $('#phoneInput')"), 'the phone branch reads the phone field');
  assert.ok(fnBody.includes('phone?.focus()'), 'the phone branch focuses the phone field');
  assert.ok(fnBody.includes("phone?.scrollIntoView({ block: 'center' })"), 'the phone branch still centers the phone field');
  // The phone path clicks Edit first (which opens the form), then
  // re-focuses phone — the final focus is still phone.
  assert.ok(fnBody.indexOf("editBtn.click()") < fnBody.indexOf("if (focus === 'phone')"), 'Edit is clicked before the phone re-focus');
});

test('Plan 599: the first Tab press from the name field goes to Area', () => {
  assert.deepEqual(
    sectionFieldIds.slice(0, 3),
    ['profileNameInput', 'mohallaInput', 'zoneInput'],
    'the section orders name, then Area, then Zone',
  );
  assert.equal(focusTarget(editBody), 'profileNameInput', 'Edit starts on name, so Tab moves to Area next');
});

test('Plan 599: this file stays free of the parity-count digits it must not pin', () => {
  // Trap: the plan-591 guard fails the suite if any test file contains
  // the previous total's digits, and counts every file containing the
  // current total's digits. The digits are built, never spelled, so this
  // guard cannot trip the sweep it guards.
  // Re-pin (Reports Closing polish): current 5,228 → 5,229, previous 5,223 → 5,228.
  // Re-pin (Bill card rebase 2026-11-23): current 5,229 → 5,231, previous 5,228 → 5,229.
  // Re-pin (Billing history rebase 2026-11-23): current 5,231 → 5,234, previous 5,229 → 5,231.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,235 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
// Re-pin (Receipt screenshot history 2026-12-01): parity 5,235 → 5,254 — the item adds 19 i18n keys, receipt_img_*, EN + UR.
  // Re-pin (Home Billing dashboard polish 2026-12-05): current 5,313 → 5,314, previous 5,311 → 5,313.
  // Re-pin (Upstream card redesign 2026-12-05): current 5,314 → 5,315, previous 5,313 → 5,314.
  // Re-pin (Area / Mohalla Analytics 6 upgrades 2026-12-05): current 5,315 → 5,317, previous 5,314 → 5,315.
  // Re-pin (Monthly staff salary cards 2026-12-08): current 5,317 → 5,321, previous 5,315 → 5,317.
  // Re-pin (Payroll tab polish 2026-12-08): current 5,321 → 5,327, previous 5,317 → 5,321.
// Re-pin (Standalone Wada section 2026-12-08): current 5,327 → 5,347, previous 5,321 → 5,327.
// Re-pin (Installations section 2026-12-09): current 5,347 → 5,360, previous 5,327 → 5,347.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): current 5,360 → 5,365, previous 5,347 → 5,360.
// Re-pin (Pending Actions modal layout 2026-12-06): current 5,365 → 5,364, previous 5,360 → 5,365.
  // Re-pin (Bottom-sheet picker 2026-12-06): current 5,410 → 5,411, previous 5,364 → 5,410.
  // Re-pin (Voice payment mic permission flow 2026-12-10): current 5,411 → 5,415, previous 5,410 → 5,411.
  // Re-pin (Gemini API Keys settings 2026-12-10): current 5,415 → 5,449, previous 5,411 → 5,415.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (Due-list block menu 2026-12-15): parity 5,473 → 5,482 — the item adds nine i18n keys, due_block_*, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.ok(!selfSrc.includes('57' + '20'), 'this file must stay free of the current-count literal');
  assert.ok(!selfSrc.includes('54' + '64'), 'this file must stay free of the previous-count literal');});
