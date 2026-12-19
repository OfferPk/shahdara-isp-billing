/**
 * digital-payments-settings.js - Owner Digital Payments, Raast, Till & QR Settings
 * (agent4 - shahdara-polish-qa)
 *
 * Implements owner digital payment configuration for Pakistani ISP field billing:
 * - Raast P2M ID (phone or IBAN)
 * - Merchant Till ID (JazzCash / Easypaisa)
 * - Account Title & Bank Name / Account number
 * - Static QR code image (upload, local base64 persistence, size-limited)
 * - Auto-formatting for receipt stubs, customer account statements, and WhatsApp reminder drafts.
 */

export const DIGITAL_PAYMENTS_SETTINGS_KEY = 'shahdara_digital_payments_settings_v1';

/**
 * Returns clean default settings object.
 * @returns {Object}
 */
export function getDefaultDigitalPaymentsSettings() {
  return {
    ownerRaastId: '',
    ownerTillId: '',
    ownerAccountTitle: 'Shahdara Fiber Net',
    ownerPhone: '',
    ownerBankName: '',
    ownerAccountNumber: '',
    ownerQrDataUrl: '',
    // Package Reminder picture account (owner spec 2026-12-18): the
    // owner asked for these defaults printed on the reminder picture
    // and editable here; disclosed privacy-ratchet exemption, the
    // number lives only in this file. Deliberately NOT counted by
    // hasConfiguredDigitalPayments and NOT printed by the receipt /
    // WhatsApp format functions, so the default never leaks into
    // ordinary receipts.
    packageReminderAccountName: 'AQIB EJAZ',
    packageReminderAccountNumber: '03055669955',
    instructions: 'Send screenshot with Transaction ID on WhatsApp after paying / ادائیگی کے بعد رسید واٹس ایپ کریں'
  };
}

/**
 * Cleans and bounds a digital payment settings object. Pure: no storage access.
 * Used by load/save below and by the backup/restore engine (core.js) so a backup
 * file's settings section is held to exactly the same rules as the dialog.
 * @param {Object} input
 * @returns {Object} Cleaned settings
 */
// Every printed field is a single line: a newline smuggled into a
// Raast ID / account number would otherwise print as a fake extra
// payment line on the WhatsApp reminder and the receipt.
function singleLine(value, max) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// +92 / 0092 / Urdu-digit mobile forms normalise to the printed
// 03XXXXXXXXX form; anything not phone-shaped is kept as typed
// (single-line) so the owner can see and fix it.
function normalizeSettingsPhone(value, max) {
  const text = singleLine(value, max);
  const folded = text.normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  let digits = folded.replace(/\D/g, '');
  if (digits.startsWith('0092') && digits.length === 14) digits = '0' + digits.slice(4);
  else if (digits.startsWith('92') && digits.length === 12) digits = '0' + digits.slice(2);
  else if (digits.length === 10 && digits.startsWith('3')) digits = '0' + digits;
  return /^03\d{9}$/.test(digits) ? digits : text;
}

export function sanitizeDigitalPaymentsSettings(input = {}) {
  const defaults = getDefaultDigitalPaymentsSettings();
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    ownerRaastId: singleLine(source.ownerRaastId, 40),
    ownerTillId: singleLine(source.ownerTillId, 30),
    ownerAccountTitle: singleLine(source.ownerAccountTitle ?? defaults.ownerAccountTitle, 100),
    ownerPhone: normalizeSettingsPhone(source.ownerPhone, 20),
    ownerBankName: singleLine(source.ownerBankName, 80),
    ownerAccountNumber: singleLine(source.ownerAccountNumber, 50),
    // Raster QR only: an SVG data URL can carry script and is never a
    // camera photo of a QR code.
    ownerQrDataUrl: (typeof source.ownerQrDataUrl === 'string'
      && /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(source.ownerQrDataUrl))
      ? source.ownerQrDataUrl.slice(0, 350000)
      : '',
    packageReminderAccountName: singleLine(source.packageReminderAccountName ?? defaults.packageReminderAccountName, 60) || defaults.packageReminderAccountName,
    packageReminderAccountNumber: normalizeSettingsPhone(source.packageReminderAccountNumber ?? defaults.packageReminderAccountNumber, 30) || defaults.packageReminderAccountNumber,
    instructions: singleLine(source.instructions ?? defaults.instructions, 200)
  };
}

/**
 * Loads digital payment settings from storage with safe fallback.
 * @param {Storage|null} [storage]
 * @returns {Object}
 */
export function getDigitalPaymentsSettings(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const defaults = getDefaultDigitalPaymentsSettings();
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(DIGITAL_PAYMENTS_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return sanitizeDigitalPaymentsSettings(parsed);
  } catch {
    return defaults;
  }
}

/**
 * Validates and saves digital payment settings to storage.
 * @param {Object} input
 * @param {Storage|null} [storage]
 * @returns {Object} Validated and saved settings
 */
