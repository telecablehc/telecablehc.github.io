// =============================================================
// Análisis individual (EN PRUEBAS: solo la cuenta de pruebas, ver isTester() en cloud.js)
// - #individual: un botón por equipo (el nuestro primero y luego los rivales).
// - #indequipo/<equipo>: un botón por jugadora (plantilla de plantillas.js o la corregida).
// - #indjugadora/<equipo>:<nº>: ficha de la jugadora con lo que hay en la app y
//   notas de análisis (documento «individual», se sincroniza como los demás).
// =============================================================

const KEY_INDIV = 'hoquei.individual';
const IND_OWN = 'telecable';
const IND_PORTERAS = [21, 23]; // nuestras porteras
let currentIndTeam = '';
let currentIndNum = '';

const indAllowed = () => typeof isTester === 'function' && isTester();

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

const indDocId = (teamId, num) => `${teamId}:${num}`;
const indNotes = (teamId, num) => load(KEY_INDIV, []).find((x) => x.id === indDocId(teamId, num)) || { id: indDocId(teamId, num), notas: {} };
function saveIndNote(team, player, field, value) {
  const n = indNotes(team.id, player.num);
  Object.assign(n, { equipo: team.name, num: player.num, nombre: player.nombre });
  n.notas = { ...(n.notas || {}), [field]: value };
  upsert(KEY_INDIV, 'individual', n);
}
const indHasNotes = (teamId, num) => Object.values(indNotes(teamId, num).notas || {}).some((v) => String(v || '').trim());

// ---------- Equipos ----------

function renderIndTeams() {
  const box = $('indList');
  box.replaceChildren(...indTeams().map((t) => {
    const players = indPlayers(t);
    const withNotes = players.filter((p) => indHasNotes(t.id, p.num)).length;
    const b = document.createElement('button');
    b.className = 'jug-card' + (t.own ? ' ind-own' : '');
    b.innerHTML = '<span class="jug-main"><b></b><small></small></span><span class="jug-go">›</span>';
    b.querySelector('b').textContent = t.name;
    b.querySelector('small').textContent = players.length
      ? `${players.length} jugadoras${withNotes ? ` · ${withNotes} con análisis` : ''}`
      : 'Sin plantilla';
    b.onclick = () => go('indequipo/' + t.id);
    return b;
  }));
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
    const b = document.createElement('button');
    b.className = 'jug-card';
    b.innerHTML = '<span class="jug-num"></span><span class="jug-main"><b></b><small></small></span><span class="jug-go">›</span>';
    b.querySelector('.jug-num').textContent = p.num;
    b.querySelector('b').textContent = p.nombre || `Jugadora ${p.num}`;
    b.querySelector('small').textContent = [p.gr ? 'Portera' : '', indHasNotes(t.id, p.num) ? '📝 Con análisis' : ''].filter(Boolean).join(' · ');
    b.onclick = () => go('indjugadora/' + indDocId(t.id, p.num));
    return b;
  }));
}

// ---------- Ficha de la jugadora ----------

const IND_FIELDS = [
  ['fuertes', 'Puntos fuertes', 'Qué hace bien: técnica, lectura de juego, tiro, físico…'],
  ['mejorar', 'Puntos a mejorar', 'Qué le cuesta o qué hay que trabajar…'],
  ['tactico', 'Comportamiento en el juego', 'Posición, decisiones en ataque y defensa, balón parado…'],
  ['objetivos', 'Objetivos / plan', 'Qué trabajar con ella (o cómo defenderla, si es rival)…'],
  ['otras', 'Otras notas', ''],
];

