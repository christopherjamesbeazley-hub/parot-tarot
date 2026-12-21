import { loadCatalogue, loadSpreads, loadActiveDeck, applyDeckTheme } from './deck.js';

import { createCard } from './card-element.js';
import { shuffleAnimation, revealFan, drawToSlot } from './animations.js';
import { positionReading, combinedReading } from './interpretation.js';
import * as journal from './journal.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  catalogue: null, byId: new Map(), spreads: [], deck: null,
  spread: null, question: '', reversals: true,
  prepared: [], drawn: [], busy: false, finished: false,
  layout: null, chapter: 0, perspective: 'mirror',
};

// ---------- helpers ----------
function toast(msg, ms = 3200) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', role: 'status', textContent: msg });
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}
const views = ['entrance', 'setup', 'confirmation', 'table'];
function show(view) {
  for (const v of views) $(`#view-${v}`).hidden = v !== view;
  const heading = $(`#view-${view} h2[tabindex], #view-${view} h1`);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  heading?.focus?.({ preventScroll: true });
}
const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };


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

// ---------- init ----------
async function init() {
  try {
    const [catalogue, spreads, deck] = await Promise.all([loadCatalogue(), loadSpreads(), loadActiveDeck()]);
    state.catalogue = catalogue;
    state.byId = new Map(catalogue.cards.map((c) => [c.id, c]));
    state.spreads = spreads;
    state.deck = deck;
  } catch (err) {
    console.error(err);
    $('#deck-badge').textContent = 'The deck could not be loaded. Please refresh, or serve the site from a web server.';
    return;
  }
  applyDeckTheme(state.deck);
  renderHero();
  renderModes();
  bindEvents();
  if (orderId) await confirmPayment();
  else if (location.hash === '#journal') openJournal();

}

const euros = new Intl.NumberFormat('en-IE', {style:'currency', currency:'EUR'});
async function confirmPayment() {
  const title = $('#confirmation-title');
  const detail = $('#confirmation-detail');
  const action = $('#confirmation-action');
  $('#download-confirmation').hidden = true;
  title.textContent = 'Checking your payment…';
  detail.textContent = '';
  action.hidden = true;
  show('confirmation');
  try {
    const saved = await orderApi('status');
    const spread = state.spreads.find(s => s.id === saved.spread);
    title.textContent = 'Payment confirmed';
    detail.textContent = spread.name + ' · Paid ' + euros.format(saved.amountCents / 100);
    $('#confirmation-reference').textContent = 'Order reference: ' + orderId;
    action.textContent = saved.picks.length === spread.positions.length ? 'View your reading' :
      saved.picks.length ? 'Resume your draw' : 'Start your draw';
    const receipt = $('#download-confirmation');
    receipt.hidden = false;
    receipt.onclick = () => downloadText(new Blob([['Parot Tarot · Payment confirmation', spread.name,
      'Paid: ' + euros.format(saved.amountCents / 100), 'Order reference: ' + orderId,
      'Includes one draw and one AI-generated reading. Reopen the order in the browser used at checkout.'].join('\n')],{type:'text/plain;charset=utf-8'}), 'parot-tarot-confirmation.txt');
    action.onclick = () => startReading(saved);
  } catch (error) {
    title.textContent = 'Payment confirmation';
    detail.textContent = error.message;
    action.textContent = 'Check payment again';
    action.onclick = confirmPayment;
  }
  action.hidden = false;
}

