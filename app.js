'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
const fmt = n => nf.format(Math.round((n || 0) * 100) / 100);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MS = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const p2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const today = () => iso(new Date());
const dmy = s => s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const r2 = n => Math.round(n * 100) / 100;
const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');

/* ---------- Einstellungen & Speicher (IndexedDB, lokal auf dem Gerät) ---------- */
const cfg = Object.assign({ theme: 'auto', lock: false, cred: null, lastExport: 0 }, JSON.parse(localStorage.getItem('ea_cfg') || '{}'));
const saveCfg = () => localStorage.setItem('ea_cfg', JSON.stringify(cfg));
const mem = {};
const kv = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => { try { const r = indexedDB.open('haushaltsbuch', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const tx = async (m, f) => { let d; try { d = await open(); } catch (e) { return f(null).result; } return new Promise((res, rej) => { const t = d.transaction('kv', m); const o = f(t.objectStore('kv')); t.oncomplete = () => res(o.result); t.onerror = () => rej(t.error); }); };
  return {
    get: k => tx('readonly', s => s ? s.get(k) : { result: mem[k] }),
    set: (k, v) => tx('readwrite', s => { if (s) return s.put(v, k); mem[k] = v; return {}; })
  };
})();
let D = { cats: EAX.DEFAULT_CATS.map(c => ({ id: c.key, type: c.type, name: c.name, color: c.color })), entries: [], seq: 0 };
let BK = [];
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 200); };
const flush = () => { clearTimeout(saveT); return kv.set('data', D); };
const snapshot = label => { if (!D.entries.length) return; BK.unshift({ t: Date.now(), label, n: D.entries.length, json: JSON.stringify(D) }); BK = BK.slice(0, 5); kv.set('backups', BK); };
const cat = id => D.cats.find(c => c.id === id) || { name: '(gelöscht)', color: '#999', type: 'out' };
const catsOf = t => D.cats.filter(c => c.type === t);

/* ---------- Zustand ---------- */
let tab = 'list', sub = null;
const F = { q: '', per: 'month', cat: '', from: '', to: '' };
const NOW = new Date();
const O = { view: 'year', y: NOW.getFullYear(), m: NOW.getMonth() };
const C = { mode: 'month', a: '', b: '' };

function range() {
  const y = NOW.getFullYear(), m = NOW.getMonth();
  if (F.per === 'all') return ['', '9999-12-31'];
  if (F.per === 'month') return [y + '-' + p2(m + 1) + '-01', y + '-' + p2(m + 1) + '-31'];
  if (F.per === 'last') { const d = new Date(y, m - 1, 1); return [d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-01', d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-31']; }
  if (F.per === 'year') return [y + '-01-01', y + '-12-31'];
  return [F.from || '', F.to || '9999-12-31'];
}
function filtered() {
  const [a, b] = range(), q = F.q.trim().toLowerCase();
  return D.entries.filter(e => e.date >= a && e.date <= b && (!F.cat || e.cat === F.cat) && (!q || e.text.toLowerCase().includes(q)))
    .sort((x, y) => y.date.localeCompare(x.date) || y.n - x.n);
}
const sumType = (list, t) => r2(list.filter(e => e.type === t).reduce((a, e) => a + e.amount, 0));

/* ---------- UI-Helfer ---------- */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
function openSheet(html) { const s = $('#sheet'); s.innerHTML = '<div>' + html + '</div>'; s.hidden = false; s.onclick = e => { if (e.target === s) closeSheet(); }; return s.firstChild; }
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
function applyTheme() { document.documentElement.dataset.theme = cfg.theme === 'auto' ? '' : cfg.theme; }
function header(title, back) {
  $('#hd').innerHTML = (back ? '<button id="back">‹ Zurück</button>' : '') + '<h1>' + esc(title) + '</h1>';
  if (back) $('#back').onclick = () => { sub = null; render(); };
}
function go(t) { tab = t; sub = null; render(); scrollTo(0, 0); }
function render() {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  $('#fab').hidden = tab === 'more' && sub;
  ({ list: viewList, ov: viewOv, cmp: viewCmp, more: viewMore })[tab]();
}
const years = () => { const s = new Set(D.entries.map(e => +e.date.slice(0, 4))); s.add(NOW.getFullYear()); return [...s].sort((a, b) => b - a); };
const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
const catOptions = sel => '<option value="">Alle Kategorien</option><optgroup label="Einnahmen">' + catsOf('in').map(c => opt(c.id, c.name, sel === c.id)).join('') + '</optgroup><optgroup label="Ausgaben">' + catsOf('out').map(c => opt(c.id, c.name, sel === c.id)).join('') + '</optgroup>';