export function saveDigitalPaymentsSettings(input = {}, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const cleaned = sanitizeDigitalPaymentsSettings(input);

  if (storage) {
    try {
      storage.setItem(DIGITAL_PAYMENTS_SETTINGS_KEY, JSON.stringify(cleaned));
    } catch (err) {
      console.warn('Could not save digital payments settings to storage:', err);
    }
  }

  return cleaned;
}

/**
 * Checks if owner has configured at least one digital payment receiver method.
 * @param {Object} settings
 * @returns {boolean}
 */
export function hasConfiguredDigitalPayments(settings) {
  if (!settings || typeof settings !== 'object') return false;
  const filled = (v) => typeof v === 'string' && v.trim().length > 0;
  return Boolean(
    filled(settings.ownerRaastId) ||
    filled(settings.ownerTillId) ||
    filled(settings.ownerAccountNumber) ||
    filled(settings.ownerQrDataUrl)
  );
}

/**
 * Formats a concise digital payment instruction block for WhatsApp reminder text.
 * @param {Object} settings
 * @returns {string}
 */
export function formatDigitalPaymentWhatsAppText(settings) {
  if (!settings || !hasConfiguredDigitalPayments(settings)) return '';
  const clean = (v) => singleLine(v, 200);
  const lines = ['\n💳 Digital / آن لائن ادائیگی:'];
  if (clean(settings.ownerAccountTitle)) lines.push(`• Title / نام: ${clean(settings.ownerAccountTitle)}`);
  if (clean(settings.ownerRaastId)) lines.push(`• ⚡ Raast ID: ${clean(settings.ownerRaastId)}`);
  if (clean(settings.ownerTillId)) lines.push(`• 📱 Till ID (JazzCash/Easypaisa): ${clean(settings.ownerTillId)}`);
  // The account number is the payable detail: print it even when the
  // owner never typed a bank name, or the reminder asks for payment
  // to nowhere.
  if (clean(settings.ownerAccountNumber)) {
    lines.push(`• 🏦 ${clean(settings.ownerBankName) || 'Bank / بینک'}: ${clean(settings.ownerAccountNumber)}`);
  }
  if (clean(settings.instructions)) {
    lines.push(`• نوٹ: ${clean(settings.instructions)}`);
  }
  return lines.join('\n');
}

/**
 * Formats a single-line summary note for thermal and print receipts.
 * @param {Object} settings
 * @returns {string}
 */
export function formatDigitalPaymentReceiptNote(settings) {
  if (!settings || !hasConfiguredDigitalPayments(settings)) return '';
  const clean = (v) => singleLine(v, 200);
  const parts = [];
  if (clean(settings.ownerRaastId)) parts.push(`Raast: ${clean(settings.ownerRaastId)}`);
  if (clean(settings.ownerTillId)) parts.push(`Till: ${clean(settings.ownerTillId)}`);
  if (clean(settings.ownerAccountNumber)) {
    parts.push(`${clean(settings.ownerBankName) || 'Bank'}: ${clean(settings.ownerAccountNumber)}`);
  }
  if (clean(settings.ownerAccountTitle)) parts.push(`(${clean(settings.ownerAccountTitle)})`);
  return parts.join(' · ');
}

/**
 * Initializes the Digital Payments & QR Settings Modal dialog.
 * @param {Object} [options]
 * @returns {Object} Controller with open, close, and populate methods
 */
