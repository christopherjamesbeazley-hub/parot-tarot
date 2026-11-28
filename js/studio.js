// Deck Studio: upload designs → auto-match → auto-adjust → review → save / export code.

import { loadCatalogue, DEFAULT_THEME, applyDeckTheme } from './deck.js';
import { faceSVG, backSVG, svgToDataUri, DEFAULT_ASPECT } from './card-art.js';
import { assignFiles, matchNameFor } from './matcher.js';
import { MAX_FILE_BYTES, RATIO_PRESETS, decode, analyze, orientedAspect, median, render, deriveTheme } from './image-tools.js';
import { saveDeck, loadDeck, clearDeck } from './deck-store.js';
import { buildManifest, buildThemeCss, buildInstallNotes, exportDeckPackage, exportFullSite, download } from './exporter.js';
import { createCard } from './card-element.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
const GROUPS = [
  ['Major Arcana', (c) => c.arcana === 'major'],
  ['Wands', (c) => c.suit === 'wands'],
  ['Cups', (c) => c.suit === 'cups'],
  ['Swords', (c) => c.suit === 'swords'],
  ['Pentacles', (c) => c.suit === 'pentacles'],
];
const METHOD_LABEL = { name: 'matched by name', number: 'matched by number', sequence: 'matched by number', order: 'placed by file order, please check', manual: 'set by you', saved: 'saved deck', back: 'matched by name' };
const METHOD_DOT = { name: 'name', back: 'name', number: 'number', sequence: 'number', order: 'order', manual: 'manual', saved: 'manual' };

let uidCounter = 0;
const state = {
  catalogue: null, byId: new Map(),
  /** @type {Array<{uid:number,file:File,name:string,matchName:string,previewUrl:string,analysis:object|null,error:string|null,rotation:number,target:string|null,method:string|null,output:{blob:Blob,url:string}|null,renderedFor:string|null,saved:boolean}>} */
  sources: [],
  skipped: 0,
  settings: { ratio: 'auto', customW: 70, customH: 120, fit: 'cover', autoTrim: true, autoRotate: true, width: 640 },
  aspect: DEFAULT_ASPECT,
  theme: { ...DEFAULT_THEME },
  themeTouched: false,
  name: 'My Tarot Deck',
  codeTab: 'json',
};

// ---------- small utilities ----------
/** Two-step confirmation inside the page (works where pop-up dialogs are blocked). */
function armConfirm(btn, prompt, action) {
  const original = btn.textContent;
  let timer = null;
  btn.addEventListener('click', () => {
    if (btn.dataset.armed) {
      clearTimeout(timer);
      delete btn.dataset.armed;
      btn.textContent = original;
      action();
      return;
    }
    btn.dataset.armed = '1';
    btn.textContent = prompt;
    timer = setTimeout(() => { delete btn.dataset.armed; btn.textContent = original; }, 4000);
  });
}

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((err) => { console.error(err); toast(err.message || 'Something went wrong.', 5000); }));
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function toast(msg, ms = 3500) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', role: 'status', textContent: msg });
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}
async function pool(items, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const k = next++; await fn(items[k], k); }
  }));
}
function progress(done, total, label) {
  const box = $('#progress');
  if (total === 0 || done >= total) { box.hidden = true; return; }
  box.hidden = false;
  $('#progress-fill').style.width = `${Math.round((done / total) * 100)}%`;
  $('#progress-text').textContent = `${label} ${done} of ${total}…`;
}

const sourceFor = (target) => state.sources.find((s) => s.target === target) || null;
const assignedSources = () => state.sources.filter((s) => s.target && !s.error);
const faceSources = () => assignedSources().filter((s) => s.target !== 'back');

