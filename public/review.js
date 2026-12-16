/**
 * review.js
 * ----------------------------------------
 * The order page (/review): the items with + and -, and up to three "Anything else?" ideas.
 * Dates and times are cart-booking.js; totals and the checkout button are cart.js.
 */
(function () {
  const list = document.getElementById('cartItems');
  const empty = document.getElementById('cartEmpty');
  const rows = new Map();

  // Lines stay on the page when they reach 0, so a slip can be undone with +
  function drawItems() {
    const cart = getCart();

    cart.forEach(item => {
      const gone = isItemUnavailable(item);
      const state = gone ? 'gone' : 'ok';
      const old = rows.get(item.id);
      if (old && old.dataset.state === state) return;

      const line = RR.row({ ...item, stock: gone ? 0 : stockLimit(item) }, { order: true });
      line.dataset.state = state;
      if (gone) {
        const remove = RR.el('button', 'btn-2', 'Remove');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove ${item.name}`);
        remove.onclick = () => {
          line.remove();
          rows.delete(item.id);
          removeFromCart(item.id);
          announce(`${item.name} removed.`);
        };
        line.querySelector('.step').replaceWith(remove);
      }
      if (old) old.replaceWith(line);
      else list.append(line);
      rows.set(item.id, line);
    });

    rows.forEach((line, id) => {
      const item = cart.find(i => i.id === id);
      const price = line.querySelector('.row-price');
      if (!item) {
        line.classList.add('taken-out');
        price.textContent = 'Taken out';
        return;
      }
      line.classList.remove('taken-out');
      price.textContent = item.qty > 1
        ? `${RR.money(item.price)} each, ${RR.money(item.price * item.qty)}`
        : RR.money(item.price);
    });

    empty.hidden = rows.size > 0;
  }

  /* --------------------
     "Anything else?" Chosen once per visit to the page, so it doesn't move while you read it
  -------------------- */
  const box = document.getElementById('extras');
  const SKIP_KEY = 'rrpr_extras_skipped';

  function drawIdeas() {
    const ideas = sessionStorage.getItem(SKIP_KEY) ? [] : RR.ideas();
    box.hidden = ideas.length === 0;
    box.querySelector('ul').replaceChildren(...ideas.map(offer => {
      const { item, qty, cost } = offer;
      const line = RR.el('li');
      const img = RR.el('img');
      img.src = RR.picture(item.image);
      img.alt = '';
      const text = RR.el('div');
      text.append(RR.el('h3', '', item.name), RR.el('p', '', qty > 1 ? `${qty} for ${RR.money(cost)}` : RR.money(cost)));
      const add = RR.el('button', 'btn-2', 'Add');
      add.type = 'button';
      add.setAttribute('aria-label', `Add ${qty} ${item.name} for ${RR.money(cost)}`);
      add.onclick = () => {
        RR.addOffer(offer);
        add.textContent = 'Added';
        add.disabled = true;
      };
      line.append(img, text, add);
      return line;
    }));
  }

  document.getElementById('extrasSkip').onclick = () => {
    sessionStorage.setItem(SKIP_KEY, '1');
    box.hidden = true;
    document.getElementById('checkoutBtn').focus({ preventScroll: true });
  };

  document.addEventListener('rrpr:cart', drawItems);

  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('checkoutBtn').addEventListener('click', goToCheckout);
    drawItems();
    if (!getCart().length) return;
    // Ideas wait for the stock on the customer's dates; the rest of the page doesn't
    try { await AvailabilityService.ensureAvailability(); } catch {}
    drawIdeas();
  });
})();
