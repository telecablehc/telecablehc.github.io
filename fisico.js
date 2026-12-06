// =============================================================
// Preparación física (EN PRUEBAS: solo la cuenta de pruebas, ver isTester() en cloud.js)
// - #fisico: los planes del preparador físico.
// - #fisicoplan/<id>: el plan por bloques (calentamiento, parte principal, vuelta a la calma…)
//   con sus ejercicios: series, repeticiones / tiempo, carga / intensidad, descanso y observaciones.
// - Se sacan en PDF (imprimir) o en Word (.docx).
// Se guardan como documento «fisico» (se sincronizan como los planes de entreno).
// =============================================================

const KEY_FISICO = 'hoquei.fisico';
let currentFisicoId = null;

const FIS_COLS = [
  ['nombre', 'Ejercicio'], ['series', 'Series'], ['reps', 'Repeticiones / tiempo'],
  ['carga', 'Carga / intensidad'], ['descanso', 'Descanso'], ['notas', 'Observaciones'],
];
const FIS_HINTS = { series: 'p. ej. 3', reps: 'p. ej. 8-10 / 10 s', carga: 'p. ej. 15kg', descanso: 'p. ej. 1 min' };
const fisAllowed = () => typeof isTester === 'function' && isTester();
const loadFisico = () => load(KEY_FISICO, []);
const findFisico = (id) => loadFisico().find((p) => p.id === id) || null;
const saveFisico = (plan) => upsert(KEY_FISICO, 'fisico', plan);
const fisExercise = () => ({ id: uid(), nombre: '', series: '', reps: '', carga: '', descanso: '', notas: '', video: '', imagen: null });

// ---------- Imagen de cada ejercicio ----------
// Se reduce (máx. 800 px) y se guarda como JPEG dentro del plan: { src: 'data:image/jpeg;base64,…', w, h }.
// Así va con el plan (sincronización, copia de seguridad, Word y PDF) sin depender de otro servicio.
async function fisImageFromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se puede leer la imagen')); i.src = url; });
    for (const [max, q] of [[800, 0.8], [700, 0.7], [560, 0.65]]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); // PNG con transparencia → fondo blanco
      g.drawImage(img, 0, 0, w, h);
      const src = c.toDataURL('image/jpeg', q);
      if (src.length < 160000 || max === 560) return { src, w, h };
    }
  } finally { URL.revokeObjectURL(url); }
}
// ¿Se ha guardado de verdad? (el almacenamiento del navegador puede estar lleno)
const fisStored = (plan, key = KEY_FISICO) => { try { return (localStorage.getItem(key) || '').includes(plan.id) && JSON.parse(localStorage.getItem(key)).some((p) => JSON.stringify(p) === JSON.stringify(plan)); } catch { return false; } };
const FIS_NO_SPACE = 'No queda espacio en este dispositivo para más imágenes. Quita alguna imagen de otros planes o del libro (o usa imágenes más pequeñas) e inténtalo otra vez.';

// ---------- Vídeo de cada ejercicio (enlace: YouTube, Instagram, Google Drive, Vimeo, un .mp4…) ----------

// "youtu.be/abc" → "https://youtu.be/abc"; texto que no parece un enlace → ''
function fisVideoUrl(text) {
  let t = String(text || '').trim();
  if (!t) return '';
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  try { const u = new URL(t); return /\./.test(u.hostname) ? u.href : ''; } catch { return ''; }
}

// Cómo verlo dentro de la app: { kind: 'iframe' | 'video', src } o null (se abre en otra pestaña)
function fisVideoEmbed(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/) || [])[1];
  }
  if (id) {
    const t = parseInt(u.searchParams.get('t') || u.searchParams.get('start') || '0', 10);
    return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${t ? '&start=' + t : ''}` };
  }
  if (host === 'vimeo.com') { const v = (u.pathname.match(/^\/(\d+)/) || [])[1]; if (v) return { kind: 'iframe', src: `https://player.vimeo.com/video/${v}` }; }
  if (host === 'drive.google.com') { const d = (u.pathname.match(/\/file\/d\/([\w-]+)/) || [])[1] || u.searchParams.get('id'); if (d) return { kind: 'iframe', src: `https://drive.google.com/file/d/${d}/preview` }; }
  if (host === 'instagram.com') { const p = u.pathname.match(/^\/(p|reel|reels|tv)\/([\w-]+)/); if (p) return { kind: 'iframe', src: `https://www.instagram.com/${p[1] === 'reels' ? 'reel' : p[1]}/${p[2]}/embed`, tall: true }; }
  if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) return { kind: 'video', src: u.href };
  return null;
}

function openFisVideo(x) {
  const url = fisVideoUrl(x.video);
  if (!url) return;
  const emb = fisVideoEmbed(url);
  if (!emb) { window.open(url, '_blank', 'noopener'); return; }
  const dlg = $('dlgFisVideo');
  $('fisVideoTitle').textContent = x.nombre || 'Vídeo del ejercicio';
  $('fisVideoOpen').href = url;
  const box = $('fisVideoBox');
  box.classList.toggle('tall', !!emb.tall);
  if (emb.kind === 'video') {
    const v = Object.assign(document.createElement('video'), { src: emb.src, controls: true, playsInline: true });
    box.replaceChildren(v);
  } else {
    const f = Object.assign(document.createElement('iframe'), { src: emb.src, allowFullscreen: true });
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(f);
  }
  dlg.onclose = () => box.replaceChildren(); // para el vídeo al cerrar
  $('fisVideoClose').onclick = () => dlg.close();
  dlg.showModal();
}
const fisBlock = (nombre) => ({ id: uid(), nombre, duracion: '', nota: '', ejercicios: [fisExercise()] });
const fisCount = (p) => p.bloques.reduce((a, b) => a + b.ejercicios.filter((x) => x.nombre.trim()).length, 0);

function newFisico() {
  const plan = {
    id: uid(), titulo: 'Nuevo plan', fecha: today(), duracion: '', grupo: 'Todo el equipo', objetivo: '', material: '', notas: '',
    bloques: ['Movilidad', 'Activación', 'Fuerza', 'Core', 'Recuperación'].map(fisBlock),
    creado: new Date().toISOString(),
  };
  saveFisico(plan);
  go('fisicoplan/' + plan.id);
}

// ---------- Lista ----------

