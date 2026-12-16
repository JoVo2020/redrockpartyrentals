/**
 * inventory-grid.js
 * ----------------------------------------
 * The open item list on /book and /rentals: ready-made sets, then every item in groups, with
 * + and - buttons. Uses AvailabilityService for prices and stock; no direct API calls.
 *
 * /book shows it after a date and times are chosen. /rentals shows it right away and switches to
 * the prices and stock for the customer's dates when there are some.
 */

const params = new URLSearchParams(window.location.search);
window.categoryParam = params.get('category');

// photo is a file name in /images/spots/
const GROUPS = [
  { id: 'tables',  title: 'Tables',          photo: 'band-tables',  match: i => i.category === 'Tables And Chairs' && !RR.isChair(i) },
  { id: 'chairs',  title: 'Chairs',          photo: 'band-chairs',  match: i => i.category === 'Tables And Chairs' && RR.isChair(i) },
  { id: 'linens',  title: 'Linens',          photo: 'band-linens',  match: i => ['Table Covers', 'Table Runners', 'Chair Covers'].includes(i.category) },
  { id: 'games',   title: 'Games',           photo: 'band-games',   match: i => i.category === 'Games' },
  { id: 'letters', title: 'Marquee letters', photo: 'band-letters', match: i => i.category === 'Marquee Letters' },
  { id: 'extras',  title: 'Party extras',    photo: 'band-extras',  match: i => i.category === 'Other' }
];
const LINEN_ORDER = ['Table Covers', 'Table Runners', 'Chair Covers'];

// The cloth suggestion sits right under the table it is for
const CLOTH_AFTER = {
  [RR.ID.table6]: 'six', [RR.ID.table8]: 'eight', [RR.ID.tableRound]: 'round', [RR.ID.tableCocktail]: 'cocktail'
};

function renderInventory() {
  const list = document.getElementById('itemList');
  const chips = document.getElementById('groupLinks');
  // Alternate sizes are left out, unless one is already in the order
  const items = RR.catalog().filter(i =>
    (!i.hidden || cartQty(i.id) > 0) &&
    (!window.categoryParam || window.categoryParam === 'Everything' || i.category === window.categoryParam));

  const links = [];
  const sections = [];

  if (!window.categoryParam) {
    const strip = RR.el('section', 'sets-strip');
    strip.id = 'sets';
    strip.append(RR.el('h2', '', 'Ready-made sets'),
      RR.el('p', 'sets-note', 'Same prices as one by one. Change anything after.'));
    const ul = RR.el('ul');
    ul.append(...RR.SETS.map(RR.setCard));
    strip.append(ul);
    sections.push(strip);
    links.push(['sets', 'Sets']);
  }

  GROUPS.forEach(group => {
    const own = items.filter(group.match);
    if (!own.length) return;
    if (group.id === 'linens') {
      own.sort((a, b) => LINEN_ORDER.indexOf(a.category) - LINEN_ORDER.indexOf(b.category));
    }
    const section = RR.el('section', 'group');
    section.id = group.id;

    const band = RR.el('div', 'band');
    const img = RR.el('img');
    img.src = `/images/spots/${group.photo}.webp`;
    img.alt = '';
    img.loading = 'lazy';
    band.append(img, RR.el('h2', '', group.title));

    const ul = RR.el('ul', 'rows');
    own.forEach(item => {
      ul.append(RR.row(item));
      if (CLOTH_AFTER[item.id]) ul.append(RR.clothLine(CLOTH_AFTER[item.id]));
    });
    section.append(band, ul);
    sections.push(section);
    links.push([group.id, group.title]);
  });

  list.replaceChildren(...sections);
  document.querySelectorAll('[data-group-links]').forEach(nav => {
    nav.replaceChildren(...links.map(([id, title]) => {
      const a = RR.el('a', '', title);
      a.href = `#${id}`;
      return a;
    }));
  });
  if (chips) chips.hidden = links.length < 2;
  RR.sync();
}

async function loadInventory() {
  const loading = document.getElementById('inventoryLoading');
  const section = document.getElementById('inventorySection');
  const dates = AvailabilityService.getRentalDates();
  const needsDates = document.body.dataset.list === 'book';

  if (!dates && needsDates) return;

  if (dates && !AvailabilityService.isCacheValid(dates.start, dates.end)) {
    loading.hidden = false;
    loading.textContent = 'Checking what’s available for your dates…';
    section.hidden = true;
    try {
      await AvailabilityService.ensureAvailability();
    } catch (err) {
      console.error(err);
      loading.textContent = 'We could not check your dates just now. ';
      const again = RR.el('button', 'link', 'Try again');
      again.type = 'button';
      again.onclick = loadInventory;
      loading.append(again);
      return;
    }
  }

  renderInventory();
  loading.hidden = true;
  section.hidden = false;
  RR.takeSetFromUrl();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.body.dataset.list === 'rentals') loadInventory();
});
