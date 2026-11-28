// Generated default artwork: engraved-style SVG faces and back.
// Used whenever a deck has no uploaded image for a card.

const W = 300;
const DEFAULT_ASPECT = 7 / 12;
const SERIF = "Georgia, 'Times New Roman', serif";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (n) => Math.round(n * 100) / 100;

function frame(h, accent, id) {
  return `
  <defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#1d2148"/><stop offset="1" stop-color="#0d0f22"/>
    </linearGradient>
    <pattern id="hatch${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="${accent}" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="${W}" height="${h}" rx="14" fill="url(#bg${id})"/>
  <rect width="${W}" height="${h}" rx="14" fill="url(#hatch${id})"/>
  <rect x="12" y="12" width="${W - 24}" height="${h - 24}" rx="8" fill="none" stroke="${accent}" stroke-width="1.6"/>
  <rect x="18" y="18" width="${W - 36}" height="${h - 36}" rx="5" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="0.8"/>`;
}

function star(cx, cy, points, outer, inner, rot = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? inner : outer;
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    pts.push(`${r2(cx + rr * Math.cos(a))},${r2(cy + rr * Math.sin(a))}`);
  }
  return pts.join(' ');
}

function suitGlyph(suit, cx, cy, s, accent) {
  const st = `fill="none" stroke="${accent}" stroke-width="${r2(Math.max(1.2, s * 0.09))}" stroke-linejoin="round" stroke-linecap="round"`;
  const g = (inner) => `<g transform="translate(${r2(cx)} ${r2(cy)}) scale(${r2(s / 20)})">${inner}</g>`;
  switch (suit) {
    case 'wands':
      return g(`<g ${st.replace(/stroke-width="[^"]+"/, 'stroke-width="1.8"')}>
        <line x1="0" y1="-18" x2="0" y2="18"/><circle cx="0" cy="-19" r="2.2"/>
        <path d="M0 -6 C 6 -9 9 -6 9 -2 C 5 -2 2 -3 0 -6 Z"/><path d="M0 4 C -6 1 -9 4 -9 8 C -5 8 -2 7 0 4 Z"/></g>`);
    case 'cups':
      return g(`<g ${st.replace(/stroke-width="[^"]+"/, 'stroke-width="1.8"')}>
        <path d="M-11 -14 H11 C11 -2 6 4 0 4 C-6 4 -11 -2 -11 -14 Z"/><line x1="0" y1="4" x2="0" y2="12"/>
        <path d="M-7 16 C-5 12 5 12 7 16 Z"/><line x1="-8" y1="-9" x2="8" y2="-9" stroke-opacity="0.5"/></g>`);
    case 'swords':
      return g(`<g ${st.replace(/stroke-width="[^"]+"/, 'stroke-width="1.8"')}>
        <path d="M0 -20 L3 -16 L3 6 L-3 6 L-3 -16 Z"/><line x1="-9" y1="6" x2="9" y2="6"/>
        <line x1="0" y1="6" x2="0" y2="15"/><circle cx="0" cy="17.5" r="2.4"/></g>`);
    default:
      return g(`<g ${st.replace(/stroke-width="[^"]+"/, 'stroke-width="1.8"')}>
        <circle cx="0" cy="0" r="15"/><circle cx="0" cy="0" r="12.5" stroke-opacity="0.45"/>
        <polygon points="${star(0, 0, 5, 11.5, 4.4)}"/></g>`);
  }
}

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.5, 0.2], [0.5, 0.8]],
  3: [[0.5, 0.15], [0.5, 0.5], [0.5, 0.85]],
  4: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.78], [0.72, 0.78]],
  5: [[0.28, 0.2], [0.72, 0.2], [0.5, 0.5], [0.28, 0.8], [0.72, 0.8]],
  6: [[0.28, 0.17], [0.72, 0.17], [0.28, 0.5], [0.72, 0.5], [0.28, 0.83], [0.72, 0.83]],
  7: [[0.28, 0.15], [0.72, 0.15], [0.5, 0.33], [0.28, 0.52], [0.72, 0.52], [0.28, 0.85], [0.72, 0.85]],
  8: [[0.28, 0.13], [0.72, 0.13], [0.28, 0.38], [0.72, 0.38], [0.28, 0.62], [0.72, 0.62], [0.28, 0.87], [0.72, 0.87]],
  9: [[0.28, 0.12], [0.72, 0.12], [0.28, 0.37], [0.72, 0.37], [0.5, 0.5], [0.28, 0.63], [0.72, 0.63], [0.28, 0.88], [0.72, 0.88]],
  10: [[0.28, 0.1], [0.72, 0.1], [0.5, 0.24], [0.28, 0.38], [0.72, 0.38], [0.28, 0.62], [0.72, 0.62], [0.5, 0.76], [0.28, 0.9], [0.72, 0.9]],
};