/* ---------- Buchungen ---------- */
function viewList() {
  header('Buchungen');
  const per = [['month', 'Dieser Monat'], ['last', 'Letzter Monat'], ['year', 'Dieses Jahr'], ['all', 'Alles'], ['range', 'Zeitraum …']];
  const days = cfg.lastExport ? Math.floor((Date.now() - cfg.lastExport) / 864e5) : null;
  const warn = D.entries.length && (days === null || days > 7)
    ? `<div class="note"><span>${days === null ? 'Noch keine Sicherung in Dateien/iCloud.' : 'Letzte Sicherung in Dateien: vor ' + days + ' Tagen.'}</span><button class="btn s p" id="bk">Jetzt sichern</button></div>` : '';
  $('#main').innerHTML = warn + `<input id="q" type="search" placeholder="Text suchen …" value="${esc(F.q)}" enterkeyhint="search">
  <div class="row"><select id="per">${per.map(x => opt(x[0], x[1], F.per === x[0])).join('')}</select><select id="cat">${catOptions(F.cat)}</select></div>
  <div class="row" id="rng" ${F.per === 'range' ? '' : 'hidden'}><input type="date" id="f1" value="${F.from}"><input type="date" id="t1" value="${F.to}"></div>
  <div id="sum"></div><div id="list"></div>`;
  if ($('#bk')) $('#bk').onclick = () => exportFile('json');
  $('#q').oninput = e => { F.q = e.target.value; listUpdate(); };
  $('#per').onchange = e => { F.per = e.target.value; $('#rng').hidden = F.per !== 'range'; listUpdate(); };
  $('#cat').onchange = e => { F.cat = e.target.value; listUpdate(); };
  $('#f1').onchange = e => { F.from = e.target.value; listUpdate(); };
  $('#t1').onchange = e => { F.to = e.target.value; listUpdate(); };
  listUpdate();
}
let shown = 150;
function listUpdate(more) {
  if (!more) shown = 150;
  const L = filtered(), i = sumType(L, 'in'), o = sumType(L, 'out'), tot = i + Math.max(o, 0);
  $('#sum').innerHTML = `<div class="sum"><div><small>Einnahmen</small><b class="in">${fmt(i)}</b></div><div><small>Ausgaben</small><b class="out">${fmt(o)}</b></div><div><small>Saldo</small><b>${fmt(i - o)}</b></div></div><div class="ratio"><i style="width:${tot ? Math.max(0, i) / tot * 100 : 50}%"></i></div><div class="muted">${L.length} ${L.length === 1 ? 'Treffer' : 'Treffer'}</div>`;
  let h = '', last = '';
  L.slice(0, shown).forEach(e => {
    if (e.date !== last) { last = e.date; const d = new Date(e.date + 'T12:00:00'); h += `<div class="day">${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()]}, ${dmy(e.date)}</div>`; }
    const c = cat(e.cat);
    h += `<button class="it" data-id="${e.id}"><i class="d" style="background:${c.color}"></i><div class="t"><span>${esc(e.text) || '<em class="muted">ohne Text</em>'}</span><small>${esc(c.name)}</small></div><b class="${e.type}">${e.type === 'in' ? '+' : '−'}${fmt(Math.abs(e.amount)).replace('-', '')}${e.amount < 0 ? ' ↺' : ''}</b></button>`;
  });
  if (!L.length) h = '<p class="muted">Keine Buchungen für diese Auswahl. Mit „+“ legst du eine neue an.</p>';
  if (L.length > shown) h += '<button class="btn" id="more" style="width:100%;margin:14px 0">Mehr anzeigen</button>';
  $('#list').innerHTML = h;
  $$('.it', $('#list')).forEach(b => b.onclick = () => entryForm(D.entries.find(e => e.id === b.dataset.id)));
  if ($('#more')) $('#more').onclick = () => { shown += 200; listUpdate(true); };
}