const defaultArt = new Map();
function defaultFace(id) {
  const key = `${id}|${state.aspect}|${state.theme.accent}`;
  if (!defaultArt.has(key)) defaultArt.set(key, svgToDataUri(faceSVG(state.byId.get(id), { aspect: state.aspect, accent: state.theme.accent })));
  return defaultArt.get(key);
}
function defaultBack() {
  const key = `back|${state.aspect}|${state.theme.accent}`;
  if (!defaultArt.has(key)) defaultArt.set(key, svgToDataUri(backSVG({ aspect: state.aspect, accent: state.theme.accent })));
  return defaultArt.get(key);
}
const backUrl = () => sourceFor('back')?.output?.url || defaultBack();
const faceUrl = (id) => sourceFor(id)?.output?.url || defaultFace(id);

// ---------- adding files ----------
function isImage(file) {
  return (file.type && file.type.startsWith('image/')) || IMAGE_EXT.test(file.name);
}

function makeSource(file, path) {
  return {
    uid: ++uidCounter, file, name: file.name, matchName: matchNameFor(path || file.webkitRelativePath || file.name),
    previewUrl: URL.createObjectURL(file), analysis: null, error: null, rotation: 0,
    target: null, method: null, output: null, renderedFor: null, saved: false,
  };
}

function addFiles(fileList, { forceTarget = null } = {}) {
  const items = [...fileList].map((x) => (x instanceof File ? { file: x, path: x.webkitRelativePath || x.name } : x));
  const accepted = [];
  let skipped = 0;
  for (const { file, path } of items) {
    if (file.name.startsWith('.') || /thumbs\.db$/i.test(file.name)) continue;
    if (!isImage(file) || file.size > MAX_FILE_BYTES || file.size === 0) { skipped++; continue; }
    accepted.push(makeSource(file, path));
  }
  state.skipped += skipped;
  if (skipped) toast(`${skipped} file${skipped > 1 ? 's were' : ' was'} skipped (not an image, empty, or over 30 MB).`, 4500);
  if (!accepted.length) { refresh(); return; }

  if (forceTarget) {
    const src = accepted[0];
    const prev = sourceFor(forceTarget);
    if (prev) { prev.target = null; prev.method = null; }
    src.target = forceTarget;
    src.method = 'manual';
  } else {
    const occupied = new Set(state.sources.filter((s) => s.target).map((s) => s.target));
    const { assigned } = assignFiles(accepted.map((s) => s.matchName), occupied);
    for (const a of assigned) {
      accepted[a.index].target = a.cardId;
      accepted[a.index].method = a.method;
    }
  }
  state.sources.push(...accepted);
  refresh();
  enqueue(() => processSources(accepted));
  return accepted;
}

async function processSources(newSources) {
  let done = 0;
  await pool(newSources, 3, async (src) => {
    try {
      const img = await decode(src.file);
      src.analysis = analyze(img);
      if (src.saved) Object.assign(src.analysis, { trim: { x: 0, y: 0, w: 1, h: 1 }, hasBorder: false, trimmedAspect: src.analysis.width / src.analysis.height });
      img.close?.();
    } catch {
      src.error = 'This file could not be read as an image.';
      src.target = null;
    }
    progress(++done, newSources.length, 'Reading');
  });
  const failed = newSources.filter((s) => s.error).length;
  if (failed) toast(`${failed} image${failed > 1 ? 's' : ''} could not be read and ${failed > 1 ? 'were' : 'was'} left out.`, 5000);
  if (!state.themeTouched) state.theme = deriveTheme(sourceFor('back')?.analysis, faceSources().map((s) => s.analysis).filter(Boolean));
  syncThemeInputs();
  await renderAll();
}

// ---------- adjustment ----------
function computeAspect() {
  const { ratio, customW, customH } = state.settings;
  if (ratio === 'custom') return clampAspect(customW / customH);
  if (RATIO_PRESETS[ratio]) return RATIO_PRESETS[ratio].value;
  const values = faceSources().filter((s) => s.analysis).map((s) => (s.saved ? s.analysis.width / s.analysis.height : orientedAspect(s.analysis, state.settings)));
  const m = median(values);
  return m ? clampAspect(m) : DEFAULT_ASPECT;
}
const clampAspect = (a) => Math.round(Math.min(0.85, Math.max(0.45, Number.isFinite(a) ? a : DEFAULT_ASPECT)) * 10000) / 10000;

