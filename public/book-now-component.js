// Earliest event date customers can pick (YYYY-MM-DD).
// The picker uses whichever is later: this date or tomorrow.
const MIN_EVENT_DATE = '2026-10-01';

const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
// Build as a local date; new Date('YYYY-MM-DD') would parse as UTC and land a day early in Vegas
const [minYear, minMonth, minDay] = MIN_EVENT_DATE.split('-').map(Number);
const minEventDate = new Date(Math.max(new Date(minYear, minMonth - 1, minDay), tomorrow));
// The calendar on the booking steps. data-inline keeps it open on the page.
  flatpickr("#dateStart", {
	disableMobile: true,
	inline: document.getElementById('dateStart')?.hasAttribute('data-inline') || false,
    dateFormat: "m/d/Y",
    minDate: minEventDate,
    onChange: function(selectedDates, dateStr) {
      if (!dateStr) return;
      const [month, day, year] = dateStr.split('/');
      const iso = `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
      if (typeof window.onDateSelected === 'function') window.onDateSelected(iso);
    },
});

flatpickr("#dateStart2", {
  //appendTo: document.querySelector(".cart-panel"),
	appendTo: document.getElementById("cart-panel-booking-form"),
	disableMobile: true,
	dateFormat: "m/d/Y",
	minDate: minEventDate,
	position: "top left",
  
	onChange: function(selectedDates, dateStr) {
	  if (!dateStr) return;
	  const [month, day, year] = dateStr.split('/');
	  const iso = `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
	  if (typeof window.onDateSelected === 'function') window.onDateSelected(iso);
	},
	onClose: function() {
	  var cartDateEdit = document.getElementById('cartDateEdit');
	  if (cartDateEdit && !cartDateEdit.hidden) {
	    cartDateEdit.hidden = true;
	    var cartDateRow = document.getElementById('cartDateRow');
	    if (cartDateRow) cartDateRow.hidden = false;
	    // Closed without a new date: checkout can go ahead again
	    if (typeof renderCart === 'function') renderCart();
	  }
	}

});

document.addEventListener('DOMContentLoaded', () => {

  const eventDate = localStorage.getItem('rrpr_event_date')
    ? JSON.parse(localStorage.getItem('rrpr_event_date'))
    : new URLSearchParams(window.location.search).get('date');

  if (eventDate) {
    const [year, month, day] = eventDate.split('-').map(Number);
    const d = new Date(year, month - 1, day);

    const fp1 = document.getElementById('dateStart');
    if (fp1 && fp1._flatpickr) fp1._flatpickr.setDate(d, false);

    const fp2 = document.getElementById('dateStart2');
    if (fp2 && fp2._flatpickr) fp2._flatpickr.setDate(d, false);
  }

});

