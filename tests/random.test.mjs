import test from 'node:test';
import assert from 'node:assert/strict';
import { secureInt, secureShuffle, prepareDeck } from '../js/random.js';
import { standardOrder } from '../js/matcher.js';

test('secureInt stays in range and rejects bad input', () => {
  for (let i = 0; i < 5000; i++) { const n = secureInt(78); assert.ok(n >= 0 && n < 78 && Number.isInteger(n)); }
  assert.throws(() => secureInt(0));
  assert.throws(() => secureInt(1.5));
});

test('secureInt is not detectably biased (chi-square, 78 buckets)', () => {
  const N = 78 * 2000;
  const counts = new Array(78).fill(0);
  for (let i = 0; i < N; i++) counts[secureInt(78)]++;
  const e = N / 78;
  const chi = counts.reduce((s, c) => s + (c - e) ** 2 / e, 0);
  // df = 77; p = 0.001 critical value ≈ 123.6
  assert.ok(chi < 123.6, `chi-square ${chi.toFixed(1)}`);
});

test('shuffled deck is a permutation with no duplicates', () => {
  const ids = standardOrder();
  for (let k = 0; k < 200; k++) {
    const d = prepareDeck(ids);
    assert.equal(d.length, 78);
    assert.equal(new Set(d.map((x) => x.id)).size, 78);
  }
});

test('each card is equally likely in the first position', () => {
  const ids = standardOrder();
  const N = 78 * 250;
  const counts = new Map(ids.map((id) => [id, 0]));
  for (let i = 0; i < N; i++) { const first = secureShuffle(ids)[0]; counts.set(first, counts.get(first) + 1); }
  const e = N / 78;
  const chi = [...counts.values()].reduce((s, c) => s + (c - e) ** 2 / e, 0);
  assert.ok(chi < 123.6, `chi-square ${chi.toFixed(1)}`);
});

test('reversals can be switched off and are roughly balanced when on', () => {
  assert.ok(prepareDeck(standardOrder(), { reversals: false }).every((c) => !c.reversed));
  let rev = 0;
  for (let i = 0; i < 100; i++) rev += prepareDeck(standardOrder()).filter((c) => c.reversed).length;
  const share = rev / 7800;
  assert.ok(share > 0.46 && share < 0.54, `reversed share ${share}`);
});