function majorMotif(n, cx, cy, accent) {
  const parts = [];
  const sw = `fill="none" stroke="${accent}"`;
  parts.push(`<circle cx="${cx}" cy="${cy}" r="78" ${sw} stroke-opacity="0.35" stroke-width="0.8"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="70" ${sw} stroke-opacity="0.6" stroke-width="1"/>`);
  const rays = 12 + (n % 5) * 4;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const r1 = 82;
    const rr = i % 2 ? 92 : 100;
    parts.push(`<line x1="${r2(cx + r1 * Math.cos(a))}" y1="${r2(cy + r1 * Math.sin(a))}" x2="${r2(cx + rr * Math.cos(a))}" y2="${r2(cy + rr * Math.sin(a))}" stroke="${accent}" stroke-opacity="0.5" stroke-width="0.9"/>`);
  }
  if (n === 18) {
    parts.push(`<path d="M${cx + 18} ${cy - 40} A42 42 0 1 0 ${cx + 18} ${cy + 40} A32 32 0 1 1 ${cx + 18} ${cy - 40} Z" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="1.6"/>`);
  } else if (n === 19) {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="30" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="1.6"/>`);
    parts.push(`<polygon points="${star(cx, cy, 16, 58, 36)}" ${sw} stroke-width="1.2"/>`);
  } else if (n === 10) {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="48" ${sw} stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="10" ${sw} stroke-width="1.4"/>`);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push(`<line x1="${r2(cx + 10 * Math.cos(a))}" y1="${r2(cy + 10 * Math.sin(a))}" x2="${r2(cx + 48 * Math.cos(a))}" y2="${r2(cy + 48 * Math.sin(a))}" stroke="${accent}" stroke-width="1.2"/>`);
    }
  } else {
    const points = n === 17 ? 8 : 5 + (n % 6);
    parts.push(`<polygon points="${star(cx, cy, points, 56, 22 + (n % 4) * 4)}" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="1.5"/>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${12 + (n % 3) * 4}" ${sw} stroke-width="1.2"/>`);
  }
  return parts.join('');
}

let uid = 0;

