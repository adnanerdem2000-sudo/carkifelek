/* =========================================================================
   OYUN SALONU — çekirdek (Vanilla JS, dış kütüphane yok)
     1-5  Yardımcılar, ortak bulmaca havuzu, ses, efektler
     6    Ayarlar          7  Küçük MQTT istemcisi (WebSocket)
     8    Ağ katmanı       9  Oyun kaydı ve oyun sözleşmesi
     10   Oda (yerel / online kurucu / katılımcı)
     11   Salon arayüzü    12 Menü bağlantıları ve açılış
   Oyunlar games/*.js dosyalarında CFX.registerGame ile eklenir.
   ========================================================================= */
(() => {
'use strict';

/* ------------------------------------------------------------------ 1 */
const TR = 'tr-TR';
const up = s => String(s).toLocaleUpperCase(TR);
const ALPHABET = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'.split('');
const EXTRA_KEYS = ['Q', 'W', 'X'];
const VOWELS = new Set(['A', 'E', 'I', 'İ', 'O', 'Ö', 'U', 'Ü']);
const THICK = new Set(['A', 'I', 'O', 'U']);
const ROUNDED = new Set(['O', 'Ö', 'U', 'Ü']);
const isLetter = c => ALPHABET.includes(c) || EXTRA_KEYS.includes(c);
const lettersOnly = s => [...up(s)].filter(isLetter).join('');
const wordsOf = s => up(s).split(/[^A-ZÇĞIİÖŞÜ]+/u).filter(Boolean);
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Number(n).toLocaleString(TR);
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* depolama kapalı olabilir */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* yok say */ } }
};

/* ------------------------------------------------------------------ 2 */
// İpucu metninin cevabı (veya kökünü) içerip içermediğini denetler. data/validate.js ile aynı kurallar.
const STOP = new Set(['BİR', 'İLE', 'GİBİ', 'DAHA', 'ÇOK', 'VAR', 'YOK', 'OLUR', 'OLMAZ', 'KADAR', 'İÇİN', 'HER', 'DEĞİL', 'AMA', 'SONRA', 'ÖNCE', 'KENDİ']);
function hintLeaks(answer, hint) {
  const Hw = wordsOf(hint), Hflat = lettersOnly(hint), A = lettersOnly(answer);
  if (A.length >= 3 && Hflat.includes(A)) return true;
  for (const w of wordsOf(answer)) {
    if (STOP.has(w)) continue;
    if (w.length >= 6 && Hflat.includes(w.slice(0, 6))) return true;
    if (w.length >= 4) { const stem = w.length >= 6 ? w.slice(0, Math.max(4, w.length - 3)) : w; if (Hw.some(h => h.includes(stem))) return true; }
    else if (w.length === 3 && Hw.includes(w)) return true;
  }
  return false;
}

const Pool = {
  list: [], byKey: new Map(), stats: { raw: 0, unique: 0, rejectedHints: 0, cats: 0 },
  load(raw) {
    this.stats.raw += raw.length;
    for (const r of raw) {
      if (!r || typeof r.a !== 'string' || !r.cat) continue;
      const a = up(r.a.trim()).replace(/\s+/g, ' ');
      const key = lettersOnly(a);
      if (key.length < 3 || this.byKey.has(key)) continue;          // tekilleştirme (Türkçe büyük harf + yalnızca harfler)
      if (![...a].every(c => isLetter(c) || " ,.'-!?".includes(c))) continue;
      const hints = {};
      for (const k of ['sub', 'mean', 'theme']) {
        const h = (r[k] || '').trim();
        if (h && !hintLeaks(a, h)) hints[k] = h; else if (h) this.stats.rejectedHints++;
      }
      const p = { id: r.id || 'x' + this.list.length, key, a, cat: r.cat, d: clamp(r.d | 0 || 2, 1, 4), hints,
        len: key.length, multi: wordsOf(a).length > 1, pattern: a.split(' ').map(w => lettersOnly(w).length).join('-') };
      this.list.push(p); this.byKey.set(key, p);
    }
    this.stats.unique = this.list.length;
    this.stats.cats = new Set(this.list.map(p => p.cat)).size;
  },
  async loadExtra() {
    // İsteğe bağlı genişletme: oyun bir sunucudan açılırsa yanındaki puzzles-extra.json okunur.
    if (location.protocol === 'file:') return 0;
    try { const r = await fetch('puzzles-extra.json', { cache: 'no-store' }); if (!r.ok) return 0; const j = await r.json(); const n = this.list.length; this.load(Array.isArray(j) ? j : []); return this.list.length - n; }
    catch { return 0; }
  }
};

const History = {
  K: 'cf.history.v1',
  data: {},
  load() { this.data = store.get(this.K, {}) || {}; },
  save() { store.set(this.K, this.data); },
  mark(p) { const e = this.data[p.key] || [0, 0]; this.data[p.key] = [Date.now(), e[1] + 1]; this.save(); },
  last(p) { return (this.data[p.key] || [0])[0]; },
  count(p) { return (this.data[p.key] || [0, 0])[1]; },
  seen() { return Object.keys(this.data).filter(k => Pool.byKey.has(k)).length; },
  reset() { this.data = {}; store.del(this.K); }
};

// Tekrarsız, kategori ve zorluk dengeli seçim
/* ------------------------------------------------------------------ 3 */
const Sound = {
  ctx: null, master: null, sfx: null, musicBus: null, enabled: true, musicOn: true, volume: .7,
  last: {}, active: 0, musicTimer: null, nextNote: 0, step: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6;
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.enabled ? 1 : 0;
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0;
      this.sfx.connect(this.master); this.musicBus.connect(this.master); this.master.connect(comp); comp.connect(this.ctx.destination);
      this.updateMusic();
    } catch { this.ctx = null; }
  },
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05); },
  setEnabled(on) { this.enabled = on; if (this.sfx) this.sfx.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, .03); this.updateMusic(); },
  ok(name, gap = 40) {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < gap) return false;   // üst üste binmeyi önle
    if (this.active > 28) return false;
    this.last[name] = now; return true;
  },
  tone(freq, dur, o = {}) {
    const c = this.ctx, t = c.currentTime + (o.when || 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    const peak = o.gain ?? .25;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + (o.attack || .008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.bus || this.sfx);
    this.active++; osc.onended = () => { this.active--; };
    osc.start(t); osc.stop(t + dur + .05);
  },
  noise(dur, o = {}) {
    const c = this.ctx, t = c.currentTime + (o.when || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, o.decayPow || 3);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.value = o.freq || 2400; f.Q.value = o.q || 2;
    const g = c.createGain(); g.gain.value = o.gain ?? .4;
    src.connect(f); f.connect(g); g.connect(o.bus || this.sfx);
    this.active++; src.onended = () => { this.active--; };
    src.start(t);
  },
  // Çark tıkırtısı: hız arttıkça hafif tiz, yavaşladıkça daha tok ve belirgin
  tick(speed = .5) {
    if (!this.ok('tick', 16)) return;
    const s = clamp(speed, 0, 1);
    this.noise(.03, { freq: 1800 + s * 1800, q: 4, gain: .55 - s * .2 });
    this.tone(900 + s * 500, .025, { type: 'square', gain: .05 });
  },
  stop() { if (!this.ok('stop', 200)) return; this.tone(660, .12, { type: 'triangle', gain: .3 }); this.tone(990, .25, { type: 'triangle', gain: .25, when: .09 }); },
  good() { if (!this.ok('good', 70)) return; this.tone(880, .12, { type: 'triangle', gain: .28 }); this.tone(1320, .18, { type: 'sine', gain: .2, when: .05 }); },
  bad() { if (!this.ok('bad', 300)) return; this.tone(220, .35, { type: 'sawtooth', gain: .12, slide: 140 }); this.tone(165, .4, { type: 'square', gain: .06, when: .05, slide: 110 }); },
  solve() { if (!this.ok('solve', 800)) return; [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, .22, { type: 'triangle', gain: .22, when: i * .1 })); },
  bankrupt() { if (!this.ok('bankrupt', 800)) return; this.tone(392, .5, { type: 'sawtooth', gain: .1, slide: 98 }); this.tone(311, .7, { type: 'triangle', gain: .14, when: .18, slide: 73 }); this.noise(.6, { filter: 'lowpass', freq: 300, gain: .25, when: .1, decayPow: 1.5 }); },
  buy() { if (!this.ok('buy', 250)) return; this.tone(1568, .08, { type: 'square', gain: .08 }); this.tone(2093, .2, { type: 'triangle', gain: .2, when: .07 }); this.noise(.12, { freq: 6000, q: .8, gain: .15, when: .05 }); },
  fanfare() { if (!this.ok('fanfare', 1500)) return; [[392, 0], [523, .14], [659, .28], [784, .42], [659, .62], [784, .76], [1047, .95]].forEach(([f, w]) => { this.tone(f, .3, { type: 'sawtooth', gain: .07, when: w }); this.tone(f * 2, .3, { type: 'triangle', gain: .1, when: w }); }); },
  whoosh() { if (!this.ok('whoosh', 300)) return; this.noise(.5, { filter: 'bandpass', freq: 900, q: .6, gain: .3, decayPow: 1 }); },
  special() { if (!this.ok('special', 300)) return; [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .16, { type: 'square', gain: .07, when: i * .06 })); },
  // Hafif stüdyo müziği: lookahead zamanlayıcıyla basit bas + arpej; final turunda hızlanır
  updateMusic() {
    if (!this.ctx) return;
    const want = this.enabled && this.musicOn;
    this.musicBus.gain.setTargetAtTime(want ? (G.spinning ? .05 : .14) : 0, this.ctx.currentTime, .3);
    if (want && !this.musicTimer) { this.nextNote = this.ctx.currentTime + .1; this.musicTimer = setInterval(() => this.schedule(), 40); }
    if (!want && this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  },
  schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const bpm = G.final ? 138 : 108, sp = 60 / bpm / 2;
    const prog = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]];
    while (this.nextNote < c.currentTime + .2) {
      const bar = Math.floor(this.step / 8) % 4, chord = prog[bar], s = this.step % 8;
      const hz = m => 440 * Math.pow(2, (m - 69) / 12);
      const when = this.nextNote - c.currentTime;
      if (s % 4 === 0) this.tone(hz(chord[0] - 12), sp * 1.8, { type: 'triangle', gain: .35, when, bus: this.musicBus });
      const arp = [1, 2, 3, 2, 1, 3, 2, 3][s];
      this.tone(hz(chord[arp] + 12), sp * .9, { type: G.final ? 'square' : 'sine', gain: G.final ? .06 : .12, when, bus: this.musicBus });
      if (G.final && s % 2 === 1) this.noise(.04, { freq: 7000, q: 1, gain: .1, when, bus: this.musicBus });
      this.nextNote += sp; this.step++;
    }
  }
};

/* ------------------------------------------------------------------ 5 */
const FX = {
  cv: null, ctx: null, parts: [], running: false,
  scale() { return { low: .3, normal: 1, high: 1.8 }[G.settings.anim] * (matchMedia('(prefers-reduced-motion: reduce)').matches ? .35 : 1); },
  resize() { if (!this.cv) return; const dpr = Math.min(2, window.devicePixelRatio || 1); this.cv.width = innerWidth * dpr; this.cv.height = innerHeight * dpr; this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); },
  confetti(n = 140) {
    const cols = ['#ff3fa4', '#ffe14a', '#19e3d0', '#2f7bff', '#8b3dff', '#ffb627', '#2bff88'];
    n = Math.round(n * this.scale());
    for (let i = 0; i < n; i++) this.parts.push({ x: innerWidth * rand(.1, .9), y: rand(-80, -10), vx: rand(-2.5, 2.5), vy: rand(2, 6), w: rand(6, 11), h: rand(10, 18), r: rand(0, 6), vr: rand(-.2, .2), c: pick(cols), life: rand(160, 260), type: 'c' });
    this.go();
  },
  burst(x, y, n = 40, gold = true) {
    n = Math.round(n * this.scale());
    for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), s = rand(2, 8); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, r: rand(2, 4.5), c: gold ? pick(['#ffe14a', '#ffb627', '#fff3b0']) : pick(['#19e3d0', '#ff3fa4']), life: rand(40, 80), type: 'g' }); }
    this.go();
  },
  go() { if (!this.running) { this.running = true; requestAnimationFrame(() => this.loop()); } },
  loop() {
    const ctx = this.ctx; ctx.clearRect(0, 0, innerWidth, innerHeight);
    this.parts = this.parts.filter(p => p.life-- > 0 && p.y < innerHeight + 40);
    for (const p of this.parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.type === 'c') { p.vy = Math.min(p.vy + .05, 5); p.vx *= .99; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1); ctx.restore(); }
      else { p.vy += .18; p.vx *= .97; ctx.globalAlpha = clamp(p.life / 50, 0, 1); ctx.shadowColor = p.c; ctx.shadowBlur = 10; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1; }
    }
    if (this.parts.length) requestAnimationFrame(() => this.loop()); else { this.running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
};
let bannerTimer = null;
function banner(text, cls = '') {
  const b = $('banner'); b.className = 'banner'; b.textContent = text; void b.offsetWidth;
  b.className = 'banner show ' + cls;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { b.className = 'banner'; }, 1800);
}
function flash(kind) { document.body.classList.remove('flash-good', 'flash-bad'); void document.body.offsetWidth; document.body.classList.add('flash-' + kind); setTimeout(() => document.body.classList.remove('flash-' + kind), 950); }
function centerOf(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }


/* ------------------------------------------------------------------ 6
   Ayarlar, ortak sabitler                                                  */
const COLORS = ['#19e3d0', '#ff3fa4', '#ffe14a', '#ff8a00', '#5aa2ff', '#2bd96b', '#b98bff', '#ff6b6b'];
const ROOM_MAX = 8;
const defaultSettings = { volume: 70, sound: true, music: true, anim: 'normal', rounds: 0, clueMode: 'auto' };
const G = { settings: Object.assign({}, defaultSettings, store.get('cf.settings.v1', {})), spinning: false, final: false };
const sess = {
  get(k) { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* yok say */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* yok say */ } }
};
const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const r = new Uint8Array(n); crypto.getRandomValues(r); r.forEach(x => { s += a[x % a.length]; }); return s; };
const cleanName = s => String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const initial = name => esc((name || '?').trim().charAt(0).toLocaleUpperCase(TR) || '?');
function show(id) { const e = $(id); if (e) e.hidden = false; }
function hide(id) { const e = $(id); if (e) e.hidden = true; }
let confirmResolve = null;
function confirmBox(title, text, yes = 'Onayla') {
  $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmYes').textContent = yes; show('confirm'); $('confirmYes').focus();
  return new Promise(r => { confirmResolve = r; });
}
function closeConfirm(v) { hide('confirm'); if (confirmResolve) { const r = confirmResolve; confirmResolve = null; r(v); } }

/* ------------------------------------------------------------------ 7
   Küçük MQTT 3.1.1 istemcisi (WebSocket üzerinden, dış kütüphane yok)      */
const te = new TextEncoder(), td = new TextDecoder();
const cat8 = arr => { let n = 0; arr.forEach(a => { n += a.length; }); const o = new Uint8Array(n); let k = 0; arr.forEach(a => { o.set(a, k); k += a.length; }); return o; };
const mqStr = s => { const b = te.encode(s); const o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
const u16 = n => Uint8Array.from([n >> 8, n & 255]);
const mqLen = n => { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return Uint8Array.from(out); };
const mqPacket = (h, parts) => { const body = cat8(parts); return cat8([Uint8Array.from([h]), mqLen(body.length), body]); };

class MiniMQTT {
  constructor(url) { this.url = url; this.ws = null; this.buf = new Uint8Array(0); this.pid = 0; this.h = {}; this.connected = false; this.userClosed = false; this.cid = 'cf' + rid(14); this.pingT = null; this._connack = null; }
  on(ev, fn) { this.h[ev] = fn; }
  fire(ev, ...a) { const f = this.h[ev]; if (f) { try { f(...a); } catch (e) { console.error(e); } } }
  connect(timeout = 7000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (err) => { if (settled) return; settled = true; clearTimeout(timer); if (err) { try { this.ws && this.ws.close(); } catch { /* */ } reject(err); } else { this.connected = true; this.startPing(); resolve(this); } };
      const timer = setTimeout(() => done(new Error('zaman aşımı')), timeout);
      let ws;
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { done(e); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws; this.buf = new Uint8Array(0);
      this._connack = ok => done(ok ? null : new Error('sunucu reddetti'));
      ws.onopen = () => { try { ws.send(mqPacket(0x10, [mqStr('MQTT'), Uint8Array.from([4, 0x02, 0, 60]), mqStr(this.cid)])); } catch (e) { done(e); } };
      ws.onmessage = e => { if (e.data instanceof ArrayBuffer) this.onData(new Uint8Array(e.data)); };
      ws.onerror = () => done(new Error('bağlantı hatası'));
      ws.onclose = () => { const was = this.connected; this.connected = false; this.stopPing(); if (!settled) done(new Error('bağlantı kapandı')); else if (was && !this.userClosed) this.fire('lost'); };
    });
  }
  raw(bytes) { if (this.ws && this.ws.readyState === 1) { this.ws.send(bytes); return true; } return false; }
  nextId() { this.pid = this.pid % 65535 + 1; return this.pid; }
  subscribe(topic, qos = 1) { return this.raw(mqPacket(0x82, [u16(this.nextId()), mqStr(topic), Uint8Array.from([qos])])); }
  publish(topic, text, { qos = 1, retain = false } = {}) {
    const parts = [mqStr(topic)]; if (qos > 0) parts.push(u16(this.nextId())); parts.push(te.encode(text));
    return this.raw(mqPacket(0x30 | (qos << 1) | (retain ? 1 : 0), parts));
  }
  startPing() { this.stopPing(); this.pingT = setInterval(() => this.raw(Uint8Array.from([0xC0, 0])), 25000); }
  stopPing() { if (this.pingT) clearInterval(this.pingT); this.pingT = null; }
  close() { this.userClosed = true; this.stopPing(); try { this.raw(Uint8Array.from([0xE0, 0])); this.ws && this.ws.close(); } catch { /* */ } this.connected = false; }
  onData(chunk) {
    this.buf = this.buf.length ? cat8([this.buf, chunk]) : chunk;
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      let mult = 1, len = 0, i = 1, byte;
      do { if (i >= b.length) return; byte = b[i++]; len += (byte & 127) * mult; mult *= 128; if (i > 5) { this.buf = new Uint8Array(0); return; } } while (byte & 128);
      if (b.length < i + len) return;
      const head = b[0], body = b.subarray(i, i + len);
      this.buf = b.slice(i + len);
      this.handle(head >> 4, head & 15, body);
    }
  }
  handle(type, flags, body) {
    if (type === 2) { if (this._connack) this._connack(body[1] === 0); return; }
    if (type === 3) {
      const qos = (flags >> 1) & 3, tl = (body[0] << 8) | body[1];
      const topic = td.decode(body.subarray(2, 2 + tl));
      let p = 2 + tl, id = 0;
      if (qos > 0) { id = (body[p] << 8) | body[p + 1]; p += 2; }
      if (qos === 1) this.raw(cat8([Uint8Array.from([0x40, 2]), u16(id)]));
      if (qos === 2) this.raw(cat8([Uint8Array.from([0x50, 2]), u16(id)]));
      this.fire('message', topic, td.decode(body.subarray(p)));
      return;
    }
    if (type === 6) { const id = (body[0] << 8) | body[1]; this.raw(cat8([Uint8Array.from([0x70, 2]), u16(id)])); }
    // PUBACK(4), PUBREC(5), SUBACK(9), UNSUBACK(11), PINGRESP(13): işlem gerekmez
  }
}

/* ------------------------------------------------------------------ 8
   Ağ katmanı: oda kur, katıl, mesaj yönlendirme, yeniden bağlanma          */
// Sıra önemli: oda kurucusu önce ilkine bağlanır. broker.emqx.io kalıcı (retained) mesajları artık teslim etmediği için sona alındı;
// yine de katılımcı 'probe' gönderip kurucudan canlı oda bilgisi istediği için her üç aracıda da oda bulunabilir.
const DEFAULT_BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const NS = 'carkifelek-studyo/v1/';
const CODE_ABC = 'ABCDEFGHJKLMNPRSTUVYZ23456789';
const Net = {
  role: 'local', mq: null, code: null, idx: 0, base: '', hostId: null, status: 'off', topics: [], infoWait: null, reconnecting: false,
  myId: (() => { let id = sess.get('cf.cid'); if (!id) { id = rid(10); sess.set('cf.cid', id); } return id; })(),
  brokers() { let q = null; try { q = new URLSearchParams(location.search).get('broker'); } catch { /* */ } return q ? [q] : DEFAULT_BROKERS; },
  genCode() { let s = ''; const r = new Uint8Array(5); crypto.getRandomValues(r); r.forEach(x => { s += CODE_ABC[x % CODE_ABC.length]; }); return s; },
  normCode(s) { return String(s || '').toLocaleUpperCase('en-US').replace(/[^A-Z0-9]/g, '').slice(0, 5); },
  setStatus(s) { this.status = s; UI.netStatus(s); },
  stats: { rx: 0, tx: 0 },
  async connectAny(order, probe) {
    const list = this.brokers();
    for (const i of order.filter(i => i < list.length)) {
      let mq;
      try { mq = new MiniMQTT(list[i]); await mq.connect(7000); }
      catch (e) { console.warn('Aracı başarısız', list[i], e.message); continue; }
      if (!probe || await probe(mq, i)) return { mq, i };
      mq.close();
    }
    return null;
  },
  wire(mq) {
    this.mq = mq;
    mq.on('message', (t, p) => this.onMessage(t, p));
    mq.on('lost', () => this.reconnect());
  },
  sub(topic) { if (!this.topics.includes(topic)) this.topics.push(topic); this.mq && this.mq.subscribe(topic, 1); },
  async host(code) {
    this.code = code || this.genCode(); this.base = NS + this.code + '/';
    const order = [0, 1, 2].map((_, k) => (k + (this.idx || 0)) % 3);
    const r = await this.connectAny(order);
    if (!r) throw new Error('Oyun sunucusuna bağlanılamadı. İnternet bağlantını kontrol et.');
    this.idx = r.i; this.role = 'host'; this.topics = []; this.wire(r.mq);
    this.sub(this.base + 'h'); this.sub(this.base + 'f');
    this.setStatus('ok');
  },
  async join(code, hint = 0) {
    this.code = code; this.base = NS + code + '/';
    const n = this.brokers().length, order = Array.from({ length: n }, (_, k) => (k + hint) % n);
    const r = await this.connectAny(order, (mq, i) => new Promise(res => {
      const t = setTimeout(() => res(false), 4000);
      mq.on('message', (topic, payload) => {
        if (topic !== this.base + 'i' || !payload) return;
        try { const info = JSON.parse(payload); if (info && info.host) { clearTimeout(t); this.hostId = info.host; res(true); } } catch { /* */ }
      });
      mq.subscribe(this.base + 'i', 1);
      // Aracı kalıcı mesajı vermezse kurucudan oda bilgisini canlı iste
      const ask = () => mq.publish(this.base + 'h', JSON.stringify({ t: 'probe', id: this.myId }));
      setTimeout(ask, 300); setTimeout(ask, 1500); setTimeout(ask, 3000);
    }));
    if (!r) throw new Error(`"${code}" kodlu oda bulunamadı. Kodu kontrol et ya da kurucudan yeni link iste.`);
    this.idx = r.i; this.role = 'client'; this.topics = [this.base + 'i']; this.wire(r.mq);
    this.sub(this.base + 'c/' + this.myId); this.sub(this.base + 'f');
    this.setStatus('ok');
  },
  async reconnect() {
    if (this.reconnecting || this.role === 'local') return;
    this.reconnecting = true; this.setStatus('wait');
    for (let k = 0; this.role !== 'local'; k++) {
      try {
        const mq = new MiniMQTT(this.brokers()[this.idx]); await mq.connect(7000);
        if (this.role === 'local') { mq.close(); break; }
        this.wire(mq); this.topics.forEach(t => mq.subscribe(t, 1));
        this.setStatus('ok'); this.reconnecting = false;
        Room.onReconnect();
        return;
      } catch { await sleep(Math.min(8000, 1200 + k * 1500)); }
    }
    this.reconnecting = false;
  },
  onMessage(topic, payload) {
    this.stats.rx++;
    if (topic === this.base + 'i') { if (this.role === 'client' && payload === '') Room.clientMsg({ t: 'closed' }); return; }
    let m; try { m = JSON.parse(payload); } catch { return; }
    if (topic === this.base + 'f') { Room.fastMsg(m); return; }
    if (topic === this.base + 'h' && this.role === 'host') Room.hostMsg(m);
    else if (topic === this.base + 'c/' + this.myId && this.role === 'client') Room.clientMsg(m);
  },
  sendTo(id, obj) { this.stats.tx++; if (this.mq) this.mq.publish(this.base + 'c/' + id, JSON.stringify(obj)); },
  sendToHost(obj) { this.stats.tx++; if (this.mq) this.mq.publish(this.base + 'h', JSON.stringify(obj)); },
  publishFast(obj) { if (this.mq) this.mq.publish(this.base + 'f', JSON.stringify(obj), { qos: 0 }); },
  publishInfo(obj) { if (this.mq) this.mq.publish(this.base + 'i', obj ? JSON.stringify(obj) : '', { qos: 1, retain: true }); },
  leave() {
    const mq = this.mq;
    if (mq) { try { if (this.role === 'host') { this.publishInfo(null); Room.broadcast({ t: 'closed' }); } else if (this.role === 'client') this.sendToHost({ t: 'bye', id: this.myId }); } catch { /* */ } setTimeout(() => mq.close(), 250); }
    this.mq = null; this.role = 'local'; this.code = null; this.topics = []; this.setStatus('off');
  },
  shareLink() {
    const base = location.href.split('#')[0].split('?')[0];
    let extra = ''; try { const b = new URLSearchParams(location.search).get('broker'); if (b) extra = '&broker=' + encodeURIComponent(b); } catch { /* */ }
    return `${base}?oda=${this.code}${this.idx ? '&s=' + this.idx : ''}${extra}`;
  }
};