function renderKey(src) {
  const s = state.settings;
  return [state.aspect, s.fit, src.rotation, s.autoTrim && !src.saved, s.autoRotate && !src.saved, s.width, s.fit === 'contain' ? state.theme.backTint : ''].join('|');
}

async function renderAll() {
  const before = state.aspect;
  state.aspect = computeAspect();
  if (before !== state.aspect) applyDeckTheme({ aspect: state.aspect, theme: state.theme });
  const todo = assignedSources().filter((s) => s.analysis && s.renderedFor !== renderKey(s));
  let done = 0;
  todo.forEach((s) => tile(s.target)?.classList.add('is-busy'));
  await pool(todo, 3, async (src) => {
    await renderSource(src);
    progress(++done, todo.length, 'Adjusting');
    updateTile(src.target);
  });
  refresh();
}

async function renderSource(src) {
  const key = renderKey(src);
  try {
    const img = await decode(src.file);
    const blob = await render(img, src.analysis, {
      aspect: state.aspect, fit: state.settings.fit, rotation: src.rotation,
      autoTrim: state.settings.autoTrim && !src.saved, autoRotate: state.settings.autoRotate && !src.saved,
      width: state.settings.width, matte: state.theme.backTint,
    });
    img.close?.();
    if (src.output) URL.revokeObjectURL(src.output.url);
    src.output = { blob, url: URL.createObjectURL(blob) };
    src.renderedFor = key;
  } catch (err) {
    console.error(err);
    src.error = 'This image could not be adjusted.';
    src.target = null;
  }
}

/** Move an upload to a card (or the back). Whatever was there goes back to the tray. */
function assign(src, target) {
  if (target === '__remove') { removeSource(src); return; }
  if (!target) { src.target = null; src.method = null; refresh(); return; }
  const prev = sourceFor(target);
  if (prev && prev !== src) { prev.target = null; prev.method = null; }
  src.target = target;
  src.method = 'manual';
  refresh();
  enqueue(() => (src.analysis ? renderAll() : processSources([src])));
}

/** Use a face image as the back of every card (the face keeps its image too). */
function useAsBack(src) {
  const copy = makeSource(src.file, src.matchName);
  Object.assign(copy, { analysis: src.analysis, rotation: src.rotation, saved: src.saved, target: 'back', method: 'manual' });
  const prev = sourceFor('back');
  if (prev) { prev.target = null; prev.method = null; }
  state.sources.push(copy);
  refresh();
  enqueue(renderAll);
}

/** Every card and the back go back to the built-in design; uploads move to the tray. */
function resetAll() {
  let n = 0;
  for (const s of state.sources) if (s.target) { s.target = null; s.method = null; n++; }
  refresh();
  toast(n ? `${n} image${n > 1 ? 's' : ''} moved to the tray. Every card now uses the default design.` : 'Every card already uses the default design.');
}

function removeSource(src) {
  URL.revokeObjectURL(src.previewUrl);
  if (src.output) URL.revokeObjectURL(src.output.url);
  state.sources = state.sources.filter((s) => s !== src);
  enqueue(renderAll);
}

// ---------- UI: slots ----------
const tile = (id) => document.querySelector(`.slot-tile[data-id="${id}"]`);

