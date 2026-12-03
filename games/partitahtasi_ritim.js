/* =====================================================================
   PARTİ TAHTASI · MİNİ OYUN: ROCKIN RHYTHM – NEON BEAT ARENA
   Ritim / refleks yarışması. partitahtasi_mini.js'ten sonra, partitahtasi.js'ten önce yüklenir
   ve kendini mini oyun listesine ekler (GAMES + ORDER).

   Mimari
   • Nota çizelgesi: tohum + zorluktan belirlenimci üretilir → herkes AYNI çizelgeyi görür.
     120 BPM, 4/4, 38 ölçü: Giriş · Kıta · Yükseliş · Drop · Mola · Final Drop · Kapanış.
   • Müzik: Web Audio ile cihazda üretilir (dosya yok). Melodi notaları çizelgedeki notalarla
     aynı anlarda çalar; davul/bas/pad bölüme göre değişir.
   • Saat: şarkı başlangıcı yöneten cihazın saatinde (d.t0). Her cihaz bunu kendi
     AudioContext saatine bağlar; hem müzik hem değerlendirme bu SES saatini kullanır.
     Kare hızından bağımsızdır. Tuş anı olayın kendi zaman damgasından (e.timeStamp) alınır.
   • Değerlendirme: her cihaz kendi vuruşunu yerelde ölçer (gecikme olmasın diye) ve
     sonucu yönetene yollar; yönetici aynı notanın iki kez sayılmasını engeller, combo ve
     puanı tutar. Bilgisayar oyuncular aynı çizelgeyi beceri düzeyine göre saparak oynar.
   ===================================================================== */