/* ------------------------------------------------------------------ 9
   Oyun kaydı
   Her oyun CFX.registerGame(def) ile eklenir. Sözleşme:
     id, name, icon, color, tagline, rules (kısa kural metni), min, max
     hotseat: true  → tek cihazda herkes sırayla aynı ekrandan oynar (görüntü 'all')
     bot: true      → tek cihazda bilgisayar rakip eklenebilir (botAct gerekli)
     localMin       → tek cihaz için en az insan sayısı (varsayılan min)
     options: [{ key, label, choices: [{ v, label }], def }]
     screen: 'app'  → kendi tam ekranını (#app) kullanır; yoksa #gameRoot içine çizer
   Oyunu yöneten cihazda (yerel ya da oda kurucusu):
     setup(players, opts, ctx) → state      (state JSON'a çevrilebilir olmalı; değilse serialize/deserialize)
     action(state, pi, a, ctx)               hamleyi doğrula, uygula, ctx.emit / ctx.sync
     view(state, viewer)                     viewer: oyuncu sırası | 'all' | -1 (izleyici); gizli bilgi verme
     turnOf(state) → pi | null               sıradaki oyuncu (bot ve bağlantısı kopan oyuncu için)
     botAct(state, pi, ctx)                  bilgisayarın hamlesi
     skipTurn(state, pi, ctx)                bağlantısı kopan oyuncunun sırasını geç
     onPresence(state, pi, online, ctx), resume(state, ctx), serialize(state), deserialize(obj)
   Her cihazda (çizim):
     mount(root, ui), render(view, ui), onEvent(ev, ui), unmount(), log(text, cls)
   ctx: { players, mode, hostPi, emit(ev, log, cls), sync(), later(ms, fn), end(result), isOnline(pi) }
   result: { title?, ranking: [{ pi, score?, label? }] (sıralı), note? }                         */
const Games = { list: [], byId: {} };
function registerGame(def) {
  if (!def || !def.id || Games.byId[def.id]) return;
  def.localMin = def.localMin || def.min;
  Games.list.push(def); Games.byId[def.id] = def;
}

/* ------------------------------------------------------------------ 10
   Oda: yerel ya da online; oyunu yöneten taraf + katılımcı tarafı          */
