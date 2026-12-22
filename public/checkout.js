
// Once an order is paid the booking is taken out of the browser, so nobody orders the same things twice. The thank-you
// page keeps showing it from a copy that lasts as long as the tab.
const PLACED_ORDER_KEY = 'rrpr_placed_order';
const BOOKING_KEYS = ['rrpr_cart', 'rrpr_event_date', 'rrpr_dropoff', 'rrpr_pickup', 'rrpr_notes', 'rrpr_availability_state'];
let placedOrder = null;

function booking(key) {
  return placedOrder ? placedOrder.values[key] ?? null : localStorage.getItem(key);
}

function takePlacedOrder(sessionId) {
  const values = {};
  [...BOOKING_KEYS, 'rrpr_contact', 'rrpr_address'].forEach((key) => { values[key] = localStorage.getItem(key); });
  placedOrder = { sessionId, values };
  try { sessionStorage.setItem(PLACED_ORDER_KEY, JSON.stringify(placedOrder)); } catch { /* only the refresh loses it */ }
  BOOKING_KEYS.forEach((key) => localStorage.removeItem(key));
}

function loadPlacedOrder(sessionId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PLACED_ORDER_KEY));
    if (saved && (!sessionId || saved.sessionId === sessionId)) placedOrder = saved;
  } catch { /* nothing to show */ }
  return !!placedOrder;
}

function getCart() {
  return JSON.parse(booking('rrpr_cart')) || [];
}

function getContactInfo() {
  return JSON.parse(booking('rrpr_contact')) || null;
}

function getAddressInfo() {
  return JSON.parse(booking('rrpr_address')) || null;
}

function getNoteText() {
  return booking('rrpr_notes') || null;
}

function splitName(fullName) {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  const first_name = parts[0] || '';
  const last_name = parts.slice(1).join(' ');
  return { first_name, last_name };
}

function normalizePhoneToE164(phone) {
  const digits = (phone || '').replace(/\D/g, '');

  if (digits.length === 10) {
    return `+1${digits}`;
  }

  if (digits.length === 11 && digits.startsWith('1')) {
    return `+${digits}`;
  }

  return null;
}

function renderCheckoutCart() {
  const cart = getCart();
  const container = document.getElementById('checkoutCartItems');

  container.innerHTML = '';

  cart.forEach(item => {
    const lineTotal = item.price * item.qty;

    const row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = `
      <span>${item.name} × ${item.qty}</span>
      <strong>$${lineTotal.toFixed(2)}</strong>
    `;
    container.appendChild(row);
  });

  const { subtotal, tax, total } = calculateOrderTotals(cart);
  const values = {
    subtotal: subtotal,
    delivery: DELIVERY_FEE,
    tax: tax,
    total: total
  };

  Object.keys(values).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = formatMoney(values[id]);
  });
}


function renderContactInfo() {
  const contact = getContactInfo();
  const container = document.getElementById('contactInfo');

  if (!contact) {
    container.innerHTML = '<em>No contact info found.</em>';
    return;
  }

  container.innerHTML = `
    <div class="cart-row">${contact.name}</div>
    <div class="cart-row">${contact.phone}</div>
    <div class="cart-row">${contact.email}</div>
  `;
}


function renderAddressInfo() {
  const address = getAddressInfo();
  const container = document.getElementById('addressInfo');

  if (!address) {
    container.innerHTML = '<em>No address info found.</em>';
    return;
  }
	const city_state_zip = `${address.city}, ${address.state} ${address.zip}`;
	const street_unit = `${address.street} ${address.unit}`;
	container.innerHTML = `
		<div class="cart-row">${street_unit}</div>
		<div class="cart-row">${city_state_zip}</div>
	`;
}



function continueToDelivery() {
  const name = document.getElementById('name').value.trim();
  const phone = document.getElementById('phone').value.trim();
  const email = document.getElementById('email').value.trim();

  if (!name || !phone || !email) {
    alert('Please fill out all contact fields.');
    return;
  }

  localStorage.setItem('rrpr_contact', JSON.stringify({
    name, phone, email
  }));

  window.location.href = '/checkout-delivery';
}

