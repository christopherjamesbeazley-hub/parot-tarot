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
      ], { duration: 1150, delay: i * 36, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
    });
    await Promise.all(anims.map(finished));
  }
}

/** Fan cards in from the stack position. */
export function revealFan(buttons) {
  if (prefersReducedMotion()) return Promise.resolve();
  const anims = buttons.map((b, i) => b.animate(
    [{ opacity: 0, transform: 'var(--t) translateY(18px) scale(0.96)' }, { opacity: 1, transform: 'var(--t)' }],
    { duration: 1100, delay: Math.min(i * 23, 1750), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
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

  const viewport = window.visualViewport;
  const vw = viewport?.width || innerWidth;
  const vh = viewport?.height || innerHeight;
  const compact = vw <= 640;
  const centreX = (viewport?.offsetLeft || 0) + vw / 2;
  const centreY = (viewport?.offsetTop || 0) + vh / 2;
  const centreW = Math.min(240, vw * (compact ? 0.64 : 0.48), (vh * 0.62) * (w0 / h0));
  const k = centreW / w0;
  const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
  const toCentre = `translate(${centreX - c0.x}px, ${centreY - c0.y}px) scale(${k})`;

  await finished(flying.animate(
    [{ transform: 'translate(0,0) scale(1) rotate(0deg)' }, { transform: `${toCentre} rotate(-3deg)`, offset: 0.7 }, { transform: `${toCentre} rotate(0deg)` }],
    { duration: 1250, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
  ));
  const flipMs = compact ? 1500 : 1350;
  flying.querySelector('.card__inner').style.transitionDuration = `${flipMs}ms`;
  flying.classList.add('is-flipped');
  await wait(flipMs + (compact ? 1900 : 1550));

  const r1 = toEl.getBoundingClientRect();
  const c1 = { x: r1.left + r1.width / 2, y: r1.top + r1.height / 2 };
  const k1 = (toEl.offsetWidth || finalWidth) / w0;
  await finished(flying.animate(
    [{ transform: `${toCentre} rotate(0deg)` }, { transform: `translate(${c1.x - c0.x}px, ${c1.y - c0.y}px) scale(${k1}) rotate(${rotate}deg)` }],
    { duration: 1200, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' },
  ));
  flying.remove();
}