const Room = {
  mode: 'none',            // none | local | host | client
  members: [],             // kurucu: [{ cid, name, seat, lastSeen, online }]
  gameId: store.get('cf.lastGame', 'carkifelek'), opts: {},
  game: null,              // kurucu: { def, players, state, token, evSeq, result, botPending }
  viewSeq: 0, timers: new Set(), tickT: null, hbT: null, syncQ: false,
  // katılımcı tarafı
  rm: null, g: null, lastSeq: 0, lastEv: 0, lastMsg: 0, pingT: null, dogT: null, name: '',

  isRunner() { return this.mode === 'local' || this.mode === 'host'; },
  def() { return this.game ? this.game.def : null; },
  hostSeat() { return this.mode === 'local' ? 0 : (this.game ? this.game.players.findIndex(p => p.cid === Net.myId) : -1); },
  localViewer() {
    const d = this.def(); if (!d) return -1;
    if (this.mode === 'local') return d.hotseat ? 'all' : this.game.players.findIndex(p => !p.isBot);
    return this.hostSeat();
  },
  ctx() {
    const R = this, g = this.game;
    return {
      players: g.players, mode: this.mode === 'local' ? 'local' : 'online', hostPi: this.hostSeat(),
      emit: (ev, log, cls) => R.emit(ev, log, cls),
      sync: () => R.sync(),
      later: (ms, fn) => R.later(ms, fn),
      end: result => R.end(result),
      isOnline: pi => !!(g.players[pi] && (g.players[pi].isBot || g.players[pi].online))
    };
  },
  later(ms, fn) {
    const tok = this.game && this.game.token;
    const id = setTimeout(() => { this.timers.delete(id); if (this.game && this.game.token === tok) { try { fn(); } catch (e) { console.error(e); } } }, ms);
    this.timers.add(id);
  },
  clearTimers() { this.timers.forEach(clearTimeout); this.timers.clear(); },

  /* ---------- oyunu başlatma ---------- */
  startLocal(gameId, humans, bots, opts) {
    this.leave(true);
    this.mode = 'local';
    const players = humans.map((n, i) => ({ name: cleanName(n) || `Oyuncu ${i + 1}`, isBot: false }))
      .concat(Array.from({ length: bots }, (_, k) => ({ name: bots > 1 ? `Bilgisayar ${k + 1}` : 'Bilgisayar', isBot: true })));
    this.launch(gameId, players, opts);
  },
  launch(gameId, players, opts) {
    const def = Games.byId[gameId]; if (!def) return;
    this.clearTimers();
    players.forEach((p, i) => { p.color = COLORS[i % COLORS.length]; p.online = true; p.lastSeen = Date.now(); p.offSince = 0; });
    this.gameId = gameId; this.opts = Object.assign({}, opts);
    store.set('cf.lastGame', gameId);
    this.game = { def, players, state: null, token: rid(8), evSeq: 0, result: null, botPending: false };
    this.viewSeq += 1;
    UI.enterGame(def, this.game.token);
    try { this.game.state = def.setup(players, this.opts, this.ctx()); } catch (e) { console.error(e); }
    this.broadcastRoom();
    this.sync();
  },
  again() { if (!this.isRunner() || !this.game) return; const players = this.game.players.map(p => ({ name: p.name, cid: p.cid, isBot: p.isBot })); this.launch(this.gameId, players, this.opts); },
  toLobby() {
    if (!this.isRunner()) return;
    this.clearTimers(); this.game = null;
    if (this.mode === 'local') { this.mode = 'none'; UI.exitGame(); UI.showMenu('local'); return; }
    UI.exitGame(); this.broadcastRoom(); this.persist();
  },

  /* ---------- oyun sırasında ---------- */
  act(pi, a) {
    const g = this.game; if (!g || !a || typeof a.t !== 'string') return;
    if (g.result) return;
    if (pi == null || pi < 0 || pi >= g.players.length) return;
    try { g.def.action(g.state, pi, a, this.ctx()); } catch (e) { console.error('Hamle hatası', e); }
  },
  emit(ev, log, cls) {
    const g = this.game; if (!g) return;
    if (log) ev.log = log; if (cls) ev.cls = cls;
    ev.n = ++g.evSeq; ev.g = g.token;
    UI.gameEvent(ev);
    if (this.mode === 'host') this.broadcast({ t: 'ev', e: ev });
  },
  sync() { if (this.syncQ) return; this.syncQ = true; queueMicrotask(() => { this.syncQ = false; this.doSync(); }); },
  viewFor(viewer) {
    const g = this.game;
    let v = null; try { v = g.def.view(g.state, viewer); } catch (e) { console.error('Görüntü hatası', e); }
    return { gid: g.def.id, g: g.token, seq: ++this.viewSeq, me: viewer, ht: Date.now(), v };
  },
  doSync() {
    const g = this.game; if (!g || !g.state) return;
    UI.gameView(this.viewFor(this.localViewer()));
    if (this.mode === 'host') {
      this.members.forEach((m, i) => {
        if (i === 0) return;
        const seat = g.players.findIndex(p => p.cid === m.cid);
        Net.sendTo(m.cid, { t: 'view', v: this.viewFor(seat) });
      });
      this.persist();
    }
    this.checkBot();
  },
  checkBot() {
    const g = this.game; if (!g || g.result || !g.def.turnOf || !g.def.botAct || g.botPending) return;
    const pi = g.def.turnOf(g.state);
    if (pi == null || !g.players[pi] || !g.players[pi].isBot) return;
    g.botPending = true;
    this.later(g.def.botDelay || 900, () => { g.botPending = false; try { g.def.botAct(g.state, pi, this.ctx()); } catch (e) { console.error('Bot hatası', e); } });
  },
  end(result) {
    const g = this.game; if (!g || g.result) return;
    const ranking = (result && result.ranking || []).map(r => ({ pi: r.pi, name: g.players[r.pi] ? g.players[r.pi].name : '?', color: g.players[r.pi] ? g.players[r.pi].color : '#fff', score: r.score, label: r.label }));
    g.result = { title: result && result.title || '', note: result && result.note || '', ranking };
    this.sync();
    this.broadcastRoom();
  },

  /* ---------- oda (online kurucu) ---------- */
  async host(name) {
    this.leave(true);
    await Net.host();
    this.mode = 'host';
    this.members = [{ cid: Net.myId, name, seat: true, lastSeen: Date.now(), online: true }];
    this.game = null;
    this.publishInfo();
    this.startTimers();
    this.broadcastRoom();
  },
  publishInfo() { Net.publishInfo({ host: Net.myId, code: Net.code, ts: Date.now() }); },
  startTimers() {
    clearInterval(this.tickT); clearInterval(this.hbT);
    this.tickT = setInterval(() => this.tick(), 2000);
    this.hbT = setInterval(() => this.broadcast({ t: 'hb' }), 5000);
  },
  broadcast(m) { this.members.forEach((x, i) => { if (i > 0) Net.sendTo(x.cid, m); }); },
  roomFor(i) {
    const g = this.game;
    return { t: 'room', code: Net.code, s: Net.idx, you: i, gameId: this.gameId, opts: this.opts,
      members: this.members.map(m => ({ name: m.name, online: m.online, seat: m.seat })),
      active: g ? { gameId: g.def.id, token: g.token, players: g.players.map(p => ({ name: p.name, color: p.color })) } : null,
      result: g ? g.result : null };
  },
  broadcastRoom() {
    if (this.mode === 'local') { UI.onRoom({ t: 'room', you: 0, local: true, gameId: this.gameId, opts: this.opts, members: [], active: this.game ? { gameId: this.game.def.id, token: this.game.token, players: this.game.players } : null, result: this.game ? this.game.result : null }); return; }
    if (this.mode !== 'host') return;
    UI.onRoom(this.roomFor(0));
    this.members.forEach((m, i) => { if (i > 0) Net.sendTo(m.cid, this.roomFor(i)); });
    this.persist();
  },
  setGame(id) { if (this.mode !== 'host' || this.game || !Games.byId[id]) return; this.gameId = id; this.opts = {}; store.set('cf.lastGame', id); this.broadcastRoom(); },
  setOpt(k, v) { if (this.mode !== 'host' || this.game) return; this.opts[k] = v; this.broadcastRoom(); },
  toggleSeat(i) { if (this.mode !== 'host' || this.game || !this.members[i]) return; this.members[i].seat = !this.members[i].seat; this.broadcastRoom(); },
  seated() { return this.members.filter(m => m.seat && m.online); },
  startOnline() {
    if (this.mode !== 'host' || this.game) return;
    const def = Games.byId[this.gameId]; if (!def) return;
    const seated = this.seated().slice(0, def.max);
    if (seated.length < def.min) return;
    this.launch(def.id, seated.map(m => ({ name: m.name, cid: m.cid, isBot: false })), this.opts);
  },
  hostMsg(m) {
    if (!m || typeof m.id !== 'string' || m.id === Net.myId) return;
    const now = Date.now();
    if (m.t === 'probe') { if (now - (this.probeAt || 0) > 250) { this.probeAt = now; this.publishInfo(); } return; }
    let k = this.members.findIndex(x => x.cid === m.id);
    if (m.t === 'hello') {
      const name = cleanName(m.name) || 'Misafir';
      if (k < 0) {
        if (this.members.length >= ROOM_MAX) { Net.sendTo(m.id, { t: 'full' }); return; }
        this.members.push({ cid: m.id, name, seat: true, lastSeen: now, online: true });
        k = this.members.length - 1;
        UI.toast(`${name} odaya katıldı`);
      } else { Object.assign(this.members[k], { name: this.game ? this.members[k].name : name, lastSeen: now }); }
      this.presence(k, true);
      Net.sendTo(m.id, this.roomFor(k));
      if (this.game) { const seat = this.game.players.findIndex(p => p.cid === m.id); Net.sendTo(m.id, { t: 'view', v: this.viewFor(seat) }); }
      this.broadcastRoom();
      return;
    }
    if (k < 0) return;
    if (m.t === 'bye') {
      if (!this.game) { this.members.splice(k, 1); this.broadcastRoom(); }
      else { this.members[k].lastSeen = 0; this.tick(); }
      return;
    }
    this.members[k].lastSeen = now;
    if (!this.members[k].online) this.presence(k, true);
    if (m.t === 'resync') {                       // katılımcı bir olayı kaçırdı: yalnızca ona güncel görünümü gönder
      const mem = this.members[k];
      if (this.game && now - (mem.resyncAt || 0) > 700) { mem.resyncAt = now; const seat = this.game.players.findIndex(p => p.cid === m.id); Net.sendTo(m.id, { t: 'view', v: this.viewFor(seat) }); }
      return;
    }
    if (m.t === 'act' && m.a && this.game) {
      const seat = this.game.players.findIndex(p => p.cid === m.id);
      if (seat >= 0) this.act(seat, m.a);
    }
  },
  presence(k, on) {
    const mem = this.members[k]; if (!mem) return;
    const changed = mem.online !== on; mem.online = on;
    const g = this.game; if (!g) { if (changed) this.broadcastRoom(); return; }
    const seat = g.players.findIndex(p => p.cid === mem.cid);
    if (seat >= 0) {
      const p = g.players[seat];
      if (p.online !== on) {
        p.online = on; p.offSince = on ? 0 : Date.now();
        this.emit({ t: '__presence', pi: seat, on }, on ? `${p.name} yeniden bağlandı.` : `${p.name} bağlantısı koptu.`, on ? 'good' : 'bad');
        if (g.def.onPresence) { try { g.def.onPresence(g.state, seat, on, this.ctx()); } catch (e) { console.error(e); } }
        this.sync();
      }
    }
    if (changed) this.broadcastRoom();
  },
  tick() {
    if (this.mode !== 'host') return;
    const now = Date.now();
    this.members.forEach((m, i) => { if (i > 0) { const on = now - m.lastSeen < 12000; if (on !== m.online) this.presence(i, on); } });
    if (!this.game) {
      const before = this.members.length;
      this.members = this.members.filter((m, i) => i === 0 || now - m.lastSeen < 25000);
      if (before !== this.members.length) this.broadcastRoom();
      return;
    }
    const g = this.game;
    if (g.result || !g.def.turnOf || !g.def.skipTurn) return;
    const pi = g.def.turnOf(g.state), p = pi == null ? null : g.players[pi];
    if (p && !p.isBot && !p.online && now - p.offSince > 9000 && g.players.some(x => x.online && !x.isBot)) {
      this.emit({ t: '__skip', pi }, `${p.name} bağlı olmadığı için sıra geçti.`, 'bad');
      try { g.def.skipTurn(g.state, pi, this.ctx()); } catch (e) { console.error(e); }
      p.offSince = now;
      this.sync();
    }
  },
  onReconnect() {
    if (this.mode === 'host') { this.publishInfo(); this.broadcastRoom(); if (this.game) this.sync(); }
    else if (this.mode === 'client') this.hello();
  },
  persist() {
    if (this.mode !== 'host') return;
    try {
      const g = this.game;
      sess.set('cf.room', { code: Net.code, idx: Net.idx, ts: Date.now(), members: this.members, gameId: this.gameId, opts: this.opts, viewSeq: this.viewSeq,
        game: g ? { id: g.def.id, players: g.players, token: g.token, evSeq: g.evSeq, result: g.result, state: g.def.serialize ? g.def.serialize(g.state) : g.state } : null });
    } catch (e) { console.warn('Yedek yazılamadı', e); }
  },
  async restore(snap) {
    Net.idx = snap.idx || 0;
    await Net.host(snap.code);
    this.mode = 'host';
    this.members = snap.members; this.gameId = snap.gameId; this.opts = snap.opts || {}; this.viewSeq = (snap.viewSeq || 0) + 1000;
    const now = Date.now(); this.members.forEach((m, i) => { m.lastSeen = now; if (i === 0) m.online = true; });
    if (snap.game && Games.byId[snap.game.id]) {
      const def = Games.byId[snap.game.id], sg = snap.game;
      this.game = { def, players: sg.players, token: sg.token, evSeq: sg.evSeq, result: sg.result, botPending: false,
        state: def.deserialize ? def.deserialize(sg.state) : sg.state };
      this.game.players.forEach(p => { p.lastSeen = now; });
      UI.enterGame(def, this.game.token);
      if (def.resume) { try { def.resume(this.game.state, this.ctx()); } catch (e) { console.error(e); } }
    }
    this.publishInfo(); this.startTimers(); this.broadcastRoom();
    if (this.game) { this.emit({ t: '__presence' }, 'Oda kurucusu yeniden bağlandı.', 'gold'); this.sync(); }
  },

  /* ---------- hızlı kanal (gerçek zamanlı oyunlar: konum vb.) ---------- */
  fastMsg(m) {
    if (!m || m.id === Net.myId || !UI.def || !UI.def.onFast) return;
    if (this.game && m.g !== this.game.token && this.mode === 'host') return;
    if (this.mode === 'client' && m.g !== this.g) return;
    try { UI.def.onFast(m, UI.uiApi); } catch (e) { console.error(e); }
  },
  fast(obj) {
    if (this.mode !== 'host' && this.mode !== 'client') return;
    const g = this.mode === 'host' ? (this.game && this.game.token) : this.g;
    Net.publishFast(Object.assign({}, obj, { id: Net.myId, g, seat: UI.me }));   // ayrılmış alanlar oyunun alanlarıyla ezilmesin
  },

  /* ---------- katılımcı ---------- */
  async join(code, name, hint) {
    this.leave(true);
    this.name = name; this.g = null; this.lastSeq = 0; this.lastEv = 0;
    await Net.join(code, hint || 0);
    this.mode = 'client';
    this.lastMsg = Date.now();
    this.hello();
    clearInterval(this.pingT); clearInterval(this.dogT);
    this.pingT = setInterval(() => Net.sendToHost({ t: 'ping', id: Net.myId }), 4000);
    this.dogT = setInterval(() => { if (this.mode === 'client' && Date.now() - this.lastMsg > 15000 && Net.status === 'ok') UI.netToast('Oda kurucusuna ulaşılamıyor. Bekleniyor…'); }, 3000);
    sess.set('cf.client', { code, name, s: Net.idx, ts: Date.now() });
  },
  hello() { Net.sendToHost({ t: 'hello', id: Net.myId, name: this.name }); },
  send(a) {
    Sound.init();
    if (this.mode === 'client') { Net.sendToHost({ t: 'act', id: Net.myId, a }); return; }
    if (!this.isRunner() || !this.game) return;
    let pi;
    if (this.mode === 'local') {
      const v = this.localViewer();
      pi = v === 'all' ? (a.as != null ? a.as : ((this.game.def.turnOf && this.game.def.turnOf(this.game.state)) ?? 0)) : v;
      if (this.game.players[pi] && this.game.players[pi].isBot) return;   // bilgisayarın sırasında insan oynayamaz
    } else pi = this.hostSeat();
    this.act(pi, a);
  },
  clientMsg(m) {
    this.lastMsg = Date.now(); UI.netToast(null);
    switch (m.t) {
      case 'room': this.rm = m; UI.onRoom(m); break;
      case 'view': {
        const v = m.v; if (!v) return;
        if (v.g !== this.g) { this.g = v.g; this.lastSeq = 0; this.lastEv = 0; }
        if (v.seq <= this.lastSeq) return;
        this.lastSeq = v.seq; UI.gameView(v); break;
      }
      case 'ev': {
        const e = m.e; if (!e) return;
        if (e.g !== this.g) { this.g = e.g; this.lastSeq = 0; this.lastEv = 0; }
        if (e.n <= this.lastEv) return;
        this.lastEv = e.n; UI.gameEvent(e); break;
      }
      case 'full': this.leave(); UI.netMsg('Oda dolu.', 'bad'); break;
      case 'closed': this.leave(); UI.netMsg('Oda kurucusu odayı kapattı.', 'bad'); break;
      default: break;
    }
  },

  /* ---------- çıkış ---------- */
  leave(silent) {
    this.clearTimers();
    clearInterval(this.tickT); clearInterval(this.hbT); clearInterval(this.pingT); clearInterval(this.dogT);
    if (this.mode === 'host' || this.mode === 'client') Net.leave();
    sess.del('cf.room'); sess.del('cf.client');
    this.mode = 'none'; this.members = []; this.game = null; this.rm = null; this.g = null;
    UI.exitGame();
    if (!silent) UI.showMenu();
  }
};

/* ------------------------------------------------------------------ 11
   Salon arayüzü: menü, lobi, oyun ekranı, sonuçlar                          */
