/* =====================================================================
   PARTİ TAHTASI · YENİ MİNİ OYUNLAR (Pummel Party ruhunda)
   1. Dönen Çekiç   – dönen çekiç kolunun üstünden zıpla, platformda kal
   2. Sumo Topları  – dev topların içinde çarpış, dökülen zeminden düşme
   3. Çöken Kule    – bastığın kare çöker; kat kat aşağı düş, en son düşen kazanır
   4. Taç Kapmaca   – taç kimdeyse puan onun; çarp, tacı kap
   5. Uçan Halı     – engelli tünelde süzül; çarpan geri düşer, ekrandan çıkan elenir
   partitahtasi_mini.js'ten sonra, partitahtasi.js'ten önce yüklenir; kendini listeye ekler.
   Hepsi 'phys' türü: yönetici benzetimi yapar, istemci çizer.
   ===================================================================== */
(() => {
'use strict';
const MINI = window.__PTMINI; if (!MINI) return;
const MAT = MINI.MAT, PROP = MINI.PROP;
const { D, drawPawn, emoji, FONT_B, FONT_D, shade } = MINI;
const TAU = Math.PI * 2, WW = 600, WH = 600;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const r1 = v => Math.round(v);
const norm = (x, y) => { const m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
const wrapA = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const startRing = (n, r, cx = 300, cy = 300) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const pawnOf = (R, i, x, y, extra) => { const p = R.pl[i] || {}; return Object.assign({ x, y, col: p.color, an: p.an, t: R.t, label: i === R.me ? 'SEN' : null, ring: i === R.me ? '#fff' : null }, extra || {}); };
function inputVec(H, i) { const inp = H.inp(i); let x = inp.x || 0, y = inp.y || 0; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y, m]; }
// bedenler arası esnek çarpışma (kütleli)
function collide(B, e = .9, minFx = 170) {
  const hits = [];
  for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) {
    const p = B[a], q = B[b]; if (!p.al || !q.al || p.skip || q.skip) continue;
    const dx = q.x - p.x, dy = q.y - p.y, R = p.r + q.r, dd = Math.hypot(dx, dy) || .01; if (dd >= R) continue;
    const nx = dx / dd, ny = dy / dd, im = 1 / p.m + 1 / q.m, ov = Math.max(0, R - dd - .4) * .85 / im;   // küçük pay + %85 düzeltme: temasta titreme yok
    p.x -= nx * ov / p.m; p.y -= ny * ov / p.m; q.x += nx * ov / q.m; q.y += ny * ov / q.m;
    const rv = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (rv <= 0) continue;
    const j = (1 + (rv < 25 ? 0 : e)) * rv / im;   // çok yavaş temasta sekme yok (yapışık titreşim önlenir) p.vx -= j * nx / p.m; p.vy -= j * ny / p.m; q.vx += j * nx / q.m; q.vy += j * ny / q.m;
    if (rv > minFx) hits.push({ a, b, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, v: rv });
  }
  return hits;
}
// eleme sıralaması: hayatta kalan 1000+, ölenler hayatta kaldığı saniye
const elimScore = (d, n, alive, deadAt) => ({ pts: Array.from({ length: n }, (_, i) => alive(i) ? 1000 : (deadAt[i] - d.t0) / 1000), lab: Array.from({ length: n }, (_, i) => alive(i) ? 'Ayakta kaldı 🏆' : `${((deadAt[i] - d.t0) / 1000).toFixed(1)} sn dayandı`) });
// arka plan önbelleği
const BG = {};
// zengin arka planlar (varsa satır içi basit sürümün yerine geçer)
function nebula(g, n, cols, seed) { let a = seed; const R = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (let i = 0; i < n; i++) { const x = R() * WW, y = R() * WH, rr = 80 + R() * 180, c = cols[i % cols.length]; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }
function floatRock(g, x, y, s, top) { g.save(); g.translate(x, y); g.scale(s, s); const gr = g.createLinearGradient(0, -10, 0, 60); gr.addColorStop(0, '#5a4a6a'); gr.addColorStop(1, '#1a1024'); g.fillStyle = gr; g.beginPath(); g.moveTo(-40, 0); g.lineTo(40, 0); g.lineTo(26, 22); g.lineTo(8, 56); g.lineTo(-12, 30); g.lineTo(-30, 18); g.closePath(); g.fill(); g.fillStyle = top; g.beginPath(); g.ellipse(0, 0, 41, 9, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(-8, -2, 22, 4, 0, 0, TAU); g.fill(); g.restore(); }
const BGF = {
  cekic(g) { const gr = g.createRadialGradient(300, 300, 50, 300, 300, 480); gr.addColorStop(0, '#3a1a5a'); gr.addColorStop(1, '#07030f'); g.fillStyle = gr; g.fillRect(0, 0, WW, WH); nebula(g, 7, ['rgba(255,80,160,.16)', 'rgba(90,120,255,.16)', 'rgba(255,170,80,.1)'], 11); stars(g, 160, 7); [[70, 90, .9, '#6ab04c'], [530, 120, .7, '#6ab04c'], [90, 520, .8, '#c8b48a'], [520, 510, 1, '#6ab04c']].forEach(([x, y, k, t]) => floatRock(g, x, y, k, t)); },
  toplar(g) { const gr = g.createLinearGradient(0, 0, 0, WH); gr.addColorStop(0, '#071430'); gr.addColorStop(1, '#170838'); g.fillStyle = gr; g.fillRect(0, 0, WW, WH); nebula(g, 8, ['rgba(150,90,255,.2)', 'rgba(40,200,255,.12)'], 23); stars(g, 200, 13); const pl = g.createRadialGradient(500, 90, 6, 520, 110, 70); pl.addColorStop(0, '#ffcf8a'); pl.addColorStop(.7, '#c0603a'); pl.addColorStop(1, '#3a1020'); D.circle(g, 520, 110, 70, pl); g.strokeStyle = 'rgba(255,220,180,.4)'; g.lineWidth = 3; g.beginPath(); g.ellipse(520, 110, 110, 20, -.3, 0, TAU); g.stroke(); },
  cokus(g) { const gr = g.createRadialGradient(300, 300, 40, 300, 300, 440); gr.addColorStop(0, '#ff7a1a'); gr.addColorStop(.45, '#8a2a08'); gr.addColorStop(1, '#120404'); g.fillStyle = gr; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'basalt', .8); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(90,40,30,.5)'; g.fillRect(0, 0, WW, WH); g.globalCompositeOperation = 'source-over'; let a = 5; const R = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (let k = 0; k < 30; k++) D.glow(g, R() * WW, R() * WH, 30 + R() * 50, 'rgba(255,130,40,.12)'); g.strokeStyle = '#ffb02a'; g.lineWidth = 2; g.shadowColor = '#ff7a00'; g.shadowBlur = 10; for (let i = 0; i < 14; i++) { let x = R() * WW, y = R() * WH; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - .5) * 80; y += (R() - .5) * 80; g.lineTo(x, y); } g.stroke(); } g.shadowBlur = 0; },
  tac(g) { for (let y = 0; y < WH; y += 50) for (let x = 0; x < WW; x += 50) { D.rr(g, x, y, 50, 50, 0, ((x + y) / 50) % 2 ? '#e8e0d4' : '#3a2f3a'); MAT.over(g, [x, y, 50, 50, 0], 'stone', .45, { ox: x * 3, oy: y * 7, bevel: .5 }); } const cp = g.createRadialGradient(300, 280, 60, 300, 300, 280); cp.addColorStop(0, '#c8303e'); cp.addColorStop(1, '#7a1424'); D.shadow(g, 306, 540, 240, 20, .35); g.fillStyle = cp; g.fillRect(70, 70, 460, 460); MAT.over(g, [70, 70, 460, 460, 0], 'felt', .7, { bevel: 0 }); g.strokeStyle = '#ffd34a'; g.lineWidth = 6; g.strokeRect(70, 70, 460, 460); g.strokeStyle = '#a8861a'; g.lineWidth = 2; g.strokeRect(84, 84, 432, 432); for (let k = 0; k < 16; k++) { const x = 92 + k * 26.6; D.circle(g, x, 77, 2.4, '#ffe58a'); D.circle(g, x, 523, 2.4, '#ffe58a'); } [[44, 44], [556, 44], [44, 556], [556, 556]].forEach(([x, y]) => { D.shadow(g, x + 6, y + 10, 24, 10, .4); const pg = g.createRadialGradient(x - 6, y - 8, 2, x, y, 24); pg.addColorStop(0, '#fff8e0'); pg.addColorStop(1, '#a8986a'); D.circle(g, x, y, 22, pg, '#6a5a3a', 2); D.circle(g, x, y, 9, '#ffd34a'); D.glow(g, x, y, 30, 'rgba(255,220,120,.25)'); }); }
};
function bg(id, fn) { if (BG[id]) return BG[id]; if (BGF[id]) fn = BGF[id]; const c = document.createElement('canvas'); c.width = WW; c.height = WH; const g = c.getContext('2d'); fn(g); (window.CFX&&CFX.ART?CFX.ART.enrich:(c=>c))(c, { outdoor: true, seed: id.length * 53 + 9, amt: .9 }); return (BG[id] = c); }
function stars(g, n, seed) { let a = seed; const R = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${.2 + R() * .7})`; g.beginPath(); g.arc(R() * WW, R() * WH, R() * 1.6 + .3, 0, TAU); g.fill(); } }

/* ================================================================== 1. DÖNEN ÇEKİÇ */
const CK_C = 300, CK_R = 280, CK_HUB = 46, CK_PR = 17;
const cekic = {
  id: 'cekic', name: 'Dönen Çekiç', icon: '🔨', color: '#ff7a3c', kind: 'phys', dur: 70, joy: true, btn: 'ZIPLA', angIdx: -1, lerpP: [3],
  lerp(o, A, B, u, X) { if (A.a1 != null) o.a1 = X.lerpA(A.a1, B.a1, u); if (A.a2 != null && A.two && B.two) o.a2 = X.lerpA(A.a2, B.a2, u); },
  desc: 'Demirci Kalesi\'nin tepesinde dev bir balyoz dönüyor! Sap yaklaşınca ZIPLA; çelik kafa daha yüksek, onu atlamak zor — ondan uzak dur. Balyoz giderek hızlanır, sonra ikincisi çıkar. Platformdan düşen elenir; son kalan kazanır.',
  ctl: { touch: 'Sürükle: yürü · ZIPLA: zıpla', key: 'WASD/oklar: yürü · Boşluk: zıpla' },
  start(d, H) { d.t0 = H.now; },
  init(H) { return { b: startRing(H.n, 175).map(([x, y]) => ({ x, y, vx: 0, vy: 0, z: 0, vz: 0, r: CK_PR, m: 1, al: 1, hitAt: 0, imm: 0 })), a1: 0, a2: Math.PI, w: 1.5, two: 0, t0: H.now, dead: Array(H.n).fill(0), order: [] }; },
  tick(d, H, dt) {
    if (!d.t0) d.t0 = H.now;
    d.w = 1.5 + 2.1 * H.el; d.a1 = (d.a1 + d.w * dt) % TAU;
    if (H.el > .45) { if (!d.two) { d.two = 1; H.emit({ t: 'mg', e: 'bump', x: CK_C, y: CK_C }, '🔨 İkinci kol çıktı!'); } d.a2 = (d.a2 - d.w * .8 * dt + TAU) % TAU; }
    d.b.forEach((b, i) => {
      if (!b.al) return;
      const [ix, iy] = inputVec(H, i), grounded = b.z <= 0;
      const acc = grounded ? 1300 : 420; b.vx += ix * acc * dt; b.vy += iy * acc * dt;
      if (H.press(i) && grounded) { b.vz = 360; b.z = .1; }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      d.b.forEach(b => {
        if (!b.al) return;
        const f = Math.exp(-(b.z > 0 ? .8 : 5) * h); b.vx *= f; b.vy *= f;
        const sp = Math.hypot(b.vx, b.vy), mx = b.hitAt > H.now - 500 ? 900 : 240; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
        b.x += b.vx * h; b.y += b.vy * h;
        if (b.z > 0 || b.vz > 0) { b.z += b.vz * h; b.vz -= 1150 * h; if (b.z <= 0) { b.z = 0; b.vz = 0; } }
        // göbek: ortada durana itme
        const rc = dist(b.x, b.y, CK_C, CK_C); if (rc < CK_HUB + b.r) { const [nx, ny] = norm(b.x - CK_C, b.y - CK_C); b.x = CK_C + nx * (CK_HUB + b.r); b.y = CK_C + ny * (CK_HUB + b.r); b.vx += nx * 60; b.vy += ny * 60; }
      });
      collide(d.b, .9, 200).forEach(hh => H.fx({ e: 'bonk', x: r1(hh.x), y: r1(hh.y) }));
    }
    // kollar
    const arms = d.two ? [[d.a1, d.w], [d.a2, -d.w * .8]] : [[d.a1, d.w]];
    d.b.forEach((b, i) => {
      if (!b.al || H.now < b.imm) return;
      const rr = dist(b.x, b.y, CK_C, CK_C), ang = Math.atan2(b.y - CK_C, b.x - CK_C);
      for (const [a, w] of arms) {
        if (rr > CK_R + 30 || rr < CK_HUB) continue;
        if (b.z > 16 && Math.cos(wrapA(ang - a)) * rr <= CK_R - 70) continue;
        const perp = Math.sin(wrapA(ang - a)) * rr, along = Math.cos(wrapA(ang - a)) * rr;
        const head = along > CK_R - 70;   // çelik kafa: daha geniş ve yüksek
        if (head && b.z > 30) continue;
        if (along > 0 && Math.abs(perp) < (head ? 42 : 18) + b.r) {
          // kolun dönüş yönüne doğru savur
          const tx = -Math.sin(a) * Math.sign(w), ty = Math.cos(a) * Math.sign(w), [ox, oy] = norm(b.x - CK_C, b.y - CK_C), pow = 260 + rr * .7 * Math.abs(w);
          b.vx = tx * pow + ox * 170; b.vy = ty * pow + oy * 170; b.hitAt = H.now; b.imm = H.now + 450;
          H.emit({ t: 'mg', e: 'bump', x: r1(b.x), y: r1(b.y) }); H.fx({ e: 'bonk', x: r1(b.x), y: r1(b.y) });
          break;
        }
      }
    });
    d.b.forEach((b, i) => { if (b.al && dist(b.x, b.y, CK_C, CK_C) > CK_R + 8 && b.z <= 0) { b.al = 0; d.dead[i] = H.now; d.order.push(i); H.emit({ t: 'mg', e: 'fall', pi: i, x: r1(b.x), y: r1(b.y) }, `🔨 ${H.name(i)} savruldu!`); } });
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b.al) return null;
    const rr = dist(b.x, b.y, CK_C, CK_C), ang = Math.atan2(b.y - CK_C, b.x - CK_C);
    // kolun bu açıya varış süresi
    const arms = d.two ? [[d.a1, d.w], [d.a2, -d.w * .8]] : [[d.a1, d.w]];
    let tmin = 9; arms.forEach(([a, w]) => { let da = wrapA(ang - a); if (w < 0) da = -da; if (da < 0) da += TAU; da -= (36 / Math.max(60, rr)); if (da < -.4) da += TAU; tmin = Math.min(tmin, da / Math.abs(w)); });
    const late = [.02, .05, .08, .03, .06, .1, .04, .07][pi % 8], press = tmin < .1 + late * .5 && tmin > -.05 && b.z <= 0 && Math.random() > late;
    // hedef yarıçap: orta halka
    const want = 150, [nx, ny] = norm(b.x - CK_C, b.y - CK_C), dr = want - rr;
    let x = nx * dr / 60, y = ny * dr / 60;
    d.b.forEach((q, j) => { if (j === pi || !q.al) return; const dd = dist(q.x, q.y, b.x, b.y); if (dd < 70) { const [ax, ay] = norm(b.x - q.x, b.y - q.y); x += ax * .6; y += ay * .6; } });
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), press };
  },
  done(d, H) { return d.b.filter(b => b.al).length <= (H.n > 1 ? 1 : 0); },
  score(d) { return elimScore(d, d.b.length, i => d.b[i].al, d.dead); },
  snap(d) { return { a1: +d.a1.toFixed(3), a2: +d.a2.toFixed(3), two: d.two, w: +d.w.toFixed(2), p: d.b.map(b => [r1(b.x), r1(b.y), b.al, r1(b.z)]) }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && q[2] && q[3] <= 0; },
  draw(g, R) {
    const d = R.d, t = R.t;
    if (!R.v3) { g.drawImage(bg('cekic_kale', g2 => { const gr = g2.createRadialGradient(300, 300, 60, 300, 300, 460); gr.addColorStop(0, '#ff8a3a'); gr.addColorStop(.45, '#8a2a10'); gr.addColorStop(1, '#1a0806'); g2.fillStyle = gr; g2.fillRect(0, 0, WW, WH); for (let i = 0; i < 40; i++) D.glow(g2, Math.random() * WW, Math.random() * WH, 30 + Math.random() * 40, 'rgba(255,120,30,.12)'); }), 0, 0); D.ell(g, CK_C, CK_C + 24, CK_R + 6, CK_R + 6, '#3a2a24'); }
    // platform: perçinli çelik çember + radyal meşe kalaslar + taş orta halka
    g.drawImage(bg('cekic_deck', g2 => {
      g2.save(); g2.beginPath(); g2.arc(CK_C, CK_C, CK_R, 0, TAU); g2.clip();
      const N = 36; for (let k = 0; k < N; k++) { const a0 = k / N * TAU, a1 = (k + 1) / N * TAU; g2.fillStyle = `rgb(${120 + Math.random() * 30 | 0},${78 + Math.random() * 18 | 0},${44 + Math.random() * 12 | 0})`; g2.beginPath(); g2.moveTo(CK_C, CK_C); g2.arc(CK_C, CK_C, CK_R, a0, a1); g2.closePath(); g2.fill(); g2.strokeStyle = 'rgba(30,16,6,.55)'; g2.lineWidth = 1.6; g2.beginPath(); g2.moveTo(CK_C, CK_C); g2.lineTo(CK_C + Math.cos(a0) * CK_R, CK_C + Math.sin(a0) * CK_R); g2.stroke(); }
      MAT.over(g2, () => { g2.beginPath(); g2.arc(CK_C, CK_C, CK_R, 0, TAU); }, 'wood', .75, { scale: 1.2 });
      [CK_R * .45, CK_R * .78].forEach(rr => { g2.strokeStyle = '#3a3a42'; g2.lineWidth = 7; g2.beginPath(); g2.arc(CK_C, CK_C, rr, 0, TAU); g2.stroke(); g2.strokeStyle = 'rgba(255,255,255,.18)'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(CK_C, CK_C, rr - 2.5, 0, TAU); g2.stroke(); for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; D.circle(g2, CK_C + Math.cos(a) * rr, CK_C + Math.sin(a) * rr, 2, '#8a8a94'); } });
      g2.fillStyle = '#7a746c'; g2.beginPath(); g2.arc(CK_C, CK_C, CK_HUB + 26, 0, TAU); g2.fill(); MAT.over(g2, () => { g2.beginPath(); g2.arc(CK_C, CK_C, CK_HUB + 26, 0, TAU); }, 'stone', .7);
      for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; g2.strokeStyle = 'rgba(40,36,32,.6)'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(CK_C + Math.cos(a) * (CK_HUB + 2), CK_C + Math.sin(a) * (CK_HUB + 2)); g2.lineTo(CK_C + Math.cos(a) * (CK_HUB + 26), CK_C + Math.sin(a) * (CK_HUB + 26)); g2.stroke(); }
      for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, rr = CK_HUB + 40 + Math.random() * (CK_R - 80); D.ell(g2, CK_C + Math.cos(a) * rr, CK_C + Math.sin(a) * rr, 8 + Math.random() * 12, 4, 'rgba(20,10,4,.18)', a); }
      g2.restore();
      g2.strokeStyle = '#4a4a54'; g2.lineWidth = 12; g2.beginPath(); g2.arc(CK_C, CK_C, CK_R - 6, 0, TAU); g2.stroke(); g2.strokeStyle = 'rgba(255,255,255,.22)'; g2.lineWidth = 2; g2.beginPath(); g2.arc(CK_C, CK_C, CK_R - 10, 0, TAU); g2.stroke();
      for (let k = 0; k < 72; k++) { const a = k / 72 * TAU; D.circle(g2, CK_C + Math.cos(a) * (CK_R - 6), CK_C + Math.sin(a) * (CK_R - 6), 2.4, '#9a9aa4', '#2a2a30', .8); }
    }), 0, 0);
    g.save(); g.setLineDash([16, 12]); g.lineDashOffset = -t / 30; D.circle(g, CK_C, CK_C, CK_R - 16, null, 'rgba(255,60,40,.55)', 3); g.restore();
    if (!R.v3) {
      const arm = (a, col) => {
        g.save(); g.translate(CK_C, CK_C); g.rotate(a);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(CK_HUB, 10, CK_R - CK_HUB - 40, 18);
        const gr = g.createLinearGradient(0, -9, 0, 9); gr.addColorStop(0, '#c89a5a'); gr.addColorStop(1, '#6a4420'); D.rr(g, CK_HUB - 6, -9, CK_R - CK_HUB - 30, 18, 8, gr, '#3a2410', 2);
        D.rr(g, CK_R - 70, -44, 80, 88, 8, '#3a3a44', '#16161c', 4); D.rr(g, CK_R - 64, -38, 68, 76, 6, '#6a6a76'); D.rr(g, CK_R - 70, -44, 80, 10, 4, col);
        g.restore();
      };
      if (d.two) arm(d.a2, '#3aa8ff'); arm(d.a1 || 0, '#ff5a3c');
      D.circle(g, CK_C, CK_C, CK_HUB, '#5a5a64', '#22222a', 5); g.save(); g.translate(CK_C, CK_C); g.rotate((d.a1 || 0) * 2); for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); D.rr(g, CK_HUB - 6, -5, 12, 10, 2, '#8a8a94'); } g.restore();
    }
    (R.pos || []).map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => { const raw = (d.p || [])[i] || []; if (!raw[2]) return; D.ell(g, q[0], q[1] + 14, 14 - Math.min(8, raw[3] / 8), 5, 'rgba(0,0,0,.3)'); drawPawn(g, pawnOf(R, i, q[0], q[1], { z: raw[3] || 0, h: q[2], bob: q[3] ? Math.abs(Math.sin(t / 90 + i)) * 3 : 0 })); });
  }
};

/* ================================================================== 2. SUMO TOPLARI */
const ST_BR = 30, ST_C = 300;
// yuvarlak buz platformu: merkez disk + 3 halka (dilimlere bölünmüş). [iç yarıçap, dış yarıçap, dilim sayısı]
const ST_RINGS = [[0, 72, 1], [72, 142, 8], [142, 212, 14], [212, 278, 20]];
const ST_TILES = []; ST_RINGS.forEach(([r0, r1, n], ri) => { for (let k = 0; k < n; k++) ST_TILES.push({ ri, r0, r1, a0: k / n * TAU - Math.PI / 2, a1: (k + 1) / n * TAU - Math.PI / 2 }); });
const ST_NT = ST_TILES.length;
window.__PTST = { rings: ST_RINGS, tiles: ST_TILES, C: ST_C };
const stIdx = (x, y) => { const dx = x - ST_C, dy = y - ST_C, r = Math.hypot(dx, dy); let base = 0; for (const [r0, r1, n] of ST_RINGS) { if (r < r1) { if (n === 1) return base; let a = Math.atan2(dy, dx) + Math.PI / 2; a = ((a % TAU) + TAU) % TAU; return base + Math.min(n - 1, Math.floor(a / TAU * n)); } base += n; } return -1; };
const stCenter = k => { const t = ST_TILES[k]; if (t.r0 === 0) return [ST_C, ST_C]; const a = (t.a0 + t.a1) / 2, r = (t.r0 + t.r1) / 2; return [ST_C + Math.cos(a) * r, ST_C + Math.sin(a) * r]; };
const stPath = (g, t, ox = 0, oy = 0, pad = 2.5) => { g.beginPath(); if (t.r0 === 0) { g.arc(ST_C + ox, ST_C + oy, t.r1 - pad, 0, TAU); return; } const da = pad / t.r1, db = pad / Math.max(1, t.r0); g.arc(ST_C + ox, ST_C + oy, t.r1 - pad, t.a0 + da, t.a1 - da); g.arc(ST_C + ox, ST_C + oy, t.r0 + pad, t.a1 - db, t.a0 + db, true); g.closePath(); };
const toplar = {
  id: 'toplar', name: 'Sumo Topları', icon: '🔮', color: '#7ad0ff', kind: 'phys', dur: 55, joy: true, btn: 'HIZ', angIdx: -1,
  lerp(o, A, B, u, X) { (o.p || []).forEach((q, i) => { const a = (A.p || [])[i], b = B.p[i]; if (a && b && q !== b) q[3] = +X.lerpA(a[3], b[3], Math.min(u, 1)).toFixed(3); }); },
  desc: 'Bulutların üstünde, dev bir buz sütununun tepesindeki yuvarlak platformdasın! Buz çok kaygan: toplar kayar, hızlandıkça daha sert çarpar. Platform dış halkadan içe doğru çatlayıp aşağı dökülüyor; düşen elenir. HIZ ile ani atak yap!',
  ctl: { touch: 'Sürükle: yuvarlan · HIZ: atak', key: 'WASD/oklar: yuvarlan · Boşluk: atak' },
  start(d, H) { d.t0 = H.now; },
  init(H) { return { b: startRing(H.n, 170).map(([x, y]) => ({ x, y, vx: 0, vy: 0, r: ST_BR, m: 1, al: 1, cd: 0, dash: 0, spin: 0 })), tiles: Array(ST_NT).fill(1), warn: Array(ST_NT).fill(0), next: 0, t0: H.now, dead: Array(H.n).fill(0) }; },
  tick(d, H, dt) {
    if (!d.t0) d.t0 = H.now;
    // zemin dışarıdan içe dökülür (önce uyarı titremesi)
    if (H.now > d.next && H.el > .1) {
      d.next = H.now + 900 - 480 * H.el;
      const live = d.tiles.map((v, k) => [v, k]).filter(([v, k]) => v && !d.warn[k]).map(([, k]) => k);
      if (live.length > 5) {
        const ring = k => ST_TILES[k].ri;
        const mx = Math.max(...live.map(ring)), cand = live.filter(k => ring(k) >= mx - (Math.random() < .25 ? 1 : 0));
        const k = cand[Math.floor(Math.random() * cand.length)]; d.warn[k] = H.now + 1300; H.dirty();
      }
    }
    d.warn.forEach((w, k) => { if (w && H.now > w) { d.tiles[k] = 0; d.warn[k] = 0; H.dirty(); } });
    d.b.forEach((b, i) => {
      if (!b.al) return;
      const [ix, iy, m] = inputVec(H, i); b.vx += ix * 440 * dt; b.vy += iy * 440 * dt;
      if (H.press(i) && H.now >= b.cd) { const [dx, dy] = m > .2 ? [ix / m, iy / m] : norm(b.vx || 1, b.vy); b.vx += dx * 380; b.vy += dy * 380; b.cd = H.now + 1700; b.dash = H.now + 350; }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      d.b.forEach(b => { if (!b.al) return; const f = Math.exp(-.32 * h); b.vx *= f; b.vy *= f; const sp = Math.hypot(b.vx, b.vy); if (sp > 620) { b.vx *= 620 / sp; b.vy *= 620 / sp; } b.x += b.vx * h; b.y += b.vy * h; b.spin += sp * h / ST_BR; b.m = 1 + sp / 500 + (b.dash > H.now ? 1.2 : 0); });
      collide(d.b, .95, 150).forEach(hh => H.fx({ e: 'bonk', x: r1(hh.x), y: r1(hh.y) }));
    }
    d.b.forEach((b, i) => { if (!b.al) return; const k = stIdx(b.x, b.y); if (k < 0 || !d.tiles[k]) { b.al = 0; d.dead[i] = H.now; H.emit({ t: 'mg', e: 'fall', pi: i, x: r1(clamp(b.x, 20, 580)), y: r1(clamp(b.y, 20, 580)) }, `🧊 ${H.name(i)} buz kulesinden düştü!`); } });
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b.al) return null;
    const safe = k => k >= 0 && d.tiles[k] && !d.warn[k];
    // en güvenli kare merkezine (çevresinde sağlam kare çok olan) yönel
    let best = null, bs = -1e9;
    for (let k = 0; k < ST_NT; k++) { if (!safe(k)) continue; const [cx, cy] = stCenter(k); let sc = 0; for (let a = 0; a < 8; a++) sc += safe(stIdx(cx + Math.cos(a * TAU / 8) * 62, cy + Math.sin(a * TAU / 8) * 62)) ? 1 : 0; sc -= dist(cx, cy, b.x, b.y) / 120 + ST_TILES[k].ri * .35; if (sc > bs) { bs = sc; best = [cx, cy]; } }
    if (!best) return { x: 0, y: 0 };
    let tx = best[0], ty = best[1], press = false;
    // yakında kenarda bir rakip varsa ona dal
    d.b.forEach((q, j) => { if (j === pi || !q.al) return; const k = stIdx(q.x + q.vx * .3, q.y + q.vy * .3); if (dist(q.x, q.y, b.x, b.y) < 130 && !safe(k)) { tx = q.x; ty = q.y; press = Math.random() < .05; } });
    // hız kontrolü: hedefe doğru istenen hız ile mevcut hız farkı
    const [dx, dy] = norm(tx - b.x, ty - b.y), want = Math.min(260, dist(tx, ty, b.x, b.y) * 2.2);
    let ix = (dx * want - b.vx) / 160, iy = (dy * want - b.vy) / 160; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    return { x: ix, y: iy, press: press && H.now > b.cd };
  },
  done(d, H) { return d.b.filter(b => b.al).length <= (H.n > 1 ? 1 : 0); },
  score(d) { return elimScore(d, d.b.length, i => d.b[i].al, d.dead); },
  snap(d, H) { return { tl: d.tiles.map((v, k) => (v ? (d.warn[k] ? 2 : 1) : 0)).join(''), p: d.b.map(b => [r1(b.x), r1(b.y), b.al, +(b.spin % TAU).toFixed(2), b.dash > H.now ? 1 : 0, Math.max(0, r1(b.cd - H.now))]) }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && q[2] && !q[5]; },
  draw(g, R) {
    const d = R.d, t = R.t, tl = d.tl || '';
    // uçurum: bulutların üstü (3B görünümde gerçek 3B derinlik görünsün diye çizilmez)
    if (!R.v3) g.drawImage(bg('toplar_kule', g2 => { const gr = g2.createRadialGradient(300, 300, 40, 300, 300, 460); gr.addColorStop(0, '#2a5a86'); gr.addColorStop(.5, '#7fb2d8'); gr.addColorStop(1, '#d8ecf8'); g2.fillStyle = gr; g2.fillRect(0, 0, WW, WH); for (let i = 0; i < 26; i++) { const x = Math.random() * WW, y = Math.random() * WH; if (Math.hypot(x - 300, y - 300) < 290) continue; for (let k = 0; k < 4; k++) D.ell(g2, x + k * 18 - 27, y + Math.sin(k) * 4, 26, 12, 'rgba(255,255,255,.55)'); } const sh = g2.createRadialGradient(300, 300, 0, 300, 300, 120); sh.addColorStop(0, 'rgba(160,220,255,.9)'); sh.addColorStop(1, 'rgba(160,220,255,0)'); g2.fillStyle = sh; g2.fillRect(0, 0, WW, WH); }), 0, 0);
    const TR = toplar._tr || (toplar._tr = []);
    (R.pos || []).forEach((q, i) => { const raw = (d.p || [])[i] || []; if (!raw[2] || !q) return; const L = TR[i] || (TR[i] = []), l = L[L.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 6) { L.push([q[0], q[1], t]); if (L.length > 40) L.shift(); } });
    // buz platformunun kalınlığı (yan yüz) — 3B'de gerçek kalınlık çizilir
    if (!R.v3) for (let k = 0; k < ST_NT; k++) { const v = tl[k]; if (v !== '1' && v !== '2') continue; const sh = v === '2' ? Math.sin(t / 30 + k) * 2 : 0; stPath(g, ST_TILES[k], sh, 9); g.fillStyle = v === '2' ? '#3a6e92' : '#5a9cc4'; g.fill(); }
    for (let k = 0; k < ST_NT; k++) {
      const v = tl[k]; if (v !== '1' && v !== '2') continue;
      const T = ST_TILES[k], sh = v === '2' ? Math.sin(t / 30 + k) * 2 : 0, [cx, cy] = stCenter(k);
      stPath(g, T, sh, 0); g.fillStyle = v === '2' ? '#8fbad6' : (T.ri + k) % 2 ? '#d4ecf8' : '#c4e2f4'; g.fill();
      MAT.over(g, () => stPath(g, T, sh, 0), 'ice', .65, { ox: k * 37, oy: k * 53 });
      stPath(g, T, sh, 0); g.strokeStyle = v === '2' ? '#e8f4ff' : 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.stroke();
      // kar örtüsü
      if (v === '1') { const r = (k * 9301 + 49297) % 233280 / 233280; g.save(); stPath(g, T, sh, 0); g.clip(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(cx - 8 + r * 16 + sh, cy - 6 + r * 6, 11 + r * 9, 5 + r * 4, r * 3, 0, TAU); g.fill(); if (r > .45) { g.beginPath(); g.ellipse(cx + 12 + sh, cy + 10, 7, 4, r, 0, TAU); g.fill(); } g.restore(); }
      // çatlak
      if (v === '2') { g.lineCap = 'round'; [['rgba(20,60,90,.75)', 3], ['rgba(255,255,255,.85)', 1.2]].forEach(([cc, lw]) => { g.strokeStyle = cc; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - 18 + sh, cy - 14); g.lineTo(cx + sh, cy); g.lineTo(cx - 8 + sh, cy + 18); g.moveTo(cx + sh, cy); g.lineTo(cx + 20 + sh, cy - 6); g.moveTo(cx + sh, cy); g.lineTo(cx + 14 + sh, cy + 18); g.stroke(); }); }
    }
    // sumo halkası: merkezde ince kırmızı-beyaz çember
    if (tl[0] === '1') { D.circle(g, ST_C, ST_C, 46, null, 'rgba(220,40,60,.55)', 4); D.circle(g, ST_C, ST_C, 46, null, 'rgba(255,255,255,.5)', 1.2); }
    // izler + kar tozu
    TR.forEach((L, i) => { if (!L || L.length < 2) return; const raw = (d.p || [])[i] || []; if (!raw[2]) return; g.lineCap = 'round'; for (let k = 1; k < L.length; k++) { const a = 1 - (t - L[k][2]) / 1400; if (a <= 0) continue; g.strokeStyle = `rgba(255,255,255,${(.45 * a).toFixed(3)})`; g.lineWidth = 2.5; [-9, 9].forEach(o => { const dx = L[k][0] - L[k - 1][0], dy = L[k][1] - L[k - 1][1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * o, ny = dx / l * o; g.beginPath(); g.moveTo(L[k - 1][0] + nx, L[k - 1][1] + ny + ST_BR - 6); g.lineTo(L[k][0] + nx, L[k][1] + ny + ST_BR - 6); g.stroke(); }); }
      const l = L[L.length - 1], p2 = L[L.length - 2], sp = Math.hypot(l[0] - p2[0], l[1] - p2[1]); if (t - l[2] < 120 && sp > 5) for (let k = 0; k < 5; k++) { const a = (t / 60 + k * 1.7 + i) % 1; D.circle(g, l[0] - (l[0] - p2[0]) * a * 3 + Math.sin(k * 7 + t / 90) * 10, l[1] + ST_BR - 6 - (l[1] - p2[1]) * a * 3 - a * 10, 3.5 * (1 - a), `rgba(255,255,255,${(.8 * (1 - a)).toFixed(2)})`); } });
    (R.pos || []).map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const raw = (d.p || [])[i] || []; if (!raw[2]) return; const p = R.pl[i] || {}, col = p.color || '#fff';
      D.ell(g, q[0] + 4, q[1] + ST_BR - 4, ST_BR * .9, 8, 'rgba(0,0,0,.35)');
      if (raw[4]) D.glow(g, q[0], q[1], ST_BR + 30, col + 'aa');
      MINI.standUp(g, q[0], q[1] + ST_BR, g => {
      drawPawn(g, pawnOf(R, i, q[0], q[1] + 10, { h: q[2], s: .8, bob: q[3] ? Math.abs(Math.sin(t / 70 + i)) * 2 : 0 }));
      // şeffaf top + dönen çizgiler
      const gr = g.createRadialGradient(q[0] - 10, q[1] - 12, 4, q[0], q[1], ST_BR); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(210,240,255,.22)'); gr.addColorStop(.85, col + '55'); gr.addColorStop(1, col + 'bb');
      D.circle(g, q[0], q[1], ST_BR, gr, col, 3);
      g.save(); g.beginPath(); g.arc(q[0], q[1], ST_BR - 2, 0, TAU); g.clip(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; const sp = raw[3] || 0; for (let k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(q[0], q[1], ST_BR, Math.abs(Math.cos(sp + k)) * ST_BR, 0, 0, TAU); g.stroke(); } g.restore();
      D.circle(g, q[0] - 10, q[1] - 13, 6, 'rgba(255,255,255,.75)'); D.circle(g, q[0] + 9, q[1] + 10, 3, 'rgba(255,255,255,.4)');
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(q[0], q[1] - ST_BR + 5, 12, 4, 0, 0, TAU); g.fill();   // tepede ince kar
      });
    });
  }
};

/* ================================================================== 3. ÇÖKEN KULE */
const CK2_N = 9, CK2_T = 58, CK2_O = (WW - CK2_N * CK2_T) / 2, CK2_L = 4, CK2_BREAK = 1100;
window.__PTCK = { N: CK2_N, T: CK2_T, O: CK2_O, L: CK2_L };
const cTile = (x, y) => { const cx = Math.floor((x - CK2_O) / CK2_T), cy = Math.floor((y - CK2_O) / CK2_T); return cx < 0 || cy < 0 || cx >= CK2_N || cy >= CK2_N ? -1 : cy * CK2_N + cx; };
const cokus = {
  id: 'cokus', name: 'Çöken Kule', icon: '🏚️', color: '#ffb84a', kind: 'phys', dur: 75, joy: true, btn: 'ZIPLA', angIdx: -1, lerpP: [3],
  desc: 'Dört katlı kule! Bastığın kare yarım saniye sonra çöker. Durursan düşersin; düştüğün kattan devam edersin. En alttan da düşen elenir. En son düşen kazanır! ZIPLA ile boşluk atla.',
  ctl: { touch: 'Sürükle: koş · ZIPLA: zıpla', key: 'WASD/oklar: koş · Boşluk: zıpla' },
  start(d, H) { d.t0 = H.now; },
  init(H) {
    return { b: startRing(H.n, 130).map(([x, y]) => ({ x, y, vx: 0, vy: 0, z: 0, vz: 0, lv: 0, fall: 0, al: 1, r: 14, m: 1 })),
      T: Array.from({ length: CK2_L }, () => Array(CK2_N * CK2_N).fill(0)), t0: H.now, dead: Array(H.n).fill(0), lvAt: Array(H.n).fill(0) };
  },
  tick(d, H, dt) {
    if (!d.t0) d.t0 = H.now;
    // T değeri: 0 sağlam, >0 kırılma anı (ms), -1 yok
    d.T.forEach(L => L.forEach((v, k) => { if (v > 0 && H.now >= v) { L[k] = -1; H.dirty(); } }));
    d.b.forEach((b, i) => {
      if (!b.al) return;
      if (b.fall) { if (H.now >= b.fall) { b.fall = 0; b.lv++; d.lvAt[i] = H.now; if (b.lv >= CK2_L) { b.al = 0; d.dead[i] = H.now; H.emit({ t: 'mg', e: 'fall', pi: i, x: r1(b.x), y: r1(b.y) }, `🏚️ ${H.name(i)} kuleden düştü!`); } else H.emit({ t: 'mg', e: 'bump', x: r1(b.x), y: r1(b.y) }); } return; }
      const [ix, iy] = inputVec(H, i), gr = b.z <= 0; b.vx += ix * (gr ? 1500 : 700) * dt; b.vy += iy * (gr ? 1500 : 700) * dt;
      if (H.press(i) && gr) { b.vz = 330; b.z = .1; }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      d.b.forEach(b => { if (!b.al || b.fall) return; const f = Math.exp(-6 * h); b.vx *= f; b.vy *= f; const sp = Math.hypot(b.vx, b.vy); if (sp > 250) { b.vx *= 250 / sp; b.vy *= 250 / sp; } b.x = clamp(b.x + b.vx * h, CK2_O + 6, CK2_O + CK2_N * CK2_T - 6); b.y = clamp(b.y + b.vy * h, CK2_O + 6, CK2_O + CK2_N * CK2_T - 6); if (b.z > 0 || b.vz > 0) { b.z += b.vz * h; b.vz -= 1100 * h; if (b.z <= 0) { b.z = 0; b.vz = 0; } } });
      // yalnız aynı kattakiler çarpışır
      for (let L = 0; L < CK2_L; L++) { const grp = d.b.filter(b => b.al && !b.fall && b.lv === L); collide(grp, .7, 999); }
    }
    d.b.forEach(b => {
      if (!b.al || b.fall || b.z > 0) return;
      const k = cTile(b.x, b.y), L = d.T[b.lv]; if (k < 0) return;
      if (L[k] === 0) { if (H.now - d.t0 > 1500) L[k] = H.now + CK2_BREAK; }
      else if (L[k] === -1) { b.fall = H.now + 380; b.vx *= .3; b.vy *= .3; H.dirty(); }
    });
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b.al || b.fall) return null;
    const L = d.T[b.lv], ok = k => k >= 0 && L[k] === 0;
    const cur = cTile(b.x, b.y), cx = cur % CK2_N, cy = Math.floor(cur / CK2_N);
    let best = null, bs = -1e9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= CK2_N || y >= CK2_N) continue; const k = y * CK2_N + x; if (!ok(k)) continue;
      let sc = 0; for (let ey = -2; ey <= 2; ey++) for (let ex = -2; ex <= 2; ex++) { const xx = x + ex, yy = y + ey; if (xx >= 0 && yy >= 0 && xx < CK2_N && yy < CK2_N && ok(yy * CK2_N + xx)) sc += Math.abs(ex) + Math.abs(ey) <= 1 ? 2 : 1; }
      d.b.forEach((q, j) => { if (j !== pi && q.al && q.lv === b.lv && cTile(q.x, q.y) === k) sc -= 4; });
      sc -= Math.hypot(dx, dy) * .6 + Math.random() * .8; if (sc > bs) { bs = sc; best = [CK2_O + (x + .5) * CK2_T, CK2_O + (y + .5) * CK2_T, Math.max(Math.abs(dx), Math.abs(dy))]; }
    }
    if (!best) return { x: rnd(-1, 1), y: rnd(-1, 1) };
    const [dx, dy] = norm(best[0] - b.x, best[1] - b.y);
    // önümdeki kare yoksa zıpla
    const ahead = cTile(b.x + dx * 30, b.y + dy * 30);
    return { x: dx, y: dy, press: b.z <= 0 && ahead >= 0 && L[ahead] === -1 };
  },
  done(d, H) { return d.b.filter(b => b.al).length <= (H.n > 1 ? 1 : 0); },
  score(d) { return { pts: d.b.map((b, i) => b.al ? 1000 - b.lv * 100 : (d.dead[i] - d.t0) / 1000), lab: d.b.map((b, i) => b.al ? `${b.lv + 1}. katta ayakta 🏆` : `${((d.dead[i] - d.t0) / 1000).toFixed(1)} sn dayandı`) }; },
  snap(d, H) { return { T: d.T.map(L => L.map(v => (v === -1 ? 0 : v > 0 ? (v - H.now < 260 ? 3 : 2) : 1)).join('')), p: d.b.map(b => [r1(b.x), r1(b.y), b.al, r1(b.z), b.lv, b.fall ? Math.max(0, r1(b.fall - H.now)) : 0]) }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && q[2] && q[3] <= 0 && !q[5]; },
  draw(g, R) {
    const d = R.d, t = R.t, T = d.T || [];
    if (R.v3) return;   // 3B: katlar, karolar ve oyuncular gerçek yüksekliklerinde 3B çizilir
    g.drawImage(bg('cokus', g2 => { const gr = g2.createRadialGradient(300, 300, 40, 300, 300, 440); gr.addColorStop(0, '#2a1a10'); gr.addColorStop(1, '#050208'); g2.fillStyle = gr; g2.fillRect(0, 0, WW, WH); for (let k = 0; k < 40; k++) D.glow(g2, Math.random() * WW, Math.random() * WH, 30, 'rgba(255,120,40,.05)'); }), 0, 0);
    const LC = [['#e9b46a', '#d49a50', '#ffe0a0'], ['#7ac0ff', '#5aa0e6', '#cfe8ff'], ['#9be37a', '#7ac85a', '#d6ffc0'], ['#ff8ac0', '#e66aa0', '#ffd0e6']];
    const pos = R.pos || [];
    for (let L = CK2_L - 1; L >= 0; L--) {
      const s = 1 - L * .1, off = (WW - WW * s) / 2, dark = L * .18, row = T[L] || '';
      g.save(); g.translate(off, off + L * 10); g.scale(s, s);
      for (let k = 0; k < CK2_N * CK2_N; k++) {
        const v = row[k]; if (v !== '1' && v !== '2' && v !== '3') continue;
        const x = CK2_O + (k % CK2_N) * CK2_T, y = CK2_O + Math.floor(k / CK2_N) * CK2_T, sh = v === '3' ? Math.sin(t / 25 + k) * 2.5 : 0;
        g.fillStyle = shade(LC[L][1], -.5); g.fillRect(x + 3 + sh, y + 9, CK2_T - 6, CK2_T - 6);
        MAT.tile(g, x + 3 + sh, y + 3, CK2_T - 6, CK2_T - 6, 6, shade(((k % CK2_N + Math.floor(k / CK2_N)) % 2 ? LC[L][0] : LC[L][1]), -dark), shade(LC[L][2], -dark), 2, L % 2 ? 'ice' : 'stone', .6, k);
        if (v !== '1') { g.strokeStyle = 'rgba(40,10,0,.65)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 10, y + 12); g.lineTo(x + 28, y + 26); g.lineTo(x + 20, y + 44); g.moveTo(x + 28, y + 26); g.lineTo(x + 46, y + 22); g.stroke(); }
      }
      // bu kattaki oyuncular
      pos.map((q, i) => [q, i]).filter(([q, i]) => { const raw = (d.p || [])[i] || []; return raw[2] && raw[4] === L; }).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
        const raw = d.p[i], falling = raw[5] > 0, k = falling ? 1 - raw[5] / 380 : 0;
        g.save(); if (falling) { g.globalAlpha = 1 - k * .7; }
        D.ell(g, q[0], q[1] + 12, 12, 4, 'rgba(0,0,0,.35)');
        drawPawn(g, pawnOf(R, i, q[0], q[1] + k * 30, { z: raw[3] || 0, h: q[2], s: 1 - k * .3, mood: falling ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(t / 80 + i)) * 3 : 0 }));
        g.restore();
      });
      g.restore();
    }
    D.text(g, 'KAT 1 ▸ 2 ▸ 3 ▸ 4', 300, 16, 12, '#ffe0a0', '#1b1036', `900 ${FONT_B}`);
  }
};

/* ================================================================== 4. TAÇ KAPMACA */
const TC_LO = 40, TC_HI = 560, TC_R = 17;
const tac = {
  id: 'tac', name: 'Taç Kapmaca', icon: '👑', color: '#ffd34a', kind: 'phys', dur: 45, joy: true, btn: 'ATIL', angIdx: -1,
  desc: 'Taç kimdeyse her saniye puan onun! Taçlıya çarpan tacı kapar; tacı kaybeden bir an sersemler. Taç ağırdır: taşıyan biraz yavaş. En çok saniye taç taşıyan kazanır.',
  ctl: { touch: 'Sürükle: koş · ATIL: ileri atıl', key: 'WASD/oklar: koş · Boşluk: atıl' },
  init(H) { return { b: startRing(H.n, 200).map(([x, y]) => ({ x, y, vx: 0, vy: 0, r: TC_R, m: 1, al: 1, cd: 0, dash: 0 })), king: -1, cx: 300, cy: 300, imm: 0, sec: Array(H.n).fill(0), acc: Array(H.n).fill(0), swaps: 0 }; },
  tick(d, H, dt) {
    d.b.forEach((b, i) => {
      const [ix, iy, m] = inputVec(H, i), spd = i === d.king ? 205 : b.daze > H.now ? 90 : 245;
      const k = 1 - Math.exp(-10 * dt); if (b.dash < H.now) { b.vx += (ix * spd - b.vx) * k; b.vy += (iy * spd - b.vy) * k; }
      if (H.press(i) && H.now >= b.cd) { const [dx, dy] = m > .2 ? [ix / m, iy / m] : norm(b.vx || 1, b.vy); b.vx = dx * 560; b.vy = dy * 560; b.cd = H.now + 1500; b.dash = H.now + 220; }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      d.b.forEach(b => { if (b.dash < H.now) { const f = Math.exp(-2 * h); b.vx *= f; b.vy *= f; } b.x += b.vx * h; b.y += b.vy * h; if (b.x < TC_LO) { b.x = TC_LO; b.vx = Math.abs(b.vx) * .6; } if (b.x > TC_HI) { b.x = TC_HI; b.vx = -Math.abs(b.vx) * .6; } if (b.y < TC_LO) { b.y = TC_LO; b.vy = Math.abs(b.vy) * .6; } if (b.y > TC_HI) { b.y = TC_HI; b.vy = -Math.abs(b.vy) * .6; } });
      collide(d.b, .8, 5).forEach(hh => {
        // taçlıya kim çarptıysa tacı alır
        const pairs = [[hh.a, hh.b], [hh.b, hh.a]];
        for (const [k, o] of pairs) if (k === d.king && H.now > d.imm && !(d.b[o].daze > H.now)) { d.b[k].daze = H.now + 1500; d.b[k].vx *= .2; d.b[k].vy *= .2; d.king = o; d.imm = H.now + 1100; d.swaps++; H.emit({ t: 'mg', e: 'bump', x: r1(hh.x), y: r1(hh.y) }, `👑 ${H.name(o)} tacı kaptı!`); H.fx({ e: 'bonk', x: r1(hh.x), y: r1(hh.y) }); break; }
      });
    }
    if (d.king < 0) { d.b.forEach((b, i) => { if (d.king < 0 && dist(b.x, b.y, d.cx, d.cy) < TC_R + 16) { d.king = i; d.imm = H.now + 800; H.emit({ t: 'mg', e: 'bump', x: r1(b.x), y: r1(b.y) }, `👑 ${H.name(i)} tacı ilk aldı!`); } }); }
    else { d.acc[d.king] += dt; if (d.acc[d.king] >= 1) { d.acc[d.king] -= 1; d.sec[d.king]++; const b = d.b[d.king]; H.fx({ e: 'star', pi: d.king, x: r1(b.x), y: r1(b.y - 40) }); } }
  },
  bot(d, pi, H) {
    const b = d.b[pi];
    if (d.king < 0) { const [dx, dy] = norm(d.cx - b.x, d.cy - b.y); return { x: dx, y: dy }; }
    if (b.daze > H.now) return { x: 0, y: 0 };
    if (d.king === pi) {
      // kaç: rakiplerden ve duvarlardan uzaklaş
      let x = 0, y = 0; d.b.forEach((q, j) => { if (j === pi) return; const dd = dist(q.x, q.y, b.x, b.y); const [ax, ay] = norm(b.x - q.x, b.y - q.y); x += ax * 160 / Math.max(40, dd); y += ay * 160 / Math.max(40, dd); });
      if (b.x < 120) x += (120 - b.x) / 60; if (b.x > 480) x -= (b.x - 480) / 60; if (b.y < 120) y += (120 - b.y) / 60; if (b.y > 480) y -= (b.y - 480) / 60;
      const [nx, ny] = norm(x, y); return { x: nx, y: ny };
    }
    const k = d.b[d.king], lead = .35, tx = k.x + k.vx * lead, ty = k.y + k.vy * lead, [dx, dy] = norm(tx - b.x, ty - b.y), dd = dist(k.x, k.y, b.x, b.y);
    return { x: dx, y: dy, press: dd < 110 && dd > 40 && H.now > d.imm && Math.random() < .12 };
  },
  score(d) { return { pts: d.sec.map((v, i) => v + d.acc[i] * .9), lab: d.sec.map(v => `${v} sn taç taşıdı`) }; },
  snap(d, H) { return { king: d.king, imm: H.now < d.imm ? 1 : 0, c: [d.cx, d.cy], sec: d.sec.slice(), p: d.b.map(b => [r1(b.x), r1(b.y), 1, b.dash > H.now ? 1 : 0, Math.max(0, r1(b.cd - H.now)), b.daze > H.now ? 1 : 0]) }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && !q[4]; },
  draw(g, R) {
    const d = R.d, t = R.t;
    g.drawImage(bg('tac', g2 => { g2.fillStyle = '#5a1a2a'; g2.fillRect(0, 0, WW, WH); for (let y = 0; y < WH; y += 40) for (let x = 0; x < WW; x += 40) { g2.fillStyle = ((x + y) / 40) % 2 ? '#7a2a3a' : '#6a2232'; g2.fillRect(x, y, 40, 40); } const cp = g2.createRadialGradient(300, 300, 60, 300, 300, 260); cp.addColorStop(0, '#c0303e'); cp.addColorStop(1, '#8a1a2a'); g2.fillStyle = cp; g2.fillRect(70, 70, 460, 460); g2.strokeStyle = '#ffd34a'; g2.lineWidth = 6; g2.strokeRect(70, 70, 460, 460); g2.lineWidth = 2; g2.strokeRect(84, 84, 432, 432); [[44, 44], [556, 44], [44, 556], [556, 556]].forEach(([x, y]) => { D.rr(g2, x - 18, y - 18, 36, 36, 6, '#d8c89a', '#7a6a3a', 3); D.circle(g2, x, y, 9, '#ffd34a'); }); }), 0, 0);
    if (d.king < 0 && d.c) { D.glow(g, d.c[0], d.c[1], 50, 'rgba(255,225,74,.6)'); if (!R.v3) emoji(g, '👑', d.c[0], d.c[1] - 6 + Math.sin(t / 200) * 4, 34); }
    (R.pos || []).map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const raw = (d.p || [])[i] || [], isK = d.king === i, p = R.pl[i] || {};
      if (isK) { D.glow(g, q[0], q[1], 50 + Math.sin(t / 150) * 6, 'rgba(255,225,74,.55)'); if (d.imm) D.circle(g, q[0], q[1] - 18, 32, null, 'rgba(255,255,255,.7)', 3); }
      if (raw[3]) D.glow(g, q[0], q[1], 36, (p.color || '#fff') + '99');
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], bob: q[3] ? Math.abs(Math.sin(t / 80 + i)) * 3 : 0, hat: isK && !R.v3 ? 'crown' : null, s: isK ? 1.15 : 1, mood: raw[5] ? 'dizzy' : null }));
      if (raw[5]) emoji(g, '💫', q[0], q[1] - 52, 16);
    });
    // skor şeridi
    const sec = d.sec || [], n = R.pl.length; const w = Math.min(70, 560 / n);
    R.pl.forEach((p, i) => { const x = 300 - n * w / 2 + i * w + w / 2; D.rr(g, x - w / 2 + 3, 572, w - 6, 22, 8, d.king === i ? '#ffe14a' : 'rgba(10,4,26,.75)', p.color, 2); D.text(g, `${sec[i] || 0}`, x, 584, 12, d.king === i ? '#3a1500' : '#fff', null, `900 ${FONT_B}`); });
  }
};

/* ================================================================== 5. UÇAN HALI YARIŞI */
const HL_TOP = 70, HL_BOT = 560, HL_X0 = 330, HL_SPAN = 600;
const hali = {
  id: 'hali', name: 'Uçan Halı', icon: '🧞', color: '#19e3d0', kind: 'phys', dur: 55, joy: true, flat: true, btn: 'TURBO', angIdx: -1,
  lerp(o, A, B, u) { if (typeof A.cam === 'number' && typeof B.cam === 'number' && B.cam - A.cam < 120) o.cam = A.cam + (B.cam - A.cam) * u; },
  desc: 'Uçan halınla engelli tünelde süzül! Yukarı-aşağı kaçın. Çarparsan sersemleyip geri düşersin; ekranın soluna düşen elenir. TURBO ile öne geç. Hız giderek artar!',
  ctl: { touch: 'Sürükle: yukarı/aşağı (ve ileri-geri) · TURBO', key: 'W/S ya da oklar · Boşluk: turbo' },
  start(d, H) { d.t0 = H.now; },
  init(H) {
    const ob = []; let x = 700; const R = Math.random;
    for (let k = 0; k < 140; k++) {
      const kind = k < 4 ? 0 : Math.floor(R() * 3);
      const gap = 150 - Math.min(50, k * .6), gy = HL_TOP + 60 + R() * (HL_BOT - HL_TOP - 120 - gap) + gap / 2;
      ob.push({ x: x + 200, k: kind, gy, gap: k < 4 ? gap + 40 : gap, ph: R() * TAU, amp: kind === 1 ? 50 + R() * 40 : 0 });
      x += 260 - Math.min(90, k * 1.2) + R() * 60;
    }
    return { b: Array.from({ length: H.n }, (_, i) => ({ x: 280 + (i % 2) * 20, y: HL_TOP + 40 + (i + .5) * (HL_BOT - HL_TOP - 80) / H.n, vy: 0, vx: 0, al: 1, stun: 0, cd: 0, turbo: 0 })), ob, cam: 0, spd: 160, t0: H.now, dead: Array(H.n).fill(0) };
  },
  tick(d, H, dt) {
    if (!d.t0) d.t0 = H.now;
    d.spd = 170 + 260 * H.el; d.cam += d.spd * dt;
    const obAt = (o, now) => o.gy + (o.amp ? Math.sin(now / 600 + o.ph) * o.amp : 0);
    d.b.forEach((b, i) => {
      if (!b.al) return;
      const [ix, iy, m] = inputVec(H, i);
      if (H.now < b.stun) { b.vx = -150; b.vy *= .9; }
      else {
        b.vy += (iy * 300 - b.vy) * (1 - Math.exp(-8 * dt));
        const fw = b.turbo > H.now ? 230 : ix * 70 + (b.x < 260 ? 45 : 0); b.vx += (fw - b.vx) * (1 - Math.exp(-4 * dt));
        if (H.press(i) && H.now >= b.cd) { b.turbo = H.now + 600; b.cd = H.now + 2600; }
      }
      b.x += b.vx * dt; b.y = clamp(b.y + b.vy * dt, HL_TOP + 14, HL_BOT - 14);
      b.x = Math.min(b.x, 540);
      // engel çarpışması (dünya koordinatı = b.x + cam)
      const wx = b.x + d.cam;
      if (H.now >= b.stun) for (const o of d.ob) {
        if (o.x < wx - 60) continue; if (o.x > wx + 40) break;
        if (Math.abs(o.x - wx) < 26) {
          const gy = obAt(o, H.now);
          let hit = false;
          if (o.k === 2) hit = Math.abs(b.y - gy) < 40;                           // tek blok (ortası dolu)
          else hit = b.y < gy - o.gap / 2 + 8 || b.y > gy + o.gap / 2 - 8;          // sütun boşluğu
          if (hit) { b.stun = H.now + 650; b.vx = -150; H.fx({ e: 'bonk', x: r1(b.x), y: r1(b.y) }); H.emit({ t: 'mg', e: 'bump', x: r1(b.x), y: r1(b.y) }); break; }
        }
      }
      if (b.x < -30) { b.al = 0; d.dead[i] = H.now; H.emit({ t: 'mg', e: 'mrout', pi: i, x: 20, y: r1(b.y) }, `🧞 ${H.name(i)} geride kaldı!`); }
    });
  },
  bot(d, pi, H) {
    const b = d.b[pi]; if (!b.al) return null;
    const wx = b.x + d.cam; let target = (HL_TOP + HL_BOT) / 2;
    const nx = d.ob.find(o => o.x > wx - 10);
    if (nx) {
      const tt = (nx.x - wx) / Math.max(60, d.spd), gy = nx.gy + (nx.amp ? Math.sin((H.now + tt * 1000) / 600 + nx.ph) * nx.amp : 0);
      target = nx.k === 2 ? (b.y < gy ? gy - 80 : gy + 80) : gy;
      if (nx.k === 2 && (target < HL_TOP + 20 || target > HL_BOT - 20)) target = b.y < gy ? gy + 80 : gy - 80;
    }
    const err = [16, 30, 44, 22, 36, 52, 20, 34][pi % 8];
    const dy = target + Math.sin(H.now / 500 + pi) * err - b.y;
    return { x: b.x < 260 ? .6 : 0, y: clamp(dy / 60, -1, 1), press: b.x < 180 && Math.random() < .05 };
  },
  done(d, H) { return d.b.filter(b => b.al).length <= (H.n > 1 ? 1 : 0); },
  score(d) { return { pts: d.b.map((b, i) => b.al ? 1000 + b.x / 10 : (d.dead[i] - d.t0) / 1000), lab: d.b.map((b, i) => b.al ? 'Sonuna dek uçtu 🏆' : `${((d.dead[i] - d.t0) / 1000).toFixed(1)} sn dayandı`) }; },
  snap(d, H) { const wx = d.cam; return { cam: r1(d.cam), ob: d.ob.filter(o => o.x > wx - 80 && o.x < wx + 720).map(o => [r1(o.x), o.k, r1(o.gy + (o.amp ? Math.sin(H.now / 600 + o.ph) * o.amp : 0)), r1(o.gap)]), p: d.b.map(b => [r1(b.x), r1(b.y), b.al, H.now < b.stun ? 1 : 0, b.turbo > H.now ? 1 : 0, Math.max(0, r1(b.cd - H.now))]) }; },
  btnReady(R) { const q = R.d.p && R.d.p[R.me]; return q && q[2] && !q[5]; },
  draw(g, R) {
    const d = R.d, t = R.t, cam = d.cam || 0;
    // gökyüzü + paralaks
    g.drawImage(bg('hali', g2 => { const gr = g2.createLinearGradient(0, 0, 0, WH); gr.addColorStop(0, '#2a0f55'); gr.addColorStop(.6, '#ff7a5a'); gr.addColorStop(1, '#ffd08a'); g2.fillStyle = gr; g2.fillRect(0, 0, WW, WH); stars(g2, 70, 3); D.circle(g2, 470, 150, 60, '#fff3c4'); D.glow(g2, 470, 150, 140, 'rgba(255,240,190,.35)'); }), 0, 0);
    const dunes = (sp, y, col, h) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, WH); for (let x = 0; x <= WW; x += 20) g.lineTo(x, y + Math.sin((x + cam * sp) / 90) * h + Math.sin((x + cam * sp) / 37) * h * .4); g.lineTo(WW, WH); g.closePath(); g.fill(); };
    dunes(.2, 480, '#c86a4a', 22); dunes(.45, 520, '#a8503a', 18);
    // kubbeler (uzak)
    for (let k = 0; k < 4; k++) { const x = ((k * 230 - cam * .3) % 920 + 920) % 920 - 120; D.rr(g, x, 380, 70, 110, 6, '#7a3a5a'); D.circle(g, x + 35, 380, 35, '#9a4a6a'); g.fillStyle = '#ffd34a'; g.fillRect(x + 33, 330, 4, 18); }
    // tünel sınırları
    g.fillStyle = 'rgba(40,10,40,.55)'; g.fillRect(0, 0, WW, HL_TOP); g.fillRect(0, HL_BOT, WW, WH - HL_BOT);
    g.strokeStyle = '#ffd34a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, HL_TOP); g.lineTo(WW, HL_TOP); g.moveTo(0, HL_BOT); g.lineTo(WW, HL_BOT); g.stroke();
    // engeller
    (d.ob || []).forEach(([x, k, gy, gap]) => {
      const sx = x - cam; if (sx < -60 || sx > WW + 60) return;
      if (k === 2) { D.rr(g, sx - 26, gy - 40, 52, 80, 12, '#5a2a8a', '#c69cff', 3); emoji(g, '🌀', sx, gy, 30); return; }
      const col = k === 1 ? '#3a8a5a' : '#8a4a2a', hl = k === 1 ? '#7affb0' : '#ffb07a';
      D.rr(g, sx - 22, HL_TOP - 6, 44, gy - gap / 2 - HL_TOP + 6, 6, col, hl, 3); D.rr(g, sx - 22, gy + gap / 2, 44, HL_BOT - gy - gap / 2 + 6, 6, col, hl, 3);
      D.rr(g, sx - 28, gy - gap / 2 - 14, 56, 14, 4, shade(col, .2), hl, 2); D.rr(g, sx - 28, gy + gap / 2, 56, 14, 4, shade(col, .2), hl, 2);
    });
    // sol kenar uyarısı
    const lg = g.createLinearGradient(0, 0, 60, 0); lg.addColorStop(0, 'rgba(255,40,60,.55)'); lg.addColorStop(1, 'rgba(255,40,60,0)'); g.fillStyle = lg; g.fillRect(0, HL_TOP, 60, HL_BOT - HL_TOP);
    // oyuncular: halı + piyon
    (R.pos || []).map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const raw = (d.p || [])[i] || []; if (!raw[2]) return; const p = R.pl[i] || {}, col = p.color || '#fff', wv = Math.sin(t / 120 + i) * 3;
      if (raw[4]) { for (let k = 1; k < 5; k++) D.circle(g, q[0] - 30 - k * 12, q[1] + 10, 6 - k, col + '88'); }
      g.save(); g.translate(q[0], q[1] + 12); g.rotate(raw[3] ? Math.sin(t / 40) * .3 : (q[1] - (raw[1] || q[1])) * .01);
      g.fillStyle = col; g.beginPath(); g.moveTo(-30, wv); g.quadraticCurveTo(0, -6 - wv, 30, -wv); g.lineTo(30, 8 - wv); g.quadraticCurveTo(0, 2 + wv, -30, 8 + wv); g.closePath(); g.fill();
      g.strokeStyle = '#ffd34a'; g.lineWidth = 2; g.stroke(); for (let k = -24; k <= 24; k += 12) D.circle(g, k, 4, 2, '#ffd34a');
      g.restore();
      drawPawn(g, pawnOf(R, i, q[0], q[1] - 2, { h: 0, s: .85, mood: raw[3] ? 'dizzy' : null }));
    });
  }
};

[cekic, toplar, cokus, tac, hali].forEach(G => { MINI.GAMES[G.id] = G; if (Array.isArray(MINI.ORDER) && !MINI.ORDER.includes(G.id)) MINI.ORDER.push(G.id); });
})();
