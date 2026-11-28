// Reusable card DOM: a two-sided card that can flip in 3D.

export function createCard({ back, face = null, alt = '', reversed = false, flipped = false, eager = false } = {}) {
  const el = document.createElement('div');
  el.className = 'card';
  el.classList.toggle('is-reversed', reversed);
  el.classList.toggle('is-flipped', flipped);
  el.innerHTML = `<div class="card__inner">
      <div class="card__face card__face--back"><img alt="" draggable="false"></div>
      <div class="card__face card__face--front"><img alt="" draggable="false"></div>
    </div><div class="card__sheen" aria-hidden="true"></div>`;
  const [backImg, frontImg] = el.querySelectorAll('img');
  backImg.src = back;
  backImg.decoding = 'async';
  if (!eager) backImg.loading = 'lazy';
  if (face) setFace(el, face, alt);
  return el;
}

export function setFace(el, face, alt = '') {
  const img = el.querySelector('.card__face--front img');
  img.src = face;
  img.alt = alt;
  img.decoding = 'async';
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