const isPhone = () => innerWidth < 760;
/* Menü/lobi kataloğu: kategori eşlemesi (oyun dosyalarına dokunmadan, id'ye göre) */
const CATS = [['all', 'Tümü'], ['kelime', 'Kelime & Bilgi'], ['parti', 'Parti'], ['aksiyon', 'Aksiyon'], ['strateji', 'Strateji & Kutu'], ['klasik', 'Klasik'], ['cizim', 'Çizim']];
const GAME_CATS = {
  carkifelek: 'kelime', adamasmaca: 'kelime', kelimeavi: 'kelime', kelimekare: 'kelime', kelimekodu: 'kelime parti', bomba: 'kelime parti', bilgi: 'kelime parti',
  casus: 'parti', komikcevap: 'parti', telefoncis: 'parti cizim', dalgaboyu: 'parti', hainkim: 'parti aksiyon', partitahtasi: 'parti strateji', uzayekibi: 'parti aksiyon', mutfak: 'aksiyon parti',
  cizbil: 'cizim parti', sahtesanatci: 'parti cizim', zombi: 'aksiyon parti', golgelabirent: 'aksiyon', koysirri: 'parti', kapalicarsi: 'parti strateji',
  saklambac: 'aksiyon', kosu: 'aksiyon', kovalamaca: 'aksiyon', dusenzemin: 'aksiyon', boyasavasi: 'aksiyon', kartopu: 'aksiyon', gecit: 'aksiyon', arena: 'aksiyon', kafatopu: 'aksiyon', tanksavasi: 'aksiyon', bombalabirent: 'aksiyon',
  emlak: 'strateji', kalekur: 'strateji', karodiyari: 'strateji', biletyolu: 'strateji', amiral: 'strateji klasik', zar: 'klasik strateji', kizma: 'klasik strateji',
  tavla: 'klasik', dama: 'klasik', mangala: 'klasik', dorttas: 'klasik', tersyuz: 'klasik', kutu: 'klasik'
};
const gameCats = id => (GAME_CATS[id] || '').split(' ').filter(Boolean);
const catLabel = id => { const c = gameCats(id)[0]; const e = CATS.find(x => x[0] === c); return e ? e[1] : ''; };
const foldTR = t => String(t || '').toLocaleLowerCase(TR).replace(/[çğıöşüâîû]/g, ch => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[ch]);
const ICON = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const UI = {
  def: null, token: null, view: null, me: -1, rm: null, menuGame: null, mounted: false,
  api() {
    const self = this;
    return {
      send: a => Room.send(a),
      get me() { return self.me; },
      get mode() { return Room.mode === 'local' ? 'local' : 'online'; },
      get isHost() { return Room.mode === 'local' || Room.mode === 'host'; },
      get players() { return self.rm && self.rm.active ? self.rm.active.players : []; },
      log: (t, c) => self.log(t, c),
      fast: obj => Room.fast(obj),
      resync: () => { if (Room.mode === 'client') Net.sendToHost({ t: 'resync', id: Net.myId }); },
      hostNow: () => Date.now() + (Room.isRunner() ? 0 : (self.clockOff || 0)),
      root: null
    };
  },
  enterGame(def, token) {
    if (this.def === def && this.token === token && this.mounted) return;
    this.exitGame();
    this.def = def; this.token = token; this.view = null;
    hide('menu'); hide('lobby'); hide('results');
    const ownScreen = def.screen === 'app';
    $('app').hidden = !ownScreen; $('gameScreen').hidden = ownScreen;
    if (!ownScreen) { $('gIcon').textContent = def.icon || '🎲'; $('gName').textContent = def.name; $('gameRoot').innerHTML = ''; $('gLog').innerHTML = ''; document.body.style.setProperty('--game-accent', def.color || '#19e3d0'); }
    this.uiApi = this.api(); this.uiApi.root = ownScreen ? $('app') : $('gameRoot');
    try { def.mount && def.mount(this.uiApi.root, this.uiApi); } catch (e) { console.error(e); }
    this.mounted = true;
    document.body.dataset.game = def.id;
    document.querySelectorAll('.btn-v25').forEach(b => { b.hidden = !def.v25; }); P25.set(P25.on);
  },
  exitGame() {
    if (this.def && this.mounted) { try { this.def.unmount && this.def.unmount(); } catch (e) { console.error(e); } }
    this.def = null; this.token = null; this.view = null; this.mounted = false; this.me = -1;
    G.final = false; G.spinning = false; Sound.updateMusic();
    document.body.classList.remove('final', 'spinning', 'pick'); delete document.body.dataset.game;
    $('app').hidden = true; $('gameScreen').hidden = true; hide('results');
  },
  gameView(pkt) {
    const def = Games.byId[pkt.gid]; if (!def) return;
    if (this.def !== def || this.token !== pkt.g) this.enterGame(def, pkt.g);
    this.me = pkt.me; this.view = pkt.v;
    if (pkt.ht) { const off = pkt.ht - Date.now(); this.clockOff = this.clockN ? (Math.abs(off - this.clockOff) > 2000 ? off : this.clockOff * .8 + off * .2) : off; this.clockN = (this.clockN || 0) + 1; }
    if (pkt.v) { try { def.render(pkt.v, this.uiApi); } catch (e) { console.error('Çizim hatası', e); } }
  },
  gameEvent(ev) {
    const def = this.def; if (!def) return;
    if (ev.log) this.log(ev.log, ev.cls);
    if (ev.t && ev.t.startsWith('__')) return;
    try { def.onEvent && def.onEvent(ev, this.uiApi); } catch (e) { console.error(e); }
  },
  log(text, cls = '') {
    if (this.def && this.def.log) { this.def.log(text, cls); return; }
    const t = new Date(), li = document.createElement('li'); if (cls) li.className = cls;
    li.innerHTML = `<time>${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</time><span>${esc(text)}</span>`;
    const ol = $('gLog'); ol.prepend(li); while (ol.children.length > 60) ol.lastChild.remove();
  },
  toast(text) { this.log(text, 'gold'); const t = $('netToast'); if (!t.hidden) return; },
  onRoom(rm) {
    this.rm = rm;
    if (rm.active) {
      const def = Games.byId[rm.active.gameId];
      if (def && (this.def !== def || this.token !== rm.active.token)) this.enterGame(def, rm.active.token);
      hide('lobby'); hide('menu');
      if (rm.result) this.showResults(rm); else hide('results');
    } else {
      if (this.def) this.exitGame();
      if (!rm.local) this.showLobby(rm);
    }
  },
  showResults(rm) {
    const r = rm.result, def = this.def;
    const medals = ['🥇', '🥈', '🥉'];
    $('resIcon').textContent = def ? def.icon : '🏆';
    $('resTitle').textContent = r.title || (r.ranking[0] ? `${r.ranking[0].name} kazandı!` : 'Oyun bitti');
    const place = r.ranking.map((x, i) => x.score == null ? i : r.ranking.filter(y => y.score != null && y.score > x.score).length);
    $('resBody').innerHTML = `<ol class="rank">${r.ranking.map((x, i) => `<li style="--pc:${x.color}"><span class="medal">${medals[place[i]] || (place[i] + 1) + '.'}</span><span class="av" style="--pc:${x.color}">${initial(x.name)}</span><b>${esc(x.name)}${x.pi === this.me ? ' <small>(sen)</small>' : ''}</b><span class="rs">${x.label != null ? esc(x.label) : (x.score != null ? fmt(x.score) : '')}</span></li>`).join('')}</ol>${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}`;
    const runner = Room.isRunner();
    $('resAgain').hidden = !runner; $('resLobby').hidden = !runner;
    $('resLobby').textContent = Room.mode === 'local' ? 'Oyun seçimine dön' : 'Lobiye dön (oyun seç)';
    $('resWait').hidden = runner; $('resLeave').hidden = Room.mode !== 'client';
    if ($('results').hidden) { show('results'); FX.confetti(160); Sound.fanfare(); }
  },
  netStatus(s) {
    document.querySelectorAll('.room-chip').forEach(c => { c.hidden = s === 'off'; });
    document.querySelectorAll('.room-chip-code').forEach(c => { c.textContent = Net.code || '-----'; });
    document.querySelectorAll('.net-dot').forEach(d => { d.className = 'net-dot ' + (s === 'ok' ? 'ok' : s === 'wait' ? 'wait' : ''); });
    document.body.classList.toggle('online', s !== 'off');
    if (s === 'wait') this.netToast('Bağlantı koptu, yeniden bağlanılıyor…'); else if (s === 'ok') this.netToast(null);
  },
  netToast(text) { const t = $('netToast'); if (!text) { t.hidden = true; return; } t.textContent = text; t.hidden = false; },
  netMsg(text, cls) { const m = $('netMsg'); m.textContent = text || ''; m.className = 'net-msg ' + (cls || ''); if (text && cls === 'bad') this.showMenu('online'); },

  /* ---------- menü ---------- */
  showMenu(tab) {
    hide('lobby'); hide('results'); show('menu');
    const t = tab || store.get('cf.tab', 'online');
    store.set('cf.tab', t);
    $('tabOnline').hidden = t !== 'online'; $('tabLocal').hidden = t !== 'local';
    $('tabBtnOnline').classList.toggle('on', t === 'online'); $('tabBtnLocal').classList.toggle('on', t === 'local');
    if (t === 'local') this.renderLocal();
    $('poolInfo').textContent = `${Games.list.length} oyun · Kurulum yok, doğrudan tarayıcıda oynanır`;
    const sc = $('onShowcase'); if (sc && !sc.childElementCount) sc.innerHTML = Games.list.map(d => `<span class="sc-ic" style="--gc:${d.color}" title="${esc(d.name)}">${d.icon}</span>`).join('');
  },
  /* ---------- katalog: arama ve kategori süzgeci ---------- */
  cat: { localGames: { q: '', c: 'all' }, lobbyGames: { q: '', c: 'all' } },
  initCatalog(grid, search, chips) {
    const st = this.cat[grid];
    const counts = c => c === 'all' ? Games.list.length : Games.list.filter(d => gameCats(d.id).includes(c)).length;
    $(chips).innerHTML = CATS.filter(([c]) => counts(c) > 0).map(([c, l]) => `<button type="button" class="chip ${c === st.c ? 'on' : ''}" data-cat="${c}" aria-pressed="${c === st.c}">${esc(l)}<small>${counts(c)}</small></button>`).join('');
    $(chips).addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; st.c = b.dataset.cat; $(chips).querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); this.applyFilter(grid); });
    $(search).addEventListener('input', e => { st.q = e.target.value; this.applyFilter(grid); });
  },
  applyFilter(grid) {
    const st = this.cat[grid], q = foldTR(st.q.trim()); let n = 0;
    $(grid).querySelectorAll('.gcard').forEach(b => {
      const d = Games.byId[b.dataset.gid]; if (!d) return;
      const okQ = !q || foldTR(`${d.name} ${d.tagline} ${d.id} ${catLabel(d.id)}`).includes(q);
      const okC = st.c === 'all' || gameCats(d.id).includes(st.c);
      b.hidden = !(okQ && okC); if (!b.hidden) n++;
    });
    const em = $(grid + 'Empty'); if (em) em.hidden = n > 0;
  },
  gameCards(sel, clickable, filter) {
    return Games.list.filter(filter || (() => true)).map(d => `<button type="button" class="gcard ${d.id === sel ? 'on' : ''}" style="--gc:${d.color}" data-gid="${d.id}" aria-pressed="${d.id === sel}" ${clickable ? '' : 'disabled'}>
      <span class="gc-icon" aria-hidden="true">${d.icon}</span><span class="gc-txt"><b>${esc(d.name)}</b><small>${esc(d.tagline)}</small></span>
      <span class="gc-meta"><span class="gc-pl">${ICON('users')}${d.min === d.max ? d.min : `${d.min}–${d.max}`} kişi</span><span class="gc-cat">${esc(catLabel(d.id))}</span></span></button>`).join('');
  },
  optionRows(def, opts, editable, prefix) {
    return (def.options || []).map(o => {
      const cur = opts[o.key] != null ? opts[o.key] : o.def;
      if (o.choices.length > 5) return `<div class="opt-row"><span>${esc(o.label)}</span><select class="opt-select" data-${prefix}opt="${o.key}" ${editable ? '' : 'disabled'}>${o.choices.map(c => `<option value="${esc(String(c.v))}" ${String(c.v) === String(cur) ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>`;
      return `<div class="opt-row"><span>${esc(o.label)}</span><div class="seg small">${o.choices.map(c => `<button type="button" class="${String(c.v) === String(cur) ? 'on' : ''}" data-${prefix}opt="${o.key}" data-v="${esc(String(c.v))}" ${editable ? '' : 'disabled'}>${esc(c.label)}</button>`).join('')}</div></div>`;
    }).join('');
  },
  localState: { gameId: store.get('cf.localGame', 'carkifelek'), humans: 2, bots: 0, opts: {} },
  renderLocal() {
    const L = this.localState; const def = Games.byId[L.gameId] || Games.list[0]; L.gameId = def.id;
    $('localGames').innerHTML = this.gameCards(L.gameId, true); this.applyFilter('localGames');
    const maxH = def.hotseat ? def.max : 1;
    L.humans = clamp(L.humans, def.localMin, maxH);
    const maxBots = def.bot ? Math.max(0, def.max - L.humans) : 0;
    L.bots = clamp(L.bots, (L.humans < def.min && def.bot) ? def.min - L.humans : 0, maxBots);
    const names = store.get('cf.localNames', ['Ayşe', 'Mehmet', 'Zeynep', 'Can']);
    let h = this.gameHead(def, true);
    if (maxH > 1 || def.localMin < maxH) h += `<div class="opt-row"><span>Bu cihazda oynayan</span><div class="seg small">${Array.from({ length: maxH - def.localMin + 1 }, (_, k) => k + def.localMin).map(n => `<button type="button" data-hum="${n}" class="${n === L.humans ? 'on' : ''}">${n} kişi</button>`).join('')}</div></div>`;
    if (def.bot) h += `<div class="opt-row"><span>Bilgisayar rakip</span><div class="seg small">${Array.from({ length: maxBots + 1 }, (_, k) => k).filter(n => L.humans + n >= def.min).map(n => `<button type="button" data-bot="${n}" class="${n === L.bots ? 'on' : ''}">${n === 0 ? 'Yok' : n}</button>`).join('')}</div></div>`;
    h += this.optionRows(def, L.opts, true, 'l');
    h += `<p class="ls-label">Oyuncu adları</p><div class="names">${Array.from({ length: L.humans }, (_, i) => `<label><span class="dot" style="background:${COLORS[i]}"></span><input id="lname${i}" maxlength="16" value="${esc(names[i] || '')}" aria-label="${i + 1}. oyuncunun adı"></label>`).join('')}</div>`;
    const ok = L.humans + L.bots >= def.min;
    h += `<button class="btn btn-spin ls-start" id="btnLocalStart" type="button" ${ok ? '' : 'disabled'}>${ICON('play')}<span>${esc(def.name)} · Başlat</span></button>`;
    if (!ok) h += `<p class="muted">Bu oyun en az ${def.min} kişiyle oynanır.</p>`;
    $('localSetup').innerHTML = h;
  },
  gameHead(def, local) {
    const pl = def.min === def.max ? `${def.min} kişi` : `${def.min}–${def.max} kişi`;
    const tags = [pl, catLabel(def.id), local && def.bot ? 'Bilgisayar rakip' : '', local && def.hotseat && def.max > 1 ? 'Sırayla tek cihaz' : ''].filter(Boolean);
    return `<div class="ls-head" style="--gc:${def.color}"><span class="gc-icon" aria-hidden="true">${def.icon}</span><div><b>${esc(def.name)}</b><span class="ls-tags">${tags.map(t => `<i>${esc(t)}</i>`).join('')}</span></div></div><p class="lg-rules">${esc(def.rules || def.tagline)}</p>`;
  },
  startLocalFromMenu() {
    const L = this.localState, def = Games.byId[L.gameId];
    const names = store.get('cf.localNames', ['Ayşe', 'Mehmet', 'Zeynep', 'Can']);
    const hum = Array.from({ length: L.humans }, (_, i) => { const v = cleanName(($('lname' + i) || {}).value) || names[i] || `Oyuncu ${i + 1}`; names[i] = v; return v; });
    store.set('cf.localNames', names);
    Sound.init();
    Room.startLocal(def.id, hum, L.bots, L.opts);
  },

  /* ---------- lobi ---------- */
  showLobby(rm) {
    hide('menu'); hide('results'); show('lobby');
    const host = Room.mode === 'host';
    $('roomCode').textContent = rm.code;
    $('shareLink').value = Net.shareLink();
    $('lobbyCount').textContent = `${rm.members.length}/${ROOM_MAX}`;
    const def = Games.byId[rm.gameId] || Games.list[0];
    const seatedIdx = rm.members.map((m, i) => (m.seat && m.online) ? i : -1).filter(i => i >= 0);
    const playing = new Set(seatedIdx.slice(0, def.max));
    $('lobbyPlayers').innerHTML = rm.members.map((m, i) => {
      const role = !m.online ? 'bağlantı yok' : playing.has(i) ? 'oynuyor' : 'izliyor';
      return `<button type="button" class="lp ${playing.has(i) ? '' : 'spect'}" style="--pc:${COLORS[i % COLORS.length]}" data-seat="${i}" ${host ? '' : 'disabled'}><span class="av" style="--pc:${COLORS[i % COLORS.length]}">${initial(m.name)}</span><b>${esc(m.name)}</b>${i === 0 ? '<span class="tagx">kurucu</span>' : ''}${i === rm.you ? '<span class="tagx me">sen</span>' : ''}<span class="role">${role}</span></button>`;
    }).join('');
    $('lobbyGames').innerHTML = this.gameCards(def.id, host); this.applyFilter('lobbyGames');
    $('lobbyOpts').innerHTML = this.gameHead(def, false) + this.optionRows(def, rm.opts || {}, host, 'r');
    const n = Math.min(seatedIdx.length, def.max);
    const btn = $('btnLobbyStart');
    btn.hidden = !host; $('lobbyWait').hidden = host;
    btn.disabled = n < def.min;
    btn.textContent = n < def.min ? `${def.name} için en az ${def.min} oyuncu gerekli` : `${def.name} · Başlat (${n} kişi)`;
    $('lobbyHint').textContent = host ? (seatedIdx.length > def.max ? `Bu oyun en fazla ${def.max} kişilik; fazla olanlar izler. Oyuncuya dokunarak oynayacak/izleyecek seçebilirsin.` : 'Oyuncuya dokunarak izleyici yapabilirsin.') : '';
    if (!host) $('lobbyWait').textContent = `Kurucu ${def.name} oyununu seçti. Başlatması bekleniyor…`;
  }
};

/* ------------------------------------------------------------------ 12
   Menü bağlantıları ve açılış                                               */
function myName() {
  const n = cleanName($('onName').value);
  if (!n) { UI.netMsg('Önce adını yaz.', 'bad'); $('onName').focus(); return null; }
  store.set('cf.name', n); return n;
}
function setBusy(on, text) { ['btnHost', 'btnJoin'].forEach(id => { $(id).disabled = on; }); if (on) { $('netMsg').textContent = text; $('netMsg').className = 'net-msg busy'; } }
async function hostRoom() {
  const name = myName(); if (!name) return;
  Sound.init(); setBusy(true, 'Oda kuruluyor…');
  try { await Room.host(name); UI.netMsg(''); }
  catch (e) { Room.leave(true); UI.netMsg(e.message + ' (claude.ai önizlemesinde online oyun çalışmaz; GitHub linkini kullan.)', 'bad'); }
  finally { setBusy(false); }
}
async function joinRoom(codeIn, hint) {
  const name = myName(); if (!name) return;
  const code = Net.normCode(codeIn || $('joinCode').value);
  if (code.length !== 5) { UI.netMsg('Oda kodu 5 karakter olmalı.', 'bad'); $('joinCode').focus(); return; }
  Sound.init(); setBusy(true, `${code} odasına bağlanılıyor…`);
  try {
    await Room.join(code, name, hint); UI.netMsg('');
    hide('menu'); show('lobby'); $('roomCode').textContent = code; $('shareLink').value = Net.shareLink();
    $('lobbyPlayers').innerHTML = '<p class="muted">Oda bilgisi bekleniyor…</p>'; $('lobbyGames').innerHTML = ''; $('lobbyOpts').innerHTML = ''; $('btnLobbyStart').hidden = true; $('lobbyWait').hidden = false; $('lobbyWait').textContent = 'Kurucuya bağlanılıyor…';
  } catch (e) { Room.leave(true); UI.netMsg(e.message, 'bad'); }
  finally { setBusy(false); }
}
async function shareInvite() {
  const url = Net.shareLink(), text = `Oyun Salonu'nda benim odama gel! Oda kodu: ${Net.code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Oyun Salonu', text, url }); return; } catch { /* iptal */ } }
  copyInvite();
}
async function copyInvite() {
  const url = Net.shareLink();
  try { await navigator.clipboard.writeText(url); $('btnCopy').textContent = 'Kopyalandı ✓'; setTimeout(() => { $('btnCopy').textContent = 'Kopyala'; }, 1600); }
  catch { const i = $('shareLink'); i.focus(); i.select(); }
}
function applySettings() {
  const s = G.settings;
  document.body.classList.toggle('anim-low', s.anim === 'low');
  Sound.setVolume(s.volume / 100); Sound.musicOn = s.music; Sound.setEnabled(s.sound);
  document.querySelectorAll('.btn-sound').forEach(b => { b.innerHTML = ICON(s.sound ? 'sound' : 'mute'); b.classList.toggle('off', !s.sound); });
  store.set('cf.settings.v1', s);
}
function openSettings() {
  const s = G.settings;
  $('setVolume').value = s.volume; $('setSound').checked = s.sound; $('setMusic').checked = s.music; $('setAnim').value = s.anim;
  $('setRounds').value = String(s.rounds); $('setClueMode').value = s.clueMode;
  $('historyInfo').textContent = `${fmt(History.seen())} / ${fmt(Pool.list.length)} Çarkıfelek bulmacası bu cihazda daha önce görüldü.`;
  $('btnResetGame').hidden = !(Room.isRunner() && Room.game);
  show('settings');
}
async function askLeave() {
  if (!$('menu').hidden) return;
  if (Room.mode === 'none') { UI.showMenu(); return; }
  if (Room.mode === 'local') { if (await confirmBox('Ana menüye dön', 'Devam eden oyun kapanacak.')) Room.leave(); return; }
  if (Room.mode === 'host' && Room.game && !Room.game.result) {
    const back = await confirmBox('Oyunu bitir', 'Oyun bitirilip lobiye dönülecek; oda açık kalır. Odayı tamamen kapatmak için lobideki "Odadan çık" düğmesini kullan.', 'Lobiye dön');
    if (back) Room.toLobby(); return;
  }
  const msg = Room.mode === 'host' ? 'Oda kapanacak ve arkadaşlarının oyunu bitecek.' : 'Odadan ayrılacaksın. Aynı kodla yeniden katılabilirsin.';
  if (await confirmBox('Odadan çık', msg)) Room.leave();
}