function goToBookPage() {

	const name = document.getElementById('name').value.trim();
	const phone = document.getElementById('phone').value.trim();
	const email = document.getElementById('email').value.trim();

	const state = JSON.parse(localStorage.getItem('rrpr_availability_state'));
	const startDate = JSON.parse(localStorage.getItem('rrpr_event_date')) || state?.event_date;

	if (!startDate) {
		window.location.href = '/book';
		return;		
	}

	if (!name || !phone || !email) {
		window.location.href = '/book?date=' + startDate;
		return;
	}

	localStorage.setItem('rrpr_contact', JSON.stringify({
		name, phone, email
	}));

	window.location.href = '/book?date=' + startDate;
	//need to come back and add the date to the url and also come up with some "?cart=open" feature
}

function autopopulateContactInfo() {
  const saved = JSON.parse(localStorage.getItem('rrpr_contact'));

  if (!saved) return;

  if (saved.name) {
    document.getElementById('name').value = saved.name;
  }

  if (saved.phone) {
    document.getElementById('phone').value = saved.phone;
  }

  if (saved.email) {
    document.getElementById('email').value = saved.email;
  }
}


function continueToPlaceOrder() {
  const street = document.getElementById('street').value.trim();
  const unit = document.getElementById('unit').value.trim();
  const city = document.getElementById('city').value.trim();
  const state = document.getElementById('state').value.trim();
  const zip = document.getElementById('zip').value.trim();
  //zip = zip.substring(0,5); -- later figure out weird cases like 89102-1234

  if (!street || !city || !state || !zip) {
    alert('Please fill out all address fields.');
    return;
  }

	const allowedZips = [
	  "89166","89143","89131","89149","89130","89129","89134","89144","89145","89128",
	  "89108","89107","89102","89101","89104","89109","89169","89121","89120","89119",
	  "89103","89118","89123","89139","89113","89141","89183","89178","89179","89148",
	  "89147","89146","89117","89135","89138","89110","89142","89122","89156","89115",
	  "89106",
	  "89085","89087","89084","89086","89081","89031","89032","89030",
	  "89014","89011","89015","89002","89012","89052","89074",
	  "89044","89054"
	];

	if (!allowedZips.includes(zip)) {
	  alert("Sorry, we are currently unable to deliver to your zip code.");
	  return;
	}

  localStorage.setItem('rrpr_address', JSON.stringify({
    street, unit, city, state, zip
  }));

  window.location.href = '/checkout-place-order';
}

function goBackToCheckoutPage(){
  const street = document.getElementById('street').value.trim();
  const unit = document.getElementById('unit').value.trim();  
  const city = document.getElementById('city').value.trim();
  const state = document.getElementById('state').value.trim();
  const zip = document.getElementById('zip').value.trim();

  if (!street || !city || !state || !zip) {
	window.location.href = '/checkout';
	return;
  }

  localStorage.setItem('rrpr_address', JSON.stringify({
    street, unit, city, state, zip
  }));

  window.location.href = '/checkout';
}
function autopopulateAddressInfo() {
  const saved = JSON.parse(localStorage.getItem('rrpr_address'));

  if (!saved) return;

  if (saved.street) {
    document.getElementById('street').value = saved.street;
  }

  if (saved.unit) {
    document.getElementById('unit').value = saved.unit;
  }

  if (saved.city) {
    document.getElementById('city').value = saved.city;
  }

  if (saved.state) {
    document.getElementById('state').value = saved.state;
  }

  if (saved.zip) {
    document.getElementById('zip').value = saved.zip;
  }
}


function autopopulateNotes() {
  const noteText = getNoteText();
  const notesInput = document.getElementById('notes');

  // Guard against missing element (since checkout.js is shared)
  if (!notesInput) return;

  if (noteText) {
    notesInput.value = noteText;
  }
}


