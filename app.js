import { CONFIG } from './config.js';
import { createSupabaseBackend, createLocalBackend } from './db.js';
import { SEED_LISTS, SEED_STAPLES, SEED_RECIPES, SEED_PEOPLE } from './seed.js';
import { nightshadeHit, nightshadeStatus, parseRecipe, ingredientLines } from './logic.js';

// ---------- Hulpjes ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() :
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const now = () => new Date().toISOString();
const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at).localeCompare(String(b.created_at));
const lc = (s) => String(s || '').trim().toLowerCase();
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('gl-' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('gl-' + k, JSON.stringify(v)),
};

let backend = null;
const S = { lists: [], categories: [], items: [], recipes: [], people: [] };
const ui = {
  view: LS.get('view', 'lists'),
  listId: LS.get('listId', null),
  collapsed: new Set(LS.get('collapsed', [])),
  recipeFilter: 'alles',
  recipeSearch: '',
};
const saveUi = () => { LS.set('view', ui.view); LS.set('listId', ui.listId); LS.set('collapsed', [...ui.collapsed]); };

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- Opslaan (eerst lokaal, dan database) ----------
function applyLocal(table, type, row) {
  const arr = S[table];
  const i = arr.findIndex((x) => x.id === row.id);
  if (type === 'delete') { if (i >= 0) arr.splice(i, 1); }
  else if (i >= 0) arr[i] = { ...arr[i], ...row };
  else arr.push(row);
}
async function guard(p) {
  try { await p; } catch (e) { console.error(e); toast('Opslaan mislukt: ' + e.message); await reload(); }
}
function add(table, rows) {
  rows = Array.isArray(rows) ? rows : [rows];
  rows.forEach((r) => { r.id ||= uid(); r.created_at ||= now(); applyLocal(table, 'upsert', r); });
  render(); return guard(backend.insert(table, rows));
}
function patch(table, id, p) {
  applyLocal(table, 'upsert', { id, ...p }); render();
  return guard(backend.update(table, id, p));
}
function del(table, ids) {
  ids = Array.isArray(ids) ? ids : [ids];
  if (!ids.length) return;
  ids.forEach((id) => applyLocal(table, 'delete', { id }));
  if (table === 'lists') {
    S.categories = S.categories.filter((c) => !ids.includes(c.list_id));
    S.items = S.items.filter((i) => !ids.includes(i.list_id));
  }
  if (table === 'categories') S.items.forEach((i) => { if (ids.includes(i.category_id)) i.category_id = null; });
  render(); return guard(backend.remove(table, ids));
}
async function reload() {
  const data = await backend.loadAll();
  Object.assign(S, data);
  render();
}

// ---------- Startgegevens ----------
async function seed() {
  const people = SEED_PEOPLE.map((name, i) => ({ id: uid(), name, sort: i, created_at: now() }));
  const lists = []; const cats = []; const keyed = {};
  SEED_LISTS.forEach((l, i) => {
    const row = { id: uid(), name: l.name, emoji: l.emoji, kind: l.kind, pinned: !!l.pinned, sort: i, created_at: now(), target_list_id: null };
    if (l.key) keyed[l.key] = row;
    lists.push(row);
    (l.cats || []).forEach(([name, emoji], j) => cats.push({ id: uid(), list_id: row.id, name, emoji, sort: j, created_at: now() }));
  });
  const shop = keyed.shop; const staples = keyed.staples;
  const staplesRow = { ...staples }; staples.target_list_id = shop.id;
  const items = SEED_STAPLES.map(([text, cat], i) => ({
    id: uid(), list_id: staples.id, text, done: false, sort: i, created_at: now(),
    category_id: (cats.find((c) => c.list_id === shop.id && c.name === cat) || {}).id || null,
  }));
  const recipes = [];
  for (const [grp, names] of Object.entries(SEED_RECIPES)) {
    names.forEach((name) => recipes.push({ id: uid(), name, grp, nightshade: 'auto', side: '', ingredients: '', notes: '', url: '', planned: false, created_at: now() }));
  }
  await backend.insert('people', people);
  await backend.insert('lists', lists.map((l) => (l.id === staples.id ? staplesRow : l)));
  await backend.update('lists', staples.id, { target_list_id: shop.id });
  await backend.insert('categories', cats);
  await backend.insert('items', items);
  await backend.insert('recipes', recipes);
}

// ---------- Afgeleide gegevens ----------
const listById = (id) => S.lists.find((l) => l.id === id);
const sortedLists = () => [...S.lists].sort((a, b) => (b.pinned - a.pinned) || bySort(a, b));
const catsOf = (listId) => S.categories.filter((c) => c.list_id === listId).sort(bySort);
const itemsOf = (listId) => S.items.filter((i) => i.list_id === listId);
const openCount = (l) => l.kind === 'staples' ? itemsOf(l.id).length : itemsOf(l.id).filter((i) => !i.done).length;
const shopList = () => S.lists.find((l) => l.kind === 'shop' && lc(l.name) === 'shoppen') || S.lists.find((l) => l.kind === 'shop');
const onTarget = (staple, target) => target && S.items.some((i) => i.list_id === target.id && !i.done && lc(i.text) === lc(staple.text));
const catMemory = LS.get('catmem', {});
function rememberCat(listId, text, catId) { catMemory[listId + '|' + lc(text)] = catId; LS.set('catmem', catMemory); }

// ---------- Scherm ----------
let renderQueued = false;
function render() {
  if (renderQueued) return; renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; draw(); });
}