function renderHero() {
  const { deck } = state;
  const hero = $('#hero-deck');
  function rotateCards(direction) {
    hero.classList.add('has-rotated');
    for (const card of hero.querySelectorAll('.card')) {
      card.dataset.slot = String((Number(card.dataset.slot) + direction + 3) % 3);
    }
  }
  $('#swap-preview').addEventListener('click', () => rotateCards(1));
  for (const [id, slot] of [['major-00', 0], ['major-01', 2], ['major-17', 1]]) {
    const faceUp = id === 'major-17';
    const card = createCard({ back: deck.back(), face: deck.face(id), flipped: faceUp, eager: true });
    const button = document.createElement('button');
    button.type = 'button';
    card.dataset.slot = String(slot);
    button.className = 'hero-flip';
    button.setAttribute('aria-label', 'Show ' + state.byId.get(id).name);
    button.setAttribute('aria-pressed', String(faceUp));
    const flip = () => button.setAttribute('aria-pressed', String(card.classList.toggle('is-flipped')));
    let start = null;
    let suppressClick = false;
    button.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      start = {id:event.pointerId, x:event.clientX, y:event.clientY};
      button.setPointerCapture(event.pointerId);
    };
    button.onpointercancel = () => { start = null; suppressClick = true; };
    button.onpointerup = event => {
      if (start?.id !== event.pointerId) return;
      const delta = event.clientX - start.x;
      const dx = Math.abs(delta);
      const dy = Math.abs(event.clientY - start.y);
      start = null;
      suppressClick = Math.max(dx, dy) >= 12;
      if (dx >= 32 && dx > dy * 1.3) rotateCards(Math.sign(delta));
    };
    button.onclick = event => {
      if (!suppressClick || event.detail === 0) flip();
    };
    card.append(button);
    hero.append(card);
  }
  const custom = { browser: 'your custom deck (saved in this browser)', package: deck.name, default: 'the engraved default deck' }[deck.source];
  $('#deck-badge').innerHTML = `Reading with ${esc(custom)} · <a href="studio.html">${deck.source === 'default' ? 'Upload your own designs' : 'Edit in Deck Studio'}</a>`;
}

function renderModes() {
  const box = $('#modes');
  state.spreads.forEach((s, i) => {
    const div = document.createElement('div');
    div.className = 'mode';
    div.innerHTML = `<input type="radio" name="mode" id="mode-${s.id}" value="${s.id}" ${i === 0 ? 'checked' : ''}>
      <label for="mode-${s.id}"><em>${s.positions.length} card${s.positions.length > 1 ? 's' : ''} · €${s.priceEur}</em><strong>${esc(s.name)}</strong><span>${esc(s.purpose)}. ${esc(s.description)}</span></label>`;
    box.append(div);
  });
  box.addEventListener('change', updateQuestionLabel);
  updateQuestionLabel();
}
function updateQuestionLabel() {
  const id = new FormData($('#setup-form')).get('mode');
  const s = state.spreads.find((x) => x.id === id);
  $('#order-summary').textContent = s.name + ' · ' + s.positions.length + (s.positions.length === 1 ? ' card' : ' cards') +
    ' · One draw with an AI reading. Total ' + euros.format(s.priceEur) + '.';
  $('#question-label').innerHTML = s?.askQuestion
    ? 'The decision you are weighing <span class="muted">(optional)</span>'
    : 'Your question or theme <span class="muted">(optional)</span>';
}

const params = new URLSearchParams(location.search);
const orderId = params.get('order');
function paymentMessage(message) {
  const box = $('#payment-message');
  box.textContent = message;
  box.hidden = false;
}
async function orderApi(action, fields = {}) {
  const res = await fetch('/.netlify/functions/order', {method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action, order:orderId, session:params.get('session_id'), ...fields})});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || 'Request failed. Please retry.');
  return data;
}
let openingCheckout = false;
async function checkout(spread, question, reversals, button) {
  if (openingCheckout) return;
  openingCheckout = true;
  const label = button.textContent;
  const message = $('#payment-message');
  button.after(message);
  message.hidden = true;
  button.disabled = true;
  button.textContent = 'Opening checkout…';
  function reset() {
    openingCheckout = false;
    button.disabled = false;
    button.textContent = label;
    window.removeEventListener('pageshow', reset);
  }
  window.addEventListener('pageshow', reset);
  try {
    const {url} = await orderApi('start', {spread, question, reversals});
    if (!url) throw Error('Checkout is temporarily unavailable.');
    location.assign(url);
  } catch (err) {
    reset();
    paymentMessage(err.message || 'Unable to open checkout. Please retry.');
  }
}
function bindEvents() {
  $('#begin').addEventListener('click', () => show('setup'));
  document.querySelector('[data-quick="single"]').addEventListener('click', () => {
    $('#mode-single').checked = true;
    updateQuestionLabel();
    show('setup');
  });
  $('#setup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    checkout(fd.get('mode'), $('#question').value.trim(), $('#reversals').checked, e.submitter || e.target.querySelector('[type=submit]'));
  });
  $('#new-reading').addEventListener('click', () => show('setup'));
  $('#save-reading').addEventListener('click', saveReading);
  $('#ai-button').addEventListener('click', requestAi);
  $('#open-journal').addEventListener('click', openJournal);
  document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  addEventListener('resize', debounce(() => {
    if ($('#view-table').hidden || !state.spread) return;
    renderBoard();
    if (!state.finished) renderFan(false);
  }));
}