(() => {
'use strict';
const MINI = window.__PTMINI; if (!MINI) return;
const { D, drawPawn, emoji, FONT_B, FONT_D, shade } = MINI;
const AEM = MINI.ANIMAL_EMOJI || {};
const TAU = Math.PI * 2, WW = 600;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- ayarlanabilir sabitler ---------- */
const BPM = 120, BEAT = 60000 / BPM, STEP = BEAT / 4;          // 500 ms vuruş, 125 ms 16'lık
const LEAD = 3000;                                              // play → şarkı başlangıcı (3-2-1)
const SHOW_RES = 5200;                                          // şarkı bitince skor tablosu
const DIRS = [
  { k: 'up', s: '↑', c: '#4aa3ff', n: 'Yukarı' },
  { k: 'down', s: '↓', c: '#ffd23f', n: 'Aşağı' },
  { k: 'left', s: '←', c: '#2bd96b', n: 'Sol' },
  { k: 'right', s: '→', c: '#ff5fa2', n: 'Sağ' }
];
const KEYMAP = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3, KeyW: 0, KeyS: 1, KeyA: 2, KeyD: 3, KeyI: 0, KeyK: 1, KeyJ: 2, KeyL: 3 };
// zorluk: zamanlama pencereleri (ms), notanın yol süresi, bot sapmaları
const DIFF = {
  kolay: { win: [70, 140, 200], travel: 1800, name: 'KOLAY' },
  normal: { win: [50, 110, 165], travel: 1500, name: 'NORMAL' },
  zor: { win: [45, 95, 140], travel: 1250, name: 'ZOR' }
};
const PTS = [0, 100, 70, 40, 0];                                // 1 perfect · 2 great · 3 good · 4 miss
const JNAME = ['', 'PERFECT!', 'GREAT!', 'GOOD', 'MISS', 'YANLIŞ'];
const JCOL = ['', '#7dfcff', '#5aff9a', '#ffe14a', '#ff5a7a', '#ff8a3d'];
const comboBonus = c => (c % 10 ? 0 : c >= 30 ? 300 : c >= 20 ? 200 : 100);
const SECTIONS = [
  { id: 'intro', n: 'GİRİŞ', bars: 4, e: .25 },
  { id: 'verse', n: 'KITA', bars: 8, e: .45 },
  { id: 'build', n: 'YÜKSELİŞ', bars: 4, e: .7 },
  { id: 'drop', n: 'DROP', bars: 8, e: 1 },
  { id: 'break', n: 'MOLA', bars: 4, e: .35 },
  { id: 'final', n: 'FİNAL DROP', bars: 8, e: 1.15 },
  { id: 'end', n: 'KAPANIŞ', bars: 2, e: .3 }
];
const BARS = SECTIONS.reduce((s, x) => s + x.bars, 0), SONG = BARS * 4 * BEAT;   // 76 sn
const secAtBar = (() => { const a = []; SECTIONS.forEach(sc => { for (let i = 0; i < sc.bars; i++) a.push({ sc, k: i }); }); return a; })();
function secAt(ms) { const b = clamp(Math.floor(ms / (4 * BEAT)), 0, BARS - 1); return secAtBar[b]; }

/* ---------- belirlenimci nota çizelgesi ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 16 adımlık ritim kalıpları: '1' tek nota, '2' iki tuşa birlikte basılan akor
// Kalıplar yalnız 8'lik (250 ms) ve daha seyrek: hiçbir zorlukta 16'lık yok → notalar asla üst üste binmez.
// Şarkı boyunca kolaydan zora: giriş/kıta seyrek dörtlükler, yükseliş sıklaşır, drop ve final 8'likler + akorlar.
const PAT = {
  kolay: {
    intro: ['1.......1.......'], verse: ['1.......1.......', '1...1...1.......', '1.......1...1...'],
    build: ['1...1...1...1...', '1...1...1...1...', '1...1...1...1...', '1...1...1.1.1...'],
    drop: ['1...1...1...1...', '1...1...1.1.1...', '1.1.1...1...1...'], break: ['1.......1.......', '1...........1...'],
    final: ['1...1.1.1...1...', '1.1.1...1.1.1...', '2...1...1...1...', '1...1...2...1.1.'], end: ['1...1...1.......', '2...............']
  },
  normal: {
    intro: ['1.......1.......', '1...1...........'], verse: ['1...1...1...1...', '1...1...1.......', '1.......1...1...', '1...1...1...1.1.'],
    build: ['1...1...1...1...', '1...1...1.1.1...', '1.1.1...1.1.1...', '1.1.1.1.1.1.1.1.'],
    drop: ['1.1.1...1.1.1...', '2...1.1.1...1.1.', '1...1.1.1.1.1...', '1.1...1.1.1.2...'], break: ['1.......1...1...', '1...1.......1...'],
    final: ['1.1.1.1.1.1.1.1.', '2...1.1.1.1.2...', '1.1.1.1.2...1.1.', '1.1.2...1.1.1.1.'], end: ['1...1...1.1.1...', '2...............']
  },
  zor: {
    intro: ['1...1...1...1...', '1.......1...1...'], verse: ['1...1.1.1...1.1.', '1.1.1...1.1.1...', '1...1.1.1.1.1...'],
    build: ['1.1.1...1.1.1...', '1.1.1.1.1.1.1.1.', '1.1.1.1.1.1.1.1.', '1.1.1.1.2.1.2.1.'],
    drop: ['2.1.1.1.2.1.1.1.', '1.1.2.1.1.1.2.1.', '2.1.1.1.1.1.2...', '1.1.1.1.2.1.1.1.'], break: ['1...1...1.1.1...', '1.1...1.1...1.1.'],
    final: ['2.1.1.1.2.1.1.1.', '1.1.2.1.1.2.1.1.', '2.1.2.1.1.1.2.1.', '1.2.1.1.2.1.1.1.'], end: ['1.1.1.1.1.1.2...', '2.......2.......']
  }
};
// kayma hızı bölüme göre artar (notanın kendi bölümünün hızıyla gelir; sonraki nota hep daha geride kalır, sollamaz)
const SEC_TR = { intro: 1.3, verse: 1.15, build: .95, drop: .9, break: 1.05, final: .8, end: 1 };
const CHORDS = [[1, 0], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
function makeChart(seed, diff) {
  const R = rng(seed * 7919 + diff.length * 31), P = PAT[diff] || PAT.normal, notes = [];
  let last = -1, motif = 0, mk = 0;
  const pick = () => {
    // yön seçimi: kısa motifler (merdiven, zikzak, karşılıklı) + tekrar sınırlı rastgele
    if (mk <= 0) { motif = Math.floor(R() * 4); mk = 3 + Math.floor(R() * 5); }
    mk--;
    let d;
    if (motif === 0) d = (last + 1 + 4) % 4;
    else if (motif === 1) d = last === 2 ? 3 : last === 3 ? 2 : (R() < .5 ? 2 : 3);
    else if (motif === 2) d = last === 0 ? 1 : last === 1 ? 0 : (R() < .5 ? 0 : 1);
    else { d = Math.floor(R() * 4); if (d === last && R() < .75) d = (d + 1 + Math.floor(R() * 3)) % 4; }
    last = d; return d;
  };
  for (let b = 0; b < BARS; b++) {
    const { sc, k } = secAtBar[b], list = P[sc.id];
    const pat = sc.id === 'build' ? list[Math.min(k, list.length - 1)] : (b === BARS - 1 ? list[list.length - 1] : list[Math.floor(R() * list.length)]);
    for (let s = 0; s < 16; s++) {
      const c = pat[s]; if (c !== '1' && c !== '2') continue;
      const t = Math.round((b * 16 + s) * STEP);
      if (c === '2') { const pr = CHORDS[Math.floor(R() * CHORDS.length)]; notes.push({ t, d: pr[0], ch: 1 }, { t, d: pr[1], ch: 1 }); last = pr[1]; }
      else notes.push({ t, d: pick() });
    }
  }
  // güvenlik: ekranda iki nota arası en az 64 px (nota çapı ≤ 38 px → arada ≥ 26 px boşluk); akor dışında daha yakın gelen nota çıkarılır
  const T0 = (DIFF[diff] || DIFF.normal).travel, out = [];
  notes.forEach(n => { const sc = secAt(n.t).sc, tr = T0 * (SEC_TR[sc.id] || 1); n.tr = tr; n.v = 400 / tr; const pv = out[out.length - 1]; if (pv && pv.t !== n.t && (n.t - pv.t) * Math.min(pv.v, n.v) < 64) return; out.push(n); });
  out.forEach((n, i) => { n.i = i; });
  return out;
}
const chartCache = new Map();
function chartOf(seed, diff) { const k = seed + ':' + diff; let c = chartCache.get(k); if (!c) { c = makeChart(seed, diff); if (chartCache.size > 6) chartCache.clear(); chartCache.set(k, c); } return c; }

/* ---------- puanlama (yönetici) ---------- */
function blankStat() { return { sc: 0, cb: 0, mx: 0, p: 0, gr: 0, go: 0, ms: 0, wr: 0, last: 0, lastAt: 0, big: 0, bigAt: 0, hist: [] }; }
function applyJ(d, pi, n, j, H) {
  const S = d.S[pi], J = d.J[pi]; if (!S || !J || n < 0 || n >= J.length || J[n]) return false;
  J[n] = j;
  if (j >= 1 && j <= 3) {
    S.sc += PTS[j]; S.cb++; if (S.cb > S.mx) S.mx = S.cb;
    if (j === 1) S.p++; else if (j === 2) S.gr++; else S.go++;
    const bn = comboBonus(S.cb); if (bn) { S.sc += bn; S.big = S.cb; S.bigAt = H.now; }
  } else { S.ms++; S.cb = 0; }
  S.last = j; S.lastAt = H.now; S.hist.push([n, j]); if (S.hist.length > 14) S.hist.shift();
  H.dirty(); return true;
}
function judgeOf(dt, win) { const a = Math.abs(dt); return a <= win[0] ? 1 : a <= win[1] ? 2 : a <= win[2] ? 3 : 0; }

/* ---------- istemci: ses motoru (müzik + vuruş sesleri) ---------- */
const AU = { ac: null, out: null, mus: null, fx: null, noise: null, acStart: 0, anchored: false, key: '', step: 0, timer: 0, lastDraw: 0, off: null, prevBus: null,
  volM: +(localStorage.getItem('cf.rr.mvol') || 1), volF: +(localStorage.getItem('cf.rr.fvol') || 1), cal: +(localStorage.getItem('cf.rr.cal') || 0) };
const Sound = () => window.CFX && window.CFX.Sound;
function auInit() {
  const S = Sound(); if (!S) return false;
  if (!S.ctx) { try { S.init(); } catch { /* */ } }
  if (!S.ctx) return false;
  if (AU.ac !== S.ctx) {
    AU.ac = S.ctx;
    AU.out = AU.ac.createGain(); AU.out.connect(S.master || AU.ac.destination);
    AU.mus = AU.ac.createGain(); AU.mus.gain.value = AU.volM; AU.mus.connect(AU.out);
    AU.fx = AU.ac.createGain(); AU.fx.gain.value = AU.volF; AU.fx.connect(AU.out);
    const len = AU.ac.sampleRate, b = AU.ac.createBuffer(1, len, len), ch = b.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    AU.noise = b; AU.anchored = false;
  }
  if (AU.ac.state === 'suspended') { try { AU.ac.resume(); } catch { /* */ } }
  return AU.ac.state === 'running';
}
const latency = () => (AU.ac ? ((AU.ac.outputLatency || 0) + (AU.ac.baseLatency || 0)) * 1000 : 0);
// performance.now ↔ ses saati eşlemesi (ses saati kaba adımlarla ilerlediği için düzgünleştirilir)
function auOff() {
  if (!AU.ac) return null;
  const m = AU.ac.currentTime * 1000 - performance.now();
  if (AU.off == null || Math.abs(m - AU.off) > 40) AU.off = m; else AU.off += (m - AU.off) * .05;
  return AU.off;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function env(g, t, a, peak, dur, tail = .01) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(tail * peak + 0.0001, t + dur); }
function osc(type, f, t, dur, peak, dest, a = .005, filt) {
  const c = AU.ac, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  env(g, t, a, peak, dur); let n = o;
  if (filt) { const bq = c.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = filt; o.connect(bq); n = bq; }
  n.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05); return o;
}
function noise(t, dur, peak, type, freq, dest, q = 1) {
  const c = AU.ac, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AU.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, .002, peak, dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  return { f, g };
}
function kick(t, v = 1) { const c = AU.ac, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .13); env(g, t, .003, .95 * v, .32); o.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + .4); }
const ROOTS = [45, 41, 48, 43];                                  // Am – F – C – G
const TRIAD = r => (r === 45 ? [57, 60, 64] : r === 41 ? [53, 57, 60] : r === 48 ? [55, 60, 64] : [55, 59, 62]);
const LEADOFF = [12, 0, 3, 7];                                   // ↑ tiz, ↓ pes, ← , →
function schedStep(step, t, chart, ni) {
  const bar = Math.floor(step / 16), s = step % 16; if (bar >= BARS) return ni;
  const { sc, k } = secAtBar[bar], root = ROOTS[bar % 4], e = sc.e, id = sc.id;
  // davul
  const four = id === 'drop' || id === 'final' || id === 'verse' || (id === 'build' && k >= 1);
  if (s % 4 === 0 && (four || (id === 'intro' && s % 8 === 0) || (id === 'end' && s === 0) || (id === 'break' && s === 0 && k % 2 === 0))) kick(t, id === 'verse' ? .8 : 1);
  if ((s === 4 || s === 12) && (id === 'verse' || id === 'drop' || id === 'final')) noise(t, .16, .45, 'bandpass', 1700, AU.mus, .8);
  if (id === 'build') { const every = k < 2 ? 4 : k < 3 ? 2 : 1; if (s % every === 0) noise(t, .09, .18 + .1 * k + s / 80, 'bandpass', 1800 + k * 300, AU.mus, .9); }
  if (s % 2 === 1 && (id !== 'intro' || k >= 2) && id !== 'end') noise(t, .045, id === 'drop' || id === 'final' ? .16 : .1, 'highpass', 7500, AU.mus);
  if ((id === 'drop' || id === 'final') && s % 4 === 2) noise(t, .07, .1, 'highpass', 9000, AU.mus);
  // bas
  if ((id === 'drop' || id === 'final') && s % 2 === 0) osc('sawtooth', mtof(root - 12 + (s % 8 === 6 ? 12 : 0)), t, .2, .22, AU.mus, .004, 500);
  else if (id === 'verse' && (s === 0 || s === 6 || s === 10)) osc('sawtooth', mtof(root - 12), t, .32, .2, AU.mus, .005, 380);
  // pad
  if (s === 0 && (id === 'intro' || id === 'verse' || id === 'break' || id === 'end' || id === 'build')) TRIAD(root).forEach(m => osc('triangle', mtof(m), t, 2 * (60 / BPM) * 2 - .05, .05, AU.mus, .25));
  if (s === 0 && (id === 'drop' || id === 'final')) TRIAD(root).forEach(m => osc('sawtooth', mtof(m), t, .5, .035, AU.mus, .01, 2400));
  // yükseliş süpürmesi + çarpma
  if (id === 'build' && k === 3 && s === 0) { const n = noise(t, 1.95, .28, 'highpass', 400, AU.mus); n.f.frequency.exponentialRampToValueAtTime(7000, t + 1.9); }
  if (s === 0 && k === 0 && (id === 'drop' || id === 'final' || id === 'end')) noise(t, 1.2, .22, 'highpass', 3500, AU.mus);
  // melodi: çizelgedeki notalarla aynı anda (vuruş = müzik)
  const tms = Math.round(step * STEP);
  while (ni < chart.length && chart[ni].t < tms) ni++;
  while (ni < chart.length && chart[ni].t === tms) {
    const n = chart[ni]; const m = root + 24 + LEADOFF[n.d] + (n.ch ? 0 : 0);
    osc('square', mtof(m), t, .17, .07 * (0.7 + e * .3), AU.mus, .004, 2600 + e * 1500);
    osc('triangle', mtof(m + 12), t, .12, .035, AU.mus, .003);
    ni++;
  }
  return ni;
}
function hitSfx(j) {
  if (!AU.ac || AU.ac.state !== 'running') return;
  const t = AU.ac.currentTime + .001;
  if (j === 1) { osc('sine', 1760, t, .09, .2, AU.fx); osc('sine', 2637, t + .02, .08, .1, AU.fx); }
  else if (j === 2) osc('sine', 1318, t, .08, .17, AU.fx);
  else if (j === 3) osc('triangle', 880, t, .07, .15, AU.fx);
  else { osc('square', 130, t, .12, .1, AU.fx, .003, 600); }
}
function countBeep(hi) { if (!AU.ac || AU.ac.state !== 'running') return; osc('sine', hi ? 1320 : 880, AU.ac.currentTime + .001, .15, .22, AU.fx); }
function auStop() {
  if (AU.timer) { clearInterval(AU.timer); AU.timer = 0; }
  AU.anchored = false; AU.key = '';
  const S = Sound(); if (S && S.ctx && AU.prevBus != null) { try { S.updateMusic(); } catch { /* */ } AU.prevBus = null; }
}
// şarkıyı yöneticinin saatine bağla ve ileriye dönük zamanla
function auSync(R, d) {
  const now = performance.now();
  AU.lastDraw = now;
  if (!auInit()) return;
  const key = R.playAt + ':' + d.seed;
  const want = AU.ac.currentTime + (d.t0 - R.now) / 1000;      // şarkının 0. anı (ses saati)
  if (AU.key !== key) { AU.key = key; AU.anchored = false; }
  if (!AU.anchored || Math.abs(want - AU.acStart) > (AU.ac.currentTime < AU.acStart ? .06 : .12)) {
    AU.acStart = want; AU.anchored = true;
    AU.step = Math.max(0, Math.ceil((AU.ac.currentTime + .02 - AU.acStart) / (STEP / 1000)));
    AU.ni = 0;
  }
  const S = Sound(); if (S && S.musicBus && AU.prevBus == null) { AU.prevBus = 1; S.musicBus.gain.setTargetAtTime(0, AU.ac.currentTime, .2); }
  if (!AU.timer) AU.timer = setInterval(() => {
    if (performance.now() - AU.lastDraw > 600 || !AU.ac) { auStop(); return; }
    const ch = AU.chart; if (!ch) return;
    while (AU.step < BARS * 16) {
      const t = AU.acStart + AU.step * STEP / 1000;
      if (t > AU.ac.currentTime + .14) break;
      if (t >= AU.ac.currentTime - .01) AU.ni = schedStep(AU.step, t, ch, AU.ni || 0); else { const tms = AU.step * STEP; while ((AU.ni || 0) < ch.length && ch[AU.ni].t <= tms) AU.ni++; }
      AU.step++;
    }
  }, 25);
}
// şarkı zamanı (ms): ses saati varsa ondan, yoksa yöneticinin saatinden. pt: performance.now tabanlı an
function songTime(R, d, pt) {
  const p = pt == null ? performance.now() : pt;
  if (AU.ac && AU.anchored && AU.ac.state === 'running') { const off = auOff(); return p + off - AU.acStart * 1000 - latency() - AU.cal; }
  return R.now - (performance.now() - p) - d.t0 - AU.cal;
}

