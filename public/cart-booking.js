(function () {

  // '2027-02-25' as a local date. The calendars show month/day/year, so given the text itself they
  // misread it (month "20") and always landed on August 7, 2027.
  function calendarDate(iso) {
    var p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  if (!document.getElementById('cart-booking-info')) return;

  // ── Cart-local helpers ──────────────────────────────────────────────────────

  function disableCheckout() {
    var btn = document.getElementById('checkoutBtn');
    if (!btn) return;
    btn.disabled = true;
    btn.classList.add('disabled');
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

  // Resolves to true once the choices are shown (delivery-times.js)
  function renderCartTimeOptions(eventIso) {
    ['cartDropoffOptions', 'cartPickupOptions'].forEach(function (id) {
      document.getElementById(id).style.gridTemplateColumns = '1fr';
    });
    return DeliveryTimes.show(eventIso, {
      dropoff: ['cartDropoffOptions', 'cartDropoff'],
      pickup:  ['cartPickupOptions',  'cartPickup']
    });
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
        timesEl.innerHTML =
          'Dropoff: ' + fmt(dd.dropoffDate) + ', ' + dd.dropoffWindow + '<br>' +
          'Pickup: '  + fmt(pd.pickupDate)  + ', ' + pd.pickupWindow;
      } else {
        timesEl.textContent = 'Not selected';
      }
    }
  }

  function cartOpenTimesEdit() {
    var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    if (!storedDate) return Promise.resolve(false);

    var shown = renderCartTimeOptions(storedDate).then(function (ok) {
      var prevDropoff = localStorage.getItem('rrpr_dropoff');
      var prevPickup  = localStorage.getItem('rrpr_pickup');
      if (ok && prevDropoff) {
        var dd = JSON.parse(prevDropoff);
        preselectOption('cartDropoff', dd.dropoffDate, dd.dropoffWindow);
      }
      if (ok && prevPickup) {
        var pd = JSON.parse(prevPickup);
        preselectOption('cartPickup', pd.pickupDate, pd.pickupWindow);
      }
      return ok;
    });

    var notesEl = document.getElementById('cartDeliveryNotes');
    if (notesEl) notesEl.value = localStorage.getItem('rrpr_notes') || '';

    document.getElementById('cartTimesRow').style.display  = 'none';
    document.getElementById('cartTimesEdit').style.display = 'block';
    return shown;
  }

  function cartCloseTimesEdit() {
    document.getElementById('cartTimesEdit').style.display = 'none';
    document.getElementById('cartTimesRow').style.display  = 'flex';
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
      document.getElementById('cartDateEdit').style.display = 'none';
      document.getElementById('cartDateRow').style.display  = 'flex';
      refreshCartBookingInfo();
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
    document.getElementById('cartDateEdit').style.display = 'none';
    document.getElementById('cartDateRow').style.display  = 'flex';

    refreshCartBookingInfo();
    var shown = cartOpenTimesEdit();

    // Stepper hook — only present on book2.html
    if (typeof window.stepperOnDateSelected === 'function') {
      window.stepperOnDateSelected(iso);
    } else {
      // Non-book pages: auto-confirm cart defaults (no stepper to do it)
      shown.then(function (ok) {
        if (!ok) return;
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
      });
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
    if (note) note.style.display = 'block';
    var check = AvailabilityService.ensureAvailability()
      .then(function () {
        var changes = (typeof refreshCartAvailability === 'function') ? refreshCartAvailability() : null;
        if (typeof renderCart === 'function') renderCart();
        return changes;
      })
      .finally(function () {
        if (note) note.style.display = 'none';
      });

    // Stepper hook — receives the availability check so it can wait on it
    if (typeof window.stepperOnTimesConfirmed === 'function') {
      window.stepperOnTimesConfirmed(check);
    } else {
      check.catch(function (err) {
        console.warn('Availability check failed after confirming times.', err);
      });
    }
  };

  // ── Register window callbacks for book-steps.js ─────────────────────────────
  window.cartRefreshInfo    = refreshCartBookingInfo;
  window.cartOpenTimesEdit  = cartOpenTimesEdit;
  window.cartCloseTimesEdit = cartCloseTimesEdit;

  // ── DOMContentLoaded ────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {

    refreshCartBookingInfo();

    // Click on label area → trigger Edit button
    var cartDateRowDiv = document.querySelector('#cartDateRow > div');
    if (cartDateRowDiv) {
      cartDateRowDiv.addEventListener('click', function () {
        document.getElementById('cartEditDateBtn').click();
      });
    }
    var cartTimesRowDiv = document.querySelector('#cartTimesRow > div');
    if (cartTimesRowDiv) {
      cartTimesRowDiv.addEventListener('click', function () {
        document.getElementById('cartEditTimesBtn').click();
      });
    }

    // Edit date
    document.getElementById('cartEditDateBtn').addEventListener('click', function () {
      var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
      var fp2 = document.getElementById('dateStart2');
      document.getElementById('cartDateRow').style.display  = 'none';
      document.getElementById('cartDateEdit').style.display = 'block';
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