function buildSlots() {
  const root = $('#slots');
  root.replaceChildren(...GROUPS.map(([title, test]) => {
    const section = document.createElement('section');
    section.className = 'slot-group';
    section.innerHTML = `<h3>${title}</h3><div class="slot-grid"></div>`;
    const grid = section.querySelector('.slot-grid');
    for (const card of state.catalogue.cards.filter(test)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot-tile';
      b.dataset.id = card.id;
      b.innerHTML = `<div class="slot-tile__img"><img alt="" loading="lazy" decoding="async"></div><span class="slot-tile__name"><i class="dot"></i><span>${esc(card.name)}</span></span>`;
      b.addEventListener('click', () => openSlot(card.id));
      grid.append(b);
    }
    return section;
  }));
}

function updateTile(id) {
  if (!id || id === 'back') { updateBack(); return; }
  const t = tile(id);
  if (!t) return;
  const src = sourceFor(id);
  const has = Boolean(src?.output);
  t.classList.toggle('is-empty', !has);
  t.classList.toggle('is-busy', Boolean(src && !src.output && !src.error));
  const img = t.querySelector('img');
  const url = faceUrl(id);
  if (img.getAttribute('src') !== url) img.src = url;
  const dot = has ? METHOD_DOT[src.method] || 'manual' : 'empty';
  t.querySelector('.dot').className = `dot dot--${dot}`;
  const name = state.byId.get(id).name;
  t.setAttribute('aria-label', `${name}: ${has ? `${src.name}, ${METHOD_LABEL[src.method] || 'set'}` : src ? 'processing' : 'default design'}. Change image.`);
}

function updateBack() {
  const box = $('#back-preview');
  let img = box.querySelector('img');
  if (!img) { img = document.createElement('img'); img.alt = 'Card back preview'; box.append(img); }
  img.src = backUrl();
}