/* ---------- istemci: girdi ---------- */
function L0(R) { const L = R.local; if (!L.rr) L.rr = { J: [], st: blankStat(), flash: [0, 0, 0, 0], pop: [], wrongAt: 0, gp: [0, 0, 0, 0], beatSeen: -1, cdSeen: 9, cal: 0 }; return L.rr; }
function press(R, dir, pt) {
  const d = R.d; if (!d || !d.seed || R.me < 0 || R.phase !== 'play') return;
  const L = L0(R), chart = chartOf(d.seed, d.diff), W = DIFF[d.diff].win, st = songTime(R, d, pt);
  L.flash[dir] = performance.now();
  if (st < -400 || st > SONG + 600) return;
  // aynı yönde, pencere içindeki en yakın değerlendirilmemiş nota
  let best = null, bd = 1e9, other = false;
  for (const n of chart) {
    if (n.t - st > W[2] + 10) break;
    if (L.J[n.i] || st - n.t > W[2]) continue;
    const dt = st - n.t;
    if (n.d === dir) { if (Math.abs(dt) < bd) { bd = Math.abs(dt); best = n; } } else if (Math.abs(dt) <= W[1]) other = true;
  }
  if (best) {
    const j = judgeOf(st - best.t, W);
    L.J[best.i] = j; localApply(L, j, R); R.send({ k: 'j', n: best.i, j, o: Math.round(st - best.t) });
    L.pop.push({ j, t: performance.now(), dt: Math.round(st - best.t) }); hitSfx(j);
  } else if (other) {   // yanlış tuş: combo sıfırlanır
    L.st.cb = 0; L.st.wr++; L.wrongAt = performance.now(); L.pop.push({ j: 5, t: performance.now() }); R.send({ k: 'w' }); hitSfx(4);
  }
}
function localApply(L, j, R) {
  const S = L.st;
  if (j >= 1 && j <= 3) { S.sc += PTS[j]; S.cb++; S.mx = Math.max(S.mx, S.cb); if (j === 1) S.p++; else if (j === 2) S.gr++; else S.go++; const bn = comboBonus(S.cb); if (bn) { S.sc += bn; S.big = S.cb; S.bigAt = performance.now(); R.sfx && R.sfx('star'); } }
  else { S.ms++; S.cb = 0; }
  S.last = j; S.lastAt = performance.now();
}
function autoMiss(R, d) {
  if (R.me < 0 || R.phase !== 'play') return;
  const L = L0(R), chart = chartOf(d.seed, d.diff), W = DIFF[d.diff].win, st = songTime(R, d);
  for (const n of chart) {
    if (n.t > st - W[2] - 5) break;
    if (!L.J[n.i]) { L.J[n.i] = 4; localApply(L, 4, R); R.send({ k: 'j', n: n.i, j: 4 }); L.pop.push({ j: 4, t: performance.now() }); }
  }
}
function pollPad(R) {
  const gps = navigator.getGamepads ? navigator.getGamepads() : []; if (!gps) return;
  const L = L0(R); const cur = [0, 0, 0, 0];
  for (const gp of gps) {
    if (!gp) continue;
    const b = i => gp.buttons[i] && gp.buttons[i].pressed;
    if (b(12) || b(3) || (gp.axes[1] || 0) < -.6) cur[0] = 1;
    if (b(13) || b(0) || (gp.axes[1] || 0) > .6) cur[1] = 1;
    if (b(14) || b(2) || (gp.axes[0] || 0) < -.6) cur[2] = 1;
    if (b(15) || b(1) || (gp.axes[0] || 0) > .6) cur[3] = 1;
  }
  cur.forEach((v, i) => { if (v && !L.gp[i]) press(R, i); L.gp[i] = v; });
}
const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };

