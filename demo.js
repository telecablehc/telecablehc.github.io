// =============================================================
// Datos de prueba (SOLO la cuenta de pruebas, ver isTester() en cloud.js)
// Crea partidos ficticios de las jornadas ya jugadas del calendario (y algunos entrenos)
// con minutos, cinco en pista, goles, faltas, tarjetas, balón parado y posesión, para ver
// los resúmenes, totales, fichas y gráficos con datos.
// - Solo con la sesión de la cuenta de pruebas iniciada: lo que guarda esa cuenta va al
//   equipo «pruebas» de la base de datos, que las demás cuentas no pueden leer.
// - Todo lo que se crea lleva demo: true y un id «demo-…», para poder borrarlo.
// - No toca partidos que ya existan (ni de esa jornada).
// =============================================================

const DEMO_PREFIX = 'demo-';
const isDemo = (r) => !!(r && (r.demo || String(r.id || '').startsWith(DEMO_PREFIX)));

// Solo con la cuenta de pruebas y con su sesión iniciada (así los datos van a su equipo)
function demoAllowed() {
  if (typeof isTester !== 'function' || !isTester()) return false;
  if (typeof cloudEnabled === 'function' && cloudEnabled()) {
    return !!(cloudUser && TESTER_EMAILS.includes(String(cloudUser.email || '').toLowerCase()));
  }
  return true; // sin nube (copia local de pruebas): solo en este dispositivo
}

// Números aleatorios repetibles (misma semilla → mismos partidos)
function demoRng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const DEMO_GK = [21, 23]; // porteras
const MIN = 60000;

