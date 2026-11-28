// Browser-side image processing for Deck Studio:
// decode → detect scan borders → auto-rotate → fit to the deck's proportions → encode.

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'image/svg+xml'];
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

export const RATIO_PRESETS = {
  tarot: { label: 'Classic tarot (70 × 120 mm)', value: 70 / 120 },
  bridge: { label: 'Bridge (57 × 89 mm)', value: 57 / 89 },
  poker: { label: 'Poker (63 × 88 mm)', value: 63 / 88 },
};

export async function decode(file) {
  if (file.type !== 'image/svg+xml' && 'createImageBitmap' in globalThis) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    if (!img.naturalWidth) throw new Error('empty image');
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const dims = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height });

function smallCanvas(src, max = 360) {
  const { w, h } = dims(src);
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { ctx, cw: c.width, ch: c.height, k };
}

const dist = (d, i, ref) => (d[i + 3] < 24 && ref[3] < 24) ? 0 : Math.abs(d[i] - ref[0]) + Math.abs(d[i + 1] - ref[1]) + Math.abs(d[i + 2] - ref[2]) + Math.abs(d[i + 3] - ref[3]);

/**
 * Inspect an image: uniform border (scan margins, white/black edges), orientation and colours.
 * Returns trim box in fractions of the source so it can be reapplied at full resolution.
 */
export function analyze(src) {
  const { ctx, cw, ch } = smallCanvas(src);
  const { data } = ctx.getImageData(0, 0, cw, ch);
  const px = (x, y) => (y * cw + x) * 4;
  const corners = [px(1, 1), px(cw - 2, 1), px(1, ch - 2), px(cw - 2, ch - 2)].map((i) => [data[i], data[i + 1], data[i + 2], data[i + 3]]);
  const ref = [0, 1, 2, 3].map((k) => Math.round(corners.reduce((s, c) => s + c[k], 0) / 4));
  const spread = Math.max(...corners.map((c) => Math.abs(c[0] - ref[0]) + Math.abs(c[1] - ref[1]) + Math.abs(c[2] - ref[2]) + Math.abs(c[3] - ref[3])));

  let trim = { x: 0, y: 0, w: 1, h: 1 };
  // Only trim margins that look like scanning or export artefacts: white/near-white paper or transparency.
  // Dark or coloured margins are usually part of the design, so they are kept.
  const paper = ref[3] < 24 || (ref[0] > 222 && ref[1] > 222 && ref[2] > 222);
  if (spread < 60 && paper) {
    const TH = 48;
    const rowIsBorder = (y) => { let bad = 0; for (let x = 0; x < cw; x++) if (dist(data, px(x, y), ref) > TH) bad++; return bad <= cw * 0.02; };
    const colIsBorder = (x, y0, y1) => { let bad = 0; for (let y = y0; y <= y1; y++) if (dist(data, px(x, y), ref) > TH) bad++; return bad <= (y1 - y0 + 1) * 0.02; };
    const maxY = Math.floor(ch * 0.2);
    const maxX = Math.floor(cw * 0.2);
    let top = 0; while (top < maxY && rowIsBorder(top)) top++;
    let bottom = ch - 1; while (ch - 1 - bottom < maxY && rowIsBorder(bottom)) bottom--;
    let left = 0; while (left < maxX && colIsBorder(left, top, bottom)) left++;
    let right = cw - 1; while (cw - 1 - right < maxX && colIsBorder(right, top, bottom)) right--;
    // Only trim when there is a real margin; leave a hairline to avoid eating artwork edges.
    if (top + (ch - 1 - bottom) + left + (cw - 1 - right) >= 4 && right > left && bottom > top) {
      trim = { x: left / cw, y: top / ch, w: (right - left + 1) / cw, h: (bottom - top + 1) / ch };
    }
  }

  // Colours: mean, and the average of the most vivid pixels (used for the deck accent).
  let r = 0, g = 0, b = 0, n = 0, vr = 0, vg = 0, vb = 0, vn = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 128) continue;
    const R = data[i], G = data[i + 1], B = data[i + 2];
    r += R; g += G; b += B; n++;
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    const sat = max ? (max - min) / max : 0;
    if (sat > 0.35 && max > 110) { vr += R; vg += G; vb += B; vn++; }
  }
  const { w, h } = dims(src);
  return {
    width: w, height: h, trim, hasBorder: trim.w < 1 || trim.h < 1,
    trimmedAspect: (trim.w * w) / (trim.h * h),
    mean: n ? [r / n, g / n, b / n].map(Math.round) : [20, 22, 50],
    vivid: vn > n * 0.02 ? [vr / vn, vg / vn, vb / vn].map(Math.round) : null,
  };
}

