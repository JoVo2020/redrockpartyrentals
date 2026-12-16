document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.accordion-item').forEach(item => {
    const header = item.querySelector('.accordion-header');
    const show = () => header.setAttribute('aria-expanded', String(item.classList.contains('open')));
    show();
    header.addEventListener('click', () => {
      item.classList.toggle('open');
      show();
    });
  });
});