/* ---------- Buchung eintragen / bearbeiten ---------- */
function parseAmt(s) {
  s = String(s).replace(/\s/g, '').replace(/,/g, '.'); if (!s) return NaN;
  if (!/^[0-9+\-*/().]+$/.test(s)) return NaN;
  try { const v = Function('"use strict";return(' + s + ')')(); return isFinite(v) ? r2(v) : NaN; } catch (e) { return NaN; }
}
function suggestions() {
  const m = {}; [...D.entries].sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n).forEach(e => { if (e.text) { const k = norm(e.text); const o = m[k] || { count: 0 }; m[k] = { text: e.text, type: e.type, cat: e.cat, amount: e.amount, count: o.count + 1, date: e.date }; } });
  return m;
}
function entryForm(e) {
  const isNew = !e, sug = suggestions();
  const s = e ? { ...e } : { type: 'out', date: today(), text: '', amount: '', cat: '' };
  const lastCat = {}; if (!e) { const l = [...D.entries].sort((a, b) => b.n - a.n)[0]; if (l) lastCat[l.type] = l.cat; }
  const pick = () => { if (!cat(s.cat) || cat(s.cat).type !== s.type || !D.cats.some(c => c.id === s.cat)) s.cat = lastCat[s.type] && cat(lastCat[s.type]).type === s.type ? lastCat[s.type] : (catsOf(s.type)[0] || {}).id; };
  pick();
  const quick = Object.values(sug).sort((a, b) => b.count - a.count).slice(0, 8);
  const top = Object.values(sug).sort((a, b) => b.count - a.count).slice(0, 300);
  const box = openSheet(`
    <div class="seg" id="ty"><button data-v="out" class="out">Ausgabe</button><button data-v="in" class="in">Einnahme</button></div>
    <div class="row" style="align-items:center"><input class="amt" id="am" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${s.amount === '' ? '' : String(s.amount).replace('.', ',')}"><button class="btn" id="pm" style="flex:0 0 54px" title="Vorzeichen (Rückzahlung)">±</button></div>
    <div class="lab">Text</div><input id="tx" list="dl" autocomplete="off" placeholder="z. B. Billa" value="${esc(s.text)}"><datalist id="dl">${top.map(x => `<option value="${esc(x.text)}">`).join('')}</datalist>
    ${isNew && quick.length ? `<div class="lab">Häufig</div><div class="chips" id="qk">${quick.map((x, i) => `<button class="chip" data-i="${i}">${esc(x.text)}</button>`).join('')}</div>` : ''}
    <div class="lab">Kategorie</div><div class="chips" id="cs"></div>
    <div class="lab">Datum</div><input type="date" id="dt" value="${s.date}">
    <div class="row" style="margin-top:18px">${isNew ? '<button class="btn" id="sn">Speichern &amp; weiter</button>' : '<button class="btn d" id="dl2">Löschen</button>'}<button class="btn p" id="sv">Speichern</button></div>`);
  const sync = () => {
    $$('#ty button', box).forEach(b => b.classList.toggle('on', b.dataset.v === s.type));
    pick();
    $('#cs', box).innerHTML = catsOf(s.type).map(c => `<button class="chip${c.id === s.cat ? ' on' : ''}" data-id="${c.id}"><i style="background:${c.color}"></i>${esc(c.name)}</button>`).join('');
    $$('#cs .chip', box).forEach(b => b.onclick = () => { s.cat = b.dataset.id; sync(); });
  };
  $$('#ty button', box).forEach(b => b.onclick = () => { s.type = b.dataset.v; s.cat = ''; sync(); });
  $('#pm', box).onclick = () => { const v = $('#am', box).value.trim(); $('#am', box).value = v.startsWith('-') ? v.slice(1) : '-' + v; };
  const apply = x => { s.type = x.type; s.cat = x.cat; sync(); };
  $('#tx', box).oninput = ev => { const x = sug[norm(ev.target.value)]; if (x && isNew) { apply(x); if (!$('#am', box).value) $('#am', box).value = String(x.amount).replace('.', ','); } };
  if ($('#qk', box)) $$('#qk .chip', box).forEach(b => b.onclick = () => { const x = quick[+b.dataset.i]; $('#tx', box).value = x.text; $('#am', box).value = String(x.amount).replace('.', ','); apply(x); $('#am', box).focus(); });
  const commit = keep => {
    const a = parseAmt($('#am', box).value);
    if (isNaN(a) || a === 0) { toast('Bitte einen Betrag eingeben'); $('#am', box).focus(); return; }
    const o = { date: $('#dt', box).value || today(), text: $('#tx', box).value.trim(), type: s.type, amount: a, cat: s.cat };
    if (isNew) D.entries.push({ id: uid(), n: ++D.seq, ...o }); else Object.assign(e, o);
    save(); toast(isNew ? 'Gespeichert' : 'Änderung gespeichert');
    if (keep) { $('#am', box).value = ''; $('#tx', box).value = ''; $('#am', box).focus(); } else closeSheet();
    render();
  };
  $('#sv', box).onclick = () => commit(false);
  if (isNew) $('#sn', box).onclick = () => commit(true);
  else $('#dl2', box).onclick = () => { if (confirm('Diese Buchung löschen?')) { D.entries = D.entries.filter(x => x.id !== e.id); save(); closeSheet(); render(); toast('Gelöscht'); } };
  sync();
  if (isNew) setTimeout(() => $('#am', box).focus(), 60);
}

