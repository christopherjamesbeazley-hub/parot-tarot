import test from 'node:test';
import assert from 'node:assert/strict';
import { buildManifest, buildThemeCss, DECK_DIR } from '../js/exporter.js';

const deck = {
  name: 'Moon Garden', aspect: 0.61234, fit: 'cover', theme: { accent: '#aabbcc', backTint: '#101020' },
  back: new Blob(['x'], { type: 'image/png' }),
  cards: { 'major-00': new Blob(['a'], { type: 'image/webp' }), 'cups-13': new Blob(['b'], { type: 'image/jpeg' }) },
};

test('manifest points at the exported files with the right extensions', () => {
  const m = buildManifest(deck);
  assert.equal(m.format, 'tarot-experience-deck@1');
  assert.equal(m.aspect, 0.6123);
  assert.equal(m.back, `${DECK_DIR}/back.png`);
  assert.deepEqual(m.cards, { 'major-00': `${DECK_DIR}/major-00.webp`, 'cups-13': `${DECK_DIR}/cups-13.jpg` });
});

test('theme css carries proportions and colours', () => {
  const css = buildThemeCss(deck);
  assert.match(css, /--card-ratio: 0\.6123;/);
  assert.match(css, /--deck-accent: #aabbcc;/);
  assert.match(css, /--deck-back-tint: #101020;/);
});
