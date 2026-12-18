/* d.js: small things every Design D page shares. Load last, after cart-sheet.js and cart-v3.js. */
(function () {
  const body = document.body;

  /* ---------- Menu ---------- */
  const toggle = document.getElementById("menu-toggle"), links = document.getElementById("nav-links");
  if (toggle && links) {
    const sync = () => {
      const open = links.classList.contains("open");
      body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", open);
      toggle.setAttribute("aria-label", open ? "Close menu" : "Menu");
    };
    toggle.addEventListener("click", () => setTimeout(sync));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && links.classList.contains("open")) toggle.click(); });
    const here = location.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
    links.querySelectorAll("a").forEach(a => {
      const to = a.getAttribute("href");
      if (to === here || (to === "/rentals" && here.startsWith("/rentals/"))) a.setAttribute("aria-current", "page");
    });
  }

  /* ---------- The date, one tap away on every page that lists items ---------- */
  const line = document.getElementById("dateLine") || document.getElementById("v2Date");
  if (line && window.CartSheet) {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "d-when";
    pill.id = "dWhen";
    line.after(pill);
    line.style.display = "none"; // easy-add.js still writes to it; this says the same, and can be tapped
    pill.onclick = () => window.Party && Party.pickDate();
    const { day, fromIso } = CartSheet.show;
    const show = b => {
      const set = !!(b.date && b.dropoff && b.pickup);
      pill.classList.toggle("is-set", set);
      pill.innerHTML = b.date
        ? `<span>${b.busy ? "Checking" : "Available"} ${day(fromIso(b.date), { weekday: "long", month: "long", day: "numeric" })}</span><u>Change</u>`
        : `<span>See what’s available</span><u>Pick a date</u>`;
    };
    CartSheet.onChange(show);
    show(CartSheet.booking());
  }

  /* ---------- Things arrive gently ---------- */
  const seen = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("is-in");
    seen.unobserve(e.target);
  }), { threshold: 0.15 });
  document.querySelectorAll(".d-in, .h-stops").forEach(el => seen.observe(el));

  /* ---------- Home: the dock waits while the first screen asks the same question ---------- */
  const hero = document.querySelector(".h-hero");
  if (hero && window.CartSheet) {
    let inView = true, empty = true;
    const set = () => body.classList.toggle("dock-away", inView && empty);
    new IntersectionObserver(([e]) => { inView = e.isIntersecting && e.intersectionRatio > 0.35; set(); }, { threshold: [0, 0.35, 0.6] }).observe(hero);
    CartSheet.onChange(b => { empty = !b.count; set(); });
    set();
  }
})();