function bindCore() {
  document.querySelectorAll('.btn-v25').forEach(b => b.addEventListener('click', () => P25.set(!P25.on)));
  document.querySelectorAll('.btn-sound').forEach(b => b.addEventListener('click', () => { Sound.init(); G.settings.sound = !G.settings.sound; applySettings(); }));
  document.querySelectorAll('.btn-settings').forEach(b => b.addEventListener('click', openSettings));
  document.querySelectorAll('.btn-menu').forEach(b => b.addEventListener('click', askLeave));
  document.querySelectorAll('.room-chip').forEach(b => b.addEventListener('click', () => { if (Net.code) { copyInvite(); UI.log(`Davet linki kopyalandı · oda ${Net.code}`, 'gold'); } }));
  $('btnCloseSettings').addEventListener('click', () => hide('settings'));
  $('setVolume').addEventListener('input', e => { G.settings.volume = +e.target.value; applySettings(); });
  $('setSound').addEventListener('change', e => { Sound.init(); G.settings.sound = e.target.checked; applySettings(); });
  $('setMusic').addEventListener('change', e => { Sound.init(); G.settings.music = e.target.checked; applySettings(); });
  $('setAnim').addEventListener('change', e => { G.settings.anim = e.target.value; applySettings(); });
  $('setRounds').addEventListener('change', e => { G.settings.rounds = +e.target.value; applySettings(); });
  $('setClueMode').addEventListener('change', e => { G.settings.clueMode = e.target.value; applySettings(); });
  $('btnNewGame').addEventListener('click', async () => { hide('settings'); askLeave(); });
  $('btnResetGame').addEventListener('click', async () => { hide('settings'); if (Room.isRunner() && Room.game && await confirmBox('Oyunu yeniden başlat', 'Aynı oyuncularla, sıfır puanla yeniden başlanacak.')) Room.again(); });
  $('btnResetHistory').addEventListener('click', async () => { hide('settings'); if (await confirmBox('Geçmişi sıfırla', `Bu cihazda görülen ${fmt(History.seen())} bulmacanın kaydı silinecek. Bu işlem geri alınamaz.`)) { History.reset(); UI.log('Bulmaca geçmişi sıfırlandı.', 'gold'); } });
  $('confirmYes').addEventListener('click', () => closeConfirm(true));
  $('confirmNo').addEventListener('click', () => closeConfirm(false));
  document.addEventListener('keydown', e => { if (!$('confirm').hidden && e.key === 'Escape') closeConfirm(false); });
  // menü
  $('tabBtnOnline').addEventListener('click', () => UI.showMenu('online'));
  $('tabBtnLocal').addEventListener('click', () => UI.showMenu('local'));
  $('scLocal').addEventListener('click', () => { UI.showMenu('local'); scrollTo(0, 0); });
  $('localGames').addEventListener('click', e => { const b = e.target.closest('[data-gid]'); if (!b) return; UI.localState.gameId = b.dataset.gid; UI.localState.opts = {}; store.set('cf.localGame', b.dataset.gid); UI.renderLocal(); if (isPhone()) $('localSetup').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('localSetup').addEventListener('click', e => {
    const L = UI.localState, b = e.target.closest('button'); if (!b) return;
    const keep = () => { document.querySelectorAll('#localSetup input[id^=lname]').forEach((inp, i) => { const n = store.get('cf.localNames', ['Ayşe', 'Mehmet', 'Zeynep', 'Can']); n[i] = inp.value; store.set('cf.localNames', n); }); };
    if (b.dataset.hum) {
      keep(); const def = Games.byId[L.gameId]; const nh = +b.dataset.hum;
      // otomatik eklenen (zorunlu) bilgisayar sayısı, insan sayısı değişince yeniden hesaplansın
      if (def && def.bot && L.bots === Math.max(0, def.min - L.humans)) L.bots = Math.max(0, def.min - nh);
      L.humans = nh; UI.renderLocal();
    }
    else if (b.dataset.bot != null && b.dataset.bot !== undefined && b.hasAttribute('data-bot')) { keep(); L.bots = +b.dataset.bot; UI.renderLocal(); }
    else if (b.dataset.lopt) { keep(); L.opts[b.dataset.lopt] = b.dataset.v; UI.renderLocal(); }
    else if (b.id === 'btnLocalStart') UI.startLocalFromMenu();
  });
  $('btnHost').addEventListener('click', hostRoom);
  $('btnJoin').addEventListener('click', () => joinRoom());
  $('joinCode').addEventListener('input', e => { const c = Net.normCode(e.target.value); if (e.target.value !== c) e.target.value = c; });
  $('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });
  // lobi
  $('lobbyGames').addEventListener('click', e => { const b = e.target.closest('[data-gid]'); if (b && !b.disabled) Room.setGame(b.dataset.gid); });
  $('lobbyOpts').addEventListener('click', e => { const b = e.target.closest('button[data-ropt]'); if (b && !b.disabled) Room.setOpt(b.dataset.ropt, b.dataset.v); });
  $('lobbyOpts').addEventListener('change', e => { const s = e.target.closest('select[data-ropt]'); if (s) Room.setOpt(s.dataset.ropt, s.value); });
  $('localSetup').addEventListener('change', e => { const s = e.target.closest('select[data-lopt]'); if (s) { UI.localState.opts[s.dataset.lopt] = s.value; } });
  $('lobbyPlayers').addEventListener('click', e => { const b = e.target.closest('[data-seat]'); if (b && !b.disabled) Room.toggleSeat(+b.dataset.seat); });
  UI.initCatalog('localGames', 'localSearch', 'localCats');
  UI.initCatalog('lobbyGames', 'lobbySearch', 'lobbyCats');
  $('btnLobbyStart').addEventListener('click', () => { Sound.init(); Room.startOnline(); });
  $('btnLeave').addEventListener('click', async () => { if (Room.mode !== 'host' || Room.members.length < 2 || await confirmBox('Odayı kapat', 'Oda kapanacak ve arkadaşların çıkarılacak.')) Room.leave(); });
  $('btnShare').addEventListener('click', shareInvite);
  $('btnCopy').addEventListener('click', copyInvite);
  // sonuçlar
  $('resAgain').addEventListener('click', () => { hide('results'); Room.again(); });
  $('resLobby').addEventListener('click', () => { hide('results'); Room.toLobby(); });
  $('resLeave').addEventListener('click', () => Room.leave());
  // genel
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => FX.resize(), 120); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (Room.mode === 'host' || Room.mode === 'client') && (!Net.mq || !Net.mq.connected)) Net.reconnect(); });
  addEventListener('pagehide', () => { if (Room.mode === 'client') Net.sendToHost({ t: 'bye', id: Net.myId }); });
  const unlock = () => { Sound.init(); };
  addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
}

