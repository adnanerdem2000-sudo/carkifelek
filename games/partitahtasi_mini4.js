/* =====================================================================
   PARTİ TAHTASI · MİNİ OYUNLAR 4
   1. Boya Savaşı     – grafiti meydanında yürüdüğün kare senin rengine boyanır; en çok alanı boyayan kazanır
   2. Mini Golf       – herkes aynı anda vurur; 3 delikli park (tümsekler, yel değirmeni, ada yeşili)
   3. Engelli Parkur  – gökyüzünde parkur: pistonlar, dönen kol, kayan platformlar, kütükler, sarkaçlar, çöken karolar
   partitahtasi_mini.js'ten sonra, partitahtasi.js'ten önce yüklenir; kendini listeye ekler.
   ===================================================================== */
(() => {
'use strict';
const MINI = window.__PTMINI; if (!MINI) return;
const MAT = MINI.MAT;
const { D, drawPawn, emoji, FONT_B, shade } = MINI;
const TAU = Math.PI * 2, WW = 600, WH = 600;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const r1 = v => Math.round(v);
const norm = (x, y) => { const m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
const wrapA = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const pawnOf = (R, i, x, y, extra) => { const p = R.pl[i] || {}; return Object.assign({ x, y, col: p.color, an: p.an, t: R.t, label: i === R.me ? 'SEN' : null, ring: i === R.me ? '#fff' : null }, extra || {}); };
const pcol = (R, i) => (R.pl[i] || {}).color || ['#ff5a7a', '#3aa8ff', '#ffd34a', '#7dff9a', '#c77dff', '#ff9a3c', '#19e3d0', '#ffffff'][i % 8];
const inputVec = (H, i) => { const inp = H.inp(i); let x = inp.x || 0, y = inp.y || 0; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y, m]; };
const seeded = s => { let a = s | 0 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
function collide(B, e = .8) {
  for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) {
    const p = B[a], q = B[b]; if (!p.al || !q.al || p.skip || q.skip) continue;
    const dx = q.x - p.x, dy = q.y - p.y, R = p.r + q.r, dd = Math.hypot(dx, dy) || .01; if (dd >= R) continue;
    const nx = dx / dd, ny = dy / dd, ov = Math.max(0, R - dd - .3) * .5;
    p.x -= nx * ov; p.y -= ny * ov; q.x += nx * ov; q.y += ny * ov;
    const rv = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (rv <= 0) continue;
    const j = (1 + (rv < 25 ? 0 : e)) * rv / 2; p.vx -= j * nx; p.vy -= j * ny; q.vx += j * nx; q.vy += j * ny;
  }
}
// arka plan önbelleği
const BG = {};
function bg(id, fn) { if (BG[id]) return BG[id]; const c = document.createElement('canvas'); c.width = WW; c.height = WH; const g = c.getContext('2d'); fn(g, seeded(id.length * 977 + 13)); return (BG[id] = c); }
// istemci tarafı ivmeli yürüme (kendi oyuncun için tahmin; yönetici botlar için aynısını kullanır)
function steer(o, ix, iy, spd, dt, lo, hi) {
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  const k = 1 - Math.exp(-(m > .1 ? 13 : 9) * dt);
  o.vx = (o.vx || 0) + (ix * spd - (o.vx || 0)) * k; o.vy = (o.vy || 0) + (iy * spd - (o.vy || 0)) * k;
  o.x = clamp(o.x + o.vx * dt, lo, hi); o.y = clamp(o.y + o.vy * dt, lo, hi);
  if (m > .1) o.h = Math.atan2(iy, ix); o.mv = m > .1 ? 1 : 0;
}
function ownPos(d, pi, x, y, H, spd, lo, hi) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !d.p[pi]) return;
  const q = d.p[pi], last = d.pt[pi] || H.now, maxd = spd * clamp((H.now - last) / 1000, 0, 1.2) * 1.45 + 40, dd = dist(x, y, q[0], q[1]);
  if (dd > maxd) { const k = maxd / dd; x = q[0] + (x - q[0]) * k; y = q[1] + (y - q[1]) * k; }
  q[0] = clamp(x, lo, hi); q[1] = clamp(y, lo, hi); d.pt[pi] = H.now;
}

