/**
 * checkout-form.js
 * ----------------------------------------
 * The checkout pages around checkout.js: messages next to the field instead of pop-ups, the order
 * summary, and a note when something is missing. checkout.js still checks, saves and pays; this file
 * only asks it to go on once the fields look right, and shows what it answers.
 */
(function () {
  const page = document.body.dataset.page;
  const byId = id => document.getElementById(id);

  /* --------------------
     Field messages
  -------------------- */
  const digits = v => v.replace(/\D/g, '');

  const CHECKS = {
    name:   v => v ? '' : 'Please enter your name.',
    phone:  v => !v ? 'Please enter your phone number.' : digits(v).length < 10 ? 'Please enter all 10 digits, with the area code.' : '',
    email:  v => !v ? 'Please enter your email.' : /^\S+@\S+\.\S+$/.test(v) ? '' : 'Please check your email. It should look like name@example.com.',
    street: v => v ? '' : 'Please enter the street address.',
    city:   v => v ? '' : 'Please enter the city.',
    state:  v => v ? '' : 'Please enter the state.',
    zip:    v => /^\d{5}$/.test(v) ? '' : 'Please enter the 5-digit ZIP code.'
  };

  function showError(input, text) {
    const note = byId(`${input.id}Error`);
    note.textContent = text;
    note.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function check(input) {
    const test = CHECKS[input.id];
    const text = test ? test(input.value.trim()) : '';
    showError(input, text);
    return !text;
  }

  // Runs one of checkout.js's steps and returns what it would have said in a pop-up
  function askCheckout(step) {
    const popup = window.alert;
    let said = '';
    window.alert = text => { said = text; };
    try { window[step](); } finally { window.alert = popup; }
    return said;
  }

  document.querySelectorAll('.co-form').forEach(form => {
    const inputs = Array.from(form.querySelectorAll('input'));

    inputs.forEach(input => {
      // Told after leaving a field that was filled in, and cleared as soon as it is right
      // (a moment later, so a message coming or going can't move the button from under a tap)
      input.addEventListener('blur', () => setTimeout(() => { if (input.value.trim()) check(input); }, 250));
      input.addEventListener('input', () => { if (input.hasAttribute('aria-invalid')) check(input); });
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      const wrong = inputs.filter(input => !check(input));
      if (wrong.length) {
        wrong[0].focus();
        return;
      }
      const said = askCheckout(form.dataset.next);
      if (!said) return;
      // checkout.js knows the ZIP codes we deliver to
      const zip = byId('zip');
      if (zip && /zip/i.test(said)) {
        showError(zip, `${said} Call or text 702-706-2455 and we'll see what we can do.`);
        zip.focus();
      } else {
        notice(said);
      }
    });
  });

  // Back to the order keeps complete contact details, as checkout.js's own Back does
  byId('backToOrder')?.addEventListener('click', () => {
    const [name, phone, email] = ['name', 'phone', 'email'].map(id => byId(id).value.trim());
    if (name && phone && email) localStorage.setItem('rrpr_contact', JSON.stringify({ name, phone, email }));
  });

  /* --------------------
     Notes at the top of the page
  -------------------- */
  function notice(text, link, label) {
    const box = byId('checkoutNotice');
    if (!box) return;
    box.textContent = `${text} `;
    if (link) {
      const a = document.createElement('a');
      a.href = link;
      a.textContent = label;
      box.append(a);
    }
    box.hidden = false;
    box.scrollIntoView({ block: 'center' });
  }

  function whatIsMissing() {
    if (!getCart().length) return ['Your order is empty.', '/book', 'Choose your items'];
    if (!localStorage.getItem('rrpr_dropoff') || !localStorage.getItem('rrpr_pickup')) return ['Your dates are missing.', '/checkout-set-dates', 'Choose your dates'];
    if (page !== 'checkout' && !getContactInfo()) return ['Your contact details are missing.', '/checkout', 'Add them'];
    if (page === 'checkout-place-order' && !getAddressInfo()) return ['Your delivery address is missing.', '/checkout-delivery', 'Add it'];
    return null;
  }

  // The payment step answers later, so its "please try again" also shows on the page. The one about
  // items that were just booked stays a pop-up: checkout.js moves on to the order right after it.
  if (page === 'checkout-place-order') {
    const popup = window.alert.bind(window);
    window.alert = text => /just booked/i.test(text) ? popup(text) : notice(text);
  }

  /* --------------------
     Order summary: open beside the form on a computer, one line on a phone
  -------------------- */
  const summary = byId('orderSummary');
  const wide = window.matchMedia('(min-width: 900px)');
  const fit = () => { summary.open = wide.matches || page === 'thank-you'; };
  if (summary) {
    fit();
    wide.addEventListener('change', fit);
  }

  // checkout.js has filled in the totals by now: its own DOMContentLoaded step was added first
  document.addEventListener('DOMContentLoaded', () => {
    const total = byId('total').textContent;
    byId('summaryTotal').textContent = total;
    document.querySelectorAll('[data-copy-total]').forEach(el => { el.textContent = total; });

    if (page === 'thank-you') return;
    const missing = whatIsMissing();
    if (!missing) return;
    notice(...missing);
    if (byId('payBtn')) byId('payBtn').hidden = true;
  });
})();