function demoMatch(f, rnd) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const between = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const X = newSession('partido');
  X.id = DEMO_PREFIX + f.id;
  X.demo = true;
  X.squadOk = true;
  X.partLen = 25; X.parts = 2;
  Object.assign(X.info, {
    fixtureId: f.id, rival: f.rival, local: f.local ? 'casa' : 'fuera', competicion: `${COMPETICION} ${TEMPORADA}`,
    jornada: String(f.jornada), fecha: f.fecha, hora: f.hora || '', pabellon: f.pabellon || '', notas: 'Partido ficticio (datos de prueba).',
  });
  // convocatoria: 10 de 11 (una descansa)
  const out = pick(PLAYERS.filter((p) => !DEMO_GK.includes(p.num))).num;
  X.players.forEach((p) => { p.called = p.num !== out; p.ms = [0, 0]; p.stints = []; p.on = false; p.since = 0; });
  const gk = DEMO_GK[f.jornada % 2];
  const field = X.players.filter((p) => p.called && !DEMO_GK.includes(p.num)).map((p) => p.num);
  const LEN = 25 * MIN;
  X.partMs = [LEN, LEN];
  X.part = 2;

  // minutos: la portera toda la parte; en pista se cambia a 1-2 jugadoras cada 3-6 min
  const strength = {}; field.forEach((n) => (strength[n] = 0.6 + rnd()));
  const courtAt = []; // [part] → [{ from, to, five }]
  for (let part = 1; part <= 2; part++) {
    let five = [...field].sort((a, b) => strength[b] - strength[a] + (rnd() - 0.5)).slice(0, 4);
    if (part === 1) X.starters[0] = [gk, ...five];
    else X.starters[1] = [gk, ...five];
    const segs = [];
    let t = 0;
    while (t < LEN) {
      const next = Math.min(LEN, t + between(3, 6) * MIN + between(0, 59) * 1000);
      segs.push({ from: t, to: next, five: [gk, ...five] });
      if (next >= LEN) break;
      const bench = field.filter((n) => !five.includes(n));
      const k = Math.min(bench.length, rnd() < 0.5 ? 1 : 2);
      for (let i = 0; i < k; i++) {
        const outIdx = Math.floor(rnd() * five.length);
        const inIdx = Math.floor(rnd() * bench.length);
        five[outIdx] = bench.splice(inIdx, 1)[0];
      }
      t = next;
    }
    courtAt[part] = segs;
    // stints y minutos de cada jugadora
    X.players.forEach((p) => {
      let open = null;
      segs.forEach((s) => {
        const on = s.five.includes(p.num);
        if (on && !open) open = { part, in: s.from, out: null };
        if (!on && open) { open.out = s.from; p.stints.push(open); p.ms[part - 1] += open.out - open.in; open = null; }
      });
      if (open) { open.out = LEN; p.stints.push(open); p.ms[part - 1] += LEN - open.in; }
    });
  }
  const fiveAt = (part, t) => courtAt[part].find((s) => t >= s.from && t < s.to).five;

  // posesión: entre el 40 % y el 62 % nuestra
  X.possMs = [1, 2].map(() => { const us = Math.round(LEN * (0.4 + rnd() * 0.22)); const them = Math.round((LEN - us) * (0.9 + rnd() * 0.08)); return [us, them]; });

  // jugadoras rivales (de su plantilla, si la tenemos)
  const roster = (typeof rivalRoster === 'function' && rivalRoster(f.rival)) || null;
  const rivalNums = roster ? roster.jugadoras.filter((j) => !j.gr).map((j) => String(j.num)) : ['7', '10', '11', '14', '19'];
  const rivalPick = () => (rnd() < 0.85 ? pick(rivalNums.slice(0, 5)) : pick(rivalNums));
  const scorerPick = (part, t) => {
    const five = fiveAt(part, t).filter((n) => n !== gk);
    const w = five.map((n) => strength[n] ** 2);
    let r = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < five.length; i++) { r -= w[i]; if (r <= 0) return five[i]; }
    return five[0];
  };

  const evs = [];
  const at = (part) => { const t = between(20, 24 * 60 + 50) * 1000; return { part, t, abs: (part - 1) * LEN + t }; };
  const gf = between(0, 6), gc = between(0, 5);
  const via = () => 'juego';
  for (let i = 0; i < gf; i++) { const st = at(rnd() < 0.5 ? 1 : 2); evs.push({ id: uid(), type: 'gol', side: 'favor', via: via(), ...st, num: scorerPick(st.part, st.t), five: fiveAt(st.part, st.t) }); }
  for (let i = 0; i < gc; i++) { const st = at(rnd() < 0.5 ? 1 : 2); evs.push({ id: uid(), type: 'gol', side: 'contra', via: via(), ...st, rival: rivalPick(), five: fiveAt(st.part, st.t) }); }
  // faltas de equipo
  for (let part = 1; part <= 2; part++) {
    for (let i = 0, n = between(3, 9); i < n; i++) { const st = at(part); evs.push({ id: uid(), type: 'falta', side: 'nuestra', ...st, num: pick(fiveAt(part, st.t).filter((x) => x !== gk)) }); }
    for (let i = 0, n = between(3, 9); i < n; i++) { const st = at(part); evs.push({ id: uid(), type: 'falta', side: 'rival', ...st, rival: rnd() < 0.6 ? rivalPick() : '' }); }
  }
  // balón parado (falta directa / penalti)
  for (let i = 0, n = between(0, 3); i < n; i++) {
    const st = at(rnd() < 0.5 ? 1 : 2), favor = rnd() < 0.55, kind = rnd() < 0.7 ? 'fd' : 'penalti', scored = rnd() < 0.35;
    const bp = { id: uid(), type: 'bp', kind, side: favor ? 'favor' : 'contra', scored, ...st, num: favor ? scorerPick(st.part, st.t) : null, rival: favor ? '' : rivalPick() };
    evs.push(bp);
    if (scored) evs.push({ id: uid(), type: 'gol', side: bp.side, via: kind, ...st, t: st.t + 1, abs: st.abs + 1, num: bp.num, rival: bp.rival, five: fiveAt(st.part, st.t), bpId: bp.id });
  }
  // tarjetas azules (2 min), alguna roja
  for (let i = 0, n = between(0, 3); i < n; i++) {
    const st = at(rnd() < 0.5 ? 1 : 2), ours = rnd() < 0.45, card = rnd() < 0.85 ? 'azul' : 'roja';
    evs.push({ id: uid(), type: 'sancion', side: ours ? 'nuestra' : 'rival', card, dur: CARDS[card].min * MIN, ...st,
      num: ours ? pick(fiveAt(st.part, st.t).filter((x) => x !== gk)) : null, rival: ours ? '' : rivalPick(), five: fiveAt(st.part, st.t) });
  }
  evs.sort((a, b) => a.abs - b.abs);
  X.events = evs;
  // marcador al empezar y al terminar cada sanción
  const scoreUntil = (abs) => evs.filter((e) => e.type === 'gol' && e.abs <= abs).reduce((s, e) => { s[e.side === 'favor' ? 0 : 1]++; return s; }, [0, 0]);
  evs.filter((e) => e.type === 'sancion').forEach((e) => {
    e.scoreStart = scoreUntil(e.abs - 1);
    const end = Math.min(e.abs + e.dur, 2 * LEN);
    const pt = end <= LEN ? { part: 1, t: end } : { part: 2, t: end - LEN };
    Object.assign(e, { endAbs: end, endPart: pt.part, endT: pt.t, scoreEnd: scoreUntil(end) });
  });
  X.info.oficial = score(X).join('-'); // resultado oficial = el de la app
  X.running = false; X.poss = null;
  X.savedAt = new Date(`${f.fecha}T${f.hora || '20:00'}:00`).toISOString();
  return X;
}

