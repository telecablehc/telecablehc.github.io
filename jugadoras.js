// =============================================================
// Fichas de las jugadoras
// - #jugadoras: lista de la plantilla con lo esencial de cada una.
// - #jugadora/<nº>: ficha completa: partidos (minutos, goles, +/−, faltas, tarjetas,
//   balón parado), partido a partido con gráfico de minutos, entrenos y análisis de vídeo.
// Todo se calcula con los datos que ya hay (historial de partidos y entrenos, análisis);
// no se guarda nada nuevo.
// =============================================================

let currentPlayerNum = null;

// Estadística de una jugadora en los partidos terminados (más antiguo primero)
function playerMatchStats(num) {
  const games = load(KEY_HISTORY, []).filter((r) => r.mode === 'partido')
    .sort((a, b) => ((a.info.fecha || '') + (a.info.hora || '')).localeCompare((b.info.fecha || '') + (b.info.hora || '')) || (a.savedAt || '').localeCompare(b.savedAt || ''));
  const T = { conv: 0, played: 0, starter: 0, ms: 0, teamMs: 0, goals: 0, fouls: 0, azul: 0, roja: 0, bpShots: 0, bpGoals: 0, plus: 0, minus: 0, games: [] };
  games.forEach((r) => {
    const p = findPlayer(r, num);
    if (!p || !p.called) return;
    const G = { rec: r, ms: sum(p.ms), teamMs: sum(r.partMs), starter: (r.starters[0] || []).includes(num), goals: 0, fouls: 0, azul: 0, roja: 0, bpShots: 0, bpGoals: 0, plus: 0, minus: 0 };
    r.events.forEach((ev) => {
      // +/−: goles a favor y en contra con ella en pista
      if (ev.type === 'gol' && p.stints && onCourtAt(ev.part, ev.t, r).includes(num)) ev.side === 'favor' ? G.plus++ : G.minus++;
      if (ev.num !== num) return;
      if (ev.type === 'gol' && ev.side === 'favor') G.goals++;
      if (ev.type === 'falta' && ev.side === 'nuestra') G.fouls++;
      if (ev.type === 'sancion' && ev.side === 'nuestra') G[ev.card]++;
      if (ev.type === 'bp' && ev.side === 'favor') { G.bpShots++; if (ev.scored) G.bpGoals++; }
    });
    T.conv++;
    if (G.ms > 0) T.played++;
    if (G.starter) T.starter++;
    ['ms', 'teamMs', 'goals', 'fouls', 'azul', 'roja', 'bpShots', 'bpGoals', 'plus', 'minus'].forEach((k) => (T[k] += G[k]));
    T.games.push(G);
  });
  T.totalGames = games.length;
  return T;
}

// Entrenos terminados en los que estaba (convocada) y sus minutos
function playerTrainingStats(num) {
  const all = load(KEY_HISTORY, []).filter((r) => r.mode === 'entreno');
  let n = 0, ms = 0, last = '';
  all.forEach((r) => {
    const p = findPlayer(r, num);
    if (!p || !p.called) return;
    n++;
    ms += sum(p.ms);
    if ((r.info.fecha || '') > last) last = r.info.fecha || '';
  });
  return { n, total: all.length, ms, last };
}

// Acciones marcadas con ella en los análisis de vídeo
function playerVideoStats(num) {
  if (typeof loadVideos !== 'function') return [];
  return loadVideos().map((v) => {
    const marks = (v.marcas || []).filter((m) => !m.dibujo && marksPlayers(m).includes(num));
    if (!marks.length) return null;
    const byType = new Map();
    marks.forEach((m) => {
      const [k, label, color] = markInfo(v, m);
      const e = byType.get(k) || { label, color, n: 0 };
      e.n++;
      byType.set(k, e);
    });
    const clips = (v.clips || []).filter((c) => marks.some((m) => m.t >= c.inicio && m.t <= c.fin));
    return { v, n: marks.length, types: [...byType.values()].sort((a, b) => b.n - a.n), clips };
  }).filter(Boolean).sort((a, b) => (b.v.fecha || '').localeCompare(a.v.fecha || ''));
}

const fmtDate = (f) => (f ? f.split('-').reverse().join('/') : '—');
const signed = (n) => (n > 0 ? '+' + n : String(n));
const perGame = (x, n) => (n ? (x / n).toFixed(2).replace('.', ',') : '—');

// ---------- Lista de la plantilla ----------

function renderPlayersList() {
  const e = escapeHtml;
  const box = $('jugList');
  box.replaceChildren(...rosterOrder(PLAYERS).map((pl) => {
    const T = playerMatchStats(pl.num);
    const b = document.createElement('button');
    b.className = 'jug-card';
    b.innerHTML = `<span class="jug-num">${pl.num}</span>
      <span class="jug-main"><b>${e(pl.name)}</b>
        <small>${T.played} partido${T.played === 1 ? '' : 's'} · ${fmtLong(T.ms)} min · ${T.goals} gol${T.goals === 1 ? '' : 'es'} · ${signed(T.plus - T.minus)}</small></span>
      <span class="jug-go">›</span>`;
    b.onclick = () => go('jugadora/' + pl.num);
    return b;
  }));
}

