// The customer's own page for a quote or order (Party Rentals OS). The key after "#" opens one order and is never sent to
// this website's server. Everything shown, and every amount, comes from the app; paying happens on Stripe's page.
(function () {
  const host = window.location.hostname;
  const live = host === 'redrockpartyrentals.com' || host === 'www.redrockpartyrentals.com';
  const API = live ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/order-pay' : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/order-pay';
  const [token, preview] = window.location.hash.slice(1).split('-');
  const from = new URLSearchParams(window.location.search); // ?paid=1 or ?back=1 after Stripe's page
  const title = document.getElementById('title');
  const lead = document.getElementById('lead');
  const root = document.getElementById('order');
  let order = null;
  let booked = false; // this payment turned the quote into an order

  const ask = async (body) => {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }) });
    return res.json();
  };
  // Builds an element; text is always text, never HTML.
  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v === true) e.setAttribute(k, ''); else if (v != null && v !== false) e.setAttribute(k, v); }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  };
  const part = (name, ...kids) => el('section', { class: 'review-part' }, el('h2', {}, name), el('div', { class: 'review-text' }, ...kids));
  const money = (cents) => new Intl.NumberFormat('en-US', { style: 'currency', currency: order.currency }).format(cents / 100);
  const day = (iso, year) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) });
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  const time = (which) => {
    const s = order[`${which}_start`]; const e = order[`${which}_end`];
    return s && e ? `${clock(s)} – ${clock(e)}` : s ? clock(s) : order[`${which}_window`] || '';
  };
  const line = (k, v, total) => el('div', { class: `summary-line${total ? ' total' : ''}` }, el('span', {}, k), el('span', {}, v));

  const WHY = {
    expired: 'This quote has expired. Call, text or email us and we’ll send you a new one.',
    declined: 'This quote is closed. Call, text or email us if you’d like to book.',
    cancelled: 'This order was cancelled. Call, text or email us if you have questions.',
    dates_missing: 'We still need to set your drop-off and pickup dates. Once that’s done, you can pay here.',
    details_missing: 'We still need to set your dates or address. Once that’s done, you can pay here.',
    not_enough_stock: 'Some of these items are no longer available on your dates. Contact us and we’ll work it out.',
    changed: 'This quote was just updated. Please check it again before you pay.',
    busy: 'Too many tries. Please wait a few minutes, or call us.',
    unavailable: 'We couldn’t open the payment page. You haven’t been charged. Please try again, or call us.',
    paid: 'This is already paid.',
    too_small: 'Please contact us about the last part of this payment.',
  };

  function schedule(which, name) {
    const date = order[`${which}_date`];
    const when = !date ? 'To be confirmed' : order.dates_tbd ? `${day(date)} (to be confirmed)` : day(date);
    return el('div', { class: 'cart-row' }, el('span', {}, el('strong', {}, `${name}: `), when, el('br'), date && !order.dates_tbd ? time(which) || 'We’ll confirm the time with you.' : ''));
  }

  function payments() {
    if (!order.parts.length) return null;
    return part('Payments', order.parts.map((p, i) => {
      const late = p.open_cents > 0 && p.due_on && p.due_on < order.today;
      const state = p.open_cents === 0 ? 'Paid' : p.due_on ? `${late ? 'Was due' : 'Due'} ${day(p.due_on)}` : 'Due today, to book';
      return el('div', { class: 'pay-part' }, el('span', {}, `Payment ${i + 1}`, el('small', { class: late ? 'is-late' : null }, state)), el('span', {}, money(p.cents)));
    }));
  }

  // The fields a quote still needs from the customer (owner 2026-12-20 and 2026-12-21): asked for after Book, right above paying.
  function detailFields(needs) {
    const field = (id, label, attrs) => el('div', { class: 'form-group' }, el('label', { for: `d-${id}` }, label), el('input', { id: `d-${id}`, name: id, ...attrs }));
    const box = el('div', { class: 'book-details' },
      el('h2', {}, 'Your details'),
      needs.includes('name') ? field('name', 'Your name', { type: 'text', autocomplete: 'name', maxlength: '120', required: true }) : null,
      needs.includes('phone') ? field('phone', 'Phone', { type: 'tel', autocomplete: 'tel', maxlength: '40', required: true }) : null,
      needs.includes('email') ? field('email', 'Email', { type: 'email', autocomplete: 'email', maxlength: '254', required: true }) : null,
      needs.includes('address') ? [
        el('p', {}, el('strong', {}, 'Where should we deliver?')),
        field('street', 'Street address', { type: 'text', autocomplete: 'address-line1', maxlength: '200', required: true }),
        field('unit', 'Apt, suite or gate code (optional)', { type: 'text', autocomplete: 'address-line2', maxlength: '40' }),
        field('city', 'City', { type: 'text', autocomplete: 'address-level2', maxlength: '80', required: true }),
        field('state', 'State', { type: 'text', autocomplete: 'address-level1', maxlength: '40', required: true, value: 'NV' }),
        field('postal_code', 'ZIP code', { type: 'text', autocomplete: 'postal-code', inputmode: 'numeric', maxlength: '10', required: true }),
      ] : null);
    const read = () => { const sent = {}; for (const input of box.querySelectorAll('input')) sent[input.name] = input.value.trim(); return sent; };
    const problem = (sent) => (needs.includes('name') && sent.name.length < 2 ? ['name', 'Please enter your name.']
      : needs.includes('phone') && sent.phone.replace(/\D/g, '').length < 7 ? ['phone', 'Please enter a phone number we can reach you at.']
        : needs.includes('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sent.email) ? ['email', 'Please check your email address.']
          : needs.includes('address') && !sent.street ? ['street', 'Please enter the street address.']
            : needs.includes('address') && (!sent.city || !sent.state) ? ['city', 'Please enter the city and state.']
              : needs.includes('address') && !/^[0-9]{5}(-[0-9]{4})?$/.test(sent.postal_code) ? ['postal_code', 'Please check the ZIP code.'] : null);
    return { box, read, problem };
  }

  function pay() {
    const quote = order.kind === 'quote';
    const split = order.next_cents < order.left_cents;
    const needs = quote ? order.needs || [] : [];
    const asked = needs.length ? detailFields(needs) : null;
    const error = el('p', { class: 'pay-error', role: 'alert', hidden: true });
    const agree = el('input', { type: 'checkbox', id: 'agree' });
    const buttons = [];
    const fail = (text) => { error.textContent = text; error.hidden = false; };
    const go = async (button, all) => {
      error.hidden = true;
      const sent = asked ? asked.read() : null;
      const wrong = asked ? asked.problem(sent) : null;
      if (wrong) { fail(wrong[1]); document.getElementById(`d-${wrong[0]}`)?.focus(); return; }
      if (!agree.checked) { fail('Please tick the box to agree first.'); agree.focus(); return; }
      const label = button.textContent;
      buttons.forEach((b) => { b.disabled = true; });
      button.classList.add('is-busy'); button.replaceChildren(el('span', { class: 'pay-spinner' }), asked ? 'Saving your details…' : 'Opening secure payment…');
      const reset = () => { buttons.forEach((b) => { b.disabled = false; }); button.classList.remove('is-busy'); button.textContent = label; };
      if (asked) {
        let saved;
        try { saved = await ask({ action: 'details', details: sent }); } catch { saved = { ok: false, reason: 'unavailable' }; }
        if (!saved.ok) {
          reset();
          fail(saved.reason === 'invalid' ? 'Something doesn’t look right. Please check what you entered.' : saved.reason === 'busy' ? WHY.busy : saved.reason === 'closed' ? 'This quote can’t be booked anymore. Please call us.' : WHY.unavailable);
          return;
        }
        button.replaceChildren(el('span', { class: 'pay-spinner' }), 'Opening secure payment…');
      }
      let answer;
      try { answer = await ask({ action: 'pay', all, terms: true }); } catch { answer = { ok: false, reason: 'unavailable' }; }
      if (answer.ok && /^https:\/\/checkout\.stripe\.com\//.test(answer.url)) {
        // Remembered for the way back: wait until this payment has arrived too.
        try { sessionStorage.setItem(`paid-${token}`, JSON.stringify({ paid: order.paid_cents, kind: order.kind })); } catch { /* private mode */ }
        window.location.assign(answer.url); return;
      }
      const why = answer.reason || 'unavailable';
      reset();
      if (asked || (why !== 'unavailable' && why !== 'busy')) { await load(); if (why === 'changed') say(WHY.changed); else if (asked && (why === 'unavailable' || why === 'busy')) say(`Your details are saved. ${WHY[why]}`); return; } // show how it is now
      fail(WHY[why]);
    };
    const add = (text, all, main) => { const b = el('button', { type: 'button', class: main ? 'continue-btn' : 'back-btn2' }, text); b.addEventListener('click', () => go(b, all)); buttons.push(b); };
    add(`${quote ? 'Book and pay' : 'Pay'} ${money(order.next_cents)}${split && quote ? ' now' : ''}`, false, true);
    if (split) add(`Pay all ${money(order.left_cents)}`, true, false);
    const payPart = [
      asked ? asked.box : null,
      el('label', { class: 'terms' }, agree, el('span', {}, 'I agree to the ', el('a', { href: '/rental-policy.html', target: '_blank', rel: 'noopener' }, 'Rental Policy'), ' and ', el('a', { href: '/terms.html', target: '_blank', rel: 'noopener' }, 'Terms of Service'), '.')),
      el('div', { class: 'pay-buttons' }, buttons), error];
    if (!asked) return el('section', { class: 'review-part' }, ...payPart);
    // Missing details: one Book button first; it opens the details and the payment below it.
    const section = el('section', { class: 'review-part' });
    const book = el('button', { type: 'button', class: 'continue-btn' }, 'Book this quote');
    book.addEventListener('click', () => { section.replaceChildren(...payPart.filter(Boolean)); section.querySelector('input')?.focus(); });
    section.append(book);
    return section;
  }

  function contact() {
    const about = `${order.kind === 'quote' ? 'Quote' : 'Order'} #${order.number}`;
    return el('section', { class: 'review-part' }, el('h2', {}, 'Questions or changes?'), el('div', { class: 'ask' },
      el('a', { class: 'back-btn2', href: 'tel:+17027062455' }, 'Call'), el('a', { class: 'back-btn2', href: 'sms:+17027062455' }, 'Text'),
      el('a', { class: 'back-btn2', href: `mailto:booking@redrockpartyrentals.com?subject=${encodeURIComponent(about)}` }, 'Email')));
  }

  const say = (text) => { lead.textContent = text; lead.hidden = !text; };

  function show() {
    const quote = order.kind === 'quote';
    const first = (order.customer_name || '').trim().split(/\s+/)[0] || '';
    const justPaid = from.get('paid') === '1' && !quote;
    document.title = `${quote ? 'Quote' : 'Order'} #${order.number} | Red Rock Party Rentals`;
    title.textContent = justPaid ? (booked ? 'You’re booked!' : 'Payment received') : `${quote ? 'Quote' : 'Order'} #${order.number}`;
    // A quote that only waits for the customer's details can be booked: they are asked for after Book.
    const open = !order.blocked || order.blocked === 'details_needed';
    if (justPaid) say(`Thank you${first ? `, ${first}` : ''}! We received your payment.${order.left_cents ? ` ${money(order.left_cents)} is left. Use this same link to pay it.` : ''}`);
    else if (from.get('back') === '1' && open) say('You haven’t been charged. You can pay whenever you’re ready.');
    else if (!open) say(quote || order.blocked !== 'paid' ? WHY[order.blocked] || WHY.unavailable : `Hi ${first || 'there'}, this order is paid in full. Thank you!`);
    else if (quote) say(`Hi ${first || 'there'}, your quote is ready for review. Once you’ve looked it over, please finalize your booking below.`);
    else say(`Hi ${first || 'there'}, ${money(order.left_cents)} is left on your order.`);

    const address = [[order.street, order.unit].filter(Boolean).join(' '), [order.city, [order.state, order.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean);
    root.replaceChildren(...[
      part('Items', order.items.map((i) => el('div', { class: 'quote-item' },
        i.image && /^(https:\/\/|\/)/.test(i.image) ? el('img', { src: i.image, alt: '', loading: 'lazy' }) : null,
        el('span', {}, i.name, el('small', {}, `${i.quantity} × ${money(i.unit_price_cents)}`)), el('span', {}, money(i.line_total_cents)))),
      order.held_until ? el('p', { class: 'held' }, `We’re holding these items for you until ${day(order.held_until)}.`) : null),
      part('Delivery', order.event_date ? el('div', { class: 'cart-row' }, el('span', {}, el('strong', {}, 'Event: '), day(order.event_date))) : null, schedule('dropoff', 'Drop-off'), schedule('pickup', 'Pickup')),
      order.show_address === false ? null : part('Address', address.length ? address.map((a) => el('div', {}, a)) : 'To be confirmed'),
      // Notes for the customer, written by the company (Party Rentals OS, owner 2026-12-29), and the customer's own notes.
      order.customer_note ? part('Notes from us', el('div', { style: 'white-space: pre-line' }, order.customer_note)) : null,
      order.notes ? part('Your notes', el('div', { style: 'white-space: pre-line' }, order.notes)) : null,
      el('section', { class: 'review-part' },
        order.total_cents !== order.subtotal_cents || (order.adjustments || []).length ? line('Subtotal', money(order.subtotal_cents)) : null,
        order.delivery_fee_cents ? line('Delivery', money(order.delivery_fee_cents)) : null,
        order.discount_cents ? line('Discount', `-${money(order.discount_cents)}`) : null,
        ...(order.adjustments || (order.adjustment_cents ? [{ label: 'Adjustment', cents: order.adjustment_cents }] : [])).map((a) => line(a.label, money(a.cents))),
        order.tax_cents ? line('Sales tax', money(order.tax_cents)) : null,
        line('Total', money(order.total_cents), true),
        order.paid_cents > 0 ? line('Paid', money(order.paid_cents)) : null,
        order.paid_cents > 0 && order.left_cents ? line('Left to pay', money(order.left_cents)) : null,
        quote && open && order.valid_until ? el('p', { class: 'held' }, `This quote is good until ${day(order.valid_until, true)}.`) : null),
      payments(),
      open ? pay() : null,
      contact(),
    ].filter(Boolean));
  }

  function nothing(text) { title.textContent = 'We can’t show this page'; say(text); root.replaceChildren(); }

  async function load(opened) {
    let answer;
    try { answer = await ask({ action: 'view', opened: !!opened }); } catch { answer = { reason: 'unavailable' }; }
    if (!answer.ok) { nothing(answer.reason === 'not_found' || answer.reason === 'invalid_request' ? 'This link isn’t complete or no longer works. Please open it again from our message, or call 702-706-2455.' : 'Something went wrong. Please try again in a minute, or call 702-706-2455.'); return false; }
    order = answer.order;
    show();
    return true;
  }

  (async () => {
    if (!/^[0-9a-f]{32}$/.test(token)) { nothing('This link isn’t complete. Please open it again from our message, or call 702-706-2455.'); return; }
    if (from.get('paid') === '1') {
      // Stripe tells the app about the payment; that usually takes a second or two.
      title.textContent = 'Checking your payment…'; say('This only takes a moment. Please keep this page open.');
      let before = {};
      try { before = JSON.parse(sessionStorage.getItem(`paid-${token}`) || '{}'); } catch { /* private mode */ }
      for (let i = 0; i < 12; i++) {
        const answer = await ask({ action: 'view' }).catch(() => null);
        if (answer && answer.ok && answer.order.paid_cents > (before.paid || 0)) { order = answer.order; booked = before.kind === 'quote'; show(); window.history.replaceState(null, '', window.location.pathname + window.location.hash); title.focus(); return; }
        await new Promise((r) => setTimeout(r, 1500));
      }
      title.textContent = 'Thank you!'; say('Your payment is still being processed. You don’t need to pay again. Reload this page in a few minutes, or call us if anything looks wrong.');
      return;
    }
    await load(preview === undefined);
  })();

  // Coming back with the browser's Back button: buttons must work again, and the amounts be up to date.
  window.addEventListener('pageshow', (e) => { if (e.persisted) void load(); });
})();