function draw() {
  if (ui.view === 'list' && !listById(ui.listId)) ui.view = 'lists';
  document.body.dataset.view = ui.view;
  $('#sidebar').innerHTML = sidebarHtml();
  $('#tabs').innerHTML = tabsHtml();
  const key = ui.view + '|' + (ui.view === 'list' ? ui.listId : '');
  const main = $('#main');
  if (main.dataset.key !== key) {
    main.dataset.key = key;
    main.innerHTML = shellHtml();
    main.scrollTop = 0;
    mountShell();
  }
  const body = $('#body');
  if (body) body.innerHTML = bodyHtml();
  const head = $('#headTitle');
  if (head && ui.view === 'list') { const l = listById(ui.listId); head.innerHTML = `${esc(l.emoji)} ${esc(l.name)}`; }
}

function sidebarHtml() {
  const lists = sortedLists();
  const rec = S.recipes.filter((r) => r.planned).length;
  return `
    <div class="side-title">Lijsten</div>
    ${lists.map((l) => `
      <button class="side-item ${ui.view === 'list' && ui.listId === l.id ? 'active' : ''}" data-go-list="${l.id}">
        <span class="side-emoji">${esc(l.emoji) || '📝'}</span>
        <span class="side-name">${esc(l.name)}</span>
        <span class="count">${openCount(l)}</span>
      </button>`).join('')}
    <div class="side-title">Meer</div>
    <button class="side-item ${ui.view === 'recipes' ? 'active' : ''}" data-go="recipes"><span class="side-emoji">🍽️</span><span class="side-name">Gerechten</span>${rec ? `<span class="count blue">${rec}</span>` : ''}</button>
    <button class="side-item ${ui.view === 'settings' ? 'active' : ''}" data-go="settings"><span class="side-emoji">⚙️</span><span class="side-name">Instellingen</span></button>
    ${backend?.mode === 'demo' ? '<div class="demo-badge">Demo: alleen op dit apparaat</div>' : ''}`;
}

function tabsHtml() {
  const t = (v, icon, label) => `<button class="tab ${ui.view === v || (v === 'lists' && ui.view === 'list') ? 'active' : ''}" data-go="${v}"><span>${icon}</span>${label}</button>`;
  return t('lists', '📋', 'Lijsten') + t('recipes', '🍽️', 'Gerechten') + t('settings', '⚙️', 'Instellingen');
}

