// Layer 1: traditional interpretation from structured card data. No external service.
// Every observation here comes from an explicit rule, so it can be explained.

const SUIT_NAMES = { wands: 'Wands', cups: 'Cups', swords: 'Swords', pentacles: 'Pentacles' };
const COURT = new Set(['page', 'knight', 'queen', 'king']);

/** Interpretation of one card in one position. */
export function positionReading(card, reversed, position) {
  return {
    title: card.name,
    orientation: reversed ? 'Reversed' : 'Upright',
    position: position.name,
    prompt: position.prompt,
    meaning: reversed ? card.reversed : card.upright,
    keywords: reversed ? card.keywords.reversed : card.keywords.upright,
    symbolism: card.symbolism,
    question: card.question,
    mirror: card.perspectives.mirror,
    window: card.perspectives.window,
    source: card.interpretationSource,
  };
}

/**
 * Explainable relationships between drawn cards.
 * @param {Array<{card:object, reversed:boolean, position:object}>} drawn
 */
export function findConnections(drawn) {
  const out = [];
  const majors = drawn.filter((d) => d.card.arcana === 'major');
  if (drawn.length > 1 && majors.length / drawn.length >= 0.5) {
    out.push({ kind: 'majors', cards: majors.map((d) => d.card.id), text: `${majors.length} of ${drawn.length} cards are Major Arcana. Readers often take this as a sign that the themes feel larger than day-to-day detail.` });
  }
  const bySuit = {};
  for (const d of drawn) if (d.card.suit) (bySuit[d.card.suit] ||= []).push(d);
  for (const [suit, list] of Object.entries(bySuit)) {
    if (list.length >= 2 && list.length >= drawn.length / 3) {
      out.push({ kind: 'suit', cards: list.map((d) => d.card.id), text: `${list.length} cards share the suit of ${SUIT_NAMES[suit]} (${list[0].card.element}): ${list.map((d) => d.card.name).join(', ')}. The reading leans toward ${suitDomain(suit)}.` });
    }
  }
  const byNumber = {};
  for (const d of drawn) if (d.card.arcana === 'minor' && d.card.number <= 10) (byNumber[d.card.number] ||= []).push(d);
  for (const [n, list] of Object.entries(byNumber)) {
    if (list.length >= 2) out.push({ kind: 'number', cards: list.map((d) => d.card.id), text: `The number ${n} repeats (${list.map((d) => d.card.name).join(', ')}), echoing the same stage of a cycle in different areas.` });
  }
  const courts = drawn.filter((d) => COURT.has(d.card.rank));
  if (courts.length >= 2) out.push({ kind: 'court', cards: courts.map((d) => d.card.id), text: `${courts.length} court cards appear. These are often read as people, roles or attitudes rather than events.` });
  const rev = drawn.filter((d) => d.reversed);
  if (drawn.length > 1 && rev.length) {
    out.push({ kind: 'reversed', cards: rev.map((d) => d.card.id), text: rev.length === drawn.length ? 'Every card is reversed: energy may be turned inward, delayed or blocked.' : `${rev.length} of ${drawn.length} cards are reversed, suggesting some themes are internal, delayed or not yet expressed.` });
  }
  const missing = Object.keys(SUIT_NAMES).filter((s) => !bySuit[s]);
  if (drawn.length >= 8 && missing.length === 1) out.push({ kind: 'absent', cards: [], text: `No ${SUIT_NAMES[missing[0]]} appear. It can be worth asking whether ${suitDomain(missing[0])} is being overlooked.` });
  return out;
}

function suitDomain(suit) {
  return { wands: 'energy, ambition and creative drive', cups: 'feelings and relationships', swords: 'thought, decisions and conflict', pentacles: 'work, money and the body' }[suit];
}

/** A short combined reading built from the individual cards and their connections. */
export function combinedReading(drawn, spread) {
  if (drawn.length === 1) {
    const d = drawn[0];
    return {
      summary: `${d.card.name}${d.reversed ? ' (reversed)' : ''} invites you to consider ${d.reversed ? d.card.keywords.reversed[0] : d.card.keywords.upright[0]} today.`,
      paragraphs: [],
      connections: [],
      reflection: d.card.question,
      note: null,
    };
  }
  const lines = drawn.map((d) => `${d.position.name.replace(/^\d+\s·\s/, '')}: ${d.card.name}${d.reversed ? ' reversed' : ''}, ${(d.reversed ? d.card.keywords.reversed : d.card.keywords.upright).slice(0, 2).join(' and ')}.`);
  const first = drawn[0];
  const last = drawn[drawn.length - 1];
  const kw = (d) => (d.reversed ? d.card.keywords.reversed : d.card.keywords.upright)[0];
  return {
    summary: `A movement from ${kw(first)} toward ${kw(last)}.`,
    paragraphs: lines,
    connections: findConnections(drawn),
    reflection: last.card.question,
    note: spread.note || null,
  };
}