/* ---------- Diagramme ---------- */
function hbars(rows, labels) {
  const mx = Math.max(1, ...rows.flatMap(r => r.vals.map(Math.abs)));
  return (labels ? `<div class="leg">${labels.map((l, i) => `<span><i style="background:var(--ink);opacity:${i ? .35 : 1}"></i>${esc(l)}</span>`).join('')}</div>` : '') +
    rows.map(r => `<div class="hb" ${r.go ? `data-go="${esc(r.go)}"` : ''}><div class="hl"><span>${esc(r.label)}</span></div>${r.vals.map((v, i) => `<div class="bar"><u><i style="width:${Math.abs(v) / mx * 100}%;background:${r.color};opacity:${i ? .38 : 1}"></i></u><em>${fmt(v)}</em></div>`).join('')}</div>`).join('');
}
function mbars(inc, exp) {
  const mx = Math.max(1, ...inc, ...exp); let s = '';
  for (let i = 0; i < 12; i++) {
    const x = 6 + i * 29.2, a = Math.max(0, inc[i]) / mx * 100, b = Math.max(0, exp[i]) / mx * 100;
    s += `<rect x="${x}" y="${110 - a}" width="11" height="${a}" rx="2" fill="var(--in)"/><rect x="${x + 12}" y="${110 - b}" width="11" height="${b}" rx="2" fill="var(--out)"/><text x="${x + 11.5}" y="124" text-anchor="middle">${MS[i]}</text>`;
  }
  return `<svg class="ch" viewBox="0 0 360 130" role="img" aria-label="Einnahmen und Ausgaben pro Monat">${s}</svg><div class="leg"><span><i style="background:var(--in)"></i>Einnahmen</span><span><i style="background:var(--out)"></i>Ausgaben</span></div>`;
}
const sumsFor = key => { const m = {}; D.entries.forEach(e => { if (e.date.startsWith(key)) m[e.cat] = r2((m[e.cat] || 0) + e.amount); }); return m; };
function gotoList(from, to, c) { F.per = 'range'; F.from = from; F.to = to; F.cat = c || ''; F.q = ''; go('list'); }

/* ---------- Übersicht ---------- */
function viewOv() {
  header('Übersicht');
  const ys = years(); if (!ys.includes(O.y)) O.y = ys[0];
  const key = O.view === 'year' ? String(O.y) : O.y + '-' + p2(O.m + 1);
  const L = D.entries.filter(e => e.date.startsWith(key));
  const i = sumType(L, 'in'), o = sumType(L, 'out');
  let h = `<div class="seg" id="vw"><button data-v="year" class="${O.view === 'year' ? 'on' : ''}">Jahr</button><button data-v="month" class="${O.view === 'month' ? 'on' : ''}">Monat</button></div>
  <div class="row">${O.view === 'month' ? `<select id="mm">${MON.map((m, k) => opt(k, m, k === O.m)).join('')}</select>` : ''}<select id="yy">${ys.map(y => opt(y, y, y === O.y)).join('')}</select></div>
  <div class="sum"><div><small>Einnahmen</small><b class="in">${fmt(i)}</b></div><div><small>Ausgaben</small><b class="out">${fmt(o)}</b></div><div><small>Saldo</small><b>${fmt(i - o)}</b></div></div>`;
  const rowsFor = t => catsOf(t).map(c => ({ c, v: r2(L.filter(e => e.cat === c.id).reduce((a, e) => a + e.amount, 0)) })).filter(x => x.v);
  const bars = t => hbars(rowsFor(t).map(x => ({ label: x.c.name, color: x.c.color, vals: [x.v], go: O.view === 'year' ? `${O.y}-01-01|${O.y}-12-31|${x.c.id}` : `${key}-01|${key}-31|${x.c.id}` })));
  if (O.view === 'year') {
    const inc = Array(12).fill(0), exp = Array(12).fill(0); L.forEach(e => (e.type === 'in' ? inc : exp)[+e.date.slice(5, 7) - 1] += e.amount);
    h += `<div class="h2">Pro Monat</div>` + mbars(inc, exp);
  }
  h += `<div class="h2">Einnahmen nach Kategorie</div>` + (bars('in') || '<p class="muted">Keine Einnahmen.</p>') + `<div class="h2">Ausgaben nach Kategorie</div>` + (bars('out') || '<p class="muted">Keine Ausgaben.</p>');
  if (O.view === 'year') {
    const act = Array(12).fill(0).map((_, k) => L.some(e => +e.date.slice(5, 7) - 1 === k));
    const nAct = Math.max(1, act.filter(Boolean).length);
    const row = (name, f, cls) => { const m = Array(12).fill(0); L.filter(f).forEach(e => m[+e.date.slice(5, 7) - 1] += e.amount); const t = r2(m.reduce((a, b) => a + b, 0)); return `<tr class="${cls || ''}"><td title="${esc(name)}">${esc(name)}</td>${m.map(v => `<td>${v ? fmt(v).replace(/\s?€/, '') : '–'}</td>`).join('')}<td>${fmt(t).replace(/\s?€/, '')}</td><td>${fmt(t / nAct).replace(/\s?€/, '')}</td></tr>`; };
    h += `<div class="h2">Tabelle (in €)</div><div class="tw"><table><tr><th></th>${MS.map(m => `<th>${m}</th>`).join('')}<th>Gesamt</th><th>Ø</th></tr>` +
      catsOf('in').map(c => row(c.name, e => e.cat === c.id)).join('') + row('Einnahmen', e => e.type === 'in', 'tot') +
      catsOf('out').map(c => row(c.name, e => e.cat === c.id)).join('') + row('Ausgaben', e => e.type === 'out', 'tot') + '</table></div><p class="muted">Ø = Durchschnitt über Monate mit Buchungen.</p>';
  }
  $('#main').innerHTML = h;
  $$('#vw button').forEach(b => b.onclick = () => { O.view = b.dataset.v; viewOv(); });
  $('#yy').onchange = e => { O.y = +e.target.value; viewOv(); };
  if ($('#mm')) $('#mm').onchange = e => { O.m = +e.target.value; viewOv(); };
  $$('.hb[data-go]').forEach(b => b.onclick = () => { const [f, t, c] = b.dataset.go.split('|'); gotoList(f, t, c); });
}

