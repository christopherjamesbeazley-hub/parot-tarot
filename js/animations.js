// Motion only. Nothing here decides which card is drawn.

import { createCard, prefersReducedMotion } from './card-element.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const finished = (anim) => anim.finished.catch(() => {});

/** A riffle-style shuffle of the visible stack. */
export async function shuffleAnimation(stackEl, passes = 3) {
  if (prefersReducedMotion() || !stackEl.animate) return;
  const cards = [...stackEl.querySelectorAll('.card')];
  for (let p = 0; p < passes; p++) {
    const anims = cards.map((c, i) => {
      const side = i % 2 ? 1 : -1;
      const spread = 55 + (i % 3) * 12;
      return c.animate([
        { transform: 'translate(0,0) rotate(0deg)' },
        { transform: `translate(${side * spread}%, ${-4 - i}%) rotate(${side * (6 + i)}deg)`, offset: 0.45 },
        { transform: `translate(${side * 6}%, ${-i * 0.6}%) rotate(${side * 2}deg)`, offset: 0.8 },
        { transform: 'translate(0,0) rotate(0deg)' },
      ], { duration: 890, delay: i * 28, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
    });
    await Promise.all(anims.map(finished));
  }
}

/** Fan cards in from the stack position. */
export function revealFan(buttons) {
  if (prefersReducedMotion()) return Promise.resolve();
  const anims = buttons.map((b, i) => b.animate(
    [{ opacity: 0, transform: 'translateY(30px) scale(0.92)' }, { opacity: 1 }],
    { duration: 850, delay: Math.min(i * 16, 1200), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
  ));
  return Promise.all(anims.map(finished));
}

/**
 * Move a card from the fan to the centre, turn it over, then settle it into its slot.
 * @returns {Promise<void>}
 */
export async function drawToSlot({ fromEl, toEl, back, face, alt, reversed, rotate = 0, finalWidth }) {
  if (prefersReducedMotion() || !document.body.animate) return;
  const r0 = fromEl.getBoundingClientRect();
  const w0 = fromEl.offsetWidth || r0.width; // unrotated width
  const h0 = fromEl.offsetHeight || r0.height;
  const flying = createCard({ back, face, alt, reversed, eager: true });
  flying.classList.add('flying');
  Object.assign(flying.style, { left: `${r0.left + (r0.width - w0) / 2}px`, top: `${r0.top + (r0.height - h0) / 2}px`, width: `${w0}px` });
  document.body.append(flying);

  const vw = innerWidth;
  const vh = innerHeight;
  const centreW = Math.min(240, vw * 0.48, (vh * 0.55) * (w0 / h0));
  const k = centreW / w0;
  const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
  const toCentre = `translate(${vw / 2 - c0.x}px, ${vh / 2 - c0.y}px) scale(${k})`;

  await finished(flying.animate(
    [{ transform: 'translate(0,0) scale(1) rotate(0deg)' }, { transform: `${toCentre} rotate(-3deg)`, offset: 0.7 }, { transform: `${toCentre} rotate(0deg)` }],
    { duration: 950, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
  ));
  flying.classList.add('is-flipped');
  await wait(1850);

  const r1 = toEl.getBoundingClientRect();
  const c1 = { x: r1.left + r1.width / 2, y: r1.top + r1.height / 2 };
  const k1 = finalWidth / w0;
  await finished(flying.animate(
    [{ transform: `${toCentre} rotate(0deg)` }, { transform: `translate(${c1.x - c0.x}px, ${c1.y - c0.y}px) scale(${k1}) rotate(${rotate}deg)` }],
    { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' },
  ));
  flying.remove();
}
