import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { standardOrder } from '../js/matcher.js';

const cat = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const { spreads } = JSON.parse(readFileSync(new URL('../data/spreads.json', import.meta.url)));

test('catalogue has 78 unique cards in standard structure', () => {
  assert.equal(cat.cards.length, 78);
  assert.equal(new Set(cat.cards.map((c) => c.id)).size, 78);
  const majors = cat.cards.filter((c) => c.arcana === 'major');
  assert.equal(majors.length, 22);
  assert.deepEqual(majors.map((c) => c.number), [...Array(22).keys()]);
  for (const suit of ['wands', 'cups', 'swords', 'pentacles']) {
    const list = cat.cards.filter((c) => c.suit === suit);
    assert.equal(list.length, 14, suit);
    assert.deepEqual(list.map((c) => c.number), [...Array(14).keys()].map((n) => n + 1));
  }
  assert.deepEqual(cat.cards.map((c) => c.id), standardOrder());
});

test('every card has the required fields', () => {
  for (const c of cat.cards) {
    for (const f of ['id', 'name', 'arcana', 'upright', 'reversed', 'symbolism', 'question', 'history', 'asset', 'interpretationSource']) {
      assert.ok(typeof c[f] === 'string' && c[f].length > 3, `${c.id}.${f}`);
    }
    assert.ok(c.keywords.upright.length >= 3 && c.keywords.reversed.length >= 3, `${c.id} keywords`);
    assert.ok(c.perspectives.mirror && c.perspectives.window, `${c.id} perspectives`);
    assert.notEqual(c.upright, c.reversed, `${c.id} upright/reversed differ`);
  }
});

test('spreads are well formed', () => {
  const counts = Object.fromEntries(spreads.map((s) => [s.id, s.positions.length]));
  assert.deepEqual(counts, { single: 1, 'past-present-future': 3, crossroads: 3, 'celtic-cross': 10 });
  for (const s of spreads) {
    assert.equal(new Set(s.positions.map((p) => p.key)).size, s.positions.length, `${s.id} keys unique`);
    for (const p of s.positions) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.name && p.prompt);
  }
  assert.match(spreads.find((s) => s.id === 'past-present-future').note, /not a prediction/);
});
