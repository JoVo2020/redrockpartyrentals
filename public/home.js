/**
 * home.js
 * ----------------------------------------
 * The homepage: the date box, "from" prices and the ready-made sets, all worked out from the catalog.
 */
(function () {
  // The same date box is at the top and at the bottom of the page; picking in one fills the other.
  // minEventDate comes from book-now-component.js (set MIN_EVENT_DATE there)
  const pickers = flatpickr('#heroDate, #ctaDate', {
    disableMobile: true, dateFormat: 'm/d/Y', minDate: minEventDate,
    onChange: ([day]) => pickers.forEach(p => p.setDate(day, false))
  });
  // A date chosen earlier is still theirs
  const saved = JSON.parse(localStorage.getItem('rrpr_event_date') || 'null');
  if (saved) pickers.forEach(p => p.setDate(new Date(`${saved}T00:00`), false));

  // "07/04/2027" in the box -> "2027-07-04"
  function chosenDate() {
    const [month, day, year] = document.getElementById('heroDate').value.split('/');
    return year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : null;
  }

  function goToBook(extra = {}) {
    const date = chosenDate();
    const params = new URLSearchParams({ ...(date && { date }), ...extra });
    window.location.href = '/book' + (params.toString() ? `?${params}` : '');
  }

  ['heroBookBtn', 'ctaBookBtn'].forEach(id => {
    document.getElementById(id).addEventListener('click', () => goToBook());
  });

  const IN_GROUP = {
    seating: i => i.category === 'Tables And Chairs',
    tables:  i => i.category === 'Tables And Chairs' && !RR.isChair(i),
    chairs:  i => i.category === 'Tables And Chairs' && RR.isChair(i),
    covers:  i => i.category === 'Table Covers',
    games:   i => i.category === 'Games',
    letters: i => i.category === 'Marquee Letters',
    heater:  i => i.id === RR.ID.heater
  };

  // The lowest price of a group, as in "From $1.50 each"
  function drawPrices() {
    const items = RR.catalog().filter(i => !i.hidden);
    document.querySelectorAll('[data-low]').forEach(el => {
      const prices = items.filter(IN_GROUP[el.dataset.low]).map(i => i.price);
      if (prices.length) el.textContent = RR.money(Math.min(...prices));
    });
  }

  function drawSets() {
    document.getElementById('homeSets').replaceChildren(...RR.SETS.map(set => {
      const { parts, price } = RR.setStatus(set);
      const li = RR.el('li');
      const img = RR.el('img');
      img.src = `/images/spots/${set.photo}.webp`;
      img.alt = '';
      img.loading = 'lazy';
      img.width = 1000;
      img.height = 700;

      const text = RR.el('div');
      const lines = RR.el('ul');
      lines.append(...parts.map(p => {
        const line = RR.el('li');
        line.append(RR.el('span', '', `${p.qty} × ${p.name}`), RR.el('b', '', RR.money((p.item?.price || 0) * p.qty)));
        return line;
      }));
      const go = RR.el('button', 'btn', `Start with this, ${RR.money(price)}`);
      go.type = 'button';
      go.setAttribute('aria-label', `Start with ${set.name}, ${RR.money(price)}`);
      go.onclick = () => goToBook({ set: set.id });
      text.append(RR.el('h3', '', set.name), lines, go);
      li.append(img, text);
      return li;
    }));
  }

  // One more tile after the sets, for everyone who wants something else
  function drawOwnTile() {
    const li = RR.el('li', 'own');
    const go = RR.el('a', '', 'Choose every item yourself →');
    go.href = '/book';
    li.append(RR.el('h3', '', 'Build Your Own'), RR.el('p', '', 'Pick your date, then add exactly what you need.'), go);
    document.getElementById('homeSets').append(li);
  }

  drawPrices();
  drawSets();
  drawOwnTile();
})();