function render_schedule() {
  const scheduleContainer = document.getElementById('scheduleInfo');

  const dropoffRaw = booking('rrpr_dropoff');
  const pickupRaw  = booking('rrpr_pickup');

  if (!dropoffRaw || !pickupRaw) {
    scheduleContainer.innerHTML = '<em>No schedule available.</em>';
    return;
  }

  const dropoff = JSON.parse(dropoffRaw);
  const pickup  = JSON.parse(pickupRaw);

  const formatDate = (isoStr) =>
    new Date(isoStr).toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric'
    });

  scheduleContainer.innerHTML = `
    <div class="cart-row" style="padding-left:15px; display:block;">
      <div><strong>Dropoff</strong></div>
      <div>${formatDate(dropoff.dropoffDate)}</div>
      <div>${dropoff.dropoffWindow}</div>
    </div>

    <div class="cart-row" style="padding-left:15px; display:block;">
      <div><strong>Pickup</strong></div>
      <div>${formatDate(pickup.pickupDate)}</div>
      <div>${pickup.pickupWindow}</div>
    </div>
  `;
}

function renderNotes() {
  const noteText = getNoteText();
  const container = document.getElementById('divnotes');
  const header = document.getElementById('divnotesheader');

  // Guard against missing DOM elements
  if (!container || !header) return;

  // If no note or only whitespace
  if (!noteText || !noteText.trim()) {
    container.innerHTML = '';
    header.innerHTML = '';
    return;
  }

  container.innerHTML = `
    <div class="cart-row">${noteText}</div>
  `;
}

function goToContactPage() {
  window.location.href = '/contact';
}

function goBackToCheckoutDeliveryPage(){
  const notes = document.getElementById('notes').value.trim();

  if (!notes) {
	window.location.href = '/checkout-delivery';
	return;
  }

  localStorage.setItem('rrpr_notes', notes);

	window.location.href = '/checkout-delivery';
}

function getOrderTotal() {
  const cart = getCart();

  if (!cart.length) {
    alert('Missing order information. Please refresh and try again.');
    return;
  }

  return calculateOrderTotals(cart).total;
}

// Party Rentals OS checkout (Phase 7). The live site uses the production app; every other address (the
// dev.redrockpartyrentals.com branch deploy, local testing) uses the development app with Stripe test mode.
const APP_CHECKOUT_URLS = {
  production: 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/website-checkout',
  development: 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/website-checkout',
};

function appCheckoutUrl() {
  const host = window.location.hostname;
  const live = host === 'redrockpartyrentals.com' || host === 'www.redrockpartyrentals.com';
  return live ? APP_CHECKOUT_URLS.production : APP_CHECKOUT_URLS.development;
}