/* ================================================================== 1. BOYA SAVAŞI */
// 15×15 karo; köşelerde boya kovası sütunları + ortada heykel (boyanamaz, içinden geçilmez)
const BY_N = 15, BY_TS = 36, BY_O = 30, BY_SPD = 205, BY_LO = BY_O + 12, BY_HI = BY_O + BY_N * BY_TS - 12;
const BY_BLOCK = new Set([[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]].map(([x, y]) => y * BY_N + x));
const byK = (x, y) => { const ix = Math.floor((x - BY_O) / BY_TS), iy = Math.floor((y - BY_O) / BY_TS); return ix < 0 || iy < 0 || ix >= BY_N || iy >= BY_N ? -1 : iy * BY_N + ix; };
const byC = k => [BY_O + (k % BY_N + .5) * BY_TS, BY_O + (Math.floor(k / BY_N) + .5) * BY_TS];
// engel karolarının içinden itip çıkar (istemci ve yönetici aynı kuralı uygular)
function byPush(o) {
  for (const k of BY_BLOCK) { const [cx, cy] = byC(k), h = BY_TS / 2 + 11, dx = o.x - cx, dy = o.y - cy;
    if (Math.abs(dx) < h && Math.abs(dy) < h) { if (h - Math.abs(dx) < h - Math.abs(dy)) { o.x = cx + Math.sign(dx || 1) * h; o.vx = 0; } else { o.y = cy + Math.sign(dy || 1) * h; o.vy = 0; } } }
}
const BY_PU = { rulo: { e: '🧽', c: '#ffd34a', t: 'BÜYÜK RULO' }, hiz: { e: '👟', c: '#7dff9a', t: 'HIZ' }, kova: { e: '🪣', c: '#ff5a7a', t: 'BOYA KOVASI' } };
const boya = {
  id: 'boya', name: 'Boya Savaşı', icon: '🎨', color: '#ff5ad0', kind: 'own', dur: 60, joy: true, btn: 'SIÇRAT', no3d: true,
  desc: 'Grafiti Meydanı! Yürüdüğün her kare senin rengine boyanır, rakibin boyasının üstünden geçersen onu silersin. SIÇRAT ile önündeki alana boya fırlat. Büyük rulo (geniş iz), hız ayakkabısı ve boya kovası (çevreni birden boyar) topla. Süre bittiğinde en çok alanı boyayan kazanır!',
  ctl: { touch: 'Sürükle: koş · SIÇRAT: önüne boya fırlat', key: 'WASD/oklar: koş · Boşluk: sıçrat' },
  init(H) {
    const tl = Array.from({ length: BY_N * BY_N }, (_, k) => (BY_BLOCK.has(k) ? '#' : '.')).join('');
    const st = [[1, 1], [13, 13], [13, 1], [1, 13], [7, 1], [7, 13], [1, 7], [13, 7]];
    return { p: Array.from({ length: H.n }, (_, i) => { const [cx, cy] = byC(st[i % 8][1] * BY_N + st[i % 8][0]); return [cx, cy, 0]; }), pt: [], tl, cd: Array(H.n).fill(0), rl: Array(H.n).fill(0), sp: Array(H.n).fill(0), pu: [], nextP: 0, bt: {} };
  },
  start(d, H) { d.nextP = H.now + 3000; d.t0 = H.now; },
  hostR(d, pi, H) { return { d: { sp: d.sp.map(v => v - H.now) }, me: pi }; },
  pos(d, pi, a, H) { ownPos(d, pi, +a.x, +a.y, H, BY_SPD * 1.6, BY_LO, BY_HI); if (Number.isFinite(+a.h)) d.p[pi][2] = +a.h; },
  move(o, inp, dt, R) { const fast = R && R.d && R.d.sp && R.d.sp[R.me] > 0; steer(o, inp.x, inp.y, BY_SPD * (fast ? 1.45 : 1), dt, BY_LO, BY_HI); byPush(o); },
  paint(d, k, i) { if (k < 0 || d.tl[k] === '#') return; const c = String.fromCharCode(97 + i); if (d.tl[k] !== c) d.tl = d.tl.slice(0, k) + c + d.tl.slice(k + 1); },
  disk(d, x, y, rr, i) { for (let k = 0; k < BY_N * BY_N; k++) { const [cx, cy] = byC(k); if (dist(cx, cy, x, y) <= rr) boya.paint(d, k, i); } },
  act(d, pi, a, H) {
    if (a.k !== 's' || H.now < d.cd[pi]) return; const q = d.p[pi], h = Number.isFinite(+a.h) ? +a.h : q[2]; q[2] = h; d.cd[pi] = H.now + 2400;
    // önüne üç damla: 1, 2 ve 3 karo ileride
    [1.2, 2.3, 3.4].forEach((L, j) => boya.disk(d, q[0] + Math.cos(h) * L * BY_TS, q[1] + Math.sin(h) * L * BY_TS, BY_TS * (.75 + j * .12), pi));
    H.fx({ e: 'bysplash', pi, x: r1(q[0] + Math.cos(h) * 2.3 * BY_TS), y: r1(q[1] + Math.sin(h) * 2.3 * BY_TS) });
  },
  tick(d, H) {
    const now = H.now;
    d.p.forEach((q, i) => { const k = byK(q[0], q[1]); if (now < d.rl[i]) boya.disk(d, q[0], q[1], BY_TS * 1.25, i); else boya.paint(d, k, i); });
    // güçlendirmeler: en fazla 2 tane, boş ve oyunculardan uzak karoda
    if (now >= d.nextP && d.pu.length < 2) {
      for (let tries = 0; tries < 30; tries++) { const k = rndi(0, BY_N * BY_N - 1); if (d.tl[k] === '#') continue; const [x, y] = byC(k); if (d.p.some(q => dist(q[0], q[1], x, y) < 90) || d.pu.some(u => dist(u.x, u.y, x, y) < 120)) continue; d.pu.push({ x, y, k: pick(['rulo', 'hiz', 'kova', 'rulo']) }); break; }
      d.nextP = now + rnd(4200, 6500);
    }
    for (let j = d.pu.length - 1; j >= 0; j--) { const u = d.pu[j], i = d.p.findIndex(q => dist(q[0], q[1], u.x, u.y) < 26); if (i < 0) continue; d.pu.splice(j, 1);
      if (u.k === 'rulo') d.rl[i] = now + 5000; else if (u.k === 'hiz') d.sp[i] = now + 4500; else boya.disk(d, u.x, u.y, BY_TS * 2.6, i);
      H.fx({ e: 'bypu', pi: i, k: u.k, x: r1(u.x), y: r1(u.y) }); }
  },
  counts(d, n) { const c = Array(n).fill(0); for (const ch of d.tl) { const i = ch.charCodeAt(0) - 97; if (i >= 0 && i < n) c[i]++; } return c; },
  bot(d, pi, H) {
    const me = d.p[pi], now = H.now, b = d.bt[pi] || (d.bt[pi] = { tk: -1, rt: 0, sk: [.55, .75, .9, .65, .8, .7, .6, .85][pi % 8] }), mine = String.fromCharCode(97 + pi);
    // yakında güçlendirme varsa ona; yoksa boyalı olmayan/rakip karoların yoğun olduğu yakın karo
    const pu = d.pu.find(u => dist(u.x, u.y, me[0], me[1]) < 200);
    let tx, ty;
    if (pu) { tx = pu.x; ty = pu.y; }
    else {
      if (b.tk < 0 || d.tl[b.tk] === mine || now > b.rt) {
        let best = -1, bs = -1e9;
        for (let k = 0; k < BY_N * BY_N; k++) { const ch = d.tl[k]; if (ch === '#' || ch === mine) continue; const [x, y] = byC(k); const dd = dist(x, y, me[0], me[1]); let s = -dd * (1.2 - b.sk * .5) + (ch !== '.' ? 50 * b.sk : 30) + Math.random() * 60; if (s > bs) { bs = s; best = k; } }
        b.tk = best; b.rt = now + rnd(900, 1800);
      }
      if (b.tk < 0) return { x: 0, y: 0 }; [tx, ty] = byC(b.tk);
    }
    let [x, y] = norm(tx - me[0], ty - me[1]);
    // sütunların etrafından dolan
    for (const k of BY_BLOCK) { const [cx, cy] = byC(k), dd = dist(cx, cy, me[0] + x * 30, me[1] + y * 30); if (dd < 40) { const [ax, ay] = norm(me[0] - cx, me[1] - cy); x += -ay * .9 + ax * .4; y += ax * .9 + ay * .4; } }
    // önü boyanmamış/rakip karolarla doluysa sıçrat
    if (now >= d.cd[pi] && Math.random() < .08 * b.sk) { const h = Math.atan2(y, x); let gain = 0; [1.2, 2.3, 3.4].forEach(L => { const k = byK(me[0] + Math.cos(h) * L * BY_TS, me[1] + Math.sin(h) * L * BY_TS); if (k >= 0 && d.tl[k] !== mine && d.tl[k] !== '#') gain++; }); if (gain >= 2) boya.act(d, pi, { k: 's', h }, H); }
    return { x, y };
  },
  score(d, H) { const c = boya.counts(d, H.n), tot = BY_N * BY_N - BY_BLOCK.size; return { pts: c, lab: c.map(v => `%${Math.round(v / tot * 100)} boyadı`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1]), +(q[2] || 0).toFixed(2)]), tl: d.tl, pu: d.pu.map(u => [u.x, u.y, u.k]), cd: d.cd.map(v => Math.max(0, v - H.now)), rl: d.rl.map(v => Math.max(0, v - H.now)), sp: d.sp.map(v => Math.max(0, v - H.now)) }; },
  press(R) { if (R.me < 0 || R.phase !== 'play' || !R.own) return; if ((R.d.cd || [])[R.me] > 0) return; R.send({ k: 's', h: R.own.h || 0 }); R.sfx('pop'); },
  btnReady(R) { return !((R.d.cd || [])[R.me] > 0); },
  draw(g, R) {
    const d = R.d, t = R.t, n = (R.pl || []).length || 4;
    if (!R.v3) g.drawImage(bg('boya_bg', byBackdrop), 0, 0);
    g.drawImage(byPaintLayer(d.tl || '', R), 0, 0);
    // sütunlar: devrik boya kovaları + ortada heykel
    for (const k of BY_BLOCK) { const [cx, cy] = byC(k); if (k === 7 * BY_N + 7) byStatue(g, cx, cy, t); else byCan(g, cx, cy, k); }
    (d.pu || []).forEach(([x, y, k], j) => { const P = BY_PU[k], bob = Math.sin(t / 220 + j) * 3; D.shadow(g, x, y + 12, 14, 5, .3); D.glow(g, x, y - 4 + bob, 30, P.c + '88'); D.circle(g, x, y - 4 + bob, 15, '#fff', P.c, 3); emoji(g, P.e, x, y - 4 + bob, 19); });
    (R.pos || []).map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const col = pcol(R, i), roll = (d.rl || [])[i] > 0, fast = (d.sp || [])[i] > 0;
      if (roll) { g.save(); g.globalAlpha = .55; D.circle(g, q[0], q[1] + 8, BY_TS * 1.25, null, col, 3); g.restore(); }
      if (fast) for (let k = 1; k < 4; k++) D.circle(g, q[0] - Math.cos(q[2] || 0) * k * 9, q[1] - Math.sin(q[2] || 0) * k * 9 + 8, 6 - k, col + '99');
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0 }));
      // elde rulo/fırça
      g.save(); g.translate(q[0] + 14, q[1] - 6); g.rotate(-.5); D.rr(g, -2, -14, 4, 18, 2, '#8a5a2a'); D.rr(g, -8, -22, 16, 9, 3, col, shade(col, -.4), 1.5); g.restore();
    });
    // üst skor şeridi: herkesin boyadığı pay
    const c = boya.counts({ tl: d.tl || '' }, n), tot = BY_N * BY_N - BY_BLOCK.size; let x = BY_O;
    D.rr(g, BY_O - 2, 6, BY_N * BY_TS + 4, 16, 8, 'rgba(10,6,24,.7)');
    c.forEach((v, i) => { const w = v / tot * BY_N * BY_TS; if (w < .5) return; g.fillStyle = pcol(R, i); g.fillRect(x, 8, w, 12); x += w; });
  }
};
function byBackdrop(g, r) {
  // grafiti meydanı: tuğla duvarlar, beton zemin, sağda iskele, köşelerde dökülmüş boya
  g.fillStyle = '#7a3a34'; g.fillRect(0, 0, WW, WH);
  for (let y = 0; y < WH; y += 14) for (let x = (y / 14) % 2 ? -14 : 0; x < WW; x += 28) { g.fillStyle = `rgb(${130 + r() * 40 | 0},${58 + r() * 20 | 0},${48 + r() * 14 | 0})`; g.fillRect(x + 1, y + 1, 26, 12); }
  const graf = [['#ff3a8a', 'BOYA!'], ['#3ad0ff', 'PARTİ'], ['#ffd34a', 'ZAP'], ['#7dff6a', 'WOW']];
  graf.forEach(([c, s], i) => { const x = [110, 470, 90, 500][i], y = [16, 18, 586, 586][i]; g.save(); g.translate(x, y); g.rotate((r() - .5) * .2); D.text(g, s, 0, 0, 20, c, '#140a24', `900 ${FONT_B}`); g.restore(); });
  for (let i = 0; i < 26; i++) { const side = i % 4, t = r(); const x = side === 0 ? t * WW : side === 1 ? t * WW : side === 2 ? 8 + r() * 14 : WW - 22 + r() * 14, y = side === 0 ? 4 + r() * 18 : side === 1 ? WH - 22 + r() * 18 : t * WH; D.circle(g, x, y, 3 + r() * 7, ['#ff3a8a', '#3ad0ff', '#ffd34a', '#7dff6a', '#c77dff'][i % 5] + 'cc'); }
  // beton zemin
  const x0 = BY_O, y0 = BY_O, S = BY_N * BY_TS;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0 - 6, y0 - 4, S + 12, S + 12);
  g.fillStyle = '#c9c4ba'; g.fillRect(x0, y0, S, S); MAT.over(g, [x0, y0, S, S, 0], 'stone', .55, { scale: .9 });
  for (let k = 0; k < BY_N * BY_N; k++) { const ix = k % BY_N, iy = Math.floor(k / BY_N); g.fillStyle = (ix + iy) % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'; g.fillRect(x0 + ix * BY_TS, y0 + iy * BY_TS, BY_TS, BY_TS); }
  g.strokeStyle = 'rgba(60,54,48,.35)'; g.lineWidth = 1; for (let i = 0; i <= BY_N; i++) { g.beginPath(); g.moveTo(x0 + i * BY_TS, y0); g.lineTo(x0 + i * BY_TS, y0 + S); g.moveTo(x0, y0 + i * BY_TS); g.lineTo(x0 + S, y0 + i * BY_TS); g.stroke(); }
  for (let i = 0; i < 40; i++) D.ell(g, x0 + r() * S, y0 + r() * S, 4 + r() * 10, 2 + r() * 4, 'rgba(60,50,40,.12)', r() * 3);
  g.strokeStyle = '#ffd34a'; g.lineWidth = 4; g.setLineDash([14, 10]); g.strokeRect(x0 - 2, y0 - 2, S + 4, S + 4); g.setLineDash([]);
}
// boya katmanı: yalnız değişen karolar yeniden çizilir
let BYL = null;
function byPaintLayer(tl, R) {
  if (!BYL) { const c = document.createElement('canvas'); c.width = WW; c.height = WH; BYL = { c, g: c.getContext('2d'), prev: '', cols: '' }; }
  const cols = Array.from({ length: 8 }, (_, i) => pcol(R, i)).join(',');
  if (cols !== BYL.cols) { BYL.cols = cols; BYL.prev = ''; BYL.g.clearRect(0, 0, WW, WH); }
  if (tl === BYL.prev) return BYL.c;
  const g = BYL.g, P = BYL.prev;
  for (let k = 0; k < tl.length; k++) {
    if (P && P[k] === tl[k]) continue; const ch = tl[k], ix = k % BY_N, iy = Math.floor(k / BY_N), x = BY_O + ix * BY_TS, y = BY_O + iy * BY_TS;
    g.clearRect(x, y, BY_TS, BY_TS); if (ch === '.' || ch === '#') continue;
    const col = pcol(R, ch.charCodeAt(0) - 97), r = seeded(k * 31 + ch.charCodeAt(0) * 7);
    g.save(); g.beginPath(); g.rect(x, y, BY_TS, BY_TS); g.clip();
    g.fillStyle = col; g.globalAlpha = .9; g.fillRect(x, y, BY_TS, BY_TS);
    g.globalAlpha = 1; for (let j = 0; j < 4; j++) D.circle(g, x + r() * BY_TS, y + r() * BY_TS, 4 + r() * 8, shade(col, (r() - .5) * .3));
    g.globalAlpha = .35; for (let j = 0; j < 3; j++) D.circle(g, x + r() * BY_TS, y + r() * BY_TS, 2 + r() * 3, '#fff');
    g.restore();
  }
  BYL.prev = tl; return BYL.c;
}
function byCan(g, x, y, k) {
  const r = seeded(k * 13), col = ['#ff3a8a', '#3ad0ff', '#ffd34a', '#7dff6a'][k % 4];
  D.shadow(g, x + 4, y + 16, 24, 9, .4);
  D.ell(g, x + 14, y + 14, 22, 9, col + 'cc', .3);
  D.rr(g, x - 17, y - 22, 34, 36, 6, '#b8bcc4', '#4a4e58', 2.5); D.rr(g, x - 17, y - 10, 34, 12, 2, col);
  D.ell(g, x, y - 22, 17, 7, '#d8dce4', 0, '#4a4e58', 2); D.ell(g, x, y - 22, 13, 5, col);
  g.strokeStyle = '#4a4e58'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 22, 19, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  for (let j = 0; j < 3; j++) D.rr(g, x - 14 + j * 10 + r() * 4, y - 22, 4, 8 + r() * 12, 2, col);
}
function byStatue(g, x, y, t) {
  D.shadow(g, x + 4, y + 18, 26, 9, .4);
  D.rr(g, x - 20, y - 4, 40, 22, 4, '#8a8478', '#3a3630', 2); MAT.over(g, [x - 20, y - 4, 40, 22, 4], 'stone', .6);
  D.rr(g, x - 10, y - 30, 20, 28, 6, '#a8a294', '#3a3630', 2);
  const cs = ['#ff3a8a', '#3ad0ff', '#ffd34a', '#7dff6a']; cs.forEach((c, i) => D.circle(g, x - 6 + (i % 2) * 12, y - 26 + Math.floor(i / 2) * 12, 5, c));
  emoji(g, '🎨', x, y - 40 + Math.sin(t / 400) * 2, 22);
}

