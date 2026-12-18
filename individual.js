// =============================================================
// Análisis individual (EN PRUEBAS: cuenta de pruebas + INDIVIDUAL_EMAILS, ver canIndividual() en cloud.js)
// - #individual: la carpeta «Partidos» y un botón por equipo (el nuestro primero).
// - #indpartidos → #indpartido/<partido>: se elige el partido y se apunta cada gol: quién marca, desde qué
//   sitio de la pista, qué portera lo sufre y por dónde entra en la portería.
// - #indequipo/<equipo> → #indjugadora/<equipo>:<nº>: solo la imagen final con el % por zona
//   (pista: desde dónde marca; en las porteras, portería: dónde le entran). Sale sola de los partidos.
// Documento «individual» (se sincroniza): uno por partido, { id: 'partido:…', equipos: [a, b], fecha, goles }.
// Los documentos <equipo>:<nº> son de la versión anterior (goles marcados en la ficha y notas): se conservan.
// =============================================================

const KEY_INDIV = 'hoquei.individual';
const IND_OWN = 'telecable';
const IND_PORTERAS = [21, 23]; // nuestras porteras
let currentIndTeam = '';
let currentIndNum = '';
let currentIndGame = '';

const indAllowed = () => typeof canIndividual === 'function' && canIndividual();

// Equipos: el nuestro y todos los rivales (calendario + partidos guardados)
function indTeams() {
  const rivals = allRivals().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return [{ id: IND_OWN, name: TEAM, own: true }, ...rivals];
}
const indTeam = (id) => indTeams().find((t) => t.id === id) || null;

// Jugadoras de un equipo: [{ num, nombre, gr }]
function indPlayers(team) {
  if (!team) return [];
  if (team.own) return rosterOrder(PLAYERS).map((p) => ({ num: String(p.num), nombre: p.name, gr: IND_PORTERAS.includes(p.num) }));
  const R = rivalRoster(team.name);
  if (!R) return [];
  return [...R.jugadoras].sort((a, b) => (b.gr ? 1 : 0) - (a.gr ? 1 : 0) || (+a.num || 999) - (+b.num || 999))
    .map((j) => ({ num: String(j.num), nombre: j.nombre, gr: !!j.gr }));
}
const indName = (teamId, num) => { const p = indPlayers(indTeam(teamId)).find((x) => x.num === num); return num ? `${num}${p ? ' ' + p.nombre : ''}` : ''; };

const indDocId = (teamId, num) => `${teamId}:${num}`;
const indDoc = (id) => load(KEY_INDIV, []).find((x) => x.id === id) || null;
const indGameDocs = () => load(KEY_INDIV, []).filter((d) => d.id.startsWith('partido:'));

// Puntos de una jugadora: los apuntados en los partidos y los que se marcaron antes en su ficha
const indOldPoints = (teamId, player) => (indDoc(indDocId(teamId, player.num)) || {})[player.gr ? 'porteria' : 'pista'] || [];
function indPoints(teamId, player) {
  const goals = indGameDocs().flatMap((d) => (d.goles || []).map((g) => ({ ...g, otro: (d.equipos || []).find((x) => x !== g.equipo) })));
  const own = player.gr
    ? goals.filter((g) => g.otro === teamId && g.gr === player.num && g.porteria).map((g) => ({ ...g.porteria, tipo: g.tipo }))
    : goals.filter((g) => g.equipo === teamId && g.num === player.num && g.pista).map((g) => ({ ...g.pista, tipo: g.tipo }));
  return [...indOldPoints(teamId, player), ...own].map((x) => ({ ...x, tipo: IND_TIPOS[x.tipo] ? x.tipo : 'juego' }));
}

function indCard(title, sub, onclick, cls = '', num = null) {
  const b = document.createElement('button');
  b.className = 'jug-card ' + cls;
  b.innerHTML = `${num == null ? '' : '<span class="jug-num"></span>'}<span class="jug-main"><b></b><small></small></span><span class="jug-go">›</span>`;
  if (num != null) b.querySelector('.jug-num').textContent = num;
  b.querySelector('b').textContent = title;
  b.querySelector('small').textContent = sub;
  b.onclick = onclick;
  return b;
}
const indN = (n) => `${n} gol${n === 1 ? '' : 'es'}`;

// ---------- Inicio: Partidos y equipos ----------

function renderIndTeams() {
  const n = indGameDocs().reduce((a, d) => a + (d.goles || []).length, 0);
  const h = Object.assign(document.createElement('h2'), { textContent: 'Equipos' });
  $('indList').replaceChildren(
    indCard('📁 Partidos', n ? `Apuntar los goles · ${indN(n)} apuntado${n === 1 ? '' : 's'}` : 'Apuntar los goles de cada partido', () => go('indpartidos'), 'ind-games'),
    h,
    ...indTeams().map((t) => { const k = indPlayers(t).length; return indCard(t.name, k ? `${k} jugadoras` : 'Sin plantilla', () => go('indequipo/' + t.id), t.own ? 'ind-own' : ''); }),
  );
}

// ---------- Jugadoras de un equipo ----------