/** Effective portrait aspect (w/h) after auto-rotation. */
export function orientedAspect(analysis, { autoTrim = true, autoRotate = true } = {}) {
  const a = autoTrim ? analysis.trimmedAspect : analysis.width / analysis.height;
  return autoRotate && a > 1.05 ? 1 / a : a;
}

/** Median helper used to pick the deck proportions from the uploads. */
export function median(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

let webpSupported;
async function supportsWebp() {
  if (webpSupported !== undefined) return webpSupported;
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
  webpSupported = blob?.type === 'image/webp';
  return webpSupported;
}

/**
 * Render a card image at the deck's proportions.
 * @param {ImageBitmap|HTMLImageElement} src
 * @param {object} analysis from analyze()
 * @param {{aspect:number, fit:'cover'|'contain', rotation:number, autoTrim:boolean, autoRotate:boolean, width:number, matte:string}} opts
 * @returns {Promise<Blob>}
 */
export async function render(src, analysis, opts) {
  const { aspect, fit = 'cover', rotation = 0, autoTrim = true, autoRotate = true, width = 600, matte = '#0d0f22' } = opts;
  const { w, h } = dims(src);
  const t = autoTrim ? analysis.trim : { x: 0, y: 0, w: 1, h: 1 };
  const sx = t.x * w, sy = t.y * h, sw = t.w * w, sh = t.h * h;
  let rot = ((rotation % 360) + 360) % 360;
  if (autoRotate && sw / sh > 1.05) rot = (rot + 90) % 360;
  const swapped = rot === 90 || rot === 270;
  const ow = swapped ? sh : sw;
  const oh = swapped ? sw : sh;

  const W = width;
  const H = Math.round(width / aspect);
  const scale = fit === 'contain' ? Math.min(W / ow, H / oh) : Math.max(W / ow, H / oh);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (fit === 'contain') { ctx.fillStyle = matte; ctx.fillRect(0, 0, W, H); }
  ctx.translate(W / 2, H / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(src, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);

  const type = (await supportsWebp()) ? 'image/webp' : 'image/png';
  const blob = await new Promise((res) => canvas.toBlob(res, type, 0.86));
  if (!blob) throw new Error('The browser could not encode this image.');
  return blob;
}

// ---- Colour helpers for the deck theme ----
export const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const fromHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Derive accent + back tint from the analyses of the back and faces. */
export function deriveTheme(backAnalysis, faceAnalyses) {
  const vivids = [backAnalysis?.vivid, ...faceAnalyses.map((a) => a.vivid)].filter(Boolean);
  let accent = backAnalysis?.vivid || (vivids.length ? [0, 1, 2].map((k) => median(vivids.map((v) => v[k]))) : [201, 164, 92]);
  // Keep the accent legible on the dark interface.
  while (lum(accent) < 0.45) accent = mix(accent, [255, 248, 230], 0.25);
  const baseMean = backAnalysis?.mean || [0, 1, 2].map((k) => median(faceAnalyses.map((a) => a.mean[k])) ?? 30);
  let tint = mix(baseMean, [10, 12, 30], 0.55);
  while (lum(tint) > 0.16) tint = mix(tint, [8, 9, 22], 0.3);
  return { accent: toHex(accent), backTint: toHex(tint) };
}