// ---------- reading flow ----------
async function startReading(saved) {
  const {spread:spreadId, question} = saved;
  const spread = state.spreads.find((s) => s.id === spreadId) || state.spreads[0];
  Object.assign(state, { spread, question, drawn: [], finished: false, busy: true, chapter: 0, perspective: 'mirror' });
  state.prepared = state.catalogue.cards.map(() => ({used:false}));
  show('table');
  $('#table-title').textContent = spread.name;
  const echo = $('#question-echo');
  echo.hidden = !question;
  echo.textContent = question ? `“${question}”` : '';
  $('#reading').hidden = true;
  $('#fan').hidden = true;
  $('#fan-hint').hidden = true;
  $('#deck-zone').hidden = false;
  $('#view-ai-reading').hidden = true;
  $('#ai-output').innerHTML = '';
  $('#ai-button').hidden = true;
  state.analysis = null;
  $('#save-reading').disabled = true;
  renderBoard();
  $('#table-status').textContent = '';

  for (const pick of saved.picks) {
    state.prepared[pick.slot].used = true;
    const index = state.drawn.length;
    const d = {card:state.byId.get(pick.id), reversed:pick.reversed, position:spread.positions[index]};
    state.drawn.push(d);
    placeInSlot(d,index);
  }
  if (saved.picks.length === spread.positions.length) {
    completeReading(saved.analysis);
    return;
  }
  const stack = $('#stack');
  stack.hidden = false;
  stack.replaceChildren(...Array.from({ length: 7 }, () => createCard({ back: state.deck.back(), eager: true })));
  stack.style.setProperty('--fan-w', `${fanCardWidth()}px`);
  await shuffleAnimation(stack);
  stack.hidden = true;
  state.busy = false;
  renderFan(true);
  updateStatus();
}

function updateStatus(text) {
  if (text) { $('#table-status').textContent = text; return; }
  const { spread, drawn } = state;
  const left = spread.positions.length - drawn.length;
  $('#table-status').textContent = left
    ? `Card ${drawn.length + 1} of ${spread.positions.length}: ${spread.positions[drawn.length].name.replace(/^\d+\s·\s/, '')}`
    : 'Your reading is complete.';
}

function computeLayout() {
  const { spread, deck } = state;
  const board = $('#board');
  const avail = Math.min(board.parentElement.clientWidth, 1100);
  const maxX = Math.max(...spread.positions.map((p) => p.x));
  const maxY = Math.max(...spread.positions.map((p) => p.y));
  const gapX = 1.15;
  const labelSpace = 44;
  let cw = Math.min(170, avail / (maxX * gapX + 1));
  // Keep tall spreads within view where possible, without making cards too small to read.
  if (maxY > 0) {
    const maxH = Math.max(420, innerHeight * 0.95);
    const byHeight = (maxH - (maxY + 1) * labelSpace) / ((maxY + 1) / deck.aspect);
    cw = Math.max(Math.min(cw, byHeight), Math.min(64, cw));
  }
  cw = Math.floor(cw);
  const ch = cw / deck.aspect;
  const unitX = cw * gapX;
  const unitY = ch + labelSpace;
  return { cw, ch, unitX, unitY, width: maxX * unitX + cw, height: maxY * unitY + ch + labelSpace };
}

function renderBoard() {
  const L = (state.layout = computeLayout());
  const board = $('#board');
  board.style.width = `${Math.ceil(L.width)}px`;
  board.style.height = `${Math.ceil(L.height)}px`;
  board.style.setProperty('--cw', `${L.cw}px`);
  board.replaceChildren(...state.spread.positions.map((p, i) => {
    const slot = document.createElement('div');
    slot.className = `slot${p.rotate ? ' slot--rot' : ''}`;
    slot.style.left = `${p.x * L.unitX}px`;
    slot.style.top = `${p.y * L.unitY}px`;
    slot.dataset.index = i;
    const label = state.spread.positions.length > 1 ? p.name : '';
    slot.innerHTML = `<div class="slot__frame" aria-hidden="true">${state.spread.id === 'celtic-cross' ? i + 1 : ''}</div>${label ? `<div class="slot__label">${esc(label)}</div>` : ''}`;
    return slot;
  }));
  state.drawn.forEach((d, i) => placeInSlot(d, i));
}

