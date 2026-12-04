import test from 'node:test';
import assert from 'node:assert/strict';
import { updateNavigationBadges } from '../nav.js';

// Nav badge exact count (user, 2026-12-03): badges used to cap at "99+"
// above 99 — now they show the exact count. The cap lived in setBadges
// (nav.js) and is lifted for every target on every surface, so this test
// pins the visible text via a minimal document stub. Fixture counts are
// generic (100/101/110/1000); no data from the user's screenshot is used.

function makeBadge() {
  return {
    textContent: '',
    hidden: true,
    classList: { toggle() {} },
    setAttribute() {},
  };
}

function installDocumentStub(badgesByTarget) {
  const previous = globalThis.document;
  globalThis.document = {
    querySelectorAll(selector) {
      const m = /\[data-nav-badge(?:-alias)?="([^"]+)"\]/.exec(String(selector));
      return m ? (badgesByTarget[m[1]] || []) : [];
    },
  };
  return () => { globalThis.document = previous; };
}

function makeCustomers(n, withUnpaidBill = false) {
  return Array.from({ length: n }, (_, i) => ({
    id: `cust-${i + 1}`,
    name: `Customer ${i + 1}`,
    customerNumber: i + 1,
    archived: false,
    status: 'active',
    planId: 'p1',
    bills: withUnpaidBill
      ? [{ id: `b${i + 1}`, month: '2026-10', amount: 1000, dueAmount: 1000, status: 'unpaid' }]
      : [],
  }));
}

function makeState(customers) {
  return {
    settings: { currency: 'PKR', defaultPaymentDueDays: 10 },
    plans: [{ id: 'p1', name: 'Standard 20M', speed: '20 Mbps', price: 1000 }],
    customers,
    payments: [],
  };
}

test('badges show the exact count above 99 on all three surfaces', () => {
  // One fake badge per surface for the customers target, as in index.html
  // (bottom nav, drawer and More menu all carry data-nav-badge="customers").
  const bottomNav = makeBadge();
  const drawer = makeBadge();
  const moreMenu = makeBadge();
  const restore = installDocumentStub({ customers: [bottomNav, drawer, moreMenu] });
  try {
    for (const n of [100, 101, 110, 1000]) {
      updateNavigationBadges(makeState(makeCustomers(n)));
      assert.equal(bottomNav.textContent, String(n), `bottom-nav badge for ${n} customers`);
      assert.equal(drawer.textContent, String(n), `drawer badge for ${n} customers`);
      assert.equal(moreMenu.textContent, String(n), `more-menu badge for ${n} customers`);
      assert.equal(bottomNav.hidden, false);
    }
  } finally {
    restore();
  }
});

test('collection badge shows the exact pending-dues count above 99', () => {
  const collection = makeBadge();
  const restore = installDocumentStub({ collection: [collection] });
  try {
    updateNavigationBadges(makeState(makeCustomers(100, true)));
    assert.equal(collection.textContent, '100');
    assert.equal(collection.hidden, false);
  } finally {
    restore();
  }
});

test('badges hide when the count is zero', () => {
  const customers = makeBadge();
  const restore = installDocumentStub({ customers: [customers] });
  try {
    updateNavigationBadges(makeState([]));
    assert.equal(customers.textContent, '0');
    assert.equal(customers.hidden, true);
  } finally {
    restore();
  }
});