/* ---------- yerleşim ---------- */
const STAGE_H = 318;
function spots(n) {
  if (n === 1) return [[300, 268]];
  const out = [], w = n <= 4 ? 380 : 470;
  for (let i = 0; i < n; i++) { const x = 300 - w / 2 + (n === 1 ? w / 2 : i * w / (n - 1)); out.push([x, n > 4 ? (i % 2 ? 282 : 258) : 270]); }
  return out;
}
function laneRects(n, me, pads) {
  const top = STAGE_H + 6, bot = pads ? 506 : 594, H = bot - top, out = [];
  if (me < 0) { const h = Math.min(56, (H - (n - 1) * 3) / n); for (let i = 0; i < n; i++) out[i] = { y: top + i * (h + 3), h, big: h > 40 }; return out; }
  const others = n - 1, hm = clamp(H - others * 26 - others * 3 - 4, 58, 84), ho = others ? Math.min(46, (H - hm - 4 - others * 3) / others) : 0;
  let y = top;
  for (let i = 0; i < n; i++) { if (i === me) continue; out[i] = { y, h: ho, big: ho > 40 }; y += ho + 3; }
  out[me] = { y: bot - hm, h: hm, big: true, me: true };
  return out;
}
const TX = 112, SPAWN_X = 512, PANEL_X = 524;

/* ---------- çizim yardımcıları ---------- */
function arrowNote(g, x, y, r, dir, alpha, glow) {
  const D0 = DIRS[dir];
  g.save(); g.globalAlpha = alpha;
  if (glow) { g.shadowColor = D0.c; g.shadowBlur = r * .9; }
  D.rr(g, x - r, y - r, r * 2, r * 2, r * .42, shade(D0.c, -.55), D0.c, Math.max(2, r * .16));
  g.shadowBlur = 0;
  g.translate(x, y); g.rotate([-Math.PI / 2, Math.PI / 2, Math.PI, 0][dir]);
  g.fillStyle = '#ffffff'; g.beginPath(); const a = r * .62;
  g.moveTo(a, 0); g.lineTo(-a * .1, -a * .78); g.lineTo(-a * .1, -a * .3); g.lineTo(-a * .85, -a * .3); g.lineTo(-a * .85, a * .3); g.lineTo(-a * .1, a * .3); g.lineTo(-a * .1, a * .78); g.closePath(); g.fill();
  g.restore();
}
let bgCache = null;
function stageBg() {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas'); c.width = WW; c.height = STAGE_H; const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, STAGE_H); sky.addColorStop(0, '#07021a'); sky.addColorStop(.6, '#1b0840'); sky.addColorStop(1, '#2a0f55'); g.fillStyle = sky; g.fillRect(0, 0, WW, STAGE_H);
  // tavan kafesi (truss)
  g.strokeStyle = '#3a3358'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 22); g.lineTo(570, 22); g.moveTo(30, 34); g.lineTo(570, 34); g.stroke();
  for (let x = 30; x < 570; x += 18) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 9, 34); g.lineTo(x + 18, 22); g.stroke(); }
  // hoparlör kuleleri
  [[8, 72], [520, 72]].forEach(([x, y]) => { D.rr(g, x, y, 72, 200, 8, '#14101f', '#2d2640', 3); for (let k = 0; k < 4; k++) { D.circle(g, x + 36, y + 30 + k * 46, 18, '#0b0812', '#3c3456', 3); D.circle(g, x + 36, y + 30 + k * 46, 7, '#2a2340'); } });
  // sahne zemini (yükseltilmiş altıgen)
  g.beginPath(); g.moveTo(110, 220); g.lineTo(490, 220); g.lineTo(560, 300); g.lineTo(40, 300); g.closePath();
  const fl = g.createLinearGradient(0, 220, 0, 300); fl.addColorStop(0, '#2a2246'); fl.addColorStop(1, '#151027'); g.fillStyle = fl; g.fill();
  g.strokeStyle = '#7a5cff'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#0d0a1a'; g.beginPath(); g.moveTo(40, 300); g.lineTo(560, 300); g.lineTo(560, 314); g.lineTo(40, 314); g.closePath(); g.fill();
  bgCache = c; return c;
}