/* ---------- Vergleich ---------- */
function viewCmp() {
  header('Vergleich');
  const keys = [...new Set(D.entries.map(e => e.date.slice(0, C.mode === 'month' ? 7 : 4)))].sort().reverse();
  const cur = today().slice(0, C.mode === 'month' ? 7 : 4), ok = keys.filter(k => k <= cur);
  if (!keys.includes(C.a)) C.a = ok[1] || ok[0] || keys[0] || ''; if (!keys.includes(C.b)) C.b = ok[0] || keys[0] || '';
  const lab = k => C.mode === 'month' ? MON[+k.slice(5) - 1] + ' ' + k.slice(0, 4) : k;
  let h = `<div class="seg" id="vw"><button data-v="month" class="${C.mode === 'month' ? 'on' : ''}">Monate</button><button data-v="year" class="${C.mode === 'year' ? 'on' : ''}">Jahre</button></div>
  <div class="row"><select id="ca">${keys.map(k => opt(k, lab(k), k === C.a)).join('')}</select><select id="cb">${keys.map(k => opt(k, lab(k), k === C.b)).join('')}</select></div>`;
  if (!keys.length) h += '<p class="muted">Noch keine Daten zum Vergleichen.</p>';
  else {
    const A = sumsFor(C.a), B = sumsFor(C.b), tot = (m, t) => r2(Object.entries(m).filter(([id]) => cat(id).type === t).reduce((a, [, v]) => a + v, 0));
    const tr = (n, a, b, cls) => `<tr class="${cls || ''}"><td>${n}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td>${b - a >= 0 ? '+' : '−'}${fmt(Math.abs(b - a))}</td></tr>`;
    const ai = tot(A, 'in'), bi = tot(B, 'in'), ao = tot(A, 'out'), bo = tot(B, 'out');
    h += `<div class="tw"><table style="width:100%"><tr><th></th><th>${esc(lab(C.a))}</th><th>${esc(lab(C.b))}</th><th>Änderung</th></tr>${tr('Einnahmen', ai, bi)}${tr('Ausgaben', ao, bo)}${tr('Saldo', ai - ao, bi - bo, 'tot')}</table></div>`;
    ['in', 'out'].forEach(t => {
      const rows = catsOf(t).filter(c => A[c.id] || B[c.id]).map(c => ({ label: c.name, color: c.color, vals: [A[c.id] || 0, B[c.id] || 0] }));
      h += `<div class="h2">${t === 'in' ? 'Einnahmen' : 'Ausgaben'} nach Kategorie</div>` + (rows.length ? hbars(rows, [lab(C.a), lab(C.b)]) : '<p class="muted">Keine Buchungen.</p>');
    });
  }
  $('#main').innerHTML = h;
  $$('#vw button').forEach(b => b.onclick = () => { C.mode = b.dataset.v; C.a = C.b = ''; viewCmp(); });
  if ($('#ca')) { $('#ca').onchange = e => { C.a = e.target.value; viewCmp(); }; $('#cb').onchange = e => { C.b = e.target.value; viewCmp(); }; }
}

