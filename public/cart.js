/**
 * cart.js
 * ----------------------------------------
 * The cart itself (kept in localStorage), the running total, and the order page (/review).
 * Adding an item never opens anything: the page's + and - buttons, the cart count and the
 * bar at the bottom update instead.
 */

const CART_KEY = 'rrpr_cart';
const AVAILABILITY_STATE_KEY = 'rrpr_availability_state';

/* --------------------
   Core helpers
-------------------- */
function getCart() {
  return JSON.parse(localStorage.getItem(CART_KEY)) || [];
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

// True once an availability check has returned data for the current dates
function hasAvailabilityData() {
  try {
    const state = JSON.parse(localStorage.getItem(AVAILABILITY_STATE_KEY));
    return !!(state && state.availability);
  } catch {
    return false;
  }
}

// An item is unavailable when the latest check shows 0 left for the selected dates
// (or the item was missing from the check's results)
function isItemUnavailable(item) {
  if (!AvailabilityService.getRentalDates()) return false;
  if (!hasAvailabilityData()) return false;

  const liveItem = AvailabilityService.getProductAvailability(item.id);
  return !liveItem || liveItem.availableQty === 0;
}

// The most of this item the cart may hold: what is free on the chosen dates, or, before
// dates are chosen, the quantity the item came with
function stockLimit(item) {
  if (AvailabilityService.getRentalDates() && hasAvailabilityData()) {
    return Number(AvailabilityService.getProductAvailability(item.id)?.availableQty) || 0;
  }
  const own = Number(item.availableQty);
  return Number.isFinite(own) ? own : 999;
}

function cartQty(id) {
  return getCart().find(i => i.id === id)?.qty || 0;
}

/* --------------------
   Cart actions
-------------------- */

// Sets quantities for one or more items, never above what is available, and redraws once.
// changes: [{ item, qty }]. Returns the items that had to be lowered: [{ name, limit }].
function setCartQtys(changes) {
  const cart = getCart();
  const lowered = [];

  changes.forEach(({ item, qty }) => {
    const limit = stockLimit(item);
    const asked = Math.max(0, Math.floor(Number(qty) || 0));
    const next = Math.min(asked, limit);
    if (next < asked) lowered.push({ name: item.name, limit });

    const at = cart.findIndex(i => i.id === item.id);
    if (next === 0) {
      if (at >= 0) cart.splice(at, 1);
    } else if (at >= 0) {
      cart[at].qty = next;
      cart[at].availableQty = limit;
      cart[at].adjustedForAvailability = false;
    } else {
      cart.push({ ...item, availableQty: limit, qty: next });
    }
  });

  saveCart(cart);
  renderCart();
  return lowered;
}

function setCartQty(item, qty) {
  const lowered = setCartQtys([{ item, qty }]);
  if (lowered.length) announce(limitText(lowered[0]));
  return cartQty(item.id);
}

function limitText({ name, limit }) {
  const when = AvailabilityService.getRentalDates() ? ' for your dates' : '';
  return limit > 0 ? `${name}: ${limit} is all we have${when}.` : `${name}: none left${when}.`;
}

function addToCart(item) {
  const { qty, ...rest } = item;
  const before = cartQty(item.id);
  const after = setCartQty(rest, before + (Number(qty) || 1));
  if (after > before) announce(`${item.name} added. You have ${after}.`);
}

function removeFromCart(id) {
  saveCart(getCart().filter(i => i.id !== id));
  renderCart();
}

/* --------------------
   Short messages (also read out by screen readers)
-------------------- */
let announceTimer = null;

function announce(text) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

/* --------------------
   Render
-------------------- */
function shortMoney(n) {
  return '$' + (Number.isInteger(n) ? n : n.toFixed(2));
}

// Redraws everything that depends on the cart, on whichever page we are
function renderCart() {
  const cart = getCart();
  // Totals only count items that can actually be booked
  const bookable = cart.filter(item => !isItemUnavailable(item));
  const count = bookable.reduce((n, i) => n + i.qty, 0);
  const { subtotal, total } = calculateOrderTotals(bookable);
  const fill = (key, text) => document.querySelectorAll(`[data-${key}]`).forEach(el => { el.textContent = text; });

  document.querySelectorAll('[data-cart-count]').forEach(el => {
    el.textContent = count;
    el.hidden = count === 0;
  });

  renderOrderBar(cart, count);
  fill('order-subtotal', shortMoney(subtotal));
  fill('order-delivery', shortMoney(DELIVERY_FEE));
  fill('order-total', shortMoney(count ? total : 0));
  fill('order-line', count
    ? `${count} ${count === 1 ? 'item' : 'items'}, delivery included`
    : `Delivery is a flat ${shortMoney(DELIVERY_FEE)}`);

  document.querySelectorAll('[data-order-lines]').forEach(list => {
    list.replaceChildren(...cart.map(item => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      const price = document.createElement('span');
      name.textContent = `${item.qty} × ${item.name}`;
      price.textContent = isItemUnavailable(item) ? 'Not available' : shortMoney(item.price * item.qty);
      li.append(name, price);
      return li;
    }));
    if (!cart.length) list.textContent = 'Nothing added yet.';
  });

  renderCheckoutButton(cart, bookable);
  document.dispatchEvent(new CustomEvent('rrpr:cart'));
}

