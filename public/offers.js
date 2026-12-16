/**
 * offers.js
 * ----------------------------------------
 * Everything the pages share for showing and suggesting items:
 *   - RR.catalog()      every item, with the price and stock for the chosen dates
 *   - RR.row(), RR.stepper()   an item line with its + and - buttons
 *   - SETS              the ready-made sets (edit them here)
 *   - table cloth suggestions and the "Anything else?" ideas
 *
 * Names, prices and stock come from AvailabilityService once dates are chosen, and from
 * product_data.js before that. No price is written in this file: sets are added up.
 */
window.RR = (function () {

  /* --------------------
     Items that sets and suggestions refer to
  -------------------- */
  const ID = {
    table6:       '7069036000000622084',
    table8:       '7069036000003301002',
    tableRound:   '7069036000002302022',
    tableFarm:    '7069036000003415005',
    tableCocktail:'7069036000001145028',
    chairFolding: '7069036000000633191',
    chairGarden:  '7069036000002646007',
    clothWhite:   '7069036000001145033',
    clothXL:      '7069036000003851009',
    clothRound:   '7069036000002795004',
    coverDraped:  '7069036000002417003',
    connect4:     '7069036000000633662',
    cornHole:     '7069036000001145063',
    heater:       '7069036000003400028',
    mistFan:      '7069036000002646003'
  };

  /* --------------------
     Ready-made sets. photo is a file name in /images/spots/
  -------------------- */
  const SETS = [
    { id: 'party-24', name: 'Party for 24', photo: 'set-party-24',
      items: [[ID.table6, 3], [ID.chairFolding, 24]] },
    { id: 'party-40', name: 'Party for 40', photo: 'set-party-40',
      items: [[ID.table6, 5], [ID.chairFolding, 40]] },
    { id: 'garden-dinner-32', name: 'Garden dinner for 32', photo: 'set-garden-dinner',
      items: [[ID.tableRound, 4], [ID.clothRound, 4], [ID.chairGarden, 32]] },
    { id: 'cocktail-party', name: 'Cocktail party', photo: 'set-cocktail-party',
      items: [[ID.tableCocktail, 4], [ID.coverDraped, 4]] },
    { id: 'game-night', name: 'Game night', photo: 'set-game-night',
      items: [[ID.connect4, 1], [ID.cornHole, 1]] }
  ];

  // Every cloth that fits each kind of table, so a customer who already has one isn't asked again
  const FITS = {
    rect:     [ID.clothWhite, '7069036000001905019', '7069036000001905024', '7069036000002302007', '7069036000001145038'],
    round:    [ID.clothRound, '7069036000002795006', '7069036000002795008', '7069036000002795010'],
    cocktail: [ID.coverDraped, '7069036000001145043', '7069036000001467015', '7069036000002417001']
  };

  const SEATS = { [ID.table6]: 8, [ID.table8]: 10, [ID.tableRound]: 8, [ID.tableFarm]: 8 };

  // A few words under the name. Items without one simply show none.
  const NOTES = {
    [ID.table6]: 'Seats up to 8',
    [ID.table8]: 'Seats up to 10',
    [ID.tableRound]: 'Seats up to 8',
    [ID.tableFarm]: 'Chestnut finish, seats up to 8',
    [ID.tableCocktail]: 'Black, bar height',
    [ID.chairFolding]: 'White plastic',
    [ID.chairGarden]: 'White resin with cushion',
    '7069036000003415009': 'Ivory cushion',
    [ID.clothWhite]: '70 x 120 in',
    '7069036000001905019': '70 x 120 in',
    '7069036000001905024': '70 x 120 in',
    '7069036000002302007': '70 x 120 in',
    [ID.clothXL]: '96 x 156 in',
    '7069036000001145038': 'For 6ft tables',
    [ID.clothRound]: 'Fits 60in round',
    '7069036000002795006': 'Fits 60in round',
    '7069036000002795008': 'Fits 60in round',
    '7069036000002795010': 'Fits 60in round',
    '7069036000001145043': 'For cocktail tables',
    '7069036000001467015': 'For cocktail tables',
    '7069036000002417001': 'For cocktail tables',
    [ID.coverDraped]: 'For cocktail tables',
    [ID.connect4]: '4ft tall',
    '7069036000001145068': 'Stacks over 5ft high',
    '7069036000003140007': '96 pieces',
    [ID.heater]: 'Up to 15ft of heat range',
    '7069036000004065002': 'Propane tank included',
    '7069036000004065004': 'Propane tank included',
    [ID.mistFan]: 'Battery powered',
    '7069036000001145058': 'Coca-Cola branded',
    '7069036000001340001': 'Supplies included',
    '7069036000003140001': 'Rechargeable, wireless mic',
    '7069036000003415003': 'Plugs in, wireless mic'
  };

  /* --------------------
     Catalog
  -------------------- */
  const money = n => shortMoney(Number(n));

  // Our own pictures load from whichever address the page is on
  const picture = url => String(url || '').replace(/^https:\/\/(www\.)?redrockpartyrentals\.com\//, '/');

  const known = id => (window.PRODUCT_DATA || []).find(p => String(p.Product_ID) === String(id));

  // True when prices and stock below are the ones for the customer's dates
  const isLive = () => !!AvailabilityService.getRentalDates() && hasAvailabilityData();

  function fromService(i) {
    return { id: String(i.product_id), name: String(i.name ?? ''), price: Number(i.price), image: i.image,
      category: i.category, stock: Number(i.available_qty) || 0, hidden: !!known(i.product_id)?.HideFromListings };
  }

  function fromFile(p) {
    return { id: String(p.Product_ID), name: p['Item Name'], price: Number(p['Rental Price']), image: p.Image,
      category: p.Category, stock: Number(p['Quantity Available']) || 0, hidden: !!p.HideFromListings };
  }

  function catalog() {
    if (isLive()) {
      const state = JSON.parse(localStorage.getItem('rrpr_availability_state'));
      return Object.values(state.availability).map(fromService);
    }
    return (window.PRODUCT_DATA || []).map(fromFile);
  }

  // One product_data.js entry, with the live name, price and stock when dates are chosen
  const fromEntry = p => find(p.Product_ID) || { ...fromFile(p), stock: 0 };

  const find = id => catalog().find(i => i.id === String(id)) || null;

  // The shape the cart, checkout and purchase tracking read
  const toCartItem = i => ({ id: i.id, product_id: i.id, name: i.name, price: i.price, image: i.image, availableQty: i.stock });

  const isChair = i => known(i.id)?.category_tags?.includes('tac-cat-chairs') || /chair|stool|bench/i.test(i.name);

  /* --------------------
     Item lines
  -------------------- */
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // "- 5 +" for one item. Shows only a + until there is one in the order; the number can be typed.
  function stepper(item) {
    const box = el('div', 'step');
    box.dataset.step = item.id;

    const minus = el('button', 'm', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', `Remove one ${item.name}`);

    const input = el('input', 'q');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '0';
    input.setAttribute('aria-label', `How many ${item.name}`);

    const plus = el('button', 'p', '+');
    plus.type = 'button';
    plus.setAttribute('aria-label', `Add ${item.name}`);

    const change = qty => setCartQty(toCartItem(find(item.id) || item), qty);
    plus.onclick = () => change(cartQty(item.id) + 1);
    minus.onclick = () => {
      if (change(cartQty(item.id) - 1) === 0) plus.focus();
    };
    input.onfocus = () => input.select();
    input.onchange = () => { if (input.value === '') syncStepper(box); else change(input.value); };
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };

    box.append(minus, input, plus);
    syncStepper(box);
    return box;
  }

  function syncStepper(box) {
    const qty = cartQty(box.dataset.step);
    const input = box.querySelector('input');
    input.value = qty;
    input.style.width = `${Math.max(2, String(qty).length) + 1}ch`;
    box.classList.toggle('on', qty > 0);
  }

  // One line of the list: picture, name, a few words, price, + and -
  function row(item, { tag = 'li', order = false } = {}) {
    const line = el(tag, 'row');
    line.dataset.item = item.id;
    const href = `/product?id=${encodeURIComponent(item.id)}`;

    const pic = el('a', 'row-pic');
    pic.href = href;
    pic.tabIndex = -1;
    pic.setAttribute('aria-hidden', 'true');
    const img = el('img');
    img.src = picture(item.image);
    img.alt = '';
    img.loading = 'lazy';
    img.width = img.height = 92;
    pic.append(img);

    const info = el('div', 'info');
    const name = el('h3');
    const link = el('a', '', item.name);
    link.href = href;
    name.append(link);
    info.append(name);

    const soldOut = item.stock === 0;
    const notes = [NOTES[item.id]];
    // Marquee letters are one of each, so "1 left" would say nothing
    if (!order && item.stock <= 2 && item.stock > 0 && item.category !== 'Marquee Letters') notes.push(`${item.stock} left`);
    if (soldOut) notes.push(isLive() ? 'Not available for your dates' : 'Not available');
    const text = notes.filter(Boolean).join(' · ');
    if (text) info.append(el('p', soldOut ? 'out' : '', text));
    info.append(el('b', 'row-price', money(item.price)));

    line.append(pic, info);
    if (soldOut) line.classList.add('sold-out');
    if (!soldOut || order) line.append(stepper(item));
    return line;
  }

  // Picture card used on the party pages (heaters, games and so on)
  function card(item) {
    const box = el('div', 'rr-card');
    const pic = el('a');
    pic.href = `/product?id=${encodeURIComponent(item.id)}`;
    const img = el('img', 'rr-card__img');
    img.src = picture(item.image);
    img.alt = item.name;
    img.loading = 'lazy';
    pic.append(img);
    const body = el('div', 'rr-card__body');
    body.append(el('div', 'rr-card__name', `${item.name} - ${money(item.price)}`));
    if (item.stock === 0) body.append(el('p', 'out', isLive() ? 'Not available for your dates' : 'Not available'));
    else body.append(stepper(item));
    box.append(pic, body);
    return box;
  }

  /* --------------------
     Table cloths
  -------------------- */
  const sum = ids => ids.reduce((n, id) => n + cartQty(id), 0);

  // How many tables of each kind in the cart have no cloth yet
  function bareTables() {
    let six = cartQty(ID.table6), eight = cartQty(ID.table8);
    let regular = sum(FITS.rect), xl = cartQty(ID.clothXL);

    const take = (tables, cloths) => Math.min(tables, cloths);
    let used = take(eight, xl); eight -= used; xl -= used;
    used = take(six, regular);  six -= used;   regular -= used;
    used = take(eight, regular); eight -= used;
    used = take(six, xl);       six -= used;

    return {
      six, eight,
      round: Math.max(0, cartQty(ID.tableRound) - sum(FITS.round)),
      cocktail: Math.max(0, cartQty(ID.tableCocktail) - sum(FITS.cocktail))
    };
  }

  // Up to `need` more of an item, without going over what is free
  function more(id, need) {
    const item = find(id);
    if (!item || need < 1) return null;
    const qty = Math.min(need, stockLimit(toCartItem(item)) - cartQty(id));
    return qty > 0 ? { item, qty, cost: qty * item.price } : null;
  }

  // kind: six, eight, round or cocktail. The first option is the one we suggest.
  function clothOptions(kind) {
    const need = bareTables()[kind];
    const options = {
      six:      [[ID.clothWhite]],
      eight:    [[ID.clothWhite], [ID.clothXL, 'Floor length']],
      round:    [[ID.clothRound]],
      cocktail: [[ID.coverDraped]]
    }[kind];
    return options.map(([id, label]) => {
      const offer = more(id, need);
      return offer && { ...offer, label, need };
    }).filter(Boolean);
  }

  function addOffer({ item, qty }) {
    setCartQty(toCartItem(item), cartQty(item.id) + qty);
    announce(`${qty} × ${item.name} added.`);
  }

  // The "add table cloths" line. It sits under its table and shows itself only when useful.
  function clothLine(kind, tag = 'li') {
    const line = el(tag, 'sug');
    line.dataset.cloth = kind;
    line.hidden = true;
    return line;
  }

  function syncClothLine(line) {
    const options = clothOptions(line.dataset.cloth);
    const had = line.contains(document.activeElement);
    line.hidden = options.length === 0;
    if (!options.length) {
      line.replaceChildren();
      return had;
    }
    const first = options[0];
    const short = first.qty < first.need ? ` (${first.qty} left)` : '';
    const text = el('span', '', `Add table cloths? ${first.qty} × ${first.item.name}${short}`);
    const buttons = el('div', 'sug-btns');
    options.forEach((o, n) => {
      const b = el('button', n ? 'second' : '', `${n ? `${o.label} ` : 'Add '}${money(o.cost)}`);
      b.type = 'button';
      b.setAttribute('aria-label', `Add ${o.qty} ${o.item.name} for ${money(o.cost)}`);
      b.onclick = () => addOffer(o);
      buttons.append(b);
    });
    line.replaceChildren(text, buttons);
    return false;
  }

  /* --------------------
     Sets
  -------------------- */
  function setStatus(set) {
    const parts = set.items.map(([id, qty]) => {
      const item = find(id);
      return { id, qty, item, name: item?.name || known(id)?.['Item Name'] || 'Item', free: item ? stockLimit(toCartItem(item)) : 0 };
    });
    return {
      parts,
      price: parts.reduce((n, p) => n + (p.item ? p.item.price * p.qty : 0), 0),
      short: parts.filter(p => p.free < p.qty),
      inCart: parts.every(p => cartQty(p.id) >= p.qty)
    };
  }

  const setText = set => setStatus(set).parts.map(p => `${p.qty} × ${p.name}`).join(', ');

  // "Round tables: 2 of 4 free"
  const shortText = status => status.short.map(p => `${p.name}: ${p.free ? `${p.free} of ${p.qty} available` : 'none available'}`).join('. ') + '.';

  // Makes sure the order holds at least the set. Refuses when part of it isn't free, unless the
  // customer has just been told and chose to take the rest.
  function addSet(set, { takeWhatIsFree = false } = {}) {
    const status = setStatus(set);
    if (status.short.length && !takeWhatIsFree) return false;
    setCartQtys(status.parts
      .filter(p => p.item)
      .map(p => ({ item: toCartItem(p.item), qty: Math.max(cartQty(p.id), Math.min(p.qty, p.free)) })));
    announce(status.short.length ? `Added what’s available from ${set.name}.` : `${set.name} added.`);
    return true;
  }

  function setCard(set) {
    const box = el('li', 'set');
    box.dataset.set = set.id;
    box.append(el('h3', '', set.name), el('p', 'set-items'), el('p', 'set-short out'), el('button'));
    box.querySelector('button').type = 'button';
    syncSetCard(box);
    return box;
  }

  function syncSetCard(box) {
    const set = SETS.find(s => s.id === box.dataset.set);
    const status = setStatus(set);
    const button = box.querySelector('button');
    const isShort = status.short.length > 0 && !status.inCart;
    box.querySelector('.set-items').textContent = setText(set);
    const warn = box.querySelector('.set-short');
    warn.hidden = !isShort;
    warn.textContent = isShort ? `Not all available for your dates. ${shortText(status)}` : '';
    const anyFree = status.parts.some(p => Math.min(p.free, p.qty) > cartQty(p.id));
    button.hidden = isShort && !anyFree;
    button.disabled = status.inCart;
    button.textContent = status.inCart ? 'In your order' : isShort ? 'Add what’s available' : `Add for ${money(status.price)}`;
    button.setAttribute('aria-label', `${button.textContent}: ${set.name}`);
    button.onclick = () => {
      if (addSet(set, { takeWhatIsFree: isShort })) return;
      // The stock changed since this was drawn: show what is left and say why nothing was added
      sync();
      announce(`${set.name} was not added. ${shortText(setStatus(set))}`);
    };
  }

  // /book?set=party-24, from the homepage: add it once the stock for the dates is known
  function takeSetFromUrl() {
    const params = new URLSearchParams(location.search);
    const set = SETS.find(s => s.id === params.get('set'));
    if (!params.has('set')) return;
    params.delete('set');
    const query = params.toString();
    history.replaceState(history.state, '', location.pathname + (query ? `?${query}` : '') + location.hash);
    if (!set || addSet(set)) return;
    const box = document.querySelector(`[data-set="${set.id}"]`);
    box?.scrollIntoView({ block: 'center', inline: 'center' });
    announce(`${set.name} was not added. ${shortText(setStatus(set))}`);
  }

  /* --------------------
     "Anything else?" on the order page: three ideas at most
  -------------------- */
  function ideas() {
    const list = [];
    const push = offer => { if (offer && list.length < 3) list.push(offer); };
    const has = test => getCart().some(i => test(find(i.id) || i));

    ['six', 'eight', 'round', 'cocktail'].forEach(kind => push(clothOptions(kind)[0]));

    const seats = Object.keys(SEATS).reduce((n, id) => n + SEATS[id] * cartQty(id), 0);
    if (seats && !has(isChair)) push(more(ID.chairFolding, seats));

    let month = null;
    try { month = Number(JSON.parse(localStorage.getItem('rrpr_event_date') || 'null')?.slice(5, 7)) || null; } catch {}
    if (month && (month >= 11 || month <= 3) && !cartQty(ID.heater)) push(more(ID.heater, 1));
    if (month && month >= 5 && month <= 9 && !cartQty(ID.mistFan)) push(more(ID.mistFan, 1));

    if (!has(i => i.category === 'Games')) {
      push(more(ID.connect4, 1));
      push(more(ID.cornHole, 1));
    }
    return list;
  }

  /* --------------------
     Keep every button and line in step with the cart
  -------------------- */
  function sync() {
    document.querySelectorAll('[data-step]').forEach(syncStepper);
    document.querySelectorAll('[data-cloth]').forEach(line => {
      if (syncClothLine(line)) line.previousElementSibling?.querySelector('.p')?.focus();
    });
    document.querySelectorAll('[data-set]').forEach(box => {
      if (box.querySelector('.set-items')) syncSetCard(box);
    });
  }
  document.addEventListener('rrpr:cart', sync);

  return { ID, SETS, catalog, find, fromEntry, isLive, isChair, toCartItem, money, picture, el, stepper, row, card,
    clothLine, setCard, setStatus, takeSetFromUrl, ideas, addOffer, sync };
})();
