const qr = document.querySelector('#card-qr');
const show = document.querySelector('#show-qr');

if (typeof qr.showModal === 'function') {
  show.hidden = false;
  document.querySelector('#qr-link').hidden = true;
  show.addEventListener('click', () => qr.showModal());
  document.querySelector('#close-qr').addEventListener('click', () => qr.close());
  qr.addEventListener('close', () => show.focus());
}