function placeInSlot(d, i) {
  const slot = $(`#board .slot[data-index="${i}"]`);
  slot.querySelector('.card')?.remove();
  const el = createCard({ back: state.deck.back(), face: state.deck.face(d.card.id), alt: `${d.card.name}${d.reversed ? ', reversed' : ''}`, reversed: d.reversed, flipped: true, eager: true });
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${d.position.name}: ${d.card.name}${d.reversed ? ', reversed' : ''}. Open details.`);
  const open = () => openInspect(i);
  el.addEventListener('click', open);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  slot.prepend(el);
}

const fanCardWidth = () => Math.round(Math.max(58, Math.min(96, $('#deck-zone').clientWidth * 0.1)));

function renderFan(animate) {
  const fan = $('#fan');
  const track = $('#fan-track');
  fan.hidden = false;
  $('#fan-hint').hidden = false;
  const remaining = state.prepared.map((e, i) => ({ ...e, i })).filter((e) => !e.used);
  const n = remaining.length;
  const W = fan.clientWidth;
  const fw = fanCardWidth();
  const narrow = W < 640;
  let step = n > 1 ? (W - fw) / (n - 1) : 0;
  step = Math.max(step, narrow ? 15 : 9);
  const trackW = step * (n - 1) + fw;
  const scrolls = trackW > W + 1;
  const span = scrolls ? 16 : 54;
  fan.classList.toggle('fan--scroll', scrolls);
  track.style.width = `${Math.max(trackW, W)}px`;
  const offset = scrolls ? 0 : (W - trackW) / 2;
  fan.style.setProperty('--fan-w', `${fw}px`);

  const buttons = remaining.map((e, k) => {
    const t = n > 1 ? k / (n - 1) : 0.5;
    const angle = (t - 0.5) * span;
    const lift = (2 * t - 1) ** 2 * (scrolls ? 6 : 26);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fan__card';
    b.style.left = `${offset + k * step}px`;
    b.style.zIndex = String(k + 1);
    b.style.setProperty('--t', `translateY(${lift}px) rotate(${angle}deg)`);
    b.tabIndex = k === Math.floor(n / 2) ? 0 : -1;
    b.dataset.prep = e.i;
    b.setAttribute('aria-label', `Face-down card ${k + 1} of ${n}`);
    b.append(createCard({ back: state.deck.back(), eager: k < 30 }));
    return b;
  });
  track.replaceChildren(...buttons);
  if (scrolls) fan.scrollLeft = (trackW - W) / 2;
  if (animate) revealFan(buttons);
}

function onFanKey(e) {
  const b = e.target.closest('.fan__card');
  if (!b) return;
  const all = [...$('#fan-track').children];
  const i = all.indexOf(b);
  let next = null;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = all[Math.min(all.length - 1, i + 1)];
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = all[Math.max(0, i - 1)];
  if (e.key === 'Home') next = all[0];
  if (e.key === 'End') next = all[all.length - 1];
  if (next) {
    e.preventDefault();
    b.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

async function onFanClick(e) {
  const b = e.target.closest('.fan__card');
  if (!b || state.busy || state.finished) return;
  state.busy = true;
  const prep = state.prepared[Number(b.dataset.prep)];
  try {
    const result = await orderApi('pick',{slot:Number(b.dataset.prep),index:state.drawn.length});
    Object.assign(prep,result.picks[state.drawn.length],{used:true});
  } catch (err) {state.busy = false; paymentMessage(err.message); return;}
  const index = state.drawn.length;
  const position = state.spread.positions[index];
  const card = state.byId.get(prep.id);
  const d = { card, reversed: prep.reversed, position };
  const slot = $(`#board .slot[data-index="${index}"]`);

  b.style.visibility = 'hidden';
  await drawToSlot({
    fromEl: b, toEl: slot.querySelector('.slot__frame'), back: state.deck.back(), face: state.deck.face(card.id),
    alt: card.name, reversed: prep.reversed, rotate: position.rotate || 0, finalWidth: state.layout.cw,
  });
  state.drawn.push(d);
  placeInSlot(d, index);
  updateStatus();
  announce(`${position.name}: ${card.name}${prep.reversed ? ', reversed' : ''}.`);

  if (state.drawn.length === state.spread.positions.length) {
    completeReading();
  } else {
    const wasFocused = document.activeElement === b;
    renderFan(false);
    if (wasFocused) $('#fan-track .fan__card[tabindex="0"]')?.focus();
  }
  state.busy = false;
}

