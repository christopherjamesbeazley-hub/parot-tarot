import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fn = require('../netlify/functions/interpret.js');
const { validateRequest, validateAnalysis } = fn._internal;

const good = { spread: 'past-present-future', question: 'Should I take the course?', cards: [
  { id: 'major-00', reversed: false, position: 'past' },
  { id: 'cups-03', reversed: true, position: 'present' },
  { id: 'swords-10', reversed: false, position: 'future' },
] };

test('accepts a valid reading', () => {
  const r = validateRequest(good);
  assert.equal(r.cards.length, 3);
  assert.equal(r.cards[1].card.name, 'Three of Cups');
});

test('rejects tampered readings', () => {
  assert.throws(() => validateRequest({ ...good, spread: 'nope' }), /Unknown spread/);
  assert.throws(() => validateRequest({ ...good, cards: good.cards.slice(0, 2) }), /number of cards/);
  assert.throws(() => validateRequest({ ...good, cards: [good.cards[0], good.cards[0], good.cards[2]].map((c, i) => ({ ...c, position: good.cards[i].position })) }), /twice/);
  assert.throws(() => validateRequest({ ...good, cards: [{ ...good.cards[0], id: 'major-99' }, ...good.cards.slice(1)] }), /Unknown card/);
  assert.throws(() => validateRequest({ ...good, cards: [{ ...good.cards[0], reversed: 'yes' }, ...good.cards.slice(1)] }), /orientation/);
});

test('model output is validated and cannot rename the cards', () => {
  const reading = validateRequest(good);
  const text = '```json\n' + JSON.stringify({
    centralTheme: 'A theme.', connections: 'Links.', reflection: 'What now?', practical: 'Take a walk.',
    alternatives: ['One view.', 'Another view.'],
    cards: [{ card: 'The Tower', text: 'a' }, { card: 'X', text: 'b' }, { card: 'Y', text: 'c' }],
  }) + '\n```';
  const a = validateAnalysis(text, reading);
  assert.equal(a.cards[0].card, 'The Fool');
  assert.equal(a.cards[1].card, 'Three of Cups (reversed)');
  assert.throws(() => validateAnalysis('{"cards":[]}', reading));
});

test('missing credentials return 503 so the site degrades gracefully', async () => {
  delete process.env.AI_API_KEY;
  const res = await fn.handler({ httpMethod: 'POST', body: JSON.stringify(good), headers: {} });
  assert.equal(res.statusCode, 503);
});

test('bad request returns 400 when configured', async () => {
  process.env.AI_API_KEY = 'test-only';
  const res = await fn.handler({ httpMethod: 'POST', body: '{"spread":"single","cards":[]}', headers: { 'x-nf-client-connection-ip': '1.1.1.1' } });
  delete process.env.AI_API_KEY;
  assert.equal(res.statusCode, 400);
});