function renderIndTeam() {
  const t = indTeam(currentIndTeam);
  const box = $('indTeamList');
  const players = indPlayers(t);
  if (!players.length) {
    box.innerHTML = `<p class="hint">No tenemos la plantilla de este equipo. Se puede añadir en su ficha de <a href="#rival/${escapeHtml(t.id)}">Rivales</a>.</p>`;
    return;
  }
  box.replaceChildren(...players.map((p) => {
    const n = indPoints(t.id, p).length;
    return indCard(p.nombre || `Jugadora ${p.num}`, [p.gr ? 'Portera' : '', n ? `${indN(n)} ${p.gr ? 'recibido' : 'marcado'}${n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '),
      () => go('indjugadora/' + indDocId(t.id, p.num)), '', p.num);
  }));
}

// ---------- Jugadora: solo la imagen final ----------

function renderIndPlayer() {
  const box = $('indBody');
  const t = indTeam(currentIndTeam);
  const p = indPlayers(t).find((x) => x.num === currentIndNum);
  if (!t || !p) { box.innerHTML = '<p class="hint">No se encuentra esta jugadora.</p>'; return; }
  const pts = indPoints(t.id, p), old = indOldPoints(t.id, p).length;
  // una imagen por tipo de gol: Jugada, Falta directa y Penalti
  const byType = Object.keys(IND_TIPOS).map((k) => [k, pts.filter((x) => x.tipo === k)]);
  box.innerHTML = `${pts.length ? '' : '<p class="hint">Todavía no hay goles. Se apuntan en «📁 Partidos».</p>'}
    ${byType.map(([k, list]) => `<h4>${IND_TIPOS[k]} <small class="muted">· ${indN(list.length)}</small></h4>
      <div class="ind-goal-sum">${indImage(t, p, list, k)}</div>
      <div class="row-btns"><button type="button" class="ghost small" data-png="${k}" ${list.length ? '' : 'disabled'}>⬇ Descargar imagen</button></div>`).join('')}
    <div class="row-btns"><button type="button" class="primary small-btn" id="indGoalPngAll" ${pts.length ? '' : 'disabled'}>⬇ Descargar las 3 imágenes</button></div>
    ${old ? `<p class="hint">Incluye ${indN(old)} que marcaste aquí antes, sin partido. <button type="button" class="ghost small" id="indOldDel">Quitarlos</button></p>` : ''}`;
  box.querySelectorAll('[data-png]').forEach((b) => (b.onclick = async () => shareOrDownload(await indPng(t, p, byType.find(([k]) => k === b.dataset.png)[1], b.dataset.png))));
  $('indGoalPngAll').onclick = async () => {
    const files = [];
    for (const [k, list] of byType) files.push(await indPng(t, p, list, k));
    shareAllOrZip(files, `${indFileBase(p)} - Jugada, Falta directa y Penalti`);
  };
  if (old) $('indOldDel').onclick = () => {
    if (!confirm(`¿Quitar ${old === 1 ? 'el gol' : `los ${old} goles`} que marcaste en esta ficha sin partido?`)) return;
    const d = indDoc(indDocId(t.id, p.num));
    d[p.gr ? 'porteria' : 'pista'] = [];
    upsert(KEY_INDIV, 'individual', d);
    renderIndPlayer();
  };
}

// ---------- Partidos ----------

// Toda la liga (los nuestros, de calendar.js; los demás, de liga.js), los nuestros guardados y los añadidos a mano:
// { id, fecha, hora, jornada, titulo, a, b, rec, resultado } (a y b: equipos, el local primero)
function indGames() {
  const history = load(KEY_HISTORY, []).filter((r) => r.mode === 'partido'), used = new Set(), out = [];
  const add = (id, fecha, hora, rival, local, jornada, rec) => {
    const R = rivalId(rival);
    if (rec) used.add(rec.id);
    out.push({ id, fecha: fecha || '', hora, jornada, a: local ? IND_OWN : R, b: local ? R : IND_OWN, rec });
  };
  CALENDARIO.forEach((f) => add(f.id, f.fecha, f.hora, f.rival, f.local, f.jornada, recordForFixture(f, history)));
  LIGA.forEach((f) => out.push({ id: f.id, fecha: f.fecha, hora: f.hora, jornada: f.jornada, a: rivalId(f.a), b: rivalId(f.b), rec: null, resultado: f.resultado }));
  history.filter((r) => !used.has(r.id) && r.info.rival && rivalKey(r.info.rival)).forEach((r) => add(r.id, r.info.fecha, r.info.hora, r.info.rival, r.info.local !== 'fuera', r.info.jornada, r));
  indGameDocs().forEach((d) => {
    const id = d.id.slice(8);
    if (!out.some((g) => g.id === id)) out.push({ id, fecha: d.fecha || '', a: d.equipos[0], b: d.equipos[1], rec: null, extra: true });
  });
  const names = new Map(indTeams().map((t) => [t.id, t.name])), name = (id) => names.get(id) || id;
  out.forEach((g) => { g.titulo = `${name(g.a)} – ${name(g.b)}`; });
  return out.sort((x, y) => y.fecha.localeCompare(x.fecha));
}
const indGame = (id) => indGames().find((g) => g.id === id) || null;
const indGameGoals = (id) => (indDoc('partido:' + id) || {}).goles || [];
function saveIndGame(g, goles) {
  upsert(KEY_INDIV, 'individual', { ...(indDoc('partido:' + g.id) || {}), id: 'partido:' + g.id, equipos: [g.a, g.b], fecha: g.fecha, goles });
}

let indGamesTeam = '', indGamesRound = ''; // filtros de la lista ('' = todos)
let indGamesNext = false; // «Partidos por jugar» abierto

function renderIndGames(force = false) {
  const box = $('indGamesList');
  if (!force && box.querySelector('.ind-new-game[open]')) return; // se está añadiendo un partido
  const e = escapeHtml, teams = indTeams(), all = indGames();
  const counts = new Map(indGameDocs().map((d) => [d.id.slice(8), (d.goles || []).length])), goalsOf = (g) => counts.get(g.id) || 0;
  const opts = (sel) => teams.map((t) => `<option value="${e(t.id)}" ${t.id === sel ? 'selected' : ''}>${e(t.name)}</option>`).join('');
  const rounds = [...new Set(all.map((g) => +g.jornada).filter(Boolean))].sort((x, y) => x - y);
  const list = all.filter((g) => (!indGamesTeam || g.a === indGamesTeam || g.b === indGamesTeam) && (!indGamesRound || +g.jornada === +indGamesRound));
  const isNext = (g) => !g.rec && !g.extra && (!g.fecha || g.fecha > today()) && !goalsOf(g);
  const card = (g) => {
    const n = goalsOf(g);
    const res = g.rec ? (g.a === IND_OWN ? score(g.rec) : [...score(g.rec)].reverse()).join('-') : g.resultado;
    return indCard(g.titulo, [g.fecha ? fmtDate(g.fecha) + (g.hora ? ' ' + g.hora : '') : 'Sin fecha', res, n ? `${indN(n)} apuntado${n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '),
      () => go('indpartido/' + g.id), g.a === IND_OWN || g.b === IND_OWN ? 'ind-own' : '');
  };
  // agrupados por jornada
  const groups = (games) => {
    const by = new Map();
    games.forEach((g) => { const k = +g.jornada || 0; by.set(k, [...(by.get(k) || []), g]); });
    return [...by].flatMap(([k, l]) => [Object.assign(document.createElement('h2'), { textContent: k ? 'Jornada ' + k : 'Otros partidos' }), ...l.map(card)]);
  };
  const top = document.createElement('div');
  top.className = 'ind-filter';
  top.innerHTML = `<select id="indGamesTeam" aria-label="Equipo"><option value="">Todos los equipos</option>${opts(indGamesTeam)}</select>
    <select id="indGamesRound" aria-label="Jornada"><option value="">Todas las jornadas</option>${rounds.map((n) => `<option value="${n}" ${n === +indGamesRound ? 'selected' : ''}>Jornada ${n}</option>`).join('')}</select>`;
  const add = document.createElement('details');
  add.className = 'ind-new-game';
  add.innerHTML = `<summary>＋ Otro partido (amistoso, copa…)</summary>
    <div class="form"><label>Local <select id="indNewA">${opts(teams[0].id)}</select></label><label>Visitante <select id="indNewB">${opts(teams[1].id)}</select></label>
    <label>Fecha <input id="indNewDate" type="date" value="${today()}"></label></div>
    <div class="row-btns"><button type="button" class="primary small-btn" id="indNewOk">Añadir partido</button></div>`;
  const past = list.filter((g) => !isNext(g)).sort((x, y) => (+y.jornada || 99) - (+x.jornada || 99) || x.fecha.localeCompare(y.fecha) || (x.hora || '').localeCompare(y.hora || ''));
  const next = list.filter(isNext).sort((x, y) => x.jornada - y.jornada || (x.fecha || '9').localeCompare(y.fecha || '9') || (x.hora || '').localeCompare(y.hora || ''));
  const nextBox = document.createElement('details');
  nextBox.className = 'ind-next';
  nextBox.hidden = !next.length;
  nextBox.open = indGamesNext || !past.length;
  nextBox.innerHTML = `<summary>Partidos por jugar (${next.length})</summary>`;
  nextBox.ontoggle = () => { if (past.length) indGamesNext = nextBox.open; };
  const nextList = Object.assign(document.createElement('div'), { className: 'jug-list' });
  nextList.append(...groups(next));
  nextBox.append(nextList);
  const src = Object.assign(document.createElement('p'), { className: 'hint', textContent: `Calendario de la liga: página de la RFEP guardada el ${fmtDate(LIGA_FECHA)}. Las fechas y los resultados de los demás equipos pueden haber cambiado.` });
  box.replaceChildren(top, add, ...groups(past), nextBox, src);
  $('indGamesTeam').onchange = (ev) => { indGamesTeam = ev.target.value; renderIndGames(true); };
  $('indGamesRound').onchange = (ev) => { indGamesRound = ev.target.value; renderIndGames(true); };
  $('indNewOk').onclick = () => {
    const a = $('indNewA').value, b = $('indNewB').value;
    if (a === b) { alert('Elige dos equipos distintos.'); return; }
    const g = { id: uid(), a, b, fecha: $('indNewDate').value };
    saveIndGame(g, []);
    go('indpartido/' + g.id);
  };
}

// ---------- Un partido: apuntar los goles ----------

let indDraft = null; // gol que se está apuntando: { game, id, equipo, num, gr, tipo, pista, porteria, ev }
const indNewDraft = (game) => ({ game, id: null, equipo: IND_OWN, num: '', gr: '', tipo: 'juego', pista: null, porteria: null, ev: null });

// Goles registrados en la app en ese partido que aún no están apuntados aquí
function indPending(g) {
  if (!g.rec) return [];
  const done = new Set(indGameGoals(g.id).map((x) => x.ev).filter(Boolean));
  const rival = g.a === IND_OWN ? g.b : g.a;
  return g.rec.events.filter((ev) => ev.type === 'gol' && !done.has(ev.id)).map((ev) => {
    const fav = ev.side === 'favor';
    const gk = fav ? null : onCourtAt(ev.part, ev.t, g.rec).find((n) => IND_PORTERAS.includes(n));
    return { ev: ev.id, equipo: fav ? IND_OWN : rival, num: String((fav ? ev.num : ev.rival) || ''), gr: gk ? String(gk) : '', tipo: IND_TIPOS[ev.via] ? ev.via : 'juego', texto: `${ev.part}ªP ${fmt(ev.t)}` };
  });
}

function renderIndGame() {
  const g = indGame(currentIndGame), box = $('indGameBody');
  if (!g) { box.innerHTML = '<p class="hint">No se encuentra este partido.</p>'; return; }
  const e = escapeHtml;
  if (!indDraft || indDraft.game !== g.id) indDraft = { ...indNewDraft(g.id), equipo: g.a === IND_OWN || g.b === IND_OWN ? IND_OWN : g.a };
  const d = indDraft, goals = indGameGoals(g.id), other = d.equipo === g.a ? g.b : g.a;
  const A = indTeam(g.a) || { id: g.a, name: g.a }, B = indTeam(g.b) || { id: g.b, name: g.b };
  const scorers = indPlayers(d.equipo === g.a ? A : B), rest = indPlayers(d.equipo === g.a ? B : A);
  const gks = rest.some((p) => p.gr) ? rest.filter((p) => p.gr) : rest;
  if (!d.gr && gks.length === 1) d.gr = gks[0].num;
  const pending = indPending(g);
  const btns = (list, sel, attr) => list.map((p) => `<button type="button" class="chip-btn ${p.num === sel ? 'active' : ''}" data-${attr}="${e(p.num)}"><b>${e(p.num)}</b> ${e(p.nombre)}</button>`).join('') || '<p class="hint">No tenemos la plantilla de este equipo: se añade en su ficha de Rivales.</p>';
  const name = (id) => (id === g.a ? A : B).name;

  box.innerHTML = `<p class="meta">${e(g.titulo)} · ${fmtDate(g.fecha)}</p>
    ${pending.length ? `<h4>Goles del partido sin colocar (${pending.length})</h4><p class="hint">Toca uno para rellenar lo que ya se sabe, o apúntalo desde cero abajo.</p>
      <div class="chips-filter">${pending.map((x) => `<button type="button" class="chip-btn ${x.ev === d.ev ? 'active' : ''}" data-ev="${e(x.ev)}">${e(x.texto)} · ${e(indName(x.equipo, x.num) || name(x.equipo))}</button>`).join('')}</div>` : ''}
    <h4>${d.id ? 'Cambiar el gol' : 'Apuntar un gol'}</h4>
    <div class="ind-step"><b>1. ¿Quién marca?</b>
      <div class="seg wide" id="indEq">${[A, B].map((t) => `<button type="button" data-eq="${e(t.id)}" class="${t.id === d.equipo ? 'active' : ''}">${e(t.name)}</button>`).join('')}</div>
      <div class="chips-filter">${btns(scorers, d.num, 'num')}</div>
      <div class="seg" id="indTipo">${Object.entries(IND_TIPOS).map(([k, l]) => `<button type="button" data-tipo="${k}" class="${k === d.tipo ? 'active' : ''}">${l}</button>`).join('')}</div></div>
    <div class="ind-step"><b>2. ¿Desde dónde?</b> <small class="muted">Toca en la pista (ataca hacia la derecha)</small>
      <div class="ind-goal-edit" id="indPista">${indRinkSvg(d.pista ? [d.pista] : [], 'edit')}</div></div>
    <div class="ind-step"><b>3. ¿Qué portera lo sufre?</b> <small class="muted">${e(name(other))}</small>
      <div class="chips-filter">${btns(gks, d.gr, 'gr')}</div></div>
    <div class="ind-step"><b>4. ¿Por dónde entra?</b> <small class="muted">Toca en la portería</small>
      <div class="ind-goal-edit ind-porteria" id="indPorteria">${indGoalSvg(d.porteria ? [d.porteria] : [], 'edit')}</div></div>
    <div class="row-btns"><button type="button" class="primary" id="indSave">${d.id ? 'Guardar cambios' : 'Guardar gol'}</button>
      ${d.id || d.num || d.pista || d.porteria ? '<button type="button" class="ghost" id="indCancel">Cancelar</button>' : ''}</div>
    <h4>Goles apuntados (${goals.length})</h4>
    ${goals.length ? goals.map((x) => `<div class="ind-goal-row"><button type="button" class="ghost" data-edit="${e(x.id)}"><b>${e(indName(x.equipo, x.num))}</b> <small>${e(name(x.equipo))} · ${IND_TIPOS[x.tipo] || ''}${x.pista ? ' · ' + indRinkZone2(x.pista) : ''}</small>
        <small>${x.gr ? 'Portera: ' + e(indName(x.equipo === g.a ? g.b : g.a, x.gr)) : 'Sin portera'}${x.porteria ? ' · ' + indGoalZone(x.porteria) : ''}</small></button>
        <button type="button" class="ghost small danger" data-del="${e(x.id)}">Borrar</button></div>`).join('') : '<p class="hint">Todavía ninguno.</p>'}
    ${g.extra ? '<div class="row-btns"><button type="button" class="ghost small danger" id="indGameDel">Borrar este partido</button></div>' : ''}`;

  const on = (sel, fn) => box.querySelectorAll(sel).forEach((b) => (b.onclick = () => { fn(b.dataset); renderIndGame(); }));
  on('[data-ev]', (x) => { const { texto, ...p } = pending.find((y) => y.ev === x.ev); indDraft = { ...indNewDraft(g.id), ...p }; indSpot(); });
  on('[data-eq]', (x) => { if (x.eq !== d.equipo) Object.assign(d, { equipo: x.eq, num: '', gr: '', ev: null }); });
  on('[data-num]', (x) => { d.num = x.num; });
  on('[data-gr]', (x) => { d.gr = d.gr === x.gr ? '' : x.gr; });
  on('[data-tipo]', (x) => { d.tipo = x.tipo; indSpot(); });
  on('[data-edit]', (x) => { indDraft = { ...indNewDraft(g.id), ...goals.find((y) => y.id === x.edit) }; window.scrollTo(0, 0); });
  on('[data-del]', (x) => { if (confirm('¿Borrar este gol?')) { saveIndGame(g, goals.filter((y) => y.id !== x.del)); if (d.id === x.del) indDraft = null; } });
  if ($('indCancel')) on('#indCancel', () => { indDraft = null; });
  indTap($('indPista'), IND_RINK, (p) => { d.pista = p; renderIndGame(); });
  indTap($('indPorteria'), IND_GOAL, (p) => { d.porteria = p; renderIndGame(); });
  $('indSave').onclick = () => {
    if (!d.num) { alert('Elige quién marca el gol.'); return; }
    if (!d.pista && !d.porteria) { alert('Toca en la pista desde dónde marca, o en la portería por dónde entra.'); return; }
    if (d.porteria && !d.gr) { alert('Elige la portera que sufre el gol.'); return; }
    const { game, ...gol } = d;
    const list = indGameGoals(g.id);
    saveIndGame(g, d.id ? list.map((y) => (y.id === d.id ? gol : y)) : [...list, { ...gol, id: uid() }]);
    // para el siguiente gol se queda elegido el mismo equipo
    indDraft = { ...indNewDraft(g.id), equipo: d.equipo };
    toast('Gol guardado');
    renderIndGame();
  };
  if ($('indGameDel')) $('indGameDel').onclick = () => {
    if (!confirm('¿Borrar este partido y sus goles apuntados?')) return;
    remove(KEY_INDIV, 'individual', 'partido:' + g.id);
    go('indpartidos');
  };
}

// Penalti y falta directa: el sitio ya se sabe (se puede mover tocando la pista)
function indSpot() {
  const d = indDraft, x = { penalti: 30.6, fd: 28.6 }[d.tipo];
  if (x && (!d.pista || d.pista.auto)) d.pista = { x: x / 40, y: 0.5, auto: true };
  else if (!x && d.pista && d.pista.auto) d.pista = null;
}

// Tocar en un dibujo → punto en 0–1 (fuera del dibujo no cuenta)
function indTap(box, { X0, Y0, IW, IH }, fn) {
  const svg = box.querySelector('svg');
  svg.onclick = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const x = (p.x - X0) / IW, y = (p.y - Y0) / IH;
    if (x < -0.04 || x > 1.04 || y < -0.06 || y > 1.04) return;
    const clamp = (v) => Math.round(Math.min(0.995, Math.max(0.005, v)) * 1000) / 1000;
    fn({ x: clamp(x), y: clamp(y) });
  };
}

// Comprobar la dirección; devuelve false si hay que salir
function indRoute(route, arg) {
  if (!indAllowed()) { location.replace('#inicio'); return false; }
  if (route === 'indpartidos') { const d = $('indGamesList').querySelector('.ind-new-game[open]'); if (d) d.open = false; }
  if (route === 'indpartido') {
    if (arg !== currentIndGame) indDraft = null;
    currentIndGame = arg || '';
    if (!indGame(currentIndGame)) { location.replace('#indpartidos'); return false; }
  }
  if (route === 'indequipo') {
    currentIndTeam = arg || '';
    if (!indTeam(currentIndTeam)) { location.replace('#individual'); return false; }
  }
  if (route === 'indjugadora') {
    const [team, num] = decodeURIComponent(arg || '').split(':');
    currentIndTeam = team || '';
    currentIndNum = num || '';
    const t = indTeam(currentIndTeam);
    if (!t) { location.replace('#individual'); return false; }
    if (!indPlayers(t).some((x) => x.num === currentIndNum)) { location.replace('#indequipo/' + t.id); return false; }
  }
  return true;
}

function indTitle(route) {
  if (route === 'indpartidos') return 'Partidos';
  if (route === 'indpartido') return (indGame(currentIndGame) || {}).titulo || 'Partido';
  const t = indTeam(currentIndTeam);
  if (route === 'indequipo') return t ? t.name : 'Equipo';
  const p = indPlayers(t).find((x) => x.num === currentIndNum);
  return p ? `${p.num} · ${p.nombre}` : 'Jugadora';
}

// =============================================================
// Dibujos: portería (3 × 3 zonas) y pista (zonas de IND_RINK_ZONES)
// mode 'edit': para tocar, con el punto elegido · 'summary': todos los goles y el % de cada zona
// =============================================================

// Nombre de los archivos descargados: «Viki (portera) - Penalti.png», «Ana Catarina - Jugada.png»
const indFileBase = (p) => `${p.nombre}${p.gr ? ' (portera)' : ''}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const IND_TIPOS = { juego: 'Jugada', fd: 'Falta directa', penalti: 'Penalti' };
const IND_GOAL = { W: 360, H: 250, X0: 30, Y0: 26, IW: 300, IH: 185 }; // portería de hockey: 1,70 × 1,05 m
const IND_COLS = ['Izquierda', 'Centro', 'Derecha'];
const IND_ROWS = ['Arriba', 'Media altura', 'Abajo'];
const indZone = (g) => [Math.min(2, Math.floor(g.y * 3)), Math.min(2, Math.floor(g.x * 3))]; // [fila, columna]


// SVG de la portería. mode: 'edit' (puntos) | 'summary' (zonas con % y puntos)
function indGoalSvg(goals, mode, title = '') {
  const { W, H, X0, Y0, IW, IH } = IND_GOAL;
  const top = title ? 44 : 0;
  const px = (g) => X0 + g.x * IW, py = (g) => top + Y0 + g.y * IH;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + top}" class="ind-goal-svg" font-family="Calibri, Arial, sans-serif">`;
  s += `<rect width="${W}" height="${H + top}" fill="#ffffff"/>`;
  if (title) s += `<text x="${W / 2}" y="20" text-anchor="middle" font-size="15" font-weight="700" fill="#1d2433">${escapeHtml(title.split('\n')[0])}</text>
    <text x="${W / 2}" y="37" text-anchor="middle" font-size="11.5" fill="#5b6472">${escapeHtml(title.split('\n')[1] || '')}</text>`;
  // red
  s += `<g stroke="#dfe3e8" stroke-width="1">`;
  for (let x = X0 + 15; x < X0 + IW; x += 15) s += `<line x1="${x}" y1="${top + Y0}" x2="${x}" y2="${top + Y0 + IH}"/>`;
  for (let y = top + Y0 + 15; y < top + Y0 + IH; y += 15) s += `<line x1="${X0}" y1="${y}" x2="${X0 + IW}" y2="${y}"/>`;
  s += '</g>';
  const total = goals.length;
  if (mode === 'summary') {
    const counts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    goals.forEach((g) => { const [r, c] = indZone(g); counts[r][c]++; });
    const max = Math.max(1, ...counts.flat());
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const n = counts[r][c], x = X0 + (c * IW) / 3, y = top + Y0 + (r * IH) / 3;
      // un solo color, más intenso cuantos más goles (0 goles: sin color)
      if (n) s += `<rect x="${x + 1}" y="${y + 1}" width="${IW / 3 - 2}" height="${IH / 3 - 2}" fill="#c1121f" fill-opacity="${(0.15 + 0.7 * (n / max)).toFixed(2)}"/>`;
    }
    s += `<g stroke="#9aa3ae" stroke-width="1" stroke-dasharray="4 3">
      <line x1="${X0 + IW / 3}" y1="${top + Y0}" x2="${X0 + IW / 3}" y2="${top + Y0 + IH}"/><line x1="${X0 + (2 * IW) / 3}" y1="${top + Y0}" x2="${X0 + (2 * IW) / 3}" y2="${top + Y0 + IH}"/>
      <line x1="${X0}" y1="${top + Y0 + IH / 3}" x2="${X0 + IW}" y2="${top + Y0 + IH / 3}"/><line x1="${X0}" y1="${top + Y0 + (2 * IH) / 3}" x2="${X0 + IW}" y2="${top + Y0 + (2 * IH) / 3}"/></g>`;
    // % de cada zona arriba a la izquierda de la zona; los puntos encima, para que se vean todos
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const n = counts[r][c], x = X0 + (c * IW) / 3 + 5, y = top + Y0 + (r * IH) / 3 + 5;
      const pctTxt = total ? Math.round((n / total) * 100) + ' %' : '—';
      s += `<rect x="${x}" y="${y}" width="50" height="27" rx="6" fill="#ffffff" fill-opacity="${n ? 0.92 : 0.7}"/>
        <text x="${x + 25}" y="${y + 13}" text-anchor="middle" font-size="13.5" font-weight="700" fill="${n ? '#1d2433' : '#8a8f98'}">${pctTxt}</text>
        <text x="${x + 25}" y="${y + 23}" text-anchor="middle" font-size="8.5" fill="#5b6472">${n} gol${n === 1 ? '' : 'es'}</text>`;
    }
    goals.forEach((g) => (s += `<circle cx="${px(g)}" cy="${py(g)}" r="5" fill="#1d2433" stroke="#ffffff" stroke-width="2"/>`));
  } else {
    goals.forEach((g, i) => (s += `<circle cx="${px(g)}" cy="${py(g)}" r="7" fill="${i === goals.length - 1 ? '#d62828' : '#1d2433'}" stroke="#ffffff" stroke-width="2"/>`));
  }
  // marco (postes y larguero) y suelo
  s += `<path d="M${X0 - 5} ${top + Y0 + IH + 4} V${top + Y0 - 5} H${X0 + IW + 5} V${top + Y0 + IH + 4}" fill="none" stroke="#d62828" stroke-width="10" stroke-linejoin="round"/>`;
  s += `<line x1="6" y1="${top + Y0 + IH + 6}" x2="${W - 6}" y2="${top + Y0 + IH + 6}" stroke="#8a8f98" stroke-width="3"/>`;
  s += `<text x="${W / 2}" y="${top + H - 12}" text-anchor="middle" font-size="10.5" fill="#5b6472">Vista desde el campo (como la ve quien tira)${mode === 'summary' ? ` · ${total} gol${total === 1 ? '' : 'es'}` : ''}</text>`;
  return s + '</svg>';
}