async function boot() {
  Pool.load(window.PUZZLE_DATA || []);
  History.load();
  FX.cv = $('fx'); FX.ctx = FX.cv.getContext('2d'); FX.resize();
  bindCore(); applySettings();
  Games.list.forEach(d => { try { d.init && d.init(); } catch (e) { console.error(e); } });
  $('onName').value = store.get('cf.name', '') || '';
  let q; try { q = new URLSearchParams(location.search); } catch { q = new URLSearchParams(); }
  const invite = Net.normCode(q.get('oda') || '');
  const hostSnap = sess.get('cf.room'), clientSnap = sess.get('cf.client');
  if (hostSnap && Date.now() - hostSnap.ts < 30 * 60000) {
    UI.showMenu('online'); setBusy(true, `${hostSnap.code} odası geri yükleniyor…`);
    try { await Room.restore(hostSnap); UI.netMsg(''); } catch (e) { sess.del('cf.room'); UI.netMsg('Oda geri yüklenemedi: ' + e.message, 'bad'); }
    finally { setBusy(false); }
    return;
  }
  if (clientSnap && Date.now() - clientSnap.ts < 30 * 60000 && (!invite || invite === clientSnap.code)) {
    $('onName').value = clientSnap.name; UI.showMenu('online');
    await joinRoom(clientSnap.code, clientSnap.s || 0); return;
  }
  if (invite.length === 5) {
    $('joinCode').value = invite; UI.showMenu('online');
    UI.netMsg(`Davet: ${invite} odası. Adını yazıp KATIL'a bas.`, 'invite');
    $($('onName').value ? 'btnJoin' : 'onName').focus();
  } else UI.showMenu();
}


/* =====================================================================
   2.5B GÖRÜNÜM (ortak)
   Oyun dünyayı her zamanki gibi çizer; yalnız çizimi P25.begin() ile alınan
   gizli tuvale yapar. Ayakta durması gereken şeyler (karakterler, ağaçlar,
   duvar blokları…) P25.stand(g, x, y, fn) ile çizilir: konumları kaydedilir.
   P25.end(g) zemini eğik perspektifle ekrana aktarır, sonra ayaktaki şeyleri
   uzaktan yakına sıralayıp perspektife göre ölçekleyerek dik çizer.
   mode 'fill' (kameralı oyunlar): ekranı doldurur, kenarlar hafif taşar.
   mode 'fit'  (tüm alan görünen oyunlar): alanın tamamı sığar, önde kalınlık.
   ===================================================================== */
/* =====================================================================
   GÖRÜNTÜ İŞLEME (LOOK): oyun tuvallerinin üstüne WebGL ile "render" görünümü
   Her kare, oyunun kendi 2D tuvali dokuya kopyalanır ve bir gölgelendiriciden geçer:
   • kalın çizgi film dış hatlarını yumuşatır
   • parlaklıktan yükseklik çıkarıp yandan ışık verir (kabartma, hacim)
   • parlak yerlere hafif ışıma (bloom), sinema tonlaması, sıcak/soğuk renk ayrımı
   • kenar kararması ve ince film greni
   Kaplama tıklamaları geçirir; oyunların kendi kodu değişmez. Ayarlardan kapatılabilir.
   ===================================================================== */
/* =====================================================================
   ART.enrich: önceden çizilmiş (pişirilmiş) arka plan/harita tuvalini piksel düzeyinde zenginleştirir.
   Düz boya alanları doğal görünüm kazanır: büyük ölçekli renk lekeleri, ince malzeme dokusu,
   nesnelerin dibinde ortam kapatma (AO) ve düşen yumuşak gölge, yön ışığı, açık havada bulut gölgesi.
   opts: { outdoor, seed, amt(0..1.5), shadow(px), light } — bir kez, sahne pişirilirken çağrılır.
   ===================================================================== */
