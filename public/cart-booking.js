/**
 * cart-booking.js
 * ----------------------------------------
 * Saves the event date and the drop-off and pickup times, for every page that asks for them.
 * On the order page (/review) it also runs the box where they can be changed.
 */
(function () {

  // '2027-02-25' as a local date. The calendars show month/day/year, so given the text itself they
  // misread it (month "20") and always landed on August 7, 2027.
  function calendarDate(iso) {
    var p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  // Only the order page has the box; the booking steps bring their own choices
  var hasBox = !!document.getElementById('cart-booking-info');

  // ── Order page helpers ──────────────────────────────────────────────────────

  function show(id, visible) {
    var el = document.getElementById(id);
    if (el) el.hidden = !visible;
  }

  // Checkout waits until the change is finished or cancelled; renderCart() frees the button again
  function disableCheckout() {
    var btn = document.getElementById('checkoutBtn');
    if (btn) btn.disabled = true;
  }

  function calcDate(eventIso, daysCalc) {
    var parts = eventIso.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + daysCalc);
    return d;
  }

  // ── Closed-days override helpers ────────────────────────────────────────────
  function findOverride(eventIso) {
    return (window.CLOSED_DAYS_OVERRIDES || []).find(function (o) {
      return eventIso >= o.event_date_start && eventIso <= o.event_date_end;
    });
  }

  function renderOverrideCartOptions(containerId, options, radioName) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var validOptions = options.filter(function (opt) {
      var p = opt.date.split('-').map(Number);
      return new Date(p[0], p[1] - 1, p[2]).getTime() > today.getTime();
    });
    var hasDefault = validOptions.some(function (o) { return o.default; });
    container.innerHTML = validOptions.map(function (opt, i) {
      var p = opt.date.split('-').map(Number);
      var actualDate = new Date(p[0], p[1] - 1, p[2]);
      var isDefault  = hasDefault ? opt.default : (i === 0);
      return buildCartOptionCard(radioName, actualDate, opt.time, isDefault);
    }).join('');
  }

  function buildCartOptionCard(radioName, actualDate, timeWindow, isDefault) {
    var dayStr  = actualDate.toLocaleDateString('en-US', { weekday: 'long' });
    var dateStr = actualDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    var value   = JSON.stringify({ date: actualDate.toISOString(), window: timeWindow });
    return '<label class="time-option-card">' +
      '<input type="radio" name="' + radioName + '" value=\'' + value + '\'' + (isDefault ? ' checked' : '') + '>' +
      '<span class="time-option-card__day">' + dayStr + ', ' + dateStr + '</span>' +
      '<span class="time-option-card__window">' + timeWindow + '</span>' +
      '</label>';
  }

  function preselectOption(radioName, isoDate, windowStr) {
    var target = new Date(isoDate).toDateString();
    document.querySelectorAll('input[name="' + radioName + '"]').forEach(function (radio) {
      var val = JSON.parse(radio.value);
      if (new Date(val.date).toDateString() === target && val.window === windowStr) {
        radio.checked = true;
      }
    });
  }

  function renderCartTimeOptions(eventIso) {
    var override = findOverride(eventIso);
    if (override) {
      renderOverrideCartOptions('cartDropoffOptions', override.dropoff, 'cartDropoff');
      renderOverrideCartOptions('cartPickupOptions',  override.pickup,  'cartPickup');
      return;
    }

    var parts = eventIso.split('-').map(Number);
    var eventDate = new Date(parts[0], parts[1] - 1, parts[2]);
    var dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    var rule = (window.DROPOFF_PICKUP_RULES || []).find(function (r) {
      return r.event_day === dayNames[eventDate.getDay()];
    });
    if (!rule) return;

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    function renderOptions(containerId, options, radioName) {
      var container = document.getElementById(containerId);
      if (!container) return;
      var validOptions = options.filter(function (opt) {
        return calcDate(eventIso, opt.days_calc).getTime() > today.getTime();
      });
      var hasDefault = validOptions.some(function (o) { return o.default; });
      container.innerHTML = validOptions.map(function (opt, i) {
        var actualDate = calcDate(eventIso, opt.days_calc);
        var isDefault  = hasDefault ? opt.default : (i === 0);
        return buildCartOptionCard(radioName, actualDate, opt.time, isDefault);
      }).join('');
    }

    renderOptions('cartDropoffOptions', rule.dropoff, 'cartDropoff');
    renderOptions('cartPickupOptions',  rule.pickup,  'cartPickup');
  }

  function refreshCartBookingInfo() {
    var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    var dateEl = document.getElementById('cartDateValue');
    if (dateEl) {
      if (storedDate) {
        var parts = storedDate.split('-').map(Number);
        var d = new Date(parts[0], parts[1] - 1, parts[2]);
        dateEl.textContent = d.toLocaleDateString('en-US', {
          weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
        });
      } else {
        dateEl.textContent = 'Not selected';
      }
    }

    var timesEl = document.getElementById('cartTimesValue');
    if (timesEl) {
      var dropoff = localStorage.getItem('rrpr_dropoff');
      var pickup  = localStorage.getItem('rrpr_pickup');
      if (dropoff && pickup) {
        var dd  = JSON.parse(dropoff);
        var pd  = JSON.parse(pickup);
        var fmt = function (isoStr) {
          return new Date(isoStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        };
        // "7:00 AM – 11:00 AM" reads as "7 AM – 11 AM" here; what is saved stays as it was
        var hours = function (w) { return String(w).replace(/:00/g, ''); };
        timesEl.innerHTML =
          'Drop-off: ' + fmt(dd.dropoffDate) + ', ' + hours(dd.dropoffWindow) + '<br>' +
          'Pickup: '  + fmt(pd.pickupDate)  + ', ' + hours(pd.pickupWindow);
      } else {
        timesEl.textContent = 'Not selected';
      }
    }
  }

  function cartOpenTimesEdit() {
    var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    if (!storedDate) return;

    renderCartTimeOptions(storedDate);

    var prevDropoff = localStorage.getItem('rrpr_dropoff');
    var prevPickup  = localStorage.getItem('rrpr_pickup');
    if (prevDropoff) {
      var dd = JSON.parse(prevDropoff);
      preselectOption('cartDropoff', dd.dropoffDate, dd.dropoffWindow);
    }
    if (prevPickup) {
      var pd = JSON.parse(prevPickup);
      preselectOption('cartPickup', pd.pickupDate, pd.pickupWindow);
    }

    var notesEl = document.getElementById('cartDeliveryNotes');
    if (notesEl) notesEl.value = localStorage.getItem('rrpr_notes') || '';

    show('cartTimesRow', false);
    show('cartTimesEdit', true);
  }

  function cartCloseTimesEdit() {
    show('cartTimesEdit', false);
    show('cartTimesRow', true);
  }

  // ── Shared actions (work on any page) ───────────────────────────────────────

  window.onDateSelected = function (iso) {
    var previousDate  = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    var storedDropoff = localStorage.getItem('rrpr_dropoff');
    var storedPickup  = localStorage.getItem('rrpr_pickup');

    // Same date re-selected with times already confirmed — nothing to reset
    if (iso === previousDate && storedDropoff && storedPickup) {
      var fp1 = document.getElementById('dateStart');
      var fp2 = document.getElementById('dateStart2');
      if (fp1 && fp1._flatpickr) fp1._flatpickr.setDate(calendarDate(iso), false);
      if (fp2 && fp2._flatpickr) fp2._flatpickr.setDate(calendarDate(iso), false);
      show('cartDateEdit', false);
      show('cartDateRow', true);
      refreshCartBookingInfo();
      if (hasBox) renderCart();
      return;
    }

    localStorage.setItem('rrpr_event_date', JSON.stringify(iso));
    localStorage.removeItem('rrpr_dropoff');
    localStorage.removeItem('rrpr_pickup');
    AvailabilityService.setRentalDates(iso);

    // Sync both flatpickr inputs (false = don't re-fire onChange)
    var fp1 = document.getElementById('dateStart');
    var fp2 = document.getElementById('dateStart2');
    if (fp1 && fp1._flatpickr) fp1._flatpickr.setDate(calendarDate(iso), false);
    if (fp2 && fp2._flatpickr) fp2._flatpickr.setDate(calendarDate(iso), false);

    // Collapse date edit form
    show('cartDateEdit', false);
    show('cartDateRow', true);

    refreshCartBookingInfo();
    if (hasBox) cartOpenTimesEdit();

    // The booking steps ask for the times next
    if (typeof window.stepperOnDateSelected === 'function') {
      window.stepperOnDateSelected(iso);
    } else {
      // Order page: save the usual times right away; they show on the page with an Edit button
      var cartDropoffInput = document.querySelector('#cartDropoffOptions input[name="cartDropoff"]:checked');
      var cartPickupInput  = document.querySelector('#cartPickupOptions input[name="cartPickup"]:checked');
      if (cartDropoffInput && cartPickupInput) {
        var dd = JSON.parse(cartDropoffInput.value);
        var pd = JSON.parse(cartPickupInput.value);
        window.onTimesConfirmed(
          { dropoffDate: dd.date, dropoffWindow: dd.window },
          { pickupDate:  pd.date, pickupWindow:  pd.window }
        );
      }
    }
  };

  window.onTimesConfirmed = function (dropoffPayload, pickupPayload) {
    var toLocalISO = function (isoStr) {
      var d = new Date(isoStr);
      return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
    };

    var prevDropoff = JSON.parse(localStorage.getItem('rrpr_dropoff') || 'null');
    var prevPickup  = JSON.parse(localStorage.getItem('rrpr_pickup')  || 'null');
    var timesUnchanged = prevDropoff && prevPickup &&
      toLocalISO(dropoffPayload.dropoffDate) === toLocalISO(prevDropoff.dropoffDate) &&
      dropoffPayload.dropoffWindow === prevDropoff.dropoffWindow &&
      toLocalISO(pickupPayload.pickupDate)  === toLocalISO(prevPickup.pickupDate) &&
      pickupPayload.pickupWindow  === prevPickup.pickupWindow;

    localStorage.setItem('rrpr_dropoff', JSON.stringify(dropoffPayload));
    localStorage.setItem('rrpr_pickup',  JSON.stringify(pickupPayload));

    var eventIso    = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    var dropoffDate = toLocalISO(dropoffPayload.dropoffDate);
    var pickupDate  = toLocalISO(pickupPayload.pickupDate);

    // Times may have been saved earlier (radio change handlers) without updating
    // the rental range, so also reset when the stored range doesn't match
    var dates = AvailabilityService.getRentalDates();
    var rangeChanged = !dates || dates.start !== dropoffDate || dates.end !== pickupDate;
    if (!timesUnchanged || rangeChanged) {
      AvailabilityService.setRentalDateRange(dropoffDate, pickupDate, eventIso);
    }

    cartCloseTimesEdit();
    refreshCartBookingInfo();

    // Async availability → re-render cart (uses the cache when it's still valid)
    var note = document.getElementById('CheckingAvailabilityNote');
    if (note) note.hidden = false;
    var check = AvailabilityService.ensureAvailability()
      .then(function () {
        var changes = (typeof refreshCartAvailability === 'function') ? refreshCartAvailability() : null;
        if (typeof renderCart === 'function') renderCart();
        // Say so when the new dates changed the order. On the way to checkout the steps do it.
        if (document.body.dataset.flow !== 'checkout') showCartChangesBanner(changes);
        return changes;
      })
      .finally(function () {
        if (note) note.hidden = true;
      });

    check.catch(function (err) {
      console.warn('Availability check failed after confirming times.', err);
    });

    // Stepper hook — receives the availability check so it can wait on it
    if (typeof window.stepperOnTimesConfirmed === 'function') window.stepperOnTimesConfirmed(check);
  };

  // ── DOMContentLoaded ────────────────────────────────────────────────────────
  if (!hasBox) return;

  document.addEventListener('DOMContentLoaded', function () {

    refreshCartBookingInfo();

    // Edit date
    document.getElementById('cartEditDateBtn').addEventListener('click', function () {
      var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
      var fp2 = document.getElementById('dateStart2');
      show('cartDateRow', false);
      show('cartDateEdit', true);
      disableCheckout();
      if (fp2 && fp2._flatpickr) {
        if (storedDate) {
          var p = storedDate.split('-').map(Number);
          fp2._flatpickr.setDate(new Date(p[0], p[1] - 1, p[2]), false);
        }
        fp2._flatpickr.open();
      }
    });

    // Cancel times edit
    document.getElementById('cartCancelTimesBtn').addEventListener('click', function () {
      cartCloseTimesEdit();
      if (typeof renderCart === 'function') renderCart();
    });

    // Edit times
    document.getElementById('cartEditTimesBtn').addEventListener('click', function () {
      var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
      if (!storedDate) { alert('Please select an event date first.'); return; }
      cartOpenTimesEdit();
      disableCheckout();
    });

    // Confirm times
    document.getElementById('cartConfirmTimesBtn').addEventListener('click', function () {
      var dropoffInput = document.querySelector('#cartDropoffOptions input[name="cartDropoff"]:checked');
      var pickupInput  = document.querySelector('#cartPickupOptions input[name="cartPickup"]:checked');
      if (!dropoffInput) { alert('Please select a dropoff time.'); return; }
      if (!pickupInput)  { alert('Please select a pickup time.');  return; }

      var dd = JSON.parse(dropoffInput.value);
      var pd = JSON.parse(pickupInput.value);

      var notesEl = document.getElementById('cartDeliveryNotes');
      if (notesEl) {
        var note = notesEl.value.trim();
        if (note) localStorage.setItem('rrpr_notes', note);
        else localStorage.removeItem('rrpr_notes');
      }

      window.onTimesConfirmed(
        { dropoffDate: dd.date, dropoffWindow: dd.window },
        { pickupDate:  pd.date, pickupWindow:  pd.window }
      );
    });

    // Restore on load: pre-fill dateStart2, but don't auto-open times editor
    var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    if (storedDate) {
      var fp2 = document.getElementById('dateStart2');
      if (fp2 && fp2._flatpickr) {
        fp2._flatpickr.setDate(calendarDate(storedDate), false);
      }
    }

  });

})();