function renderFisicoList() {
  const plans = loadFisico().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || '').localeCompare(a.creado || ''));
  const lib = document.createElement('button');
  lib.className = 'jug-card fis-lib-btn';
  const nLib = loadFisLib().length;
  lib.innerHTML = `<span class="jug-main"><b>📚 Libro de ejercicios</b><small>${nLib ? nLib + ' ejercicio' + (nLib === 1 ? '' : 's') : 'Guarda aquí los ejercicios para añadirlos a los planes con un toque'}</small></span><span class="jug-go">›</span>`;
  lib.onclick = () => go('fisicolib');
  const add = document.createElement('button');
  add.className = 'primary fis-new';
  add.textContent = '+ Nuevo plan';
  add.onclick = newFisico;
  const items = plans.map((p) => {
    const b = document.createElement('button');
    b.className = 'jug-card';
    b.innerHTML = '<span class="jug-main"><b></b><small></small></span><span class="jug-go">›</span>';
    b.querySelector('b').textContent = p.titulo || 'Sin título';
    const n = fisCount(p);
    b.querySelector('small').textContent = [fmtDate(p.fecha), p.grupo, p.objetivo, `${n} ejercicio${n === 1 ? '' : 's'}`, p.duracion ? p.duracion + ' min' : '']
      .filter(Boolean).join(' · ');
    b.onclick = () => go('fisicoplan/' + p.id);
    return b;
  });
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = plans.length ? '' : 'Aún no hay planes. Crea el primero con «+ Nuevo plan».';
  $('fisList').replaceChildren(lib, add, ...items, ...(plans.length ? [] : [hint]));
}

// ---------- Editor ----------

let fisSaveTimer = null;
function fisSaveSoon(plan) {
  clearTimeout(fisSaveTimer);
  fisSaveTimer = setTimeout(() => { fisSaveTimer = null; saveFisico(plan); }, 600);
}
function fisSaveNow(plan) { clearTimeout(fisSaveTimer); fisSaveTimer = null; saveFisico(plan); }