// Party Rentals OS booking API (owner 2026-12-22, step 3): Pay goes through the booking API, which works out the prices itself
// (the browser sends no prices) and answers with Stripe's page as before: the live site with Red Rock's site key on the production
// app, every other address with the test company's key on the development app. To go back to the website-checkout link, set
// USE_BOOKING_API to false.
const USE_BOOKING_API = true;
const BOOKING_API = (() => {
  if (!USE_BOOKING_API) return null;
  const host = window.location.hostname;
  const live = host === 'redrockpartyrentals.com' || host === 'www.redrockpartyrentals.com';
  return live
    ? { url: 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/booking-api/v1/book', site: 'site_9696a90318e94d85ad9bbf08b860e7c6' }
    : { url: 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/booking-api/v1/book', site: 'site_d6333ece1c2945de99024cb310d98583' };
})();

// The same booking for the booking API: no prices, items by their website id.
function buildBookingApiPayload(old) {
  return {
    site: BOOKING_API.site,
    customer: old.customer,
    address: old.address,
    event_date: old.check_times_for,
    dropoff: old.dropoff,
    pickup: old.pickup,
    items: old.items.map((i) => ({ id: i.website_product_id, quantity: i.quantity })),
    notes: old.notes,
    source: old.source,
  };
}

// The day the customer picked, wherever they are: the stored moment is midnight on their own clock
function localDay(isoStr) {
  const d = new Date(isoStr);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function getEventDate() {
  return JSON.parse(localStorage.getItem('rrpr_event_date') || 'null') || JSON.parse(localStorage.getItem('rrpr_availability_state') || 'null')?.event_date;
}

// Everything the app needs to save the order before payment, in cents. Same data the thank-you page sends to n8n.
function buildAppCheckoutPayload() {
  const cart = getCart();
  const contact = getContactInfo();
  const address = getAddressInfo();
  const dropoff = JSON.parse(localStorage.getItem('rrpr_dropoff'));
  const pickup = JSON.parse(localStorage.getItem('rrpr_pickup'));
  if (!cart.length || !contact || !address || !dropoff || !pickup) return null;

  const cents = (n) => Math.round((Number(n) || 0) * 100);
  const { subtotal, tax, total } = calculateOrderTotals(cart);
  const notes = getNoteText();
  const source = localStorage.getItem('Source');

  return {
    customer: { name: contact.name, email: contact.email, phone: contact.phone || undefined },
    address: { street: address.street, unit: address.unit || undefined, city: address.city, state: address.state, postal_code: address.zip },
    dropoff: { date: localDay(dropoff.dropoffDate), window: dropoff.dropoffWindow || undefined },
    pickup: { date: localDay(pickup.pickupDate), window: pickup.pickupWindow || undefined },
    items: cart.map((item) => ({
      website_product_id: String(item.product_id || item.id || item.item_id || '') || undefined,
      name: item.name,
      quantity: Number(item.qty),
      unit_price_cents: cents(item.price),
    })),
    subtotal_cents: cents(subtotal),
    delivery_fee_cents: cents(DELIVERY_FEE),
    tax_cents: cents(tax),
    total_cents: cents(total),
    notes: notes || undefined,
    source: source || undefined,
    check_stock: true, // look at the stock once more before payment
    check_times_for: getEventDate() || undefined, // and at the delivery times for this event date
  };
}

// Something in the cart was just booked by someone else: say what, then go back to the cart, which asks for fresh numbers
// and lowers the quantities.
function handleNotEnoughStock(items) {
  const lines = (items || []).map((i) => i.available > 0
    ? `• ${i.name}: only ${i.available} left (you have ${i.needed})`
    : `• ${i.name}: none left`);
  alert(`Sorry, some items were just booked by someone else:\n\n${lines.join('\n')}\n\nYou haven’t been charged. We’ll take you back to your cart to update your order.`);
  const state = JSON.parse(localStorage.getItem('rrpr_availability_state') || 'null');
  if (state) localStorage.setItem('rrpr_availability_state', JSON.stringify({ ...state, checkedAt: null }));
  const eventDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null') || state?.event_date;
  window.location.href = eventDate ? `/book?date=${eventDate}` : '/book';
}

// The dropoff or pickup is no longer offered (too close now, or the company changed its times): choose again.
function handleTimesUnavailable() {
  alert('Sorry, the dropoff or pickup time you chose is no longer available.\n\nYou haven’t been charged. Please choose another time.');
  localStorage.removeItem('rrpr_dropoff');
  localStorage.removeItem('rrpr_pickup');
  window.location.href = '/checkout-set-dates';
}

// While payment is being started the Pay button shows a spinner and further taps are ignored, so one booking is sent
// once. It stays that way until the browser has moved on to Stripe.
let payInProgress = false;

function setPayBusy(busy) {
  payInProgress = busy;
  const btn = document.getElementById('payBtn');
  if (!btn) return;
  if (!btn.dataset.label) btn.dataset.label = btn.textContent;
  btn.disabled = busy;
  btn.setAttribute('aria-busy', String(busy));
  btn.classList.toggle('is-busy', busy);
  btn.textContent = busy ? 'Taking you to secure payment…' : btn.dataset.label;
  if (busy) {
    const spinner = document.createElement('span');
    spinner.className = 'pay-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    btn.prepend(spinner);
  }
}

// Coming back from Stripe with the browser's Back button can show this page exactly as it was left: free the button.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && payInProgress) setPayBusy(false);
});

// Ticking the box to agree takes its reminder away
document.addEventListener('change', (e) => {
  const error = document.getElementById('agreeError');
  if (e.target.id === 'agree' && e.target.checked && error) error.hidden = true;
});

async function payNow() {
	if (payInProgress) return;
	// The box to agree to the Rental Policy and Terms of Service must be ticked first, as on the quote page
	const agree = document.getElementById('agree'), agreeError = document.getElementById('agreeError');
	if (agreeError) agreeError.hidden = !agree || agree.checked;
	if (agree && !agree.checked) { agree.focus(); return; }
	setPayBusy(true);
	
	const notesInput = document.getElementById('notes');

	if (notesInput) {
	  const notes = notesInput.value.trim();

	  if (notes) {
		localStorage.setItem('rrpr_notes', notes);
	  }
	}
	
  try {
    // Party Rentals OS saves the order details first, then creates the Stripe checkout page (Phase 7). Prices and
    // totals are still worked out here in the browser, as before; the thank-you page and its n8n call are unchanged.
    const payload = buildAppCheckoutPayload();
    if (!payload) {
      setPayBusy(false);
      alert('Missing order information. Please refresh and try again.');
      return;
    }

    const response = await fetch(
      BOOKING_API ? BOOKING_API.url : appCheckoutUrl(),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(BOOKING_API ? buildBookingApiPayload(payload) : payload)
      }
    );

    if (response.status === 409) {
      const refusal = await response.json().catch(() => null);
      if (refusal?.error === 'not_enough_stock') {
        setPayBusy(false);
        handleNotEnoughStock(refusal.items || refusal.short);
        return;
      }
      if (refusal?.error === 'items_unknown' || refusal?.error === 'outside_area') {
        setPayBusy(false);
        alert(refusal.error === 'outside_area'
          ? 'Sorry, that address is outside our delivery area. Please call or email us and we’ll see what we can do.'
          : 'Sorry, something in your cart is no longer available online. We’ll take you back to your cart.');
        if (refusal.error === 'items_unknown') window.location.href = '/book';
        return;
      }
      if (refusal?.error === 'times_unavailable') {
        setPayBusy(false);
        handleTimesUnavailable();
        return;
      }
    }

    if (!response.ok) {
      throw new Error(`Checkout session failed: ${response.status}`);
    }

    const data = await response.json();

    // Booking API: a company that doesn't take payment now answers "booked" or "requested" instead of a payment page.
    if (data.next === 'booked' || data.next === 'requested') {
      window.location.href = '/thank-you';
      return;
    }

    if (!data.url) {
      throw new Error("Stripe checkout URL missing");
    }

    // Redirect customer to Stripe Checkout
    window.location.href = data.url;

  } catch (err) {
    console.error("payNow error:", err);
    setPayBusy(false);
    alert(
      "We couldn’t start payment. Please refresh the page and try again."
    );
  }
}


