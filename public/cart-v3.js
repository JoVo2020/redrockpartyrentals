/* cart-v3.js: the cart as your party. The booking itself lives in cart-sheet.js. */
(function () {
  const { day, hours, money, fromIso, toIso } = CartSheet.show;
  const icon = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const TRUCK = icon(`<path d="M2 6h11v10H2z"/><path d="M13 9.500h4.500L21.500 13v3H13"/><circle cx="6.500" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>`);
  const RETURN = icon(`<path d="M22 6H11v10h11z"/><path d="M11 9.500H6.500L2.500 13v3H11"/><circle cx="17.500" cy="17.500" r="1.800"/><circle cx="7" cy="17.500" r="1.800"/>`);
  const GLASS = icon(`<path d="M6 4c0 5 2.200 8 6 8s6-3 6-8z"/><path d="M12 12v8M8.500 20h7"/><path d="M6.300 7h11.400"/>`);
  const UP = icon(`<path d="M5 15l7-7 7 7"/>`);

  document.body.insertAdjacentHTML("beforeend", `
    <button type="button" class="c3-dock" id="c3Dock" aria-haspopup="dialog">
      <span class="c3-stack" id="c3Stack"></span>
      <span class="c3-dock-text"><b></b><span></span></span>
      <span class="c3-dock-up">${UP}</span>
    </button>

    <div id="cart3" hidden>
      <div class="c3-shade" data-close></div>
      <section class="c3-panel" data-panel role="dialog" aria-modal="true" aria-labelledby="c3Date" tabindex="-1">
        <button type="button" class="c3-x" data-close aria-label="Close">×</button>
        <div class="c3-grab" id="c3Grab"></div>
        <div class="c3-scroll" id="c3Scroll">
          <div class="c3-hero" id="c3Hero">
            <h2 class="c3-date" id="c3Date"></h2>
            <button type="button" class="c3-change" id="c3Change">Change the date</button>

            <div id="c3Pick" hidden>
              <div class="c3-quick" id="c3Quick" role="group" aria-label="Coming weekends"></div>
              <button type="button" class="c3-change" id="c3Other" aria-expanded="false">Pick another day</button>
              <div class="c3-cal" id="c3Cal" hidden><input id="dateStart2" aria-label="Event date"></div>
            </div>

            <div id="c3When" hidden>
              <div class="c3-route" id="c3Route">
                <button type="button" class="c3-stop" data-part="dropoff" aria-expanded="false"><i>${TRUCK}</i>We drop off<b></b><small></small><u>Change</u></button>
                <button type="button" class="c3-stop" data-part="date" aria-expanded="false"><i>${GLASS}</i>Your party<b></b><small></small><u>Change</u></button>
                <button type="button" class="c3-stop" data-part="pickup" aria-expanded="false"><i>${RETURN}</i>We pick up<b></b><small></small><u>Change</u></button>
                <span class="c3-truck">${TRUCK}</span>
              </div>
              <div class="c3-times" id="c3Drop" hidden><p>When should we drop everything off?</p><div class="c3-choices"></div></div>
              <div class="c3-times" id="c3Back" hidden><p>When should we come back for it?</p><div class="c3-choices"></div></div>
            </div>
            <p class="c3-say" id="c3Say" role="status" hidden></p>
          </div>

          <div class="c3-paper">
            <h3>Coming to your party</h3>
            <div id="c3Rows"></div>
            <p class="c3-undo" id="c3Undo" hidden><span></span><button type="button">Put it back</button></p>
            <p class="c3-empty" id="c3Empty" hidden>Nothing yet. Add tables, chairs, games or anything else, and it shows up here.</p>
          </div>
        </div>
        <footer class="c3-foot">
          <p id="c3Sums"></p>
          <button type="button" class="c3-go" id="c3Go"></button>
        </footer>
      </section>
    </div>`);

  const $ = id => document.getElementById(id);
  const dock = $("c3Dock");
  if (window.EasyAdd) EasyAdd.showBarWhen(() => false); // the dock takes the bar's place
  document.body.classList.add("has-dock");

  let part = "";       // what is open in the top: "", "date", "dropoff" or "pickup"
  let full = false;    // the whole calendar is showing
  const open = p => { part = part === p ? "" : p; full = false; draw(CartSheet.booking()); };

  const sheet = CartSheet.sheet($("cart3"), {
    drag: [$("c3Grab")],
    onOpen: () => { part = ""; full = false; $("c3Scroll").scrollTop = 0; quick(); draw(CartSheet.booking()); drive(); }
  });

  /* ---------- The dock ---------- */
  let from = null, pulled = false;
  dock.addEventListener("pointerdown", e => { from = e.clientY; pulled = false; });
  dock.addEventListener("pointermove", e => {
    if (from === null) return;
    const up = Math.min(0, e.clientY - from);
    dock.style.transform = `translateY(${Math.max(-24, up / 2)}px)`;
    if (up < -36) { pulled = true; from = null; dock.style.transform = ""; sheet.show(); }
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(t => dock.addEventListener(t, () => { from = null; dock.style.transform = ""; }));
  dock.addEventListener("click", () => { if (!pulled) sheet.show(); pulled = false; });

  // Adding something sends its picture to the dock
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  document.addEventListener("click", e => {
    const add = e.target.closest(".ea-item .rr-btn-addToCart, .v2-item .rr-btn-addToCart");
    if (!add || still.matches) return;
    const img = add.closest(".ea-item, .v2-item").querySelector("img");
    const a = img.getBoundingClientRect(), z = $("c3Stack").getBoundingClientRect();
    const fly = img.cloneNode();
    fly.className = "c3-fly";
    const size = Math.min(a.width, a.height);
    fly.style.cssText = `left:${a.left + (a.width - size) / 2}px;top:${a.top}px;width:${size}px;height:${size}px`;
    document.body.append(fly);
    const dx = z.left + 24 - (a.left + a.width / 2), dy = z.top + 22 - (a.top + size / 2);
    fly.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx * .5}px, ${dy * .35 - 40}px) scale(.6)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${42 / size})`, opacity: .9 }
    ], { duration: 620, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => { fly.remove(); bump(); };
  }, true);
  function bump() {
    dock.classList.remove("is-bump");
    dock.offsetWidth;
    dock.classList.add("is-bump");
  }

  /* ---------- Dates ---------- */
  const picker = CartSheet.calendar($("dateStart2"));

  // The next Fridays, Saturdays and Sundays we can still deliver
  function quick() {
    const box = $("c3Quick"), now = CartSheet.booking().date;
    const first = new Date(picker.config.minDate || Date.now());
    first.setHours(0, 0, 0, 0);
    const days = [];
    for (let i = 0; days.length < 9 && i < 40; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
      if ([5, 6, 0].includes(d.getDay())) days.push(d);
    }
    box.replaceChildren(...days.map(d => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = `${day(d, { weekday: "long" })}<b>${d.getDate()}</b>${day(d, { month: "long" })}`;
      btn.setAttribute("aria-pressed", toIso(d) === now);
      btn.onclick = () => CartSheet.chooseDate(toIso(d));
      return btn;
    }));
  }

  function drive() {
    const route = $("c3Route");
    route.classList.remove("is-driving");
    route.offsetWidth;
    route.classList.add("is-driving");
  }

  $("c3Change").onclick = () => open("date");
  $("c3Other").onclick = () => { full = !full; draw(CartSheet.booking()); };
  document.querySelectorAll("#cart3 .c3-stop").forEach(b => { b.onclick = () => open(b.dataset.part); });
  const choice = c => `<span>${day(c.date, { weekday: "long", month: "short", day: "numeric" })}</span><span>${hours(c.window)}</span>`;
  CartSheet.timeButtons($("c3Drop").querySelector(".c3-choices"), "dropoff", choice);
  CartSheet.timeButtons($("c3Back").querySelector(".c3-choices"), "pickup", choice);

  /* ---------- Items ---------- */
  const isScene = src => !/round-table-cloth/.test(src) && /cloth|tablecover|cocktail-table-cover|tablerunner|chair-cover|chair-sash|beer-pong|tetris|StandingCooler|Marquee|fan/i.test(src);
  const rows = CartSheet.rows($("c3Rows"), item => {
    const el = document.createElement("div");
    el.className = "c3-row";
    el.innerHTML = `<img alt=""><div class="c3-name"></div><div class="c3-sum"></div>
      <div class="c3-qty">
        <button type="button" data-less aria-label="One less"><span>−</span></button>
        <input type="number" inputmode="numeric" min="0" class="cart-qty-input" aria-label="Quantity">
        <button type="button" data-more aria-label="One more"><span>+</span></button>
      </div>
      <button type="button" class="c3-drop" data-drop>Remove</button>
      <div class="c3-note"></div>`;
    const img = el.querySelector("img");
    img.src = item.image;
    img.classList.toggle("is-scene", isScene(item.image));
    el.querySelector(".c3-name").textContent = item.name;
    return el;
  }, (el, item, { note }) => {
    el.querySelector(".c3-sum").textContent = money(item.price * item.qty);
    const line = el.querySelector(".c3-note");
    line.classList.toggle("is-note", !!note);
    line.textContent = note || `${money(item.price)} each`;
  });
  $("c3Undo").querySelector("button").onclick = () => rows.putBack();

  $("c3Go").onclick = () => {
    const b = CartSheet.booking();
    if (!b.date || !b.dropoff || !b.pickup) { part = "date"; full = true; draw(b); $("c3Scroll").scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (!b.count) return document.querySelector(".ea-item, .v2-item") ? sheet.hide() : void (location.href = "/rentals");
    goToCheckout();
  };

  // For the pages: open the sheet on the date, e.g. from "Pick your date"
  window.Party = {
    pickDate() { sheet.show(); part = "date"; full = false; draw(CartSheet.booking()); },
    open() { sheet.show(); }
  };

  /* ---------- Drawing ---------- */
  let seen = null, route = null;
  function draw(b) {
    const set = !!(b.date && b.dropoff && b.pickup);
    const date = b.date && fromIso(b.date);
    const short = { weekday: "short", month: "short", day: "numeric" };

    // A new date closes the picker, and the truck makes its round
    if (b.date !== seen) { if (seen !== null || b.date) { part = ""; full = false; } seen = b.date; quick(); }
    const trip = set ? b.date + b.dropoff.date + b.dropoff.window + b.pickup.date + b.pickup.window : "";
    if (route !== null && trip && trip !== route) { if (part === "dropoff" || part === "pickup") part = ""; if (sheet.isOpen()) drive(); }
    route = trip;

    $("c3Date").innerHTML = date ? `${day(date, { weekday: "long" })},<br><em>${day(date, { month: "long", day: "numeric" })}</em>` : `When’s <em>the party?</em>`;
    const picking = !date || part === "date" || (!!b.problem && !set);
    $("c3Change").hidden = true; // the middle stop of the route does this once there is a date
    $("c3Pick").hidden = !picking;
    $("c3Cal").hidden = !full;
    $("c3Other").setAttribute("aria-expanded", full);
    $("c3Other").textContent = full ? "Hide the calendar" : "Pick another day";
    $("c3When").hidden = !set;
    document.querySelectorAll("#cart3 .c3-stop").forEach(stop => {
      const p = stop.dataset.part, c = p === "date" ? null : b[p];
      stop.setAttribute("aria-expanded", part === p);
      stop.querySelector("b").textContent = c ? day(c.date, short) : date ? day(date, short) : "";
      stop.querySelector("small").textContent = c ? hours(c.window) : "";
    });
    $("c3Drop").hidden = part !== "dropoff";
    $("c3Back").hidden = part !== "pickup";

    const say = b.problem || b.news || (b.busy ? (b.busy === "times" ? "Finding our delivery times…" : "Checking what’s available that day…") : !date ? "Tap a day and we’ll show you what’s available and when we can deliver." : "");
    $("c3Say").hidden = !say;
    $("c3Say").textContent = say;

    $("c3Empty").hidden = b.count > 0;
    const removed = rows.removed();
    $("c3Undo").hidden = !removed;
    if (removed) $("c3Undo").querySelector("span").textContent = `${removed.name} removed`;

    $("c3Sums").hidden = !b.count;
    $("c3Sums").innerHTML = `<span>Subtotal ${money(b.subtotal)}</span><span>Delivery and pickup ${money(b.delivery)}</span>`;
    const go = $("c3Go");
    const word = !set && !b.busy ? "Pick your party date" : b.busy ? "One moment…" : !b.count ? "Find something to rent" : b.gone.length ? "Remove what’s unavailable" : "Checkout";
    go.classList.toggle("is-plain", word !== "Checkout");
    go.innerHTML = word === "Checkout" ? `<span>Checkout</span><span>${money(b.total)}</span>` : word;
    go.disabled = !!b.busy || (set && b.count > 0 && !CartSheet.ready(b));

    // the dock
    const pics = b.items.slice(-4).map(i => i.image);
    const stack = $("c3Stack"), key = pics.join();
    if (stack.dataset.key !== key) {
      stack.dataset.key = key;
      stack.innerHTML = pics.length ? "" : GLASS;
      pics.forEach(src => { const i = new Image(); i.alt = ""; i.src = src; stack.append(i); });
    }
    dock.querySelector("b").textContent = date ? day(date, b.count ? { weekday: "short", month: "long", day: "numeric" } : { weekday: "long", month: "long", day: "numeric" }) : "When’s the party?";
    dock.querySelector(".c3-dock-text span").textContent = b.count ? `${b.count} item${b.count === 1 ? "" : "s"} · Subtotal ${money(b.subtotal)}` : date ? "Add what you need" : "Pick a date to get started";
  }
  CartSheet.onChange(draw);
  window.addEventListener("load", () => setTimeout(quick, 1500)); // once the first possible date is known
  CartSheet.start();
})();