function renderTray() {
  const homeless = state.sources.filter((s) => !s.target && !s.error);
  $('#tray').hidden = !homeless.length;
  const empty = state.catalogue.cards.filter((c) => !sourceFor(c.id));
  const filled = state.catalogue.cards.filter((c) => sourceFor(c.id));
  const options = `<option value="">Assign to…</option>
    ${empty.length ? `<optgroup label="Cards without an image">${empty.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>` : ''}
    <optgroup label="Other"><option value="back">Card back${sourceFor('back') ? ' (replace)' : ''}</option><option value="__remove">Remove this upload</option></optgroup>
    ${filled.length ? `<optgroup label="Replace an existing image">${filled.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>` : ''}`;
  $('#tray-list').replaceChildren(...homeless.map((src) => {
    const li = document.createElement('li');
    li.className = 'tray__item';
    li.innerHTML = `<img alt="" src="${src.previewUrl}"><div><div class="name">${esc(src.name)}</div><label class="visually-hidden" for="tray-${src.uid}">Assign ${esc(src.name)}</label><select class="input" id="tray-${src.uid}">${options}</select></div>`;
    li.querySelector('select').addEventListener('change', (e) => assign(src, e.target.value));
    return li;
  }));
}

function renderSummary() {
  const faces = faceSources().filter((s) => s.output).length;
  const ordered = faceSources().filter((s) => s.method === 'order').length;
  const homeless = state.sources.filter((s) => !s.target && !s.error).length;
  const pending = assignedSources().filter((s) => !s.output).length;
  const chips = [
    [`${faces} of 78 cards`, faces === 78 ? 'ok' : faces ? 'warn' : ''],
    [sourceFor('back')?.output ? 'Custom back' : 'Default back', sourceFor('back')?.output ? 'ok' : ''],
    pending ? [`${pending} processing`, ''] : null,
    ordered ? [`${ordered} placed by file order`, 'warn'] : null,
    homeless ? [`${homeless} unplaced upload${homeless > 1 ? 's' : ''}`, 'warn'] : null,
    [`Proportions ${state.aspect.toFixed(3)}`, ''],
  ].filter(Boolean);
  $('#summary').innerHTML = chips.map(([t, k]) => `<span class="chip${k ? ` chip--${k}` : ''}">${esc(t)}</span>`).join('');

  const note = $('#ratio-note');
  if (state.settings.ratio === 'auto') {
    const n = faceSources().filter((s) => s.analysis).length;
    note.textContent = n ? `Detected ${state.aspect.toFixed(3)} (width ÷ height) from ${n} image${n > 1 ? 's' : ''}.` : 'Upload images to detect their proportions.';
  } else note.textContent = `Every card will be ${state.aspect.toFixed(3)} (width ÷ height).`;
  const off = faceSources().filter((s) => s.analysis && !s.saved && Math.abs(orientedAspect(s.analysis, state.settings) - state.aspect) / state.aspect > 0.03).length;
  if (off) note.textContent += ` ${off} image${off > 1 ? 's differ' : ' differs'} and will be ${state.settings.fit === 'cover' ? 'cropped' : 'fitted with a border'}.`;
}

let previewFlipped = true;
function renderPreview() {
  const btn = $('#preview-card');
  const first = state.catalogue.cards.find((c) => sourceFor(c.id)?.output) || state.byId.get('major-00');
  btn.replaceChildren(createCard({ back: backUrl(), face: faceUrl(first.id), alt: first.name, flipped: previewFlipped, eager: true }));
}

function currentDeck() {
  const cards = {};
  for (const s of faceSources()) if (s.output) cards[s.target] = s.output.blob;
  return {
    name: state.name.trim() || 'My Tarot Deck', aspect: state.aspect, fit: state.settings.fit,
    theme: { ...state.theme }, back: sourceFor('back')?.output?.blob || null, cards,
  };
}

const renderCode = debounce(() => {
  const deck = currentDeck();
  const manifest = buildManifest(deck);
  const text = { json: JSON.stringify(manifest, null, 2), css: buildThemeCss(deck), readme: buildInstallNotes(deck, manifest) }[state.codeTab];
  $('#code-output').textContent = text;
}, 120);

function refresh() {
  if (!state.catalogue) return;
  for (const c of state.catalogue.cards) updateTile(c.id);
  updateBack();
  renderTray();
  renderSummary();
  renderPreview();
  renderCode();
  const any = faceSources().some((s) => s.output) || sourceFor('back')?.output;
  for (const id of ['#use-deck', '#export-deck', '#export-site']) $(id).disabled = !any;
}

// ---------- slot editor ----------
let editing = null;
function openSlot(id) {
  editing = id;
  const isBack = id === 'back';
  $('#slot-title').textContent = isBack ? 'Card back' : state.byId.get(id).name;
  renderSlotEditor();
  $('#slot-dialog').showModal();
}

function renderSlotEditor() {
  const id = editing;
  const src = sourceFor(id);
  const isBack = id === 'back';
  $('#slot-preview').replaceChildren(createCard({ back: backUrl(), face: isBack ? backUrl() : faceUrl(id), alt: '', flipped: !isBack, eager: true }));
  const select = $('#slot-source');
  const label = (s) => {
    const where = s.target && s.target !== id ? ` (now on ${s.target === 'back' ? 'card back' : state.byId.get(s.target).name})` : '';
    return `${s.name}${where}`;
  };
  select.innerHTML = `<option value="">${isBack ? 'Default back' : 'Default engraved design'}</option>` +
    state.sources.filter((s) => !s.error).map((s) => `<option value="${s.uid}" ${s === src ? 'selected' : ''}>${esc(label(s))}</option>`).join('');
  document.querySelectorAll('#slot-dialog [data-rotate]').forEach((b) => { b.disabled = !src; });
  $('#slot-reset').disabled = !src;
  $('#slot-reset').textContent = isBack ? 'Use default back' : 'Use default design';
  $('#slot-as-back').hidden = isBack;
  $('#slot-as-back').disabled = !src?.output;
  const info = $('#slot-info');
  if (!src) info.textContent = 'Using the built-in design.';
  else if (!src.analysis) info.textContent = 'Processing…';
  else {
    const a = src.analysis;
    const notes = [`${src.name} · ${a.width} × ${a.height} px`];
    if (state.settings.autoTrim && a.hasBorder && !src.saved) notes.push('border trimmed');
    if (state.settings.autoRotate && !src.saved && (state.settings.autoTrim ? a.trimmedAspect : a.width / a.height) > 1.05) notes.push('turned upright');
    if (src.rotation) notes.push(`rotated ${src.rotation}°`);
    notes.push(METHOD_LABEL[src.method] || '');
    info.textContent = notes.filter(Boolean).join(' · ');
  }
}

function bindSlotEditor() {
  $('#slot-source').addEventListener('change', (e) => {
    const uid = Number(e.target.value);
    const current = sourceFor(editing);
    if (!uid) { if (current) assign(current, ''); }
    else assign(state.sources.find((s) => s.uid === uid), editing);
    enqueue(async () => renderSlotEditor());
  });
  document.querySelectorAll('#slot-dialog [data-rotate]').forEach((b) => b.addEventListener('click', () => {
    const src = sourceFor(editing);
    if (!src) return;
    src.rotation = (((src.rotation + Number(b.dataset.rotate)) % 360) + 360) % 360;
    src.method = 'manual';
    enqueue(async () => { await renderSource(src); refresh(); renderSlotEditor(); });
  }));
  $('#slot-file').addEventListener('change', (e) => {
    if (e.target.files.length) addFiles(e.target.files, { forceTarget: editing });
    e.target.value = '';
    enqueue(async () => renderSlotEditor());
  });
  $('#slot-reset').addEventListener('click', () => {
    const src = sourceFor(editing);
    if (!src) return;
    assign(src, '');
    toast(`${editing === 'back' ? 'Card back' : state.byId.get(editing).name} reset. The image is in the tray if you need it again.`);
    renderSlotEditor();
  });
  $('#slot-as-back').addEventListener('click', () => {
    const src = sourceFor(editing);
    if (!src?.output) return;
    useAsBack(src);
    toast('This image is now the back of every card.');
    enqueue(async () => renderSlotEditor());
  });
  $('#slot-dialog [data-close]').addEventListener('click', () => $('#slot-dialog').close());
  $('#slot-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
}

// ---------- drag & drop (files and folders) ----------
async function filesFromDataTransfer(dt) {
  const items = [...(dt.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!items.length) return [...dt.files].map((file) => ({ file, path: file.name }));
  const out = [];
  const walk = async (entry, path) => {
    if (entry.isFile) {
      const file = await new Promise((res, rej) => entry.file(res, rej));
      out.push({ file, path: `${path}${file.name}` });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e, `${path}${entry.name}/`);
      }
    }
  };
  for (const e of items) await walk(e, '');
  return out;
}

function bindDropzone(el, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('is-over'); });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('is-over'); });
  el.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove('is-over');
    onFiles(await filesFromDataTransfer(e.dataTransfer));
  });
}

