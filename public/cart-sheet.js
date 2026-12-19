/* ------------------------------------------------------------------
   cart-sheet.js: the engine behind the cart (cart-v2.js draws it; cart-v3.js is another look).

   It has no look of its own. It knows the booking (date, dropoff, pickup,
   items, totals), changes it, and moves a sheet up and down. Each version
   brings its own page parts and styles.

   It saves exactly what today's cart saves (rrpr_cart, rrpr_event_date,
   rrpr_dropoff, rrpr_pickup), so checkout works the same. cart.js still runs
   underneath on a hidden #cartOverlay. It also answers the pages' own date boxes
   (onDateSelected, onTimesConfirmed), as cart-booking.js did for the old cart.

   Load after delivery-times.js and cart.js. easy-add.js is used where the page has it.
------------------------------------------------------------------- */
window.CartSheet = (function () {
  const $ = id => document.getElementById(id);
  const stored = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } };
  const listeners = [];
  let busy = "";      // "times" or "stock" while waiting for an answer
  let problem = "";   // what went wrong, in the customer's words
  let news = "";      // what a new date changed in the cart

  /* ---------- Dates as people read them ---------- */
  const fromIso = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const toIso = value => { const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const day = (value, options) => new Date(value).toLocaleDateString("en-US", options);
  // "7:00 AM – 11:00 AM" becomes "7 – 11 AM"
  function hours(text) {
    const m = /^(\d+)(:\d\d)? (AM|PM) – (\d+)(:\d\d)? (AM|PM)$/.exec(text || "");
    if (!m) return text || "";
    const at = (h, min) => h + (min && min !== ":00" ? min : "");
    return `${at(m[1], m[2])}${m[3]} – ${at(m[4], m[5])}${m[6]}`;
  }
  const money = v => "$" + (Number.isInteger(v) ? v : v.toFixed(2));

  /* ---------- The booking as it stands ---------- */
  function booking() {
    const items = getCart();
    const d = stored("rrpr_dropoff"), p = stored("rrpr_pickup");
    const gone = items.filter(isItemUnavailable);
    const sums = calculateOrderTotals(items.filter(i => !isItemUnavailable(i)));
    return {
      items,
      count: items.reduce((n, i) => n + i.qty, 0),
      gone,
      date: stored("rrpr_event_date"),
      dropoff: d && { date: d.dropoffDate, window: d.dropoffWindow },
      pickup: p && { date: p.pickupDate, window: p.pickupWindow },
      subtotal: sums.subtotal,
      delivery: DELIVERY_FEE,
      total: sums.total,
      busy, problem, news
    };
  }

  // Quantities go through easy-add.js where the page has item cards, so the cards follow
  function limit(item) {
    if (window.EasyAdd) return EasyAdd.limit(item);
    const live = AvailabilityService.getRentalDates() && AvailabilityService.getProductAvailability(item.id);
    return live ? live.availableQty : item.stock;
  }
  function setQty(item, wanted) {
    if (window.EasyAdd) return EasyAdd.setQty(item, wanted);
    const max = limit(item), qty = Math.min(wanted, max);
    const cart = getCart().filter(i => i.id !== item.id || qty > 0);
    const line = cart.find(i => i.id === item.id);
    if (line) { line.qty = qty; line.availableQty = max; line.adjustedForAvailability = false; }
    saveCart(cart);
    renderCart();
  }

  let queued = false;
  function changed() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; const b = booking(); listeners.forEach(f => f(b)); });
  }

  /* ---------- Delivery times ---------- */
  // delivery-times.js draws its choices into the page; here they go into a hidden spot and are read back
  const spot = document.createElement("div");
  spot.hidden = true;
  spot.innerHTML = `<div id="sheetDropoffs"></div><div id="sheetPickups"></div>`;
  document.body.append(spot);
  const read = id => [...$(id).querySelectorAll("input")].map(i => ({ ...JSON.parse(i.value), usual: i.defaultChecked }));
  let choices = { date: null, dropoff: [], pickup: [] };

  async function loadTimes(iso) {
    if (choices.date === iso) return true;
    const ok = await DeliveryTimes.show(iso, { dropoff: ["sheetDropoffs", "sheetDropoff"], pickup: ["sheetPickups", "sheetPickup"] });
    if ($("sheetDropoffs").dataset.eventDate !== iso) return null; // another date was picked meanwhile
    if (!ok) { problem = $("sheetDropoffs").textContent.trim(); return false; }
    choices = { date: iso, dropoff: read("sheetDropoffs"), pickup: read("sheetPickups") };
    return true;
  }

  /* ---------- Changing when ---------- */
  let turn = 0; // only the latest choice counts

  async function chooseDate(iso) {
    const b = booking();
    if (iso === b.date && b.dropoff && b.pickup && !problem) return;
    const mine = ++turn;
    news = problem = "";
    localStorage.setItem("rrpr_event_date", JSON.stringify(iso));
    localStorage.removeItem("rrpr_dropoff");
    localStorage.removeItem("rrpr_pickup");
    AvailabilityService.setRentalDates(iso);
    busy = "times";
    changed();
    const ok = await loadTimes(iso);
    if (mine !== turn || ok === null) return;
    if (!ok) { busy = ""; changed(); return; }
    const usual = list => list.find(c => c.usual) || list[0];
    await chooseTimes(usual(choices.dropoff), usual(choices.pickup));
  }

  async function chooseTimes(dropoff, pickup, fromPage) {
    const mine = ++turn;
    news = problem = "";
    const was = booking();
    const same = was.dropoff && was.pickup && toIso(was.dropoff.date) === toIso(dropoff.date) && was.dropoff.window === dropoff.window &&
      toIso(was.pickup.date) === toIso(pickup.date) && was.pickup.window === pickup.window;
    localStorage.setItem("rrpr_dropoff", JSON.stringify({ dropoffDate: dropoff.date, dropoffWindow: dropoff.window }));
    localStorage.setItem("rrpr_pickup", JSON.stringify({ pickupDate: pickup.date, pickupWindow: pickup.window }));
    const start = toIso(dropoff.date), end = toIso(pickup.date), range = AvailabilityService.getRentalDates();
    if (!same || !range || range.start !== start || range.end !== end) AvailabilityService.setRentalDateRange(start, end, stored("rrpr_event_date"));
    await checkStock(mine);
    // the booking page shows the date and times too
    if (mine === turn && !fromPage && typeof window.stepperOnBookingChanged === "function") window.stepperOnBookingChanged(stored("rrpr_event_date"));
  }

  /* ---------- The pages' own date boxes ---------- */
  const pageBox = iso => { const box = $("dateStart"); if (box && box._flatpickr) box._flatpickr.setDate(fromIso(iso), false); };

  window.onDateSelected = function (iso) {
    const b = booking();
    pageBox(iso);
    if (iso === b.date && b.dropoff && b.pickup) return;
    if (typeof window.stepperOnDateSelected !== "function") return chooseDate(iso);
    // the booking page asks for the times itself, then calls onTimesConfirmed
    ++turn;
    news = problem = "";
    localStorage.setItem("rrpr_event_date", JSON.stringify(iso));
    localStorage.removeItem("rrpr_dropoff");
    localStorage.removeItem("rrpr_pickup");
    AvailabilityService.setRentalDates(iso);
    changed();
    window.stepperOnDateSelected(iso);
  };

  window.onTimesConfirmed = function (d, p) {
    const check = chooseTimes({ date: d.dropoffDate, window: d.dropoffWindow }, { date: p.pickupDate, window: p.pickupWindow }, true);
    if (typeof window.stepperOnTimesConfirmed === "function") window.stepperOnTimesConfirmed(check);
  };

  async function checkStock(mine = ++turn) {
    busy = "stock";
    changed();
    try {
      await AvailabilityService.ensureAvailability();
      if (mine !== turn) return;
      const { reduced } = refreshCartAvailability();
      if (reduced.length) news = "We have fewer of these that day, so we lowered them: " + reduced.map(r => `${r.name} (now ${r.qty})`).join(", ") + ".";
    } catch (e) {
      console.warn("Stock check failed.", e);
      if (mine !== turn) return;
      problem = "We couldn’t check what’s available. Please check your connection and pick the date again.";
    }
    busy = "";
    renderCart(); // updates the item cards on the page and, through it, this sheet
    const line = $("dateLine");
    if (window.EasyAdd) { EasyAdd.sync(); if (line) EasyAdd.useDate(line); }
    const date = stored("rrpr_event_date");
    if (date) pageBox(date);
    changed();
  }

  /* ---------- Item rows ---------- */
  // make(item) returns a row with [data-less], [data-more], [data-drop] and an input. Rows stay in place, so
  // pictures don't flash and typing isn't interrupted.
  const NOTE_MS = 4000;
  function rows(list, make, draw) {
    const shown = new Map(), notes = new Map();
    let undo = null;

    function set(id, wanted) {
      const line = getCart().find(i => i.id === id);
      if (!line) return;
      const item = { id, name: line.name, price: line.price, image: line.image, stock: line.availableQty };
      const max = limit(item);
      if (wanted < 1) undo = { line, at: getCart().findIndex(i => i.id === id) };
      clearTimeout(notes.get(id));
      notes.delete(id);
      if (wanted > max) notes.set(id, setTimeout(() => { notes.delete(id); changed(); }, NOTE_MS));
      setQty(item, wanted);
      changed();
    }

    function bind(el, id) {
      const qty = () => (getCart().find(i => i.id === id) || { qty: 0 }).qty;
      const input = el.querySelector("input");
      el.querySelector("[data-less]").onclick = () => set(id, qty() - 1);
      el.querySelector("[data-more]").onclick = () => set(id, qty() + 1);
      const drop = el.querySelector("[data-drop]");
      if (drop) drop.onclick = () => set(id, 0);
      input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
      // saved with every digit; an empty box or 0 waits until the customer is done
      input.oninput = () => {
        const typed = parseInt(input.value, 10);
        if (!(typed > 0)) return;
        set(id, typed);
        if (typed !== qty()) input.value = qty();
      };
      input.onblur = () => {
        if (parseInt(input.value, 10) === 0) set(id, 0);
        else input.value = qty() || "";
      };
    }

    listeners.push(b => {
      const ids = new Set(b.items.map(i => i.id));
      shown.forEach((el, id) => { if (!ids.has(id)) { el.remove(); shown.delete(id); } });
      b.items.forEach((item, i) => {
        let el = shown.get(item.id);
        if (!el) {
          el = make(item);
          shown.set(item.id, el);
          bind(el, item.id);
        }
        if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
        const input = el.querySelector("input");
        if (document.activeElement !== input) input.value = item.qty;
        const gone = b.gone.includes(item);
        el.classList.toggle("is-gone", gone);
        draw(el, item, { gone, note: gone ? "Not available that day" : notes.has(item.id) ? `Only ${item.availableQty} available` : "" });
      });
    });

    return {
      // the last removed item, or null
      removed: () => undo && !getCart().some(i => i.id === undo.line.id) ? undo.line : null,
      putBack() {
        if (!undo) return;
        const cart = getCart();
        cart.splice(undo.at, 0, undo.line);
        undo = null;
        saveCart(cart);
        renderCart();
        changed();
      },
      forget() { undo = null; changed(); }
    };
  }

  /* ---------- Moving the sheet ---------- */
  function sheet(root, { onOpen, onClose, drag = [] } = {}) {
    const panel = root.querySelector("[data-panel]");
    const lock = window.openCart, unlock = window.closeCart; // cart.js holds the page still behind the cart
    let open = false, back = null;

    function show() {
      if (open) return;
      open = true;
      back = document.activeElement;
      lock();
      root.hidden = false;
      root.offsetHeight; // so it slides instead of jumping
      root.classList.add("is-open");
      [...document.body.children].forEach(el => { if (el !== root && el.tagName !== "SCRIPT") el.inert = true; });
      const b = booking();
      if (b.date && choices.date !== b.date) loadTimes(b.date).then(changed); // the date was picked on the page
      changed();
      if (onOpen) onOpen();
      panel.focus({ preventScroll: true });
    }
    function hide() {
      if (!open) return;
      open = false;
      root.classList.remove("is-open");
      panel.style.transform = "";
      [...document.body.children].forEach(el => { el.inert = false; });
      unlock();
      setTimeout(() => { if (!open) root.hidden = true; }, 420);
      // back to the button that opened it; a date box would open its calendar again
      if (back && back.isConnected && back.matches("button, a")) back.focus({ preventScroll: true });
      if (onClose) onClose();
    }
    window.openCart = show;   // the cart icon, View Cart and the page's own buttons all use these
    window.closeCart = hide;

    root.addEventListener("click", e => { if (e.target.closest("[data-close]")) hide(); });
    document.addEventListener("keydown", e => { if (open && e.key === "Escape") hide(); }); // also when nothing in it has focus

    // Pull it down to close
    drag.forEach(handle => {
      let from = null, moved = 0, started = 0;
      handle.style.touchAction = "none";
      handle.addEventListener("pointerdown", e => {
        if (e.target.closest("button, a, input")) return;
        from = e.clientY; moved = 0; started = e.timeStamp;
        handle.setPointerCapture(e.pointerId);
        panel.style.transition = "none";
      });
      handle.addEventListener("pointermove", e => {
        if (from === null) return;
        moved = Math.max(0, e.clientY - from);
        panel.style.transform = `translateY(${moved}px)`;
      });
      const end = e => {
        if (from === null) return;
        from = null;
        panel.style.transition = "";
        const quick = moved > 40 && moved / Math.max(1, e.timeStamp - started) > 0.5;
        if (moved > 130 || quick) hide(); else panel.style.transform = "";
      };
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    });

    return { show, hide, isOpen: () => open };
  }

  /* ---------- A calendar that stays open in the sheet ---------- */
  // The input is named dateStart2 so delivery-times.js sets its first possible date, as in today's cart
  function calendar(input) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    const picker = flatpickr(input, {
      inline: true,
      disableMobile: true,
      dateFormat: "m/d/Y",
      minDate: tomorrow,
      onChange: ([date]) => { if (date) chooseDate(toIso(date)); }
    });
    listeners.push(b => {
      const now = picker.selectedDates[0] ? toIso(picker.selectedDates[0]) : null;
      if (b.date && b.date !== now) picker.setDate(fromIso(b.date), false);
    });
    return picker;
  }

  // Buttons for the dropoff or pickup choices. label(choice) returns the button's content.
  function timeButtons(box, kind, label) {
    let drawn = "";
    listeners.push(b => {
      const list = b.date && choices.date === b.date ? choices[kind] : [];
      const now = b[kind];
      const key = JSON.stringify([list, now]);
      if (key === drawn) return;
      drawn = key;
      box.replaceChildren(...list.map(c => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.innerHTML = label(c);
        const on = !!now && toIso(now.date) === toIso(c.date) && now.window === c.window;
        btn.setAttribute("aria-pressed", on);
        btn.onclick = () => {
          const next = { dropoff: booking().dropoff, pickup: booking().pickup, [kind]: c };
          chooseTimes(next.dropoff, next.pickup);
        };
        return btn;
      }));
    });
  }

  // Everything is ready for checkout
  const ready = b => b.count > 0 && !!b.date && !!b.dropoff && !!b.pickup && !b.busy && !b.problem && !b.gone.length;

  new MutationObserver(changed).observe($("cartItems"), { childList: true });
  window.addEventListener("pageshow", changed);

  return {
    booking, chooseDate, chooseTimes, loadTimes, rows, sheet, calendar, timeButtons, ready,
    onChange(f) { listeners.push(f); },
    start() {
      const b = booking();
      // so the choices are there when the sheet opens
      const mine = turn;
      if (b.date) loadTimes(b.date).then(ok => {
        // A date saved without times (picked on the booking page, then left): take our usual times,
        // as picking the date here would. The booking page asks for the times itself.
        const now = booking();
        const usual = list => list.find(c => c.usual) || list[0];
        if (ok && mine === turn && now.date === b.date && !(now.dropoff && now.pickup) && typeof window.stepperOnDateSelected !== "function" && choices.dropoff.length && choices.pickup.length)
          return chooseTimes(usual(choices.dropoff), usual(choices.pickup));
        changed();
      });
      changed();
    },
    show: { day, hours, money, fromIso, toIso }
  };
})();