/* ================================================================== 2. MİNİ GOLF */
// Her delik: duvar parçaları (top seker), kum (yavaşlatır), su (cezalı: son vuruş yerine dön +1), eğim (sürükler), dönen engel.
const GF_BR = 8, GF_CUP = 12, GF_HOLE_MS = 30000;
const seg = (ax, ay, bx, by) => [ax, ay, bx, by];
const box = (x0, y0, x1, y1) => [seg(x0, y0, x1, y0), seg(x1, y0, x1, y1), seg(x1, y1, x0, y1), seg(x0, y1, x0, y0)];
const poly = pts => pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return seg(p[0], p[1], q[0], q[1]); });
const GF_HOLES = [
  { name: 'Çim Vadisi', par: 3, cup: [300, 105], tee: [300, 515],
    shape: [[150, 50], [450, 50], [450, 330], [520, 400], [520, 560], [80, 560], [80, 400], [150, 330]],
    inner: [box(250, 300, 350, 330)], bump: [[190, 230, 22], [410, 230, 22], [300, 190, 18]],
    sand: [[300, 70, 70, 26]], water: [], slope: [[90, 380, 210, 550, 60, 0], [390, 380, 510, 550, -60, 0]], spin: null,
    path: [[300, 515], [180, 430], [190, 300], [300, 160], [300, 105]] },
  { name: 'Yel Değirmeni', par: 3, cup: [300, 95], tee: [300, 520],
    shape: [[200, 40], [400, 40], [400, 200], [540, 280], [540, 380], [400, 450], [400, 565], [200, 565], [200, 450], [60, 380], [60, 280], [200, 200]],
    inner: [], bump: [[130, 330, 20], [470, 330, 20]],
    sand: [[300, 470, 50, 22]], water: [], slope: [[200, 60, 400, 180, 0, 50]], spin: { x: 300, y: 330, L: 125, w: 1.4, n: 4 },
    path: [[300, 520], [300, 440], [300, 330], [300, 190], [300, 95]] },
  { name: 'Ada Yeşili', par: 4, cup: [300, 185], tee: [300, 530],
    shape: [[50, 40], [550, 40], [550, 565], [50, 565]],
    inner: [box(120, 400, 260, 420), box(340, 400, 480, 420)], bump: [[300, 330, 16]],
    sand: [[140, 480, 46, 26], [460, 480, 46, 26]], water: [[300, 185, 150, 0]], island: [300, 185, 78], bridge: [[262, 250, 338, 345]],
    slope: [], spin: null, path: [[300, 530], [300, 450], [300, 360], [300, 290], [300, 185]] }
];
const gfInPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const gfSegs = H => poly(H.shape).concat(...H.inner);
function gfSpinSegs(hole, ang) { const s = hole.spin; if (!s) return []; const out = []; for (let k = 0; k < s.n; k++) { const a = ang + k / s.n * TAU; out.push([s.x + Math.cos(a) * 26, s.y + Math.sin(a) * 26, s.x + Math.cos(a) * s.L, s.y + Math.sin(a) * s.L, a]); } return out; }
const gfWater = (hole, x, y) => hole.water.some(([cx, cy, R]) => { const dd = dist(x, y, cx, cy); if (dd > R) return false; if (hole.island && dd < hole.island[2]) return false; if (hole.bridge && hole.bridge.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) return false; return true; });
const gfSand = (hole, x, y) => hole.sand.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
// topu hareket ettir: alt adımlarla duvar/engel/kum/eğim
function gfStep(b, hole, ang, w, dt) {
  const segs = gfSegs(hole), sp0 = Math.hypot(b.vx, b.vy), steps = Math.max(1, Math.ceil(sp0 * dt / 4)), h = dt / steps, spin = gfSpinSegs(hole, ang);
  for (let s = 0; s < steps; s++) {
    for (const [x0, y0, x1, y1, ax, ay] of hole.slope) if (b.x > x0 && b.x < x1 && b.y > y0 && b.y < y1) { b.vx += ax * h; b.vy += ay * h; }
    const sand = gfSand(hole, b.x, b.y), sp = Math.hypot(b.vx, b.vy);
    const dec = (sand ? 420 : 60) + sp * (sand ? 2.2 : .55);   // sabit yuvarlanma direnci + hıza bağlı sürtünme
    if (sp > 0) { const nv = Math.max(0, sp - dec * h); b.vx *= nv / sp; b.vy *= nv / sp; }
    b.x += b.vx * h; b.y += b.vy * h;
    const hit = (x0, y0, x1, y1, e, vx0 = 0, vy0 = 0) => {
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, u = clamp(((b.x - x0) * dx + (b.y - y0) * dy) / L2, 0, 1), cx = x0 + dx * u, cy = y0 + dy * u, dd = dist(b.x, b.y, cx, cy);
      if (dd >= GF_BR) return false; const [nx, ny] = dd > .01 ? [(b.x - cx) / dd, (b.y - cy) / dd] : norm(-dy, dx);
      b.x = cx + nx * GF_BR; b.y = cy + ny * GF_BR; const rv = (b.vx - vx0) * nx + (b.vy - vy0) * ny; if (rv < 0) { b.vx -= (1 + e) * rv * nx; b.vy -= (1 + e) * rv * ny; } return true;
    };
    for (const sg of segs) if (hit(sg[0], sg[1], sg[2], sg[3], .72)) b.wall = 1;
    for (const [cx, cy, R] of hole.bump) { const dd = dist(b.x, b.y, cx, cy); if (dd < R + GF_BR) { const [nx, ny] = norm(b.x - cx, b.y - cy); b.x = cx + nx * (R + GF_BR); b.y = cy + ny * (R + GF_BR); const rv = b.vx * nx + b.vy * ny; if (rv < 0) { b.vx -= 2.15 * rv * nx; b.vy -= 2.15 * rv * ny; b.bump = 1; } } }
    for (const [x0, y0, x1, y1, a] of spin) { const rr = dist(b.x, b.y, hole.spin.x, hole.spin.y); hit(x0, y0, x1, y1, .6, -Math.sin(a) * rr * w, Math.cos(a) * rr * w); }
    if (hole.spin && dist(b.x, b.y, hole.spin.x, hole.spin.y) < 26 + GF_BR) { const [nx, ny] = norm(b.x - hole.spin.x, b.y - hole.spin.y); b.x = hole.spin.x + nx * (26 + GF_BR); b.y = hole.spin.y + ny * (26 + GF_BR); b.vx += nx * 40; b.vy += ny * 40; }
  }
}
const gfMeter = (now, mt) => .5 - .5 * Math.cos(Math.max(0, now - mt) / 1600 * TAU);
const golf = {
  id: 'golf', name: 'Mini Golf', icon: '⛳', color: '#5ee05a', kind: 'phys', dur: 110, joy: true, btn: 'VUR', angIdx: -1, no3d: true,
  desc: '3 delikli mini golf parkı, herkes aynı anda oynar! Joystick ile nişan al; güç çubuğu dolup boşalır, istediğin güçte VUR. Duvarlardan seker, mantarlardan fırlar, kumda yavaşlar, suya düşersen son yerine dönüp ceza yersin; yel değirmenine dikkat! Toplar birbirine çarpabilir. 3 deliğin toplam vuruşu en az olan kazanır.',
  ctl: { touch: 'Sürükle: nişan al · VUR: güç çubuğu istediğin yerdeyken bas', key: 'WASD/oklar: nişan · Boşluk: vur' },
  init(H) { const d = { hole: 0, ph: 'play', hT: 0, ang: 0, b: [], tot: Array(H.n).fill(0), hs: Array.from({ length: H.n }, () => []), bt: {} }; golf.setup(d, H, 0); return d; },
  setup(d, H, k) {
    const ho = GF_HOLES[k]; d.hole = k; d.ph = 'play'; d.hT = H.now; d.ang = 0;
    d.b = Array.from({ length: H.n }, (_, i) => { const off = (i - (H.n - 1) / 2) * 26; return { x: ho.tee[0] + off, y: ho.tee[1] + (i % 2) * 14, vx: 0, vy: 0, r: GF_BR, al: 1, aim: -Math.PI / 2, sunk: 0, st: 0, lx: ho.tee[0] + off, ly: ho.tee[1], mt: H.now, rdy: 1 }; });
  },
  start(d, H) { d.hT = H.now; d.b.forEach(b => { b.mt = H.now; }); },
  shoot(d, i, H, pw) { const b = d.b[i]; if (!b || b.sunk || !b.rdy || d.ph !== 'play') return; const v = 70 + 640 * pw; b.vx = Math.cos(b.aim) * v; b.vy = Math.sin(b.aim) * v; b.rdy = 0; b.st++; b.lx = b.x; b.ly = b.y; H.fx({ e: 'gfhit', pi: i, x: r1(b.x), y: r1(b.y) }); },
  tick(d, H, dt) {
    const ho = GF_HOLES[d.hole], now = H.now;
    if (d.ph === 'pause') { if (now >= d.pT) { if (d.hole >= GF_HOLES.length - 1) d.ph = 'end'; else golf.setup(d, H, d.hole + 1); } return; }
    if (d.ph === 'end') return;
    if (ho.spin) d.ang = (d.ang + ho.spin.w * dt) % TAU;
    d.b.forEach((b, i) => {
      if (b.sunk) return; const [ix, iy, m] = inputVec(H, i);
      if (m > .3) b.aim = Math.atan2(iy, ix);
      if (H.press(i) && b.rdy) golf.shoot(d, i, H, gfMeter(now - 50, b.mt));   // ~girdi gecikmesi kadar geriden: oyuncunun gördüğü güç
    });
    d.b.forEach(b => { b.skip = b.sunk; b.wall = b.bump = 0; if (!b.sunk) gfStep(b, ho, d.ang, ho.spin ? ho.spin.w : 0, dt); });
    collide(d.b, .9);
    d.b.forEach((b, i) => {
      if (b.sunk) return;
      if (b.bump) H.fx({ e: 'gfbump', x: r1(b.x), y: r1(b.y) });
      const sp = Math.hypot(b.vx, b.vy), dc = dist(b.x, b.y, ho.cup[0], ho.cup[1]);
      if (dc < GF_CUP) { if (sp < 330) { b.sunk = now; b.vx = b.vy = 0; b.x = ho.cup[0]; b.y = ho.cup[1]; d.hs[i][d.hole] = b.st; d.tot[i] += b.st; H.emit({ t: 'mg', e: 'gfin', pi: i, st: b.st, par: ho.par }, `⛳ ${H.name(i)} ${b.st === 1 ? 'TEK VURUŞ!' : b.st + ' vuruşta'} soktu!`); return; }
        // hızlı top kenardan döner
        const [nx, ny] = norm(b.x - ho.cup[0], b.y - ho.cup[1]); b.vx += -ny * 60; b.vy += nx * 60; }
      else if (dc < GF_CUP * 2.2 && sp < 120) { const [nx, ny] = norm(ho.cup[0] - b.x, ho.cup[1] - b.y); b.vx += nx * 260 * dt; b.vy += ny * 260 * dt; }   // deliğe doğru hafif eğim
      if (gfWater(ho, b.x, b.y)) { b.x = b.lx; b.y = b.ly; b.vx = b.vy = 0; b.st++; H.fx({ e: 'gfsplash', pi: i, x: r1(b.x), y: r1(b.y) }); }
      if (!gfInPoly(b.x, b.y, ho.shape)) { b.x = b.lx; b.y = b.ly; b.vx = b.vy = 0; }
      if (!b.rdy && Math.hypot(b.vx, b.vy) < 7) { b.vx = b.vy = 0; b.rdy = 1; b.mt = now; if (b.st >= 8) { b.sunk = now; d.hs[i][d.hole] = 10; d.tot[i] += 10; H.emit({ t: 'mg', e: 'gfmax', pi: i }, `⛳ ${H.name(i)} vuruş hakkını doldurdu (10)`); } }
    });
    const left = d.b.filter(b => !b.sunk).length;
    if (left === 0 || now - d.hT > GF_HOLE_MS) {
      d.b.forEach((b, i) => { if (!b.sunk) { const pen = Math.max(b.st + 2, ho.par + 3); d.hs[i][d.hole] = pen; d.tot[i] += pen; b.sunk = now; } });
      d.ph = 'pause'; d.pT = now + 2600; H.emit({ t: 'mg', e: 'gfnext', h: d.hole }, d.hole < GF_HOLES.length - 1 ? `⛳ ${d.hole + 1}. delik bitti!` : '⛳ Son delik bitti!');
    }
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b || b.sunk || d.ph !== 'play') return null; const ho = GF_HOLES[d.hole], now = H.now;
    const st = d.bt[pi] || (d.bt[pi] = {}); if (st.h !== d.hole) { st.h = d.hole; st.at = 0; }
    if (!b.rdy) { st.at = 0; return { x: 0, y: 0 }; }
    if (!st.at) { st.at = now + rnd(700, 1600); const tg = golf.target(ho, b, d); st.aim = Math.atan2(tg[1] - b.y, tg[0] - b.x) + rnd(-.07, .07) * [1, .6, .4, .8, .5, .7, .9, .3][pi % 8]; st.pw = clamp(golf.powerFor(dist(b.x, b.y, tg[0], tg[1]) * (tg[2] ? 1.0 : 1.12)), .05, 1) * rnd(.92, 1.08); }
    const ax = Math.cos(st.aim), ay = Math.sin(st.aim);
    if (now < st.at) return { x: ax, y: ay };
    const m = gfMeter(now, b.mt), press = Math.abs(m - st.pw) < .035 && Math.abs(wrapA(b.aim - st.aim)) < .06;
    return { x: ax, y: ay, press };
  },
  // hedef: deliği görüyorsa delik, yoksa yoldaki görünen en ileri nokta (dönen kol varsa boşluğa göre beklemez; şans)
  target(ho, b, d) {
    const segs = gfSegs(ho), clear = (x0, y0, x1, y1) => { for (const s of segs) if (segX(x0, y0, x1, y1, s)) return false; for (const [cx, cy, R] of ho.bump) if (segDist(cx, cy, x0, y0, x1, y1) < R + GF_BR) return false; if (ho.water.length) { for (let u = .1; u < 1; u += .1) if (gfWater(ho, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u)) return false; } return true; };
    if (clear(b.x, b.y, ho.cup[0], ho.cup[1])) return [ho.cup[0], ho.cup[1], 1];
    let best = null; for (let k = ho.path.length - 2; k >= 1; k--) { const p = ho.path[k]; if (clear(b.x, b.y, p[0], p[1]) && dist(b.x, b.y, p[0], p[1]) > 30) { best = p; break; } }
    return best ? [best[0], best[1], 0] : [ho.path[1][0], ho.path[1][1], 0];
  },
  powerFor(L) { // bu mesafede durması için gereken güç (sürtünme modeliyle ileri benzetim)
    let lo = 0, hi = 1; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; let v = 70 + 640 * mid, x = 0; while (v > 7) { const dec = 60 + v * .55; v = Math.max(0, v - dec / 60); x += v / 60; } if (x < L) lo = mid; else hi = mid; } return (lo + hi) / 2;
  },
  done(d) { return d.ph === 'end'; },
  score(d) { return { pts: d.tot.map(v => 100 - v), lab: d.tot.map((v, i) => `${v} vuruş (${d.hs[i].join('-')})`) }; },
  snap(d, H) { return { hole: d.hole, ph: d.ph, hl: Math.max(0, GF_HOLE_MS - (H.now - d.hT)), ang: +d.ang.toFixed(3), w: GF_HOLES[d.hole].spin ? GF_HOLES[d.hole].spin.w : 0, p: d.b.map(b => [r1(b.x * 10) / 10, r1(b.y * 10) / 10, b.sunk ? 1 : 0, b.st, +b.aim.toFixed(2), b.rdy, b.mt]), tot: d.tot.slice() }; },
  lerp(o, A, B, u, X) { if (A.hole === B.hole && A.ang != null) o.ang = X.lerpA(A.ang, B.ang, u); },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && !q[2] && q[5] && R.d.ph === 'play'; },
  draw(g, R) {
    const d = R.d, t = R.t, ho = GF_HOLES[d.hole || 0];
    if (!R.v3) g.drawImage(bg('golf_park', gfPark), 0, 0);
    g.drawImage(bg('golf_h' + (d.hole || 0), (g2, r) => gfCourse(g2, r, ho)), 0, 0);
    // yel değirmeni
    if (ho.spin) gfMill(g, ho.spin, d.ang || 0, t);
    // delik + bayrak
    D.ell(g, ho.cup[0], ho.cup[1] + 1, GF_CUP + 3, GF_CUP * .8 + 2, 'rgba(255,255,255,.35)'); D.ell(g, ho.cup[0], ho.cup[1], GF_CUP, GF_CUP * .8, '#0c140c');
    D.rr(g, ho.cup[0] - 1.5, ho.cup[1] - 58, 3, 58, 1, '#eee'); g.fillStyle = '#ff3a4a'; g.beginPath(); const wv = Math.sin(t / 200) * 4; g.moveTo(ho.cup[0] + 1.5, ho.cup[1] - 58); g.quadraticCurveTo(ho.cup[0] + 18, ho.cup[1] - 54 + wv, ho.cup[0] + 30, ho.cup[1] - 48); g.lineTo(ho.cup[0] + 1.5, ho.cup[1] - 38); g.fill();
    D.text(g, String((d.hole || 0) + 1), ho.cup[0] + 13, ho.cup[1] - 49, 10, '#fff', null, `900 ${FONT_B}`);
    const P = R.pos || [], me = R.me;
    // nişan + güç (kendi topun hazırsa)
    const mq = (d.p || [])[me], mp = P[me];
    if (mq && mp && !mq[2] && mq[5] && d.ph === 'play') {
      const pw = gfMeter(R.now, mq[6]), a = mq[4], L = 40 + pw * 110;
      g.save(); g.setLineDash([8, 7]); g.lineDashOffset = -t / 40; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(mp[0], mp[1]); g.lineTo(mp[0] + Math.cos(a) * L, mp[1] + Math.sin(a) * L); g.stroke(); g.restore();
      D.circle(g, mp[0] + Math.cos(a) * L, mp[1] + Math.sin(a) * L, 5, '#fff');
      // güç çubuğu
      const bx = mp[0] + 30, by = mp[1] - 48; D.rr(g, bx, by, 12, 50, 5, 'rgba(10,10,20,.75)', '#fff', 1.5); const hh = 46 * pw; const gr = g.createLinearGradient(0, by + 48, 0, by + 2); gr.addColorStop(0, '#7dff6a'); gr.addColorStop(.6, '#ffd34a'); gr.addColorStop(1, '#ff3a3a'); g.fillStyle = gr; g.fillRect(bx + 2, by + 48 - hh, 8, hh);
    }
    // toplar + oyuncular (topun yanında, nişanın tersinde)
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const raw = (d.p || [])[i] || []; const col = pcol(R, i);
      if (!raw[2]) { D.ell(g, q[0] + 2, q[1] + 4, GF_BR, GF_BR * .55, 'rgba(0,0,0,.3)'); D.circle(g, q[0], q[1], GF_BR, '#fff', col, 3); D.circle(g, q[0] - 2.5, q[1] - 2.5, 2.4, 'rgba(255,255,255,.9)'); }
      const a = raw[4] || -Math.PI / 2, px = raw[2] ? 30 + i * 62 : q[0] - Math.cos(a) * 26 + Math.sin(a) * 14, py = raw[2] ? 30 : q[1] - Math.sin(a) * 26 - Math.cos(a) * 14;
      if (raw[2] && d.ph !== 'play') return;
      drawPawn(g, pawnOf(R, i, px, py, { s: raw[2] ? .6 : .8, h: a, mood: raw[2] ? 'happy' : null }));
      if (!raw[2]) { g.save(); g.translate(px + 8, py + 2); g.rotate(a - .9); D.rr(g, -1.5, 0, 3, 26, 1.5, '#c8ccd4'); D.rr(g, -5, 24, 10, 5, 2, '#5a5e68'); g.restore(); }
    });
    // üst bilgi
    const myst = mq ? mq[3] : 0;
    D.rr(g, 110, 566, 380, 30, 15, 'rgba(10,20,10,.8)', '#7dff6a', 2);
    D.text(g, `DELİK ${(d.hole || 0) + 1}/3 · ${ho.name} · PAR ${ho.par} · ${myst} vuruş · ${Math.ceil((d.hl || 0) / 1000)} sn`, 300, 581, 14, '#fff', null, `800 ${FONT_B}`);
    if (d.ph === 'pause') { D.rr(g, 160, 260, 280, 70, 16, 'rgba(10,20,10,.82)', '#ffd34a', 2); D.text(g, (d.hole || 0) < 2 ? 'SIRADAKİ DELİK…' : 'PARKUR BİTTİ!', 300, 284, 18, '#ffd34a', '#000', `900 ${FONT_B}`); D.text(g, 'Toplam: ' + (d.tot || []).map((v, i) => `${(R.pl[i] || {}).name || i + 1}: ${v}`).slice(0, 4).join(' · '), 300, 312, 10, '#fff', null, `700 ${FONT_B}`); }
  }
};
function segX(ax, ay, bx, by, s) { const [cx, cy, dx, dy] = s; const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (Math.abs(d) < 1e-6) return false; const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return u > 0 && u < 1 && v >= 0 && v <= 1; }
function segDist(px, py, x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, u = clamp(((px - x0) * dx + (py - y0) * dy) / L2, 0, 1); return dist(px, py, x0 + dx * u, y0 + dy * u); }
function gfPark(g, r) {
  // park: koyu çimen, çiçek tarhları, ağaçlar, çit
  const gr = g.createLinearGradient(0, 0, 0, WH); gr.addColorStop(0, '#2f6a2a'); gr.addColorStop(1, '#1f4a1c'); g.fillStyle = gr; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'grass', .55, { scale: 1.1 });
  for (let i = 0; i < 90; i++) D.circle(g, r() * WW, r() * WH, 1.5 + r() * 2, ['#ff7ab0', '#ffe14a', '#fff', '#b07aff'][i % 4] + 'cc');
  for (let i = 0; i < 16; i++) { const side = i % 4, x = side < 2 ? (side ? WW - 18 : 18) + (r() - .5) * 10 : 30 + r() * 540, y = side < 2 ? 30 + r() * 540 : (side === 2 ? 14 : WH - 14); D.shadow(g, x + 6, y + 8, 22, 9, .45); D.circle(g, x, y, 18 + r() * 6, '#2a7a2a', '#123a12', 2); D.circle(g, x - 5, y - 5, 9, 'rgba(120,220,100,.45)'); }
}
function gfCourse(g, r, ho) {
  // yeşil: çizgili çim, ahşap bordür, kum, su (ada + köprü), eğim okları, mantar tamponlar
  g.save(); g.beginPath(); ho.shape.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.save(); g.translate(5, 9); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(); g.restore();
  g.fillStyle = '#4fc04a'; g.fill(); g.clip();
  for (let y = 0; y < WH; y += 34) { g.fillStyle = (y / 34) % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,40,0,.07)'; g.fillRect(0, y, WW, 34); }
  MAT.fill(g, 'felt', .35, { scale: .8 });
  ho.water.forEach(([cx, cy, R]) => { const wg = g.createRadialGradient(cx, cy, 10, cx, cy, R); wg.addColorStop(0, '#5ac8ff'); wg.addColorStop(1, '#1a6ab0'); D.circle(g, cx, cy, R, wg); for (let k = 0; k < 18; k++) { const a = r() * TAU, rr = (ho.island ? ho.island[2] + 10 : 0) + r() * (R - (ho.island ? ho.island[2] + 14 : 4)); D.ell(g, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 8 + r() * 10, 2, 'rgba(255,255,255,.35)'); } });
  if (ho.island) { const [cx, cy, R] = ho.island; D.circle(g, cx, cy, R + 4, '#d8c28a'); D.circle(g, cx, cy, R, '#5ad050'); for (let y = cy - R; y < cy + R; y += 22) { g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip(); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(cx - R, y, R * 2, 11); g.restore(); } }
  (ho.bridge || []).forEach(([x0, y0, x1, y1]) => { D.rr(g, x0 - 4, y0, x1 - x0 + 8, y1 - y0, 3, '#9a6a3a', '#5a3a1a', 2); for (let y = y0 + 6; y < y1; y += 9) g.fillRect(x0 - 3, y, x1 - x0 + 6, 1.5); });
  ho.sand.forEach(([cx, cy, rx, ry]) => { D.ell(g, cx, cy, rx + 3, ry + 3, '#c8a85a'); D.ell(g, cx, cy, rx, ry, '#ecd79a'); for (let k = 0; k < 30; k++) D.circle(g, cx + (r() - .5) * rx * 1.6, cy + (r() - .5) * ry * 1.6, 1, 'rgba(150,110,50,.4)'); });
  ho.slope.forEach(([x0, y0, x1, y1, ax, ay]) => { g.fillStyle = 'rgba(0,60,0,.12)'; g.fillRect(x0, y0, x1 - x0, y1 - y0); const a = Math.atan2(ay, ax); for (let y = y0 + 20; y < y1; y += 40) for (let x = x0 + 20; x < x1; x += 40) { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-8, -6); g.lineTo(2, 0); g.lineTo(-8, 6); g.stroke(); g.restore(); } });
  g.restore();
  // bordürler
  const wall = (sg, wdt) => { g.strokeStyle = '#5a3a1e'; g.lineWidth = wdt + 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(sg[0], sg[1]); g.lineTo(sg[2], sg[3]); g.stroke(); g.strokeStyle = '#b07a44'; g.lineWidth = wdt; g.beginPath(); g.moveTo(sg[0], sg[1]); g.lineTo(sg[2], sg[3]); g.stroke(); g.strokeStyle = 'rgba(255,230,180,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sg[0], sg[1] - 2); g.lineTo(sg[2], sg[3] - 2); g.stroke(); };
  poly(ho.shape).forEach(sg => wall(sg, 8)); ho.inner.forEach(b => b.forEach(sg => wall(sg, 6)));
  ho.bump.forEach(([cx, cy, R]) => { D.shadow(g, cx + 3, cy + 6, R + 2, R * .5, .45); D.circle(g, cx, cy, R, '#e8403a', '#7a1410', 3); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; D.circle(g, cx + Math.cos(a) * R * .55, cy + Math.sin(a) * R * .55, R * .16, '#fff'); } D.circle(g, cx, cy, R * .22, '#fff'); });
  // tee çizgisi
  D.rr(g, ho.tee[0] - 60, ho.tee[1] - 12, 120, 28, 6, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.5)', 1.5);
}
function gfMill(g, s, ang, t) {
  // taş kule + dönen kanatlar (kanatlar duvar gibi topu iter)
  D.shadow(g, s.x + 6, s.y + 12, 34, 14, .45);
  for (let k = 0; k < s.n; k++) { const a = ang + k / s.n * TAU; g.save(); g.translate(s.x, s.y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(26, 6, s.L - 26, 10); D.rr(g, 24, -6, s.L - 24, 12, 4, '#f0e6d2', '#6a4a2a', 2); for (let x = 36; x < s.L - 4; x += 14) { g.strokeStyle = '#9a7a5a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, -6); g.lineTo(x, 6); g.stroke(); } g.restore(); }
  D.circle(g, s.x, s.y, 28, '#c8b89a', '#5a4a3a', 3); MAT.over(g, () => { g.beginPath(); g.arc(s.x, s.y, 28, 0, TAU); }, 'stone', .5); D.circle(g, s.x, s.y, 9, '#8a3a2a', '#3a1a10', 2);
}

/* ================================================================== 3. ENGELLİ PARKUR */
// Dünya 600 geniş, 3000 uzun; aşağıdan (y=2900) yukarı (bitiş y=430) koşulur. Zemin dışı = boşluk (düşen son kontrol noktasına döner).
const PK_L = 3000, PK_FIN = 430, PK_PR = 15, PK_SPD = 235, PK_JUMP = 390, PK_G = 1150;
const PK_FLOOR = [
  [40, 2780, 560, 3000],            // başlangıç
  [40, 2480, 560, 2780],            // pistonlar
  [230, 2440, 370, 2490], [230, 2170, 370, 2230],   // dönen kol köprüleri
  [60, 1840, 540, 1885],            // KN2 iniş
  [80, 1570, 520, 1845],            // yürüyen bant + kütükler
  [220, 1270, 380, 1575],           // sarkaç köprüsü
  [60, 1220, 540, 1272],            // KN3
  [60, 940, 540, 975],              // çöken karolar sonrası iniş
  [40, 380, 560, 945]               // dönen çubuklar + bitiş
];
const PK_SPIN = { x: 300, y: 2330, R: 150, L: 150, w: 1.5 };
const PK_PLAT = [[2122, 0, 1], [2030, 1.7, -1], [1938, 3.3, 1]];  // satır y, faz, yön — 190×70 kayan platform (satırlar arası 22 px boşluk: zıpla)
const PK_TILE = (() => { const t = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) t.push([70 + c * 94, 980 + r * 60, 86, 52]); return t; })();   // çöken karolar (x, y, w, h)
const PK_PEND = [[1500, 0], [1420, 1.4], [1340, 2.8]];                 // sarkaç: y, faz
const PK_BARS = [[200, 820, 1.4], [400, 690, -1.7], [300, 540, 1.2]];   // dönen çift çubuk: x, y, açısal hız
const PK_CP = [[300, 2880], [300, 2200], [300, 1862], [300, 1245], [300, 955]];
const pkPist = tt => [0, 1, 2, 3].map(k => { const side = k % 2 ? 1 : -1, y = 2720 - k * 70, ph = (tt / 1000 * 2.2 + k * 1.3), ext = (Math.sin(ph) * .5 + .5) * 210, x0 = side < 0 ? 40 - 160 + ext : 560 - ext; return [x0, y - 24, x0 + 160, y + 24, side * Math.cos(ph) * 2.2 * 105]; });
const pkPlat = (k, tt) => { const [y, ph, dir] = PK_PLAT[k], w = .95, x = 300 + Math.sin(tt / 1000 * w * dir + ph) * 150; return [x - 95, y - 35, x + 95, y + 35, Math.cos(tt / 1000 * w * dir + ph) * w * dir * 150]; };
const l2x = (l, x) => (x < l.x ? l.x - 90 : l.x + 90);   // kütüğün yanından geç
const pkPendX = (k, tt) => 300 + Math.sin(tt / 1000 * 2.4 + PK_PEND[k][1]) * 175;
const pkOnFloor = (x, y) => PK_FLOOR.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
function pkSupport(d, x, y, tt) {
  if (pkOnFloor(x, y)) return { k: 'f' };
  if (dist(x, y, PK_SPIN.x, PK_SPIN.y) < PK_SPIN.R) return { k: 'f' };
  for (let k = 0; k < PK_PLAT.length; k++) { const [x0, y0, x1, y1, vx] = pkPlat(k, tt); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return { k: 'p', vx }; }
  for (let k = 0; k < PK_TILE.length; k++) { const [x0, y0, w, h] = PK_TILE[k]; if (x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h) return d.tg[k] === '0' ? null : { k: 't', i: k }; }
  return null;
}
const parkur = {
  id: 'parkur', name: 'Engelli Parkur', icon: '🏁', color: '#ff8ad0', kind: 'phys', dur: 120, joy: true, btn: 'ZIPLA', angIdx: -1, lerpP: [3], no3d: true,
  desc: 'Bulutların üstünde dev parkur! Pistonların arasından geç, dönen kolun üstünden zıpla, kayan platformlardan atla, yürüyen bantta yuvarlanan kütüklerden kaç, sarkaçlı köprüyü geç, çöken karolarda durma ve dönen çubukları atlatıp bitişe ilk sen var! Düşen son kontrol noktasından devam eder.',
  ctl: { touch: 'Sürükle: koş · ZIPLA: zıpla', key: 'WASD/oklar: koş · Boşluk: zıpla' },
  init(H) {
    const b = Array.from({ length: H.n }, (_, i) => ({ x: 300 + (i - (H.n - 1) / 2) * 44, y: 2900 + (i % 2) * 30, vx: 0, vy: 0, z: 0, vz: 0, r: PK_PR, al: 1, cp: 0, fall: 0, fin: 0, best: 3000, st: 0 }));
    return { b, t0: H.now, tg: '1'.repeat(PK_TILE.length), tgT: Array(PK_TILE.length).fill(0), logs: [], lid: 0, nextLog: 0, order: [] };
  },
  start(d, H) { d.t0 = H.now; d.nextLog = H.now + 600; },
  lerp(o, A, B, u) { if (typeof A.tt === 'number' && typeof B.tt === 'number' && B.tt >= A.tt) o.tt = A.tt + (B.tt - A.tt) * u;
    if (Array.isArray(A.lg) && Array.isArray(B.lg)) o.lg = B.lg.map(l => { const a = A.lg.find(q => q[0] === l[0]); return a ? [l[0], a[1] + (l[1] - a[1]) * u, a[2] + (l[2] - a[2]) * u] : l; }); },
  tick(d, H, dt) {
    const now = H.now, tt = now - d.t0;
    // kütükler (yürüyen bandın tepesinden aşağı yuvarlanır)
    if (now >= d.nextLog) { d.logs.push({ id: ++d.lid, x: rnd(150, 450), y: 1585 }); d.nextLog = now + rnd(1300, 2000) - H.el * 500; }
    d.logs.forEach(l => { l.y += 230 * dt; }); d.logs = d.logs.filter(l => l.y < 1850);
    // çöken karolar
    for (let k = 0; k < PK_TILE.length; k++) { if (d.tg[k] === '2' && now >= d.tgT[k]) { d.tg = d.tg.slice(0, k) + '0' + d.tg.slice(k + 1); d.tgT[k] = now + 2600; } else if (d.tg[k] === '0' && now >= d.tgT[k]) d.tg = d.tg.slice(0, k) + '1' + d.tg.slice(k + 1); }
    d.b.forEach((b, i) => {
      if (b.fin) return;
      if (b.fall) { if (now >= b.fall) { const [cx, cy] = PK_CP[b.cp]; b.x = cx + (i - (H.n - 1) / 2) * 30; b.y = cy; b.vx = b.vy = b.vz = 0; b.z = 0; b.fall = 0; b.imm = now + 900; } return; }
      const [ix, iy] = inputVec(H, i), gr = b.z <= 0, acc = gr ? 1500 : 520;
      b.vx += ix * acc * dt; b.vy += iy * acc * dt;
      if (H.press(i) && gr) { b.vz = PK_JUMP; b.z = .1; const sp = pkSupport(d, b.x, b.y, now - d.t0); if (sp && sp.k === 'p') b.vx += sp.vx; H.fx({ e: 'pkjump', pi: i }); }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      const t2 = tt - (steps - 1 - s) * h * 1000;
      d.b.forEach((b, i) => {
        if (!b.al || b.fin || b.fall) { b.skip = 1; return; } b.skip = 0;
        const gr = b.z <= 0, f = Math.exp(-(gr ? 7 : 1.2) * h); b.vx *= f; b.vy *= f;
        const sp = Math.hypot(b.vx, b.vy), mx = b.kb > now ? 700 : PK_SPD; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
        const sup = gr ? pkSupport(d, b.x, b.y, t2) : null;
        let ex = 0, ey = 0; if (sup && sup.k === 'p') ex = sup.vx; if (gr && b.y > 1570 && b.y < 1845 && b.x > 80 && b.x < 520) ey = 95;   // platform taşır / bant iter
        b.x += (b.vx + ex) * h; b.y += (b.vy + ey) * h;
        if (b.z > 0 || b.vz > 0) { b.z += b.vz * h; b.vz -= PK_G * h; if (b.z <= 0) { b.z = 0; b.vz = 0; } }
        b.x = clamp(b.x, 20, 580); b.y = clamp(b.y, PK_FIN - 80, 2990);
        if (sup && sup.k === 't' && d.tg[sup.i] === '1') { d.tg = d.tg.slice(0, sup.i) + '2' + d.tg.slice(sup.i + 1); d.tgT[sup.i] = now + 650; }
      });
      collide(d.b, .5);
      // engeller: piston, dönen kol, sarkaç, kütük, dönen çubuklar → savurur
      d.b.forEach((b, i) => {
        if (b.skip || b.imm > now) return;
        const knock = (nx, ny, p, kick) => { b.vx = nx * p; b.vy = ny * p; b.kb = now + 380; if (kick) H.fx({ e: 'pkbonk', pi: i }); };
        for (const [x0, y0, x1, y1, vx] of pkPist(t2)) { if (b.x > x0 - PK_PR && b.x < x1 + PK_PR && b.y > y0 - PK_PR && b.y < y1 + PK_PR && b.z < 30) { const cx = (x0 + x1) / 2; if (Math.abs(b.y - (y0 + y1) / 2) < 24 + PK_PR - 6) { b.x = b.x < cx ? x0 - PK_PR : x1 + PK_PR; knock(Math.sign(b.x - cx), 0, 260 + Math.abs(vx), 1); } else { b.y = b.y < (y0 + y1) / 2 ? y0 - PK_PR : y1 + PK_PR; b.vy = 0; } } }
        if (dist(b.x, b.y, PK_SPIN.x, PK_SPIN.y) < PK_SPIN.R + 10 && b.z < 20) { const a = t2 / 1000 * PK_SPIN.w, ang = Math.atan2(b.y - PK_SPIN.y, b.x - PK_SPIN.x), rr = dist(b.x, b.y, PK_SPIN.x, PK_SPIN.y);
          for (const aa of [a, a + Math.PI]) { const perp = Math.sin(wrapA(ang - aa)) * rr, along = Math.cos(wrapA(ang - aa)) * rr; if (along > 0 && along < PK_SPIN.L && Math.abs(perp) < 12 + PK_PR) { const tx = -Math.sin(aa), ty = Math.cos(aa); knock(tx + Math.cos(aa) * .4, ty + Math.sin(aa) * .4, 260 + rr * 1.2, 1); b.imm = now + 400; } } }
        for (let k = 0; k < PK_PEND.length; k++) { const px = pkPendX(k, t2), py = PK_PEND[k][0]; if (dist(b.x, b.y, px, py) < 30 + PK_PR && b.z < 40) { const v = Math.cos(t2 / 1000 * 2.4 + PK_PEND[k][1]); knock(Math.sign(v || (b.x - px)), (b.y - py) / 60, 420, 1); b.imm = now + 450; } }
        for (const l of d.logs) if (Math.abs(b.y - l.y) < 16 + PK_PR && Math.abs(b.x - l.x) < 60 + PK_PR && b.z < 16) { knock(0, 1, 300, 1); b.imm = now + 600; }
        for (const [cx, cy, w] of PK_BARS) { const a = t2 / 1000 * w, ang = Math.atan2(b.y - cy, b.x - cx), rr = dist(b.x, b.y, cx, cy); if (rr > 120 + PK_PR || b.z > 18) continue; for (const aa of [a, a + Math.PI]) { const perp = Math.sin(wrapA(ang - aa)) * rr, along = Math.cos(wrapA(ang - aa)) * rr; if (along > 0 && along < 120 && Math.abs(perp) < 9 + PK_PR) { knock(-Math.sin(aa) * Math.sign(w), Math.cos(aa) * Math.sign(w), 300 + rr * Math.abs(w), 1); b.imm = now + 400; } } }
      });
    }
    d.b.forEach((b, i) => {
      if (b.fin || b.fall) return;
      if (b.z <= 0 && !pkSupport(d, b.x, b.y, tt)) { b.fall = now + 900; H.emit({ t: 'mg', e: 'pkfall', pi: i }, `🏁 ${H.name(i)} boşluğa düştü`); return; }
      b.best = Math.min(b.best, b.y);
      for (let k = PK_CP.length - 1; k > b.cp; k--) if (b.y <= PK_CP[k][1] + 10) { b.cp = k; H.fx({ e: 'pkcp', pi: i, k }); break; }
      if (b.y <= PK_FIN) { b.fin = now; d.order.push(i); H.emit({ t: 'mg', e: 'pkfin', pi: i, r: d.order.length }, `🏁 ${H.name(i)} ${d.order.length}. olarak bitirdi!`); }
    });
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b || b.fin || b.fall) return null; const tt = H.now - d.t0, sk = [.7, .85, .6, .9, .75, .8, .65, .95][pi % 8];
    let tx = 300, ty = b.y - 120, jump = false;
    const ahead = (dx, dy) => pkSupport(d, b.x + dx, b.y + dy, tt + 250);
    if (b.y > 2480) { // pistonlar: boş şeridi bekle
      tx = 300; const hit = pkPist(tt + 350).some(([x0, y0, x1, y1]) => b.y - 70 < y1 + 20 && b.y - 70 > y0 - 20 && 300 > x0 - 20 && 300 < x1 + 20); if (hit && b.y < 2760) ty = b.y + 30; }
    else if (b.y > 2170) { tx = 300; const a = tt / 1000 * PK_SPIN.w; const near = [a, a + Math.PI].some(aa => { const ang = Math.atan2(b.y - PK_SPIN.y, b.x - PK_SPIN.x); let da = wrapA(aa - ang); return da < .5 && da > -.15; }); if (near && dist(b.x, b.y, PK_SPIN.x, PK_SPIN.y) < PK_SPIN.R + 20) jump = Math.random() < sk; }
    else if (b.y > 1886) { // kayan platformlar: sıradaki satırın platformuna nişan, kenara gelince zıpla
      const row = PK_PLAT.findIndex(([y]) => y < b.y - 40); const k = row < 0 ? -1 : row; if (k >= 0) { const [x0, y0, x1] = pkPlat(k, tt + 450); tx = (x0 + x1) / 2; ty = PK_PLAT[k][0]; const sup = pkSupport(d, b.x, b.y, tt); if (!ahead(0, -30) && b.x > x0 + 15 && b.x < x1 - 15 && sup) jump = true; if (!ahead(0, -30) && Math.abs(b.x - tx) > 40) ty = b.y; } else { tx = 300; ty = 1850; if (!ahead(0, -30)) jump = true; } }
    else if (b.y > 1575) { tx = b.x; const lg = d.logs.find(l => l.y < b.y && b.y - l.y < 70 && Math.abs(l.x - b.x) < 80); if (lg) jump = Math.random() < sk; ty = b.y - 120; tx = clamp(b.x, 120, 480); const lg2 = d.logs.find(l => l.y < b.y && b.y - l.y < 160 && Math.abs(l.x - b.x) < 75); if (lg2 && !lg) tx = clamp(l2x(lg2, b.x), 110, 490); }
    else if (b.y > 1270) { tx = 300; const p = PK_PEND.findIndex(([y]) => y < b.y && b.y - y < 90); if (p >= 0 && Math.abs(pkPendX(p, tt + 300) - 300) < 70) ty = b.y + 20; }
    else if (b.y > 960) { // çöken karolar: sağlam ve ileri karoya
      let best = null, bs = -1e9; PK_TILE.forEach(([x0, y0, w, hh], k) => { if (d.tg[k] !== '1') return; const cx = x0 + w / 2, cy = y0 + hh / 2; if (cy > b.y - 10) return; const s = -Math.abs(cx - b.x) * .6 - (b.y - cy) * .2 + (b.y - cy < 80 ? 40 : 0); if (s > bs) { bs = s; best = [cx, cy]; } }); if (best) { tx = best[0]; ty = best[1]; } else { tx = 300; ty = 950; }
      if (!ahead((tx - b.x) * .2, -32)) jump = true; }
    else { tx = 300 + Math.sin(pi * 1.7) * 60; ty = PK_FIN - 40; const bar = PK_BARS.find(([cx, cy]) => dist(cx, cy, b.x, b.y) < 140); if (bar) { const [cx, cy, w] = bar, a = tt / 1000 * w, ang = Math.atan2(b.y - cy, b.x - cx); if ([a, a + Math.PI].some(aa => Math.abs(wrapA(aa - ang)) < .45)) jump = Math.random() < sk; } }
    let [x, y] = norm(tx - b.x, ty - b.y); const m = Math.min(1, dist(tx, ty, b.x, b.y) / 40);
    // boşluğa yürüme (zıplamıyorsa)
    if (!jump && b.z <= 0 && !ahead(x * 26, y * 26)) { x *= .2; y = y < 0 && ahead(0, -26) ? y : .4; }
    return { x: x * m, y: y * m, press: jump && b.z <= 0 && Math.random() < .9 };
  },
  done(d) { return d.b.every(b => b.fin); },
  score(d) { return { pts: d.b.map(b => (b.fin ? 10000 - (b.fin - d.t0) / 100 : (PK_L - b.best) / 10)), lab: d.b.map((b, i) => (b.fin ? `${d.order.indexOf(i) + 1}. bitirdi · ${((b.fin - d.t0) / 1000).toFixed(1)} sn` : `%${Math.round((PK_L - b.best) / (PK_L - PK_FIN) * 100)} ilerledi`)) }; },
  snap(d, H) { return { tt: H.now - d.t0, tg: d.tg, lg: d.logs.map(l => [l.id, r1(l.x), r1(l.y)]), p: d.b.map(b => [r1(b.x), r1(b.y), b.fin ? 2 : b.fall ? 0 : 1, r1(b.z), b.fall ? Math.max(0, b.fall - H.now) : 0, b.cp]), ord: d.order.slice() }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && q[2] === 1 && q[3] <= 0; },
  draw(g, R) {
    const d = R.d, t = R.t, tt = d.tt || 0, P = R.pos || [], raw = d.p || [];
    // kamera: kendi oyuncun (bitirdiysen/izleyiciysen en öndeki koşan)
    let fy = 2900; const mq = P[R.me], mr = raw[R.me];
    if (mq && mr && mr[2] !== 2) fy = mq[1]; else { const ys = P.filter((q, i) => raw[i] && raw[i][2] !== 2).map(q => q[1]); fy = ys.length ? Math.min(...ys) : PK_FIN; }
    const cam = clamp(fy - 400, PK_FIN - 120, PK_L - 600), S = y => y - cam, vis = (y0, y1) => S(y1) > -80 && S(y0) < 680;
    // 1) çok aşağıda kalan arazi (yavaş kayar) + aradaki bulut katmanı → yükseklik hissi
    if (!R.v3) {
      const land = pkLand(), ly = ((cam * .12) % 1200 + 1200) % 1200;
      g.drawImage(land, 0, -ly); g.drawImage(land, 0, 1200 - ly);
      const haze = g.createLinearGradient(0, 0, 0, WH); haze.addColorStop(0, 'rgba(190,220,255,.55)'); haze.addColorStop(1, 'rgba(160,200,255,.25)'); g.fillStyle = haze; g.fillRect(0, 0, WW, WH);
      for (let k = 0; k < 6; k++) { const cy = ((k * 330 - cam * .45 + t * .004 * (k % 2 ? 1 : -1) * 20) % 1980 + 1980) % 1980 - 300, cx = ((k * 211 + t * .006) % 760) - 80; pkCloud(g, cx, cy, .9 + (k % 3) * .35, .55); }
    }
    // 2) zeminler: köpük kaplı kalın platformlar (yan yüz + alttaki aşağı düşen gölge)
    const FL = ['start', 'foam_o', 'steel', 'steel', 'foam_b', 'belt', 'beam', 'foam_b', 'foam_o', 'foam_p'];
    PK_FLOOR.forEach(([x0, y0, x1, y1], k) => { if (!vis(y0, y1) || FL[k] === 'belt') return; pkSlab(g, x0, S(y0), x1 - x0, y1 - y0, FL[k]); });
    // başlangıç rampası yazısı ve sponsor şeritleri
    if (vis(2780, 3000)) { D.text(g, 'START', 300, S(2960), 34, 'rgba(255,255,255,.85)', 'rgba(20,30,60,.6)', `900 ${FONT_B}`); pkHazard(g, 40, S(2780) - 6, 520, 10); }
    // 3) yürüyen bant: kauçuk şerit + çelik silindirler + kenarda sarı-siyah uyarı
    if (vis(1570, 1845)) {
      pkShadowRect(g, 80, S(1570), 440, 275); pkSide(g, 70, S(1570), 460, 275, '#3a3c44');
      g.save(); g.beginPath(); g.rect(90, S(1570), 420, 275); g.clip();
      const bg2 = g.createLinearGradient(90, 0, 510, 0); bg2.addColorStop(0, '#1e1f24'); bg2.addColorStop(.5, '#2e3038'); bg2.addColorStop(1, '#1e1f24'); g.fillStyle = bg2; g.fillRect(90, S(1570), 420, 275);
      const off = (tt * .095) % 30; for (let y = 1570 - 30 + off; y < 1850; y += 30) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(90, S(y), 420, 3); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(90, S(y) + 3, 420, 2); }
      for (let y = 1570 - 90 + ((tt * .095) % 90); y < 1850; y += 90) for (let x = 140; x < 500; x += 90) { g.fillStyle = 'rgba(255,200,40,.55)'; g.beginPath(); g.moveTo(x - 14, S(y)); g.lineTo(x, S(y) + 14); g.lineTo(x + 14, S(y)); g.lineTo(x + 14, S(y) + 6); g.lineTo(x, S(y) + 20); g.lineTo(x - 14, S(y) + 6); g.fill(); }
      g.restore();
      pkHazard(g, 72, S(1570), 18, 275, true); pkHazard(g, 510, S(1570), 18, 275, true);
      [1572, 1843].forEach(y => { const gr = g.createLinearGradient(0, S(y) - 7, 0, S(y) + 7); gr.addColorStop(0, '#d8dce6'); gr.addColorStop(.5, '#7a7e8a'); gr.addColorStop(1, '#3a3c44'); D.rr(g, 86, S(y) - 7, 428, 14, 7, gr); });
    }
    // 4) dönen kol: perçinli çelik disk, köpük kaplı kırmızı-beyaz kol, ortada motor
    if (vis(2180, 2480)) {
      const cx = PK_SPIN.x, cy = S(PK_SPIN.y), Rr = PK_SPIN.R;
      D.ell(g, cx + 18, cy + 46, Rr + 6, Rr * .95, 'rgba(10,20,60,.28)'); D.ell(g, cx, cy + 16, Rr, Rr, '#2a2c34');
      g.drawImage(pkDisk(Rr), cx - Rr, cy - Rr);
      const a = tt / 1000 * PK_SPIN.w; g.save(); g.translate(cx, cy); g.rotate(a);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-PK_SPIN.L, 10, PK_SPIN.L * 2, 16);
      const ag = g.createLinearGradient(0, -13, 0, 13); ag.addColorStop(0, '#ff8a9a'); ag.addColorStop(.45, '#e8203a'); ag.addColorStop(1, '#7a0a18'); D.rr(g, -PK_SPIN.L, -12, PK_SPIN.L * 2, 24, 12, ag, '#4a0610', 2);
      for (let x = -PK_SPIN.L + 16; x < PK_SPIN.L - 10; x += 30) { const wg = g.createLinearGradient(0, -12, 0, 12); wg.addColorStop(0, '#fff'); wg.addColorStop(1, '#b8bcc8'); g.fillStyle = wg; g.fillRect(x, -12, 12, 24); }
      g.restore();
      const mg = g.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, 24); mg.addColorStop(0, '#fff2b0'); mg.addColorStop(.5, '#e0a820'); mg.addColorStop(1, '#6a4a08'); D.circle(g, cx, cy, 22, mg, '#3a2804', 3);
    }
    // 5) kayan platformlar: altında ray, metal kafes platform, uçlarda ikaz lambası
    for (let k = 0; k < PK_PLAT.length; k++) { const [y] = PK_PLAT[k]; if (!vis(y - 40, y + 40)) continue; g.strokeStyle = 'rgba(60,70,90,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(40, S(y)); g.lineTo(560, S(y)); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(40, S(y) - 2); g.lineTo(560, S(y) - 2); g.stroke();
      const [x0, y0, x1, y1] = pkPlat(k, tt); pkSlab(g, x0, S(y0), x1 - x0, y1 - y0, 'grate'); const on = Math.sin(t / 200 + k) > 0; D.circle(g, x0 + 10, S(y0) + 10, 4, on ? '#ffdd40' : '#7a6a20'); D.circle(g, x1 - 10, S(y0) + 10, 4, on ? '#7a6a20' : '#ffdd40'); }
    // 6) çöken karolar: cam paneller (çatlayınca kızarır ve titrer)
    PK_TILE.forEach(([x0, y0, w, hh], k) => { const st = (d.tg || '')[k]; if (st === '0' || !vis(y0, y0 + hh)) return; const sh = st === '2' ? Math.sin(t / 22 + k) * 2.5 : 0; pkSlab(g, x0 + sh, S(y0), w, hh, st === '2' ? 'glass_r' : 'glass');
      if (st === '2') { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.beginPath(); const cx = x0 + sh + w / 2, cy = S(y0) + hh / 2; for (let q = 0; q < 6; q++) { const a = q / 6 * TAU + k; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * w * .45, cy + Math.sin(a) * hh * .45); } g.stroke(); } });
    // 7) kontrol noktaları (ışıklı kapı) + bitiş takı
    PK_CP.slice(1).forEach(([, cy]) => { if (!vis(cy - 60, cy + 10)) return; const y = S(cy); [52, 548].forEach(x => { const pg = g.createLinearGradient(x - 6, 0, x + 6, 0); pg.addColorStop(0, '#9aa0ac'); pg.addColorStop(.5, '#fff'); pg.addColorStop(1, '#6a707c'); D.rr(g, x - 5, y - 56, 10, 58, 3, pg); D.circle(g, x, y - 58, 7, '#3ad0ff'); D.glow(g, x, y - 58, 20, 'rgba(60,210,255,.6)'); });
      g.save(); g.globalAlpha = .55 + .25 * Math.sin(t / 250); g.strokeStyle = '#3ad0ff'; g.lineWidth = 3; g.setLineDash([12, 8]); g.beginPath(); g.moveTo(56, y); g.lineTo(544, y); g.stroke(); g.restore(); });
    if (vis(PK_FIN - 120, PK_FIN + 20)) { const y = S(PK_FIN); for (let x = 40; x < 560; x += 20) for (let r = 0; r < 2; r++) { g.fillStyle = ((x / 20 + r) % 2) ? '#15151a' : '#f4f4f4'; g.fillRect(x, y - 10 + r * 10, 20, 10); }
      [40, 560].forEach(x => { const pg = g.createLinearGradient(x - 10, 0, x + 10, 0); pg.addColorStop(0, '#b8202a'); pg.addColorStop(.5, '#ff5a6a'); pg.addColorStop(1, '#7a1018'); D.rr(g, x - 10, y - 110, 20, 116, 6, pg, '#4a0810', 2); });
      const bg3 = g.createLinearGradient(0, y - 124, 0, y - 90); bg3.addColorStop(0, '#ff6a7a'); bg3.addColorStop(1, '#a8142a'); D.rr(g, 30, y - 124, 540, 34, 12, bg3, '#4a0810', 3); D.text(g, 'BİTİŞ', 300, y - 107, 22, '#fff', '#4a0810', `900 ${FONT_B}`);
      for (let k = 0; k < 24; k++) { const fx = 60 + ((k * 97 + t * .05) % 480), fy2 = y - 80 + ((k * 53 + t * .08) % 70); g.fillStyle = ['#ffd34a', '#3ad0ff', '#ff5ad0', '#7dff6a'][k % 4]; g.fillRect(fx, fy2, 4, 7); }
      emoji(g, '👑', 300, y - 40 + Math.sin(t / 300) * 4, 34); }
    // 8) dönen çift çubuklar: çelik direk + köpük kaplı sarı kol
    PK_BARS.forEach(([cx, cy, w]) => { if (!vis(cy - 130, cy + 130)) return; const a = tt / 1000 * w, y = S(cy); D.ell(g, cx + 14, y + 30, 120, 26, 'rgba(10,20,60,.18)'); g.save(); g.translate(cx, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-120, 8, 240, 14); const bg4 = g.createLinearGradient(0, -10, 0, 10); bg4.addColorStop(0, '#fff07a'); bg4.addColorStop(.5, '#f0b81a'); bg4.addColorStop(1, '#8a5a04'); D.rr(g, -120, -10, 240, 20, 10, bg4, '#4a3002', 2); for (let x = -112; x < 116; x += 26) { g.fillStyle = 'rgba(30,20,0,.75)'; g.beginPath(); g.moveTo(x, -10); g.lineTo(x + 10, -10); g.lineTo(x + 2, 10); g.lineTo(x - 8, 10); g.fill(); } g.restore(); const hg = g.createRadialGradient(cx - 5, y - 6, 2, cx, y, 18); hg.addColorStop(0, '#e8ecf4'); hg.addColorStop(1, '#3a3e4a'); D.circle(g, cx, y, 17, hg, '#1a1c22', 2.5); });
    // 9) sarkaçlar: çelik I-kiriş, zincir, parlak yıkım gülleleri
    PK_PEND.forEach(([py], k) => { if (!vis(py - 80, py + 50)) return; const px = pkPendX(k, tt), y = S(py), by = y - 64;
      const ig = g.createLinearGradient(0, by - 6, 0, by + 6); ig.addColorStop(0, '#c8ccd6'); ig.addColorStop(.5, '#6a6e7a'); ig.addColorStop(1, '#2a2c34'); D.rr(g, 150, by - 6, 300, 12, 3, ig, '#16171c', 1.5);
      for (let q = 0; q <= 10; q++) { const u = q / 10, lx = 300 + (px - 300) * u, lyy = by + (y - 22 - by) * u; D.ell(g, lx, lyy, 3.5, 2, null, Math.atan2(y - by, px - 300), '#4a4e58', 2); }
      D.ell(g, px + 16, y + 40, 30, 10, 'rgba(10,20,60,.3)');
      const sg = g.createRadialGradient(px - 10, y - 12, 3, px, y, 32); sg.addColorStop(0, '#d8dce6'); sg.addColorStop(.35, '#5a5e6a'); sg.addColorStop(1, '#121318'); D.circle(g, px, y, 30, sg, '#0a0a0e', 2);
      for (let s2 = 0; s2 < 8; s2++) { const a = s2 / 8 * TAU; const sp = g.createRadialGradient(px + Math.cos(a) * 31, y + Math.sin(a) * 31, 1, px + Math.cos(a) * 31, y + Math.sin(a) * 31, 6); sp.addColorStop(0, '#fff'); sp.addColorStop(1, '#4a4e58'); D.circle(g, px + Math.cos(a) * 31, y + Math.sin(a) * 31, 5, sp); } });
    // 10) pistonlar: duvardaki hidrolik gövde + krom mil + mavi itme bloğu
    pkPist(tt).forEach(([x0, y0, x1, y1]) => { if (!vis(y0 - 10, y1 + 10)) return; const left = x0 < 300, wx = left ? 22 : 560, cy = S((y0 + y1) / 2);
      D.rr(g, wx, cy - 30, 18, 60, 4, '#3a3c46', '#16171c', 2);
      const rx0 = left ? 40 : x1, rx1 = left ? x0 : 560; if (rx1 > rx0) { const cg = g.createLinearGradient(0, cy - 7, 0, cy + 7); cg.addColorStop(0, '#f4f6fa'); cg.addColorStop(.5, '#8a8e9a'); cg.addColorStop(1, '#3a3c46'); g.fillStyle = cg; g.fillRect(rx0, cy - 7, rx1 - rx0, 14); }
      pkSlab(g, x0, S(y0), x1 - x0, y1 - y0, 'push'); });
    // 11) kütükler: kabuk dokusu, yıllık halkalı uçlar
    (d.lg || []).forEach(([id, x, y]) => { if (!vis(y - 20, y + 20)) return; const sy = S(y); D.ell(g, x + 6, sy + 20, 62, 8, 'rgba(0,0,0,.4)'); const lg2 = g.createLinearGradient(0, sy - 16, 0, sy + 16); lg2.addColorStop(0, '#b07a44'); lg2.addColorStop(.4, '#7a4a22'); lg2.addColorStop(1, '#3a2008'); D.rr(g, x - 60, sy - 16, 120, 32, 14, lg2, '#2a1404', 2); const rr2 = seeded(id); for (let k = 0; k < 9; k++) { g.strokeStyle = 'rgba(40,20,5,.55)'; g.lineWidth = 1.5; g.beginPath(); const yy = sy - 12 + rr2() * 24, xx = x - 50 + rr2() * 80; g.moveTo(xx, yy); g.lineTo(xx + 14 + rr2() * 14, yy + (rr2() - .5) * 3); g.stroke(); }
      [x - 60, x + 60].forEach(ex => { D.ell(g, ex, sy, 7, 16, '#d8a868', 0, '#4a2a10', 2); D.ell(g, ex, sy, 4, 9, null, 0, 'rgba(120,70,30,.6)', 1); }); });
    // 12) oyuncular
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => { const r = raw[i] || []; if (!vis(q[1] - 40, q[1] + 40)) return; const z = r[3] || 0;
      if (r[2] === 0) { const u = clamp(1 - (r[4] || 0) / 900, 0, 1); drawPawn(g, pawnOf(R, i, q[0], S(q[1]) + u * 60, { s: 1 - u * .75, alpha: 1 - u, mood: 'dizzy' })); return; }
      if (r[2] === 1) D.ell(g, q[0], S(q[1]) + 15, 13 - Math.min(6, z / 10), 5, 'rgba(0,0,0,.35)'); drawPawn(g, pawnOf(R, i, q[0], S(q[1]), { z, h: 0, bob: 0, mood: r[2] === 2 ? 'happy' : null })); });
    // sağda ilerleme çubuğu
    D.rr(g, 578, 40, 12, 520, 6, 'rgba(10,6,24,.7)', '#fff', 1.5); PK_CP.forEach(([, cy]) => D.circle(g, 584, 40 + (cy - PK_FIN) / (PK_L - PK_FIN) * 520, 2.5, '#3ad0ff'));
    P.forEach((q, i) => { const y = 40 + clamp((q[1] - PK_FIN) / (PK_L - PK_FIN), 0, 1) * 520; D.circle(g, 584, y, i === R.me ? 7 : 5, pcol(R, i), '#000', 1.5); });
  }
};
// ---- Engelli Parkur görselleri (dokular bir kez üretilip önbellekten basılır)
const PKC = {};
function pkCache(key, w, h, fn) { const k = key + '|' + w + 'x' + h; if (PKC[k]) return PKC[k]; const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); fn(c.getContext('2d'), c.width, c.height, seeded(w * 7 + h * 13 + key.length)); return (PKC[k] = c); }
// aşağıdaki yer: tarlalar, yollar, nehir, ağaç kümeleri (havadan görünüm)
function pkLand() { return pkCache('land', 600, 1200, (g, w, h, r) => {
  g.fillStyle = '#6a9a4a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, fw = 60 + r() * 140, fh = 40 + r() * 110; g.save(); g.translate(x, y); g.rotate((r() - .5) * .5); g.fillStyle = ['#7aa852', '#9ab85a', '#c8b86a', '#5a8a3a', '#a8c070', '#d8c890'][i % 6]; g.fillRect(-fw / 2, -fh / 2, fw, fh); g.strokeStyle = 'rgba(60,80,30,.35)'; g.lineWidth = 1; for (let s2 = -fw / 2; s2 < fw / 2; s2 += 6) { g.beginPath(); g.moveTo(s2, -fh / 2); g.lineTo(s2, fh / 2); g.stroke(); } g.restore(); }
  g.strokeStyle = '#4a8ac8'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(-20, 80); for (let y = 80; y < h + 40; y += 120) g.quadraticCurveTo(100 + r() * 400, y + 60, 150 + r() * 300, y + 120); g.stroke(); g.strokeStyle = 'rgba(200,230,255,.4)'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = '#d8d0c0'; g.lineWidth = 5; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(r() * w, -10); g.bezierCurveTo(r() * w, h * .3, r() * w, h * .6, r() * w, h + 10); g.stroke(); }
  for (let i = 0; i < 260; i++) D.circle(g, r() * w, r() * h, 3 + r() * 5, `rgba(${40 + r() * 30 | 0},${80 + r() * 40 | 0},${30 + r() * 20 | 0},.9)`);
  for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h; g.fillStyle = '#c8b8a8'; g.fillRect(x, y, 8, 6); g.fillStyle = '#a83a2a'; g.fillRect(x, y, 8, 3); }
  g.filter = 'blur(1.4px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  // dikişsiz döngü için üst ve alt kenarı yumuşat
  const fade = g.createLinearGradient(0, 0, 0, 60); fade.addColorStop(0, '#7aa852'); fade.addColorStop(1, 'rgba(122,168,82,0)'); g.fillStyle = fade; g.fillRect(0, 0, w, 60); const f2 = g.createLinearGradient(0, h - 60, 0, h); f2.addColorStop(0, 'rgba(122,168,82,0)'); f2.addColorStop(1, '#7aa852'); g.fillStyle = f2; g.fillRect(0, h - 60, w, 60);
}); }
function pkCloud(g, x, y, s, a) { const c = pkCache('cloud', 260, 130, (g2, w, h, r) => { for (let k = 0; k < 14; k++) { const cx = 40 + r() * 180, cy = 50 + r() * 40, rr = 22 + r() * 30, gr = g2.createRadialGradient(cx, cy - rr * .3, 2, cx, cy, rr); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.7, 'rgba(240,246,255,.75)'); gr.addColorStop(1, 'rgba(220,230,250,0)'); g2.fillStyle = gr; g2.beginPath(); g2.arc(cx, cy, rr, 0, TAU); g2.fill(); } });
  g.save(); g.globalAlpha = a; g.drawImage(c, x, y, 260 * s, 130 * s); g.restore(); }
