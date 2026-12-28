/* ------------------------------------------------------------------
   product_data.js: the website's items, from the app (Party Rentals OS).

   Names, descriptions, prices, photos, the list photo, categories, tags,
   sizes and what is listed all come from Products in the app, through the
   booking API, in the order set there. Nothing about the items is kept
   here: a change in the app shows on the site without publishing it.

   window.PRODUCT_DATA_READY is a promise of the list; pages wait for it
   before drawing items. window.PRODUCT_DATA is the list once it is ready
   (an empty list until then). Each item keeps the shape the pages know:
   Product_ID, "Item Name", "Item Description", "Rental Price", Category,
   CategoryPath, category_tags, Image (the list photo), Images (the item
   page's photos in order), Sizes and HideFromListings.

   A copy no older than 10 minutes, saved in this browser, is used at once
   (and refreshed in the background). Otherwise the app is asked; if it
   doesn't answer in 4 seconds, the saved copy or items-backup.js is used.
------------------------------------------------------------------- */
(function () {
  const LIVE_SITE = ['redrockpartyrentals.com', 'www.redrockpartyrentals.com'].includes(window.location.hostname);
  // The same booking API and public site key as availabilityService.js (the key only names the company).
  const BOOKING_API = LIVE_SITE
    ? 'https://ozpbedbceaepqkybinix.supabase.co/functions/v1/booking-api/v1'
    : 'https://bqthzydzjryzsaxhagwa.supabase.co/functions/v1/booking-api/v1';
  const SITE_KEY = LIVE_SITE ? 'site_9696a90318e94d85ad9bbf08b860e7c6' : 'site_d6333ece1c2945de99024cb310d98583';
  const SAVED = 'rrpr_items_v1';
  const FRESH_MS = 10 * 60 * 1000;
  const WAIT_MS = 4000;

  // The site's own addresses: photos on this website are kept as /images/..., and each category has its page.
  const SITE = 'https://redrockpartyrentals.com';
  const CATEGORY_PAGES = { 'Tables And Chairs': 'tables-chairs', 'Table Covers': 'table-covers', 'Table Runners': 'table-runners',
    'Chair Covers': 'chair-covers', 'Games': 'games', 'Other': 'party-essentials', 'Marquee Letters': 'marquee-letters' };
  const pageOf = c => CATEGORY_PAGES[c] || String(c || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const local = src => (typeof src === 'string' && src.startsWith(SITE + '/') ? src.slice(SITE.length) : src);

  // The booking API's catalog items, in the shape the pages use.
  function fromCatalog(items) {
    const groups = {};
    items.forEach(i => { if (i.size_group) (groups[i.size_group] = groups[i.size_group] || []).push(i); });
    Object.values(groups).forEach(g => g.sort((a, b) => a.size_position - b.size_position));
    return items.map(i => {
      const p = {
        Item_ID: i.id, Product_ID: i.id, 'Item Name': i.name, 'Item Description': i.description || '',
        'Quantity Available': i.quantity == null ? 0 : i.quantity, 'Rental Price': i.price_cents / 100,
        Category: i.category, CategoryPath: pageOf(i.category), category_tags: i.tags || [],
        Image: local(i.image) || null, Images: (i.photos || []).map(local)
      };
      const group = i.size_group && groups[i.size_group];
      if (group && group.length > 1) p.Sizes = group.map(s => ({ Size: s.size_name, Product_ID: s.id }));
      if (i.listed === false) p.HideFromListings = true;
      return p;
    });
  }

  function saved() {
    try { const s = JSON.parse(localStorage.getItem(SAVED)); return s && Array.isArray(s.items) && s.items.length ? s : null; } catch (e) { return null; }
  }
  function keep(items) {
    try { localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), items })); } catch (e) { /* private mode or full: fine */ }
  }
  function fromApp() {
    return fetch(`${BOOKING_API}/catalog?site=${SITE_KEY}`)
      .then(res => { if (!res.ok) throw new Error('catalog ' + res.status); return res.json(); })
      .then(body => {
        if (!body || !body.ok || !Array.isArray(body.items) || !body.items.length) throw new Error('no items');
        const list = fromCatalog(body.items);
        keep(list);
        return list;
      });
  }
  function backup() {
    return new Promise(resolve => {
      if (window.RRPR_ITEMS_BACKUP) return resolve(window.RRPR_ITEMS_BACKUP);
      const s = document.createElement('script');
      s.src = '/items-backup.js';
      s.onload = () => resolve(window.RRPR_ITEMS_BACKUP || []);
      s.onerror = () => resolve([]);
      document.head.appendChild(s);
    });
  }

  const copy = saved();
  const fresh = fromApp();
  fresh.catch(() => {});
  const ready = copy && Date.now() - copy.at < FRESH_MS
    ? Promise.resolve(copy.items)
    : Promise.race([fresh, new Promise((_, no) => setTimeout(() => no(new Error('slow')), WAIT_MS))])
      .catch(() => (copy ? copy.items : backup()));

  window.PRODUCT_DATA = [];
  window.PRODUCT_DATA_READY = ready.then(list => (window.PRODUCT_DATA = list));
  window.RRPR_ITEMS = { fromCatalog };
})();