function shellHtml() {
  if (ui.view === 'lists') return `<header class="bar"><h1>Lijsten</h1></header><div id="body" class="pad"></div>`;
  if (ui.view === 'recipes') return `
    <header class="bar"><h1>🍽️ Gerechten</h1><button class="bar-btn" id="newRecipe">+ Gerecht</button></header>
    <div class="pad">
      <input id="rSearch" class="field" type="search" placeholder="Zoek een gerecht…" value="${esc(ui.recipeSearch)}">
      <div class="chips" id="rFilters"></div>
    </div>
    <div id="body" class="pad tight"></div>`;
  if (ui.view === 'settings') return `<header class="bar"><h1>⚙️ Instellingen</h1></header><div id="body" class="pad"></div>`;
  const l = listById(ui.listId);
  const target = l.kind === 'staples' ? listById(l.target_list_id) : null;
  const catList = l.kind === 'staples' ? (target ? catsOf(target.id) : []) : catsOf(l.id);
  const lastCat = LS.get('lastcat-' + l.id, '');
  return `
    <header class="bar">
      <button class="bar-back" data-go="lists" aria-label="Terug">‹</button>
      <h1 id="headTitle"></h1>
      <button class="bar-btn icon" id="listMenu" aria-label="Menu">⋯</button>
    </header>
    <form class="addbar" id="addForm" autocomplete="off">
      <span class="plus">⊕</span>
      <input id="addText" placeholder="${l.kind === 'tasks' ? 'Nieuwe taak' : l.kind === 'staples' ? 'Nieuw standaard product' : 'Nieuw item'}" enterkeyhint="done">
      ${l.kind === 'tasks' ? `<select id="addWho" class="mini"><option value="">Iedereen</option>${S.people.sort(bySort).map((p) => `<option ${LS.get('lastwho', '') === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}
      ${catList.length ? `<select id="addCat" class="mini"><option value="">Overig</option>${catList.map((c) => `<option value="${c.id}" ${lastCat === c.id ? 'selected' : ''}>${esc(c.emoji)} ${esc(c.name)}</option>`).join('')}</select>` : ''}
      <button class="addbtn" type="submit">Voeg toe</button>
    </form>
    ${l.kind === 'staples' ? `<p class="hint pad">Is iets op? Tik op <b>+ Op lijst</b>, dan komt het op <b>${esc(target?.name || '(kies een lijst in ⋯)')}</b>. Nog een keer tikken haalt het er weer af.</p>` : ''}
    ${l.kind !== 'staples' && S.lists.some((x) => x.kind === 'staples' && x.target_list_id === l.id) ? `<div class="pad tight"><button class="ghost" id="openStaples">🔁 Standaard boodschappen aanvinken</button></div>` : ''}
    <div id="body" class="pad tight"></div>`;
}

function mountShell() {
  if (ui.view === 'list') {
    const l = listById(ui.listId);
    const form = $('#addForm'); const input = $('#addText'); const cat = $('#addCat');
    input.addEventListener('input', () => {
      const mem = catMemory[(l.kind === 'staples' ? l.target_list_id : l.id) + '|' + lc(input.value)];
      if (cat && mem && [...cat.options].some((o) => o.value === mem)) cat.value = mem;
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const lines = input.value.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
      if (!lines.length) return;
      const catId = cat ? cat.value || null : null;
      const who = $('#addWho') ? $('#addWho').value || null : null;
      if (cat) LS.set('lastcat-' + l.id, cat.value);
      if ($('#addWho')) LS.set('lastwho', $('#addWho').value);
      add('items', lines.map((text, i) => ({ list_id: l.id, text, category_id: catId, assignee: who, done: false, sort: Date.now() + i })));
      lines.forEach((t) => rememberCat(l.kind === 'staples' ? l.target_list_id : l.id, t, catId));
      input.value = ''; input.focus();
    });
    $('#listMenu').addEventListener('click', () => listMenu(l));
    $('#openStaples')?.addEventListener('click', () => {
      const st = S.lists.find((x) => x.kind === 'staples' && x.target_list_id === l.id);
      go('list', st.id);
    });
  }
  if (ui.view === 'recipes') {
    $('#rSearch').addEventListener('input', (e) => { ui.recipeSearch = e.target.value; render(); });
    $('#newRecipe').addEventListener('click', () => recipeSheet(null));
  }
}

function bodyHtml() {
  if (ui.view === 'lists') return listsOverviewHtml();
  if (ui.view === 'recipes') { $('#rFilters').innerHTML = recipeFiltersHtml(); return recipesHtml(); }
  if (ui.view === 'settings') return settingsHtml();
  const l = listById(ui.listId);
  return l.kind === 'staples' ? staplesHtml(l) : listHtml(l);
}

function listsOverviewHtml() {
  const lists = sortedLists();
  const planned = S.recipes.filter((r) => r.planned);
  return `
    ${planned.length ? `<div class="card plan" data-go="recipes"><b>📅 Volgende week</b><span>${planned.map((r) => esc(r.name)).join(' · ')}</span></div>` : ''}
    ${lists.map((l) => `
      <button class="list-card" data-go-list="${l.id}">
        <span class="lc-emoji">${esc(l.emoji) || '📝'}</span>
        <span class="lc-main"><b>${esc(l.name)}</b><small>${l.kind === 'tasks' ? 'Takenlijst' : l.kind === 'staples' ? 'Standaard boodschappen' : 'Lijst'}${l.pinned ? ' · 📌' : ''}</small></span>
        <span class="count ${l.pinned ? 'blue' : ''}">${openCount(l)}</span>
      </button>`).join('')}
    <button class="ghost" id="addList" data-action="addList">+ Nieuwe lijst</button>`;
}

function sectionHtml(key, title, count, inner, extra = '') {
  const closed = ui.collapsed.has(key);
  return `<section class="sec ${closed ? 'closed' : ''}">
    <div class="sec-head" data-toggle="${esc(key)}"><span>${title} <span class="sec-count">${count}</span></span>${extra}<span class="chev">⌄</span></div>
    ${closed ? '' : `<div class="sec-body">${inner}</div>`}
  </section>`;
}

function itemRow(i, l) {
  const person = i.assignee ? `<span class="who">${esc(i.assignee)}</span>` : '';
  return `<div class="row ${i.done ? 'done' : ''}" data-item="${i.id}">
    <button class="circle" data-check="${i.id}" aria-label="Afvinken"></button>
    <span class="row-text" data-edit="${i.id}">${esc(i.text)}${i.source ? `<small>${esc(i.source)}</small>` : ''}</span>
    ${l.kind === 'tasks' ? `<button class="who-btn" data-who="${i.id}">${person || '<span class="who empty">+ naam</span>'}</button>` : ''}
  </div>`;
}

function listHtml(l) {
  const items = itemsOf(l.id);
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  const cats = catsOf(l.id);
  let html = '';
  for (const c of cats) {
    const its = open.filter((i) => i.category_id === c.id).sort(bySort);
    if (its.length) html += sectionHtml(c.id, `${esc(c.name)} ${esc(c.emoji)}`, its.length, its.map((i) => itemRow(i, l)).join(''));
  }
  const rest = open.filter((i) => !i.category_id || !cats.some((c) => c.id === i.category_id)).sort(bySort);
  if (rest.length) html += sectionHtml(l.id + '-overig', cats.length ? 'Overig' : (l.kind === 'tasks' ? 'Taken' : 'Items'), rest.length, rest.map((i) => itemRow(i, l)).join(''));
  if (!open.length) html += `<div class="empty">Niks meer te doen 🎉</div>`;
  if (done.length) {
    const key = l.id + '-done';
    if (!ui.collapsed.has('open:' + key)) {
      html += `<section class="sec closed"><div class="sec-head muted" data-toggle="open:${key}"><span>Afgevinkt <span class="sec-count">${done.length}</span></span><span class="chev">⌄</span></div></section>`;
    } else {
      html += `<section class="sec"><div class="sec-head muted" data-toggle="open:${key}"><span>Afgevinkt <span class="sec-count">${done.length}</span></span><button class="link" data-clear-done="${l.id}">Wis afgevinkt</button><span class="chev">⌄</span></div>
        <div class="sec-body">${done.map((i) => itemRow(i, l)).join('')}</div></section>`;
    }
  }
  return html;
}

function staplesHtml(l) {
  const target = listById(l.target_list_id);
  const items = itemsOf(l.id);
  const cats = target ? catsOf(target.id) : [];
  const row = (i) => {
    const on = onTarget(i, target);
    return `<div class="row">
      <span class="row-text" data-edit="${i.id}">${esc(i.text)}</span>
      <button class="staple-btn ${on ? 'on' : ''}" data-staple="${i.id}">${on ? '✓ Op lijst' : '+ Op lijst'}</button>
    </div>`;
  };
  let html = '';
  for (const c of cats) {
    const its = items.filter((i) => i.category_id === c.id).sort((a, b) => a.text.localeCompare(b.text));
    if (its.length) html += sectionHtml('st-' + c.id, `${esc(c.name)} ${esc(c.emoji)}`, its.length, its.map(row).join(''));
  }
  const rest = items.filter((i) => !cats.some((c) => c.id === i.category_id)).sort((a, b) => a.text.localeCompare(b.text));
  if (rest.length) html += sectionHtml('st-' + l.id + '-overig', 'Overig', rest.length, rest.map(row).join(''));
  if (!items.length) html += `<div class="empty">Nog geen standaard producten. Voeg ze hierboven toe.</div>`;
  return html;
}

// ---------- Gerechten ----------
function recipeFiltersHtml() {
  const planned = S.recipes.filter((r) => r.planned).length;
  const f = (k, label) => `<button class="chip ${ui.recipeFilter === k ? 'on' : ''}" data-rfilter="${k}">${label}</button>`;
  return f('alles', 'Alles') + f('week', `📅 Volgende week${planned ? ` (${planned})` : ''}`) + f('vrij', '✓ Zonder nachtschade');
}

function nsBadge(r) {
  const s = nightshadeStatus(r);
  if (s === 'ja') return '<span class="badge red">🍅 nachtschade</span>';
  if (s === 'misschien') return '<span class="badge amber">🍅 nachtschade?</span>';
  return r.nightshade === 'nee' ? '<span class="badge green">✓ vrij</span>' : '';
}

function recipeRow(r) {
  return `<div class="row recipe" data-recipe="${r.id}">
    <span class="row-text"><span class="rname">${esc(r.name)}</span>
      <span class="meta">${nsBadge(r)}${r.side ? `<span class="badge">apart: ${esc(r.side)}</span>` : ''}${r.ingredients ? '<span class="badge">📝 ingrediënten</span>' : ''}${r.url ? '<span class="badge">🔗</span>' : ''}</span>
    </span>
    <button class="plan-btn ${r.planned ? 'on' : ''}" data-plan="${r.id}" aria-label="Volgende week">${r.planned ? '📅 gepland' : '📅'}</button>
  </div>`;
}

function recipesHtml() {
  const q = lc(ui.recipeSearch);
  let rs = S.recipes.filter((r) => !q || lc(r.name).includes(q) || lc(r.ingredients).includes(q) || lc(r.grp).includes(q));
  if (ui.recipeFilter === 'vrij') rs = rs.filter((r) => nightshadeStatus(r) === 'nee');
  if (ui.recipeFilter === 'week') rs = rs.filter((r) => r.planned);
  rs.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  let html = '';
  const planned = S.recipes.filter((r) => r.planned);
  if (ui.recipeFilter !== 'week' && planned.length && !q) {
    html += sectionHtml('r-week', '📅 Volgende week', planned.length, planned.map(recipeRow).join(''), '');
  }
  if (ui.recipeFilter === 'week') {
    html += rs.length ? rs.map(recipeRow).join('') + `<div class="btnrow"><button class="ghost" data-action="planToList">🛒 Alle ingrediënten naar de lijst</button><button class="ghost" data-action="clearWeek">✓ Week klaar (alles van planning af)</button></div>` :
      '<div class="empty">Nog niks gepland. Tik bij een gerecht op 📅.</div>';
    return html;
  }
  const groups = [...new Set(rs.map((r) => r.grp || 'Overig'))].sort((a, b) => a.localeCompare(b, 'nl'));
  for (const g of groups) {
    const its = rs.filter((r) => (r.grp || 'Overig') === g);
    const key = 'rg-' + g;
    // Bij zoeken alles open
    if (q && ui.collapsed.has(key)) html += sectionHtml('q-' + g, esc(g), its.length, its.map(recipeRow).join(''));
    else html += sectionHtml(key, esc(g), its.length, its.map(recipeRow).join(''));
  }
  if (!rs.length) html += '<div class="empty">Geen gerechten gevonden.</div>';
  html += `<p class="hint">🍅 nachtschade? = de app denkt dat er waarschijnlijk tomaat, aardappel, paprika, chili of aubergine in zit. Open een gerecht om dit zelf op Ja of Nee te zetten.</p>`;
  return html;
}

// ---------- Instellingen ----------
function settingsHtml() {
  const people = [...S.people].sort(bySort);
  return `
    <h2>Personen</h2>
    <p class="hint">Deze namen kun je aan taken koppelen.</p>
    ${people.map((p) => `<div class="row"><span class="row-text">${esc(p.name)}</span><button class="link" data-rename-person="${p.id}">Wijzig</button><button class="link danger" data-del-person="${p.id}">Verwijder</button></div>`).join('')}
    <button class="ghost" data-action="addPerson">+ Persoon</button>

    <h2>Lijsten</h2>
    ${sortedLists().map((l, i, arr) => `<div class="row">
      <span class="row-text">${esc(l.emoji)} ${esc(l.name)} <small>${l.kind === 'tasks' ? 'taken' : l.kind === 'staples' ? 'standaard bs' : 'lijst'}</small></span>
      <button class="link" data-edit-list="${l.id}">Bewerk</button>
    </div>`).join('')}
    <button class="ghost" data-action="addList">+ Nieuwe lijst</button>

    <h2>Verbinding</h2>
    <p class="hint">${backend.mode === 'demo'
      ? 'Je gebruikt de <b>demo</b>. Alles staat alleen op dit apparaat en synct niet.'
      : 'Verbonden met jullie eigen database. Wijzigingen komen live bij elkaar binnen.'}</p>
    <button class="ghost" data-action="refresh">↻ Opnieuw laden</button>
    <button class="ghost danger" data-action="signout">Uitloggen op dit apparaat</button>
    ${!S.lists.length ? '<button class="ghost" data-action="seed">Startgegevens laden</button>' : ''}
    <p class="hint small">Gezinslijst · versie ${esc(CONFIG.VERSION || '1')}</p>`;
}

// ---------- Sheets (pop-ups) ----------
function sheet(html, mount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  mount && mount(wrap.querySelector('.sheet'), close);
  setTimeout(() => wrap.querySelector('input:not([type=checkbox]),textarea')?.focus(), 50);
  return close;
}

function emojiField(id, val) {
  const picks = ['🛒', '✅', '🔁', '💊', '🛍️', '📦', '🌶️', '🏠', '🍎', '🥛', '🥩', '🐟', '🧂', '🧊', '🧃', '🍫', '🧽', '🧴', '🏷️', '🔵', '🟡', '🟢', '🔴', '🥖', '🥦', '🍝', '🎁', '🐶', '👶', '🔧'];
  return `<div class="emoji-row"><input id="${id}" class="field emoji-in" value="${esc(val || '')}" maxlength="4">
    <div class="emoji-picks">${picks.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div></div>`;
}
function wireEmoji(el, id) {
  el.querySelectorAll('[data-emoji]').forEach((b) => b.addEventListener('click', () => { el.querySelector('#' + id).value = b.dataset.emoji; }));
}

function itemSheet(i) {
  const l = listById(i.list_id);
  const catSource = l.kind === 'staples' ? l.target_list_id : l.id;
  const cats = catsOf(catSource);
  sheet(`
    <h3>Bewerken</h3>
    <label>Naam<input id="iText" class="field" value="${esc(i.text)}"></label>
    ${cats.length ? `<label>Categorie<select id="iCat" class="field"><option value="">Overig</option>${cats.map((c) => `<option value="${c.id}" ${c.id === i.category_id ? 'selected' : ''}>${esc(c.emoji)} ${esc(c.name)}</option>`).join('')}</select></label>` : ''}
    ${l.kind === 'tasks' ? `<label>Voor wie<select id="iWho" class="field"><option value="">Iedereen</option>${S.people.map((p) => `<option ${p.name === i.assignee ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    ${l.kind !== 'staples' ? `<label>Verplaats naar lijst<select id="iList" class="field">${sortedLists().filter((x) => x.kind !== 'staples').map((x) => `<option value="${x.id}" ${x.id === l.id ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <div class="btnrow"><button class="danger-btn" id="iDel">Verwijder</button><button class="primary" id="iSave">Opslaan</button></div>`,
  (el, close) => {
    el.querySelector('#iSave').onclick = () => {
      const p = { text: el.querySelector('#iText').value.trim() || i.text };
      const listSel = el.querySelector('#iList');
      if (el.querySelector('#iCat')) p.category_id = el.querySelector('#iCat').value || null;
      if (el.querySelector('#iWho')) p.assignee = el.querySelector('#iWho').value || null;
      if (listSel && listSel.value !== l.id) { p.list_id = listSel.value; p.category_id = null; }
      if (p.category_id !== undefined) rememberCat(catSource, p.text, p.category_id);
      patch('items', i.id, p); close();
    };
    el.querySelector('#iDel').onclick = () => { del('items', i.id); close(); };
  });
}

function listMenu(l) {
  const lists = S.lists.filter((x) => x.kind !== 'staples');
  sheet(`
    <h3>${esc(l.emoji)} ${esc(l.name)}</h3>
    ${l.kind !== 'staples' ? '<button class="menu-btn" data-m="cats">🗂️ Categorieën beheren</button>' : ''}
    ${l.kind === 'staples' ? `<label>Standaard bs komen op lijst<select id="mTarget" class="field">${lists.map((x) => `<option value="${x.id}" ${x.id === l.target_list_id ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <button class="menu-btn" data-m="edit">✏️ Lijst bewerken</button>
    ${l.kind !== 'staples' ? '<button class="menu-btn" data-m="clear">🧹 Wis afgevinkte items</button>' : ''}
    <button class="menu-btn" data-close>Sluiten</button>`,
  (el, close) => {
    el.querySelector('#mTarget')?.addEventListener('change', (e) => patch('lists', l.id, { target_list_id: e.target.value }));
    el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      close();
      if (b.dataset.m === 'cats') catsSheet(l);
      if (b.dataset.m === 'edit') listSheet(l);
      if (b.dataset.m === 'clear') clearDone(l.id);
    }));
  });
}

function clearDone(listId) {
  del('items', itemsOf(listId).filter((i) => i.done).map((i) => i.id));
  toast('Afgevinkte items gewist');
}

function catsSheet(l) {
  const draw = (el) => {
    const cats = catsOf(l.id);
    el.querySelector('#cList').innerHTML = cats.map((c, idx) => `
      <div class="row">
        <span class="row-text">${esc(c.emoji)} ${esc(c.name)}</span>
        <button class="link" data-up="${c.id}" ${idx === 0 ? 'disabled' : ''}>↑</button>
        <button class="link" data-down="${c.id}" ${idx === cats.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="link" data-cedit="${c.id}">Wijzig</button>
      </div>`).join('') || '<p class="hint">Nog geen categorieën.</p>';
  };
  sheet(`
    <h3>Categorieën · ${esc(l.name)}</h3>
    <p class="hint">Zet ze in de volgorde waarin je door de winkel loopt. Winkels zoals AH of Hoogvliet kun je ook als categorie maken.</p>
    <div id="cList"></div>
    <h4>Nieuwe categorie</h4>
    <input id="cName" class="field" placeholder="Bijv. Fruit & Groenten">
    ${emojiField('cEmoji', '')}
    <div class="btnrow"><button class="ghost" data-close>Klaar</button><button class="primary" id="cAdd">Toevoegen</button></div>`,
  (el) => {
    draw(el);
    wireEmoji(el, 'cEmoji');
    el.querySelector('#cAdd').onclick = () => {
      const name = el.querySelector('#cName').value.trim(); if (!name) return;
      const cats = catsOf(l.id);
      add('categories', { list_id: l.id, name, emoji: el.querySelector('#cEmoji').value.trim(), sort: (cats.at(-1)?.sort ?? 0) + 1 });
      el.querySelector('#cName').value = ''; el.querySelector('#cEmoji').value = ''; draw(el);
    };
    el.querySelector('#cList').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const cats = catsOf(l.id);
      const move = (id, dir) => {
        const i = cats.findIndex((c) => c.id === id); const j = i + dir;
        if (j < 0 || j >= cats.length) return;
        // Hernummer alles zodat de volgorde altijd klopt
        const order = [...cats]; [order[i], order[j]] = [order[j], order[i]];
        order.forEach((c, k) => { if (c.sort !== k) patch('categories', c.id, { sort: k }); });
      };
      if (b.dataset.up) move(b.dataset.up, -1);
      if (b.dataset.down) move(b.dataset.down, 1);
      if (b.dataset.cedit) {
        const c = S.categories.find((x) => x.id === b.dataset.cedit);
        sheet(`<h3>Categorie wijzigen</h3><input id="ceName" class="field" value="${esc(c.name)}">${emojiField('ceEmoji', c.emoji)}
          <div class="btnrow"><button class="danger-btn" id="ceDel">Verwijder</button><button class="primary" id="ceSave">Opslaan</button></div>`,
        (e2, close2) => {
          wireEmoji(e2, 'ceEmoji');
          e2.querySelector('#ceSave').onclick = () => { patch('categories', c.id, { name: e2.querySelector('#ceName').value.trim() || c.name, emoji: e2.querySelector('#ceEmoji').value.trim() }); close2(); draw(el); };
          e2.querySelector('#ceDel').onclick = () => { if (confirm(`Categorie "${c.name}" verwijderen? Items erin gaan naar Overig.`)) { del('categories', c.id); close2(); draw(el); } };
        });
      }
      setTimeout(() => draw(el), 30);
    });
  });
}

function listSheet(l) {
  const isNew = !l;
  l = l || { name: '', emoji: '', kind: 'shop', pinned: false };
  sheet(`
    <h3>${isNew ? 'Nieuwe lijst' : 'Lijst bewerken'}</h3>
    <label>Naam<input id="lName" class="field" value="${esc(l.name)}"></label>
    ${emojiField('lEmoji', l.emoji)}
    <label>Soort<select id="lKind" class="field">
      <option value="shop" ${l.kind === 'shop' ? 'selected' : ''}>Lijst (boodschappen e.d.)</option>
      <option value="tasks" ${l.kind === 'tasks' ? 'selected' : ''}>Takenlijst (met namen)</option>
      <option value="staples" ${l.kind === 'staples' ? 'selected' : ''}>Standaard boodschappen</option>
    </select></label>
    <label class="check"><input type="checkbox" id="lPin" ${l.pinned ? 'checked' : ''}> Vastzetten bovenaan</label>
    <div class="btnrow">${isNew ? '<button class="ghost" data-close>Annuleer</button>' : '<button class="danger-btn" id="lDel">Verwijder lijst</button>'}<button class="primary" id="lSave">Opslaan</button></div>`,
  (el, close) => {
    wireEmoji(el, 'lEmoji');
    el.querySelector('#lSave').onclick = () => {
      const p = { name: el.querySelector('#lName').value.trim(), emoji: el.querySelector('#lEmoji').value.trim(), kind: el.querySelector('#lKind').value, pinned: el.querySelector('#lPin').checked };
      if (!p.name) return toast('Geef de lijst een naam');
      if (p.kind === 'staples' && !l.target_list_id) p.target_list_id = shopList()?.id || null;
      if (isNew) { p.sort = Math.max(0, ...S.lists.map((x) => x.sort || 0)) + 1; const id = uid(); add('lists', { id, ...p }); close(); go('list', id); }
      else { patch('lists', l.id, p); close(); }
    };
    el.querySelector('#lDel')?.addEventListener('click', () => {
      if (confirm(`Lijst "${l.name}" met alle items verwijderen? Dit kan niet ongedaan worden.`)) { del('lists', l.id); close(); go('lists'); }
    });
  });
}

function recipeSheet(r) {
  const isNew = !r;
  r = r || { name: '', grp: '', nightshade: 'auto', side: '', ingredients: '', notes: '', url: '', planned: false };
  const groups = [...new Set(S.recipes.map((x) => x.grp).filter(Boolean))].sort();
  const hit = nightshadeHit(r.name, r.ingredients);
  sheet(`
    <h3>${isNew ? 'Nieuw gerecht' : esc(r.name)}</h3>
    <label>Naam<input id="rName" class="field" value="${esc(r.name)}"></label>
    <label>Groep<input id="rGrp" class="field" list="grpList" value="${esc(r.grp)}" placeholder="Bijv. Pasta"><datalist id="grpList">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
    ${isNew ? `<label>Recept plakken (mag ook leeg)<textarea id="rPaste" class="field" rows="6" placeholder="Plak hier de tekst van een recept. De app zoekt zelf de ingrediënten eruit. Een link mag ook, die wordt bewaard."></textarea></label>` : ''}
    <label>Nachtschade</label>
    <div class="seg" id="rNs">
      ${['auto', 'ja', 'nee'].map((v) => `<button type="button" data-ns="${v}" class="${r.nightshade === v ? 'on' : ''}">${{ auto: 'Automatisch', ja: '🍅 Ja', nee: '✓ Nee' }[v]}</button>`).join('')}
    </div>
    ${!isNew ? `<p class="hint small">Automatisch: ${hit ? `waarschijnlijk wél (gevonden: “${esc(hit)}”)` : 'niks gevonden'}.</p>` : ''}
    <label>Apart erbij (voor wie wel nachtschade eet)<input id="rSide" class="field" value="${esc(r.side)}" placeholder="Bijv. gebakken aardappeltjes, tomaatje in bakje"></label>
    ${!isNew ? `<label>Ingrediënten (één per regel)<textarea id="rIng" class="field" rows="6">${esc(r.ingredients)}</textarea></label>
    <label>Bereiding / notities<textarea id="rNotes" class="field" rows="4">${esc(r.notes)}</textarea></label>
    <label>Link${r.url ? ` · <a href="${esc(r.url)}" target="_blank" rel="noopener">open</a>` : ''}<input id="rUrl" class="field" value="${esc(r.url)}" placeholder="https://…"></label>` : ''}
    <div class="btnrow wrap">
      ${!isNew ? `<button class="ghost" id="rPlan">${r.planned ? '📅 Van planning af' : '📅 Volgende week'}</button>
      <button class="ghost" id="rToList">🛒 Ingrediënten naar lijst</button>
      <button class="danger-btn" id="rDel">Verwijder</button>` : '<button class="ghost" data-close>Annuleer</button>'}
      <button class="primary" id="rSave">Opslaan</button>
    </div>`,
  (el, close) => {
    let ns = r.nightshade;
    el.querySelectorAll('[data-ns]').forEach((b) => b.addEventListener('click', () => {
      ns = b.dataset.ns; el.querySelectorAll('[data-ns]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    const collect = () => {
      const p = { name: el.querySelector('#rName').value.trim(), grp: el.querySelector('#rGrp').value.trim() || 'Overig', nightshade: ns, side: el.querySelector('#rSide').value.trim() };
      if (isNew) {
        const parsed = parseRecipe(el.querySelector('#rPaste').value);
        p.ingredients = parsed.ingredients.join('\n'); p.notes = parsed.notes; p.url = parsed.url; p.planned = false;
        if (!p.name && parsed.notes) p.name = parsed.notes.split('\n')[0].slice(0, 60);
      } else {
        p.ingredients = el.querySelector('#rIng').value.trim(); p.notes = el.querySelector('#rNotes').value.trim(); p.url = el.querySelector('#rUrl').value.trim();
      }
      return p;
    };
    el.querySelector('#rSave').onclick = () => {
      const p = collect();
      if (!p.name) return toast('Geef het gerecht een naam');
      if (isNew) {
        const id = uid(); add('recipes', { id, ...p }); close();
        toast(p.ingredients ? `Opgeslagen met ${p.ingredients.split('\n').length} ingrediënten` : 'Gerecht opgeslagen');
      } else { patch('recipes', r.id, p); close(); }
    };
    if (!isNew) {
      el.querySelector('#rPlan').onclick = () => { patch('recipes', r.id, { ...collect(), planned: !r.planned }); close(); toast(r.planned ? 'Van de planning gehaald' : 'Op de planning voor volgende week'); };
      el.querySelector('#rToList').onclick = () => { const p = collect(); patch('recipes', r.id, p); close(); toListSheet([{ ...r, ...p }]); };
      el.querySelector('#rDel').onclick = () => { if (confirm(`"${r.name}" verwijderen?`)) { del('recipes', r.id); close(); } };
    }
  });
}

function toListSheet(recipes) {
  const lines = [];
  recipes.forEach((r) => {
    ingredientLines(r.ingredients).forEach((t) => lines.push({ t, src: r.name }));
    if (r.side) lines.push({ t: r.side, src: r.name + ' (apart)' });
  });
  if (!lines.length) {
    toast(recipes.length === 1 ? 'Dit gerecht heeft nog geen ingrediënten. Open het en vul ze in.' : 'De geplande gerechten hebben nog geen ingrediënten.', 3500);
    return;
  }
  const shop = shopList();
  const lists = S.lists.filter((l) => l.kind === 'shop');
  const catOpts = (lid) => `<option value="">Automatisch / Overig</option>` + catsOf(lid).map((c) => `<option value="${c.id}">${esc(c.emoji)} ${esc(c.name)}</option>`).join('');
  sheet(`
    <h3>🛒 Naar de lijst</h3>
    <p class="hint">Vink uit wat je al in huis hebt.</p>
    <div class="checks">${lines.map((x, k) => `<label class="check"><input type="checkbox" data-k="${k}" checked> ${esc(x.t)} <small>${recipes.length > 1 || x.src.includes('apart') ? esc(x.src) : ''}</small></label>`).join('')}</div>
    <label>Lijst<select id="tList" class="field">${lists.map((l) => `<option value="${l.id}" ${l.id === shop?.id ? 'selected' : ''}>${esc(l.emoji)} ${esc(l.name)}</option>`).join('')}</select></label>
    <label>Categorie<select id="tCat" class="field">${catOpts(shop?.id)}</select></label>
    <div class="btnrow"><button class="ghost" data-close>Annuleer</button><button class="primary" id="tGo">Toevoegen</button></div>`,
  (el, close) => {
    el.querySelector('#tList').onchange = (e) => { el.querySelector('#tCat').innerHTML = catOpts(e.target.value); };
    el.querySelector('#tGo').onclick = () => {
      const lid = el.querySelector('#tList').value; const cat = el.querySelector('#tCat').value || null;
      const chosen = [...el.querySelectorAll('[data-k]')].filter((c) => c.checked).map((c) => lines[+c.dataset.k]);
      add('items', chosen.map((x, k) => ({
        list_id: lid, text: x.t, done: false, source: x.src, sort: Date.now() + k,
        category_id: cat || catMemory[lid + '|' + lc(x.t)] || null,
      })));
      close(); toast(`${chosen.length} items toegevoegd`);
    };
  });
}

// ---------- Klikken ----------
function go(view, listId) {
  ui.view = view; if (listId) ui.listId = listId; saveUi(); render();
}

document.addEventListener('click', (e) => {
  if (e.target.closest('.sheet-wrap')) return;
  const t = e.target.closest('[data-go],[data-go-list],[data-toggle],[data-check],[data-edit],[data-who],[data-staple],[data-plan],[data-recipe],[data-rfilter],[data-action],[data-clear-done],[data-edit-list],[data-rename-person],[data-del-person]');
  if (!t) return;
  const d = t.dataset;
  if (d.clearDone) { e.stopPropagation(); return clearDone(d.clearDone); }
  if (d.goList) return go('list', d.goList);
  if (d.go) return go(d.go);
  if (d.toggle) { ui.collapsed.has(d.toggle) ? ui.collapsed.delete(d.toggle) : ui.collapsed.add(d.toggle); saveUi(); return render(); }
  if (d.check) {
    const i = S.items.find((x) => x.id === d.check);
    if (!i.done) { t.closest('.row').classList.add('ticking'); setTimeout(() => patch('items', i.id, { done: true, done_at: now() }), 250); }
    else patch('items', i.id, { done: false, done_at: null });
    return;
  }
  if (d.edit) return itemSheet(S.items.find((x) => x.id === d.edit));
  if (d.who) {
    const i = S.items.find((x) => x.id === d.who);
    const names = [null, ...[...S.people].sort(bySort).map((p) => p.name)];
    return patch('items', i.id, { assignee: names[(names.indexOf(i.assignee) + 1) % names.length] });
  }
  if (d.staple) {
    const st = S.items.find((x) => x.id === d.staple);
    const l = listById(st.list_id); const target = listById(l.target_list_id);
    if (!target) return toast('Kies eerst via ⋯ op welke lijst de standaard bs moeten komen');
    const existing = S.items.filter((i) => i.list_id === target.id && !i.done && lc(i.text) === lc(st.text));
    if (existing.length) { del('items', existing.map((i) => i.id)); toast(`${st.text} van ${target.name} gehaald`); }
    else { add('items', { list_id: target.id, text: st.text, category_id: st.category_id, done: false, source: 'standaard', sort: Date.now() }); toast(`${st.text} staat op ${target.name}`); }
    return;
  }
  if (d.plan) { const r = S.recipes.find((x) => x.id === d.plan); return patch('recipes', r.id, { planned: !r.planned }); }
  if (d.recipe) return recipeSheet(S.recipes.find((x) => x.id === d.recipe));
  if (d.rfilter) { ui.recipeFilter = d.rfilter; return render(); }
  if (d.editList) return listSheet(listById(d.editList));
  if (d.renamePerson) {
    const p = S.people.find((x) => x.id === d.renamePerson);
    const n = prompt('Nieuwe naam', p.name); if (n && n.trim()) patch('people', p.id, { name: n.trim() });
    return;
  }
  if (d.delPerson) { const p = S.people.find((x) => x.id === d.delPerson); if (confirm(`${p.name} verwijderen?`)) del('people', p.id); return; }
  if (d.action === 'addList') return listSheet(null);
  if (d.action === 'addPerson') { const n = prompt('Naam'); if (n && n.trim()) add('people', { name: n.trim(), sort: S.people.length }); return; }
  if (d.action === 'clearWeek') { if (confirm('Alle gerechten van de planning halen?')) S.recipes.filter((r) => r.planned).forEach((r) => patch('recipes', r.id, { planned: false })); return; }
  if (d.action === 'planToList') return toListSheet(S.recipes.filter((r) => r.planned));
  if (d.action === 'refresh') return reload().then(() => toast('Bijgewerkt'));
  if (d.action === 'seed') return seed().then(reload);
  if (d.action === 'signout') {
    if (confirm('Uitloggen op dit apparaat? Je hebt daarna de gezinscode weer nodig.')) backend.signOut().then(() => location.reload());
  }
});

// ---------- Opstarten ----------
function loginScreen(msg = '') {
  $('#app').hidden = true;
  const box = $('#login'); box.hidden = false;
  box.innerHTML = `
    <div class="login-card">
      <div class="logo">🛒</div>
      <h1>Gezinslijst</h1>
      <p>Vul jullie gezinscode in. De eerste keer kies je er zelf een (minimaal 6 tekens). Daarna gebruiken jullie allebei dezelfde code.</p>
      <form id="loginForm"><input id="code" class="field" type="password" placeholder="Gezinscode" autocomplete="current-password">
      <button class="primary wide" type="submit">Verder</button></form>
      <p class="err">${esc(msg)}</p>
      ${backend.mode === 'demo' ? '<p class="hint small">Demo-modus: alles blijft op dit apparaat.</p>' : ''}
    </div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#code').value;
    try {
      const res = await backend.join(code);
      const msgs = { too_short: 'Kies een code van minimaal 6 tekens.', wrong: 'Die code klopt niet.', too_many: 'Te vaak geprobeerd. Wacht een uur.', no_session: 'Inloggen lukt niet. Probeer opnieuw.' };
      if (msgs[res]) return loginScreen(msgs[res]);
      if (res === 'created') toast('Gezinscode ingesteld. Geef deze code aan je partner.', 4000);
      start();
    } catch (err) { loginScreen(err.message); }
  });
}

async function start() {
  $('#login').hidden = true; $('#app').hidden = false;
  await reload();
  if (!S.lists.length && !S.recipes.length) { await seed(); await reload(); }
  backend.subscribe((t, type, row) => { applyLocal(t, type, row); render(); }, (status) => {
    $('#offline').hidden = status === 'SUBSCRIBED';
  });
}

async function boot() {
  const demo = new URLSearchParams(location.search).has('demo') || !CONFIG.SUPABASE_URL;
  try {
    backend = demo ? createLocalBackend() : await createSupabaseBackend(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
    if (await backend.isMember()) await start(); else loginScreen();
  } catch (e) {
    console.error(e);
    $('#login').hidden = false;
    $('#login').innerHTML = `<div class="login-card"><h1>Kan niet verbinden</h1><p class="err">${esc(e.message)}</p><button class="primary wide" onclick="location.reload()">Opnieuw proberen</button></div>`;
  }
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && backend && !$('#app').hidden) reload().catch(() => {}); });
window.addEventListener('online', () => { $('#offline').hidden = true; reload().catch(() => {}); });
window.addEventListener('offline', () => { $('#offline').hidden = false; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
boot();
