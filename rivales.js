// =============================================================
// Fichas de los rivales
// - #rivales: los equipos del calendario (y de otros partidos guardados), con el balance.
// - #rival/<id>: partidos contra ellos (calendario + resultados), estadística de esos
//   partidos (goles, faltas, tarjetas, balón parado, cuándo llegan los goles, quién les
//   marca y quién nos marca), análisis de vídeo y notas del cuerpo técnico.
// Las notas se guardan como documento «rival» (se sincronizan como los planes de entreno).
// =============================================================

const KEY_RIVALES = 'hoquei.rivales';
let currentRivalId = null;

// "CP Voltregà " → "CP VOLTREGA" (para juntar el mismo equipo escrito distinto)
const rivalKey = (name) => String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const rivalId = (name) => rivalKey(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rival';

// Todos los rivales: los del calendario y los de partidos guardados (amistosos, copa…)
function allRivals() {
  const map = new Map();
  const add = (name) => {
    if (!name || !rivalKey(name)) return;
    const id = rivalId(name);
    if (!map.has(id)) map.set(id, { id, name: name.trim() });
  };
  CALENDARIO.forEach((f) => add(f.rival));
  load(KEY_HISTORY, []).filter((r) => r.mode === 'partido').forEach((r) => add(r.info.rival));
  return [...map.values()];
}

function rivalData(id) {
  const R = allRivals().find((x) => x.id === id);
  if (!R) return null;
  const history = load(KEY_HISTORY, []);
  const fixtures = CALENDARIO.filter((f) => rivalId(f.rival) === id);
  const games = history.filter((r) => r.mode === 'partido' && rivalId(r.info.rival) === id)
    .sort((a, b) => ((a.info.fecha || '') + (a.info.hora || '')).localeCompare((b.info.fecha || '') + (b.info.hora || '')));
  const T = { w: 0, d: 0, l: 0, gf: 0, gc: 0, playMs: 0, possUs: 0, feC: 0, feS: 0, azulUs: 0, rojaUs: 0, azulThem: 0, rojaThem: 0,
    bpFavor: [0, 0], bpContra: [0, 0], ppUs: [0, 0, 0], ppThem: [0, 0, 0] };
  const ourScorers = new Map(), theirScorers = new Map(), theirFouls = new Map(), theirCards = new Map();
  // cuándo llegan los goles: por parte y tramo (0–10, 10–20, 20+ min)
  const bands = {};
  const band = (ev) => `${ev.part > 2 ? 'Prórroga' : ev.part + 'ª parte'} · ${ev.t < 600000 ? '0–10' : ev.t < 1200000 ? '10–20' : '20+'} min`;
  games.forEach((r) => {
    const [us, them] = score(r);
    T.gf += us; T.gc += them;
    us > them ? T.w++ : us === them ? T.d++ : T.l++;
    T.playMs += sum(r.partMs);
    T.possUs += sum(r.possMs.map((x) => x[0]));
    r.events.forEach((ev) => {
      if (ev.type === 'gol') {
        const b = (bands[band(ev)] = bands[band(ev)] || [0, 0]);
        b[ev.side === 'favor' ? 0 : 1]++;
        if (ev.side === 'favor' && ev.num != null) ourScorers.set(ev.num, (ourScorers.get(ev.num) || 0) + 1);
        if (ev.side === 'contra') { const k = ev.rival ? '#' + ev.rival : 'Sin número'; theirScorers.set(k, (theirScorers.get(k) || 0) + 1); }
      }
      if (ev.type === 'falta') {
        if (ev.side === 'nuestra') T.feC++; else { T.feS++; if (ev.rival) theirFouls.set('#' + ev.rival, (theirFouls.get('#' + ev.rival) || 0) + 1); }
      }
      if (ev.type === 'sancion') {
        if (ev.side === 'nuestra') T[ev.card + 'Us']++;
        else { T[ev.card + 'Them']++; if (ev.rival) { const k = '#' + ev.rival; theirCards.set(k, (theirCards.get(k) || 0) + 1); } }
        const end = ev.scoreEnd || score(r);
        const acc = ev.side === 'rival' ? T.ppUs : T.ppThem; // superioridad nuestra / suya
        acc[0]++; acc[1] += end[0] - ev.scoreStart[0]; acc[2] += end[1] - ev.scoreStart[1];
      }
      if (ev.type === 'bp') { const b = ev.side === 'favor' ? T.bpFavor : T.bpContra; b[0]++; if (ev.scored) b[1]++; }
    });
  });
  const videos = typeof loadVideos === 'function' && !(typeof onlyMatches === 'function' && onlyMatches())
    ? loadVideos().filter((v) => fixtures.some((f) => f.id === v.partido)) : [];
  return { R, fixtures, games, T, ourScorers, theirScorers, theirFouls, theirCards, bands, videos };
}

const rivalNotes = (id) => load(KEY_RIVALES, []).find((x) => x.id === id) || { id, notas: {} };
function saveRivalNotes(id, name, field, value) {
  const n = rivalNotes(id);
  n.nombre = name;
  n.notas = { ...(n.notas || {}), [field]: value };
  upsert(KEY_RIVALES, 'rival', n);
}

// ---------- Plantillas (plantillas.js + correcciones del cuerpo técnico) ----------

let plantillasById = null;
// Plantilla de un rival: la corregida por el cuerpo técnico (documento «rival») o la de plantillas.js
function rivalRoster(name) {
  if (!name) return null;
  const own = rivalNotes(rivalId(name)).plantilla;
  if (Array.isArray(own)) return { jugadoras: own, propia: true };
  return rivalRosterWeb(name);
}
function rivalRosterWeb(name) {
  if (typeof PLANTILLAS === 'undefined') return null;
  if (!plantillasById) {
    plantillasById = {};
    Object.entries(PLANTILLAS).forEach(([k, v]) => (plantillasById[rivalId(k)] = v));
  }
  const P = plantillasById[rivalId(name)];
  return P ? { jugadoras: P.jugadoras, url: P.url, propia: false } : null;
}

// Nombre de la jugadora rival con ese número ("" si no se conoce; si el número está repetido, los dos)
function rivalPlayerName(team, num) {
  const R = num ? rivalRoster(team) : null;
  if (!R) return '';
  return R.jugadoras.filter((j) => String(j.num) === String(num).trim()).map((j) => j.nombre).join(' / ');
}

const rosterToText = (list) => list.map((j) => `${j.num} ${j.nombre}${j.gr ? ' (GR)' : ''}`).join('\n');
function rosterFromText(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^#?(\d+)\s*[-–.:]?\s*(.*)$/);
    const num = m ? m[1] : '';
    let nombre = (m ? m[2] : l).trim();
    const gr = /\((gr|portera|porteira)\)\s*$/i.test(nombre);
    nombre = nombre.replace(/\s*\((gr|portera|porteira)\)\s*$/i, '').trim();
    return { num, nombre, ...(gr ? { gr: true } : {}) };
  }).filter((j) => j.num || j.nombre);
}

