import test from 'node:test';
import assert from 'node:assert/strict';
import { matchFilename, assignFiles, matchNameFor, standardOrder } from '../js/matcher.js';

const cases = {
  'The Fool.png': 'major-00',
  '00-the-fool.jpg': 'major-00',
  'high_priestess.webp': 'major-02',
  'TheEmpress.png': 'major-03',
  'the-emperor.png': 'major-04',
  'wheel-of-fortune.jpg': 'major-10',
  'XII_Hanged_Man.png': 'major-12',
  'judgment.png': 'major-20',
  'major_21.png': 'major-21',
  'm05.jpg': 'major-05',
  'trump xiv.png': 'major-14',
  'Queen of Cups.png': 'cups-13',
  'ace_of_wands.jpg': 'wands-01',
  'swords-07.png': 'swords-07',
  'Pentacles10.webp': 'pentacles-10',
  'page-of-pentacles.png': 'pentacles-11',
  'Knight_Swords.jpg': 'swords-12',
  'king-of-coins.png': 'pentacles-14',
  'w03.png': 'wands-03',
  'c14.png': 'cups-14',
  'card-back.png': 'back',
  'Back.jpg': 'back',
};

test('recognises common filename conventions', () => {
  for (const [name, id] of Object.entries(cases)) assert.equal(matchFilename(name).cardId, id, name);
});

test('unrecognised names stay unassigned', () => {
  assert.equal(matchFilename('logo.png').cardId, null);
  assert.equal(matchFilename('deck art 05.png').cardId, null);
});

test('folder names give context to numbered files', () => {
  assert.equal(matchFilename(matchNameFor('My Deck/Cups/03.png')).cardId, 'cups-03');
  assert.equal(matchFilename(matchNameFor('Major Arcana/13.png')).cardId, 'major-13');
  assert.equal(matchNameFor('deck/the-star.png'), 'the-star.png');
});

test('1-based numbered sequence maps to standard order', () => {
  const names = Array.from({ length: 78 }, (_, i) => `IMG_${String(i + 1).padStart(4, '0')}.jpg`);
  const { assigned, unassigned } = assignFiles(names);
  assert.equal(unassigned.length, 0);
  const order = standardOrder();
  for (const a of assigned) assert.equal(a.cardId, order[a.index]);
});

test('0-based numbered sequence', () => {
  const names = Array.from({ length: 78 }, (_, i) => `${i}.png`).reverse();
  const { assigned } = assignFiles(names);
  const byName = Object.fromEntries(assigned.map((a) => [names[a.index], a.cardId]));
  assert.equal(byName['0.png'], 'major-00');
  assert.equal(byName['22.png'], 'wands-01');
  assert.equal(byName['77.png'], 'pentacles-14');
});

test('unreadable names fall back to natural file order and are flagged', () => {
  const names = ['scan b.png', 'scan a.png', 'scan c.png'];
  const { assigned } = assignFiles(names);
  const byName = Object.fromEntries(assigned.map((a) => [names[a.index], a]));
  assert.equal(byName['scan a.png'].cardId, 'major-00');
  assert.equal(byName['scan b.png'].cardId, 'major-01');
  assert.ok(assigned.every((a) => a.method === 'order'));
});

test('duplicates and occupied slots are reported, not overwritten', () => {
  const r = assignFiles(['the-sun.png', 'sun-alt.png', 'the-moon.png', 'logo.png'], new Set(['major-18']));
  assert.deepEqual(r.assigned.map((a) => a.cardId), ['major-19']);
  assert.deepEqual(r.duplicates.sort(), [1, 2]);
  assert.deepEqual(r.unassigned, [3]);
});
