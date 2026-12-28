/* ------------------------------------------------------------------
   easy-add.js: add items without opening the cart.

   EasyAdd.card(item) returns an item card. Its Add To Cart button turns into a
   quantity box, and a subtotal bar shows at the bottom once the cart has items.
   item: { id, name, price, image, stock } where stock is what's available, used
   until the chosen date's availability is known.

   Load after availabilityService.js, pricing.js and cart.js. The cart stays the
   single source: every change is saved there, and the cards follow it.
------------------------------------------------------------------- */
window.EasyAdd = (function () {
  const NOTE_MS = 4000; // how long "Only 25 available" stays in place of the price

  const money = v => "$" + (Number.isInteger(v) ? v : v.toFixed(2));
  const qtyOf = item => (getCart().find(i => i.id === item.id) || { qty: 0 }).qty;

  function limit(item) {
    const live = AvailabilityService.getRentalDates() && AvailabilityService.getProductAvailability(item.id);
    return live ? live.availableQty : item.stock;
  }

  // "Seats up to 8 people" in the item's description
  function seats(item) {
    const p = (window.PRODUCT_DATA || []).find(p => String(p.Product_ID) === String(item.id));
    return Number(((p && p["Item Description"] || "").match(/seats up to (\d+)/i) || [])[1]) || 0;
  }

  // Photos with a real scene fill their box; pictures on white are shown whole
  const isScene = src => !/round-table-cloth/.test(src) &&
    /cloth|tablecover|cocktail-table-cover|tablerunner|chair-cover|chair-sash|beer-pong|tetris|StandingCooler|Marquee|fan/i.test(src);

  /* ---------- Changing a quantity ---------- */
  const notes = {};

  function setQty(item, wanted) {
    const max = limit(item);
    const qty = Math.min(wanted, max);
    const cart = getCart().filter(i => i.id !== item.id || qty > 0);
    const line = cart.find(i => i.id === item.id);

    if (line) {
      line.qty = qty;
      line.availableQty = max;
      line.adjustedForAvailability = false;
    } else if (qty > 0) {
      cart.push({ id: item.id, product_id: item.id, name: item.name, price: item.price, image: item.image, availableQty: max, qty });
    }

    clearTimeout(notes[item.id]);
    notes[item.id] = wanted > max ? setTimeout(() => { notes[item.id] = 0; sync(); }, NOTE_MS) : 0;

    saveCart(cart);
    renderCart(); // sync() follows, see the observer below
    say.textContent = wanted > max ? `Only ${max} ${item.name} available` : `${item.name}: ${qty} in your cart`;
  }

  /* ---------- Item cards ---------- */
  let cards = [];

  function card(item) {
    const el = document.createElement("div");
    el.className = "ea-item";
    el.innerHTML =
      `<a><img alt="" width="400" height="300" loading="lazy"><span class="ea-name"></span></a>
       <div class="ea-price"></div>
       <div class="ea-buy">
         <button type="button" class="rr-btn-addToCart">Add To Cart</button>
         <div class="cart-qty" hidden>
           <button type="button" aria-label="One less">−</button>
           <input type="number" inputmode="numeric" min="0" step="1" class="cart-qty-input" aria-label="Quantity">
           <button type="button" aria-label="One more">+</button>
         </div>
       </div>`;
    el.querySelector("a").href = "/product?id=" + item.id;
    const img = el.querySelector("img");
    img.src = item.image;
    img.classList.toggle("is-scene", isScene(item.image));
    el.querySelector(".ea-name").textContent = item.name;

    const add = el.querySelector(".rr-btn-addToCart"), box = el.querySelector(".cart-qty");
    const [less, more] = box.querySelectorAll("button"), input = box.querySelector("input");
    const price = el.querySelector(".ea-price"), seated = seats(item);
    box.dataset.qtyId = "page-" + item.id; // for the gray hint in cart.js

    add.onclick = () => { setQty(item, 1); more.focus({ preventScroll: true }); };
    less.onclick = () => { setQty(item, qtyOf(item) - 1); if (!qtyOf(item)) add.focus({ preventScroll: true }); };
    more.onclick = () => setQty(item, qtyOf(item) + 1);
    input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
    // Saved with every digit, so nothing depends on how the keyboard is closed.
    // An empty box or 0 waits until the customer is done.
    input.oninput = () => {
      const typed = parseInt(input.value, 10);
      if (!(typed > 0)) return;
      setQty(item, typed);
      if (typed !== qtyOf(item)) input.value = qtyOf(item);
    };
    input.onblur = () => {
      if (parseInt(input.value, 10) === 0) setQty(item, 0);
      sync();
      input.value = qtyOf(item);
    };

    cards.push({ el, sync() {
      const qty = qtyOf(item), max = limit(item), gone = max < 1 && !qty;
      add.hidden = qty > 0;
      add.disabled = gone;
      add.textContent = gone ? "Not available" : "Add To Cart";
      box.hidden = qty < 1;
      if (document.activeElement !== input) input.value = qty;
      const over = !!notes[item.id] || qty > max;
      price.classList.toggle("is-note", over);
      price.textContent = over ? (max < 1 ? "Not available on this date" : `Only ${max} available`) : `${money(item.price)} each` + (seated ? ` · seats ${seated}` : "");
    } });
    cards[cards.length - 1].sync();
    return el;
  }

  /* ---------- Subtotal bar ---------- */
  const bar = document.createElement("div");
  bar.className = "ea-bar";
  bar.hidden = true;
  bar.innerHTML = `<div><p></p><button type="button">View Cart</button></div>`;
  bar.querySelector("button").onclick = () => { renderCart(); openCart(); };
  const say = document.createElement("div");
  say.className = "ea-sr";
  say.setAttribute("aria-live", "polite");
  document.body.append(bar, say);

  let barAllowed = () => true;

  function sync() {
    cards.forEach(c => c.sync());
    const cart = getCart(), n = cart.reduce((sum, i) => sum + i.qty, 0);
    const bookable = cart.filter(i => !isItemUnavailable(i)); // the cart adds these up too
    const show = n > 0 && barAllowed();
    bar.hidden = !show;
    document.body.classList.toggle("has-bar", show);
    bar.querySelector("p").textContent = `${n} item${n === 1 ? "" : "s"} · Subtotal ${money(calculateOrderTotals(bookable).subtotal)}`;
  }

  // renderCart() redraws this list after every change, also those made in the cart
  new MutationObserver(sync).observe(document.getElementById("cartItems"), { childList: true });
  window.addEventListener("pageshow", sync);

  /* ---------- Pages that list the items (from the app, product_data.js: each waits for the list) ---------- */
  const productCard = p => card({ id: p.Product_ID, name: p["Item Name"], price: p["Rental Price"], image: p.Image, stock: p["Quantity Available"] });

  // One category, as on the Rentals pages
  async function category(name, grid) {
    (await window.PRODUCT_DATA_READY).filter(p => p.Category === name && !p.HideFromListings).forEach(p => grid.append(productCard(p)));
  }

  // With a date already chosen: show that day's stock, and say so in dateLine
  async function useDate(dateLine) {
    await window.PRODUCT_DATA_READY; // after the cards are drawn
    if (AvailabilityService.getRentalDates()) {
      let day = null;
      try { day = JSON.parse(localStorage.getItem("rrpr_event_date")); } catch (e) {}
      if (/^\d{4}-\d\d-\d\d$/.test(day || "")) {
        const [y, m, d] = day.split("-").map(Number);
        dateLine.textContent = "Showing what's available for " + new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + ".";
        dateLine.hidden = false;
      }
      AvailabilityService.ensureAvailability().then(sync, sync);
    }
    sync();
  }

  /* ---------- A whole event page: main items, then extras ---------- */
  const EXTRAS_FIRST = 6; // the rest comes with "Show more"

  // tag: the page's tag (category_tags) on the items in the app
  async function eventPage(tag, { items, extras, dateLine }) {
    const list = await window.PRODUCT_DATA_READY;
    const tagged = t => list.filter(p => Array.isArray(p.category_tags) && p.category_tags.includes(t));

    tagged(tag).forEach(p => items.append(productCard(p)));
    const more = tagged(tag + "-extras").map(productCard);
    more.forEach((el, i) => { el.hidden = i >= EXTRAS_FIRST; extras.append(el); });

    if (more.length > EXTRAS_FIRST) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ea-more";
      btn.textContent = `Show ${more.length - EXTRAS_FIRST} more`;
      btn.onclick = () => {
        more.forEach(el => { el.hidden = false; });
        btn.remove();
        more[EXTRAS_FIRST].querySelector("a").focus({ preventScroll: true });
      };
      extras.after(btn);
    }

    useDate(dateLine);
  }

  return {
    card,
    sync,
    eventPage,
    category,
    useDate,
    setQty,
    limit,
    clear() { cards = []; },                          // before drawing a new list
    showBarWhen(test) { barAllowed = test; sync(); }  // e.g. only on the last booking step
  };
})();
