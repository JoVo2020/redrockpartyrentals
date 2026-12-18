/* cart-v2.js: the calm cart. The booking itself lives in cart-sheet.js. */
(function () {
  const { day, hours, money } = CartSheet.show;

  document.body.insertAdjacentHTML("beforeend", `
    <div id="cart2" hidden>
      <div class="c2-shade" data-close></div>
      <section class="c2-panel" data-panel role="dialog" aria-modal="true" aria-labelledby="c2Title" tabindex="-1">
        <header class="c2-head" id="c2Head">
          <button type="button" class="c2-back" id="c2Back" hidden>‹ Cart</button>
          <h2 id="c2Title">Your cart</h2>
          <button type="button" class="c2-x" data-close aria-label="Close">×</button>
        </header>

        <div class="c2-body" id="c2Cart">
          <button type="button" class="c2-when" id="c2When"><span><strong></strong><small></small></span><span class="c2-link"></span></button>
          <p class="c2-news" id="c2News" role="status" hidden></p>
          <div id="c2Rows"></div>
          <p class="c2-undo" id="c2Undo" hidden><span></span><button type="button">Put it back</button></p>
          <p class="c2-empty" id="c2Empty" hidden>Your cart is empty.</p>
        </div>

        <div class="c2-body" id="c2Dates" hidden>
          <button type="button" class="c2-when c2-picked" id="c2Picked" hidden><span><small>Your event</small><strong></strong></span><span class="c2-link">Change</span></button>
          <div id="c2Calendar"><input id="dateStart2" aria-label="Event date"></div>
          <p class="c2-news" id="c2Problem" role="alert" hidden></p>
          <div class="c2-times" id="c2Times" hidden>
            <button type="button" class="c2-when c2-picked" id="c2DropRow" aria-controls="c2Drop"><span><small>We drop off</small><strong></strong><em></em></span><span class="c2-link">Change</span></button>
            <div class="c2-choices" id="c2Drop" hidden></div>
            <button type="button" class="c2-when c2-picked" id="c2PickRow" aria-controls="c2Pick"><span><small>We pick up</small><strong></strong><em></em></span><span class="c2-link">Change</span></button>
            <div class="c2-choices" id="c2Pick" hidden></div>
          </div>
        </div>

        <footer class="c2-foot">
          <p id="c2Sum"></p>
          <div class="c2-btns"><button type="button" class="c2-keep" id="c2Keep" hidden>Keep browsing</button><button type="button" class="c2-go" id="c2Go"></button></div>
        </footer>
      </section>
    </div>`);

  const $ = id => document.getElementById(id);
  let dates = false;    // the date and times are showing instead of the items
  let calendar = false; // the calendar is showing even though there is a date
  let part = "";        // whose choices are open: "", "dropoff" or "pickup"

  const sheet = CartSheet.sheet($("cart2"), { drag: [$("c2Head")], onOpen: () => view(false) });
  CartSheet.calendar($("dateStart2"));
  const choice = c => `${day(c.date, { weekday: "long", month: "long", day: "numeric" })}<span>${hours(c.window)}</span>`;
  CartSheet.timeButtons($("c2Drop"), "dropoff", choice);
  CartSheet.timeButtons($("c2Pick"), "pickup", choice);

  const rows = CartSheet.rows($("c2Rows"), item => {
    const el = document.createElement("div");
    el.className = "c2-row";
    el.innerHTML = `<img alt=""><div><b></b><span></span><button type="button" class="c2-remove" data-drop>Remove</button></div>
      <div class="c2-qty cart-qty-plain">
        <button type="button" data-less aria-label="One less">−</button>
        <input type="number" inputmode="numeric" min="0" class="cart-qty-input" aria-label="Quantity">
        <button type="button" data-more aria-label="One more">+</button>
      </div>`;
    el.querySelector("img").src = item.image;
    el.querySelector("b").textContent = item.name;
    return el;
  }, (el, item, { note }) => {
    const line = el.querySelector("span");
    line.classList.toggle("is-note", !!note);
    line.textContent = note || (item.qty > 1 ? `${money(item.price)} each · ${money(item.price * item.qty)}` : money(item.price));
  });

  function view(showDates) {
    dates = showDates;
    calendar = false;
    part = "";
    draw(CartSheet.booking());
    (dates ? $("c2Dates") : $("c2Cart")).scrollTop = 0;
  }
  $("c2When").onclick = () => view(true);
  $("c2Back").onclick = () => view(false);
  $("c2Picked").onclick = () => { calendar = true; part = ""; draw(CartSheet.booking()); };
  const toggle = p => () => { part = part === p ? "" : p; draw(CartSheet.booking()); };
  $("c2DropRow").onclick = toggle("dropoff");
  $("c2PickRow").onclick = toggle("pickup");
  // After a tap on plus or minus, a soft gray fill shows that the number can be typed, then fades
  const HINT_MS = 2000;
  let hinted = null, hintTimer = null;
  $("c2Rows").addEventListener("click", e => {
    const button = e.target.closest(".c2-qty button");
    if (!button) return;
    const input = button.parentNode.querySelector("input");
    if (hinted && hinted !== input) hinted.classList.remove("is-hinting");
    clearTimeout(hintTimer);
    hinted = input;
    input.classList.add("is-hinting");
    hintTimer = setTimeout(() => input.classList.remove("is-hinting"), HINT_MS);
  });

  $("c2Undo").querySelector("button").onclick = () => rows.putBack();
  $("c2Keep").onclick = () => sheet.hide();
  $("c2Go").onclick = () => {
    const b = CartSheet.booking();
    if (dates) return view(false);
    if (!b.count) return sheet.hide();
    if (!b.date || !b.dropoff || !b.pickup) return view(true);
    goToCheckout();
  };

  let seen = null, times = "";
  function draw(b) {
    const long = b.date && day(CartSheet.show.fromIso(b.date), { weekday: "long", month: "long", day: "numeric" });
    const short = { weekday: "short", month: "short", day: "numeric" };
    const set = b.date && b.dropoff && b.pickup;

    $("c2Title").textContent = dates ? "Date and times" : "Your cart";
    $("c2Back").hidden = !dates;
    $("c2Cart").hidden = dates;
    $("c2Dates").hidden = !dates;

    const when = $("c2When");
    when.querySelector("strong").textContent = long || "When is your event?";
    when.querySelector("small").innerHTML = set
      ? `Dropoff ${day(b.dropoff.date, short)}, ${hours(b.dropoff.window)}<br>Pickup ${day(b.pickup.date, short)}, ${hours(b.pickup.window)}`
      : b.busy ? "Finding delivery times…" : b.date ? "Choose dropoff and pickup times" : "Pick a date to see what’s available";
    when.querySelector(".c2-link").textContent = long ? "Change" : "Choose";

    $("c2News").hidden = !b.news;
    $("c2News").textContent = b.news;
    $("c2Problem").hidden = !b.problem;
    $("c2Problem").textContent = b.problem;
    // The calendar folds away once a date is picked, so its times show right there
    if (b.date !== seen) calendar = false;
    seen = b.date;
    const fold = !!b.date && !calendar && !b.problem;
    $("c2Calendar").hidden = fold;
    $("c2Picked").hidden = !fold;
    $("c2Picked").querySelector("strong").textContent = long || "";
    $("c2Times").hidden = !set || !fold;
    // Each line shows what is chosen; its choices open only when asked for, and close once one is picked
    const now = set ? b.dropoff.date + b.dropoff.window + b.pickup.date + b.pickup.window : "";
    if (now !== times) part = "";
    times = now;
    const full = { weekday: "long", month: "long", day: "numeric" };
    [["dropoff", "c2DropRow", "c2Drop"], ["pickup", "c2PickRow", "c2Pick"]].forEach(([kind, row, list]) => {
      const open = part === kind;
      $(row).setAttribute("aria-expanded", open);
      $(row).querySelector("strong").textContent = set ? day(b[kind].date, full) : "";
      $(row).querySelector("em").textContent = set ? hours(b[kind].window) : "";
      $(row).querySelector(".c2-link").textContent = open ? "Close" : "Change";
      $(list).hidden = !open;
    });
    $("c2Empty").hidden = b.count > 0;

    const removed = rows.removed();
    $("c2Undo").hidden = !removed;
    if (removed) $("c2Undo").querySelector("span").textContent = `${removed.name} removed`;

    const sum = $("c2Sum"), go = $("c2Go");
    $("c2Keep").hidden = dates || !b.count; // with items showing: keep browsing, or go on
    if (dates) {
      sum.innerHTML = b.busy ? `<small>${b.busy === "times" ? "Finding our delivery times…" : "Checking what’s available that day…"}</small>` : !long ? `<small>Pick your event date</small>` : "";
      go.textContent = "Done";
      go.disabled = !set || !!b.busy;
    } else {
      sum.innerHTML = !b.count ? "" : b.gone.length ? `<small>Remove what’s not available to continue</small>` : `<span class="c2-line"><span>Subtotal</span><span>${money(b.subtotal)}</span></span><span class="c2-line"><span>Delivery and pickup</span><span>${money(b.delivery)}</span></span><span class="c2-line c2-total"><span>Total</span><span>${money(b.total)}</span></span>`;
      go.textContent = !b.count ? "Keep browsing" : b.busy ? "Checking…" : !set ? "Choose your date" : "Checkout";
      go.disabled = !!b.count && (!!b.busy || (!!set && !CartSheet.ready(b)));
    }
  }
  CartSheet.onChange(draw);
  CartSheet.start();

  /* ---------- Add To Cart: the item's picture travels to the cart ---------- */
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const showing = el => el.getClientRects().length > 0;
  document.addEventListener("click", e => {
    const add = e.target.closest(".ea-item .rr-btn-addToCart, .v2-item .rr-btn-addToCart");
    if (!add || still.matches) return;
    const img = add.closest(".ea-item, .v2-item").querySelector("img");
    // once the page has added it, so the bar is there: to its "3 items"; without a bar, the cart icon
    requestAnimationFrame(() => {
      const to = [".ea-bar p", ".v2-bar p", ".cart-toggle-mobile", ".cart-toggle"].map(q => document.querySelector(q)).find(el => el && showing(el));
      if (!to || !img.isConnected) return;
      const a = img.getBoundingClientRect(), z = to.getBoundingClientRect();
      const size = Math.min(a.width, a.height), end = 34;
      const fly = new Image();
      fly.alt = "";
      fly.src = img.currentSrc || img.src;
      fly.className = "c2-fly";
      fly.style.cssText = `left:${a.left + (a.width - size) / 2}px;top:${a.top + (a.height - size) / 2}px;width:${size}px;height:${size}px;object-fit:${img.classList.contains("is-scene") ? "cover" : "contain"}`;
      document.body.append(fly);
      const count = to.tagName === "P"; // lands on the number at the start of the line
      const dx = (count ? z.left + Math.min(26, z.width / 2) : z.left + z.width / 2) - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2);
      fly.animate([
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx * .5}px, ${dy * .35 - 40}px) scale(.6)`, opacity: 1, offset: .5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${end / size})`, opacity: .85 }
      ], { duration: 650, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => {
        fly.remove();
        to.style.transformOrigin = count ? "13px 50%" : "";
        to.animate([{ transform: "none" }, { transform: `scale(${count ? 1.12 : 1.08})` }, { transform: "none" }], { duration: 340, easing: "ease-out" });
      };
    });
  }, true);
})();