/* ---------- mini oyun tanımı ---------- */
const ritim = {
  id: 'ritim', name: 'Ritim Arenası', icon: '🎧', color: '#ff4fd8', kind: 'ui', dur: Math.ceil((LEAD + SONG + SHOW_RES + 1500) / 1000), joy: false, btn: null,
  desc: 'NEON BEAT ARENA! Oklar sağdan hedef dairesine kayar: tam daireye geldiğinde aynı yöne bas. PERFECT 100 · GREAT 70 · GOOD 40. Arka arkaya isabet COMBO yapar (10/20/30\'da bonus); kaçırmak ya da yanlış tuş combo\'yu sıfırlar. Herkes aynı şarkıyı ve aynı notaları çalar.',
  ctl: { touch: 'Alttaki 4 ok düğmesine dokun', key: 'Ok tuşları (ya da WASD / IJKL) · Gamepad: yön tuşları · [ ] gecikme ayarı' },
  init(H) {
    const diff = DIFF[H.diff] ? H.diff : 'normal', seed = 1 + Math.floor(Math.random() * 1e6), chart = chartOf(seed, diff);
    return { seed, diff, t0: 0, nN: chart.length, S: Array.from({ length: H.n }, blankStat), J: Array.from({ length: H.n }, () => new Array(chart.length).fill(0)), bt: {}, fin: 0 };
  },
  start(d, H) { d.t0 = H.now + LEAD; },
  act(d, pi, a, H) {
    if (!d.t0) return;
    if (a.k === 'j') {
      const n = a.n | 0, j = a.j | 0, chart = chartOf(d.seed, d.diff); if (!chart[n] || j < 1 || j > 4) return;
      // makul zaman kontrolü: notanın zamanından çok uzakta gelen isabet sayılmaz
      if (j <= 3 && Math.abs(H.now - (d.t0 + chart[n].t)) > 2500) return;
      applyJ(d, pi, n, j, H);
    } else if (a.k === 'w') { const S = d.S[pi]; if (S) { S.cb = 0; S.wr++; S.last = 5; S.lastAt = H.now; H.dirty(); } }
  },
  tick(d, H) {
    if (!d.t0) return;
    const st = H.now - d.t0, chart = chartOf(d.seed, d.diff);
    // bağlantısı kopan/yanıt vermeyen oyuncu: geçmiş notaları yönetici MISS sayar (bol pay bırakır)
    for (let pi = 0; pi < H.n; pi++) {
      if (H.ai(pi)) continue;
      const J = d.J[pi];
      for (const n of chart) { if (n.t > st - 1600) break; if (!J[n.i]) applyJ(d, pi, n.i, 4, H); }
    }
    if (st > SONG + 400 && !d.fin) { d.fin = H.now; H.dirty(); }
  },
  bot(d, pi, H) {
    if (!d.t0) return null;
    // beceri: her bot farklı (sapma ve kaçırma olasılığı); çizelgeyi takip eder, hile yok
    const b = d.bt[pi] || (d.bt[pi] = { sig: [26, 40, 58, 74, 34, 50, 66, 30][pi % 8] * (d.diff === 'zor' ? 1.15 : d.diff === 'kolay' ? .85 : 1), miss: [.02, .05, .09, .13, .04, .07, .11, .03][pi % 8] * (d.diff === 'zor' ? 1.6 : 1), plan: new Map(), k: 0 });
    const st = H.now - d.t0, chart = chartOf(d.seed, d.diff), W = DIFF[d.diff].win, J = d.J[pi];
    for (let i = b.k; i < chart.length; i++) {
      const n = chart[i]; if (n.t > st + 400) break;
      if (J[n.i]) { if (i === b.k) b.k++; continue; }
      let off = b.plan.get(n.i);
      if (off == null) { const u = Math.random(), v = Math.random(); off = Math.random() < b.miss + (n.ch ? .05 : 0) + (st > 0 && secAt(n.t).sc.id === 'final' ? .03 : 0) ? 9999 : Math.sqrt(-2 * Math.log(u + 1e-9)) * Math.cos(TAU * v) * b.sig; b.plan.set(n.i, off); }
      if (off >= 9999) continue;                                // bu notayı kaçıracak (yönetici MISS sayar)
      if (st >= n.t + off) { const j = judgeOf(off, W); if (j) applyJ(d, pi, n.i, j, H); else applyJ(d, pi, n.i, 4, H); }
    }
    // bot kaçırdığı notaları da zamanı geçince MISS olarak işler
    for (const n of chart) { if (n.t > st - W[2] - 20) break; if (!J[n.i]) applyJ(d, pi, n.i, 4, H); }
    return null;
  },
  done(d, H) { return !!d.fin && H.now - d.fin > SHOW_RES; },
  score(d) {
    const N = Math.max(1, d.nN);
    const acc = S => (S.p + S.gr * .7 + S.go * .4) / N;
    return {
      pts: d.S.map(S => S.sc + S.mx * 5 + Math.min(.99, acc(S) * .9 + Math.min(.09, S.mx / 2000) - Math.min(.05, S.ms / 10000))),
      lab: d.S.map(S => `${(S.sc + S.mx * 5).toLocaleString('tr-TR')} puan · %${Math.round(acc(S) * 100)} · en iyi ${S.mx}x`)
    };
  },
  snap(d, H) {
    return { seed: d.seed, diff: d.diff, t0: d.t0, nN: d.nN, fin: d.fin ? 1 : 0, now: H.now,
      s: d.S.map(S => [S.sc, S.cb, S.mx, S.p, S.gr, S.go, S.ms, S.last, Math.max(0, Math.round(H.now - S.lastAt)), S.big, Math.max(0, Math.round(H.now - S.bigAt)), S.hist.slice(-10), S.wr]) };
  },
  btnReady() { return true; },
  key(R, code, e) {
    if (code === 'BracketLeft' || code === 'BracketRight' || code === 'Minus' || code === 'Equal') {
      AU.cal = clamp(AU.cal + (code === 'BracketRight' || code === 'Equal' ? 10 : -10), -250, 250); try { localStorage.setItem('cf.rr.cal', AU.cal); } catch { /* */ }
      R.toast && R.toast(`Gecikme ayarı: ${AU.cal > 0 ? '+' : ''}${AU.cal} ms`); return true;
    }
    const dir = KEYMAP[code]; if (dir == null) return false;
    if (e && e.repeat) return true;                              // basılı tutmak puan getirmez
    press(R, dir, e && e.timeStamp ? e.timeStamp : performance.now());
    return true;
  },
  tap(R, x, y) {
    const pads = coarse() || R.local.rrPads;
    if (y < 34 && x > 360) { ritimHud(R, x); return; }
    if (pads && y > 512) { const dir = [2, 1, 0, 3][clamp(Math.floor(x / 150), 0, 3)]; R.local.rrPads = true; press(R, dir); }
  },
  draw(g, R) { drawRitim(g, R); }
};
function ritimHud(R, x) {
  if (x > 520) { AU.volM = AU.volM > .7 ? .5 : AU.volM > .3 ? 0 : 1; if (AU.mus) AU.mus.gain.value = AU.volM; try { localStorage.setItem('cf.rr.mvol', AU.volM); } catch { /* */ } R.toast && R.toast(`🎵 Müzik: %${Math.round(AU.volM * 100)}`); }
  else if (x > 450) { AU.volF = AU.volF > .7 ? .5 : AU.volF > .3 ? 0 : 1; if (AU.fx) AU.fx.gain.value = AU.volF; try { localStorage.setItem('cf.rr.fvol', AU.volF); } catch { /* */ } R.toast && R.toast(`🔔 Nota sesi: %${Math.round(AU.volF * 100)}`); }
  else { AU.cal = AU.cal >= 200 ? -100 : AU.cal + 20; try { localStorage.setItem('cf.rr.cal', AU.cal); } catch { /* */ } R.toast && R.toast(`⏱ Gecikme: ${AU.cal > 0 ? '+' : ''}${AU.cal} ms (erken sayılıyorsan artır)`); }
}

