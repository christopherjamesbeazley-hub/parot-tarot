// Matches uploaded image filenames to the 78 tarot cards (and the card back).
// Pure functions: no DOM, so they can be unit tested in Node.

export const SUIT_KEYS = ['wands', 'cups', 'swords', 'pentacles'];

/** Standard order: 22 Major Arcana, then Wands, Cups, Swords, Pentacles (Ace..King). */
export function standardOrder() {
  const ids = [];
  for (let n = 0; n < 22; n++) ids.push(`major-${String(n).padStart(2, '0')}`);
  for (const s of SUIT_KEYS) for (let r = 1; r <= 14; r++) ids.push(`${s}-${String(r).padStart(2, '0')}`);
  return ids;
}

const MAJOR_ALIASES = [
  ['fool'],
  ['magician', 'magus', 'juggler', 'bateleur'],
  ['high priestess', 'priestess', 'papess', 'popess'],
  ['empress'],
  ['emperor'],
  ['hierophant', 'pope'],
  ['lovers', 'lover'],
  ['chariot'],
  ['strength', 'fortitude', 'force', 'lust'],
  ['hermit'],
  ['wheel of fortune', 'wheel', 'fortune'],
  ['justice', 'adjustment'],
  ['hanged man', 'hangedman', 'hanged'],
  ['death'],
  ['temperance', 'art'],
  ['devil'],
  ['tower'],
  ['star', 'stars'],
  ['moon'],
  ['sun'],
  ['judgement', 'judgment', 'aeon'],
  ['world', 'universe'],
];

const SUIT_ALIASES = {
  wands: ['wands', 'wand', 'rods', 'rod', 'staves', 'staffs', 'staff', 'batons', 'baton', 'clubs', 'club', 'bastoni'],
  cups: ['cups', 'cup', 'chalices', 'chalice', 'goblets', 'hearts', 'coppe'],
  swords: ['swords', 'sword', 'blades', 'spades', 'spade', 'spadi'],
  pentacles: ['pentacles', 'pentacle', 'coins', 'coin', 'disks', 'disk', 'discs', 'disc', 'diamonds', 'deniers', 'denari'],
};
const SUIT_CODES = { w: 'wands', c: 'cups', s: 'swords', p: 'pentacles', pe: 'pentacles', sw: 'swords', wa: 'wands', cu: 'cups' };

const RANK_WORDS = {
  ace: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  page: 11, princess: 11, knave: 11, jack: 11, valet: 11, daughter: 11,
  knight: 12, prince: 12, cavalier: 12, son: 12,
  queen: 13, mother: 13,
  king: 14, father: 14,
};

const MAJOR_MARKERS = new Set(['major', 'maj', 'majors', 'trump', 'trumps', 'arcanum', 'atu', 'ma', 'm', 'ar', 't']);
const BACK_WORDS = new Set(['back', 'backs', 'cardback', 'backside', 'verso', 'rear']);

const ROMAN_VALUES = { i: 1, v: 5, x: 10, l: 50 };
function parseRoman(s) {
  if (!/^[ivxl]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN_VALUES[s[i]];
    const next = ROMAN_VALUES[s[i + 1]] || 0;
    total += v < next ? -v : v;
  }
  return total;
}

