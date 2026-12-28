/**
 * inventory-grid.js
 * ----------------------------------------
 * Uses global AvailabilityService
 * No direct API calls
 */

const params = new URLSearchParams(window.location.search);
window.categoryParam = params.get('category');

console.log('Category:', window.categoryParam);

function smoothScrollToSelectHeader() {
  const header = document.getElementById('selectYourRentalsHeader');
  const navLinks = document.getElementById('nav-links');

  if (navLinks && navLinks.classList.contains('open')) return;
  if (!header) return;

  const OFFSET = 40;

  setTimeout(() => {
    const y =
      header.getBoundingClientRect().top +
      window.pageYOffset - OFFSET;

    window.scrollTo({
      top: y,
      behavior: 'smooth'
    });
  }, 200);
}

/* -------------------------
   Load Inventory
------------------------- */

async function loadInventory() {
  const loadingEl = document.getElementById('inventoryLoading');
  const inventorySection = document.getElementById('inventorySection');
  const otherWays = document.getElementById('otherWaysSection');
  const headerEl = document.getElementById('selectYourRentalsHeader');

  const dates = AvailabilityService.getRentalDates();

  // -------------------------
  // No date set
  // -------------------------
  if (!dates) {
    loadingEl.style.display = 'block';
    loadingEl.textContent = 'To get started, please enter your event date.';
    inventorySection.style.display = 'none';
    if (otherWays) otherWays.style.display = 'block';
    return;
  }

  const { start, end } = dates;
  const isCached = AvailabilityService.isCacheValid(start, end);

  // -------------------------
  // 1️⃣ Show loading
  // -------------------------
  loadingEl.style.display = 'block';
  loadingEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="margin-right:8px;"></i>Checking availability…';
  inventorySection.style.display = 'none';
  if (otherWays) otherWays.style.display = 'block';

  try {
    let availability;

    // -------------------------
    // 2️⃣ Cached vs Fetch
    // -------------------------
    if (isCached) {
      await new Promise(resolve => setTimeout(resolve, 1000));

      const state = JSON.parse(
        localStorage.getItem('rrpr_availability_state')
      );

      availability = state.availability;
    } else {
      availability = await AvailabilityService.ensureAvailability();
    }

    // -------------------------
    // 3️⃣ Render inventory
    // -------------------------
    await window.PRODUCT_DATA_READY; // which items are sizes of another (from the app, product_data.js)
    renderInventory(Object.values(availability));

    loadingEl.style.display = 'none';
    inventorySection.style.display = 'block';

    // -------------------------
    // 4️⃣ Scroll AFTER render
    // -------------------------
	smoothScrollToSelectHeader();
	
  } catch (err) {
    console.error(err);
    loadingEl.textContent =
      'Availability is taking longer than expected. Please refresh.';
  }
}





/* -------------------------
   Render Inventory
------------------------- */

function renderInventory(items) {

  // Clear all grids first
  document.querySelectorAll('.accordion-item .ea-grid')
    .forEach(grid => grid.innerHTML = '');
  EasyAdd.clear();

  // Items not listed on their own (a size of another item), from the app (product_data.js)
  const hiddenIds = new Set(
    (window.PRODUCT_DATA || [])
      .filter(p => p.HideFromListings)
      .map(p => String(p.Product_ID))
  );

  items.forEach(item => {

    if (hiddenIds.has(String(item.product_id))) return;

    // If category filter exists, enforce it
    if (window.categoryParam &&
        window.categoryParam !== 'Everything' &&
        item.category !== window.categoryParam) {
      return;
    }

    const accordionItem = document.querySelector(
      `.accordion-item[data-category="${item.category}"]`
    );

    if (!accordionItem) return;

    // Card, quantity box and subtotal bar: easy-add.js
    accordionItem.querySelector('.ea-grid').appendChild(EasyAdd.card({
      id: item.product_id,
      name: String(item.name ?? ''),
      price: Number(item.price),
      image: String(item.image ?? ''),
      stock: item.available_qty
    }));
  });
}

/* -------------------------
   Init
------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('bk-stepper') && !document.querySelector('.sl-track')) {
    loadInventory();
  }
});
