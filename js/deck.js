// Loads the card catalogue and resolves which artwork each card uses.
// Priority: deck saved in this browser by Deck Studio → deck shipped in data/deck.json → generated default art.

import { faceSVG, backSVG, svgToDataUri, DEFAULT_ASPECT } from './card-art.js';
import { loadDeck } from './deck-store.js';

let cataloguePromise;
export function loadCatalogue() {
  cataloguePromise ??= fetch(new URL('../data/cards.json', import.meta.url)).then((r) => {
    if (!r.ok) throw new Error(`Could not load the card catalogue (${r.status}).`);
    return r.json();
  });
  return cataloguePromise;
}

export async function loadSpreads() {
  const r = await fetch(new URL('../data/spreads.json', import.meta.url));
  if (!r.ok) throw new Error(`Could not load spreads (${r.status}).`);
  return (await r.json()).spreads;
}

export const DEFAULT_THEME = { accent: '#c9a45c', backTint: '#171a3a' };

async function loadPackagedDeck() {
  try {
    const r = await fetch(new URL('../data/deck.json', import.meta.url), { cache: 'no-cache' });
    if (!r.ok) return null;
    const deck = await r.json();
    return deck && deck.cards && Object.keys(deck.cards).length ? deck : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the active deck.
 * @returns {Promise<{source:'browser'|'package'|'default', name:string, aspect:number, theme:object,
 *   face:(id:string)=>string, back:()=>string, hasCustom:(id:string)=>boolean, dispose:()=>void}>}
 */
export async function loadActiveDeck() {
  const catalogue = await loadCatalogue();
  const byId = new Map(catalogue.cards.map((c) => [c.id, c]));
  const urls = [];
  const fallbackCache = new Map();

  const build = ({ source, name, aspect, theme, faces, back }) => {
    const accent = theme?.accent || DEFAULT_THEME.accent;
    const fallback = (id) => {
      if (!fallbackCache.has(id)) fallbackCache.set(id, svgToDataUri(faceSVG(byId.get(id), { aspect, accent })));
      return fallbackCache.get(id);
    };
    const backUrl = back || svgToDataUri(backSVG({ aspect, accent }));
    return {
      source, name, aspect, theme: { ...DEFAULT_THEME, ...theme },
      face: (id) => faces[id] || fallback(id),
      back: () => backUrl,
      hasCustom: (id) => Boolean(faces[id]),
      dispose: () => urls.forEach((u) => URL.revokeObjectURL(u)),
    };
  };

  const stored = await loadDeck();
  if (stored && stored.enabled !== false && stored.cards && Object.keys(stored.cards).length) {
    const faces = {};
    for (const [id, blob] of Object.entries(stored.cards)) {
      if (!byId.has(id) || !(blob instanceof Blob)) continue;
      faces[id] = URL.createObjectURL(blob);
      urls.push(faces[id]);
    }
    let back = null;
    if (stored.back instanceof Blob) { back = URL.createObjectURL(stored.back); urls.push(back); }
    return build({ source: 'browser', name: stored.name || 'Custom deck', aspect: stored.aspect || DEFAULT_ASPECT, theme: stored.theme, faces, back });
  }

  const pkg = await loadPackagedDeck();
  if (pkg) {
    const base = new URL('../', import.meta.url);
    const faces = {};
    for (const [id, path] of Object.entries(pkg.cards)) if (byId.has(id)) faces[id] = new URL(path, base).href;
    return build({
      source: 'package', name: pkg.name || 'Custom deck', aspect: pkg.aspect || DEFAULT_ASPECT, theme: pkg.theme,
      faces, back: pkg.back ? new URL(pkg.back, base).href : null,
    });
  }

  return build({ source: 'default', name: 'Engraved default deck', aspect: DEFAULT_ASPECT, theme: DEFAULT_THEME, faces: {}, back: null });
}

/** Apply deck proportions and colours to the page. */
export function applyDeckTheme(deck, root = document.documentElement) {
  root.style.setProperty('--card-ratio', String(deck.aspect));
  if (deck.theme?.accent) root.style.setProperty('--deck-accent', deck.theme.accent);
  if (deck.theme?.backTint) root.style.setProperty('--deck-back-tint', deck.theme.backTint);
}
