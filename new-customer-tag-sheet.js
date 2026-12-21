/**
 * Polish #23 — Due list: batch new-customer tag (first month free).
 *
 * ONE button at the top of the Quick Collect picker ("🔖 Tag new
 * customers") opens this batch sheet, modelled on bulk-collect.js:
 * a search picker over the exact Pending-tab population, tap-to-select
 * rows (join-this-month customers badge first, never pre-selected), a
 * review list with a total waived figure, and one Apply that tags every
 * selected customer's earliest unpaid month all-or-nothing (a failure
 * names the customer and nothing is applied). A second view lists the
 * customers tagged for the current month, with a remove button per row.
 *
 * The sheet never touches a payment, a receipt number, an allocation,
 * or any other month's bill. It stamps waivers only, through the core
 * apply/remove pair, and saves once via the Quick Collect controller's
 * commitState — the same save the app itself uses.
 *
 * Isolated module: builds its own dialog, opens from the Quick Collect
 * picker, hash-free (no route of its own), and never replaces existing
 * handlers. It is imported by app.js (the app.js-only seam), and
 * self-initialises on import exactly like bulk-collect.js does on load.
 */
import {
  applyTagBatch,
  untagTaggedMonth,
  tagPickerRows,
  taggedCustomersForMonth,
  monthLabel,
  FIRST_MONTH_WAIVER_REASON_DEFAULT,
} from './new-customer-tag.js';
import { monthsForHistory } from './core.js';
import { dsIcon } from './ds-icons.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const foldDigits = value => String(value ?? '').replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g,
  ch => String(ch.charCodeAt(0) % 16));
// One visible line only: newline/bidi/ZWSP forge collapses, lone
// surrogates drop, placeholders read as missing.
const cleanText = value => {
  // Only a real string (or a plain number) names anybody: an array
  // or object forged into a field reads as missing, never as text.
  const raw = typeof value === 'string' ? value
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  const text = raw
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '')
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
    .replace(/\s+/g, ' ').trim();
  const key = text.replace(/[\uff01-\uff5e\u3000]/g, ch =>
    ch === '\u3000' ? ' ' : String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase().replace(/[\s./_()!\u060c\u061b\u061f\u06d4-]+/g, '');
  // Compound placeholders ('Unknown Father', 'Mr. Unknown',
  // 'نامعلوم شخص') name nobody on the sheet either.
  if (/^(?:(?:mr|mrs|ms|miss)?unknown(?:father|mother|customer|person|name|mohalla|area|address|phone|package)?|(?:father|mother|customer|person)unknown|(?:mr|mrs|ms|miss)(?:unnamed|noname)|\u0646\u0627\u0645\u0639\u0644\u0648\u0645(?:\u0634\u062e\u0635|\u0646\u0627\u0645|\u0645\u062d\u0644\u06c1)?|\u0634\u062e\u0635\u0646\u0627\u0645\u0639\u0644\u0648\u0645)$/.test(key)) return '';
  return ['unknown', 'unnamed', 'noname', 'na', 'null', 'undefined',
    'notavailable', 'نامعلوم'].includes(key) ? '' : text;
};
// A damaged row whose getter throws reads that field as missing.
const field = (row, key) => { try { return row[key]; } catch { return undefined; } };
const foldWideText = value => value.replace(/[\uff01-\uff5e\u3000]/g, ch =>
  ch === '\u3000' ? ' ' : String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
// Fullwidth id spellings fold so selection matching finds the row;
// the stored id itself is never rewritten.
const cleanId = value => foldWideText(cleanText(value)).replace(/\s+/g, '');
const cleanNumber = value => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = foldDigits(value).trim().replace(/,/g, '').replace(/^#/, '')
    .replace(/^\+/, '').replace(/\.$/, '').replace(/\s+/g, '');
  return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) > 0
    ? text.replace(/^0+(?=\d)/, '') : '';
};
const cleanMonth = value => {
  // Slash/dot/single-digit months ('2026/1') are the same bill
  // month; the untag button must carry the canonical month.
  const m = /^([1-9]\d{3})[-/.](\d{1,2})$/.exec(foldDigits(value).trim());
  return m && +m[2] >= 1 && +m[2] <= 12
    ? `${m[1]}-${String(+m[2]).padStart(2, '0')}` : '';
};
// Plain decimal money only: Urdu/grouped folds in; bool/hex/exponent/
// Infinity/negative/sub-paisa waived figures display as PKR 0.
const cleanAmount = value => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 && Math.round(value * 100) / 100 === value
      && Number.isSafeInteger(Math.round(value * 100)) ? value : 0;
  }
  if (typeof value !== 'string') return 0;
  const text = foldWideText(foldDigits(value)).trim()
    .replace(/^\+/, '')
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*\/-$/, '').replace(/,/g, '')
    .replace(/^(\d{1,3}(?: \d{3})+)(\.\d+)?$/, (m, g, d) => g.replace(/ /g, '') + (d || ''));
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 0;
  const amount = Number(text);
  return Number.isFinite(amount) && Number.isSafeInteger(Math.round(amount * 100)) ? amount : 0;
};
const pkr = n => `PKR ${cleanAmount(n).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
const rowOf = row => (row && typeof row === 'object' && !Array.isArray(row) ? row : {});
const nameOf = row => cleanText(field(row, 'name')) || 'Customer';
const numOf = row => { const n = cleanNumber(field(row, 'customerNumber')); return n ? `#${n}` : ''; };
const metaOf = row => [cleanText(field(row, 'area')),
  /^(?:0092|\+?92|0)?3\d{2}0{7}$/.test(cleanText(field(row, 'phone')).replace(/[-\s().]/g, ''))
    ? '' : cleanText(field(row, 'phone'))]
  .filter(Boolean).join(' · ');

