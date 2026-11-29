// Reading journal stored only in this browser (localStorage).

const KEY = 'tarot-experience.journal.v1';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function write(entries) {
  try { localStorage.setItem(KEY, JSON.stringify(entries)); return true; } catch { return false; }
}

export const listEntries = () => read().sort((a, b) => b.date.localeCompare(a.date));

export function saveEntry({ orderId, analysis, spreadId, spreadName, question, cards }) {
  const entries = read();
  const previous = orderId && entries.find(entry => entry.orderId === orderId);
  if (previous) return previous;
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date: new Date().toISOString(),
    orderId, analysis, spreadId, spreadName, question: question || '', cards, note: '',
  };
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

export function readingText(entry) {
    const lines = [entry.spreadName, new Date(entry.date).toLocaleString(), entry.question || ''];
    for (const [i, card] of entry.cards.entries()) {
      lines.push('', card.position + ': ' + card.name + (card.reversed ? ' (reversed)' : ' (upright)'));
      if (entry.analysis?.cards?.[i]?.text) lines.push(entry.analysis.cards[i].text);
    }
    const a = entry.analysis;
    if (a) lines.push('', 'Central theme', a.centralTheme, '', 'Connections', a.connections,
      '', 'Alternative interpretations', ...a.alternatives, '', 'Reflection', a.reflection,
      '', 'A practical perspective', a.practical);
    else lines.push('', 'This journal entry contains the draw only.');
    if (entry.note) lines.push('', 'Personal notes', entry.note);
    return lines.join('\n');
}

export function exportJournal() {
  const readings = listEntries().map(readingText);
  return new Blob(['Tarot reading journal\n\n' + readings.join('\n\n────────────\n\n')], {type:'text/plain;charset=utf-8'});
}