/* ---------- Mehr ---------- */
function viewMore() {
  if (sub === 'cats') return viewCats();
  if (sub === 'backup') return viewBackup();
  header('Mehr');
  const ft = (n, t) => `<button class="li" data-a="${n}"><div class="t">${t}</div><span class="muted">›</span></button>`;
  $('#main').innerHTML = `<div class="list">
  ${ft('cats', 'Kategorien verwalten')}${ft('backup', 'Backup &amp; Wiederherstellen')}
  <div class="li"><div class="t">Darstellung</div><select id="th" style="width:auto"><option value="auto"${cfg.theme === 'auto' ? ' selected' : ''}>Automatisch</option><option value="light"${cfg.theme === 'light' ? ' selected' : ''}>Hell</option><option value="dark"${cfg.theme === 'dark' ? ' selected' : ''}>Dunkel</option></select></div>
  <div class="li"><div class="t">Face ID / Code-Sperre<br><small>${cfg.lock ? 'Aktiv' : 'Aus'}</small></div><button class="btn s" id="lk">${cfg.lock ? 'Ausschalten' : 'Einschalten'}</button></div></div>
  <div class="h2">Daten</div><div class="list">
  <div class="li"><div class="t">Aus Excel importieren<br><small>.xlsx der Einnahmen-Ausgaben-Rechnung oder .json-Backup</small></div><button class="btn s" id="imp">Wählen</button></div>
  <div class="li"><div class="t">Exportieren</div><div class="row" style="margin:0;flex:0 0 auto"><button class="btn s" data-x="xlsx">Excel</button><button class="btn s" data-x="csv">CSV</button><button class="btn s" data-x="json">JSON</button></div></div></div>
  <p class="muted">${D.entries.length} Buchungen · ${D.cats.length} Kategorien · gespeichert nur auf diesem Gerät.</p>
  <button class="btn d" id="wipe" style="width:100%;margin-top:8px">Alle Daten löschen</button>`;
  $$('[data-a]').forEach(b => b.onclick = () => { sub = b.dataset.a; render(); });
  $('#th').onchange = e => { cfg.theme = e.target.value; saveCfg(); applyTheme(); };
  $('#lk').onclick = toggleLock;
  $('#imp').onclick = () => $('#file').click();
  $$('[data-x]').forEach(b => b.onclick = () => exportFile(b.dataset.x));
  $('#wipe').onclick = async () => { if (!confirm('Wirklich ALLE Buchungen und Kategorien löschen? Ein automatisches Backup wird vorher angelegt.')) return; snapshot('vor Löschen'); D = { cats: EAX.DEFAULT_CATS.map(c => ({ id: c.key, type: c.type, name: c.name, color: c.color })), entries: [], seq: 0 }; await flush(); toast('Alles gelöscht'); render(); };
}

function viewCats() {
  header('Kategorien', true);
  const li = c => `<button class="li" data-id="${c.id}"><i class="d" style="width:12px;height:12px;border-radius:50%;background:${c.color}"></i><div class="t">${esc(c.name)}<br><small>${D.entries.filter(e => e.cat === c.id).length} Buchungen</small></div><span class="muted">›</span></button>`;
  $('#main').innerHTML = `<div class="h2" style="margin-top:4px">Einnahmen</div><div class="list">${catsOf('in').map(li).join('')}</div><button class="btn" id="ni" style="width:100%;margin-top:10px">Neue Einnahmen-Kategorie</button>
  <div class="h2">Ausgaben</div><div class="list">${catsOf('out').map(li).join('')}</div><button class="btn" id="no" style="width:100%;margin-top:10px">Neue Ausgaben-Kategorie</button>`;
  $$('.li').forEach(b => b.onclick = () => catForm(D.cats.find(c => c.id === b.dataset.id)));
  $('#ni').onclick = () => catForm(null, 'in'); $('#no').onclick = () => catForm(null, 'out');
}
function catForm(c, type) {
  const isNew = !c, n = c ? D.entries.filter(e => e.cat === c.id).length : 0, others = c ? catsOf(c.type).filter(x => x.id !== c.id) : [];
  const box = openSheet(`<h3 style="margin:0 0 8px">${isNew ? 'Neue Kategorie' : 'Kategorie bearbeiten'}</h3>
    <div class="lab">Name</div><input id="cn" value="${esc(c ? c.name : '')}" autocomplete="off"><div class="lab">Farbe</div><input type="color" id="cc" value="${c ? c.color : '#3B6EA5'}">
    <div class="row" style="margin-top:18px">${isNew ? '' : '<button class="btn d" id="cd">Löschen</button>'}<button class="btn p" id="cs">Speichern</button></div>`);
  $('#cs', box).onclick = () => {
    const name = $('#cn', box).value.trim(); if (!name) { toast('Bitte einen Namen eingeben'); return; }
    if (isNew) D.cats.push({ id: 'c' + uid(), type, name, color: $('#cc', box).value }); else { c.name = name; c.color = $('#cc', box).value; }
    save(); closeSheet(); render();
  };
  if (!isNew) $('#cd', box).onclick = () => {
    if (!others.length) { toast('Es muss mindestens eine Kategorie je Art bleiben'); return; }
    let target = null;
    if (n) { const names = others.map((x, i) => (i + 1) + ' = ' + x.name).join('\n'); const a = prompt(`${n} Buchungen verwenden diese Kategorie. In welche Kategorie verschieben?\n${names}\n(Nummer eingeben)`, '1'); if (a === null) return; target = others[+a - 1]; if (!target) { toast('Ungültige Nummer'); return; } }
    else if (!confirm('Kategorie löschen?')) return;
    if (target) D.entries.forEach(e => { if (e.cat === c.id) e.cat = target.id; });
    D.cats = D.cats.filter(x => x.id !== c.id); if (F.cat === c.id) F.cat = '';
    save(); closeSheet(); render();
  };
}

