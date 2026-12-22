/**
 * delivery-times.js
 * ----------------------------------------
 * Dropoff and pickup choices for an event date, from the company's delivery times in Party Rentals OS
 * (Manage > Delivery times). The live site asks the production app, every other address the development app,
 * as availabilityService.js does. Load after the date pickers (book-now-component.js).
 */
window.DeliveryTimes = (function () {

  const LIVE_SITE = ['redrockpartyrentals.com', 'www.redrockpartyrentals.com'].includes(window.location.hostname);
  const ENDPOINT = LIVE_SITE
    ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/website-availability'
    : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/website-availability';
  // Party Rentals OS booking API (owner 2026-12-22, step 3): the live site asks the production booking API with Red Rock's site
  // key, every other address the development one with its test company's key (keys are public: they only name the company).
  // If the booking API does not answer, the website-availability link above answers instead, as before.
  const BOOKING_API = LIVE_SITE
    ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/booking-api/v1'
    : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/booking-api/v1';
  const SITE_KEY = LIVE_SITE ? 'site_9696a90318e94d85ad9bbf08b860e7c6' : 'site_d6333ece1c2945de99024cb310d98583';
  const KEEP_MS = 5 * 60 * 1000; // ask again after this; checkout always checks once more
  const asked = {};              // event date -> { at, answer }

  // '2027-02-25' as a local date
  function localDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function ask(eventDate) {
    const old = asked[eventDate];
    if (old && Date.now() - old.at < KEEP_MS) return old.answer;
    const get = (url) => fetch(url, { cache: 'no-store' })
      .then(res => { if (!res.ok) throw new Error(`Delivery times failed: ${res.status}`); return res.json(); });
    const answer = get(`${BOOKING_API}/delivery-times?site=${SITE_KEY}&event_date=${encodeURIComponent(eventDate)}`)
      .catch(err => { console.warn('Booking API did not answer; using the delivery times link.', err); return get(`${ENDPOINT}?event_date=${encodeURIComponent(eventDate)}`); });
    asked[eventDate] = { at: Date.now(), answer };
    answer.catch(() => { delete asked[eventDate]; });
    return answer;
  }

  function card(radioName, choice) {
    const date = localDate(choice.date);
    const value = JSON.stringify({ date: date.toISOString(), window: choice.window });
    return '<label class="time-option-card">' +
      `<input type="radio" name="${radioName}" value='${value}'${choice.usual ? ' checked' : ''}>` +
      `<div class="time-option-card__day">${date.toLocaleDateString('en-US', { weekday: 'long' })}</div>` +
      `<div class="time-option-card__date">${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</div>` +
      `<div class="time-option-card__window">${choice.window}</div>` +
      '</label>';
  }

  const note = text => `<p style="grid-column:1/-1;margin:0;padding:14px 0;" role="status">${text}</p>`;

  /**
   * Draws the choices. lists: { dropoff: [elementId, radioName], pickup: [elementId, radioName] }.
   * Resolves to true once there are choices, or false: none for this date, it failed (the page says so), or another
   * date was asked for in the meantime.
   */
  function show(eventDate, lists) {
    const dropoff = document.getElementById(lists.dropoff[0]);
    const pickup = document.getElementById(lists.pickup[0]);
    if (!dropoff || !pickup) return Promise.resolve(false);

    dropoff.dataset.eventDate = eventDate;
    dropoff.innerHTML = note('<i class="fa-solid fa-spinner fa-spin" style="margin-right:8px;"></i>Loading times&hellip;');
    pickup.innerHTML = '';

    const still = () => dropoff.dataset.eventDate === eventDate;
    return ask(eventDate).then(times => {
      if (!still()) return false;
      if (!times.dropoff.length || !times.pickup.length) {
        dropoff.innerHTML = note('Sorry, we have no delivery times for this date. Please pick another date, or call or text us.');
        return false;
      }
      dropoff.innerHTML = times.dropoff.map(c => card(lists.dropoff[1], c)).join('');
      pickup.innerHTML = times.pickup.map(c => card(lists.pickup[1], c)).join('');
      return true;
    }).catch(err => {
      console.warn('Delivery times could not be loaded.', err);
      if (still()) dropoff.innerHTML = note('We couldn’t load the delivery times. Please refresh the page and try again.');
      return false;
    });
  }

  // The calendars start at the first date that can still be delivered. Until that's known they start tomorrow.
  function startCalendars() {
    const pickers = ['dateStart', 'dateStart2', 'heroDate', 'ctaDate'].map(id => document.getElementById(id)).filter(el => el && el._flatpickr);
    if (!pickers.length) return;
    ask('earliest').then(({ earliest_event_date: first }) => {
      if (!first) return;
      pickers.forEach(el => {
        const typed = el.value; // some pages write the date into the box, which changing the first date would clear
        el._flatpickr.set('minDate', localDate(first));
        if (typed && !el.value) el._flatpickr.setDate(typed, false, 'm/d/Y');
      });
    }).catch(err => console.warn('The first possible date could not be loaded.', err));
  }
  window.addEventListener('load', startCalendars);

  return { show };

})();
