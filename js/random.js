// Cryptographically secure, unbiased randomness for card selection.
// Animation never influences these results.

const cryptoApi = globalThis.crypto;

/** Uniform integer in [0, max) using rejection sampling (no modulo bias). */
export function secureInt(max) {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) {
    throw new RangeError(`secureInt: max must be an integer in 1..2^32, got ${max}`);
  }
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    cryptoApi.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

export function secureBool() {
  return secureInt(2) === 1;
}

/** Fisher–Yates shuffle with secure randomness. Returns a new array. */
export function secureShuffle(items) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Prepare a reading: a uniformly shuffled deck plus a reversal flag per card.
 * Whatever position the user picks from the fan, each card is equally likely,
 * and no card can appear twice because each position holds a distinct card.
 */
export function prepareDeck(cardIds, { reversals = true } = {}) {
  return secureShuffle(cardIds).map((id) => ({ id, reversed: reversals ? secureBool() : false }));
}