function renderFisicoPlan(force = false) {
  const box = $('fisBody');
  const plan = findFisico(currentFisicoId);
  if (!plan) { box.innerHTML = '<p class="hint">No se encuentra este plan.</p>'; return; }
  // no repintar mientras se escribe
  const a = document.activeElement;
  if (!force && box.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
  const e = escapeHtml;
  const field = (k, label, type = 'text', cls = '') =>
    `<label class="${cls}">${label}<input type="${type}" data-p="${k}" value="${e(plan[k] || '')}"${type === 'text' && k === 'duracion' ? ' inputmode="numeric"' : ''}></label>`;
  box.innerHTML = `
    <div class="fis-head form">
      ${field('titulo', 'Título', 'text', 'fis-wide')}
      ${field('fecha', 'Fecha', 'date')}
      ${field('duracion', 'Duración total (min)')}
      ${field('grupo', 'Grupo / jugadoras')}
      ${field('objetivo', 'Objetivo')}
      ${field('material', 'Material', 'text', 'fis-wide')}
    </div>
    <div id="fisBlocks"></div>
    <button class="ghost add-past" id="fisAddBlock">+ Añadir bloque</button>
    <label class="fis-notes">Notas generales<textarea data-p="notas" rows="3" placeholder="Indicaciones, progresión, cargas de la semana…">${e(plan.notas || '')}</textarea></label>
    <p class="hint">Se guarda solo mientras escribes.</p>`;

  box.querySelectorAll('[data-p]').forEach((el) => {
    el.oninput = () => { plan[el.dataset.p] = el.value; fisSaveSoon(plan); if (el.dataset.p === 'titulo') $('screenTitle').textContent = el.value || 'Plan'; };
    el.onblur = () => { if (fisSaveTimer) fisSaveNow(plan); };
  });

  const redraw = () => { fisSaveNow(plan); renderFisicoPlan(true); };
  const move = (list, i, d) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; redraw(); };

  $('fisBlocks').replaceChildren(...plan.bloques.map((b, bi) => {
    const sec = document.createElement('section');
    sec.className = 'fis-block';
    sec.innerHTML = `
      <div class="fis-block-head">
        <input class="fis-block-name" value="${e(b.nombre)}" placeholder="Nombre del bloque" aria-label="Nombre del bloque">
        <label class="fis-min">min<input class="fis-block-min" value="${e(b.duracion || '')}" inputmode="numeric"></label>
        <button class="ghost small" data-act="up" title="Subir bloque">↑</button>
        <button class="ghost small" data-act="down" title="Bajar bloque">↓</button>
        <button class="ghost small danger" data-act="del" title="Borrar bloque">✕</button>
      </div>
      <input class="fis-block-note" value="${e(b.nota || '')}" placeholder="Indicación del bloque (opcional), p. ej.: Lo hacéis tipo circuito">
      <div class="fis-exs"></div>
      <div class="row-btns fis-block-btns">
        <button class="primary small-btn fis-from-lib">📚 Del libro</button>
        <button class="ghost small fis-add-ex">+ Ejercicio nuevo</button>
      </div>`;
    const nm = sec.querySelector('.fis-block-name');
    nm.oninput = () => { b.nombre = nm.value; fisSaveSoon(plan); };
    const bn = sec.querySelector('.fis-block-note');
    bn.oninput = () => { b.nota = bn.value; fisSaveSoon(plan); };
    bn.onblur = () => { if (fisSaveTimer) fisSaveNow(plan); };
    const mn = sec.querySelector('.fis-block-min');
    mn.oninput = () => { b.duracion = mn.value; fisSaveSoon(plan); };
    sec.querySelector('[data-act="up"]').onclick = () => move(plan.bloques, bi, -1);
    sec.querySelector('[data-act="down"]').onclick = () => move(plan.bloques, bi, 1);
    sec.querySelector('[data-act="del"]').onclick = () => {
      if (b.ejercicios.some((x) => x.nombre.trim()) && !confirm(`¿Borrar el bloque «${b.nombre || 'sin nombre'}» y sus ejercicios?`)) return;
      plan.bloques.splice(bi, 1); redraw();
    };
    sec.querySelector('.fis-from-lib').onclick = () => { fisSaveNow(plan); openFisLibPicker(plan, b); };
    sec.querySelector('.fis-add-ex').onclick = () => {
      b.ejercicios.push(fisExercise()); redraw();
      const ins = $('fisBlocks').children[bi].querySelectorAll('.fis-ex [data-x="nombre"]');
      ins[ins.length - 1].focus();
    };
    sec.querySelector('.fis-exs').replaceChildren(...b.ejercicios.map((x, xi) => {
      const card = document.createElement('div');
      card.className = 'fis-ex';
      card.innerHTML = `
        <div class="fis-ex-top">
          <span class="fis-ex-n">${xi + 1}</span>
          <input data-x="nombre" placeholder="Ejercicio" value="${e(x.nombre)}">
          <button class="ghost small" data-act="lib" title="Guardar en el libro de ejercicios">📚</button>
          <button class="ghost small" data-act="up" title="Subir">↑</button>
          <button class="ghost small" data-act="down" title="Bajar">↓</button>
          <button class="ghost small danger" data-act="del" title="Borrar ejercicio">✕</button>
        </div>
        <div class="fis-ex-grid">
          ${FIS_COLS.slice(1, 5).map(([k, l]) => `<label>${l}<input data-x="${k}" value="${e(x[k] || '')}" placeholder="${FIS_HINTS[k]}"></label>`).join('')}
        </div>
        <textarea data-x="notas" class="fis-ex-notes" rows="2" placeholder="Explicación: cómo se hace, técnica, variantes…">${e(x.notas || '')}</textarea>
        <div class="fis-ex-preview"></div>
        <div class="fis-ex-img">
          ${x.imagen ? `<img src="${x.imagen.src}" alt="Imagen del ejercicio">` : ''}
          <label class="ghost small fis-img-add">🖼 ${x.imagen ? 'Cambiar imagen' : 'Añadir imagen'}<input type="file" accept="image/*" hidden></label>
          ${x.imagen ? '<button class="ghost small danger fis-img-del" type="button">Quitar imagen</button>' : ''}
        </div>
        <div class="fis-ex-video">
          <span class="fis-vid-ico" aria-hidden="true">🎬</span>
          <input data-x="video" type="url" inputmode="url" placeholder="Vídeo: pega el enlace (YouTube, Instagram, Drive…)" value="${e(x.video || '')}">
          <button class="primary small-btn fis-vid-see" type="button">▶ Ver</button>
        </div>`;
      const see = card.querySelector('.fis-vid-see');
      const vin = card.querySelector('[data-x="video"]');
      const syncSee = () => { see.hidden = !fisVideoUrl(vin.value); vin.classList.toggle('bad', !!vin.value.trim() && !fisVideoUrl(vin.value)); };
      syncSee();
      vin.addEventListener('input', syncSee);
      see.onclick = () => openFisVideo(x);
      const fileIn = card.querySelector('.fis-img-add input');
      fileIn.onchange = async () => {
        const file = fileIn.files[0];
        fileIn.value = '';
        if (!file) return;
        let im;
        try { im = await fisImageFromFile(file); } catch (err) { alert(err.message || 'No se puede leer la imagen.'); return; }
        const before = x.imagen;
        x.imagen = im;
        fisSaveNow(plan);
        if (!fisStored(plan)) {
          x.imagen = before;
          fisSaveNow(plan);
          alert(FIS_NO_SPACE);
        }
        renderFisicoPlan(true);
      };
      const del = card.querySelector('.fis-img-del');
      if (del) del.onclick = () => { if (!confirm('¿Quitar la imagen de este ejercicio?')) return; x.imagen = null; fisSaveNow(plan); renderFisicoPlan(true); };
      // cómo quedará en el documento
      const prev = card.querySelector('.fis-ex-preview');
      const showPrev = () => {
        const pres = fisPrescription(x), rest = fisRest(x);
        prev.innerHTML = x.nombre.trim() || pres ? `<span>En el documento:</span> -${e(endDot(x.nombre || 'Ejercicio'))}${pres ? ` <u>${e(endDot(pres))}</u>` : ''}${rest ? ` · -${e(endDot(rest))}` : ''}` : '';
      };
      showPrev();
      card.querySelectorAll('[data-x]').forEach((el) => {
        el.oninput = () => { x[el.dataset.x] = el.value; fisSaveSoon(plan); showPrev(); };
        el.onblur = () => { if (fisSaveTimer) fisSaveNow(plan); };
      });
      card.querySelector('[data-act="lib"]').onclick = () => { fisSaveNow(plan); fisSaveToLibrary(x, b.nombre); };
      card.querySelector('[data-act="up"]').onclick = () => move(b.ejercicios, xi, -1);
      card.querySelector('[data-act="down"]').onclick = () => move(b.ejercicios, xi, 1);
      card.querySelector('[data-act="del"]').onclick = () => {
        if (x.nombre.trim() && !confirm(`¿Borrar «${x.nombre}»?`)) return;
        b.ejercicios.splice(xi, 1); redraw();
      };
      return card;
    }));
    return sec;
  }));

  $('fisAddBlock').onclick = () => { plan.bloques.push(fisBlock('')); redraw(); const n = $('fisBlocks').querySelectorAll('.fis-block-name'); n[n.length - 1].focus(); };
  $('fisPrint').onclick = () => { fisSaveNow(plan); printHtml(fisicoHtml(plan)); };
  $('fisWord').onclick = async () => { fisSaveNow(plan); await shareOrDownload(await fisicoDocx(plan)); };
  $('fisCopy').onclick = () => {
    fisSaveNow(plan);
    const copy = JSON.parse(JSON.stringify(plan));
    copy.id = uid(); copy.titulo = (plan.titulo || 'Plan') + ' (copia)'; copy.creado = new Date().toISOString();
    copy.bloques.forEach((b) => { b.id = uid(); b.ejercicios.forEach((x) => (x.id = uid())); });
    saveFisico(copy);
    toast('Plan duplicado');
    go('fisicoplan/' + copy.id);
  };
  $('fisDelete').onclick = () => {
    if (!confirm(`¿Borrar el plan «${plan.titulo || 'sin título'}»?`)) return;
    clearTimeout(fisSaveTimer); fisSaveTimer = null;
    remove(KEY_FISICO, 'fisico', plan.id);
    location.replace('#fisico');
  };
}

// ---------- Exportar ----------
// Con el estilo de los documentos que ya reciben las jugadoras: A4 vertical, Calibri 11, texto
// justificado, el nombre de cada bloque en negrita y cada ejercicio en un párrafo que empieza por «-»:
//   -Peso muerto unilateral. 2 series de 8-10 con 15kg. (subrayado) Explicación…
//   -Descansa 2-3 min.
//   https://youtu.be/…   (el enlace del vídeo, en azul)