const ART = {
  _blur(src, w, h, r) { // ayrılabilir kutu bulanıklığı ×2 (gauss'a yakın)
    let a = src, b = new Float32Array(w * h);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) { const o = y * w; let acc = 0; for (let x = -r; x <= r; x++) acc += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[o + x] = acc / (2 * r + 1); acc += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      const c = new Float32Array(w * h);
      for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = acc / (2 * r + 1); acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
      a = c;
    }
    return a;
  },
  _noise(seed) { // değer gürültüsü (fbm)
    const P = new Uint8Array(512); let s = (seed >>> 0) || 1; for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [P[i], P[j]] = [P[j], P[i]]; } for (let i = 0; i < 256; i++) P[i + 256] = P[i];
    const f = t => t * t * (3 - 2 * t), v = (X, Y) => P[P[X & 255] + (Y & 255)] / 255;
    const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = f(x - X), fy = f(y - Y); const a = v(X, Y), b = v(X + 1, Y), c = v(X, Y + 1), d = v(X + 1, Y + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
    return (x, y, o = 4) => { let t = 0, amp = .5, fr = 1; for (let i = 0; i < o; i++) { t += n(x * fr, y * fr) * amp; amp *= .5; fr *= 2.03; } return t / (1 - Math.pow(.5, o)); };
  },
  enrich(cv, opts = {}) {
    if (!cv || !cv.width) return cv;
    try {
      const w = cv.width, h = cv.height, g = cv.getContext('2d'), img = g.getImageData(0, 0, w, h), d = img.data, N = w * h;
      const amt = opts.amt == null ? 1 : opts.amt, sc = Math.max(w, h) / 1400, nz = this._noise(opts.seed || 7), nz2 = this._noise((opts.seed || 7) * 31 + 5);
      const L = new Float32Array(N);
      for (let i = 0; i < N; i++) L[i] = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255;
      // AO / düşen gölge: koyu-açık farkından (nesne kenarları) bulanık bir karanlık haritası
      const R = Math.max(3, Math.round(9 * sc)), Lb = this._blur(L, w, h, R);
      const dark = new Float32Array(N); for (let i = 0; i < N; i++) dark[i] = Math.max(0, Lb[i] - L[i]) + Math.max(0, .5 - L[i]) * .35;
      const sh = this._blur(dark, w, h, Math.max(4, Math.round(12 * sc)));
      const ox = Math.round((opts.shadow == null ? 7 : opts.shadow) * sc), oy = Math.round(ox * 1.4);
      const cf = 1 / (260 * sc), cl = 1 / (900 * sc), fine = 1 / (9 * sc);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, p = i * 4;
        if (d[p + 3] < 8) continue;
        // ortam kapatma (yerinde) + sağ-alta düşen gölge
        const sx = x - ox, sy = y - oy, cast = (sx >= 0 && sy >= 0) ? sh[sy * w + sx] : 0;
        let k = 1 - Math.min(.42, (sh[i] * .9 + cast * 1.25) * amt);
        // yerel kontrast (netlik): ayrıntıyı ortaya çıkarır
        const clar = (L[i] - Lb[i]) * .5 * amt;
        // büyük leke + ince doku
        const m = nz(x * cf, y * cf) - .5, tex = nz2(x * fine, y * fine, 2) - .5;
        k *= 1 + m * .16 * amt + tex * .07 * amt;
        // yön ışığı (sol üst güneş)
        k *= 1 + ((1 - x / w) * .5 + (1 - y / h) * .5 - .5) * .1 * amt;
        // bulut gölgeleri
        if (opts.outdoor) { const cs = nz(x * cl + 40, y * cl * 1.3 + 9, 3); k *= 1 - Math.max(0, cs - .55) * .55 * amt; }
        let r = d[p] * k + clar * 255, gg = d[p + 1] * k + clar * 255, b = d[p + 2] * k + clar * 255;
        // sıcak ışık / serin gölge, lekeye göre hafif renk kayması
        const warm = (k - 1) * 60 + m * 14 * amt;
        r += warm * .9; gg += warm * .35; b -= warm * .7;
        d[p] = r < 0 ? 0 : r > 255 ? 255 : r; d[p + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg; d[p + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
      g.putImageData(img, 0, 0);
    } catch (e) { console.warn('ART.enrich', e); }
    return cv;
  }
};
const LOOK = {
  on: (() => { try { const v = localStorage.getItem('cf.look'); if (v) return v !== '0'; } catch { /* */ } return !(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints || 0) > 1); })(),   // telefonda varsayılan kapalı (her karede tuvali GPU'ya kopyalamak takılma yapıyordu)
  items: [], raf: 0, failed: false,
  set(v) { this.on = !!v; try { localStorage.setItem('cf.look', v ? '1' : '0'); } catch { /* */ } this.items.forEach(it => { it.gl.canvas.style.display = v ? '' : 'none'; }); },
  VS: 'attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; v.y=1.-v.y; gl_Position=vec4(p,0.,1.); }',
  FS: `precision mediump float; varying vec2 v; uniform sampler2D T; uniform vec2 px; uniform float tm;
  vec3 tx(vec2 o){ return texture2D(T, v+o*px).rgb; }
  float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
  void main(){
    vec4 src=texture2D(T,v); vec3 c=src.rgb;
    // 1) dış hat yumuşatma: çevresinden belirgin koyu ince çizgileri komşu renge doğru aç
    vec3 a2=(tx(vec2(2.,0.))+tx(vec2(-2.,0.))+tx(vec2(0.,2.))+tx(vec2(0.,-2.))+tx(vec2(1.5,1.5))+tx(vec2(-1.5,1.5))+tx(vec2(1.5,-1.5))+tx(vec2(-1.5,-1.5)))/8.;
    float dl=lum(a2)-lum(c); c=mix(c, a2*.82, clamp((dl-.14)*2.6,0.,.62));
    // 2) kabartma ışığı (parlaklıktan yükseklik)
    float hx=lum(tx(vec2(3.,0.)))-lum(tx(vec2(-3.,0.))), hy=lum(tx(vec2(0.,3.)))-lum(tx(vec2(0.,-3.)));
    vec3 n=normalize(vec3(-hx*2.4,-hy*2.4,1.)); float L=dot(n, normalize(vec3(-.55,-.6,.6)));
    c*= .9+ .28*(L-.6)/.4*.5+.05;
    // 3) ışıma
    vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; vec2 o=vec2(cos(a),sin(a)); b+=max(tx(o*6.)-.86,0.)+max(tx(o*13.)-.86,0.)*.6; } c+=b*.09;
    // 4) tonlama: hafif doygunluk azaltma, sıcak ışık / soğuk gölge, yumuşak kontrast eğrisi
    float l=lum(c); c=mix(vec3(l),c,.96);
    c+=vec3(.03,.012,-.025)*smoothstep(.5,1.,l) + vec3(-.025,-.005,.03)*(1.-smoothstep(0.,.4,l));
    c=mix(c, c*c*(3.-2.*c), .22); c*=.97;
    // 5) kenar kararması + gren
    vec2 q=v-.5; c*=1.-dot(q,q)*.55;
    float gnz=fract(sin(dot(v*900.+tm,vec2(12.9898,78.233)))*43758.5453); c+=(gnz-.5)*.03;
    gl_FragColor=vec4(clamp(c,0.,1.), src.a);
  }`,
  attach(src) {
    if (this.failed || this.items.some(it => it.src === src)) return;
    const cv = document.createElement('canvas'); cv.className = 'cf-look'; cv.setAttribute('aria-hidden', 'true');
    const gl = cv.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: false });
    if (!gl) { this.failed = true; return; }
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    let pr;
    try { pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, this.VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, this.FS)); gl.linkProgram(pr); } catch (e) { console.warn('LOOK', e); this.failed = true; return; }
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    cv.style.cssText = 'position:absolute;pointer-events:none;';
    if (!this.on) cv.style.display = 'none';
    src.insertAdjacentElement('afterend', cv);
    this.items.push({ src, gl, pr, px: gl.getUniformLocation(pr, 'px'), tm: gl.getUniformLocation(pr, 'tm') });
    if (!this.raf) this.loop();
  },
  loop() {
    this.raf = requestAnimationFrame(() => this.loop());
    if (!this.on) return;
    this.items = this.items.filter(it => { if (!it.src.isConnected) { it.gl.canvas.remove(); return false; } return true; });
    if (!this.items.length) { cancelAnimationFrame(this.raf); this.raf = 0; return; }
    for (const it of this.items) {
      const s = it.src, c = it.gl.canvas, gl = it.gl;
      const hide = window.__CF_NOLOOK || s.hidden || !s.offsetWidth || (s.classList.contains('pt-cv') && s.parentElement && s.parentElement.querySelector('.pt-gl:not([hidden])'));
      if (hide) { if (c.style.visibility !== 'hidden') c.style.visibility = 'hidden'; continue; }
      if (c.style.visibility) c.style.visibility = '';
      const st = c.style, l = s.offsetLeft + 'px', tp = s.offsetTop + 'px', w = s.offsetWidth + 'px', h = s.offsetHeight + 'px';
      if (st.left !== l) st.left = l; if (st.top !== tp) st.top = tp; if (st.width !== w) st.width = w; if (st.height !== h) st.height = h;
      const br = getComputedStyle(s).borderRadius; if (st.borderRadius !== br) st.borderRadius = br;
      const k = Math.min(1, (s.offsetWidth * 1.6) / Math.max(1, s.width)), W = Math.max(1, Math.round(s.width * k)), H = Math.max(1, Math.round(s.height * k));
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); } catch { continue; }
      gl.viewport(0, 0, W, H); gl.uniform2f(it.px, 1 / s.width, 1 / s.height); gl.uniform1f(it.tm, (performance.now() / 1000) % 100);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  },
  scan() {
    const root = document.getElementById('gameRoot'); if (!root) return;
    root.querySelectorAll('canvas:not(.cf-look):not(.pt-gl)').forEach(c => {
      if (c.offsetWidth < 240 || c.offsetHeight < 200) return;
      const p = c.parentElement; if (!p || getComputedStyle(p).position === 'static') return;
      const cs = getComputedStyle(c); if (cs.position !== 'absolute' && cs.position !== 'relative' && cs.position !== 'static') return;
      this.attach(c);
    });
  }
};
if (typeof document !== 'undefined') setInterval(() => { try { LOOK.scan(); } catch (e) { /* */ } }, 700);
const P25 = {
  on: (() => { try { return localStorage.getItem('cf.v25') !== '0'; } catch { return true; } })(),
  active: false, cv: null, g: null, q: [], mode: 'fill', far: .7, bg: '#120630', W: 0, H: 0, k: null,
  set(v) { this.on = !!v; try { localStorage.setItem('cf.v25', v ? '1' : '0'); } catch { /* */ } document.querySelectorAll('.btn-v25').forEach(b => { b.textContent = v ? '2.5B' : '2B'; b.classList.toggle('on', !!v); }); try { window.dispatchEvent(new Event('resize')); } catch { /* */ } },
  // g: ekran tuvali bağlamı. opts: { mode, far, bg, front, edge }
  begin(g, opts) {
    const c = g.canvas, W = c.width, H = c.height;
    if (!this.cv || this.cv.width !== W || this.cv.height !== H) { this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H; this.g = this.cv.getContext('2d'); }
    const f = this.g; f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, W, H); f.setTransform(g.getTransform());
    f.globalAlpha = 1; f.globalCompositeOperation = 'source-over'; f.filter = 'none';
    this.o = Object.assign({ mode: 'fill', far: .7, bg: '#120630', front: 0, edge: null, top: 0 }, opts || {});
    this.W = W; this.H = H; this.q = []; this.active = true; this.base = g.getTransform(); this.cvEl = c;
    this.k = this.coef();
    return f;
  },
  coef() {
    const o = this.o, W = this.W, H = this.H, far = o.mode === 'fit' ? o.far : o.far;
    if (o.mode === 'fit') {
      const front = (o.front || 0) * (this.base.a || 1), top = (o.top || 0) * (this.base.a || 1);
      const head = H * .1 + top, avail = H - head - front - H * .02;
      const raw = far * H + (1 - far) * H / 2, cy = avail / raw;
      return { far, cy, y0: head, sMul: 1, cx: W / 2, front };
    }
    const raw = far * H + (1 - far) * H / 2, cy = H / raw, mid = far + (1 - far) * .55;
    return { far, cy, y0: 0, sMul: 1 / mid, cx: W / 2, front: 0 };
  },
  sAt(y) { const k = this.k; return (k.far + (1 - k.far) * y / this.H) * k.sMul; },
  yAt(y) { const k = this.k, H = this.H; return k.y0 + k.cy * (k.far * y + (1 - k.far) * y * y / (2 * H)); },
  proj(x, y) { return [this.k.cx + (x - this.k.cx) * this.sAt(y), this.yAt(y)]; },
  // ayakta duran şey: (x, y) g'nin o anki dönüşümündeki ayak noktası
  // key: isteğe bağlı sıralama anahtarı (verilmezse ekrandaki ayak yüksekliği)
  stand(g, x, y, fn, key) {
    if (!this.active || g !== this.g) { fn(g); return; }
    const m = g.getTransform(), ay = m.b * x + m.d * y + m.f;
    this.q.push({ m, ax: m.a * x + m.c * y + m.e, ay, fn, a: g.globalAlpha, key: key != null ? key : ay, n: this.q.length });
  },
  end(g) {
    if (!this.active) return;
    this.active = false;
    const W = this.W, H = this.H, o = this.o, k = this.k;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = o.bg; g.fillRect(0, 0, W, H);
    if (o.mode === 'fit') {
      const [lx, ny] = this.proj(0, H), [rx] = this.proj(W, H), [flx, fy] = this.proj(0, 0), [frx] = this.proj(W, 0);
      g.save(); g.fillStyle = 'rgba(0,0,0,.45)'; g.filter = 'blur(12px)'; g.beginPath(); g.moveTo(flx + 12, fy + 30); g.lineTo(frx - 12, fy + 30); g.lineTo(rx + 16, ny + k.front + 16); g.lineTo(lx - 16, ny + k.front + 16); g.fill(); g.restore();
      if (k.front > 0) { const gr = g.createLinearGradient(0, ny, 0, ny + k.front); gr.addColorStop(0, o.edge || '#4a2f7a'); gr.addColorStop(1, '#1a0d33'); g.fillStyle = gr; g.fillRect(lx, ny - 1, rx - lx, k.front + 1); }
    }
    const ST = Math.max(2, Math.round(2 * (this.base.a || 1)));
    for (let y = 0; y < H; y += ST) {
      const s = this.sAt(y + ST / 2), Y0 = this.yAt(y), Y1 = this.yAt(Math.min(H, y + ST)), w = W * s;
      g.drawImage(this.cv, 0, y, W, Math.min(ST, H - y), k.cx - k.cx * s, Y0, w, Y1 - Y0 + .7);
    }
    // uzak kenarda hafif sis (derinlik hissi)
    const fy = this.yAt(0), fog = g.createLinearGradient(0, fy, 0, fy + H * .22);
    fog.addColorStop(0, 'rgba(18,6,48,.38)'); fog.addColorStop(1, 'rgba(18,6,48,0)'); g.fillStyle = fog; g.fillRect(0, fy, W, H * .22);
    g.restore();
    // ayaktakiler
    this.q.sort((a, b) => a.key - b.key || a.n - b.n);
    for (const it of this.q) {
      if (it.ay < -H * .3 || it.ay > H * 1.3 || it.ax < -W * .3 || it.ax > W * 1.3) continue;
      const [px, py] = this.proj(it.ax, it.ay), s = this.sAt(it.ay), m = it.m;
      // M' = T(p) · S(s) · T(-a) · m
      g.save();
      g.setTransform(s * m.a, s * m.b, s * m.c, s * m.d, s * (m.e - it.ax) + px, s * (m.f - it.ay) + py);
      g.globalAlpha = it.a;
      try { it.fn(g); } catch (e) { console.error(e); }
      g.restore();
    }
    this.q = [];
    g.setTransform(this.base);
  },
  // düz tuval css pikseli → eğik ekrandaki css pikseli (DOM işaretleri için)
  projCss(x, y) {
    if (!this.k || !this.on || !this.cv) return [x, y];
    const r = this.W / ((this.cvEl && this.cvEl.clientWidth) || this.W), [px, py] = this.proj(x * r, y * r);
    return [px / r, py / r];
  },
  // ekran (tuval css piksel) → düz dünya ekranı (tuval css piksel); işaretçi için
  unproject(x, y, canvas) {
    if (!this.k || !this.on) return [x, y];
    const r = this.W / ((this.cvEl && this.cvEl.clientWidth) || this.W), Y = y * r, X = x * r;
    let lo = -this.H, hi = this.H * 2;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (this.yAt(m) < Y) lo = m; else hi = m; }
    const fy = (lo + hi) / 2, s = this.sAt(fy), fx = this.k.cx + (X - this.k.cx) / s;
    return [fx / r, fy / r];
  }
};

window.CFX = {
  TR, up, ALPHABET, EXTRA_KEYS, VOWELS, THICK, ROUNDED, isLetter, lettersOnly, wordsOf, rand, randInt, pick, shuffle, clamp, fmt, $, esc, sleep, store, sess, rid, cleanName, initial,
  P25, LOOK, ART, hintLeaks, Pool, History, Sound, FX, banner, flash, centerOf, show, hide, confirmBox, COLORS, G, Net, Room, UI, Games, registerGame, isPhone, MiniMQTT
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot)); else setTimeout(boot);

})();
