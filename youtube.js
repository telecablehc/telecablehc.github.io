// AppHóquei — Vídeos de YouTube en el análisis de vídeo
// YtVideo envuelve el reproductor de YouTube (IFrame API) y se usa igual que un <video>:
// currentTime, duration, paused, play(), pause(), volume, muted, playbackRate y los eventos
// timeupdate, play, pause, seeked y loadedmetadata. Así las acciones, los clips, los dibujos y las
// leyendas de video.js funcionan sin distinguir de dónde viene el vídeo.
// Lo que no se puede: grabar (descargar) trozos, porque YouTube no da acceso a la imagen.
'use strict';

// Id del vídeo en un enlace de YouTube (watch, youtu.be, shorts, live, embed) o '' si no lo es
function youtubeId(link) {
  let t = String(link || '').trim();
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  let u;
  try { u = new URL(t); } catch { return ''; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/) || [])[1] || '';
  }
  return /^[\w-]{11}$/.test(id) ? id : '';
}

// Carga el programa de YouTube una sola vez (si falla, se puede reintentar)
let ytApi = null;
function loadYoutubeApi() {
  if (ytApi) return ytApi;
  ytApi = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const fail = () => { clearTimeout(timer); ytApi = null; s.remove(); reject(new Error('No se ha podido cargar YouTube. Comprueba que hay internet y que la red no lo bloquea.')); };
    const timer = setTimeout(fail, 15000);
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = fail;
    s.onload = () => window.YT.ready(() => { clearTimeout(timer); resolve(window.YT); });
    document.head.append(s);
  });
  return ytApi;
}

const ytErrorText = (code) => ({
  2: 'El enlace de YouTube no es correcto.',
  100: 'YouTube no encuentra el vídeo: se ha borrado o es privado. Tiene que ser «Público» u «Oculto».',
  101: 'YouTube no deja ver este vídeo en la app. Comprueba que el enlace es correcto, que el vídeo es «Público» u «Oculto» (no «Privado») y que su dueño tiene activado «Permitir inserción».',
  150: 'YouTube no deja ver este vídeo en la app. Comprueba que el enlace es correcto, que el vídeo es «Público» u «Oculto» (no «Privado») y que su dueño tiene activado «Permitir inserción».',
}[code] || `YouTube no puede reproducir este vídeo (error ${code}).`);

class YtVideo extends EventTarget {
  // host: elemento donde va el reproductor
  constructor(host) {
    super();
    this.host = host;
    this.id = '';
    this.onerror = null;   // (texto) => {}
    this.videoWidth = 1280; // YouTube no da el tamaño; el reproductor es siempre 16:9
    this.videoHeight = 720;
    this._vol = 1; this._muted = false; this._rate = 1;
    this._reset();
    setInterval(() => this._poll(), 100);
    // Al tocar el vídeo, el teclado se va a YouTube: se devuelve a la app (atajos de «Marcar acción»)
    window.addEventListener('blur', () => setTimeout(() => {
      const f = document.activeElement;
      if (f && f.tagName === 'IFRAME' && this.host.contains(f)) { f.blur(); window.focus(); }
    }, 200));
  }

  _reset() {
    this._p = null; this._ready = false; this._paused = true;
    this._target = null;     // momento al que se ha saltado, hasta que el reproductor llega
    this._holdPause = false; // hay que dejarlo parado en cuanto arranque
    this._begun = false;     // ya se ha reproducido algo (antes, YouTube no admite saltos)
    this._last = -1;
  }

  _emit(type) { this.dispatchEvent(new Event(type)); }
  _state() { return this._ready ? this._p.getPlayerState() : -1; }
  _started() { const s = this._state(); return s === 1 || s === 2 || s === 3 || s === 0; }