/** SVG markup for a card face. `card` is a record from data/cards.json. */
export function faceSVG(card, { aspect = DEFAULT_ASPECT, accent = '#c9a45c' } = {}) {
  const h = Math.round(W / aspect);
  const id = `f${++uid}`;
  const cx = W / 2;
  const top = 34;
  const labelY = h - 34;
  const art = { x: 40, y: top + 44, w: W - 80, h: labelY - top - 80 };
  let body = '';
  let header = '';

  if (card.arcana === 'major') {
    header = card.numeral;
    body = majorMotif(card.number, cx, art.y + art.h / 2, accent);
  } else if (card.number <= 10) {
    header = card.number === 1 ? 'ACE' : String(card.number);
    const size = card.number === 1 ? 70 : card.number <= 4 ? 30 : card.number <= 7 ? 25 : 22;
    body = PIPS[card.number].map(([px, py]) => suitGlyph(card.suit, art.x + px * art.w, art.y + py * art.h, size, accent)).join('');
  } else {
    header = { page: 'PAGE', knight: 'KNIGHT', queen: 'QUEEN', king: 'KING' }[card.rank];
    const cy = art.y + art.h / 2 + 10;
    const crown = card.number >= 13
      ? `<polyline points="${cx - 30},${cy - 70} ${cx - 30},${cy - 92} ${cx - 15},${cy - 80} ${cx},${cy - 98} ${cx + 15},${cy - 80} ${cx + 30},${cy - 92} ${cx + 30},${cy - 70} Z" fill="${accent}" fill-opacity="0.15" stroke="${accent}" stroke-width="1.4"/>`
      : card.number === 12
        ? `<path d="M${cx - 34} ${cy - 74} Q ${cx} ${cy - 104} ${cx + 34} ${cy - 74}" fill="none" stroke="${accent}" stroke-width="1.4"/>`
        : `<circle cx="${cx}" cy="${cy - 86}" r="8" fill="none" stroke="${accent}" stroke-width="1.4"/>`;
    body = `<circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="${accent}" stroke-opacity="0.4"/>${crown}${suitGlyph(card.suit, cx, cy, 64, accent)}`;
  }

  const name = card.name.toUpperCase();
  const fontSize = name.length > 18 ? 13 : name.length > 13 ? 15 : 17;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(card.name)}">
  ${frame(h, accent, id)}
  <text x="${cx}" y="${top + 22}" text-anchor="middle" font-family="${SERIF}" font-size="18" letter-spacing="4" fill="${accent}">${esc(header)}</text>
  <line x1="${cx - 30}" y1="${top + 34}" x2="${cx + 30}" y2="${top + 34}" stroke="${accent}" stroke-opacity="0.6"/>
  ${body}
  <line x1="40" y1="${labelY - 26}" x2="${W - 40}" y2="${labelY - 26}" stroke="${accent}" stroke-opacity="0.35"/>
  <text x="${cx}" y="${labelY - 4}" text-anchor="middle" font-family="${SERIF}" font-size="${fontSize}" letter-spacing="2.5" fill="#efe6d2">${esc(name)}</text>
</svg>`;
}

/** SVG markup for the default card back (rotationally symmetric, so reversals are not given away). */
export function backSVG({ aspect = DEFAULT_ASPECT, accent = '#c9a45c' } = {}) {
  const h = Math.round(W / aspect);
  const id = `b${++uid}`;
  const cx = W / 2;
  const cy = h / 2;
  const parts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    parts.push(`<line x1="${r2(cx + 30 * Math.cos(a))}" y1="${r2(cy + 30 * Math.sin(a))}" x2="${r2(cx + 96 * Math.cos(a))}" y2="${r2(cy + 96 * Math.sin(a))}" stroke="${accent}" stroke-opacity="${i % 2 ? 0.3 : 0.65}" stroke-width="0.9"/>`);
  }
  for (const y of [cy - 150, cy + 150]) {
    parts.push(`<polygon points="${star(cx, y, 4, 22, 6, 0)}" fill="${accent}" fill-opacity="0.2" stroke="${accent}" stroke-width="1"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="Card back">
  ${frame(h, accent, id)}
  <rect x="30" y="30" width="${W - 60}" height="${h - 60}" rx="4" fill="none" stroke="${accent}" stroke-opacity="0.3" stroke-dasharray="2 5"/>
  ${parts.join('')}
  <circle cx="${cx}" cy="${cy}" r="100" fill="none" stroke="${accent}" stroke-width="1.4"/>
  <circle cx="${cx}" cy="${cy}" r="106" fill="none" stroke="${accent}" stroke-opacity="0.4"/>
  <polygon points="${star(cx, cy, 8, 64, 30, -90)}" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-width="1.2"/>
  <circle cx="${cx}" cy="${cy}" r="22" fill="#0d0f22" stroke="${accent}" stroke-width="1.4"/>
  <circle cx="${cx}" cy="${cy}" r="5" fill="${accent}"/>
</svg>`;
}

export const svgToDataUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
export { DEFAULT_ASPECT };