function completeReading(savedAnalysis) {
    $('#view-ai-reading').hidden = false;
    state.finished = true;
    updateStatus();
    $('#fan').hidden = true;
    $('#fan-hint').hidden = true;
    $('#deck-zone').hidden = true;
    renderReading();
    $('#reading').hidden = false;
    $('#reading').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (savedAnalysis) renderAi(savedAnalysis);
    else requestAi();
}

let liveRegion;
function announce(text) {
  liveRegion ??= Object.assign(document.body.appendChild(document.createElement('div')), { className: 'visually-hidden' });
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.textContent = text;
}

// ---------- interpretation ----------
function renderReading() {
  const tl = $('#timeline');
  tl.replaceChildren(...state.drawn.map((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.id = `tab-${i}`;
    b.setAttribute('aria-controls', 'chapter');
    b.innerHTML = `<img src="${state.deck.face(d.card.id)}" alt=""><span>${esc(d.position.name.replace(/^\d+\s·\s/, ''))}</span>`;
    b.addEventListener('click', () => setChapter(i));
    b.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); setChapter(Math.min(state.drawn.length - 1, i + 1), true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setChapter(Math.max(0, i - 1), true); }
    });
    return b;
  }));
  tl.hidden = state.drawn.length < 2;
  setChapter(0);
  renderCombined();
}

function setChapter(i, focusTab = false) {
  state.chapter = i;
  document.querySelectorAll('#timeline [role="tab"]').forEach((t, k) => {
    t.setAttribute('aria-selected', String(k === i));
    t.tabIndex = k === i ? 0 : -1;
  });
  if (focusTab) $(`#tab-${i}`)?.focus();
  document.querySelectorAll('#board .slot').forEach((s, k) => s.classList.toggle('is-active', k === i && state.drawn.length > 1));
  const d = state.drawn[i];
  const r = positionReading(d.card, d.reversed, d.position);
  const chapter = $('#chapter');
  chapter.setAttribute('aria-labelledby', `tab-${i}`);
  chapter.innerHTML = `<div class="chapter">
      <div class="chapter__card"></div>
      <div>
        <p class="chapter__pos">${esc(r.position)}</p>
        <h3>${esc(r.title)}</h3>
        <p class="muted">${r.orientation} · ${esc(r.prompt)}</p>
        <p>${esc(r.meaning)}</p>
        <ul class="tags">${r.keywords.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
        <div class="switch" role="group" aria-label="Perspective">
          <button type="button" data-p="mirror" aria-pressed="${state.perspective === 'mirror'}">The Mirror</button>
          <button type="button" data-p="window" aria-pressed="${state.perspective === 'window'}">The Window</button>
        </div>
        <p class="reflect" id="perspective-text">${esc(state.perspective === 'mirror' ? r.mirror : r.window)}</p>
        <details><summary>Symbolism and history</summary>
          <p>${esc(r.symbolism)}</p>
          <p class="small muted">${esc(d.card.history)}</p>
          <p class="small muted">${esc(r.source)}</p>
        </details>
        <p style="margin-top:16px"><strong>To reflect on:</strong> ${esc(r.question)}</p>
        ${state.drawn.length > 1 ? `<div class="reading__actions">
          <button class="btn btn--small" type="button" data-step="-1" ${i === 0 ? 'disabled' : ''}>Previous card</button>
          <button class="btn btn--small" type="button" data-step="1" ${i === state.drawn.length - 1 ? 'disabled' : ''}>Next card</button></div>` : ''}
      </div></div>`;
  chapter.querySelector('.chapter__card').append(createCard({ back: state.deck.back(), face: state.deck.face(d.card.id), alt: `${d.card.name}${d.reversed ? ', reversed' : ''}`, reversed: d.reversed, flipped: true, eager: true }));
  chapter.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
    state.perspective = b.dataset.p;
    chapter.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('#perspective-text').textContent = state.perspective === 'mirror' ? r.mirror : r.window;
  }));
  chapter.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => setChapter(i + Number(b.dataset.step))));
}