function saveRivalRoster(id, name, list) {
  const n = rivalNotes(id);
  n.nombre = name;
  if (list) { n.plantilla = list; n.plantillaFecha = today(); } else { delete n.plantilla; delete n.plantillaFecha; }
  upsert(KEY_RIVALES, 'rival', n);
}

// ---------- Lista ----------

function renderRivalsList() {
  const e = escapeHtml;
  const history = load(KEY_HISTORY, []);
  const list = allRivals().map((R) => {
    const games = history.filter((r) => r.mode === 'partido' && rivalId(r.info.rival) === R.id);
    let w = 0, d = 0, l = 0, gf = 0, gc = 0;
    games.forEach((r) => { const [a, b] = score(r); gf += a; gc += b; a > b ? w++ : a === b ? d++ : l++; });
    const next = CALENDARIO.filter((f) => rivalId(f.rival) === R.id && !recordForFixture(f, history) && (!f.fecha || f.fecha >= today()))
      .sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'))[0];
    return { R, n: games.length, w, d, l, gf, gc, next };
  }).sort((a, b) => (a.next ? a.next.fecha || '9' : '99').localeCompare(b.next ? b.next.fecha || '9' : '99') || a.R.name.localeCompare(b.R.name));
  $('rivList').replaceChildren(...list.map((x) => {
    const b = document.createElement('button');
    b.className = 'jug-card';
    b.innerHTML = `<span class="jug-main"><b></b><small></small></span><span class="jug-go">›</span>`;
    b.querySelector('b').textContent = x.R.name;
    b.querySelector('small').textContent = [
      x.n ? `${x.n} partido${x.n > 1 ? 's' : ''} · ${x.w}G ${x.d}E ${x.l}P · goles ${x.gf}-${x.gc}` : 'Sin partidos registrados',
      x.next ? `próximo: ${x.next.fecha ? fixtureWhen(x.next) : 'sin fecha'} ${venueIcon(x.next)}` : '',
    ].filter(Boolean).join(' · ');
    b.onclick = () => go('rival/' + x.R.id);
    return b;
  }));
  if (!list.length) $('rivList').innerHTML = '<p class="hint">No hay rivales en el calendario ni en los partidos guardados.</p>';
}