function demoTraining(fecha, i, rnd) {
  const X = newSession('entreno');
  X.id = `${DEMO_PREFIX}entreno-${fecha}`;
  X.demo = true;
  const LEN = (60 + Math.floor(rnd() * 4) * 15) * MIN;
  X.parts = 1; X.partLen = 0; X.partMs = [LEN]; X.possMs = [[0, 0]];
  Object.assign(X.info, { fecha, hora: '20:30', objetivo: ['Salida de bola', 'Defensa 1x1', 'Superioridad', 'Bola parada', 'Transiciones'][i % 5], notas: 'Entreno ficticio (datos de prueba).' });
  const absent = rnd() < 0.5 ? PLAYERS[Math.floor(rnd() * PLAYERS.length)].num : null;
  X.players.forEach((p) => {
    p.called = p.num !== absent;
    const ms = p.called ? Math.round(LEN * (0.55 + rnd() * 0.4)) : 0;
    p.ms = [ms]; p.stints = ms ? [{ part: 1, in: 0, out: ms }] : []; p.on = false;
  });
  X.savedAt = new Date(`${fecha}T21:45:00`).toISOString();
  return X;
}

// Crea los datos de prueba que falten (no toca nada que ya exista)
function createDemoData() {
  if (!demoAllowed()) { alert('Los datos de prueba solo se pueden crear con la cuenta de pruebas y con la sesión iniciada.'); return 0; }
  const history = load(KEY_HISTORY, []);
  const played = CALENDARIO.filter((f) => f.fecha && f.fecha < today() && !recordForFixture(f, history));
  const rows = played.map((f) => demoMatch(f, demoRng(f.id)));
  // entrenos: martes y jueves de las últimas 6 semanas
  const d = new Date(); d.setDate(d.getDate() - 1);
  let i = 0;
  for (let k = 0; k < 42; k++, d.setDate(d.getDate() - 1)) {
    if (d.getDay() !== 2 && d.getDay() !== 4) continue;
    const fecha = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (history.some((r) => r.mode === 'entreno' && r.info.fecha === fecha)) continue;
    rows.push(demoTraining(fecha, i++, demoRng('e' + fecha)));
  }
  if (!rows.length) return 0;
  store(KEY_HISTORY, [...rows, ...history].sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || '')));
  rows.forEach((r) => cloudMarkDirty(r.id));
  if (typeof scheduleSync === 'function') scheduleSync();
  return rows.length;
}

// Borra solo lo creado aquí (demo: true / id demo-…)
function deleteDemoData() {
  if (!demoAllowed()) return 0;
  const history = load(KEY_HISTORY, []);
  const demo = history.filter(isDemo);
  if (!demo.length) return 0;
  store(KEY_HISTORY, history.filter((r) => !isDemo(r)));
  demo.forEach((r) => cloudMarkDeleted(r.id));
  if (typeof scheduleSync === 'function') scheduleSync();
  return demo.length;
}

function renderDemoBox() {
  const box = $('demoBox');
  if (!box) return;
  box.hidden = !demoAllowed();
  if (box.hidden) return;
  const n = load(KEY_HISTORY, []).filter(isDemo).length;
  $('demoInfo').textContent = n ? `Hay ${n} partidos/entrenos ficticios en esta cuenta.` : 'No hay datos ficticios.';
  $('btnDemoDelete').hidden = !n;
}

function initDemo() {
  const mk = $('btnDemoCreate'), del = $('btnDemoDelete');
  if (!mk) return;
  mk.onclick = () => {
    if (!confirm('¿Crear partidos ficticios (jornadas ya jugadas) y entrenos ficticios en la cuenta de pruebas?')) return;
    const n = createDemoData();
    toast(n ? `${n} partidos/entrenos ficticios creados` : 'No falta nada por crear');
    renderDemoBox(); render();
  };
  del.onclick = () => {
    if (!confirm('¿Borrar todos los partidos y entrenos ficticios? Lo que hayas registrado tú no se toca.')) return;
    const n = deleteDemoData();
    toast(`${n} borrados`);
    renderDemoBox(); render();
  };
}

// app.js (que define $, toast, render…) se carga después: esperar a que esté todo
document.addEventListener('DOMContentLoaded', initDemo);
