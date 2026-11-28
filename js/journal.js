// Reading journal stored only in this browser (localStorage).

const KEY = 'tarot-experience.journal.v1';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function write(entries) {
  try { localStorage.setItem(KEY, JSON.stringify(entries)); return true; } catch { return false; }
}

export const listEntries = () => read().sort((a, b) => b.date.localeCompare(a.date));

export function saveEntry({ spreadId, spreadName, question, cards }) {
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date: new Date().toISOString(),
    spreadId, spreadName, question: question || '', cards, note: '',
  };
  const entries = read();
  entries.push(entry);
  if (!write(entries)) throw new Error('This browser would not save the reading (storage may be full or disabled).');
  return entry;
}

export function updateNote(id, note) {
  const entries = read();
  const e = entries.find((x) => x.id === id);
  if (e) { e.note = note; e.reflectedAt = new Date().toISOString(); write(entries); }
}
export const deleteEntry = (id) => write(read().filter((e) => e.id !== id));
export const clearJournal = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };

export function recurringCards(entries, limit = 5) {
  const counts = new Map();
  for (const e of entries) for (const c of e.cards) counts.set(c.id, (counts.get(c.id) || 0) + 1);
  return [...counts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, limit);
}

export function exportJournal() {
  return new Blob([JSON.stringify({ format: 'tarot-experience-journal@1', exportedAt: new Date().toISOString(), entries: read() }, null, 2)], { type: 'application/json' });
}