// Sends the paid order on. True when it arrived; the page says what happened, never "try again": it is already paid.
async function placeOrderToN8N() {
  const webhookUrl = "https://joelvoss.app.n8n.cloud/webhook/rrpr-place-order";

  const cart = getCart();
  const contact = getContactInfo();
  const address = getAddressInfo();
  const notes = getNoteText();

  const dropoff = JSON.parse(localStorage.getItem('rrpr_dropoff'));
  const pickup = JSON.parse(localStorage.getItem('rrpr_pickup'));
  const source = localStorage.getItem('Source'); // null if not set

  if (!cart.length || !contact || !address || !dropoff || !pickup) {
    console.error('Paid, but the order details are no longer in this browser');
    return false;
  }

  const formatISO = (d) => new Date(d).toISOString().split('T')[0];

  const items = cart.map(item => ({
    item_name: item.name,
	product_id: item.product_id || item.id || item.item_id,
    quantity: item.qty,
    unit_price: item.price
  }));

  const { subtotal, tax, total } = calculateOrderTotals(cart);

  const street_unit = `${address.street} ${address.unit}`;

  const payload = {
    order_date: formatISO(new Date()),
    name: contact.name,
    email: contact.email,
    phone: contact.phone,

    street: street_unit,
    unit: address.unit || '',
    city: address.city,
    state: address.state,
    zip: address.zip,

    drop_off_label: `${new Date(dropoff.dropoffDate).toLocaleDateString()} ${dropoff.dropoffWindow}`,
    pickup_label: `${new Date(pickup.pickupDate).toLocaleDateString()} ${pickup.pickupWindow}`,

    dropoff_date: localDay(dropoff.dropoffDate),
    pickup_date: localDay(pickup.pickupDate),

    items,
    subtotal,
    delivery_fee: DELIVERY_FEE,
    tax,
    total,
    notes,

    source: source,
    channel: 'Website'
  };
  
  console.log("N8N payload:", payload);
  
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

	console.log("N8N response status:", res.status);

    if (!res.ok) {
      throw new Error(`Webhook failed: ${res.status}`);
    }

    const data = await res.json();
    console.log('Order sent to n8n:', data);

    return true;

  } catch (err) {
    console.error(err);
    return false;
  }
}