// ---------- Pista: desde dónde marca ----------
// Pista de 40 × 20 m (20 unidades por metro), atacando hacia la derecha: arriba es su izquierda.

const IND_RINK = { W: 840, H: 470, X0: 20, Y0: 20, IW: 800, IH: 400 };
// Zonas en metros [x1, y1, x2, y2] (el área va de 30,6 a 36 m; la portería está en 36 m)
const IND_RINK_ZONES = [
  ['Campo propio', 0, 0, 20, 20],
  ['Lejos · izquierda', 20, 0, 30.6, 5.5], ['Lejos · centro', 20, 5.5, 30.6, 14.5], ['Lejos · derecha', 20, 14.5, 30.6, 20],
  ['Al lado del área · izquierda', 30.6, 0, 36, 5.5], ['Dentro del área', 30.6, 5.5, 36, 14.5], ['Al lado del área · derecha', 30.6, 14.5, 36, 20],
  ['Detrás de la portería', 36, 0, 40, 20],
];
const indRinkZone = (g) => IND_RINK_ZONES.findIndex(([, x1, y1, x2, y2]) => g.x * 40 >= x1 && g.x * 40 < x2 && g.y * 20 >= y1 && g.y * 20 < y2);

// SVG de la pista. mode: 'edit' (puntos) | 'summary' (zonas con % y puntos)
function indRinkSvg(goals, mode, title = '') {
  const { W, H, X0, Y0, IW, IH } = IND_RINK, M = 20;
  const top = title ? 92 : 0, oy = top + Y0;
  const X = (m) => X0 + m * M, Y = (m) => oy + m * M;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + top}" class="ind-goal-svg" font-family="Calibri, Arial, sans-serif">`;
  s += `<rect width="${W}" height="${H + top}" fill="#ffffff"/>`;
  if (title) s += `<text x="${W / 2}" y="42" text-anchor="middle" font-size="32" font-weight="700" fill="#1d2433">${escapeHtml(title.split('\n')[0])}</text>
    <text x="${W / 2}" y="76" text-anchor="middle" font-size="23" fill="#5b6472">${escapeHtml(title.split('\n')[1] || '')}</text>`;
  s += `<rect x="${X0}" y="${oy}" width="${IW}" height="${IH}" rx="24" fill="#eef4fa"/>`;
  const total = goals.length;
  const counts = IND_RINK_ZONES.map(() => 0);
  if (mode === 'summary') {
    goals.forEach((g) => { const z = indRinkZone(g); if (z >= 0) counts[z]++; });
    const max = Math.max(1, ...counts);
    s += `<clipPath id="indRinkClip"><rect x="${X0}" y="${oy}" width="${IW}" height="${IH}" rx="24"/></clipPath><g clip-path="url(#indRinkClip)">`;
    IND_RINK_ZONES.forEach(([, x1, y1, x2, y2], i) => {
      const box = `x="${X(x1)}" y="${Y(y1)}" width="${(x2 - x1) * M}" height="${(y2 - y1) * M}"`;
      if (counts[i]) s += `<rect ${box} fill="#c1121f" fill-opacity="${(0.15 + 0.7 * (counts[i] / max)).toFixed(2)}"/>`;
      s += `<rect ${box} fill="none" stroke="#7d8794" stroke-width="1.5" stroke-dasharray="7 5"/>`;
    });
    s += '</g>';
  }
  // líneas de la pista: medio campo, círculo central, áreas, porterías y puntos de falta directa y penalti
  const end = (gx, dir) => `<rect x="${dir > 0 ? X(gx) : X(gx - 5.4)}" y="${Y(5.5)}" width="${5.4 * M}" height="${9 * M}"/>
    <path d="M${X(gx)} ${Y(8.5)} A${1.5 * M} ${1.5 * M} 0 0 ${dir > 0 ? 1 : 0} ${X(gx)} ${Y(11.5)}"/>`;
  const net = (gx, dir) => `<rect x="${dir > 0 ? X(gx - 0.9) : X(gx)}" y="${Y(9.15)}" width="${0.9 * M}" height="${1.7 * M}" fill="#d62828" fill-opacity="0.25" stroke="#d62828" stroke-width="4"/>`;
  const spots = (gx, dir) => [5.4, 7.4].map((d) => `<circle cx="${X(gx + dir * d)}" cy="${Y(10)}" r="4" fill="#2b5c8a"/>`).join('');
  s += `<g fill="none" stroke="#2b5c8a" stroke-width="3"><line x1="${X(20)}" y1="${Y(0)}" x2="${X(20)}" y2="${Y(20)}"/><circle cx="${X(20)}" cy="${Y(10)}" r="${3 * M}"/>${end(4, 1)}${end(36, -1)}</g>`;
  s += net(4, 1) + net(36, -1) + spots(4, 1) + spots(36, -1);
  s += `<rect x="${X0}" y="${oy}" width="${IW}" height="${IH}" rx="24" fill="none" stroke="#1d2433" stroke-width="6"/>`;
  if (mode === 'summary') {
    // % de cada zona arriba a la izquierda; los puntos encima, para que se vean todos
    IND_RINK_ZONES.forEach(([, x1, y1], i) => {
      const n = counts[i], x = X(x1) + 5, y = Y(y1) + (x1 === 0 || x1 === 36 ? 14 : 6) , px = x1 === 0 ? x + 8 : x;
      s += `<rect x="${px}" y="${y}" width="70" height="42" rx="8" fill="#ffffff" fill-opacity="${n ? 0.92 : 0.7}"/>
        <text x="${px + 35}" y="${y + 21}" text-anchor="middle" font-size="21" font-weight="700" fill="${n ? '#1d2433' : '#8a8f98'}">${total ? Math.round((n / total) * 100) + ' %' : '—'}</text>
        <text x="${px + 35}" y="${y + 37}" text-anchor="middle" font-size="14" fill="#5b6472">${n} gol${n === 1 ? '' : 'es'}</text>`;
    });
  }
  goals.forEach((g, i) => (s += `<circle cx="${X(g.x * 40)}" cy="${Y(g.y * 20)}" r="${mode === 'summary' ? 8 : 10}" fill="${mode === 'edit' && i === total - 1 ? '#d62828' : '#1d2433'}" stroke="#ffffff" stroke-width="3"/>`));
  s += `<text x="${W / 2}" y="${top + H - 16}" text-anchor="middle" font-size="22" fill="#5b6472">Ataca hacia la derecha →${mode === 'summary' ? ` · ${total} gol${total === 1 ? '' : 'es'}` : ''}</text>`;
  return s + '</svg>';
}

const indRinkZone2 = (p) => (IND_RINK_ZONES[indRinkZone(p)] || [''])[0].toLowerCase();
const indGoalZone = (p) => { const [r, c] = indZone(p); return `${IND_ROWS[r]} ${IND_COLS[c]}`.toLowerCase(); };

// ---------- Imagen final de una jugadora ----------
function indImage(team, p, pts, tipo) {
  const title = `${p.num} · ${p.nombre} (${team.name})\n${IND_TIPOS[tipo]} · ${p.gr ? 'goles recibidos' : 'goles marcados'} por zona · ${indN(pts.length)} · ${fmtDate(today())}`;
  return (p.gr ? indGoalSvg : indRinkSvg)(pts, 'summary', title);
}

// Devuelve la imagen como archivo PNG
async function indPng(team, player, pts, tipo) {
  const svg = indImage(team, player, pts, tipo), scale = player.gr ? 3 : 2;
  const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/), w = +vb[1] * scale, h = +vb[2] * scale;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('class="ind-goal-svg"', `width="${w}" height="${h}"`));
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  return new File([blob], `${indFileBase(player)} - ${IND_TIPOS[tipo]}.png`, { type: 'image/png' });
}
