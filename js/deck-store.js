// Stores a customer's processed deck in this browser (IndexedDB).
// Nothing here is sent to a server.

const DB_NAME = 'tarot-experience';
const STORE = 'decks';
const KEY = 'active';

function open() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB is not available in this browser.')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted (the browser may be out of space).'));
    });
  } finally {
    db.close();
  }
}

/**
 * @param {{name:string, aspect:number, fit:string, theme:object, back:Blob|null, cards:Object<string,Blob>}} deck
 */
export const saveDeck = (deck) => run('readwrite', (s) => s.put({ ...deck, updatedAt: new Date().toISOString() }, KEY));
export const loadDeck = async () => { try { return (await run('readonly', (s) => s.get(KEY))) || null; } catch { return null; } };
export const clearDeck = () => run('readwrite', (s) => s.delete(KEY));