// ---------- Ficha ----------

function rivalCardHtml(id, forPrint = false) {
  const e = escapeHtml;
  const D = rivalData(id);
  if (!D) return '<p class="hint">No se encuentra este rival.</p>';
  const { R, fixtures, games, T } = D;
  const n = games.length;
  const tr = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  const table = (head, rows, empty = 'Sin datos') =>
    `<div class="tbl"><table><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${
      rows.length ? rows.join('') : `<tr><td class="empty" colspan="${head.length}">${empty}</td></tr>`}</tbody></table></div>`;
  const avg = (x) => (n ? (x / n).toFixed(1).replace('.', ',') : '—');
  const pab = [...new Set(fixtures.filter((f) => !f.local && f.pabellon).map((f) => f.pabellon))];

  let h = `<h3>${e(R.name)}</h3>
    <p class="meta">${pab.length ? `Su pabellón: <b>${e(pab.join(' · '))}</b> · ` : ''}${n} partido${n === 1 ? '' : 's'} registrado${n === 1 ? '' : 's'} contra ellos</p>`;

  // Calendario contra ellos
  if (fixtures.length) {
    const history = load(KEY_HISTORY, []);
    h += '<h4>Esta temporada</h4>';
    h += table(['J', 'Fecha', 'Partido', 'Resultado', ...(forPrint ? [] : [''])], fixtures.map((f) => {
      const rec = recordForFixture(f, history);
      const st = fixtureStatus(f, rec, history);
      const fl = (r) => flipRes(!f.local, r);
      const title = f.local ? `${TEAM} x ${f.rival}` : `${f.rival} x ${TEAM}`;
      let res = '—';
      if (st.state === 'closed') { const [a, b] = score(rec); const k = a > b ? 'G' : a === b ? 'E' : 'P'; res = `<b>${fl(st.app)}</b> <span class="res res-${k}">${k}</span>`; }
      else if (st.state === 'mismatch') res = `⚠ App ${fl(st.app)} · RFEP ${fl(st.oficial)}`;
      else if (st.state === 'noOfficial') res = `${fl(st.app)} <small class="muted">(falta RFEP)</small>`;
      else if (st.state === 'noData') res = st.oficial ? `RFEP ${fl(st.oficial)} <small class="muted">(sin datos)</small>` : '<small class="muted">Sin datos</small>';
      else if (st.state === 'live') res = '● En juego';
      else res = '<small class="muted">Pendiente</small>';
      const when = f.fecha ? `${f.fecha.slice(8, 10)}/${f.fecha.slice(5, 7)}${f.hora ? ' · ' + f.hora : ''}` : 'Sin fecha';
      return tr([`J${f.jornada}`, `${when} ${venueIcon(f)}`, e(title), res,
        ...(forPrint ? [] : [rec ? `<button class="ghost small" data-open="${e(rec.id)}">Ver</button>` : ''])]);
    }));
  }

  // Plantilla (con lo que ha hecho cada una contra nosotras)
  const RR = rivalRoster(R.name);
  const editable = !forPrint && !(typeof onlyMatches === 'function' && onlyMatches());
  const label = (k) => { const nm = rivalPlayerName(R.name, k.slice(1)); return e(k) + (nm ? ' ' + e(nm) : ''); };
  h += '<h4>Plantilla</h4>';
  if (RR && RR.jugadoras.length) {
    const count = {};
    RR.jugadoras.forEach((j) => (count[j.num] = (count[j.num] || 0) + 1));
    const ordered = [...RR.jugadoras].sort((a, b) => (b.gr ? 1 : 0) - (a.gr ? 1 : 0) || (+a.num || 999) - (+b.num || 999));
    h += table(['Nº', 'Jugadora', 'Puesto', ...(n ? ['Goles', 'Faltas', 'Tarjetas'] : [])], ordered.map((j) => {
      const k = '#' + j.num;
      return tr([`<b>${e(j.num)}</b>${count[j.num] > 1 ? ' <span title="Número repetido en la plantilla">⚠</span>' : ''}`, e(j.nombre), j.gr ? 'Portera' : 'Pista',
        ...(n ? [D.theirScorers.get(k) || '', D.theirFouls.get(k) || '', D.theirCards.get(k) || ''] : [])]);
    }));
    const n2 = rivalNotes(id);
    h += RR.propia
      ? `<p class="meta riv-src">Plantilla corregida por el cuerpo técnico${n2.plantillaFecha ? ' el ' + fmtDate(n2.plantillaFecha) : ''}.</p>`
      : `<p class="meta riv-src">Fuente: <a href="${e(RR.url)}" target="_blank" rel="noopener">${e(PLANTILLAS_FUENTE.web)}</a> · temporada ${e(PLANTILLAS_FUENTE.temporada)} · copiada el ${fmtDate(PLANTILLAS_FUENTE.fecha)}. Puede no estar al día: corregidla si hay altas o bajas.</p>`;
  } else {
    h += '<p class="hint">No tenemos la plantilla de este equipo.</p>';
  }
  if (editable) {
    h += `<div class="riv-roster-edit" hidden><p class="hint">Una jugadora por línea: número y nombre. Añadid «(GR)» a las porteras.</p>
      <textarea id="rivRosterText" rows="10" placeholder="7 Nombre Apellido&#10;1 Portera (GR)">${e(RR ? rosterToText(RR.jugadoras) : '')}</textarea>
      <div class="row-btns"><button class="primary small" id="rivRosterSave">Guardar plantilla</button>
      <button class="ghost small" id="rivRosterCancel">Cancelar</button></div></div>
      <div class="row-btns riv-roster-btns"><button class="ghost small" id="rivRosterEdit">✎ ${RR ? 'Corregir la plantilla' : 'Añadir la plantilla'}</button>
      ${RR && RR.propia && rivalRosterWeb(R.name) ? '<button class="ghost small" id="rivRosterReset">Volver a la de hoqueipatins.pt</button>' : ''}</div>`;
  }

  if (n) {
    h += `<h4>Balance contra ellos</h4>
      <div class="tiles">
        <div class="tile"><span>Partidos</span><b>${n}</b><small>${T.w} ganado${T.w === 1 ? '' : 's'} · ${T.d} empatado${T.d === 1 ? '' : 's'} · ${T.l} perdido${T.l === 1 ? '' : 's'}</small></div>
        <div class="tile"><span>Goles a favor</span><b>${T.gf}</b><small>${avg(T.gf)} por partido</small></div>
        <div class="tile"><span>Goles en contra</span><b>${T.gc}</b><small>${avg(T.gc)} por partido</small></div>
        <div class="tile"><span>Posesión nuestra</span><b>${pct(T.possUs, T.playMs)}</b><small>media</small></div>
      </div>`;
    h += table(['', 'Nosotras', 'Ellas'], [
      tr(['Faltas de equipo', T.feC, T.feS]),
      tr(['Tarjetas azules', T.azulUs, T.azulThem]),
      tr(['Tarjetas rojas', T.rojaUs, T.rojaThem]),
      tr(['FD + penaltis (gol / lanzados)', `${T.bpFavor[1]} / ${T.bpFavor[0]}`, `${T.bpContra[1]} / ${T.bpContra[0]}`]),
      tr(['Superioridades (goles + / −)', `${T.ppUs[0]} (+${T.ppUs[1]} / −${T.ppUs[2]})`, `${T.ppThem[0]} (+${T.ppThem[2]} / −${T.ppThem[1]})`]),
    ]);

    const order = ['1ª parte · 0–10 min', '1ª parte · 10–20 min', '1ª parte · 20+ min', '2ª parte · 0–10 min', '2ª parte · 10–20 min', '2ª parte · 20+ min'];
    const keys = [...order.filter((k) => D.bands[k]), ...Object.keys(D.bands).filter((k) => !order.includes(k)).sort()];
    h += '<h4>Cuándo llegan los goles</h4>';
    h += table(['Momento', 'A favor', 'En contra'], keys.map((k) => tr([k, D.bands[k][0] || '', D.bands[k][1] || ''])), 'Sin goles');

    const sorted = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]);
    const name = (num) => (PLAYERS.find((p) => p.num === num) || {}).name || '';
    h += '<div class="riv-two">';
    h += `<div><h4>Quién les marca</h4>${table(['Jugadora', 'Goles'], sorted(D.ourScorers).map(([num, g]) => tr([`${num} ${e(name(num))}`, g])), 'Sin goles')}</div>`;
    h += `<div><h4>Quién nos marca</h4>${table(['Rival', 'Goles'], sorted(D.theirScorers).map(([k, g]) => tr([label(k), g])), 'Sin goles')}</div>`;
    h += '</div>';
    if (D.theirFouls.size || D.theirCards.size) {
      const nums = [...new Set([...D.theirFouls.keys(), ...D.theirCards.keys()])].sort((a, b) => ((D.theirFouls.get(b) || 0) + (D.theirCards.get(b) || 0)) - ((D.theirFouls.get(a) || 0) + (D.theirCards.get(a) || 0)));
      h += '<h4>Sus jugadoras: faltas y tarjetas</h4>';
      h += table(['Rival', 'Faltas', 'Tarjetas'], nums.map((k) => tr([label(k), D.theirFouls.get(k) || '', D.theirCards.get(k) || ''])));
    }
  } else {
    h += '<p class="hint">Todavía no hay partidos contra este rival guardados en la app.</p>';
  }

  if (D.videos.length && !forPrint) {
    h += '<h4>Análisis de vídeo</h4>';
    h += D.videos.map((v) => `<div class="jug-video"><div class="jug-video-head"><b>${e(v.titulo || 'Análisis')}</b>
      <small>${fmtDate(v.fecha)} · ${(v.marcas || []).length} acciones · ${(v.clips || []).length} clips</small></div>
      <button class="ghost small" data-video="${e(v.id)}">▶ Abrir el análisis</button></div>`).join('');
  }

  // Notas del cuerpo técnico (no para las cuentas «solo Partidos»: no se sincronizan con ellas)
  if (!(typeof onlyMatches === 'function' && onlyMatches())) {
    const N = rivalNotes(id).notas || {};
    const fields = [['juego', 'Cómo juegan', 'Sistema, presión, salida de bola, transiciones…'],
      ['jugadoras', 'Jugadoras a vigilar', 'Números, puntos fuertes, mano, portera…'],
      ['balon', 'Balón parado', 'Cómo tiran las faltas directas y los penaltis…'],
      ['otras', 'Otras notas', 'Pabellón, pista, árbitros, lo que funcionó contra ellas…']];
    h += '<h4>Notas del cuerpo técnico</h4>';
    h += forPrint
      ? fields.filter(([k]) => N[k]).map(([k, label]) => `<p><b>${label}:</b> <span class="notes">${e(N[k])}</span></p>`).join('') || '<p class="meta">Sin notas.</p>'
      : `<div class="riv-notes">${fields.map(([k, label, ph]) => `<label>${label}<textarea data-note="${k}" rows="3" placeholder="${e(ph)}">${e(N[k] || '')}</textarea></label>`).join('')}
         <p class="hint">Se guardan solas y las ve todo el cuerpo técnico.</p></div>`;
  }
  return h;
}