  async load(id) {
    if (this.id === id) return;
    this.destroy();
    this.id = id;
    const YT = await loadYoutubeApi();
    if (this.id !== id || this._p) return; // mientras cargaba se ha cambiado de vídeo
    const el = document.createElement('div');
    this.host.replaceChildren(el);
    const p = new YT.Player(el, {
      videoId: id, width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
      playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: () => {
          if (this._p !== p) return;
          this._ready = true;
          this._applySound();
          if (this._rate !== 1) p.setPlaybackRate(this._rate);
          if (!this._paused) this._start();
          else if (this._target != null) this.currentTime = this._target;
          this._emit('loadedmetadata');
        },
        onStateChange: (ev) => { if (this._p === p) this._onState(ev.data); },
        onError: (ev) => { if (this._p === p && this.onerror) this.onerror(ytErrorText(ev.data)); },
      },
    });
    this._p = p;
  }

  destroy() {
    clearTimeout(this._startTimer);
    clearTimeout(this._kickTimer);
    if (this._p) { try { this._p.destroy(); } catch {} }
    this.host.replaceChildren();
    this.id = '';
    this._reset();
  }

  _onState(s) {
    if (s === 1) {
      clearTimeout(this._startTimer);
      this._begun = true;
      if (this._holdPause) { this._p.pauseVideo(); return; }
      if (this._paused) { this._paused = false; this._emit('play'); } // se ha tocado el propio vídeo
    } else if (s === 2 || s === 0) {
      this._holdPause = false;
      if (s === 0) this._target = null;
      if (!this._paused) { this._paused = true; this._emit('pause'); }
    }
  }

  // Sin haber empezado, un salto rompe el reproductor: se carga directamente desde ese momento
  _kick() {
    clearTimeout(this._kickTimer);
    this._p.loadVideoById({ videoId: this.id, startSeconds: this._target });
  }

  _start() {
    if (!this._begun && this._target != null) this._kick();
    else this._p.playVideo();
    clearTimeout(this._startTimer);
    // algunos móviles no dejan empezar el vídeo desde un botón de la app
    this._startTimer = setTimeout(() => {
      if (this._paused || this._started()) return;
      this._paused = true;
      this._emit('pause');
      toast('Toca el vídeo de YouTube para empezar');
    }, 4000);
  }

  play() {
    this._holdPause = false;
    if (this._paused) { this._paused = false; this._emit('play'); }
    if (this._ready) this._start();
    return Promise.resolve();
  }

  pause() {
    clearTimeout(this._startTimer);
    if (this._paused) return;
    this._paused = true;
    if (this._ready) { this._holdPause = this._state() !== 2 && this._state() !== 0; this._p.pauseVideo(); }
    this._emit('pause');
  }

  get paused() { return this._paused; }
  get ended() { return this._state() === 0; }
  get readyState() { return this._ready ? 4 : 0; }
  get duration() { return this._ready ? this._p.getDuration() || 0 : 0; }
  get clientWidth() { return this.host.clientWidth; }
  get clientHeight() { return this.host.clientHeight; }

  get currentTime() {
    if (this._target != null) return this._target;
    return this._ready ? this._p.getCurrentTime() || 0 : 0;
  }
  set currentTime(t) {
    this._target = Math.max(0, t);
    this._targetAt = performance.now();
    this._seeking = true;
    if (!this._ready) return;
    if (this._begun) { this._p.seekTo(this._target, true); return; }
    // al cargar desde un momento, YouTube arranca solo: se deja parado en esa imagen si tiene que estarlo
    this._holdPause = this._paused;
    clearTimeout(this._kickTimer);
    this._kickTimer = setTimeout(() => this._kick(), 150); // (al arrastrar la barra llegan muchos saltos)
  }

  // YouTube no avisa del tiempo: se mira 10 veces por segundo
  _poll() {
    if (!this._ready) return;
    if (this._target != null) {
      const raw = this._p.getCurrentTime() || 0, d = raw - this._target;
      const since = performance.now() - this._targetAt;
      const near = since > 300 && d > -1.5 && d < 1.5;
      const late = since > 6000 && this._state() !== 3;
      const arrived = near || late;
      // se mantiene el momento pedido hasta que el vídeo lo pasa (YouTube puede caer un poco antes)
      if (arrived && !this._paused && (d >= 0 || late)) this._target = null;
      if (arrived && this._seeking) { this._seeking = false; this._emit('seeked'); this._emit('timeupdate'); }
    }
    const t = this.currentTime;
    if (!this._paused && t !== this._last) { this._last = t; this._emit('timeupdate'); }
  }

  _applySound() {
    if (!this._ready) return;
    this._p.setVolume(Math.round(this._vol * 100));
    if (this._muted) this._p.mute(); else this._p.unMute();
  }
  get volume() { return this._vol; }
  set volume(v) { this._vol = v; this._applySound(); }
  get muted() { return this._muted; }
  set muted(m) { this._muted = !!m; this._applySound(); }
  get playbackRate() { return this._rate; }
  set playbackRate(r) { this._rate = r; if (this._ready) this._p.setPlaybackRate(r); }
}
