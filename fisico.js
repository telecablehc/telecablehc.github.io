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
const fisAllowed = () => typeof isTester === 'function' && isTester();
const loadFisico = () => load(KEY_FISICO, []);
const findFisico = (id) => loadFisico().find((p) => p.id === id) || null;
const saveFisico = (plan) => upsert(KEY_FISICO, 'fisico', plan);
const fisExercise = () => ({ id: uid(), nombre: '', series: '', reps: '', carga: '', descanso: '', notas: '', video: '' });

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
const fisBlock = (nombre) => ({ id: uid(), nombre, duracion: '', ejercicios: [fisExercise()] });
const fisCount = (p) => p.bloques.reduce((a, b) => a + b.ejercicios.filter((x) => x.nombre.trim()).length, 0);

function newFisico() {
  const plan = {
    id: uid(), titulo: 'Nuevo plan', fecha: today(), duracion: '', grupo: 'Todo el equipo', objetivo: '', material: '', notas: '',
    bloques: [fisBlock('Calentamiento'), fisBlock('Parte principal'), fisBlock('Vuelta a la calma')],
    creado: new Date().toISOString(),
  };
  saveFisico(plan);
  go('fisicoplan/' + plan.id);
}

// ---------- Lista ----------

function renderFisicoList() {
  const plans = loadFisico().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || '').localeCompare(a.creado || ''));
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
  $('fisList').replaceChildren(add, ...items, ...(plans.length ? [] : [hint]));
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
      <div class="fis-exs"></div>
      <button class="ghost small fis-add-ex">+ Ejercicio</button>`;
    const nm = sec.querySelector('.fis-block-name');
    nm.oninput = () => { b.nombre = nm.value; fisSaveSoon(plan); };
    const mn = sec.querySelector('.fis-block-min');
    mn.oninput = () => { b.duracion = mn.value; fisSaveSoon(plan); };
    sec.querySelector('[data-act="up"]').onclick = () => move(plan.bloques, bi, -1);
    sec.querySelector('[data-act="down"]').onclick = () => move(plan.bloques, bi, 1);
    sec.querySelector('[data-act="del"]').onclick = () => {
      if (b.ejercicios.some((x) => x.nombre.trim()) && !confirm(`¿Borrar el bloque «${b.nombre || 'sin nombre'}» y sus ejercicios?`)) return;
      plan.bloques.splice(bi, 1); redraw();
    };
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
          <button class="ghost small" data-act="up" title="Subir">↑</button>
          <button class="ghost small" data-act="down" title="Bajar">↓</button>
          <button class="ghost small danger" data-act="del" title="Borrar ejercicio">✕</button>
        </div>
        <div class="fis-ex-grid">
          ${FIS_COLS.slice(1, 5).map(([k, l]) => `<label>${l}<input data-x="${k}" value="${e(x[k] || '')}"></label>`).join('')}
        </div>
        <input data-x="notas" class="fis-ex-notes" placeholder="Observaciones (técnica, progresión, variantes…)" value="${e(x.notas || '')}">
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
      card.querySelectorAll('[data-x]').forEach((el) => {
        el.oninput = () => { x[el.dataset.x] = el.value; fisSaveSoon(plan); };
        el.onblur = () => { if (fisSaveTimer) fisSaveNow(plan); };
      });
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
  $('fisPrint').onclick = () => { fisSaveNow(plan); printHtml(`<div class="sum fis-print">${fisicoHtml(plan)}</div>`); };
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

const fisFileName = (plan, ext) => `preparacion-fisica-${plan.fecha || today()}-${(plan.titulo || 'plan').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'plan'}.${ext}`;
const fisMeta = (plan) => [['Fecha', fmtDate(plan.fecha)], ['Duración', plan.duracion ? plan.duracion + ' min' : ''], ['Grupo', plan.grupo],
  ['Objetivo', plan.objetivo], ['Material', plan.material]].filter(([, v]) => v && v !== '—');
const fisRows = (b) => b.ejercicios.filter((x) => FIS_COLS.some(([k]) => (x[k] || '').trim()) || fisVideoUrl(x.video));

// PDF (imprimir)
function fisicoHtml(plan) {
  const e = escapeHtml;
  let h = `<p class="meta">${e(TEAM)} · Preparación física</p><h3>${e(plan.titulo || 'Plan')}</h3>`;
  h += `<p>${fisMeta(plan).map(([k, v]) => `<b>${k}:</b> ${e(v)}`).join(' &nbsp;·&nbsp; ')}</p>`;
  plan.bloques.forEach((b) => {
    const rows = fisRows(b);
    if (!rows.length && !b.nombre) return;
    h += `<h4>${e(b.nombre || 'Bloque')}${b.duracion ? ` <small>(${e(b.duracion)} min)</small>` : ''}</h4>`;
    h += `<div class="tbl"><table><thead><tr><th>#</th>${FIS_COLS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${
      rows.length ? rows.map((x, i) => `<tr><td>${i + 1}</td>${FIS_COLS.map(([k]) => `<td>${e(x[k] || '')}${k === 'notas' && fisVideoUrl(x.video) ? `${x.notas ? '<br>' : ''}<a href="${e(fisVideoUrl(x.video))}" target="_blank" rel="noopener">▶ Ver vídeo</a>` : ''}</td>`).join('')}</tr>`).join('')
        : `<tr><td class="empty" colspan="${FIS_COLS.length + 1}">Sin ejercicios</td></tr>`}</tbody></table></div>`;
  });
  if (plan.notas) h += `<h4>Notas</h4><p class="notes">${e(plan.notas)}</p>`;
  return h;
}

// Word (.docx): documento sencillo (título, datos, una tabla por bloque y notas)
function fisicoDocx(plan) {
  const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const run = (text, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${o.sz || 20}"/></w:rPr>${
    String(text ?? '').split('\n').map((l, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t>`).join('')}</w:r>`;
  const para = (runs, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before || 0}" w:after="${o.after ?? 80}"/>${o.keep ? '<w:keepNext/>' : ''}</w:pPr>${runs}</w:p>`;
  const links = []; // enlaces a los vídeos (relaciones rId2, rId3…)
  const link = (url, text) => {
    links.push(url);
    return `<w:hyperlink r:id="rId${links.length + 1}"><w:r><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${x(text)}</w:t></w:r></w:hyperlink>`;
  };
  const cell = (text, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${
    para(run(text, { b: o.b, sz: 18 }), { after: 0 })}${o.video ? para(link(o.video, '▶ Ver vídeo'), { after: 0 }) : ''}</w:tc>`;
  const widths = [500, 3800, 1000, 2200, 2200, 1500, 3600]; // # + columnas (ancho útil de A4 horizontal)
  const border = (s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`;
  const table = (rows) => `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>
    <w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/></w:trPr>${['#', ...FIS_COLS.map(([, l]) => l)].map((l, i) => cell(l, widths[i], { b: true, fill: 'E6E6E6' })).join('')}</w:tr>
    ${rows.map((r, n) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${[String(n + 1), ...FIS_COLS.map(([k]) => r[k] || '')].map((t, i) => cell(t, widths[i], i === FIS_COLS.length ? { video: fisVideoUrl(r.video) } : {})).join('')}</w:tr>`).join('')}</w:tbl>`;

  let body = para(run(`${TEAM} · Preparación física`, { sz: 18, color: '666666' }));
  body += para(run(plan.titulo || 'Plan', { b: true, sz: 32 }), { after: 120 });
  fisMeta(plan).forEach(([k, v]) => (body += para(run(k + ': ', { b: true }) + run(v), { after: 20 })));
  plan.bloques.forEach((b) => {
    const rows = fisRows(b);
    if (!rows.length && !b.nombre) return;
    body += para(run(b.nombre || 'Bloque', { b: true, sz: 24, color: '1F4E99' }) + (b.duracion ? run(`  (${b.duracion} min)`, { sz: 20, color: '666666' }) : ''), { before: 240, keep: true });
    body += rows.length ? table(rows) : para(run('Sin ejercicios', { color: '888888' }));
  });
  if (plan.notas) {
    body += para(run('Notas', { b: true, sz: 24, color: '1F4E99' }), { before: 240, keep: true });
    body += para(run(plan.notas));
  }
  // A4 horizontal (las tablas tienen 7 columnas)
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}
<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.map((u, i) =>
    `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(u)}" TargetMode="External"/>`).join('')}</Relationships>`;
  const f = (name, text) => new File([text], name, { type: 'application/xml' });
  return makeZip([f('[Content_Types].xml', types), f('_rels/.rels', rels), f('word/document.xml', doc), f('word/_rels/document.xml.rels', docRels)])
    .then((blob) => new File([blob], fisFileName(plan, 'docx'), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
}
