/**
 * availabilityService.js
 * ----------------------------------------
 * Centralized rental date + availability cache
 * Uses product_id as the key
 * GLOBAL VERSION (no ES modules)
 */

window.AvailabilityService = (function () {

  const STORAGE_KEY = 'rrpr_availability_state';
  const CACHE_TTL_MINUTES = 20;

  // Party Rentals OS (Phase 7): what is left comes from the app. The live site asks the production app, every other
  // address the development app, as the Pay button does. It replaced the Google Sheet's link and answers in the same form.
  const LIVE_SITE = ['redrockpartyrentals.com', 'www.redrockpartyrentals.com'].includes(window.location.hostname);
  const AVAILABILITY_ENDPOINT = LIVE_SITE
    ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/website-availability'
    : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/website-availability';
  // Party Rentals OS booking API (owner 2026-12-22, step 3): the live site asks the production booking API with Red Rock's site
  // key, every other address the development one with its test company's key (keys are public: they only name the company).
  // If the booking API does not answer, the website-availability link above answers instead, as before.
  const BOOKING_API = LIVE_SITE
    ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/booking-api/v1'
    : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/booking-api/v1';
  const SITE_KEY = LIVE_SITE ? 'site_9696a90318e94d85ad9bbf08b860e7c6' : 'site_d6333ece1c2945de99024cb310d98583';

  // The booking API's catalog and availability, in the form the old link answers (so nothing else on the site changes).
  async function fetchFromBookingApi(start, end) {
    const get = (path) => fetch(`${BOOKING_API}/${path}`).then(res => {
      if (!res.ok) throw new Error('Availability request failed');
      return res.json();
    });
    const [catalog, left] = await Promise.all([
      get(`catalog?site=${SITE_KEY}`),
      get(`availability?site=${SITE_KEY}&start_date=${start}&end_date=${end}`)
    ]);
    const available = {};
    left.items.forEach(i => { available[i.id] = i.available; });
    return {
      success: catalog.ok && left.ok, start_date: left.start_date, end_date: left.end_date,
      items: catalog.items.map(i => ({
        item_id: i.id, product_id: i.id, item_name: i.name, item_description: i.description || '', category: i.category,
        image: i.image || '', rental_price: i.price_cents / 100, available_qty: available[i.id] ?? 0
      }))
    };
  }


  let inflightPromise = null;
  let inflightKey = null;

  /* -------------------------
     Utilities
  ------------------------- */

  function nowISO() {
    return new Date().toISOString();
  }

  function minutesOld(iso) {
    return (Date.now() - new Date(iso).getTime()) / 60000;
  }

  function readState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }

  function writeState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  /* -------------------------
     Rental Date
  ------------------------- */

	function OLDgetRentalDates() {
	  const params = new URLSearchParams(window.location.search);

	  const singleDate = params.get('date');
	  if (!singleDate) return null;

	  // Convert to real Date object
	  const startDateObj = new Date(singleDate);
	  const endDateObj = new Date(startDateObj);

	  // Add 1 day automatically
	  endDateObj.setDate(endDateObj.getDate() + 1);

	  const endISO = endDateObj.toISOString().split('T')[0];

	  return {
		start: singleDate,
		end: endISO
	  };
	}
	

	function getRentalDates() {
	  // Prefer stored state dates (real dropoff/pickup range) over URL
	  const state = readState();
	  if (state && state.start_date && state.end_date) {
		return { start: state.start_date, end: state.end_date };
	  }
	  // Fall back to URL event date + 1 day
	  const urlDate = new URLSearchParams(window.location.search).get('date');
	  if (urlDate) {
		return { start: urlDate, end: calc_end_date(urlDate) };
	  }
	  return null;
	}

	function getEventDate() {
	  const urlDate = new URLSearchParams(window.location.search).get('date');
	  if (urlDate) return urlDate;
	  const state = readState();
	  return (state && state.event_date) || null;
	}

	function setRentalDateRange(start, end, eventDate) {
	  const state = readState() || {};
	  state.start_date   = start;
	  state.end_date     = end;
	  state.event_date   = eventDate;
	  state.checkedAt    = null;
	  state.availability = null;
	  writeState(state);
	  localStorage.setItem('rrpr_event_date', JSON.stringify(eventDate));
	  const params = new URLSearchParams(window.location.search);
	  params.set('date', eventDate);
	  params.delete('start');
	  params.delete('end');
	  history.replaceState({}, '', `${location.pathname}?${params}`);
	}



	function OLDsetRentalDates(date) {
	  const state = readState() || {};

	  state.event_date = date;
	  state.checkedAt = null;
	  state.availability = null;

	  writeState(state);

	  const params = new URLSearchParams(window.location.search);
	  params.set('date', date);

	  // remove old params if present
	  params.delete('start');
	  params.delete('end');

	  history.replaceState({}, '', `${location.pathname}?${params}`);
	}

	function setRentalDates(date) {
	  const state = readState() || {};

	  state.start_date = date;
	  state.end_date = calc_end_date(date);
	  state.event_date = date;
	  state.checkedAt = null;
	  state.availability = null;

	  writeState(state);

	  // ⭐ store event date for checkout pages
	  localStorage.setItem('rrpr_event_date', JSON.stringify(date));

	  const params = new URLSearchParams(window.location.search);
	  params.set('date', date);

	  params.delete('start');
	  params.delete('end');

	  history.replaceState({}, '', `${location.pathname}?${params}`);
	}


	function calc_end_date(start_date) {
	  const startDateObj = new Date(start_date);
	  const endDateObj = new Date(startDateObj);
	  endDateObj.setDate(endDateObj.getDate() + 1);

	  return endDateObj.toISOString().split('T')[0];
	}


  /* -------------------------
     Cache Validation
  ------------------------- */

  function isCacheValid(start, end) {
    const state = readState();

    if (!state) return false;
    if (state.start_date !== start || state.end_date !== end) return false;
    if (!state.checkedAt || !state.availability) return false;

    return minutesOld(state.checkedAt) <= CACHE_TTL_MINUTES;
  }



  /* -------------------------
     Availability Fetch
  ------------------------- */

  async function fetchAvailability(start, end) {

    // Only share an in-flight request when it's for the same dates
    const key = `${start}|${end}`;
    if (inflightPromise && inflightKey === key) return inflightPromise;

    const url =
      `${AVAILABILITY_ENDPOINT}?start_date=${start}&end_date=${end}`;

    inflightKey = key;
    const fromOldLink = () => fetch(url)
      .then(res => {
        if (!res.ok) {
          throw new Error('Availability request failed');
        }
        return res.json();
      });
    const promise = fetchFromBookingApi(start, end)
      .catch(err => { console.warn('Booking API did not answer; using the availability link.', err); return fromOldLink(); })
      .finally(() => {
        if (inflightPromise === promise) inflightPromise = null;
      });

    inflightPromise = promise;
    return promise;
  }

  /* -------------------------
     Public API
  ------------------------- */

  async function ensureAvailability() {
    const dates = getRentalDates();
    if (!dates) return null;

    const { start, end } = dates;

    if (isCacheValid(start, end)) {
      return readState().availability;
    }

    const response = await fetchAvailability(start, end);

    if (!response.success) {
      throw new Error('Availability API returned unsuccessful response');
    }

    const availabilityByProductId = {};

    response.items.forEach(item => {
      availabilityByProductId[item.product_id] = {
        product_id: item.product_id,
        id: item.product_id,
		item_id: item.item_id,
        name: item.item_name,
        category: item.category,
        price: item.rental_price,
        image: item.image,
        available_qty: item.available_qty,
        availableQty: item.available_qty,		
        available: item.available_qty > 0
      };
    });

    const prevState = readState() || {};

    // The rental dates changed while this request was out — don't overwrite the newer range
    if (prevState.start_date && (prevState.start_date !== start || prevState.end_date !== end)) {
      return availabilityByProductId;
    }

    writeState({
      start_date: response.start_date,
      end_date: response.end_date,
      event_date: prevState.event_date || null,
      availability: availabilityByProductId,
      checkedAt: nowISO()
    });

    return availabilityByProductId;
  }

  function getProductAvailability(productId) {
    const state = readState();
    return state?.availability?.[productId] || null;
  }

  async function refreshAvailability() {
    const dates = getRentalDates();
    if (!dates) return null;

    const response = await fetchAvailability(dates.start, dates.end);

    const availabilityByProductId = {};

    response.items.forEach(item => {
      availabilityByProductId[item.product_id] = {
        product_id: item.product_id,
        id: item.product_id,
        item_id: item.item_id,
        name: item.item_name,
        category: item.category,
        price: item.rental_price,
        image: item.image,
        available_qty: item.available_qty,
        availableQty: item.available_qty,		
        available: item.available_qty > 0
      };
    });

    const prevState2 = readState() || {};
    writeState({
      start_date: response.start_date,
      end_date: response.end_date,
      event_date: prevState2.event_date || null,
      availability: availabilityByProductId,
      checkedAt: nowISO()
    });

    return availabilityByProductId;
  }

  function clearAvailability() {
    localStorage.removeItem(STORAGE_KEY);
  }

  /* -------------------------
     Expose Public Methods
  ------------------------- */

  return {
    getRentalDates,
    getEventDate,
    setRentalDates,
    setRentalDateRange,
    ensureAvailability,
	isCacheValid,
    getProductAvailability,
    refreshAvailability,
    clearAvailability
  };

})();