function firePurchaseEvent() {

  const cart = JSON.parse(localStorage.getItem('rrpr_cart')) || [];
  const contact = JSON.parse(localStorage.getItem('rrpr_contact')) || null;
  const address = getAddressInfo();

  if (!cart.length || !contact) {
    console.warn('Purchase event not fired: missing cart or contact info');
    return;
  }

  // Build GA4 items array
  const items = cart.map(item => ({
    item_name: item.name,
    item_id: item.product_id || item.name,
    price: item.price,
    quantity: item.qty
  }));

  const subtotal = cart.reduce(
    (sum, item) => sum + (item.price * item.qty),
    0
  );

  const delivery = DELIVERY_FEE;
  const total = subtotal + delivery;

  // Generate a simple transaction ID
  const transactionId =
    'rrpr_' + Date.now() + '_' + Math.floor(Math.random() * 100000);

  // Build user_data for Google Ads Enhanced Conversions
  const { first_name, last_name } = splitName(contact.name);
  const normalizedPhone = normalizePhoneToE164(contact.phone);

  const user_data = {
    email: contact.email,
    ...(normalizedPhone && { phone_number: normalizedPhone }),
    address: {
      first_name,
      last_name,
      ...(address && {
        street: `${address.street} ${address.unit || ''}`.trim(),
        city: address.city,
        region: address.state,
        postal_code: address.zip,
        country: 'US'
      })
    }
  };

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'purchase',
    user_data,
    ecommerce: {
      transaction_id: transactionId,
      value: total,
      currency: 'USD',
      shipping: delivery,
      items: items
    }
  });

  console.log('GA4 purchase event fired', transactionId);
}


/* Thank-you page: what it says depends on what Stripe says about the payment. */
const CONTACT_LINKS = '<a href="tel:+17027062455">702-706-2455</a> or <a href="mailto:booking@redrockpartyrentals.com">booking@redrockpartyrentals.com</a>';
const ORDER_STATES = {
  checking: { heading: 'Checking your payment…', message: 'This only takes a moment. Please keep this page open.' },
  placed: { heading: 'Your order has been placed!', message: 'You will receive a confirmation email shortly.', details: true },
  placedNoEmail: { heading: 'Your order has been placed!', details: true,
    message: '<strong>Thank you! We received your payment.</strong> If you don’t see a confirmation email soon, please <a href="/contact" target="_blank" rel="noopener">contact us</a>.' },
  unpaid: { heading: 'Your payment didn’t go through', action: ['Back to checkout', () => { window.location.href = '/checkout-place-order'; }],
    message: `Your order hasn’t been placed, and everything is still in your cart. If you think you were charged, please contact us at ${CONTACT_LINKS} before trying again.` },
  unknown: { heading: 'We couldn’t check your payment', action: ['Check again', () => window.location.reload()],
    message: `Please check again in a moment. If you finished paying, don’t order again: contact us at ${CONTACT_LINKS} and we’ll confirm your order.` },
  none: { heading: 'No recent order to show', action: ['Book now', () => { window.location.href = '/book'; }],
    message: `If you just placed an order, the details are in your confirmation email. Questions? Contact us at ${CONTACT_LINKS}.` }
};