// ---------- demo deck ----------
/** Load the bundled Lumen demo deck through the normal upload pipeline, as if the files were dropped in. */
async function loadDemoDeck() {
  const btn = $('#load-demo');
  btn.disabled = true;
  try {
    const base = new URL('../assets/demo-deck/', import.meta.url);
    const res = await fetch(new URL('index.json', base));
    if (!res.ok) throw new Error('The demo deck could not be found on this site.');
    const { files } = await res.json();
    let done = 0;
    const loaded = await Promise.all(files.map(async (name) => {
      const r = await fetch(new URL(name, base));
      if (!r.ok) throw new Error(`Demo image ${name} is missing.`);
      const blob = await r.blob();
      progress(++done, files.length, 'Fetching demo images');
      return new File([blob], name, { type: blob.type || 'image/webp' });
    }));
    if (!state.name || state.name === 'My Tarot Deck') { state.name = 'Lumen demo deck'; $('#deck-name').value = state.name; }
    addFiles(loaded);
    toast('Demo deck loaded. Watch the cards match and adjust, then press Use in Reading Room.');
  } catch (err) {
    toast(err.message, 5000);
  } finally {
    btn.disabled = false;
  }
}

// ---------- settings, theme, actions ----------
function syncThemeInputs() {
  $('#accent').value = state.theme.accent;
  $('#back-tint').value = state.theme.backTint;
  applyDeckTheme({ aspect: state.aspect, theme: state.theme });
}