function indPlayerHtml(t, p) {
  const e = escapeHtml;
  let h = `<div class="jug-head"><span class="jug-num big">${e(p.num)}</span><div><h3>${e(p.nombre || 'Jugadora ' + p.num)}</h3>
    <p class="meta">${e(t.name)}${p.gr ? ' · Portera' : ''}</p></div></div>`;

  if (t.own) {
    const T = playerMatchStats(+p.num);
    h += `<h4>En los partidos</h4>
      <div class="tiles">
        <div class="tile"><span>Jugados</span><b>${T.played}</b><small>titular en ${T.starter}</small></div>
        <div class="tile"><span>Minutos</span><b>${fmtLong(T.ms)}</b><small>${T.played ? fmt(T.ms / T.played) + ' por partido' : '—'}</small></div>
        <div class="tile"><span>Goles</span><b>${T.goals}</b><small>${perGame(T.goals, T.played)} por partido</small></div>
        <div class="tile"><span>+/− en pista</span><b>${signed(T.plus - T.minus)}</b><small>${T.plus} a favor · ${T.minus} en contra</small></div>
        <div class="tile"><span>Faltas</span><b>${T.fouls}</b><small>${perGame(T.fouls, T.played)} por partido</small></div>
        <div class="tile"><span>Tarjetas</span><b>${T.azul} · ${T.roja}</b><small>azules · rojas</small></div>
      </div>
      <div class="row-btns"><button type="button" class="ghost small" id="indFull">Ver su ficha completa ›</button></div>`;
  } else {
    const D = rivalData(t.id);
    const k = '#' + p.num;
    const n = D ? D.games.length : 0;
    h += '<h4>Contra nosotras</h4>';
    h += n
      ? `<div class="tiles">
          <div class="tile"><span>Goles</span><b>${D.theirScorers.get(k) || 0}</b><small>en ${n} partido${n === 1 ? '' : 's'}</small></div>
          <div class="tile"><span>Faltas</span><b>${D.theirFouls.get(k) || 0}</b><small>con su número</small></div>
          <div class="tile"><span>Tarjetas</span><b>${D.theirCards.get(k) || 0}</b><small>con su número</small></div>
        </div>
        <p class="hint">Solo cuenta lo registrado con su número en la app.</p>`
      : '<p class="hint">Todavía no hay partidos contra este equipo guardados en la app.</p>';
    h += `<div class="row-btns"><button type="button" class="ghost small" id="indFull">Ver la ficha del rival ›</button></div>`;
  }

  if (p.gr) h += '<div id="indGoalBox"></div>';

  const N = indNotes(t.id, p.num).notas || {};
  h += `<h4>Análisis</h4><div class="riv-notes">${IND_FIELDS.map(([k, label, ph]) =>
    `<label>${label}<textarea data-note="${k}" rows="3" placeholder="${e(ph)}">${e(N[k] || '')}</textarea></label>`).join('')}
    <p class="hint">Se guarda solo.</p></div>`;
  return h;
}