// ---------- Ficha ----------

function minutesChart(T) {
  const games = T.games;
  if (!games.length) return '';
  const W = Math.max(360, games.length * 26 + 30), H = 180, padL = 28, padB = 20, padT = 22; // en el móvil se ve a ~1:1
  const maxMin = Math.max(50, ...games.map((g) => Math.ceil(g.ms / 60000)));
  const step = (W - padL) / games.length;
  const bw = Math.max(4, Math.min(34, step - 6));
  const y = (min) => padT + (H - padT - padB) * (1 - min / maxMin);
  const ticks = [0, 25, 50, 75, 100].filter((v) => v <= maxMin);
  let svg = ticks.map((v) => `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="jc-grid"/><text x="${padL - 6}" y="${y(v) + 4}" class="jc-axis" text-anchor="end">${v}</text>`).join('');
  games.forEach((g, i) => {
    const min = g.ms / 60000;
    const x = padL + i * step + (step - bw) / 2;
    const top = y(min), base = y(0);
    const h = Math.max(0, base - top);
    const r = Math.min(4, h, bw / 2);
    // barra con las esquinas de arriba redondeadas, apoyada en la línea base
    const d = h > 0 ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z` : '';
    const tip = `${fmtDate(g.rec.info.fecha)} · ${matchTitle(g.rec)} ${scoreText(g.rec)}\n${fmt(g.ms)} min${g.goals ? ` · ${g.goals} gol${g.goals > 1 ? 'es' : ''}` : ''}${g.starter ? ' · titular' : ''}`;
    svg += `<g class="jc-bar"><title>${escapeHtml(tip)}</title><rect x="${padL + i * step}" y="${padT}" width="${step}" height="${H - padT - padB}" fill="transparent"/>${d ? `<path d="${d}"/>` : ''}`;
    // bola de hockey (negra, como en los dibujos) encima de la barra; con el número si marcó más de uno
    if (g.goals) {
      const cx = x + bw / 2 - (g.goals > 1 ? 6 : 0), cy = top - 11;
      svg += `<circle cx="${cx}" cy="${cy}" r="7" class="jc-ball-halo"/><circle cx="${cx}" cy="${cy}" r="6" fill="url(#jcBall)"/>` +
        `<ellipse cx="${cx - 2}" cy="${cy - 2.6}" rx="2.4" ry="1.4" fill="#fff" opacity=".55"/>`;
      if (g.goals > 1) svg += `<text x="${cx + 9}" y="${cy + 4}" class="jc-label">${g.goals}</text>`;
    }
    svg += '</g>';
    if (games.length <= 12 || i % Math.ceil(games.length / 12) === 0) {
      const j = g.rec.info.jornada ? 'J' + g.rec.info.jornada : fmtDate(g.rec.info.fecha).slice(0, 5);
      svg += `<text x="${x + bw / 2}" y="${H - 6}" class="jc-axis" text-anchor="middle">${escapeHtml(j)}</text>`;
    }
  });
  svg += `<line x1="${padL}" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="jc-base"/>`;
  // bola de hockey: negra brillante, con reflejo (degradado)
  svg = `<defs><radialGradient id="jcBall" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6b6b6b"/><stop offset=".35" stop-color="#262626"/><stop offset="1" stop-color="#000"/></radialGradient></defs>` + svg;
  return `<figure class="jug-chart"><figcaption>Minutos por partido</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutos jugados en cada partido">${svg}</svg></figure>`;
}

function playerCardHtml(num, forPrint = false) {
  const e = escapeHtml;
  const pl = PLAYERS.find((p) => p.num === num);
  if (!pl) return '<p class="hint">Esta jugadora no está en la plantilla.</p>';
  const T = playerMatchStats(num);
  const tr = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  const table = (head, rows, empty = 'Sin datos') =>
    `<div class="tbl"><table><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${
      rows.length ? rows.join('') : `<tr><td class="empty" colspan="${head.length}">${empty}</td></tr>`}</tbody></table></div>`;

  let h = `<div class="jug-head"><span class="jug-num big">${pl.num}</span><div><h3>${e(pl.name)}</h3>
    <p class="meta">${e(TEAM)} · ${T.totalGames} partido${T.totalGames === 1 ? '' : 's'} terminado${T.totalGames === 1 ? '' : 's'} en la app</p></div></div>`;

  h += `<h4>Partidos</h4>
    <div class="tiles">
      <div class="tile"><span>Convocada</span><b>${T.conv}</b><small>de ${T.totalGames}</small></div>
      <div class="tile"><span>Jugados</span><b>${T.played}</b><small>titular en ${T.starter}</small></div>
      <div class="tile"><span>Minutos</span><b>${fmtLong(T.ms)}</b><small>${T.played ? fmt(T.ms / T.played) + ' por partido' : '—'}</small></div>
      <div class="tile"><span>% del tiempo jugado</span><b>${pct(T.ms, T.teamMs)}</b><small>en los partidos convocada</small></div>
      <div class="tile"><span>Goles</span><b>${T.goals}</b><small>${perGame(T.goals, T.played)} por partido</small></div>
      <div class="tile"><span>+/− en pista</span><b>${signed(T.plus - T.minus)}</b><small>${T.plus} a favor · ${T.minus} en contra</small></div>
      <div class="tile"><span>Faltas</span><b>${T.fouls}</b><small>${perGame(T.fouls, T.played)} por partido</small></div>
      <div class="tile"><span>Tarjetas</span><b>${T.azul} · ${T.roja}</b><small>azules · rojas</small></div>
      <div class="tile"><span>FD + penaltis</span><b>${T.bpShots ? `${T.bpGoals}/${T.bpShots}` : '—'}</b><small>${T.bpShots ? pct(T.bpGoals, T.bpShots) + ' de acierto' : 'sin lanzamientos'}</small></div>
    </div>`;

  h += minutesChart(T);

  h += '<h4>Partido a partido</h4>';
  h += table(['Fecha', 'Partido', 'Resultado', 'Titular', 'Minutos', 'Goles', '+/−', 'Faltas', 'Tarjetas', ...(forPrint ? [] : [''])],
    [...T.games].reverse().map((g) => {
      const [us, them] = score(g.rec);
      const res = us > them ? 'G' : us === them ? 'E' : 'P';
      return tr([
        fmtDate(g.rec.info.fecha), e(matchTitle(g.rec)),
        `<b>${scoreText(g.rec)}</b> <span class="res res-${res}">${res}</span>`,
        g.starter ? '✓' : '', g.ms ? fmt(g.ms) : '<span class="muted">No jugó</span>', g.goals || '', signed(g.plus - g.minus),
        g.fouls || '', [g.azul ? `${g.azul} azul` : '', g.roja ? `${g.roja} roja` : ''].filter(Boolean).join(' · '),
        ...(forPrint ? [] : [`<button class="ghost small" data-open="${e(g.rec.id)}">Ver</button>`]),
      ]);
    }), 'Todavía no ha sido convocada en ningún partido terminado.');

  // las cuentas «solo Partidos» no ven entrenos ni análisis
  if (typeof onlyMatches === 'function' && onlyMatches()) return h;

  const E = playerTrainingStats(num);
  h += '<h4>Entrenos</h4>';
  h += E.total
    ? `<div class="tiles">
        <div class="tile"><span>Entrenos</span><b>${E.n}</b><small>de ${E.total} registrados</small></div>
        <div class="tile"><span>Minutos en entrenos</span><b>${fmtLong(E.ms)}</b><small>${E.n ? fmt(E.ms / E.n) + ' por entreno' : '—'}</small></div>
        <div class="tile"><span>Último entreno</span><b class="small-b">${fmtDate(E.last)}</b></div>
      </div>`
    : '<p class="hint">No hay entrenos registrados.</p>';

  const V = playerVideoStats(num);
  if (V.length || !forPrint) {
    h += '<h4>Análisis de vídeo</h4>';
    h += V.length
      ? V.map((x) => `<div class="jug-video">
          <div class="jug-video-head"><b>${e(x.v.titulo || 'Análisis')}</b><small>${fmtDate(x.v.fecha)} · ${x.n} acci${x.n === 1 ? 'ón' : 'ones'}${x.clips.length ? ` · ${x.clips.length} clip${x.clips.length > 1 ? 's' : ''}` : ''}</small></div>
          <div class="jug-types">${x.types.map((t) => `<span class="jug-type" style="--tc:${e(t.color)}">${e(t.label)} <b>${t.n}</b></span>`).join('')}</div>
          ${forPrint ? '' : `<button class="ghost small" data-video="${e(x.v.id)}">▶ Ver sus acciones</button>`}
        </div>`).join('')
      : '<p class="hint">Todavía no hay acciones marcadas con ella en los análisis de vídeo.</p>';
  }
  return h;
}

function renderPlayerCard() {
  const num = currentPlayerNum;
  const box = $('jugBody');
  box.innerHTML = playerCardHtml(num);
  box.querySelectorAll('[data-open]').forEach((b) => {
    b.onclick = () => showRecord(load(KEY_HISTORY, []).find((r) => r.id === b.dataset.open));
  });
  box.querySelectorAll('[data-video]').forEach((b) => {
    b.onclick = () => {
      // abre el análisis con la lista de acciones filtrada por ella
      vaFilter = { tipo: 'todos', num, tema: 'todos' };
      vaTab = 'marks';
      go('analisis/' + b.dataset.video);
    };
  });
  // ‹ anterior / siguiente › jugadora
  const order = rosterOrder(PLAYERS).map((p) => p.num);
  const i = order.indexOf(num);
  $('jugPrev').disabled = i <= 0;
  $('jugNext').disabled = i < 0 || i >= order.length - 1;
  $('jugPrev').onclick = () => i > 0 && location.replace('#jugadora/' + order[i - 1]);
  $('jugNext').onclick = () => i < order.length - 1 && location.replace('#jugadora/' + order[i + 1]);
  $('jugPrint').onclick = () => printHtml(`<div class="sum jug-print">${playerCardHtml(num, true)}</div>`);
}