const fisFileName = (plan, ext) => `preparacion-fisica-${plan.fecha || today()}-${(plan.titulo || 'plan').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'plan'}.${ext}`;
const fisMetaLine = (plan) => [fmtDate(plan.fecha), plan.grupo, plan.objetivo, plan.material ? 'Material: ' + plan.material : '',
  plan.duracion ? plan.duracion + ' min' : ''].filter((v) => v && v !== '—').join(' · ');
const fisHasContent = (x) => FIS_COLS.some(([k]) => (x[k] || '').trim()) || fisVideoUrl(x.video) || (x.imagen && x.imagen.src);
const fisRows = (b) => b.ejercicios.filter(fisHasContent);
const endDot = (t) => { t = String(t || '').trim(); return !t || /[.!?:…)]$/.test(t) ? t : t + '.'; };

// Tamaño de la imagen en el documento (cm): como mucho 10 de ancho y 7 de alto
const fisImgCm = (im) => { const k = Math.min(10 / im.w, 7 / im.h); return [im.w * k, im.h * k]; };

// "3" + "8-10" + "15kg" → "3 series de 8-10 con 15kg"
function fisPrescription(x) {
  const series = (x.series || '').trim(), reps = (x.reps || '').trim(), carga = (x.carga || '').trim();
  let p = series ? (/serie/i.test(series) ? series : `${series} serie${series === '1' ? '' : 's'}`) : '';
  if (reps) p = p ? `${p} de ${reps}` : reps;
  if (carga) p = p ? `${p} con ${carga}` : carga;
  return p;
}
// "1 min" → "Descansa 1 min"; si ya empieza por "Descans…", tal cual
const fisRest = (x) => { const d = (x.descanso || '').trim(); return !d || d === '—' ? '' : /^descans/i.test(d) ? d : 'Descansa ' + d; };

// Un plan como lista de párrafos (lo usan el PDF y el Word)
// tipos: title, meta, head (nombre del bloque), note (*indicación), ex, rest, link, text
function fisParagraphs(plan) {
  const P = [{ t: 'title', text: plan.titulo || 'Plan' }];
  const meta = fisMetaLine(plan);
  if (meta) P.push({ t: 'meta', text: meta });
  plan.bloques.forEach((b) => {
    const rows = fisRows(b);
    if (!rows.length && !(b.nota || '').trim()) return;
    P.push({ t: 'head', text: b.nombre || 'Bloque', min: b.duracion });
    if ((b.nota || '').trim()) P.push({ t: 'note', text: '*' + b.nota.trim() });
    rows.forEach((x) => {
      P.push({ t: 'ex', name: endDot(x.nombre || 'Ejercicio'), pres: endDot(fisPrescription(x)), notes: (x.notas || '').trim() });
      const url = fisVideoUrl(x.video);
      if (url) P.push({ t: 'link', url });
      if (x.imagen && x.imagen.src) P.push({ t: 'img', ...x.imagen });
      const rest = fisRest(x);
      if (rest) P.push({ t: 'rest', text: '-' + endDot(rest) });
    });
  });
  if ((plan.notas || '').trim()) { P.push({ t: 'head', text: 'Notas' }); P.push({ t: 'text', text: plan.notas.trim() }); }
  return P;
}

// PDF (imprimir)
function fisicoHtml(plan) {
  const e = escapeHtml;
  const br = (t) => e(t).replace(/\n/g, '<br>');
  return `<div class="fis-doc">${fisParagraphs(plan).map((p) => {
    if (p.t === 'title') return `<p class="fd-title">${e(p.text)}</p>`;
    if (p.t === 'meta') return `<p class="fd-meta">${e(p.text)}</p>`;
    if (p.t === 'head') return `<p class="fd-head"><b>${e(p.text)}</b>${p.min ? ` <span class="fd-min">(${e(p.min)} min)</span>` : ''}</p>`;
    if (p.t === 'ex') return `<p>-${e(p.name)}${p.pres ? ` <u>${e(p.pres)}</u>` : ''}${p.notes ? ' ' + br(p.notes) : ''}</p>`;
    if (p.t === 'link') return `<p><a href="${e(p.url)}" target="_blank" rel="noopener">${e(p.url)}</a></p>`;
    if (p.t === 'img') { const [w, h] = fisImgCm(p); return `<p class="fd-img"><img src="${p.src}" style="width:${w.toFixed(2)}cm;height:${h.toFixed(2)}cm" alt=""></p>`; }
    return `<p>${br(p.text)}</p>`;
  }).join('')}</div>`;
}