function renderIndPlayer(force = false) {
  const box = $('indBody');
  if (!force && box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
  const t = indTeam(currentIndTeam);
  const p = indPlayers(t).find((x) => x.num === currentIndNum);
  if (!t || !p) { box.innerHTML = '<p class="hint">No se encuentra esta jugadora.</p>'; return; }
  box.innerHTML = indPlayerHtml(t, p);
  $('indFull').onclick = () => go(t.own ? 'jugadora/' + p.num : 'rival/' + t.id);
  if (p.gr) renderIndGoal(t, p);
  box.querySelectorAll('[data-note]').forEach((ta) => {
    let timer = null;
    const saveNow = () => { clearTimeout(timer); timer = null; saveIndNote(t, p, ta.dataset.note, ta.value); };
    ta.oninput = () => { clearTimeout(timer); timer = setTimeout(saveNow, 800); };
    ta.onblur = () => { if (timer) saveNow(); };
  });
}

// Comprobar la dirección (#indequipo/<id>, #indjugadora/<id>:<nº>); devuelve false si hay que salir
function indRoute(route, arg) {
  if (!indAllowed()) { location.replace('#inicio'); return false; }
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
  if (route === 'individual') return 'Análisis individual';
  const t = indTeam(currentIndTeam);
  if (route === 'indequipo') return t ? t.name : 'Equipo';
  const p = indPlayers(t).find((x) => x.num === currentIndNum);
  return p ? `${p.num} · ${p.nombre}` : 'Jugadora';
}

// =============================================================
// Porteras: dónde le entran los goles
// - Se toca en la portería (vista desde el campo, como la ve quien tira) y queda el punto.
// - Resumen: la portería con todos los goles y el % de goles en cada zona (3 × 3),
//   que se puede descargar como imagen (PNG).
// Se guarda en el mismo documento «individual» de la jugadora (campo porteria).
// =============================================================

const IND_GOAL = { W: 360, H: 250, X0: 30, Y0: 26, IW: 300, IH: 185 }; // portería de hockey: 1,70 × 1,05 m
const IND_TIPOS = { juego: 'Jugada', fd: 'Falta directa', penalti: 'Penalti' };
const IND_COLS = ['Izquierda', 'Centro', 'Derecha'];
const IND_ROWS = ['Arriba', 'Media altura', 'Abajo'];
let indGoalTipo = 'juego';
let indGoalPartido = '';
let indGoalFiltro = 'todos';

const indGoals = (teamId, num) => indNotes(teamId, num).porteria || [];
function saveIndGoals(team, player, list) {
  const n = indNotes(team.id, player.num);
  Object.assign(n, { equipo: team.name, num: player.num, nombre: player.nombre, porteria: list });
  upsert(KEY_INDIV, 'individual', n);
}
const indZone = (g) => [Math.min(2, Math.floor(g.y * 3)), Math.min(2, Math.floor(g.x * 3))]; // [fila, columna]

// Partidos que se pueden asociar a un gol: los nuestros contra ese rival, o todos si es nuestra portera
function indGoalGames(team) {
  const all = load(KEY_HISTORY, []).filter((r) => r.mode === 'partido');
  return (team.own ? all : all.filter((r) => rivalId(r.info.rival) === team.id))
    .sort((a, b) => ((b.info.fecha || '') + (b.info.hora || '')).localeCompare((a.info.fecha || '') + (a.info.hora || '')));
}
const indGameLabel = (r) => {
  const [a, b] = score(r);
  return `${r.info.jornada ? 'J' + r.info.jornada + ' · ' : ''}${fmtDate(r.info.fecha)} · ${r.info.rival || 'Rival'} (${a}-${b})`;
};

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

function renderIndGoal(team, player) {
  const box = $('indGoalBox');
  if (!box) return;
  const e = escapeHtml;
  const all = indGoals(team.id, player.num);
  const games = indGoalGames(team);
  if (indGoalPartido && !games.some((r) => r.id === indGoalPartido)) indGoalPartido = '';
  const shown = indGoalFiltro === 'todos' ? all : all.filter((g) => g.tipo === indGoalFiltro);
  const gName = (id) => { const r = games.find((x) => x.id === id); return r ? indGameLabel(r) : ''; };

  // goles en contra registrados con ella en pista (solo nuestras porteras), para saber cuántos faltan por marcar
  let hint = '';
  if (team.own) {
    let n = 0;
    games.forEach((r) => r.events.forEach((ev) => { if (ev.type === 'gol' && ev.side === 'contra' && onCourtAt(ev.part, ev.t, r).includes(+player.num)) n++; }));
    hint = ` En la app hay <b>${n}</b> gol${n === 1 ? '' : 'es'} en contra con ella en pista; marcados: <b>${all.length}</b>.`;
  }

  box.innerHTML = `<h4>Goles recibidos: dónde entran</h4>
    <p class="hint">Elige el tipo (y el partido, si quieres) y toca en la portería el sitio por donde entró el gol.${hint}</p>
    <div class="ind-goal-ctrl">
      <div class="seg" id="indGoalTipo">${Object.entries(IND_TIPOS).map(([k, l]) => `<button type="button" data-k="${k}" class="${k === indGoalTipo ? 'active' : ''}">${l}</button>`).join('')}</div>
      <select id="indGoalPartido"><option value="">Partido: sin indicar</option>${games.map((r) => `<option value="${e(r.id)}" ${r.id === indGoalPartido ? 'selected' : ''}>${e(indGameLabel(r))}</option>`).join('')}</select>
    </div>
    <div class="ind-goal-edit">${indGoalSvg(all, 'edit')}</div>
    ${all.length ? `<div class="row-btns"><button type="button" class="ghost small" id="indGoalUndo">↶ Quitar el último</button></div>
      <details class="ind-goal-list"><summary>Ver los ${all.length} goles marcados</summary>
      <div class="tbl"><table><thead><tr><th>#</th><th>Zona</th><th>Tipo</th><th>Partido</th><th></th></tr></thead><tbody>
      ${all.map((g, i) => { const [r, c] = indZone(g); return `<tr><td>${i + 1}</td><td>${IND_ROWS[r]} · ${IND_COLS[c].toLowerCase()}</td><td>${IND_TIPOS[g.tipo] || ''}</td><td>${e(gName(g.partido)) || '—'}</td><td><button class="ghost small" data-del="${e(g.id)}" title="Quitar">✕</button></td></tr>`; }).join('')}
      </tbody></table></div></details>` : ''}
    <h4>Resumen por zonas</h4>
    <div class="chips-filter" id="indGoalFiltro">${[['todos', 'Todos'], ...Object.entries(IND_TIPOS)].map(([k, l]) => {
      const n = k === 'todos' ? all.length : all.filter((g) => g.tipo === k).length;
      return `<button type="button" class="chip-btn ${k === indGoalFiltro ? 'active' : ''}" data-k="${k}">${l} (${n})</button>`; }).join('')}</div>
    <div class="ind-goal-sum">${indGoalSvg(shown, 'summary')}</div>
    <div class="row-btns"><button type="button" class="ghost small" id="indGoalPng" ${shown.length ? '' : 'disabled'}>⬇ Descargar imagen</button></div>`;

  box.querySelectorAll('#indGoalTipo button').forEach((b) => (b.onclick = () => { indGoalTipo = b.dataset.k; renderIndGoal(team, player); }));
  $('indGoalPartido').onchange = (ev) => { indGoalPartido = ev.target.value; };
  box.querySelectorAll('#indGoalFiltro button').forEach((b) => (b.onclick = () => { indGoalFiltro = b.dataset.k; renderIndGoal(team, player); }));
  const svg = box.querySelector('.ind-goal-edit svg');
  svg.onclick = (ev) => {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const { X0, Y0, IW, IH } = IND_GOAL;
    const x = (p.x - X0) / IW, y = (p.y - Y0) / IH;
    if (x < -0.04 || x > 1.04 || y < -0.06 || y > 1.04) return; // fuera de la portería
    const clamp = (v) => Math.round(Math.min(0.995, Math.max(0.005, v)) * 1000) / 1000;
    const list = [...indGoals(team.id, player.num), { id: uid(), x: clamp(x), y: clamp(y), tipo: indGoalTipo, partido: indGoalPartido || null, fecha: today() }];
    saveIndGoals(team, player, list);
    renderIndGoal(team, player);
    toast(`Gol marcado (${list.length})`);
  };
  if ($('indGoalUndo')) $('indGoalUndo').onclick = () => { saveIndGoals(team, player, all.slice(0, -1)); renderIndGoal(team, player); };
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
    saveIndGoals(team, player, all.filter((g) => g.id !== b.dataset.del));
    renderIndGoal(team, player);
    const d = box.querySelector('.ind-goal-list'); if (d) d.open = true;
  }));
  $('indGoalPng').onclick = () => indGoalPng(team, player, shown);
}

// Imagen final: la portería con todos los goles y el % de cada zona
async function indGoalPng(team, player, goals) {
  const filtro = indGoalFiltro === 'todos' ? '' : ` · ${IND_TIPOS[indGoalFiltro]}`;
  const title = `${player.num} · ${player.nombre} (${team.name})\nGoles recibidos por zona${filtro} · ${goals.length} gol${goals.length === 1 ? '' : 'es'} · ${fmtDate(today())}`;
  const svg = indGoalSvg(goals, 'summary', title);
  const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  const scale = 3, w = +vb[1] * scale, h = +vb[2] * scale;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('class="ind-goal-svg"', `width="${w}" height="${h}"`));
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const safe = `${player.nombre}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  shareOrDownload(new File([blob], `porteria-${player.num}-${safe}.png`, { type: 'image/png' }));
}
