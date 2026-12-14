// =============================================================
// Análisis individual (EN PRUEBAS: solo la cuenta de pruebas, ver isTester() en cloud.js)
// - #individual: un botón por equipo (el nuestro primero y luego los rivales).
// - #indequipo/<equipo>: un botón por jugadora (plantilla de plantillas.js o la corregida).
// - #indjugadora/<equipo>:<nº>: ficha de la jugadora con lo que hay en la app y
//   notas de análisis (documento «individual», se sincroniza como los demás).
// =============================================================

const KEY_INDIV = 'hoquei.individual';
const IND_OWN = 'telecable';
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
  if (team.own) return rosterOrder(PLAYERS).map((p) => ({ num: String(p.num), nombre: p.name }));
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