function renderCombined() {
  const c = combinedReading(state.drawn, state.spread);
  $('#combined').innerHTML = `
    <h3>${state.drawn.length > 1 ? 'The reading as a whole' : 'Today'}</h3>
    <p class="lede" style="font-size:var(--step-1)">${esc(c.summary)}</p>
    ${c.paragraphs.length ? `<ol class="small">${c.paragraphs.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}
    ${c.connections.length ? `<h4 style="font-family:var(--font-display);font-weight:500;font-size:var(--step-1);margin:20px 0 8px">Connections</h4>
      <ul class="connections">${c.connections.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : ''}
    ${c.note ? `<p class="small muted" style="margin-top:16px">${esc(c.note)}</p>` : ''}
    <p class="reflect" style="margin-top:20px">${esc(c.reflection)}</p>`;
}

function openInspect(i) {
  const d = state.drawn[i];
  const r = positionReading(d.card, d.reversed, d.position);
  $('#inspect-title').textContent = d.card.name;
  const body = $('#inspect-body');
  body.innerHTML = `<div class="inspect"><div class="inspect__card"></div><div>
      <p class="chapter__pos">${esc(r.position)}</p>
      <p class="muted">${r.orientation} · ${esc(r.prompt)}</p>
      <p>${esc(r.meaning)}</p>
      <ul class="tags">${r.keywords.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
      <p>${esc(r.symbolism)}</p>
      ${state.finished ? `<button class="btn btn--small" type="button" id="goto-chapter">Read this chapter</button>` : ''}
    </div></div>`;
  body.querySelector('.inspect__card').append(createCard({ back: state.deck.back(), face: state.deck.face(d.card.id), alt: d.card.name, reversed: d.reversed, flipped: true, eager: true }));
  body.querySelector('#goto-chapter')?.addEventListener('click', () => {
    $('#inspect-dialog').close();
    setChapter(i);
    $('#chapter').scrollIntoView({ block: 'start' });
  });
  $('#inspect-dialog').showModal();
}

// ---------- AI ----------
async function requestAi() {
  const out = $('#ai-output');
  const btn = $('#ai-button');
  btn.hidden = true;
  btn.disabled = true;
  out.innerHTML = '<p class="muted">Composing a reflection…</p>';
  try {
    const data = await orderApi('read');
    renderAi(data.analysis);
  } catch (err) {
    console.warn('AI reflection unavailable:', err.message);
    out.innerHTML = '<h4>Card guide for your draw</h4>' + state.drawn.map(({card, reversed, position}) =>
      '<p><strong>' + esc(position.name) + ': ' + esc(card.name) + (reversed ? ' (reversed)' : '') + '.</strong> ' +
      esc(reversed ? card.reversed : card.upright) + '</p>').join('') +
      '<p class="muted">' + esc(err.message) + ' Your cards are saved. Retry the AI reading with this order.</p>';
    btn.disabled = false;
    btn.hidden = false;
  }
}

function renderAi(a) {
  state.analysis = a;
  $('#save-reading').disabled = false;
  const out = $('#ai-output');
    out.innerHTML = `<h4>The central theme</h4><p>${esc(a.centralTheme)}</p>
      <h4>Individual cards</h4>${a.cards.map((c) => `<p><strong>${esc(c.position)}: ${esc(c.card)}.</strong> ${esc(c.text)}</p>`).join('')}
      <h4>Connections</h4><p>${esc(a.connections)}</p>
      <h4>Alternative interpretations</h4><ul>${a.alternatives.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h4>The reflection</h4><p class="reflect">${esc(a.reflection)}</p>
      <h4>A practical perspective</h4><p>${esc(a.practical)}</p>
      <p class="small muted">Use this reading as a prompt for your own reflection.</p>`;
}

// ---------- journal ----------
function saveReading() {
  try {
    journal.saveEntry({
      orderId, analysis: state.analysis,
      spreadId: state.spread.id,
      spreadName: state.spread.name,
      question: state.question,
      cards: state.drawn.map((d) => ({ id: d.card.id, name: d.card.name, reversed: d.reversed, position: d.position.name })),
    });
    $('#save-reading').disabled = true;
    toast('Saved to your journal in this browser.');
  } catch (err) {
    toast(err.message, 5000);
  }
}

function downloadText(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href:url, download:filename});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function openJournal() {
  renderJournal();
  const dlg = $('#journal-dialog');
  if (!dlg.dataset.bound) {
    dlg.dataset.bound = '1';
    $('#journal-search').addEventListener('input', debounce(renderJournal, 120));
    $('#journal-export').addEventListener('click', () => {
      downloadText(journal.exportJournal(), `tarot-journal-${new Date().toISOString().slice(0, 10)}.txt`);
    });
    armConfirm($('#journal-clear'), 'Click again to delete all', () => { journal.clearJournal(); renderJournal(); toast('Journal cleared.'); });
  }
  dlg.showModal();
}