function buildDialogs(doc) {
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
  <dialog id="nctTagModal" class="modal nct-tag-modal" aria-labelledby="nctTagTitle">
    <section class="nct-tag-card">
      <div class="modal-heading">
        <div>
          <p class="eyebrow">DUE LIST · BATCH</p>
          <h2 id="nctTagTitle">🔖 Tag new customers</h2>
        </div>
        <button id="nctTagCloseBtn" class="close-button" type="button" aria-label="Close tag sheet">${dsIcon('X', 16)}</button>
      </div>
      <p class="nct-tag-intro">Tagging zeroes the customer's earliest unpaid month — the first month is already included in the new-connection payment. The bill itself stays saved, so untagging brings it back in full.</p>

      <div class="nct-view-toggle" role="group" aria-label="Tag sheet view">
        <button id="nctTagViewTagBtn" class="secondary-button nct-view-btn is-active" type="button" aria-pressed="true">Tag</button>
        <button id="nctTagViewTaggedBtn" class="secondary-button nct-view-btn" type="button" aria-pressed="false">Tagged <span id="nctTagTaggedCount" class="nct-count">0</span></button>
      </div>

      <div id="nctTagTagView">
        <div class="nct-search">
          <label class="nct-search-label" for="nctTagSearchInput">Find customer</label>
          <div class="nct-search-box">
            <span class="nct-search-icon" aria-hidden="true">🔍</span>
            <input id="nctTagSearchInput" type="search" class="nct-search-input" enterkeyhint="next" autocomplete="off" spellcheck="false"
                   placeholder="Name, mobile, area or #" aria-describedby="nctTagHint" aria-controls="nctTagPickList">
          </div>
          <p id="nctTagHint" class="nct-hint">Tap a row to select it · join-this-month customers sort first · nobody is pre-selected.</p>
        </div>

        <div id="nctTagPickList" class="nct-pick-list" role="list" aria-label="Customers with unpaid bills" aria-live="polite"></div>

        <div class="nct-review">
          <div class="nct-review-head">
            <h3>To tag <span id="nctTagCount" class="nct-count">0 customers</span></h3>
          </div>
          <ol id="nctTagReviewList" class="nct-review-list" aria-label="Customers to tag"></ol>
        </div>

        <div class="nct-footer">
          <div class="nct-total-line"><span>Total waived</span><strong id="nctTagTotal">PKR 0</strong></div>
          <button id="nctTagApplyBtn" class="primary-button" type="button" disabled>Apply tag</button>
        </div>
      </div>

      <div id="nctTagTaggedView" hidden>
        <div id="nctTagTaggedList" class="nct-pick-list" role="list" aria-label="Customers tagged this month" aria-live="polite"></div>
      </div>

      <p id="nctTagStatus" class="nct-status" role="status" aria-live="polite" hidden></p>
    </section>
  </dialog>`;
  while (wrap.firstElementChild) doc.body.appendChild(wrap.firstElementChild);
}

/** One picker row: checkbox + identity + target month + waived figure. */
export function tagRowHtml(input) {
  const row = rowOf(input);
  const canTag = field(row, 'canTag') === true;
  const badge = field(row, 'isNewThisMonth') === true
    ? '<span class="nct-badge nct-badge-new">New this month</span>'
    : '';
  const reason = cleanText(field(row, 'cannotTagReason'));
  const note = canTag || !reason
    ? ''
    : `<span class="nct-row-note">${esc(reason)}</span>`;
  const month = cleanText(field(row, 'monthLabel')) || cleanMonth(field(row, 'targetMonth'));
  return `<label class="nct-row${canTag ? '' : ' is-untaggable'}" role="listitem">
        <input type="checkbox" class="nct-select" data-nct-select="${esc(cleanId(field(row, 'customerId')))}"${field(row, 'selected') === true ? ' checked' : ''}${canTag ? '' : ' disabled'}>
        <span class="nct-row-info">
          <span class="nct-row-name">${numOf(row) ? `<span class="nct-row-num">${esc(numOf(row))}</span> ` : ''}${esc(nameOf(row))}</span>
          <span class="nct-row-meta">${esc(metaOf(row))}</span>
          <span class="nct-row-badges">${badge}${note}</span>
        </span>
        <span class="nct-row-amount"><span class="nct-row-month">${esc(month)}</span><strong>${canTag ? `${esc(pkr(field(row, 'waivedAmount')))} → PKR 0` : esc(pkr(0))}</strong></span>
      </label>`;
}

/** One review line: name + month + waived figure + Remove. */
export function tagReviewItemHtml(input) {
  const detail = rowOf(input);
  const month = cleanText(field(detail, 'monthLabel')) || cleanMonth(field(detail, 'month'));
  const meta = [numOf(detail), month, `waived ${pkr(field(detail, 'waivedAmount'))}`].filter(Boolean).join(' · ');
  return `
      <li class="nct-review-item" data-entry-id="${esc(cleanId(field(detail, 'customerId')))}">
        <div class="nct-review-main"><strong class="nct-review-name">${esc(nameOf(detail))}</strong>
          <span class="nct-review-meta">${esc(meta)}</span></div>
        <button type="button" class="nct-remove-btn" data-nct-remove="${esc(cleanId(field(detail, 'customerId')))}" aria-label="Remove ${esc(nameOf(detail))} from this batch">Remove</button>
      </li>`;
}

/** One Tagged-view row: name + month + waived figure + Remove tag. */
export function taggedRowHtml(input) {
  const row = rowOf(input);
  const month = cleanMonth(field(row, 'month'));
  const monthText = cleanText(field(row, 'monthLabel')) || month;
  return `<div class="nct-row" role="listitem" data-nct-tagged-row="${esc(cleanId(field(row, 'customerId')))}">
        <div class="nct-row-info">
          <span class="nct-row-name">${numOf(row) ? `<span class="nct-row-num">${esc(numOf(row))}</span> ` : ''}${esc(nameOf(row))}</span>
          <span class="nct-row-meta">${esc(metaOf(row))}</span>
          <span class="nct-row-badges"><span class="nct-badge">🔖 First month free${monthText ? ` — ${esc(monthText)}` : ''}</span></span>
        </div>
        <div class="nct-row-entry">
          <strong class="nct-row-amount">${esc(pkr(field(row, 'waivedAmount')))} waived</strong>
          <button type="button" class="secondary-button nct-untag-btn" data-nct-untag="${esc(cleanId(field(row, 'customerId')))}" data-nct-untag-month="${esc(month)}" aria-label="Remove tag for ${esc(nameOf(row))}">Remove tag</button>
        </div>
      </div>`;
}

export function setupNewCustomerTagSheet({ win = window, doc = document, getController = () => win.quickCollectModalController, toast } = {}) {
  if (doc.getElementById('nctTagModal')) return win.newCustomerTag;
  buildDialogs(doc);
  const $ = id => doc.getElementById(id);
  const modal = $('nctTagModal');
  const searchInput = $('nctTagSearchInput');
  const pickList = $('nctTagPickList');
  const reviewList = $('nctTagReviewList');
  const taggedList = $('nctTagTaggedList');
  const applyBtn = $('nctTagApplyBtn');
  const statusEl = $('nctTagStatus');
  const tagView = $('nctTagTagView');
  const taggedView = $('nctTagTaggedView');
  const viewTagBtn = $('nctTagViewTagBtn');
  const viewTaggedBtn = $('nctTagViewTaggedBtn');

  let view = 'tag';
  const selected = new Set();
  const selectedDetails = new Map();

  // The page toast sits under the top-layer dialog, so messages are shown inside the dialog.
  const say = (msg, kind = 'info') => {
    statusEl.textContent = msg;
    statusEl.dataset.kind = kind;
    statusEl.hidden = !msg;
    if (typeof toast === 'function' && msg) toast(msg);
  };
  const state = () => getController()?.getState?.();
  const currentMonth = () => monthsForHistory(new Date())[0];

  function renderPicker() {
    const st = state();
    if (!st) { pickList.innerHTML = ''; return; }
    const rows = tagPickerRows(st, searchInput.value);
    if (!rows.length) {
      pickList.innerHTML = String(searchInput.value).trim()
        ? `<div class="qc-empty-state" role="status"><span class="qc-empty-icon" aria-hidden="true">🔍</span><h4>No customer matches “${esc(searchInput.value.trim())}”</h4><p>Search by name, mobile number, area or customer #.</p></div>`
        : `<div class="qc-empty-state qc-all-collected" role="status"><span class="qc-empty-icon" aria-hidden="true">✅</span><h4>Sab ka bill wusool ho gaya</h4><p>No customers with unpaid bills to tag.</p></div>`;
      return;
    }
    pickList.innerHTML = `<p class="nct-list-caption">${rows.length} customer${rows.length === 1 ? '' : 's'} with unpaid bills · earliest unpaid month is tagged</p>`
      + rows.map(row => tagRowHtml({ ...row, selected: selected.has(row.customerId) })).join('');
  }

  function renderReview() {
    const details = [...selectedDetails.values()];
    const total = details.reduce((sum, d) => sum + cleanAmount(d.waivedAmount), 0);
    $('nctTagTotal').textContent = pkr(total);
    $('nctTagCount').textContent = `${details.length} customer${details.length === 1 ? '' : 's'}`;
    reviewList.innerHTML = details.length
      ? details.map(tagReviewItemHtml).join('')
      : '<li class="nct-review-empty">Nothing selected yet — tap a row above to tag that customer.</li>';
    applyBtn.disabled = details.length === 0;
    applyBtn.textContent = details.length
      ? `Apply tag — ${details.length} customer${details.length === 1 ? '' : 's'} · ${pkr(total)} waived`
      : 'Apply tag';
  }

  function renderTagged() {
    const st = state();
    const month = currentMonth();
    const rows = st ? taggedCustomersForMonth(st, month) : [];
    $('nctTagTaggedCount').textContent = String(rows.length);
    if (!rows.length) {
      taggedList.innerHTML = `<div class="qc-empty-state" role="status"><span class="qc-empty-icon" aria-hidden="true">🔖</span><h4>No customers tagged for ${esc(monthLabel(month) ?? month)}</h4><p>Tag a customer from the Tag view and they show up here.</p></div>`;
      return;
    }
    taggedList.innerHTML = `<p class="nct-list-caption">${rows.length} tagged for ${esc(monthLabel(month) ?? month)} · removing a tag brings the bill back in full</p>`
      + rows.map(taggedRowHtml).join('');
  }

  function setView(next) {
    view = next === 'tagged' ? 'tagged' : 'tag';
    const tagged = view === 'tagged';
    tagView.hidden = tagged;
    taggedView.hidden = !tagged;
    viewTagBtn.classList.toggle('is-active', !tagged);
    viewTaggedBtn.classList.toggle('is-active', tagged);
    viewTagBtn.setAttribute('aria-pressed', String(!tagged));
    viewTaggedBtn.setAttribute('aria-pressed', String(tagged));
    if (tagged) renderTagged();
  }

  // A selection whose customer left the unpaid population (paid or
  // tagged elsewhere) must not linger in the review total.
  function pruneStaleSelection() {
    const st = state();
    if (!st || !selected.size) return;
    const live = new Set(tagPickerRows(st, '').filter(r => r.canTag).map(r => r.customerId));
    for (const id of [...selected]) {
      if (!live.has(id)) { selected.delete(id); selectedDetails.delete(id); }
    }
  }
  const renderAll = () => { pruneStaleSelection(); renderPicker(); renderReview(); renderTagged(); };
  let busy = false;

  function confirmRemove(label) {
    if (typeof win.appConfirm === 'function') {
      return win.appConfirm({
        tone: 'warning',
        title: 'Remove first-month tag?',
        message: `Remove the 🔖 tag for ${label}? The original bill returns in full and the customer reappears in the due list.`,
        confirmLabel: 'Remove tag',
      });
    }
    return Promise.resolve(typeof win.confirm === 'function' ? win.confirm(`Remove the first-month tag for ${label}?`) : false);
  }

  searchInput.addEventListener('input', renderPicker);
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Escape' && searchInput.value) { e.preventDefault(); searchInput.value = ''; renderPicker(); }
  });
  pickList.addEventListener('change', e => {
    const box = e.target.closest('[data-nct-select]');
    if (!box) return;
    const id = box.getAttribute('data-nct-select');
    const st = state();
    const row = st ? tagPickerRows(st, searchInput.value).find(r => r.customerId === id) : null;
    if (box.checked) {
      if (!row || !row.canTag) { box.checked = false; return; }
      selected.add(id);
      selectedDetails.set(id, {
        customerId: id, customerNumber: row.customerNumber, name: row.name,
        month: row.targetMonth, monthLabel: row.monthLabel, waivedAmount: row.waivedAmount,
      });
    } else {
      selected.delete(id);
      selectedDetails.delete(id);
    }
    renderReview();
  });
  reviewList.addEventListener('click', e => {
    const btn = e.target.closest('[data-nct-remove]');
    if (!btn) return;
    const id = btn.getAttribute('data-nct-remove');
    selected.delete(id);
    selectedDetails.delete(id);
    renderPicker();
    renderReview();
  });
  viewTagBtn.addEventListener('click', () => setView('tag'));
  viewTaggedBtn.addEventListener('click', () => setView('tagged'));
  taggedList.addEventListener('click', async e => {
    const btn = e.target.closest('[data-nct-untag]');
    if (!btn || busy) return;
    busy = true;
    const id = btn.getAttribute('data-nct-untag');
    const month = btn.getAttribute('data-nct-untag-month');
    const controller = getController();
    const st = state();
    if (!controller?.commitState || !st) { busy = false; say('Tagging is not ready yet — reload the app.', 'error'); return; }
    const row = taggedCustomersForMonth(st, month).find(r => r.customerId === id);
    const label = row ? `${row.name} · ${row.monthLabel ?? row.month}` : id;
    if (!(await confirmRemove(label))) { busy = false; return; }
    try {
      const next = untagTaggedMonth(st, id, month, { reason: 'Tag removed by owner' }, new Date());
      controller.commitState(next);
      say(`✓ Tag removed — ${label}: the bill is due again.`, 'success');
      renderAll();
      controller.refresh?.();
    } catch (err) {
      say(err.message, 'error');
    } finally {
      busy = false;
    }
  });

  applyBtn.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    const controller = getController();
    const st = state();
    if (!controller?.commitState || !st) { busy = false; say('Tagging is not ready yet — reload the app.', 'error'); return; }
    if (!selected.size) { busy = false; return; }
    try {
      const { nextState, applied } = applyTagBatch(st, [...selected], { reason: FIRST_MONTH_WAIVER_REASON_DEFAULT }, new Date());
      controller.commitState(nextState);
      const total = applied.reduce((sum, a) => sum + cleanAmount(a.waivedAmount), 0);
      const months = [...new Set(applied.map(a => monthLabel(a.month) ?? a.month))].join(', ');
      const done = `✓ ${applied.length} customer${applied.length === 1 ? '' : 's'} tagged — ${months} bill PKR 0 (${pkr(total)} waived)`;
      selected.clear();
      selectedDetails.clear();
      searchInput.value = '';
      say(done, 'success');
      if (typeof toast === 'function') toast(done);
      setView('tagged');
      renderAll();
      controller.refresh?.();
    } catch (err) {
      say(err.message, 'error');
      if (typeof toast === 'function') toast(err.message);
    } finally {
      busy = false;
    }
  });

  function open() {
    say('');
    setView('tag');
    searchInput.value = '';
    renderAll();
    try { if (!modal.open) modal.showModal(); } catch { modal.setAttribute('open', ''); }
    win.setTimeout(() => searchInput.focus({ preventScroll: true }), 50);
  }

  function close() {
    if (modal.open) modal.close(); else modal.removeAttribute('open');
  }
  modal.addEventListener('close', () => { getController()?.refresh?.(); });
  $('nctTagCloseBtn').addEventListener('click', close);

  // Entry point inside Quick Collect's picker step — the same first-child
  // insert as Bulk Collect's button. This module is imported by app.js,
  // so it runs before bulk-collect.js: the Bulk Collect button ends up
  // directly above this one, both at the top of the picker.
  // QC Cash Modal Overhaul: Tag shares the 2-column compact card
  // row (.qc-top-actions) with Bulk Collect at the top of the
  // picker. The row is found or created by class (no new element
  // id); Tag appends, Bulk prepends, so the order is Bulk then Tag
  // whichever module initialises first. The tag emoji becomes the
  // Tag ds-icon; the label and small print are unchanged.
  const pick = doc.getElementById('quickCollectStepPick');
  if (pick && !doc.getElementById('nctTagNewCustomersBtn')) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = 'nctTagNewCustomersBtn';
    btn.className = 'nct-open-btn';
    btn.innerHTML = `<span aria-hidden="true">${dsIcon('Tag', 18)}</span> Tag new customers`;
    btn.addEventListener('click', open);
    let row = pick.querySelector('.qc-top-actions');
    if (!row) {
      row = doc.createElement('div');
      row.className = 'qc-top-actions';
      pick.insertBefore(row, pick.firstElementChild);
    }
    row.appendChild(btn);
  }

  const api = { open, close, isOpen: () => modal.open, refresh: () => { if (modal.open) renderAll(); } };
  win.newCustomerTag = api;
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
  setupNewCustomerTagSheet();
}