function bindControls() {
  $('#file-input').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  $('#folder-input').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  $('#back-input').addEventListener('change', (e) => { if (e.target.files.length) addFiles(e.target.files, { forceTarget: 'back' }); e.target.value = ''; });
  bindDropzone($('#dropzone'), (items) => addFiles(items));
  bindDropzone($('#back-drop'), (items) => items.length && addFiles(items.slice(0, 1), { forceTarget: 'back' }));
  // Stop the browser opening an image dropped outside the zones.
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => e.preventDefault());

  const onSettings = () => {
    const s = state.settings;
    s.ratio = $('#ratio').value;
    s.customW = Math.max(1, Number($('#custom-w').value) || 70);
    s.customH = Math.max(1, Number($('#custom-h').value) || 120);
    s.fit = $('#fit').value;
    s.autoTrim = $('#auto-trim').checked;
    s.autoRotate = $('#auto-rotate').checked;
    s.width = Number($('#quality').value);
    $('#custom-ratio-field').hidden = s.ratio !== 'custom';
    enqueue(renderAll);
  };
  for (const id of ['#ratio', '#fit', '#auto-trim', '#auto-rotate', '#quality']) $(id).addEventListener('change', onSettings);
  for (const id of ['#custom-w', '#custom-h']) $(id).addEventListener('input', debounce(onSettings, 400));

  const rerenderMatte = debounce(() => { if (state.settings.fit === 'contain') enqueue(renderAll); }, 600);
  const onColour = () => {
    state.theme = { accent: $('#accent').value, backTint: $('#back-tint').value };
    state.themeTouched = true;
    applyDeckTheme({ aspect: state.aspect, theme: state.theme });
    refresh();
    rerenderMatte();
  };
  $('#accent').addEventListener('input', debounce(onColour, 120));
  $('#back-tint').addEventListener('input', debounce(onColour, 120));
  $('#auto-colours').addEventListener('click', () => {
    state.themeTouched = false;
    state.theme = deriveTheme(sourceFor('back')?.analysis, faceSources().map((s) => s.analysis).filter(Boolean));
    syncThemeInputs();
    refresh();
    rerenderMatte();
  });
  $('#deck-name').addEventListener('input', () => { state.name = $('#deck-name').value; renderCode(); });

  $('#back-preview').addEventListener('click', () => openSlot('back'));
  $('#load-demo').addEventListener('click', loadDemoDeck);
  armConfirm($('#reset-all'), 'Click again to reset all', resetAll);
  $('#preview-card').addEventListener('click', () => { previewFlipped = !previewFlipped; $('#preview-card .card').classList.toggle('is-flipped', previewFlipped); });

  $('#code-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-file]');
    if (!b) return;
    state.codeTab = b.dataset.file;
    document.querySelectorAll('#code-tabs [data-file]').forEach((x) => { const on = x === b; x.setAttribute('aria-selected', String(on)); x.setAttribute('aria-pressed', String(on)); });
    renderCode();
  });
  $('#copy-code').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#code-output').textContent); toast('Copied.'); } catch { toast('Copy failed. Select the text and copy it manually.'); }
  });

  $('#use-deck').addEventListener('click', () => enqueue(async () => {
    const deck = currentDeck();
    await saveDeck({ ...deck, enabled: true });
    $('#publish-note').innerHTML = `Saved in this browser. <a href="./">Open the Reading Room</a> to read with ${esc(deck.name)}.`;
    toast('Your deck is now active in the Reading Room.');
  }));
  $('#export-deck').addEventListener('click', () => enqueue(async () => {
    download(await exportDeckPackage(currentDeck()));
    $('#publish-note').textContent = 'Deck package downloaded. DECK-README.md inside explains where each file goes.';
  }));
  $('#export-site').addEventListener('click', () => enqueue(async () => {
    const file = await exportFullSite(currentDeck(), (p) => progress(Math.round(p * 100), 100, 'Packaging'));
    progress(1, 1, '');
    download(file);
    $('#publish-note').textContent = 'Complete site downloaded with your deck built in. Unzip it and deploy the folder to Netlify (or any static host).';
  }));
  armConfirm($('#reset-deck'), 'Click again to remove everything', () => {
    enqueue(async () => {
      for (const s of state.sources) { URL.revokeObjectURL(s.previewUrl); if (s.output) URL.revokeObjectURL(s.output.url); }
      state.sources = [];
      state.skipped = 0;
      state.themeTouched = false;
      state.theme = { ...DEFAULT_THEME };
      await clearDeck().catch(() => {});
      syncThemeInputs();
      await renderAll();
      $('#publish-note').textContent = 'Cleared. The Reading Room is back to the default deck.';
    });
  });
}