export function initDigitalPaymentsSettingsModal(options = {}) {
  const modal = document.getElementById(options.modalId || 'digitalPaymentsSettingsModal');
  if (!modal) return null;

  const form = document.getElementById('digitalPaymentsSettingsForm');
  const raastInput = document.getElementById('settingOwnerRaastId');
  const tillInput = document.getElementById('settingOwnerTillId');
  const titleInput = document.getElementById('settingOwnerAccountTitle');
  const ownerPhoneInput = document.getElementById('settingOwnerPhone');
  const bankInput = document.getElementById('settingOwnerBankName');
  const acctInput = document.getElementById('settingOwnerAccountNumber');
  const qrFileInput = document.getElementById('settingOwnerQrFile');
  const qrPreview = document.getElementById('settingOwnerQrPreview');
  const qrPreviewWrap = document.getElementById('settingOwnerQrPreviewWrap');
  const removeQrBtn = document.getElementById('settingRemoveOwnerQrBtn');
  const instructionsInput = document.getElementById('settingDigitalInstructions');
  // Package Reminder account fields are JS-injected (index.html is
  // untouched so i18n/census line pins do not move).
  let packageNameInput = document.getElementById('settingPackageReminderAccountName');
  let packageNumberInput = document.getElementById('settingPackageReminderAccountNumber');
  if (form && !packageNameInput) {
    const grid = form.querySelector('.form-grid') || form;
    const makeField = (id, label, help, attrs) => {
      const group = document.createElement('div');
      group.className = 'form-group';
      const lab = document.createElement('label');
      lab.htmlFor = id; lab.className = 'field-label'; lab.textContent = label;
      const input = document.createElement('input');
      input.id = id; input.className = 'full';
      Object.assign(input, attrs);
      const hint = document.createElement('span');
      hint.className = 'field-help'; hint.textContent = help;
      group.append(lab, input, hint);
      grid.appendChild(group);
      return input;
    };
    packageNameInput = makeField('settingPackageReminderAccountName',
      '🔔 Package Reminder Account Name',
      'Printed on the Package Reminder picture (Quick Collect / Dues List)',
      { type: 'text', maxLength: 60, autocomplete: 'off' });
    packageNumberInput = makeField('settingPackageReminderAccountNumber',
      '🔔 Package Reminder Account Number',
      'Easypaisa / JazzCash number printed on the Package Reminder picture',
      { type: 'tel', maxLength: 30, autocomplete: 'off' });
  }
  const closeBtn = document.getElementById('closeDigitalPaymentsSettingsModalBtn');
  const cancelBtn = document.getElementById('cancelDigitalPaymentsSettingsBtn');
  const triggerBtn = document.getElementById(options.triggerId || 'mobileMoreDigitalSettingsBtn');

  let currentQrDataUrl = '';

  function populateForm() {
    const settings = getDigitalPaymentsSettings();
    if (raastInput) raastInput.value = settings.ownerRaastId || '';
    if (tillInput) tillInput.value = settings.ownerTillId || '';
    if (titleInput) titleInput.value = settings.ownerAccountTitle || 'Shahdara Fiber Net';
    if (ownerPhoneInput) {
      let savedPhone = settings.ownerPhone || '';
      if (!savedPhone) {
        try { savedPhone = localStorage.getItem('shahdara_owner_whatsapp_phone') || ''; } catch {}
      }
      ownerPhoneInput.value = savedPhone;
    }
    if (bankInput) bankInput.value = settings.ownerBankName || '';
    if (acctInput) acctInput.value = settings.ownerAccountNumber || '';
    if (instructionsInput) instructionsInput.value = settings.instructions || '';
    if (packageNameInput) packageNameInput.value = settings.packageReminderAccountName || '';
    if (packageNumberInput) packageNumberInput.value = settings.packageReminderAccountNumber || '';

    currentQrDataUrl = settings.ownerQrDataUrl || '';
    updateQrPreview();
  }

  function updateQrPreview() {
    if (qrPreview && qrPreviewWrap) {
      if (currentQrDataUrl) {
        qrPreview.src = currentQrDataUrl;
        qrPreviewWrap.hidden = false;
      } else {
        qrPreview.src = '';
        qrPreviewWrap.hidden = true;
      }
    }
  }

  // Handle QR file selection
  qrFileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024) {
      alert('QR image must be smaller than 500 KB.');
      qrFileInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      currentQrDataUrl = event.target?.result || '';
      updateQrPreview();
    };
    reader.readAsDataURL(file);
  });

  removeQrBtn?.addEventListener('click', () => {
    currentQrDataUrl = '';
    if (qrFileInput) qrFileInput.value = '';
    updateQrPreview();
  });

  function openModal() {
    populateForm();
    if (typeof modal.showModal === 'function') {
      try {
        if (!modal.open) modal.showModal();
      } catch {
        modal.setAttribute('open', '');
      }
    } else {
      modal.setAttribute('open', '');
    }
    raastInput?.focus();
  }

  function closeModal() {
    if (typeof modal.close === 'function') {
      try {
        if (modal.open) modal.close();
      } catch {
        modal.removeAttribute('open');
      }
    } else {
      modal.removeAttribute('open');
    }
  }

  // Form submit
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const phoneVal = ownerPhoneInput?.value || '';
    const updated = saveDigitalPaymentsSettings({
      ownerRaastId: raastInput?.value || '',
      ownerTillId: tillInput?.value || '',
      ownerAccountTitle: titleInput?.value || '',
      ownerPhone: phoneVal,
      ownerBankName: bankInput?.value || '',
      ownerAccountNumber: acctInput?.value || '',
      ownerQrDataUrl: currentQrDataUrl,
      packageReminderAccountName: packageNameInput?.value || '',
      packageReminderAccountNumber: packageNumberInput?.value || '',
      instructions: instructionsInput?.value || ''
    });

    if (phoneVal) {
      try { localStorage.setItem('shahdara_owner_whatsapp_phone', phoneVal); } catch {}
    }

    closeModal();
    if (typeof options.onSave === 'function') {
      options.onSave(updated);
    }
  });

  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  triggerBtn?.addEventListener('click', openModal);

  return {
    open: openModal,
    close: closeModal,
    populate: populateForm
  };
}