/* ---------- çizim ---------- */
const fxParts = [], dbg = {};
function drawRitim(g, R) {
  const d = R.d || {}, n = R.pl.length, me = R.me, t = R.t;
  if (!d.seed) { g.fillStyle = '#07021a'; g.fillRect(0, 0, WW, WW); return; }
  const chart = chartOf(d.seed, d.diff), W = DIFF[d.diff].win, travel = DIFF[d.diff].travel;
  AU.chart = chart;
  if (R.phase === 'play') auSync(R, d);
  const st = d.t0 ? songTime(R, d) : -LEAD, L = me >= 0 ? L0(R) : null;
  dbg.st = st; dbg.L = L; dbg.chart = chart; dbg.R = R;
  if (L && R.phase === 'play') { autoMiss(R, d); pollPad(R); }
  const beatPh = st >= 0 ? (st % BEAT) / BEAT : 0, pulse = st >= 0 && st < SONG ? Math.pow(1 - beatPh, 3) : 0;
  const sec = st >= 0 && st < SONG ? secAt(st) : null, E = sec ? sec.sc.e : (st >= SONG ? .2 : .1);
  const S = i => { const a = (d.s || [])[i] || []; return i === me && L ? Object.assign({}, L.st, { remote: a }) : { sc: a[0] || 0, cb: a[1] || 0, mx: a[2] || 0, p: a[3] || 0, gr: a[4] || 0, go: a[5] || 0, ms: a[6] || 0, last: a[7] || 0, lastAge: a[8] == null ? 1e9 : a[8], big: a[9] || 0, bigAge: a[10] == null ? 1e9 : a[10], hist: a[11] || [], wr: a[12] || 0 }; };
  const nowP = performance.now();

  /* ---- SAHNE ---- */
  g.drawImage(stageBg(), 0, 0);
  // lazerler
  g.save(); g.globalCompositeOperation = 'lighter';
  const nl = Math.round(2 + E * 5);
  for (let k = 0; k < nl; k++) {
    const side = k % 2 ? 1 : -1, ox = side < 0 ? 40 : 560, a = Math.PI / 2 + side * (.25 + .5 * Math.sin(t / (900 - E * 300) + k * 1.3));
    const col = ['#ff3bd4', '#3bf0ff', '#7dff5a', '#ffe14a'][k % 4];
    g.strokeStyle = col; g.globalAlpha = (.18 + .3 * E) * (.6 + .4 * pulse); g.lineWidth = 2 + 2 * pulse;
    g.beginPath(); g.moveTo(ox, 28); g.lineTo(ox + Math.cos(a) * 700, 28 + Math.sin(a) * 700); g.stroke();
  }
  // spot ışıkları
  for (let k = 0; k < 4; k++) { const x = 150 + k * 100 + Math.sin(t / 700 + k) * 50, gr = g.createLinearGradient(0, 30, 0, 300); gr.addColorStop(0, `rgba(255,255,255,${.12 + .12 * E})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.globalAlpha = 1; g.beginPath(); g.moveTo(150 + k * 100 - 6, 30); g.lineTo(150 + k * 100 + 6, 30); g.lineTo(x + 46, 300); g.lineTo(x - 46, 300); g.closePath(); g.fill(); }
  g.restore();
  // LED duvar: BPM'e göre dalga ve ses çubukları
  D.rr(g, 150, 46, 300, 118, 10, '#05030c', '#4a3a8a', 3);
  g.save(); g.beginPath(); g.rect(154, 50, 292, 110); g.clip();
  const hue = (t / 40) % 360;
  for (let k = 0; k < 24; k++) {
    const amp = (.25 + .75 * E) * (.35 + .65 * Math.abs(Math.sin(k * 1.7 + st / 180))) * (.55 + .45 * pulse);
    const h = 8 + amp * 92, x = 158 + k * 12;
    const gr = g.createLinearGradient(0, 158 - h, 0, 158); gr.addColorStop(0, `hsl(${(hue + k * 9) % 360},100%,65%)`); gr.addColorStop(1, `hsl(${(hue + k * 9 + 60) % 360},100%,40%)`);
    g.fillStyle = gr; g.fillRect(x, 158 - h, 9, h);
  }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath();
  for (let x = 154; x <= 446; x += 4) { const y = 82 + Math.sin(x / 14 + st / 120) * 14 * (.3 + E) * (.6 + .4 * pulse); x === 154 ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke();
  const label = st < 0 ? 'HAZIR OL' : sec ? sec.sc.n : 'FİNAL';
  D.text(g, label, 300, 66, 15, '#ffffff', 'rgba(0,0,0,.6)', `900 ${FONT_B}`);
  g.restore();
  // DJ kabini
  D.rr(g, 236, 176, 128, 50, 10, '#1d1733', '#ff4fd8', 3);
  for (let k = 0; k < 2; k++) { const cx = 268 + k * 64; D.circle(g, cx, 196, 14, '#0c0a16', '#5a4a8a', 2); g.save(); g.translate(cx, 196); g.rotate(st / 300 * (k ? -1 : 1)); g.fillStyle = '#9a88d0'; g.fillRect(-1.5, -12, 3, 8); g.restore(); }
  for (let k = 0; k < 6; k++) D.circle(g, 290 + k * 4, 212, 1.8, `hsl(${(hue + k * 40) % 360},100%,60%)`);
  // DJ (yalnız süs)
  { const bob = pulse * 4; D.circle(g, 300, 160 - bob, 13, '#ffd9b3', '#1b1036', 2); g.strokeStyle = '#ff4fd8'; g.lineWidth = 4; g.beginPath(); g.arc(300, 158 - bob, 15, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); D.circle(g, 286, 160 - bob, 4.5, '#ff4fd8'); D.circle(g, 314, 160 - bob, 4.5, '#ff4fd8'); D.rr(g, 288, 172 - bob, 24, 8, 3, '#3a2a6a'); const arm = Math.sin(st / 250) * 8; g.strokeStyle = '#ffd9b3'; g.lineWidth = 3; g.beginPath(); g.moveTo(290, 176); g.lineTo(272, 190 + arm); g.moveTo(310, 176); g.lineTo(328, 190 - arm); g.stroke(); }
  // zemin LED çizgileri
  g.save(); g.globalAlpha = .35 + .4 * pulse;
  for (let k = 0; k < 7; k++) { const x0 = 110 + k * 63, x1 = 40 + k * 86.7; g.strokeStyle = `hsl(${(hue + k * 50) % 360},100%,60%)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, 222); g.lineTo(x1, 298); g.stroke(); }
  g.restore();
  // karakterler
  const pos = spots(n);
  const ranks = (() => { const sc = R.pl.map((_, i) => S(i).sc); return sc.map(v => sc.filter(w => w > v).length); })();
  const finished = d.fin || st > SONG;
  for (let i = 0; i < n; i++) {
    const [x, y] = pos[i], s = S(i), p = R.pl[i] || {}, col = p.color || '#fff';
    const lastAge = i === me && L ? nowP - (L.st.lastAt || 0) : s.lastAge, last = i === me && L ? L.st.last : s.last;
    const comboK = clamp(s.cb / 30, 0, 1);
    // ayak altı ışık halkası (combo arttıkça büyür)
    g.save(); g.globalCompositeOperation = 'lighter';
    D.glow(g, x, y + 16, 30 + 26 * comboK + 10 * pulse, col + (comboK > .5 ? 'cc' : '88'));
    g.restore();
    D.ell(g, x, y + 16, 30, 10, null, 0, col, 2 + 2 * pulse);
    let z = 0, rot, mood = null, bob = Math.abs(Math.sin(beatPh * Math.PI)) * (2 + 3 * E), h = Math.PI / 2;
    if (lastAge < 220 && last >= 1 && last <= 3) { z = (last === 1 ? 16 : last === 2 ? 10 : 6) * Math.sin(lastAge / 220 * Math.PI); mood = 'happy'; }
    else if (lastAge < 420 && (last === 4 || last === 5)) { rot = Math.sin(lastAge / 50) * .25; mood = 'dizzy'; }
    else if (s.cb >= 10) { rot = Math.sin(st / BEAT * Math.PI) * .12 * (1 + comboK); h = Math.PI / 2 + Math.sin(st / BEAT * Math.PI) * .6; }
    const bigAge = i === me && L ? nowP - (L.st.bigAt || -1e9) : s.bigAge;
    if (bigAge < 700) { rot = bigAge / 700 * TAU; z = Math.max(z, 18 * Math.sin(bigAge / 700 * Math.PI)); mood = 'happy'; }
    if (finished) { if (ranks[i] === 0) { z = Math.abs(Math.sin(t / 180)) * 16; mood = 'happy'; rot = Math.sin(t / 260) * .2; } else if (ranks[i] === n - 1 && n > 1) { mood = 'dizzy'; rot = .25 + Math.sin(t / 600) * .05; z = 0; } }
    drawPawn(g, { x, y, z, col, an: p.an, t, h, bob, rot, mood, s: n > 6 ? .9 : 1.05, ring: i === me ? '#fff' : null, label: i === me ? 'SEN' : null, hat: finished && ranks[i] === 0 ? 'crown' : null });
    if (s.cb >= 5) D.text(g, `${s.cb}x`, x, y - 48 - z, 12, s.cb >= 30 ? '#ffe14a' : s.cb >= 20 ? '#ff7ad9' : s.cb >= 10 ? '#7dfcff' : '#ffffff', '#1b1036', `900 ${FONT_B}`);
  }
  // seyirciler (önde, dekoratif silüetler)
  for (let k = 0; k < 22; k++) {
    const x = 6 + k * 27.5, jump = (k % 3 === 0 ? pulse : Math.abs(Math.sin(st / BEAT * Math.PI + k))) * (2 + 8 * E);
    g.fillStyle = k % 2 ? '#120a26' : '#170d30'; D.circle(g, x, 304 - jump, 10, g.fillStyle); g.fillRect(x - 11, 310 - jump, 22, 14);
    if (E > .6 && k % 4 === 1) { g.strokeStyle = g.fillStyle; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 6, 306 - jump); g.lineTo(x - 12, 288 - jump - pulse * 6); g.moveTo(x + 6, 306 - jump); g.lineTo(x + 12, 288 - jump - pulse * 6); g.stroke(); }
  }
  // konfeti (drop başlarında)
  if (sec && (sec.sc.id === 'drop' || sec.sc.id === 'final') && sec.k % 2 === 0 && beatPh < .08 && Math.random() < .5) for (let k = 0; k < 10; k++) fxParts.push({ x: 40 + Math.random() * 520, y: 30, vx: (Math.random() - .5) * 60, vy: 40 + Math.random() * 80, c: ['#ff4fd8', '#3bf0ff', '#ffe14a', '#7dff5a'][k % 4], l: 2.2, r: Math.random() * TAU });

  /* ---- ÜST BİLGİ ---- */
  const prog = clamp(st / SONG, 0, 1);
  D.rr(g, 8, 6, 232, 24, 12, 'rgba(10,4,30,.82)', '#4a3a8a', 2);
  D.rr(g, 12, 23, 224 * prog, 4, 2, '#ff4fd8');
  const left = Math.max(0, Math.ceil((SONG - Math.max(0, st)) / 1000));
  D.text(g, `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${BPM} BPM · ${DIFF[d.diff].name}`, 124, 15, 11, '#fff', null, `900 ${FONT_B}`);
  // ses / gecikme düğmeleri
  [['⏱', `${AU.cal > 0 ? '+' : ''}${AU.cal}`, 400], ['🔔', `${Math.round(AU.volF * 100)}`, 484], ['🎵', `${Math.round(AU.volM * 100)}`, 556]].forEach(([ic, v, x]) => { D.rr(g, x - 36, 6, 70, 24, 12, 'rgba(10,4,30,.82)', '#4a3a8a', 2); D.text(g, `${ic} ${v}`, x, 18, 11, '#fff', null, `900 ${FONT_B}`); });

  /* ---- NOTA HATLARI ---- */
  const pads = coarse() || !!R.local.rrPads, rects = laneRects(n, me, pads);
  const trMax = travel * 1.3;
  g.fillStyle = 'rgba(5,2,15,.92)'; g.fillRect(0, STAGE_H, WW, WW - STAGE_H);
  for (let i = 0; i < n; i++) {
    const r = rects[i]; if (!r) continue;
    const p = R.pl[i] || {}, col = p.color || '#fff', s = S(i), cy = r.y + r.h / 2, big = r.big, nr = clamp(r.h * .3, 8, 19);
    D.rr(g, 2, r.y, WW - 4, r.h, 10, i === me ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.035)', col + (i === me ? 'ff' : '88'), i === me ? 2.5 : 1.2);
    // oyuncu paneli (sol)
    emoji(g, AEM[p.an] || '🙂', 18, cy - (big ? 8 : 0), big ? 20 : 14);
    if (big) D.text(g, (p.name || '').slice(0, 7), 46, cy + 14, 9, col, null, `900 ${FONT_B}`);
    D.text(g, s.sc.toLocaleString('tr-TR'), big ? 48 : 52, cy - (big ? 6 : 0), big ? 13 : 11, '#ffffff', null, `900 ${FONT_B}`);
    // hedef dairesi (ritimle nefes alır)
    const tr = nr * (1.08 + .12 * pulse);
    const lastAge = i === me && L ? nowP - (L.st.lastAt || 0) : s.lastAge, last = i === me && L ? L.st.last : s.last;
    if (lastAge < 160 && last >= 1 && last <= 3) D.glow(g, TX, cy, tr * 2.6, JCOL[last] + 'aa');
    D.circle(g, TX, cy, tr, 'rgba(0,0,0,.35)', lastAge < 140 && last >= 4 ? '#ff5a7a' : '#ffffff', big ? 3 : 2);
    D.circle(g, TX, cy, tr * .55, null, 'rgba(255,255,255,.35)', 1.5);
    // yaklaşan notaya göre hedef vurgusu
    // notalar
    const hidden = new Set(); if (i === me && L) { /* kendi değerlendirmen */ } else (s.hist || []).forEach(([ni, j]) => { if (j <= 3) hidden.add(ni); });
    g.save(); g.beginPath(); g.rect(TX - nr * 2, r.y, PANEL_X - (TX - nr * 2), r.h); g.clip();
    let nearT = 1e9;
    for (const nt of chart) {
      const dtm = nt.t - st; if (dtm > trMax + 80) break; if (dtm > nt.tr + 80) continue; if (dtm < -W[2] - 120) continue;
      const judged = i === me && L ? L.J[nt.i] : 0;
      if (judged && judged <= 3) continue; if (hidden.has(nt.i)) continue;
      const x = TX + dtm * (SPAWN_X - TX) / nt.tr, missed = dtm < -W[2] || judged === 4;
      if (missed) continue;   // kaçan nota hedefte kalıp sıradakinin üstüne binmesin: hemen kaybolur (MISS yazısı ve kırmızı halka gösterir)
      if (Math.abs(dtm) < nearT) nearT = Math.abs(dtm);
      const yOff = nt.ch ? (nt.d === Math.min(...chart.filter(q => q.t === nt.t).map(q => q.d)) ? -nr * .7 : nr * .7) : 0;
      // ışık izi
      g.save(); g.globalAlpha = missed ? .15 : .35; const gr = g.createLinearGradient(x, 0, x + nr * 3, 0); gr.addColorStop(0, DIRS[nt.d].c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, cy + yOff - nr * .35, nr * 3, nr * .7); g.restore();
      const near = clamp(1 - dtm / nt.tr, .35, 1);
      arrowNote(g, x, cy + yOff, nr * (nt.ch ? .62 : 1) * (.85 + .15 * near), nt.d, missed ? .3 : .55 + .45 * near, big && !missed);
    }
    g.restore();
    if (nearT < W[1]) D.circle(g, TX, cy, tr + 3, null, 'rgba(255,255,255,.7)', 2);
    // combo ve isabet
    const N = Math.max(1, (s.p + s.gr + s.go + s.ms));
    const accTxt = `%${Math.round((s.p + s.gr * .7 + s.go * .4) / N * 100)}`;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(PANEL_X, r.y + 2, WW - 4 - PANEL_X, r.h - 4);
    if (big) { D.text(g, s.cb ? `${s.cb}x` : '—', 561, cy - (r.h > 60 ? 12 : 7), r.h > 60 ? 20 : 15, s.cb >= 30 ? '#ffe14a' : s.cb >= 10 ? '#7dfcff' : '#ffffff', null, `900 ${FONT_D}`); D.text(g, 'COMBO', 561, cy + (r.h > 60 ? 6 : 6), 8, '#9a88d0', null, `900 ${FONT_B}`); if (r.h > 60) D.text(g, `${accTxt} · ${s.mx}x`, 561, cy + 20, 9, '#cbbcf5', null, `800 ${FONT_B}`); }
    else { D.text(g, `${s.cb}x`, 561, cy - 5, 11, s.cb >= 10 ? '#7dfcff' : '#ffffff', null, `900 ${FONT_B}`); D.text(g, accTxt, 561, cy + 8, 9, '#9a88d0', null, `800 ${FONT_B}`); }
    // değerlendirme yazısı
    if (lastAge < 520 && last) { const k = lastAge / 520; g.save(); g.globalAlpha = 1 - k * k; D.text(g, JNAME[last], TX, cy - nr * 1.2 - k * 6, big ? 13 : 9, JCOL[last], '#1b1036', `900 ${FONT_B}`); g.restore(); }
    // 10/20/30 combo efekti
    const bigAge = i === me && L ? nowP - (L.st.bigAt || -1e9) : s.bigAge, bigC = i === me && L ? L.st.big : s.big;
    if (bigAge < 900 && bigC && i === me) { const k = bigAge / 900; g.save(); g.globalAlpha = 1 - k; D.text(g, `${bigC} COMBO!`, 300, 236 - k * 20, 30 * (1 + k * .3), bigC >= 30 ? '#ffe14a' : bigC >= 20 ? '#ff7ad9' : '#7dfcff', '#1b1036', `900 ${FONT_D}`); g.restore();
      if (bigAge < 60) for (let q = 0; q < 24; q++) fxParts.push({ x: 300 + (Math.random() - .5) * 200, y: 230, vx: (Math.random() - .5) * 240, vy: -60 - Math.random() * 120, c: ['#ff4fd8', '#3bf0ff', '#ffe14a', '#7dff5a'][q % 4], l: 1.4, r: Math.random() * TAU, g: 1 }); }
  }
  // kendi tuş geri bildirimi (yön ışıkları)
  if (L && rects[me]) {
    const r = rects[me];
    DIRS.forEach((Dd, k) => { const a = nowP - (L.flash[k] || 0); if (a < 140) { g.save(); g.globalAlpha = 1 - a / 140; D.circle(g, TX, r.y + r.h / 2, r.h * .5, null, Dd.c, 4); g.restore(); } });
    L.pop = L.pop.filter(pp => nowP - pp.t < 600);
    if (L.pop.length) { const pp = L.pop[L.pop.length - 1]; if (pp.dt != null && nowP - pp.t < 600) D.text(g, `${pp.dt > 0 ? '+' : ''}${pp.dt} ms`, TX, r.y - 2, 9, '#9a88d0', null, `800 ${FONT_B}`); }
  }
  // dokunmatik ok düğmeleri
  if (pads && me >= 0) {
    [2, 1, 0, 3].forEach((dir, k) => { const x = k * 150 + 75, a = L ? nowP - (L.flash[dir] || 0) : 999; D.rr(g, k * 150 + 6, 514, 138, 80, 16, a < 120 ? DIRS[dir].c + '88' : 'rgba(255,255,255,.06)', DIRS[dir].c, 3); arrowNote(g, x, 554, 26, dir, 1, a < 120); });
  }
  // parçacıklar
  for (let k = fxParts.length - 1; k >= 0; k--) { const q = fxParts[k]; q.l -= 1 / 60; q.x += q.vx / 60; q.y += q.vy / 60; if (q.g) q.vy += 6; q.r += .1; if (q.l <= 0 || q.y > STAGE_H) { fxParts.splice(k, 1); continue; } g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.globalAlpha = Math.min(1, q.l); g.fillStyle = q.c; g.fillRect(-3, -2, 6, 4); g.restore(); }
  if (fxParts.length > 220) fxParts.splice(0, fxParts.length - 220);

  /* ---- GERİ SAYIM / SONUÇ ---- */
  if (R.phase === 'play' && st < 0) {
    const c = Math.ceil(-st / 1000), k = 1 - ((-st) % 1000) / 1000;
    if (L && L.cdSeen !== c) { L.cdSeen = c; if (c <= 3) countBeep(false); }
    if (c <= 3) { g.save(); g.globalAlpha = 1 - k * .6; D.text(g, String(c), 300, 120, 70 + 30 * k, '#ffffff', '#ff4fd8', `900 ${FONT_D}`); g.restore(); }
    D.text(g, me >= 0 ? 'Oklar daireye gelince aynı yöne bas!' : 'Seyirci modu', 300, 236, 14, '#ffe14a', '#1b1036', `900 ${FONT_B}`);
  }
  if (finished) drawTable(g, R, S);
}
function drawTable(g, R, S) {
  const n = R.pl.length, rows = R.pl.map((p, i) => ({ i, p, s: S(i) })).sort((a, b) => b.s.sc - a.s.sc);
  const h = 22 + n * 22 + 30, y0 = Math.max(40, 160 - h / 2);
  D.rr(g, 40, y0, 520, h, 16, 'rgba(10,4,30,.93)', '#ff4fd8', 3);
  D.text(g, '🏆 PERFORMANS', 300, y0 + 16, 14, '#ffe14a', null, `900 ${FONT_B}`);
  const cols = [['Oyuncu', 70, 'left'], ['Puan', 250], ['P', 300], ['G', 335], ['Gd', 370], ['M', 405], ['%', 450], ['Combo', 510]];
  cols.forEach(([c, x, al]) => D.text(g, c, x, y0 + 34, 10, '#9a88d0', null, `900 ${FONT_B}`, al));
  rows.forEach((r, k) => {
    const y = y0 + 54 + k * 22, s = r.s, N = Math.max(1, s.p + s.gr + s.go + s.ms);
    if (k === 0) D.rr(g, 48, y - 10, 504, 20, 8, 'rgba(255,225,74,.15)');
    const v = [[`${k === 0 ? '👑 ' : ''}${(r.p.name || '').slice(0, 10)}`, 70, 'left', r.p.color], [(s.sc + s.mx * 5).toLocaleString('tr-TR'), 250], [s.p, 300, null, JCOL[1]], [s.gr, 335, null, JCOL[2]], [s.go, 370, null, JCOL[3]], [s.ms, 405, null, JCOL[4]], [Math.round((s.p + s.gr * .7 + s.go * .4) / N * 100), 450], [`${s.mx}x`, 510]];
    v.forEach(([txt, x, al, c]) => D.text(g, String(txt), x, y, 11, c || '#fff', null, `900 ${FONT_B}`, al || 'center'));
  });
}

MINI.GAMES.ritim = ritim;
if (Array.isArray(MINI.ORDER) && !MINI.ORDER.includes('ritim')) MINI.ORDER.push('ritim');
MINI._rr = { dbg, songTime, makeChart, chartOf, judgeOf, DIFF, SONG, BEAT, STEP, LEAD, secAt, applyJ, blankStat, AU, SECTIONS, BARS };
})();