/* ---------- Excel-Bibliothek bei Bedarf laden (lokal, sonst CDN) ---------- */
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); });
async function ensureXLSX() {
  if (window.XLSX) return;
  for (const u of ['vendor/xlsx.full.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js']) {
    try { await loadScript(u); if (window.XLSX) return; } catch (e) { }
  }
  throw new Error('Die Excel-Bibliothek konnte nicht geladen werden. Prüfe, ob im GitHub-Repository der Ordner „vendor“ mit der Datei xlsx.full.min.js liegt, oder ob du online bist.');
}

/* ---------- Backup, Import, Export ---------- */
function viewBackup() {
  header('Backup', true);
  const d = cfg.lastExport ? new Date(cfg.lastExport).toLocaleString('de-AT') : 'noch nie';
  $('#main').innerHTML = `<p>Die Daten liegen nur in diesem Browser. Zwei Schutzebenen:</p>
  <div class="h2" style="margin-top:6px">1. Sicherung in iCloud Drive (empfohlen)</div>
  <p class="muted">Tippe auf „Jetzt sichern“ und wähle im iOS-Menü <b>„In Dateien sichern“</b> → iCloud Drive. Die Datei kannst du jederzeit wieder importieren. Die App erinnert dich, wenn die letzte Sicherung älter als 7 Tage ist. Letzte Sicherung: ${d}.</p>
  <button class="btn p" id="bkn" style="width:100%">Jetzt sichern</button>
  <div class="h2">2. Automatische Tages-Sicherung (im Gerät)</div>
  <p class="muted">Einmal täglich beim Öffnen der App, die letzten 5 bleiben erhalten. Schützt vor Fehlbedienung, nicht vor Verlust des Geräts oder dem Löschen der Website-Daten.</p>
  <div class="list">${BK.length ? BK.map((b, i) => `<div class="li"><div class="t">${new Date(b.t).toLocaleString('de-AT')}<br><small>${b.n} Buchungen · ${esc(b.label)}</small></div><button class="btn s" data-i="${i}">Wiederherstellen</button></div>`).join('') : '<p class="muted">Noch keine Sicherung vorhanden.</p>'}</div>`;
  $('#bkn').onclick = () => exportFile('json');
  $$('[data-i]').forEach(b => b.onclick = async () => { const s = BK[+b.dataset.i]; if (!confirm('Aktuelle Daten durch diese Sicherung ersetzen?')) return; snapshot('vor Wiederherstellung'); D = JSON.parse(s.json); await flush(); toast('Wiederhergestellt'); viewBackup(); });
}
async function saveFile(name, blob) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
async function exportFile(kind) {
  const stamp = today(), sorted = [...D.entries].sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n);
  let blob, name;
  if (kind === 'json') { blob = new Blob([JSON.stringify({ app: 'haushaltsbuch', v: 1, exported: new Date().toISOString(), cats: D.cats, entries: D.entries, seq: D.seq })], { type: 'application/json' }); name = `Haushaltsbuch-Backup-${stamp}.json`; }
  else if (kind === 'csv') {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"', n = v => String(v).replace('.', ',');
    blob = new Blob(['\ufeffDatum;Text;Einnahme;Ausgaben;Kategorie\r\n' + sorted.map(e => [dmy(e.date), q(e.text), e.type === 'in' ? n(e.amount) : '', e.type === 'out' ? n(e.amount) : '', q(cat(e.cat).name)].join(';')).join('\r\n')], { type: 'text/csv' }); name = `Haushaltsbuch-${stamp}.csv`;
  } else {
    try { await ensureXLSX(); } catch (e) { alert(e.message); return; }
    const wb = XLSX.utils.book_new(), by = {}; sorted.forEach(e => (by[e.date.slice(0, 4)] = by[e.date.slice(0, 4)] || []).push(e));
    Object.keys(by).sort().forEach(y => {
      const ws = XLSX.utils.aoa_to_sheet([['Datum', 'Text', 'Einnahme', 'Ausgaben', 'Kategorie']].concat(by[y].map(e => ['', e.text, e.type === 'in' ? e.amount : null, e.type === 'out' ? e.amount : null, cat(e.cat).name])));
      by[y].forEach((e, i) => { ws['A' + (i + 2)] = { t: 'n', v: Math.round(Date.UTC(+e.date.slice(0, 4), +e.date.slice(5, 7) - 1, +e.date.slice(8, 10)) / 864e5) + 25569, z: 'dd.mm.yyyy' }; });
      ws['!cols'] = [{ wch: 12 }, { wch: 32 }, { wch: 11 }, { wch: 11 }, { wch: 36 }];
      XLSX.utils.book_append_sheet(wb, ws, 'EA_' + y);
    });
    if (!wb.SheetNames.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Datum', 'Text', 'Einnahme', 'Ausgaben', 'Kategorie']]), 'EA');
    blob = new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); name = `Haushaltsbuch-${stamp}.xlsx`;
  }
  if (await saveFile(name, blob) && kind === 'json') { cfg.lastExport = Date.now(); saveCfg(); toast('Backup erstellt'); if (tab === 'list' || (tab === 'more' && sub === 'backup')) render(); }
}
async function importFile(file) {
  try {
    const buf = await file.arrayBuffer();
    if (/\.json$/i.test(file.name)) {
      const j = JSON.parse(new TextDecoder().decode(buf));
      if (!j.cats || !j.entries) throw new Error('Keine gültige Backup-Datei');
      if (!confirm(`Backup mit ${j.entries.length} Buchungen laden? Die aktuellen Daten werden ersetzt (vorher wird automatisch ein Backup angelegt).`)) return;
      snapshot('vor Import'); D = { cats: j.cats, entries: j.entries, seq: j.seq || j.entries.length }; await flush(); toast('Backup geladen');
    } else {
      await ensureXLSX();
      const res = EAX.parseWorkbook(XLSX, XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: false }));
      if (!res.entries.length) throw new Error('Keine Buchungen gefunden (erwartet: Spalten Datum, Text, Einnahme, … Ausgaben)');
      const have = {}, key = e => [e.date, e.text, e.type, e.amount, e.cat].join('|');
      D.entries.forEach(e => have[key(e)] = (have[key(e)] || 0) + 1);
      const add = res.entries.filter(e => { const k = key(e); if (have[k] > 0) { have[k]--; return false; } return true; });
      const sheets = Object.entries(res.sheets).map(([k, v]) => `${k}: ${v}`).join('\n');
      if (!confirm(`Gefunden: ${res.entries.length} Buchungen\n${sheets}\n\n${res.entries.length - add.length} davon sind schon vorhanden.\n${add.length} Buchungen werden neu hinzugefügt. Fortfahren?`)) return;
      snapshot('vor Import');
      add.forEach(e => { if (!D.cats.some(c => c.id === e.cat)) { const d = EAX.DEFAULT_CATS.find(c => c.key === e.cat); D.cats.push({ id: d.key, type: d.type, name: d.name, color: d.color }); } D.entries.push({ id: uid(), n: ++D.seq, ...e }); });
      await flush(); toast(add.length + ' Buchungen importiert');
    }
    render();
  } catch (err) { alert('Import fehlgeschlagen: ' + err.message); }
}