// Word (.docx)
function fisicoDocx(plan) {
  const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const run = (text, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.u ? '<w:u w:val="single"/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}</w:rPr>${
    String(text ?? '').split('\n').map((l, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t>`).join('')}</w:r>`;
  const para = (runs, o = {}) => `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}${o.after != null ? `<w:spacing w:after="${o.after}"/>` : ''}<w:jc w:val="${o.jc || 'both'}"/></w:pPr>${runs}</w:p>`;
  const relsList = []; // enlaces a vídeos e imágenes: relaciones rId2, rId3… (rId1 = estilos)
  const media = [];    // imágenes: word/media/imagenN.jpeg
  const rel = (type, target, external) => { relsList.push({ type, target, external }); return 'rId' + (relsList.length + 1); };
  const picture = (p) => {
    const n = media.length + 1;
    const bin = atob(p.src.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    media.push(new File([bytes], `word/media/imagen${n}.jpeg`, { type: 'image/jpeg' }));
    const id = rel('image', `media/imagen${n}.jpeg`);
    const [wcm, hcm] = fisImgCm(p);
    const cx = Math.round(wcm * 360000), cy = Math.round(hcm * 360000);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Imagen ${n}"/>` +
      `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
      `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="imagen${n}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const link = (url) => {
    return `<w:hyperlink r:id="${rel('hyperlink', url, true)}" w:history="1"><w:r><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">${x(url)}</w:t></w:r></w:hyperlink>`;
  };
  const body = fisParagraphs(plan).map((p) => {
    if (p.t === 'title') return para(run(p.text, { b: true, sz: 28 }), { after: 40, jc: 'left' });
    if (p.t === 'meta') return para(run(p.text, { color: '666666', sz: 20 }), { jc: 'left' });
    if (p.t === 'head') return para(run(p.text, { b: true }) + (p.min ? run(` (${p.min} min)`, { color: '666666' }) : ''), { keep: true });
    if (p.t === 'ex') return para(run('-' + p.name) + (p.pres ? run(' ') + run(p.pres, { u: true }) : '') + (p.notes ? run(' ' + p.notes) : ''));
    if (p.t === 'link') return para(link(p.url), { jc: 'left' });
    if (p.t === 'img') return para(picture(p), { jc: 'left' });
    return para(run(p.text));
  }).join('');
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1701" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  // Estilo por defecto como el de sus documentos: Calibri 11, espaciado 10 pt después, interlineado 1,15
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="200" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${relsList.map((r, i) =>
    `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${r.type}" Target="${x(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const f = (name, text) => new File([text], name, { type: 'application/xml' });
  return makeZip([f('[Content_Types].xml', types), f('_rels/.rels', rels), f('word/document.xml', doc), f('word/styles.xml', styles), f('word/_rels/document.xml.rels', docRels), ...media])
    .then((blob) => new File([blob], fisFileName(plan, 'docx'), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
}

// =============================================================
// Libro de ejercicios (preparación física)
// - #fisicolib: todos los ejercicios, por categoría, con buscador.
// - #fisicoej/<id>: la ficha del ejercicio (series, repeticiones, carga, descanso, explicación, imagen y vídeo).
// - En el plan, «📚 Del libro» en cada bloque: un toque y el ejercicio se añade con todo.
//   El ejercicio se copia en el plan: cambiarlo allí no cambia el libro (y al revés).
// - «📚» en un ejercicio del plan lo guarda en el libro.
// Se guarda como documento «fisicoej» (se sincroniza como los planes).
// =============================================================

const KEY_FISICO_LIB = 'hoquei.fisicoEjercicios';
const FIS_CATS = ['Movilidad', 'Activación', 'Potencia', 'Fuerza', 'Core', 'Prevención', 'Recuperación'];
let currentFisLibId = null;
let fisLibFilter = { q: '', cat: 'todas' };
const loadFisLib = () => load(KEY_FISICO_LIB, []);
const findFisLib = (id) => loadFisLib().find((x) => x.id === id) || null;
const saveFisLib = (ex) => upsert(KEY_FISICO_LIB, 'fisicoej', ex);
const fisCats = () => [...new Set([...FIS_CATS, ...loadFisLib().map((x) => (x.categoria || '').trim()).filter(Boolean)])];
const fisNorm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const FIS_EX_KEYS = ['nombre', 'series', 'reps', 'carga', 'descanso', 'notas', 'video', 'imagen'];
const fisCopyFields = (from, to) => { FIS_EX_KEYS.forEach((k) => (to[k] = k === 'imagen' ? (from.imagen ? { ...from.imagen } : null) : from[k] || '')); return to; };

// Categoría que corresponde a un bloque ("Bloque 1 de fuerza" → "Fuerza")
const fisCatForBlock = (name) => fisCats().find((c) => fisNorm(name).includes(fisNorm(c))) || 'todas';

// si la categoría elegida no tiene ejercicios, se ven todos
function fisFixCat(f) {
  if (f.cat !== 'todas' && !loadFisLib().some((x) => fisNorm(x.categoria) === fisNorm(f.cat))) f.cat = 'todas';
}

function fisLibMatches(x, f) {
  if (f.cat !== 'todas' && fisNorm(x.categoria) !== fisNorm(f.cat)) return false;
  const q = fisNorm(f.q).trim();
  return !q || fisNorm([x.nombre, x.categoria, x.notas].join(' ')).includes(q);
}
const fisLibSorted = (list) => [...list].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));

// Fila de un ejercicio (lista del libro y selector del plan)
function fisLibRow(x) {
  const e = escapeHtml;
  const pres = fisPrescription(x);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fis-lib-row';
  b.innerHTML = `${x.imagen ? `<img src="${x.imagen.src}" alt="">` : '<span class="fis-lib-noimg">🏋️</span>'}
    <span class="fis-lib-main"><b>${e(x.nombre || 'Sin nombre')}</b>
      <small>${[x.categoria, pres, fisVideoUrl(x.video) ? '🎬 vídeo' : ''].filter(Boolean).map(e).join(' · ')}</small></span>`;
  return b;
}

function fisFilterBar(f, onChange) {
  const bar = document.createElement('div');
  bar.className = 'fis-lib-filter';
  const q = Object.assign(document.createElement('input'), { type: 'search', placeholder: '🔍 Buscar ejercicio', value: f.q });
  q.oninput = () => { f.q = q.value; onChange(false); };
  const chips = document.createElement('div');
  chips.className = 'chips fis-lib-chips';
  const lib = loadFisLib();
  const cats = fisCats().filter((c) => lib.some((x) => fisNorm(x.categoria) === fisNorm(c)));
  [['todas', `Todas (${lib.length})`], ...cats.map((c) => [c, `${c} (${lib.filter((x) => fisNorm(x.categoria) === fisNorm(c)).length})`])].forEach(([v, t]) => {
    const c = Object.assign(document.createElement('button'), { type: 'button', className: 'chip-btn' + (fisNorm(f.cat) === fisNorm(v) ? ' active' : ''), textContent: t });
    c.onclick = () => { f.cat = v; onChange(true); };
    chips.append(c);
  });
  bar.append(q, chips);
  return bar;
}

// ---------- Lista del libro ----------

function renderFisicoLib() {
  const box = $('fisLibList');
  const a = document.activeElement;
  const keepSearch = box.contains(a) && a.type === 'search';
  const draw = (full) => {
    fisFixCat(fisLibFilter);
    const list = fisLibSorted(loadFisLib().filter((x) => fisLibMatches(x, fisLibFilter)));
    const items = list.map((x) => { const r = fisLibRow(x); r.onclick = () => go('fisicoej/' + x.id); return r; });
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = loadFisLib().length ? 'Ningún ejercicio con ese filtro.' : 'El libro está vacío. Crea ejercicios con «+ Nuevo ejercicio» o guárdalos desde un plan con el botón 📚 de cada ejercicio.';
    if (full) {
      const add = Object.assign(document.createElement('button'), { className: 'primary fis-new', textContent: '+ Nuevo ejercicio' });
      add.onclick = () => {
        const ex = fisCopyFields({}, { id: uid(), categoria: fisLibFilter.cat !== 'todas' ? fisLibFilter.cat : '', creado: new Date().toISOString() });
        ex.nombre = '';
        saveFisLib(ex);
        go('fisicoej/' + ex.id);
      };
      // importar los ejercicios de un Word
      const imp = document.createElement('label');
      imp.className = 'ghost fis-import';
      imp.innerHTML = '📄 Importar desde Word<input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>';
      const fin = imp.querySelector('input');
      fin.onchange = () => { const f = fin.files[0]; fin.value = ''; if (f) fisImportWord(f); };
      const top = document.createElement('div');
      top.className = 'row-btns fis-lib-top';
      top.append(add, imp);
      const res = document.createElement('div');
      res.id = 'fisLibItems';
      box.replaceChildren(top, fisFilterBar(fisLibFilter, draw), res);
    }
    $('fisLibItems').replaceChildren(...(items.length ? items : [empty]));
  };
  if (keepSearch) draw(false); else draw(true);
}

// ---------- Ficha de un ejercicio del libro ----------

let fisLibTimer = null;
function renderFisicoLibEx(force = false) {
  const box = $('fisLibBody');
  const x = findFisLib(currentFisLibId);
  if (!x) { box.innerHTML = '<p class="hint">No se encuentra este ejercicio.</p>'; return; }
  const a = document.activeElement;
  if (!force && box.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
  const e = escapeHtml;
  const saveNow = () => { clearTimeout(fisLibTimer); fisLibTimer = null; saveFisLib(x); };
  box.innerHTML = `
    <div class="fis-head form">
      <label class="fis-wide">Nombre del ejercicio<input data-x="nombre" value="${e(x.nombre || '')}" placeholder="p. ej. Peso muerto unilateral"></label>
      <label class="fis-wide">Categoría<input data-x="categoria" list="fisCatList" value="${e(x.categoria || '')}" placeholder="Fuerza, Core, Potencia…"></label>
      <datalist id="fisCatList">${fisCats().map((c) => `<option value="${e(c)}">`).join('')}</datalist>
    </div>
    <p class="hint">Valores por defecto (al añadirlo a un plan se pueden cambiar):</p>
    <div class="fis-block fis-lib-ex">
      <div class="fis-ex-grid">${FIS_COLS.slice(1, 5).map(([k, l]) => `<label>${l}<input data-x="${k}" value="${e(x[k] || '')}" placeholder="${FIS_HINTS[k]}"></label>`).join('')}</div>
      <textarea data-x="notas" class="fis-ex-notes" rows="4" placeholder="Explicación: cómo se hace, técnica, variantes…">${e(x.notas || '')}</textarea>
      <div class="fis-ex-preview"></div>
      <div class="fis-ex-img">
        ${x.imagen ? `<img src="${x.imagen.src}" alt="Imagen del ejercicio">` : ''}
        <label class="ghost small fis-img-add">🖼 ${x.imagen ? 'Cambiar imagen' : 'Añadir imagen'}<input type="file" accept="image/*" hidden></label>
        ${x.imagen ? '<button class="ghost small danger fis-img-del" type="button">Quitar imagen</button>' : ''}
      </div>
      <div class="fis-ex-video">
        <span class="fis-vid-ico" aria-hidden="true">🎬</span>
        <input data-x="video" type="url" inputmode="url" placeholder="Vídeo: pega el enlace (YouTube, Instagram, Drive…)" value="${e(x.video || '')}">
        <button class="primary small-btn fis-vid-see" type="button">▶ Ver</button>
      </div>
    </div>
    <p class="hint">Se guarda solo mientras escribes. Cambiarlo aquí no cambia los planes que ya lo usan.</p>`;
  const prev = box.querySelector('.fis-ex-preview');
  const showPrev = () => { const p = fisPrescription(x); prev.innerHTML = x.nombre || p ? `<span>En el documento:</span> -${e(endDot(x.nombre || 'Ejercicio'))}${p ? ` <u>${e(endDot(p))}</u>` : ''}` : ''; };
  showPrev();
  const see = box.querySelector('.fis-vid-see'), vin = box.querySelector('[data-x="video"]');
  const syncSee = () => { see.hidden = !fisVideoUrl(vin.value); vin.classList.toggle('bad', !!vin.value.trim() && !fisVideoUrl(vin.value)); };
  syncSee();
  see.onclick = () => openFisVideo(x);
  box.querySelectorAll('[data-x]').forEach((el) => {
    el.oninput = () => {
      x[el.dataset.x] = el.value;
      clearTimeout(fisLibTimer); fisLibTimer = setTimeout(saveNow, 600);
      showPrev(); syncSee();
      if (el.dataset.x === 'nombre') $('screenTitle').textContent = el.value || 'Ejercicio';
    };
    el.onblur = () => { if (fisLibTimer) saveNow(); };
  });
  const fileIn = box.querySelector('.fis-img-add input');
  fileIn.onchange = async () => {
    const file = fileIn.files[0];
    fileIn.value = '';
    if (!file) return;
    let im;
    try { im = await fisImageFromFile(file); } catch (err) { alert(err.message || 'No se puede leer la imagen.'); return; }
    const before = x.imagen;
    x.imagen = im; saveNow();
    if (!fisStored(x, KEY_FISICO_LIB)) { x.imagen = before; saveNow(); alert(FIS_NO_SPACE); }
    renderFisicoLibEx(true);
  };
  const del = box.querySelector('.fis-img-del');
  if (del) del.onclick = () => { if (!confirm('¿Quitar la imagen?')) return; x.imagen = null; saveNow(); renderFisicoLibEx(true); };
  $('fisLibDelete').onclick = () => {
    if (!confirm(`¿Borrar «${x.nombre || 'este ejercicio'}» del libro? Los planes que ya lo tienen no cambian.`)) return;
    clearTimeout(fisLibTimer); fisLibTimer = null;
    remove(KEY_FISICO_LIB, 'fisicoej', x.id);
    location.replace('#fisicolib');
  };
}

// ---------- Del plan al libro ----------

function fisSaveToLibrary(x, blockName) {
  if (!(x.nombre || '').trim()) { alert('Ponle nombre al ejercicio antes de guardarlo en el libro.'); return; }
  const lib = loadFisLib();
  const same = lib.find((l) => l.id === x.libId) || lib.find((l) => fisNorm(l.nombre).trim() === fisNorm(x.nombre).trim());
  let item;
  if (same) {
    if (!confirm(`«${same.nombre}» ya está en el libro. ¿Actualizarlo con los datos de este ejercicio?`)) return;
    item = fisCopyFields(x, same);
  } else {
    const cat = fisCatForBlock(blockName);
    item = fisCopyFields(x, { id: uid(), categoria: cat === 'todas' ? '' : cat, creado: new Date().toISOString() });
  }
  saveFisLib(item);
  if (!fisStored(item, KEY_FISICO_LIB)) { alert(FIS_NO_SPACE); return; }
  x.libId = item.id;
  const plan = findFisico(currentFisicoId);
  if (plan) { const ex = plan.bloques.flatMap((bl) => bl.ejercicios).find((y) => y.id === x.id); if (ex) { ex.libId = item.id; saveFisico(plan); } }
  toast(same ? 'Ejercicio actualizado en el libro' : 'Guardado en el libro de ejercicios');
}

// ---------- Del libro al plan (selector) ----------

function openFisLibPicker(plan, block) {
  const dlg = $('dlgFisLib');
  const f = { q: '', cat: fisCatForBlock(block.nombre) };
  let added = 0;
  $('fisLibPickTitle').textContent = `Añadir a «${block.nombre || 'Bloque'}»`;
  const draw = (full) => {
    fisFixCat(f);
    const lib = loadFisLib();
    const list = fisLibSorted(lib.filter((x) => fisLibMatches(x, f)));
    if (full) $('fisLibPickFilter').replaceChildren(fisFilterBar(f, draw));
    const inPlan = new Set(block.ejercicios.map((x) => x.libId).filter(Boolean));
    $('fisLibPickList').replaceChildren(...(list.length ? list.map((x) => {
      const r = fisLibRow(x);
      if (inPlan.has(x.id)) { r.classList.add('added'); r.querySelector('small').textContent += ' · ✓ ya en este bloque'; }
      r.onclick = () => {
        const ex = fisCopyFields(x, { id: uid(), libId: x.id });
        // si el bloque solo tiene un ejercicio vacío, se sustituye
        const blank = block.ejercicios.length === 1 && !fisHasContent(block.ejercicios[0]);
        if (blank) block.ejercicios = [ex]; else block.ejercicios.push(ex);
        fisSaveNow(plan);
        if (!fisStored(plan)) { block.ejercicios = block.ejercicios.filter((y) => y !== ex); fisSaveNow(plan); alert(FIS_NO_SPACE); return; }
        added++;
        $('fisLibPickCount').textContent = `${added} añadido${added === 1 ? '' : 's'}`;
        toast(`«${x.nombre}» añadido`);
        draw(false);
      };
      return r;
    }) : [Object.assign(document.createElement('p'), { className: 'hint',
      textContent: lib.length ? 'Ningún ejercicio con ese filtro.' : 'El libro está vacío. Ve a Preparación física → 📚 Libro de ejercicios para crear ejercicios, o guárdalos desde un plan con el botón 📚.' })]));
  };
  $('fisLibPickCount').textContent = '';
  draw(true);
  $('fisLibPickDone').onclick = () => dlg.close();
  dlg.onclose = () => renderFisicoPlan(true);
  dlg.showModal();
}

// =============================================================
// Importar ejercicios desde un Word (.docx) con el formato de sus documentos:
//   Negrita = bloque (→ categoría) · «-Ejercicio. explicación. <u>3 series de 8 con 15kg</u>»
//   «-Descansa 1 min» → descanso del ejercicio anterior · enlace → vídeo · imagen → imagen
// Todo se lee en el propio dispositivo (no se envía a ningún sitio).
// =============================================================

// Lee un .docx (zip) → { nombreDeArchivo: Uint8Array }
async function fisUnzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo no es un Word (.docx) válido.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (!/^word\/(document\.xml|_rels\/document\.xml\.rels|media\/)/.test(name)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = u8.subarray(start, start + csize);
    if (method === 0) files[name] = data;
    else if (method === 8) files[name] = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  return files;
}

// Prescripción "3 series de 8 por lado con una mancuerna de 10kg" → { series, reps, carga } (o null)
function fisParsePrescription(t) {
  t = String(t || '').replace(/^[\s.,;:]+|[\s.]+$/g, '');
  const m = t.match(/^(\d+)\s*series?(?:\s+de\s+(.+?))?(?:\s+con\s+(.+))?$/i);
  if (!m || (m[2] && (m[2].length > 30 || /[,;]/.test(m[2]))) || (m[3] && m[3].length > 40)) return null;
  let reps = (m[2] || '').trim(), carga = (m[3] || '').trim();
  // "con cada pierna" no es una carga: va con las repeticiones
  if (carga && !/\d|kg|%|rm|mancuerna|barra|bal[oó]n|goma|banda|peso|disco|kettlebell|lastre/i.test(carga)) { reps = reps ? `${reps} con ${carga}` : carga; carga = ''; }
  return { series: m[1], reps, carga };
}

async function fisParseDocx(file) {
  if (!/\.docx$/i.test(file.name)) throw new Error('Elige un archivo de Word .docx (los .doc antiguos: ábrelos en Word y «Guardar como» .docx).');
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede leer archivos de Word. Actualízalo o usa Chrome.');
  const files = await fisUnzip(await file.arrayBuffer());
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('No se encuentra el texto del documento.');
  const dec = new TextDecoder();
  const doc = new DOMParser().parseFromString(dec.decode(xml), 'application/xml');
  const relsDoc = files['word/_rels/document.xml.rels'] ? new DOMParser().parseFromString(dec.decode(files['word/_rels/document.xml.rels']), 'application/xml') : null;
  const rels = {};
  if (relsDoc) [...relsDoc.getElementsByTagName('Relationship')].forEach((r) => (rels[r.getAttribute('Id')] = r.getAttribute('Target')));
  const on = (el, tag) => { const x = el && el.getElementsByTagName(tag)[0]; if (!x) return false; const v = x.getAttribute('w:val'); return v !== '0' && v !== 'false' && v !== 'none'; };

  const out = [];
  let cat = '', last = null;
  for (const p of doc.getElementsByTagName('w:p')) {
    const runs = [...p.getElementsByTagName('w:r')];
    const segs = runs.map((r) => ({
      text: [...r.childNodes].map((c) => (c.nodeName === 'w:t' ? c.textContent : c.nodeName === 'w:tab' ? ' ' : c.nodeName === 'w:br' ? '\n' : '')).join(''),
      b: on(r.getElementsByTagName('w:rPr')[0], 'w:b'), u: on(r.getElementsByTagName('w:rPr')[0], 'w:u'),
    }));
    const text = segs.map((s) => s.text).join('').replace(/[ \u00a0]+/g, ' ').trim();
    const blips = [...p.getElementsByTagName('a:blip')].map((b) => b.getAttribute('r:embed')).filter(Boolean);
    for (const id of blips) {
      const target = rels[id];
      const data = target && files['word/' + target.replace(/^\.?\//, '')];
      if (data && last && !last.img) last.img = { data, ext: (target.split('.').pop() || 'jpeg').toLowerCase() };
    }
    if (!text) continue;
    const links = [...p.getElementsByTagName('w:hyperlink')].map((h) => rels[h.getAttribute('r:id')]).filter(Boolean);
    if (/^https?:\/\//i.test(text) || (links.length && text.replace(/\s/g, '').length <= (links[0] || '').length + 5)) {
      const url = /^https?:\/\//i.test(text) ? text.split(/\s/)[0] : links[0];
      if (last) { if (!last.video) last.video = url; else last.notas = (last.notas ? last.notas + '\n' : '') + 'Otro vídeo: ' + url; }
      continue;
    }
    const txtSegs = segs.filter((s) => s.text.trim());
    if (txtSegs.length && txtSegs.every((s) => s.b) && !/^[-–•]/.test(text)) { cat = text.replace(/:$/, ''); last = null; continue; }
    if (/^[-–•]/.test(text)) {
      const body = text.replace(/^[-–•]\s*/, '');
      if (/^descans/i.test(body)) { if (last) last.descanso = body.replace(/^descansa\s+/i, '').replace(/\.$/, ''); continue; }
      const m = body.match(/^(.+?)(?:\.\s+|\.$|$)([\s\S]*)$/);
      const nombre = m[1].trim();
      let rest = (m[2] || '').trim();
      const under = segs.filter((s) => s.u).map((s) => s.text).join('').trim();
      let pres = fisParsePrescription(under);
      if (pres) rest = rest.replace(under.replace(/^[\s.]+/, ''), '').trim();
      else if (!under) {
        const first = rest.match(/^([^.]+)\.?\s*([\s\S]*)$/);
        if (first && (pres = fisParsePrescription(first[1]))) rest = first[2].trim();
      }
      rest = rest.replace(/^[\s.,;:]+/, '').replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').replace(/\.{2,}/g, '.').trim();
      last = { nombre, categoria: (() => { const c = fisCatForBlock(cat); return c === 'todas' ? cat : c; })(), series: '', reps: '', carga: '', ...(pres || {}), descanso: '', notas: rest, video: '', img: null };
      out.push(last);
    } else if (last) {
      last.notas = (last.notas ? last.notas + ' ' : '') + text; // texto suelto: sigue la explicación anterior
    }
  }
  // imágenes → mismo formato que las demás (reducidas)
  for (const x of out) {
    if (x.img) {
      const type = x.img.ext === 'png' ? 'image/png' : x.img.ext === 'gif' ? 'image/gif' : 'image/jpeg';
      try { x.imagen = await fisImageFromFile(new File([x.img.data], 'imagen.' + x.img.ext, { type })); } catch { x.imagen = null; }
    } else x.imagen = null;
    delete x.img;
  }
  return out;
}

async function fisImportWord(file) {
  let list;
  try { list = await fisParseDocx(file); } catch (err) { alert(err.message || 'No se ha podido leer el Word.'); return; }
  if (!list.length) { alert('No se han encontrado ejercicios. El formato esperado: el nombre del bloque en negrita y cada ejercicio en una línea que empieza por «-».'); return; }
  const lib = loadFisLib();
  const exists = (x) => lib.some((l) => fisNorm(l.nombre).trim() === fisNorm(x.nombre).trim());
  const dlg = $('dlgFisImport');
  const e = escapeHtml;
  $('fisImportTitle').textContent = `${list.length} ejercicio${list.length === 1 ? '' : 's'} en «${file.name}»`;
  $('fisImportList').innerHTML = list.map((x, i) => {
    const dup = exists(x);
    const pres = fisPrescription(x);
    return `<label class="fis-imp-row${dup ? ' dup' : ''}"><input type="checkbox" data-i="${i}"${dup ? '' : ' checked'}>
      ${x.imagen ? `<img src="${x.imagen.src}" alt="">` : '<span class="fis-lib-noimg">🏋️</span>'}
      <span class="fis-lib-main"><b>${e(x.nombre)}</b><small>${[x.categoria, pres, x.descanso ? 'descanso ' + x.descanso : '', x.video ? '🎬 vídeo' : '', dup ? '⚠ ya está en el libro' : ''].filter(Boolean).map(e).join(' · ')}</small>
      ${x.notas ? `<small class="fis-imp-notes">${e(x.notas.length > 140 ? x.notas.slice(0, 140) + '…' : x.notas)}</small>` : ''}</span></label>`;
  }).join('');
  const count = () => { const n = dlg.querySelectorAll('#fisImportList input:checked').length; $('fisImportOk').textContent = `Importar (${n})`; $('fisImportOk').disabled = !n; };
  dlg.querySelectorAll('#fisImportList input').forEach((c) => (c.onchange = count));
  count();
  $('fisImportCancel').onclick = () => dlg.close();
  $('fisImportOk').onclick = () => {
    const chosen = [...dlg.querySelectorAll('#fisImportList input:checked')].map((c) => list[+c.dataset.i]);
    let n = 0;
    for (const x of chosen) {
      const item = { id: uid(), creado: new Date().toISOString(), ...x };
      saveFisLib(item);
      if (!fisStored(item, KEY_FISICO_LIB)) { remove(KEY_FISICO_LIB, 'fisicoej', item.id); alert(FIS_NO_SPACE + `\n\nSe han importado ${n} de ${chosen.length}.`); break; }
      n++;
    }
    dlg.close();
    if (n) toast(`${n} ejercicio${n === 1 ? '' : 's'} añadido${n === 1 ? '' : 's'} al libro`);
    renderFisicoLib();
  };
  dlg.showModal();
}