// ---------- restore a deck saved earlier in this browser ----------
async function restoreSaved() {
  const saved = await loadDeck();
  if (!saved || !saved.cards) return;
  const restored = [];
  const add = (blob, target) => {
    if (!(blob instanceof Blob)) return;
    const ext = (blob.type.split('/')[1] || 'webp').replace('jpeg', 'jpg');
    const file = new File([blob], `${target}.${ext}`, { type: blob.type });
    const src = makeSource(file, file.name);
    Object.assign(src, { target, method: 'saved', saved: true, output: { blob, url: URL.createObjectURL(blob) } });
    restored.push(src);
  };
  for (const [id, blob] of Object.entries(saved.cards)) if (state.byId.has(id)) add(blob, id);
  if (saved.back) add(saved.back, 'back');
  state.sources.push(...restored);
  state.name = saved.name || state.name;
  $('#deck-name').value = state.name;
  state.theme = { ...DEFAULT_THEME, ...saved.theme };
  state.themeTouched = true;
  state.settings.fit = saved.fit || 'cover';
  $('#fit').value = state.settings.fit;
  state.aspect = saved.aspect || DEFAULT_ASPECT;
  syncThemeInputs();
  // Mark as already rendered for the current settings so they are not re-encoded.
  for (const s of restored) s.renderedFor = renderKey(s);
  $('#publish-note').textContent = `Loaded “${state.name}” from this browser. Upload more images to change it, or export it.`;
  refresh();
  await enqueue(async () => {
    await pool(restored, 4, async (src) => {
      try {
        const img = await decode(src.file);
        src.analysis = analyze(img);
        Object.assign(src.analysis, { trim: { x: 0, y: 0, w: 1, h: 1 }, hasBorder: false, trimmedAspect: src.analysis.width / src.analysis.height });
        img.close?.();
      } catch { /* keep the saved output as it is */ }
    });
    for (const s of restored) if (s.analysis) s.renderedFor = renderKey(s);
    refresh();
  });
}

// ---------- start ----------
async function init() {
  try {
    state.catalogue = await loadCatalogue();
  } catch (err) {
    $('#slots').innerHTML = `<p class="panel">The card catalogue could not be loaded. Serve the site from a web server (for example <code>npm start</code>) rather than opening the file directly.</p>`;
    return;
  }
  state.byId = new Map(state.catalogue.cards.map((c) => [c.id, c]));
  applyDeckTheme({ aspect: state.aspect, theme: state.theme });
  buildSlots();
  bindControls();
  bindSlotEditor();
  refresh();
  await restoreSaved();
}

init();

// Exposed for automated tests only.
window.__deckStudio = { state, get queue() { return queue; } };