function showOrderState(name) {
  const state = ORDER_STATES[name];
  const details = !!state.details && !!placedOrder && getCart().length > 0;
  document.body.dataset.orderState = name;
  document.getElementById('orderHeading').textContent = state.heading;
  document.getElementById('orderMessage').innerHTML = state.message;
  const action = document.getElementById('orderAction');
  action.style.display = state.action ? '' : 'none';
  if (state.action) [action.textContent, action.onclick] = state.action;
  document.querySelectorAll('[data-order-details]').forEach((el) => { el.style.display = details ? '' : 'none'; });
  if (!details) return;
  renderCheckoutCart();
  renderContactInfo();
  renderAddressInfo();
  render_schedule();
  renderNotes();
  const summaryTotal = document.getElementById('summaryTotal');
  if (summaryTotal) summaryTotal.textContent = document.getElementById('total').textContent;
}

// 'paid', 'unpaid', or 'unknown' when Stripe or the connection doesn't answer (asked three times)
async function checkPayment(sessionId) {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 2000));
    try {
      const res = await fetch('/.netlify/functions/verify-stripe-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      const data = await res.json();
      if (res.ok) return data.paid ? 'paid' : 'unpaid';
      console.error('Payment check failed', res.status);
    } catch (err) {
      console.error('Payment check failed', err);
    }
  }
  return 'unknown';
}

async function verifyAndPlaceOrder() {
  const sessionId = new URLSearchParams(window.location.search).get('session_id');
  if (!sessionId) {
    showOrderState(loadPlacedOrder() ? 'placed' : 'none');
    return;
  }

  showOrderState('checking');
  const payment = await checkPayment(sessionId);
  if (payment !== 'paid') {
    showOrderState(payment);
    return;
  }

  // Once per payment: a refresh shows the order again but doesn't send it again
  const processedKey = `rrpr_order_sent_${sessionId}`;
  if (localStorage.getItem(processedKey)) {
    loadPlacedOrder(sessionId);
    showOrderState(placedOrder && !placedOrder.sent ? 'placedNoEmail' : 'placed');
    return;
  }
  localStorage.setItem(processedKey, 'true');
  if (getCart().length) firePurchaseEvent();
  const sending = placeOrderToN8N(); // has read the booking by the time it returns
  takePlacedOrder(sessionId);
  showOrderState('placed');
  if (await sending) {
    placedOrder.sent = true;
    try { sessionStorage.setItem(PLACED_ORDER_KEY, JSON.stringify(placedOrder)); } catch { /* as above */ }
    window.location.href = '/thank-you'; // same last address as always: tracking may look at it
  } else {
    showOrderState('placedNoEmail');
  }
}


document.addEventListener('DOMContentLoaded', () => {

  const page = document.body.dataset.page;

  if (page === 'checkout') {
    autopopulateContactInfo();
	renderCheckoutCart();
	render_schedule();
  }

  if (page === 'checkout-delivery') {
	autopopulateAddressInfo();
	renderCheckoutCart();
	renderContactInfo();
	render_schedule();
  }
  
  if (page === 'checkout-place-order') {
	autopopulateNotes();
	renderCheckoutCart();
	renderContactInfo();
	renderAddressInfo();
	render_schedule();
  }
  
  if (page === 'thank-you') {
	verifyAndPlaceOrder();
  }
  
});