/* ---------- Sperre (Face ID über WebAuthn) ---------- */
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function toggleLock() {
  if (cfg.lock) { if (!await unlock(true)) return; cfg.lock = false; cfg.cred = null; saveCfg(); toast('Sperre aus'); return render(); }
  if (!window.PublicKeyCredential) { alert('Dieser Browser unterstützt die Sperre nicht.'); return; }
  try {
    const cr = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Haushaltsbuch' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'haushaltsbuch', displayName: 'Haushaltsbuch' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } });
    cfg.cred = b64(cr.rawId); cfg.lock = true; saveCfg(); toast('Face ID Sperre aktiv'); render();
  } catch (e) { alert('Sperre konnte nicht eingerichtet werden: ' + e.message); }
}
async function unlock(silent) {
  try { await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(cfg.cred) }], userVerification: 'required', timeout: 60000 } }); if (!silent) $('#lock').hidden = true; return true; } catch (e) { return false; }
}
function showLock() {
  if (!cfg.lock || !cfg.cred) return;
  const l = $('#lock'); l.hidden = false;
  l.innerHTML = '<h1 style="margin:0">Haushaltsbuch</h1><p class="muted">Gesperrt</p><button class="btn p" id="ul">Mit Face ID entsperren</button>';
  $('#ul').onclick = () => unlock(); unlock();
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); flush(); } else if (cfg.lock && hiddenAt && Date.now() - hiddenAt > 30000) showLock();
});

/* ---------- Start ---------- */
async function init() {
  applyTheme();
  $$('#tabs button').forEach(b => b.onclick = () => go(b.dataset.t));
  $('#fab').onclick = () => entryForm();
  $('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };
  if (cfg.lock) showLock();
  try { const d = await kv.get('data'); if (d && d.cats && d.entries) D = d; BK = (await kv.get('backups')) || []; } catch (e) { }
  if (D.entries.length && !BK.some(b => b.label === 'automatisch' && iso(new Date(b.t)) === today())) snapshot('automatisch');
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  render();
  if (!D.entries.length) setTimeout(() => toast('Tipp: Mehr → Aus Excel importieren'), 600);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
init();