function renderRivalCard(force = false) {
  const id = currentRivalId;
  const box = $('rivBody');
  // no repintar mientras se escribe una nota
  if (!force && box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
  // ni mientras se corrige la plantilla
  if (!force && box.querySelector('.riv-roster-edit:not([hidden])')) return;
  const D = rivalData(id);
  box.innerHTML = rivalCardHtml(id);
  box.querySelectorAll('[data-open]').forEach((b) => {
    b.onclick = () => showRecord(load(KEY_HISTORY, []).find((r) => r.id === b.dataset.open));
  });
  box.querySelectorAll('[data-video]').forEach((b) => (b.onclick = () => go('analisis/' + b.dataset.video)));
  box.querySelectorAll('[data-note]').forEach((ta) => {
    let timer = null;
    const saveNow = () => { clearTimeout(timer); timer = null; if (D) saveRivalNotes(id, D.R.name, ta.dataset.note, ta.value); };
    ta.oninput = () => { clearTimeout(timer); timer = setTimeout(saveNow, 800); };
    ta.onblur = () => { if (timer) saveNow(); };
  });
  const ed = box.querySelector('.riv-roster-edit');
  if (ed && D) {
    $('rivRosterEdit').onclick = () => { ed.hidden = false; $('rivRosterEdit').parentElement.hidden = true; $('rivRosterText').focus(); };
    $('rivRosterCancel').onclick = () => { renderRivalCard(true); };
    $('rivRosterSave').onclick = () => {
      const list = rosterFromText($('rivRosterText').value);
      saveRivalRoster(id, D.R.name, list.length ? list : null);
      renderRivalCard(true);
      toast('Plantilla guardada');
    };
    if ($('rivRosterReset')) $('rivRosterReset').onclick = () => {
      if (!confirm('¿Borrar vuestra corrección y volver a la plantilla de hoqueipatins.pt?')) return;
      saveRivalRoster(id, D.R.name, null);
      renderRivalCard(true);
    };
  }
  $('rivPrint').onclick = () => printHtml(`<div class="sum jug-print">${rivalCardHtml(id, true)}</div>`);
}
