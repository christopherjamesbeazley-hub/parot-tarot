// Cards often receive pointer events on their wrapper rather than on the image.
const artwork = 'img, .card, .edition-shelf a:has(img)';
document.addEventListener('contextmenu', event => {
  if (event.target instanceof Element && !event.target.closest('input, textarea, [contenteditable="true"]')) {
    event.preventDefault();
  }
});
document.addEventListener('dragstart', event => {
  if (event.target instanceof Element && event.target.closest(artwork)) event.preventDefault();
});