export function tokenize(filename) {
  const base = String(filename).split(/[\\/]/).pop().replace(/\.[a-z0-9]{2,5}$/i, '');
  return base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

const pad = (n) => String(n).padStart(2, '0');
const isNum = (t) => /^\d{1,4}$/.test(t);

/**
 * Match one filename.
 * Returns { cardId, method } where method is 'name' | 'number' | 'back' | 'sequence' | null.
 * For 'sequence' the caller resolves the index once it has seen the whole batch.
 */
export function matchFilename(filename) {
  const tokens = tokenize(filename);
  const phrase = ` ${tokens.join(' ')} `;
  const has = (alias) => phrase.includes(` ${alias} `);

  // 1. Minor Arcana: suit + rank.
  let suit = null;
  let suitIdx = -1;
  for (const [key, aliases] of Object.entries(SUIT_ALIASES)) {
    const idx = tokens.findIndex((t) => aliases.includes(t));
    if (idx !== -1) { suit = key; suitIdx = idx; break; }
  }
  if (!suit) {
    // Compact codes such as "w01", "c 13", "pe07".
    for (let i = 0; i < tokens.length - 1; i++) {
      if (SUIT_CODES[tokens[i]] && isNum(tokens[i + 1])) {
        const n = parseInt(tokens[i + 1], 10);
        if (n >= 1 && n <= 14) return { cardId: `${SUIT_CODES[tokens[i]]}-${pad(n)}`, method: 'number' };
      }
    }
  }
  if (suit) {
    const word = tokens.find((t) => RANK_WORDS[t]);
    if (word) return { cardId: `${suit}-${pad(RANK_WORDS[word])}`, method: 'name' };
    const near = [tokens[suitIdx + 1], tokens[suitIdx - 1]].filter((t) => t && isNum(t)).map(Number).find((n) => n >= 1 && n <= 14);
    if (near) return { cardId: `${suit}-${pad(near)}`, method: 'number' };
    const any = tokens.filter(isNum).map(Number).filter((n) => n >= 1 && n <= 14).pop();
    if (any) return { cardId: `${suit}-${pad(any)}`, method: 'number' };
  }

  // 2. Major Arcana by name (multi-word aliases first).
  for (let n = 0; n < MAJOR_ALIASES.length; n++) {
    if (MAJOR_ALIASES[n].some((a) => a.includes(' ') && has(a))) return { cardId: `major-${pad(n)}`, method: 'name' };
  }
  for (let n = 0; n < MAJOR_ALIASES.length; n++) {
    // "art" and "force" are too common as single words unless something else signals a major card.
    const aliases = MAJOR_ALIASES[n].filter((a) => !a.includes(' '));
    if (aliases.some((a) => tokens.includes(a) && !(['art', 'force', 'lust'].includes(a) && tokens.length > 2))) {
      return { cardId: `major-${pad(n)}`, method: 'name' };
    }
  }

  // 3. Major Arcana by number with a marker: "major_05", "m05", "trump xxi", "ar 13".
  const markerIdx = tokens.findIndex((t) => MAJOR_MARKERS.has(t));
  if (markerIdx !== -1) {
    const candidates = [tokens[markerIdx + 1], ...tokens.slice(markerIdx + 2), ...tokens.slice(0, markerIdx)];
    for (const t of candidates) {
      if (!t) continue;
      const n = isNum(t) ? Number(t) : parseRoman(t);
      if (n !== null && n >= 0 && n <= 21) return { cardId: `major-${pad(n)}`, method: 'number' };
    }
  }

  // 4. Card back.
  if (tokens.some((t) => BACK_WORDS.has(t)) || has('card back')) return { cardId: 'back', method: 'back' };

  // 5. Pure numbers: resolved as a sequence once the whole batch is known.
  const nums = tokens.filter(isNum);
  if (nums.length >= 1 && tokens.every((t) => isNum(t) || ['card', 'tarot', 'img', 'image', 'scan', 'deck', 'page'].includes(t))) {
    return { cardId: null, method: 'sequence', sequence: Number(nums[nums.length - 1]) };
  }
  return { cardId: null, method: null };
}

const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/**
 * Assign a batch of files to card slots.
 * @param {string[]} names            filenames in the batch
 * @param {Set<string>} [occupied]    card ids already filled (kept as they are)
 * @returns {{ assigned: Array<{index:number, cardId:string, method:string}>, unassigned: number[], duplicates: number[] }}
 */
export function assignFiles(names, occupied = new Set()) {
  const order = standardOrder();
  const taken = new Set(occupied);
  const assigned = [];
  const unassigned = [];
  const duplicates = [];
  const results = names.map((n) => matchFilename(n));

  // Resolve sequence numbers: 0-based if a 0 is present, otherwise 1-based when numbering reaches 78.
  const seq = results.map((r, i) => (r.method === 'sequence' ? i : -1)).filter((i) => i !== -1);
  if (seq.length) {
    const values = seq.map((i) => results[i].sequence);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const base = min === 0 ? 0 : (min >= 1 && max >= 78) || (min === 1 && seq.length >= 70) ? 1 : 0;
    for (const i of seq) {
      const idx = results[i].sequence - base;
      if (idx >= 0 && idx < 78) results[i] = { cardId: order[idx], method: 'sequence' };
      else results[i] = { cardId: null, method: null };
    }
  }

  results.forEach((r, index) => {
    if (!r.cardId) { unassigned.push(index); return; }
    if (taken.has(r.cardId)) { duplicates.push(index); return; }
    taken.add(r.cardId);
    assigned.push({ index, cardId: r.cardId, method: r.method });
  });

  // Order fallback: when nothing could be read from the names, or the leftovers exactly fill the gaps,
  // place the leftovers in natural filename order. These are flagged so the person can check them.
  const emptyFaces = order.filter((id) => !taken.has(id));
  const matchedFaces = assigned.filter((a) => a.cardId !== 'back').length;
  if (unassigned.length && (matchedFaces === 0 || unassigned.length === emptyFaces.length)) {
    const sorted = unassigned.slice().sort((a, b) => naturalCompare(names[a], names[b]));
    const remaining = [];
    sorted.forEach((index, k) => {
      if (k < emptyFaces.length) assigned.push({ index, cardId: emptyFaces[k], method: 'order' });
      else remaining.push(index);
    });
    unassigned.length = 0;
    unassigned.push(...remaining);
  }

  return { assigned, unassigned, duplicates };
}

/** Suit named anywhere in a piece of text (used for folder names such as "Cups/"). */
export function detectSuit(text) {
  const tokens = tokenize(text);
  for (const [key, aliases] of Object.entries(SUIT_ALIASES)) if (tokens.some((t) => aliases.includes(t))) return key;
  return null;
}

/**
 * Name to match for a file inside folders: folder names like "Cups" or "Major Arcana"
 * add context when the file itself is only numbered ("Cups/03.png").
 */
export function matchNameFor(path) {
  const parts = String(path).split(/[\\/]/).filter(Boolean);
  const base = parts.pop() || '';
  const parent = parts.pop() || '';
  if (parent && (detectSuit(parent) || /\b(major|trumps?|majors)\b/i.test(parent))) return `${parent} ${base}`;
  return base;
}