function renderJournal() {
  const q = $('#journal-search').value.trim().toLowerCase();
  const all = journal.listEntries();
  const entries = all.filter((e) => !q || [e.question, e.note, e.spreadName, ...e.cards.map((c) => c.name)].join(' ').toLowerCase().includes(q));
  const recurring = journal.recurringCards(all);
  $('#journal-recurring').textContent = recurring.length
    ? `Recurring cards: ${recurring.map(([id, n]) => `${state.byId.get(id)?.name} (${n}×)`).join(', ')}`
    : '';
  const list = $('#journal-list');
  if (!entries.length) {
    list.innerHTML = `<li class="muted">${all.length ? 'No readings match your search.' : 'No saved readings yet.'}</li>`;
    return;
  }
  list.replaceChildren(...entries.map((e) => {
    const li = document.createElement('li');
    li.className = 'journal-entry';
    li.innerHTML = `<header><strong>${esc(e.spreadName)}</strong><span class="small muted">${new Date(e.date).toLocaleString()}</span></header>
      ${e.question ? `<p class="question-echo" style="margin:6px 0 0">“${esc(e.question)}”</p>` : ''}
      <p class="cards-line">${e.cards.map((c) => `${esc(c.position.replace(/^\d+\s·\s/, ''))}: ${esc(c.name)}${c.reversed ? ' (reversed)' : ''}`).join(' · ')}</p>
      ${e.analysis ? '<details class="full-reading"><summary class="btn">View full AI reading</summary><div class="journal-text"></div></details>' : '<p class="small muted">Saved cards only. To add the interpretation, reopen the original order and save the completed reading.</p>'}
      <label class="small muted" for="note-${e.id}">Notes${e.reflectedAt ? ` · last reflected ${new Date(e.reflectedAt).toLocaleDateString()}` : ''}</label>
      <textarea class="input" id="note-${e.id}" rows="2">${esc(e.note)}</textarea>
      <div class="reading__actions" style="margin-top:8px"><button class="btn btn--small btn--danger" type="button">Delete</button></div>`;
    li.querySelector('textarea').addEventListener('change', (ev) => journal.updateNote(e.id, ev.target.value));
    const output = li.querySelector('.journal-text');
    if (output) output.textContent = journal.readingText({...e, note:''});
    const actions = li.querySelector('.reading__actions');
    const save = Object.assign(document.createElement('button'), {type:'button', className:'btn btn--small', textContent:e.analysis ? 'Download reading (.txt)' : 'Download cards (.txt)'});
    save.addEventListener('click', () => {
      const text = journal.readingText({...e, note:li.querySelector('textarea').value});
      downloadText(new Blob([text], {type:'text/plain;charset=utf-8'}), `tarot-${e.spreadId}-${e.date.slice(0,10)}.txt`);
    });
    actions.prepend(save);
    li.querySelector('.btn--danger').addEventListener('click', () => { journal.deleteEntry(e.id); renderJournal(); });
    return li;
  }));
}

$('#fan-track').addEventListener('click', onFanClick);
$('#fan-track').addEventListener('keydown', onFanKey);
init();