// zemin gölgesi: çok aşağıdaki araziye düşen yumuşak gölge (yükseklik hissi)
function pkShadowRect(g, x, y, w, h) { g.fillStyle = 'rgba(20,30,70,.16)'; D.rr(g, x + 22, y + 46, w, h, 18, 'rgba(20,30,70,.16)'); D.rr(g, x + 16, y + 34, w - 6, h - 6, 14, 'rgba(20,30,70,.14)'); }
function pkSide(g, x, y, w, h, col) { const sg = g.createLinearGradient(0, y + h - 2, 0, y + h + 22); sg.addColorStop(0, shade(col, -.15)); sg.addColorStop(1, shade(col, -.6)); g.fillStyle = sg; g.fillRect(x + 2, y + h - 4, w - 4, 24); }
function pkHazard(g, x, y, w, h, vert) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#ffcc1a'; g.fillRect(x, y, w, h); g.fillStyle = '#16161a'; const L = vert ? h : w; for (let s2 = -20; s2 < L + 20; s2 += 16) { g.beginPath(); if (vert) { g.moveTo(x, y + s2); g.lineTo(x + w, y + s2 + 8); g.lineTo(x + w, y + s2 + 16); g.lineTo(x, y + s2 + 8); } else { g.moveTo(x + s2, y + h); g.lineTo(x + s2 + 8, y); g.lineTo(x + s2 + 16, y); g.lineTo(x + s2 + 8, y + h); } g.fill(); } g.restore(); }
// döner disk dokusu
function pkDisk(Rr) { return pkCache('disk', Rr * 2, Rr * 2, (g, w, h, r) => { const c = Rr; g.save(); g.beginPath(); g.arc(c, c, Rr, 0, TAU); g.clip(); const gr = g.createRadialGradient(c - 40, c - 50, 10, c, c, Rr); gr.addColorStop(0, '#e8ecf4'); gr.addColorStop(.6, '#9aa0ae'); gr.addColorStop(1, '#5a5e6a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); pkPlate(g, 0, 0, w, h, r); for (let k = 0; k < 3; k++) { g.strokeStyle = 'rgba(30,32,40,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, Rr * (.35 + k * .25), 0, TAU); g.stroke(); } g.restore(); g.strokeStyle = '#2a2c34'; g.lineWidth = 6; g.beginPath(); g.arc(c, c, Rr - 3, 0, TAU); g.stroke(); for (let k = 0; k < 36; k++) { const a = k / 36 * TAU; D.circle(g, c + Math.cos(a) * (Rr - 3), c + Math.sin(a) * (Rr - 3), 2.2, '#d8dce6'); } }); }
// gözyaşı desenli çelik sac
function pkPlate(g, x, y, w, h, r) { g.save(); for (let yy = y + 4; yy < y + h; yy += 12) for (let xx = x + ((yy / 12) % 2 ? 4 : 10); xx < x + w; xx += 12) { g.save(); g.translate(xx, yy); g.rotate(((xx + yy) / 12) % 2 ? .8 : -.8); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-4, -1, 8, 2.2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-4, 1.2, 8, 1); g.restore(); } g.restore(); }
// platform: düşen gölge + yan yüz + malzeme dokusu (önbellekten) + parlak kenar
function pkSlab(g, x, y, w, h, kind) {
  pkShadowRect(g, x, y, w, h);
  const side = { start: '#2a3a7a', foam_o: '#e0762a', foam_b: '#2a7ae0', foam_p: '#a04ad8', steel: '#6a707e', beam: '#5a5e6a', grate: '#5a606c', glass: '#5ab0d8', glass_r: '#d8604a', push: '#2a5ad0' }[kind] || '#666';
  pkSide(g, x, y, w, h, side);
  g.drawImage(pkCache('slab_' + kind, w, h, (c, W2, H2, r) => pkTex(c, W2, H2, r, kind)), x, y);
}
function pkTex(g, w, h, r, kind) {
  const rr = (x, y, ww, hh, rad) => { g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + ww, y, x + ww, y + hh, rad); g.arcTo(x + ww, y + hh, x, y + hh, rad); g.arcTo(x, y + hh, x, y, rad); g.arcTo(x, y, x + ww, y, rad); g.closePath(); };
  rr(0, 0, w, h, 8); g.save(); g.clip();
  if (kind.startsWith('foam') || kind === 'start' || kind === 'push') {
    const base = { foam_o: '#ff9a3a', foam_b: '#3a9cff', foam_p: '#b46aff', start: '#3a4aa8', push: '#3a6aff' }[kind];
    g.fillStyle = shade(base, -.25); g.fillRect(0, 0, w, h);
    const S2 = kind === 'start' ? 40 : 30; for (let y = 0; y < h; y += S2) for (let x = 0; x < w; x += S2) { const gr = g.createRadialGradient(x + S2 * .4, y + S2 * .35, 2, x + S2 / 2, y + S2 / 2, S2 * .7); gr.addColorStop(0, shade(base, .35)); gr.addColorStop(.6, base); gr.addColorStop(1, shade(base, -.2)); g.fillStyle = gr; rr(x + 1.5, y + 1.5, S2 - 3, S2 - 3, 7); g.fill(); }
    if (kind === 'start') { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; for (let x = 60; x < w; x += 70) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, h - 10); g.stroke(); } }
  } else if (kind === 'steel' || kind === 'beam' || kind === 'grate') {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d8dce6'); gr.addColorStop(.5, '#9aa0ae'); gr.addColorStop(1, '#6a707e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (kind === 'grate') { g.strokeStyle = 'rgba(40,44,54,.75)'; g.lineWidth = 2; for (let x = 6; x < w; x += 10) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, h - 6); g.stroke(); } g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); }
    else pkPlate(g, 0, 0, w, h, r);
    if (kind === 'beam') { pkHazard(g, 0, 0, 8, h, true); pkHazard(g, w - 8, 0, 8, h, true); }
    for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) D.circle(g, x, y, 2.5, '#f4f6fa', '#3a3c46', 1);
  } else if (kind.startsWith('glass')) {
    const red = kind === 'glass_r', gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, red ? 'rgba(255,170,140,.95)' : 'rgba(200,240,255,.92)'); gr.addColorStop(1, red ? 'rgba(220,80,60,.9)' : 'rgba(90,170,230,.88)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(6, 6); g.lineTo(w * .45, 6); g.lineTo(w * .25, h - 6); g.lineTo(6, h - 6); g.fill();
    g.strokeStyle = red ? '#7a2010' : '#2a5a7a'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 1.5); g.lineTo(w - 8, 1.5); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; rr(1, 1, w - 2, h - 2, 8); g.stroke();
}

[boya, golf, parkur].forEach(G => { MINI.GAMES[G.id] = G; if (Array.isArray(MINI.ORDER) && !MINI.ORDER.includes(G.id)) MINI.ORDER.push(G.id); });
})();
