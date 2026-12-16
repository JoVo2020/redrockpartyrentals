/**
 * book-steps.js
 * ----------------------------------------
 * The booking steps on /book (date, times, items) and on /checkout-set-dates (date, times, then on to
 * checkout). One step shows at a time. Saving the date and times is cart-booking.js's job.
 *
 * <body data-flow="book"> or <body data-flow="checkout">
 */
(function () {
  var flow = document.body.dataset.flow;
  if (!flow) return;

  var currentStep = 1;
  var currentEventIso = null;
  var steps = Array.from(document.querySelectorAll('[data-flow-step]'));
  var byId = function (id) { return document.getElementById(id); };

  // ── Moving between steps ──────────────────────────────────────────────────
  function goToStep(n, quiet) {
    if (n < 1 || n > steps.length) return;
    currentStep = n;
    steps.forEach(function (s, i) { s.hidden = i !== n - 1; });

    var fill = byId('stepFill');
    var label = byId('stepLabel');
    if (fill) fill.style.width = (n / steps.length * 100) + '%';
    if (label) label.textContent = 'Step ' + n + ' of ' + steps.length;

    var back = byId('stepBackBtn');
    if (back) back.hidden = flow === 'book' && n === 1;

    // The item list has its own strip with the dates, and the running total
    var listOpen = flow === 'book' && n === steps.length;
    document.body.classList.toggle('list-open', listOpen);
    if (n === 1 && currentEventIso) byId('dateNextBtn').disabled = false;

    window.scrollTo(0, 0);
    if (!quiet) {
      var heading = steps[n - 1].querySelector('h1');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  function goBack() {
    if (currentStep > 1) goToStep(currentStep - 1);
    else window.history.back();
  }

  // ── Drop-off and pickup choices ───────────────────────────────────────────
  function localDate(iso) {
    var p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function addDays(iso, days) {
    var d = localDate(iso);
    d.setDate(d.getDate() + days);
    return d;
  }

  function findOverride(iso) {
    return (window.CLOSED_DAYS_OVERRIDES || []).find(function (o) {
      return iso >= o.event_date_start && iso <= o.event_date_end;
    });
  }

  function optionCard(radioName, date, timeWindow, checked) {
    var day = date.toLocaleDateString('en-US', { weekday: 'long' });
    var when = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    var value = JSON.stringify({ date: date.toISOString(), window: timeWindow });
    return '<label class="time-option-card">' +
      '<input type="radio" name="' + radioName + '" value=\'' + value + '\'' + (checked ? ' checked' : '') + '>' +
      '<span class="time-option-card__day">' + day + ', ' + when + '</span>' +
      '<span class="time-option-card__window">' + timeWindow + '</span>' +
      '</label>';
  }

  // options: [{ date, time, default }]
  function renderOptions(containerId, radioName, options) {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var valid = options.filter(function (o) { return o.date.getTime() > today.getTime(); });
    var hasDefault = valid.some(function (o) { return o.default; });
    byId(containerId).innerHTML = valid.map(function (o, i) {
      return optionCard(radioName, o.date, o.time, hasDefault ? o.default : i === 0);
    }).join('');
  }

  function populateTimes(iso) {
    var source = findOverride(iso);
    var toOption;
    if (source) {
      toOption = function (o) { return { date: localDate(o.date), time: o.time, default: o.default }; };
    } else {
      var dayName = localDate(iso).toLocaleDateString('en-US', { weekday: 'long' });
      source = (window.DROPOFF_PICKUP_RULES || []).find(function (r) { return r.event_day === dayName; });
      toOption = function (o) { return { date: addDays(iso, o.days_calc), time: o.time, default: o.default }; };
    }
    if (!source) return;
    renderOptions('dropoffOptions', 'dropoffOption', source.dropoff.map(toOption));
    renderOptions('pickupOptions', 'pickupOption', source.pickup.map(toOption));

    var saved = savedTimes();
    if (saved.dropoff) preselect('dropoffOption', saved.dropoff.dropoffDate, saved.dropoff.dropoffWindow);
    if (saved.pickup) preselect('pickupOption', saved.pickup.pickupDate, saved.pickup.pickupWindow);
  }

  function preselect(radioName, isoDate, timeWindow) {
    var target = new Date(isoDate).toDateString();
    document.querySelectorAll('input[name="' + radioName + '"]').forEach(function (r) {
      var v = JSON.parse(r.value);
      if (new Date(v.date).toDateString() === target && v.window === timeWindow) r.checked = true;
    });
  }

  function savedTimes() {
    return {
      dropoff: JSON.parse(localStorage.getItem('rrpr_dropoff') || 'null'),
      pickup: JSON.parse(localStorage.getItem('rrpr_pickup') || 'null')
    };
  }

  function chosen(radioName) {
    var input = document.querySelector('input[name="' + radioName + '"]:checked');
    return input ? JSON.parse(input.value) : null;
  }

  function confirmTimes() {
    var d = chosen('dropoffOption');
    var p = chosen('pickupOption');
    if (!d) { alert('Please choose a drop-off time.'); return; }
    if (!p) { alert('Please choose a pickup time.'); return; }
    window.onTimesConfirmed(
      { dropoffDate: d.date, dropoffWindow: d.window },
      { pickupDate: p.date, pickupWindow: p.window }
    );
  }

  // ── Hooks called by cart-booking.js ───────────────────────────────────────
  window.stepperOnDateSelected = function (iso) {
    currentEventIso = iso;
    populateTimes(iso);
    goToStep(2);
  };

  var checking = false;

  function setContinueBusy(busy) {
    checking = busy;
    var btn = byId('timesNextBtn');
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.textContent = busy ? 'Checking what’s available…' : btn.dataset.label;
    btn.setAttribute('aria-busy', String(busy));
  }

  window.stepperOnTimesConfirmed = function (check) {
    if (flow === 'book') {
      goToStep(steps.length);
      loadInventory();
      return;
    }

    // Before checkout, everything in the order has to be free on these dates
    if (checking) return;
    setContinueBusy(true);
    Promise.resolve(check)
      .then(function (changes) {
        var unavailable = getCart().filter(isItemUnavailable);
        var reduced = (changes && changes.reduced) || [];
        if (unavailable.length || reduced.length) {
          // The check only lists what is new, so include everything unavailable
          var names = (changes && changes.unavailable) || [];
          unavailable.forEach(function (item) {
            if (names.indexOf(item.name) === -1) names.push(item.name);
          });
          showCartChangesBanner({ unavailable: names, reduced: reduced });
          setContinueBusy(false);
          return;
        }
        window.location.href = '/checkout';
      })
      .catch(function (err) {
        console.warn('Availability check failed.', err);
        setContinueBusy(false);
        alert('We couldn\'t check availability right now. Please try again.');
      });
  };

  // ── Start ─────────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    byId('stepBackBtn').addEventListener('click', goBack);
    byId('dateNextBtn').addEventListener('click', function () { if (currentEventIso) goToStep(2); });
    byId('timesNextBtn').addEventListener('click', function () { if (!checking) confirmTimes(); });
    document.querySelectorAll('[data-change-dates]').forEach(function (b) {
      b.addEventListener('click', function () { goToStep(1); });
    });

    // Pick up where the customer left off, from the address or an earlier visit
    var urlDate = new URLSearchParams(window.location.search).get('date');
    var storedDate = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
    var saved = savedTimes();
    var eventDate = urlDate || storedDate;

    if (urlDate) {
      localStorage.setItem('rrpr_event_date', JSON.stringify(urlDate));
      if (storedDate && urlDate !== storedDate) {
        localStorage.removeItem('rrpr_dropoff');
        localStorage.removeItem('rrpr_pickup');
        saved = savedTimes();
        AvailabilityService.setRentalDates(urlDate);
      } else if (!saved.dropoff || !saved.pickup) {
        AvailabilityService.setRentalDates(urlDate);
      }
    }

    if (!eventDate) {
      goToStep(1, true);
      return;
    }

    currentEventIso = eventDate;
    populateTimes(eventDate);

    if (saved.dropoff && saved.pickup) {
      goToStep(flow === 'book' ? steps.length : 2, true);
      // Also brings the stock check in line with the saved times before anything is shown
      window.onTimesConfirmed(saved.dropoff, saved.pickup);
    } else {
      goToStep(2, true);
    }
  });
})();