// The bar at the bottom. Pages with the item list always show it; others once something is in the cart.
function renderOrderBar(cart, count) {
  const mode = document.body.dataset.bar || 'auto';
  if (mode === 'none') return;

  let bar = document.getElementById('orderBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'orderBar';
    bar.className = 'bar';
    bar.innerHTML =
      '<div class="wrap"><div><b data-order-total></b><span data-order-line></span></div>' +
      '<a class="btn" href="/review">Review order</a></div>';
    document.body.insertBefore(bar, document.querySelector('.site-footer'));
  }
  bar.hidden = mode !== 'always' && cart.length === 0;
}

function renderCheckoutButton(cart, bookable) {
  const btn = document.getElementById('checkoutBtn');
  if (!btn) return;
  const hasUnavailable = bookable.length < cart.length;
  // Nor while a new date or time is being picked and not yet saved
  const editing = ['cartDateEdit', 'cartTimesEdit'].some(id => document.getElementById(id)?.hidden === false);
  btn.disabled = cart.length === 0 || hasUnavailable || editing;
  const note = document.getElementById('cartUnavailableNote');
  if (note) note.hidden = !hasUnavailable;
}

/* --------------------
   Going to the order and to checkout
-------------------- */
function openCart() {
  window.location.href = '/review';
}

function goToCheckout() {
  if (getCart().some(isItemUnavailable)) {
    if (document.getElementById('checkoutBtn')) renderCart();
    else openCart();
    return;
  }
  const rentalDates   = AvailabilityService.getRentalDates();
  const storedDropoff = localStorage.getItem('rrpr_dropoff');
  const storedPickup  = localStorage.getItem('rrpr_pickup');
  const datesSet = rentalDates && storedDropoff && storedPickup;
  window.location.href = datesSet ? "/checkout" : "/checkout-set-dates";
}

/* --------------------
   Returning visitor check
-------------------- */

function todayLocalISO() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

// If the saved event date is before today, clear the whole booking: cart, date,
// dropoff/pickup times, notes and availability. A past ?date= in the URL is also
// removed. Returns true when the booking was cleared.
function clearBookingIfEventDatePast() {
  let storedDate = null;
  try {
    storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
  } catch {}

  const params = new URLSearchParams(window.location.search);
  const urlDate = params.get('date');
  const today = todayLocalISO();

  const storedIsPast = !!storedDate && storedDate < today;
  const urlIsPast = !!urlDate && urlDate < today;

  if (!storedIsPast && !urlIsPast) return false;

  if (storedIsPast) {
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem('rrpr_event_date');
    localStorage.removeItem('rrpr_dropoff');
    localStorage.removeItem('rrpr_pickup');
    localStorage.removeItem('rrpr_notes');
    AvailabilityService.clearAvailability();
  }

  // Drop the old date from the URL so it doesn't get picked back up
  if (urlIsPast || (storedIsPast && urlDate === storedDate)) {
    params.delete('date');
    const query = params.toString();
    history.replaceState(history.state, '', location.pathname + (query ? '?' + query : '') + location.hash);
  }

  return storedIsPast;
}

// Runs right away so later scripts on the page never see a past date
clearBookingIfEventDatePast();

let cartCheckInFlight = false;

async function checkCartOnReturn() {
  if (cartCheckInFlight) return;

  if (clearBookingIfEventDatePast()) {
    renderCart();
    return;
  }

  if (!AvailabilityService.getRentalDates() || getCart().length === 0) return;

  cartCheckInFlight = true;
  try {
    // Fetches fresh data only if the saved check is older than the cache TTL
    await AvailabilityService.ensureAvailability();
    const changes = refreshCartAvailability();
    renderCart();
    showCartChangesBanner(changes);
  } catch (err) {
    console.warn('Cart availability re-check failed; leaving cart as is.', err);
  } finally {
    cartCheckInFlight = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  renderCart();
  checkCartOnReturn();
});

// Page restored from the back/forward cache
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  renderCart();
  checkCartOnReturn();
});

// Tab left open and viewed again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkCartOnReturn();
});

// The cart was changed in another tab
window.addEventListener('storage', e => {
  if (e.key === CART_KEY) renderCart();
});


// Brings each cart item in line with the latest availability check.
// Unavailable items stay in the cart (they are labelled and block checkout);
// quantities above what's available are lowered.
// Returns only what changed in this check, for the "items changed" banner.
function refreshCartAvailability() {
  const changes = { unavailable: [], reduced: [] };

  // Without availability data every item would look unavailable
  if (!hasAvailabilityData()) return changes;

  const cart = getCart();
  let changed = false;

  cart.forEach(item => {
    const availability = AvailabilityService.getProductAvailability(item.id);

    const newAvailableQty = availability?.availableQty ?? 0;
    const wasUnavailable = item.availableQty === 0;

    // Update availableQty if different
    if (item.availableQty !== newAvailableQty) {
      item.availableQty = newAvailableQty;
      changed = true;
    }

    if (newAvailableQty === 0) {
      if (!wasUnavailable) changes.unavailable.push(item.name);
      return;
    }

    // Clamp qty if it exceeds new availability
    if (item.qty > newAvailableQty) {
      item.adjustedForAvailability = true;
      item.adjustedAt = Date.now();
      item.qty = newAvailableQty;

      changes.reduced.push({ name: item.name, qty: newAvailableQty });
      changed = true;
    }
  });

  if (changed) {
    saveCart(cart);
  }

  return changes;
}


/* --------------------
   "Items changed" banner
-------------------- */
function showCartChangesBanner(changes) {
  if (!changes || (changes.unavailable.length === 0 && changes.reduced.length === 0)) return;

  document.getElementById('cartChangesBanner')?.remove();

  const banner = document.createElement('div');
  banner.id = 'cartChangesBanner';
  banner.className = 'banner';
  banner.setAttribute('role', 'alert');

  const message = document.createElement('p');
  message.textContent = 'Some items in your order changed for these dates:';
  const list = document.createElement('ul');
  const line = text => {
    const li = document.createElement('li');
    li.textContent = text;
    list.appendChild(li);
  };
  changes.unavailable.forEach(name => line(`${name}: not available`));
  changes.reduced.forEach(r => line(`${r.name}: lowered to ${r.qty}, all we have`));

  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close message');
  close.textContent = '×';
  close.onclick = () => banner.remove();

  banner.append(message, list, close);
  document.body.appendChild(banner);
}
