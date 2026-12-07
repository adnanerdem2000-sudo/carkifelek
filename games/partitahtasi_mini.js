/* =========================================================================
   PARTİ TAHTASI — mini oyunlar ve ortak çizim yardımcıları
   Her mini oyun iki parçadan oluşur:
     · yöneten cihaz (host): init / start / tick / act / bot / done / score / snap
     · her cihaz (çizim):    draw / move (kendi karakteri) / press / tap / key
   kind: 'own'  → oyuncu kendi konumunu yerelde hesaplar, host hız sınırıyla kabul eder
         'phys' → host fizik simülasyonu yapar, cihazlar yalnızca girdi yollar
         'ui'   → dokunma/düğme tabanlı; zamanlar host saatine göre
   Dünya boyutu 600×600. Durum JSON'a çevrilebilir tutulur.
   ========================================================================= */
(() => {
'use strict';
const TAU = Math.PI * 2, WW = 600, WH = 600;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pickR = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * k; };
const wrapA = a => { while (a > Math.PI) a -= TAU; while (a <= -Math.PI) a += TAU; return a; };
const r1 = v => Math.round(v);
const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { const x = hex2rgb(a), y = hex2rgb(b); return '#' + [0, 1, 2].map(i => clamp(Math.round(x[i] + (y[i] - x[i]) * t), 0, 255).toString(16).padStart(2, '0')).join(''); };
const shade = (h, t) => /^#[0-9a-f]{6}$/i.test(h) ? (t < 0 ? mix(h, '#140a1e', -t) : mix(h, '#ffffff', t)) : h;

/* ------------------------------------------------------------------ çizim yardımcıları */
function rrPath(g, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const FONT_D = '"Bungee","Arial Black","Segoe UI Black",sans-serif', FONT_B = '"Nunito","Segoe UI",system-ui,sans-serif';
const D = {
  circle(g, x, y, r, fill, stroke, lw) { g.beginPath(); g.arc(x, y, Math.max(.1, r), 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); } },
  ell(g, x, y, rx, ry, fill, rot = 0, stroke, lw) { g.beginPath(); g.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), rot, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); } },
  rr(g, x, y, w, h, r, fill, stroke, lw) { rrPath(g, x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); } },
  shadow(g, x, y, rx, ry, a = .25) { rx = Math.max(.1, rx); ry = Math.max(.1, ry); g.save(); g.translate(x, y); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(20,8,40,${a * 1.35})`); gr.addColorStop(.6, `rgba(20,8,40,${a})`); gr.addColorStop(1, 'rgba(20,8,40,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore(); },   // yumuşak kenarlı gölge
  text(g, s, x, y, size, fill, stroke, font, align) { const m = /^(\d{3}) (.*)$/.exec(font || ''); g.font = m ? `${m[1]} ${size}px ${m[2]}` : `${size}px ${font || FONT_D}`; g.textAlign = align || 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineWidth = Math.max(2, size * .2); g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); },
  glow(g, x, y, r, col) { const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); },
  star(g, x, y, r, fill, stroke, rot = 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); } }
};
// emoji önbelleği: her karede fillText yerine hazır küçük tuval
const emoCache = new Map();
function emoji(g, ch, x, y, size) {
  const px = Math.max(8, Math.round(size * 1.5)), key = ch + '|' + px;
  let c = emoCache.get(key);
  if (!c) {
    if (emoCache.size > 300) emoCache.clear();
    c = document.createElement('canvas'); c.width = c.height = Math.ceil(px * 1.3);
    const cg = c.getContext('2d'); cg.font = `${px}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.fillText(ch, c.width / 2, c.height / 2 + px * .06); emoCache.set(key, c);
  }
  const s = size * 1.3; g.drawImage(c, x - s / 2, y - s / 2, s, s);
}

/* ---- hayvan piyonlar ---- */
const ANIMALS = ['kedi', 'ayi', 'tavsan', 'kurbaga', 'tilki', 'panda', 'penguen', 'civciv'];
const ANIMAL_EMOJI = { kedi: '🐱', ayi: '🐻', tavsan: '🐰', kurbaga: '🐸', tilki: '🦊', panda: '🐼', penguen: '🐧', civciv: '🐤' };
const ANIMAL_NAME = { kedi: 'Kedi', ayi: 'Ayı', tavsan: 'Tavşan', kurbaga: 'Kurbağa', tilki: 'Tilki', panda: 'Panda', penguen: 'Penguen', civciv: 'Civciv' };
function ears(g, an, c, dk) {
  const pink = '#ffb3cf';
  if (an === 'kedi' || an === 'tilki') [-1, 1].forEach(s => { g.beginPath(); g.moveTo(s * 5, -17); g.lineTo(s * 17, an === 'tilki' ? -31 : -27); g.lineTo(s * 19, -7); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = dk; g.lineWidth = 2.5; g.stroke(); g.beginPath(); g.moveTo(s * 9, -16); g.lineTo(s * 16, an === 'tilki' ? -26 : -22); g.lineTo(s * 16, -11); g.closePath(); g.fillStyle = an === 'tilki' ? '#2d2340' : pink; g.fill(); });
  else if (an === 'ayi') [-14, 14].forEach(x => { D.circle(g, x, -15, 7.5, c, dk, 2.5); D.circle(g, x, -15, 3.6, shade(c, .4)); });
  else if (an === 'tavsan') [-7, 7].forEach((x, i) => { D.ell(g, x, -27, 5.5, 14, c, i ? .18 : -.18, dk, 2.5); D.ell(g, x, -26, 2.6, 9, pink, i ? .18 : -.18); });
  else if (an === 'kurbaga') [-9, 9].forEach(x => D.circle(g, x, -16, 8, c, dk, 2.5));
  else if (an === 'panda') [-14, 14].forEach(x => D.circle(g, x, -15, 7, '#2d2340', '#120a1e', 2));
  else if (an === 'civciv') { g.strokeStyle = dk; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -19); g.quadraticCurveTo(-4, -28, -1, -31); g.moveTo(0, -19); g.quadraticCurveTo(5, -27, 7, -28); g.stroke(); g.lineCap = 'butt'; }
  else if (an === 'penguen') { g.strokeStyle = dk; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-2, -19); g.quadraticCurveTo(2, -27, 6, -25); g.stroke(); }
}
function face(g, an, fx, fy, blink, mood) {
  const ex = fx * 4, ey = fy * 2.2 - 1;
  if (an === 'tilki') { g.fillStyle = '#fff6ee'; g.beginPath(); g.moveTo(-13 + ex * .5, 2 + ey); g.quadraticCurveTo(0, 20 + ey, 13 + ex * .5, 2 + ey); g.quadraticCurveTo(0, 8 + ey, -13 + ex * .5, 2 + ey); g.fill(); }
  if (an === 'penguen') D.ell(g, ex * .6, 2 + ey * .6, 14, 13, '#fff6ee');
  if (an === 'panda') { D.ell(g, -7 + ex, -2 + ey, 5.5, 7, '#2d2340', -.5); D.ell(g, 7 + ex, -2 + ey, 5.5, 7, '#2d2340', .5); }
  const eyeY = an === 'kurbaga' ? -15 : -3 + ey, eyeX = an === 'kurbaga' ? 9 : 6.5;
  [-1, 1].forEach(s => {
    const x = s * eyeX + (an === 'kurbaga' ? ex * .4 : ex);
    if (an === 'kurbaga') D.circle(g, x, eyeY, 5, '#ffffff');
    if (mood === 'dizzy') { g.strokeStyle = '#2d2340'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 3, eyeY - 3); g.lineTo(x + 3, eyeY + 3); g.moveTo(x + 3, eyeY - 3); g.lineTo(x - 3, eyeY + 3); g.stroke(); }
    else if (blink || mood === 'happy') { g.strokeStyle = '#2d2340'; g.lineWidth = 2.2; g.beginPath(); if (mood === 'happy') g.arc(x, eyeY + 1.5, 3.2, Math.PI * 1.1, Math.PI * 1.9); else { g.moveTo(x - 3, eyeY); g.lineTo(x + 3, eyeY); } g.stroke(); }
    else { D.ell(g, x, eyeY, 3, 3.8, an === 'panda' ? '#ffffff' : '#2d2340'); if (an === 'panda') D.circle(g, x, eyeY, 1.9, '#2d2340'); D.circle(g, x - 1, eyeY - 1.5, 1.1, '#ffffff'); }
  });
  if (an !== 'penguen' && an !== 'civciv' && an !== 'kurbaga') { D.ell(g, -11 + ex, 5 + ey, 3.6, 2.2, 'rgba(255,110,160,.6)'); D.ell(g, 11 + ex, 5 + ey, 3.6, 2.2, 'rgba(255,110,160,.6)'); }
  const my = 5 + ey;
  if (an === 'penguen' || an === 'civciv') { g.fillStyle = '#ff9a1f'; g.beginPath(); g.moveTo(ex - 4, my - 1); g.lineTo(ex + 4, my - 1); g.lineTo(ex + fx * 3, my + 5); g.closePath(); g.fill(); }
  else if (mood === 'dizzy') { g.strokeStyle = '#2d2340'; g.lineWidth = 1.8; g.beginPath(); g.arc(ex, my + 4, 3, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  else if (an === 'kurbaga' || mood === 'happy') { g.strokeStyle = '#2d2340'; g.lineWidth = 2; g.beginPath(); g.arc(ex, my - 2, an === 'kurbaga' ? 8 : 4.5, .25, Math.PI - .25); g.stroke(); }
  else { D.ell(g, ex, my - 1, 2.2, 1.7, an === 'tavsan' || an === 'kedi' ? '#ff7aa8' : '#2d2340'); g.strokeStyle = '#2d2340'; g.lineWidth = 1.5; g.beginPath(); g.arc(ex - 2.2, my + .6, 2.2, 0, Math.PI); g.arc(ex + 2.2, my + .6, 2.2, 0, Math.PI); g.stroke(); }
}
/* ---- karakterler: hayvan kafası + oyuncu renginde kıyafet ---- */
const FUR = {
  kedi: { b: '#f4a259', d: '#c46a22', l: '#ffe2c2', in: '#ffb3cf' },
  ayi: { b: '#a5714a', d: '#6b4426', l: '#e2bd94', in: '#d79b77' },
  tavsan: { b: '#f6f1ec', d: '#b9aea4', l: '#ffffff', in: '#ffb3cf' },
  kurbaga: { b: '#7ccf5a', d: '#3f8f2e', l: '#c9f2a8', in: '#ff9ab8' },
  tilki: { b: '#ff8a3d', d: '#b8501a', l: '#fff4e8', in: '#3a2430' },
  panda: { b: '#f8f6f2', d: '#a9a39c', l: '#ffffff', in: '#2d2340' },
  penguen: { b: '#2f3a56', d: '#151b2c', l: '#fffaf2', in: '#2f3a56' },
  civciv: { b: '#ffd84a', d: '#d89a10', l: '#fff3b0', in: '#ffb627' }
};
const INK = '#2a1b2e', OUT = 'rgba(30,18,44,.38)';   // OUT: karakterlerin yumuşak dış hattı
function earsN(g, an, F) {
  const b = F.b, d = F.d, inn = F.in;
  const tri = (s, tipX, tipY, base) => { g.beginPath(); g.moveTo(s * base[0], base[1]); g.quadraticCurveTo(s * (tipX - 3), tipY + 2, s * tipX, tipY); g.quadraticCurveTo(s * (tipX + 3), tipY + 8, s * base[2], base[3]); g.closePath(); };
  if (an === 'kedi' || an === 'tilki') [-1, 1].forEach(s => {
    tri(s, an === 'tilki' ? 15 : 14, an === 'tilki' ? -37 : -33, [4, -22, 16, -14]); g.fillStyle = an === 'tilki' ? b : b; g.fill(); g.strokeStyle = OUT; g.lineWidth = 1.2; g.stroke();
    tri(s, an === 'tilki' ? 14 : 13, an === 'tilki' ? -32 : -29, [7, -21, 13, -16]); g.fillStyle = inn; g.fill();
    if (an === 'tilki') { g.fillStyle = '#2a1b2e'; g.beginPath(); g.moveTo(s * 12, -33); g.lineTo(s * 15, -37); g.lineTo(s * 17.5, -31); g.closePath(); g.fill(); }
  });
  else if (an === 'ayi' || an === 'panda') [-13, 13].forEach(x => { const c = an === 'panda' ? '#2d2340' : b; D.circle(g, x, -22, 7, c, OUT, 1.2); D.circle(g, x, -22, 3.5, an === 'panda' ? '#4a3f5e' : inn); });
  else if (an === 'tavsan') [-1, 1].forEach(s => { g.save(); g.translate(s * 6, -24); g.rotate(s * .18 + Math.sin(Date.now() / 600 + s) * .04); D.ell(g, 0, -12, 5.5, 14, b, 0, OUT, 1.2); D.ell(g, 0, -11, 2.8, 10, inn); g.restore(); });
  else if (an === 'kurbaga') [-1, 1].forEach(s => { D.circle(g, s * 8, -24, 7.5, b, OUT, 1.2); });
  else if (an === 'civciv') { g.fillStyle = d; [[-4, -27, -6, -34], [0, -27, 1, -36], [4, -27, 7, -33]].forEach(([a1, b1, c1, d1]) => { g.beginPath(); g.ellipse((a1 + c1) / 2, (b1 + d1) / 2, 2.2, 5, Math.atan2(c1 - a1, b1 - d1), 0, TAU); g.fill(); }); }
}
function faceN(g, an, F, fx, fy, blink, mood, back) {
  const hx = fx * 3.2, hy = fy * 1.6;
  if (back) {   // arkadan görünüş: yalnız ense ve kulak içi
    if (an === 'penguen') D.ell(g, 0, -8, 12, 10, F.b);
    return;
  }
  // ağız çevresi / yüz maskesi
  if (an === 'tilki') { g.fillStyle = F.l; g.beginPath(); g.moveTo(-15 + hx, -8 + hy); g.quadraticCurveTo(-6 + hx, -2 + hy, hx, 6 + hy); g.quadraticCurveTo(6 + hx, -2 + hy, 15 + hx, -8 + hy); g.quadraticCurveTo(10 + hx, 4 + hy, hx, 8 + hy); g.quadraticCurveTo(-10 + hx, 4 + hy, -15 + hx, -8 + hy); g.fill(); }
  else if (an === 'penguen') { g.fillStyle = F.l; g.beginPath(); g.moveTo(hx, -12 + hy); g.bezierCurveTo(-8 + hx, -20 + hy, -16 + hx, -10 + hy, -12 + hx, 0 + hy); g.quadraticCurveTo(hx, 9 + hy, 12 + hx, 0 + hy); g.bezierCurveTo(16 + hx, -10 + hy, 8 + hx, -20 + hy, hx, -12 + hy); g.fill(); }
  else if (an === 'ayi' || an === 'kedi' || an === 'tavsan') D.ell(g, hx, -3 + hy, 8, 6, F.l);
  if (an === 'panda') { D.ell(g, -6.5 + hx, -9 + hy, 5, 6.5, '#2d2340', -.5); D.ell(g, 6.5 + hx, -9 + hy, 5, 6.5, '#2d2340', .5); }
  if (an === 'kedi') { g.strokeStyle = F.d; g.lineWidth = 2.2; g.lineCap = 'round'; [[-3, -26, -2, -20], [0, -27, 0, -21], [3, -26, 2, -20]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a + hx * .3, b); g.lineTo(c + hx * .3, d); g.stroke(); }); g.lineCap = 'butt'; }
  if (an === 'kurbaga') { D.circle(g, -11 + hx, -2 + hy, 2, F.d); D.circle(g, 12 + hx, -6 + hy, 1.6, F.d); }
  // gözler
  const eyeY = an === 'kurbaga' ? -24 : -9 + hy, eyeX = an === 'kurbaga' ? 8 : 6.5;
  [-1, 1].forEach(s => {
    const x = s * eyeX + (an === 'kurbaga' ? hx * .4 : hx);
    if (mood === 'dizzy') { g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); for (let a = 0; a < 9; a += .5) { const r = a * .45; g.lineTo(x + Math.cos(a + Date.now() / 120) * r, eyeY + Math.sin(a + Date.now() / 120) * r); } g.stroke(); }
    else if (blink || mood === 'happy') { g.strokeStyle = INK; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); if (mood === 'happy') g.arc(x, eyeY + 1.5, 3.2, Math.PI * 1.1, Math.PI * 1.9); else { g.moveTo(x - 3, eyeY); g.lineTo(x + 3, eyeY); } g.stroke(); g.lineCap = 'butt'; }
    else {
      if (an === 'kurbaga') { D.circle(g, x, eyeY, 5.2, '#ffffff', INK, 1.2); D.ell(g, x + fx * 1.2, eyeY + fy, 2.6, 3.2, INK); D.circle(g, x - .6 + fx, eyeY - 1.2, 1, '#fff'); return; }
      const ew = 3.4, eh = 4.4;
      D.ell(g, x, eyeY, ew, eh, an === 'panda' ? '#ffffff' : INK);
      if (an === 'panda') D.circle(g, x + fx, eyeY + fy * .6, 2, INK);
      if (an === 'kedi' || an === 'tilki') D.ell(g, x + fx * .6, eyeY, 1, 3, an === 'tilki' ? '#ffb627' : '#7fd65a');
      D.circle(g, x - 1.2, eyeY - 1.6, 1.4, '#ffffff'); D.circle(g, x + 1.1, eyeY + 1.4, .7, 'rgba(255,255,255,.8)');
    }
  });
  // yanaklar
  if (an !== 'penguen' && an !== 'kurbaga') { D.ell(g, -11 + hx, -2 + hy, 3.4, 2.1, 'rgba(255,105,150,.55)'); D.ell(g, 11 + hx, -2 + hy, 3.4, 2.1, 'rgba(255,105,150,.55)'); }
  // burun + ağız
  const my = -3 + hy;
  if (an === 'penguen' || an === 'civciv') { g.fillStyle = '#ff9a1f'; g.strokeStyle = '#b85a00'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hx - 4.5, my - 1); g.quadraticCurveTo(hx, my - 4, hx + 4.5, my - 1); g.lineTo(hx + fx * 2, my + 5); g.closePath(); g.fill(); g.stroke(); }
  else if (an === 'kurbaga') { g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(hx, my - 4, 9, .3, Math.PI - .3); g.stroke(); if (mood === 'happy') { g.fillStyle = '#ff7aa8'; g.beginPath(); g.ellipse(hx, my + 4, 3, 2, 0, 0, TAU); g.fill(); } }
  else {
    g.fillStyle = an === 'ayi' || an === 'panda' || an === 'tilki' ? INK : '#ff7aa8';
    g.beginPath(); g.moveTo(hx - 2.6, my - 2); g.quadraticCurveTo(hx, my - 3.6, hx + 2.6, my - 2); g.quadraticCurveTo(hx, my + 1.6, hx - 2.6, my - 2); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.4;
    if (mood === 'dizzy') { g.beginPath(); g.ellipse(hx, my + 4, 2.4, 2, 0, 0, TAU); g.stroke(); }
    else { g.beginPath(); g.moveTo(hx, my); g.lineTo(hx, my + 1.6); g.arc(hx - 2.2, my + 1.6, 2.2, 0, Math.PI * .9); g.moveTo(hx, my + 1.6); g.arc(hx + 2.2, my + 1.6, 2.2, Math.PI, Math.PI * .1, true); g.stroke(); }
    if (an === 'kedi' || an === 'tilki') { g.strokeStyle = 'rgba(42,27,46,.55)'; g.lineWidth = 1; [-1, 1].forEach(s => { for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(hx + s * 6, my + k * 1.6); g.lineTo(hx + s * 15, my - 1.5 + k * 3); g.stroke(); } }); }
    if (an === 'tavsan') { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = .8; g.fillRect(hx - 2, my + 1.5, 4, 3.5); g.strokeRect(hx - 2, my + 1.5, 4, 3.5); }
  }
}
function tailN(g, an, F, sw) {
  if (an === 'tilki') { g.save(); g.translate(10, 10); g.rotate(-.5 + sw * .15); D.ell(g, 10, -4, 13, 7, F.b, -.3, OUT, 1.2); D.ell(g, 19, -7, 5, 4, '#fffaf2', -.3); g.restore(); }
  else if (an === 'kedi') { g.strokeStyle = 'rgba(30,18,44,.55)'; g.lineWidth = 6.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(10, 12); g.quadraticCurveTo(24, 10 + sw * 4, 21, -2); g.stroke(); g.strokeStyle = F.b; g.lineWidth = 4; g.stroke(); g.lineCap = 'butt'; }
  else if (an === 'tavsan') D.circle(g, 11, 13, 5, '#ffffff', OUT, 1);
  else if (an === 'ayi' || an === 'panda') D.circle(g, 10, 14, 3.5, an === 'panda' ? '#2d2340' : F.d);
}
/* o: { x, y, col, an, s, t, z, bob, h (bakış yönü), alpha, ring, mood, rot, label, hat } */
let PAWN_HOOK = null, STAND_HOOK = null;
function standUp(g, x, y, fn) { if (STAND_HOOK) STAND_HOOK(g, x, y, fn); else fn(g); }            // 2.5B görünüm: piyonlar zemine değil, ayakta çizilsin diye toplanır
function drawPawn(g, o) {
  if (PAWN_HOOK) { PAWN_HOOK(g, o); return; }
  const s = o.s || 1, t = o.t || 0, c = o.col || '#19e3d0', z = o.z || 0, an = ANIMALS.includes(o.an) ? o.an : 'kedi', F = FUR[an];
  g.save(); g.translate(o.x, o.y); g.scale(s, s);
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  if (o.ring) { g.save(); g.globalAlpha *= .6 + .35 * Math.sin(t / 180); g.strokeStyle = o.ring; g.lineWidth = 3.5; g.beginPath(); g.ellipse(0, 17, 26, 9, 0, 0, TAU); g.stroke(); g.restore(); }
  D.shadow(g, 0, 18, Math.max(6, 18 - z * .12), Math.max(2, 6.5 - z * .04), .26); D.shadow(g, 0, 17, Math.max(4, 10 - z * .1), Math.max(1.5, 3.2 - z * .03), .3);
  const bob = (o.bob || 0), moving = bob > .3 || z > 0, ph = t / 85, sw = moving ? Math.sin(ph) : Math.sin(t / 700) * .15;
  g.translate(0, -z - bob);
  if (o.rot) g.rotate(o.rot);
  const h = o.h == null ? Math.PI / 2 : o.h, fx = Math.cos(h), fy = Math.sin(h), back = fy < -.55;
  const shirt = c, shD = shade(c, -.38), shL = shade(c, .35);
  // ayaklar
  [-1, 1].forEach(k => { const lift = moving ? Math.max(0, Math.sin(ph + (k > 0 ? Math.PI : 0))) * 3 : 0; D.ell(g, k * 6, 16 - lift, 5.2, 3.4, an === 'penguen' || an === 'civciv' ? '#ff9a1f' : F.d, 0, OUT, 1); });
  if (back) tailN(g, an, F, sw);
  // gövde (oyuncu renginde tulum/kazak)
  const bg = g.createLinearGradient(0, -6, 0, 16); bg.addColorStop(0, shL); bg.addColorStop(1, shirt);
  g.beginPath(); g.moveTo(-11, -2); g.quadraticCurveTo(-13, 15, 0, 15); g.quadraticCurveTo(13, 15, 11, -2); g.closePath(); g.fillStyle = bg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 1.2; g.stroke();
  { // gövde hacmi
    g.save(); g.beginPath(); g.moveTo(-11, -2); g.quadraticCurveTo(-13, 15, 0, 15); g.quadraticCurveTo(13, 15, 11, -2); g.closePath(); g.clip();
    const bs = g.createLinearGradient(-12, 0, 12, 0); bs.addColorStop(0, 'rgba(255,255,255,.16)'); bs.addColorStop(.45, 'rgba(255,255,255,0)'); bs.addColorStop(1, 'rgba(30,10,50,.3)'); g.fillStyle = bs; g.fillRect(-13, -3, 26, 19);
    g.restore();
  }
  if (!back) {
    if (an === 'penguen') D.ell(g, 0, 7, 6, 6.5, F.l);
    D.rr(g, -5, 3, 10, 7, 2.5, shD); D.circle(g, -3, 1.5, 1.3, '#ffe14a'); D.circle(g, 3, 1.5, 1.3, '#ffe14a');   // tulum cebi + düğmeler
  }
  // kollar (yürürken sallanır)
  [-1, 1].forEach(k => {
    const a = k * (moving ? sw * .7 : .15) + (an === 'penguen' ? k * .5 : 0);
    g.save(); g.translate(k * 10, 0); g.rotate(a);
    if (an === 'penguen' || an === 'civciv') D.ell(g, k * 2, 6, 3.5, 7.5, an === 'penguen' ? F.b : F.d, k * .3, OUT, 1);
    else { D.rr(g, -3, -1, 6, 10, 3, shirt, OUT, 1); D.circle(g, 0, 10, 3.3, F.b, OUT, 1); }
    g.restore();
  });
  if (!back) tailN(g, an, F, sw * 0);
  // boyun atkısı
  D.ell(g, 0, -3, 10, 3.2, shD);
  // kafa
  earsN(g, an, F);
  const hg = g.createRadialGradient(-5, -16, 2, 0, -10, 19); hg.addColorStop(0, shade(F.b, .35)); hg.addColorStop(.7, F.b); hg.addColorStop(1, shade(F.b, -.12));
  g.beginPath(); g.ellipse(0, -11, an === 'kurbaga' ? 17 : 16, an === 'kurbaga' ? 13 : 14.5, 0, 0, TAU); g.fillStyle = hg; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke();
  if (an === 'tavsan' || an === 'panda') { g.fillStyle = 'rgba(0,0,0,.04)'; g.beginPath(); g.ellipse(0, -5, 13, 7, 0, 0, Math.PI); g.fill(); }
  if (an === 'civciv' && !back) D.ell(g, 0, -4, 11, 6, F.l);
  { // kafa hacmi: alt gölge + sol üst parlama + kenar ışığı
    const hr = an === 'kurbaga' ? 17 : 16, vr = an === 'kurbaga' ? 13 : 14.5;
    g.save(); g.beginPath(); g.ellipse(0, -11, hr, vr, 0, 0, TAU); g.clip();
    const sh = g.createLinearGradient(0, -24, 0, 4); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.62, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(40,20,60,.28)'); g.fillStyle = sh; g.fillRect(-hr, -26, hr * 2, 30);
    const rim = g.createRadialGradient(9, -6, 2, 9, -6, 16); rim.addColorStop(0, 'rgba(255,240,220,0)'); rim.addColorStop(.75, 'rgba(255,240,220,0)'); rim.addColorStop(1, 'rgba(255,240,220,.22)'); g.fillStyle = rim; g.fillRect(-hr, -26, hr * 2, 30);
    g.restore();
    g.save(); g.globalAlpha *= .55; D.ell(g, -6, -19, 5.5, 3.2, 'rgba(255,255,255,.55)', -.5); g.restore();
  }
  faceN(g, an, F, fx, fy, Math.sin(t / 830 + c.charCodeAt(2)) > .985, o.mood, back);
  if (an === 'kurbaga' && !back) { /* göz kubbeleri kafanın üstünde, gözler earsN'deki kubbelere çizildi */ }
  // şapkalar
  if (o.hat === 'crown') { g.save(); g.translate(0, -29); g.beginPath(); g.moveTo(-11, 5); g.lineTo(-13, -7); g.lineTo(-6, -1); g.lineTo(0, -10); g.lineTo(6, -1); g.lineTo(13, -7); g.lineTo(11, 5); g.closePath(); g.fillStyle = '#ffd34a'; g.fill(); g.strokeStyle = '#9a5a00'; g.lineWidth = 2; g.stroke(); D.circle(g, 0, -1, 2.2, '#ff3b5c'); D.circle(g, -7, 1, 1.6, '#19e3d0'); D.circle(g, 7, 1, 1.6, '#19e3d0'); g.restore(); }
  else if (!back) { D.circle(g, -12, -21, 3, shirt, OUT, .9); }   // oyuncu renginde küçük toka (kimlik)
  g.restore();
  if (o.label) {
    g.save(); g.font = `900 ${12 * (o.ls || 1)}px ${FONT_B}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = Math.min(110, g.measureText(o.label).width + 12), y = o.y - (42 + z) * s - 6;
    D.rr(g, o.x - w / 2, y - 8 * (o.ls || 1), w, 16 * (o.ls || 1), 8, 'rgba(10,4,26,.72)', c, 1.5);
    g.fillStyle = '#fff'; g.fillText(o.label, o.x, y + .5, 104); g.restore();
  }
}

/* ------------------------------------------------------------------ ortak mini oyun yardımcıları */
// 'own' oyunlar: istemciden gelen konumu hız sınırıyla kabul et
function ownPos(d, pi, x, y, H, spd, lo, hi) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !d.p[pi]) return;
  const q = d.p[pi], last = d.pt[pi] || H.now, maxd = spd * clamp((H.now - last) / 1000, 0, 1.2) * 1.45 + 40, dd = dist(x, y, q[0], q[1]);
  if (dd > maxd) { const k = maxd / dd; x = q[0] + (x - q[0]) * k; y = q[1] + (y - q[1]) * k; }
  q[0] = clamp(x, lo, hi); q[1] = clamp(y, lo, hi); d.pt[pi] = H.now;
}
const startRing = (n, r, cx = 300, cy = 300) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU - Math.PI / 2; return [r1(cx + Math.cos(a) * r), r1(cy + Math.sin(a) * r)]; });
function steer(o, ix, iy, spd, dt, lo, hi) {
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  // ivmeli hareket: hızlanma ve kayarak durma (anında başlayıp durmaz)
  const k = 1 - Math.exp(-(m > .1 ? 13 : 9) * dt);
  o.vx = (o.vx || 0) + (ix * spd - (o.vx || 0)) * k; o.vy = (o.vy || 0) + (iy * spd - (o.vy || 0)) * k;
  const nx = o.x + o.vx * dt, ny = o.y + o.vy * dt;
  if (nx < lo || nx > hi) o.vx *= -.3; if (ny < lo || ny > hi) o.vy *= -.3;
  o.x = clamp(nx, lo, hi); o.y = clamp(ny, lo, hi);
  if (m > .1) o.h = Math.atan2(iy, ix);
  o.mv = m > .1 ? 1 : 0;
}
const norm = (x, y) => { const m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
function wallsAway(x, y, lo, hi, k = 90) { let ax = 0, ay = 0; if (x < lo + k) ax += (lo + k - x) / k; if (x > hi - k) ax -= (x - (hi - k)) / k; if (y < lo + k) ay += (lo + k - y) / k; if (y > hi - k) ay -= (y - (hi - k)) / k; return [ax, ay]; }
function rankLabel(i) { return `${i + 1}.`; }
function floorTiles(g, c1, c2, sz = 60) { for (let y = 0; y < WH; y += sz) for (let x = 0; x < WW; x += sz) { g.fillStyle = ((x + y) / sz) % 2 ? c1 : c2; g.fillRect(x, y, sz, sz); } }
function pawnOf(R, i, x, y, extra) { const p = R.pl[i] || {}, o = Object.assign({ x, y, col: p.color, an: p.an, t: R.t, label: i === R.me ? 'SEN' : null }, extra || {}); if (!o.col) o.col = p.color; if (o.rot == null && (o.bob || 0) > .4) o.rot = Math.cos(o.h || 0) * .16; return o; }

/* ------------------------------------------------------------------ sahneler: bir kez çizilip önbelleğe alınan zengin arka planlar */
const sceneCache = {};
function srnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function grassTex(g, r, base, dark, light, n = 2600) {
  g.fillStyle = base; g.fillRect(0, 0, WW, WH);
  for (let i = 0; i < 26; i++) { const x = r() * WW, y = r() * WH; const gr = g.createRadialGradient(x, y, 0, x, y, 60 + r() * 90); gr.addColorStop(0, r() < .5 ? light + '55' : dark + '44'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 160, y - 160, 320, 320); }
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = r() * WW, y = r() * WH, h = 3 + r() * 6, a = (r() - .5) * .8; g.strokeStyle = r() < .5 ? dark : light; g.globalAlpha = .35 + r() * .4; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * h, y - Math.cos(a) * h); g.stroke(); }
  g.globalAlpha = 1;
}
function flowers(g, r, n, cols) { for (let i = 0; i < n; i++) { const x = 20 + r() * (WW - 40), y = 20 + r() * (WH - 40), c = cols[Math.floor(r() * cols.length)]; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; D.circle(g, x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.6, c); } D.circle(g, x, y, 1.8, '#ffe14a'); } }
function treeTop(g, x, y, s, r) { D.shadow(g, x + 14 * s, y + 18 * s, 46 * s, 22 * s, .3); [[0, 0, 38], [-24, 8, 26], [24, 6, 28], [-8, -20, 26], [14, -16, 22]].forEach(([dx, dy, rr]) => { const c = r() < .5 ? '#3f8a35' : '#4c9c3e'; D.circle(g, x + dx * s, y + dy * s, rr * s, c); }); [[-10, -14, 12], [10, -6, 9]].forEach(([dx, dy, rr]) => D.circle(g, x + dx * s, y + dy * s, rr * s, 'rgba(255,255,255,.12)')); for (let k = 0; k < 4; k++) D.circle(g, x + (r() - .5) * 50 * s, y + (r() - .5) * 40 * s, 4 * s, '#ff5a5a'); }
function sandTex(g, r, base) { g.fillStyle = base; g.fillRect(0, 0, WW, WH); for (let i = 0; i < 3500; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.18)' : 'rgba(120,80,30,.14)'; g.fillRect(r() * WW, r() * WH, 1.6, 1.6); } g.strokeStyle = 'rgba(160,110,50,.18)'; g.lineWidth = 2; for (let y = 30; y < WH; y += 26) { g.beginPath(); for (let x = 0; x <= WW; x += 12) g.lineTo(x, y + Math.sin(x / 34 + y) * 4); g.stroke(); } }
function vign(g, a = .45) { const gr = g.createRadialGradient(300, 300, 200, 300, 300, 440); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${a})`); g.fillStyle = gr; g.fillRect(0, 0, WW, WH); }
/* ------------------------------------------------------------------ MALZEME KÜTÜPHANESİ
   Döşenebilir gri tonlu ayrıntı dokuları (taş, ahşap, kum, buz, metal, keçe, çim, bazalt, asfalt).
   MAT.over(): bir alanın düz rengini bozmadan üstüne "overlay" ile malzeme ayrıntısı ve kenar pahı (bevel) ekler.
   Hem pişirilmiş sahnelerde hem de her karede çizilen karo/zeminlerde kullanılır. */
const MAT = (() => {
  const S = 256, cache = {}, pats = new WeakMap();
  function vnoise(seed, P) { // periyodik (döşenebilir) değer gürültüsü
    let a = seed >>> 0 || 1; const R = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
    const grid = []; for (let i = 0; i < P * P; i++) grid.push(R());
    const at = (x, y) => grid[((y % P + P) % P) * P + ((x % P + P) % P)], f = t => t * t * (3 - 2 * t);
    return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = f(x - X), fy = f(y - Y); const p = at(X, Y), q = at(X + 1, Y), r = at(X, Y + 1), s = at(X + 1, Y + 1); return p + (q - p) * fx + (r - p) * fy + (p - q - r + s) * fx * fy; };
  }
  function fbm(seed, base, oct) { const ns = []; for (let o = 0; o < oct; o++) ns.push(vnoise(seed + o * 101, base << o)); return (u, v) => { let t = 0, amp = .5, n = 0; for (let o = 0; o < oct; o++) { t += ns[o](u * (base << o), v * (base << o)) * amp; n += amp; amp *= .5; } return t / n; }; }
  function cells(seed, n) { let a = seed; const R = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; const pts = []; for (let i = 0; i < n; i++) pts.push([R() * S, R() * S, R()]); return (x, y) => { let d1 = 1e9, d2 = 1e9, id = 0; for (const p of pts) for (let ox = -S; ox <= S; ox += S) for (let oy = -S; oy <= S; oy += S) { const dx = x - p[0] - ox, dy = y - p[1] - oy, dd = dx * dx + dy * dy; if (dd < d1) { d2 = d1; d1 = dd; id = p[2]; } else if (dd < d2) d2 = dd; } return [Math.sqrt(d2) - Math.sqrt(d1), id]; }; }
  const GEN = {
    stone(x, y, k) { const [e, id] = k.c(x, y); const m = e < 2.2 ? .18 : e < 4 ? .38 : .5 + (id - .5) * .22; return m + (k.n(x / S, y / S) - .5) * .35 + (Math.random() - .5) * .08 + (e > 4 && e < 7 ? .06 : 0); },
    wood(x, y, k) { const w = k.n(x / S * .25, y / S * 4); const g = Math.sin((y / S * 22 + w * 9) * Math.PI) * .5 + .5; return .5 + (g - .5) * .22 + (k.n(x / S, y / S) - .5) * .3 + (Math.random() - .5) * .05; },
    sand(x, y, k) { const rp = Math.sin((y / S * 10 + k.n(x / S, y / S) * 3) * Math.PI * 2) * .06; return .5 + rp + (k.n(x / S, y / S) - .5) * .25 + (Math.random() - .5) * .22; },
    ice(x, y, k) { const c = k.n(x / S, y / S); const [e] = k.c(x, y); return .5 + (c - .5) * .45 + (e < 1.4 ? .25 : 0) + (Math.random() - .5) * .03; },
    metal(x, y, k) { const br = (k.n(x / S * 8, y / S * .3) - .5) * .25; const dx = ((x % 32) - 16), dy = ((y % 32) - 16), dd = Math.abs(dx + dy) < 3 && Math.abs(dx - dy) < 14 ? .2 : Math.abs(dx - dy) < 3 && Math.abs(dx + dy) < 14 ? -.15 : 0; return .5 + br + dd + (Math.random() - .5) * .05; },
    felt(x, y, k) { return .5 + (k.n(x / S, y / S) - .5) * .25 + (Math.random() - .5) * .28; },
    grass(x, y, k) { return .5 + (k.n(x / S, y / S) - .5) * .4 + (Math.random() < .12 ? (Math.random() - .3) * .5 : 0); },
    basalt(x, y, k) { const [e, id] = k.c(x, y); return (e < 3 ? .2 : .45 + (id - .5) * .2) + (k.n(x / S, y / S) - .5) * .3 + (Math.random() - .5) * .1; },
    asphalt(x, y, k) { return .5 + (k.n(x / S, y / S) - .5) * .2 + (Math.random() - .5) * .35; },
    crystal(x, y, k) { const [e, id] = k.c(x, y); return .45 + id * .2 + (e < 1.6 ? .3 : 0) + (k.n(x / S, y / S) - .5) * .15; }
  };
  const CELLN = { stone: 22, ice: 9, basalt: 30, crystal: 14 };
  function tex(kind) {
    if (cache[kind]) return cache[kind];
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), D8 = im.data;
    const k = { n: fbm(kind.length * 977 + 13, 4, 4), c: CELLN[kind] ? cells(kind.charCodeAt(0) * 31 + 7, CELLN[kind]) : null };
    // cells() pahalı: önce küçük ızgarada önhesapla
    let C = null; if (k.c) { C = new Float32Array(S * S * 2); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = k.c(x, y); C[(y * S + x) * 2] = r[0]; C[(y * S + x) * 2 + 1] = r[1]; } k.c = (x, y) => { const i = ((y | 0) * S + (x | 0)) * 2; return [C[i], C[i + 1]]; }; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = Math.max(0, Math.min(1, GEN[kind](x, y, k))) * 255, i = (y * S + x) * 4; D8[i] = D8[i + 1] = D8[i + 2] = v; D8[i + 3] = 255; }
    g.putImageData(im, 0, 0); return (cache[kind] = c);
  }
  function pat(g, kind) { let m = pats.get(g); if (!m) pats.set(g, m = {}); return m[kind] || (m[kind] = g.createPattern(tex(kind), 'repeat')); }
  // alanı malzeme ayrıntısıyla kapla. path: () => g.beginPath()... ya da [x,y,w,h,r]
  function over(g, path, kind, a = .55, o = {}) {
    g.save();
    if (Array.isArray(path)) { const [x, y, w, h, r] = path; g.beginPath(); if (g.roundRect && r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); } else path();
    g.clip();
    const p = pat(g, kind); if (o.scale || o.ox) { try { p.setTransform(new DOMMatrix().translate(o.ox || 0, o.oy || 0).scale(o.scale || 1)); } catch { /* */ } } else { try { p.setTransform(new DOMMatrix()); } catch { /* */ } }
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = a; g.fillStyle = p; g.fillRect(-2000, -2000, 5000, 5000);
    g.restore();
    if (Array.isArray(path) && o.bevel !== 0) bevel(g, path, o.bevel || 1);
  }
  // kenar pahı: sol-üst ışık, sağ-alt gölge (kabartma hissi)
  function bevel(g, [x, y, w, h, r = 0], k = 1) {
    g.save(); g.beginPath(); if (g.roundRect && r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.clip();
    g.lineWidth = 3 * k;
    g.strokeStyle = `rgba(255,255,255,${.28 * k})`; g.beginPath(); g.moveTo(x + 1, y + h - r); g.lineTo(x + 1, y + 1 + r * .3); g.quadraticCurveTo(x + 1, y + 1, x + r * .3 + 1, y + 1); g.lineTo(x + w - r, y + 1); g.stroke();
    g.strokeStyle = `rgba(0,0,0,${.3 * k})`; g.beginPath(); g.moveTo(x + w - 1, y + r); g.lineTo(x + w - 1, y + h - 1); g.lineTo(x + r, y + h - 1); g.stroke();
    const gr = g.createLinearGradient(x, y, x + w * .4, y + h); gr.addColorStop(0, `rgba(255,255,255,${.1 * k})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.restore();
  }
  // tüm tuvali kapla
  function fill(g, kind, a = .5, o) { over(g, () => { g.beginPath(); g.rect(0, 0, 600, 600); }, kind, a, o); }
  // önbellekli dokulu karo: aynı görünüm bir kez çizilir, sonra drawImage ile basılır (her karede ucuz)
  const tiles = new Map();
  function tile(g, x, y, w, h, r, fill, stroke, lw, kind, a = .6, v = 0) {
    const W = Math.ceil(w), H = Math.ceil(h), key = `${W}|${H}|${r}|${fill}|${stroke}|${lw}|${kind}|${a}|${v & 3}`;
    let c = tiles.get(key);
    if (!c) {
      if (tiles.size > 600) tiles.clear();
      c = document.createElement('canvas'); c.width = W + 2; c.height = H + 2; const cg = c.getContext('2d');
      D.rr(cg, 1, 1, w, h, r, fill, stroke, lw); over(cg, [1, 1, w, h, r], kind, a, { ox: (v & 3) * 67, oy: (v & 3) * 109 });
      tiles.set(key, c);
    }
    g.drawImage(c, x - 1, y - 1);
  }
  return { tex, pat, over, bevel, fill, tile };
})();

/* ------------------------------------------------------------------ gölgeli dekor parçaları */
const PROP = {
  rock(g, x, y, s, col = '#8a8a94') {
    D.shadow(g, x + 6 * s, y + 8 * s, 22 * s, 9 * s, .35);
    g.save(); g.translate(x, y); g.scale(s, s);
    const gr = g.createLinearGradient(-16, -16, 14, 12); gr.addColorStop(0, shade(col, .35)); gr.addColorStop(.55, col); gr.addColorStop(1, shade(col, -.45));
    g.fillStyle = gr; g.beginPath(); g.moveTo(-20, 6); g.lineTo(-15, -9); g.lineTo(-3, -15); g.lineTo(12, -11); g.lineTo(20, 1); g.lineTo(14, 10); g.lineTo(-8, 12); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(-15, -9); g.lineTo(-3, -15); g.lineTo(2, -6); g.lineTo(-9, -3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(90,140,60,.35)'; g.beginPath(); g.ellipse(-6, -10, 6, 2.5, -.3, 0, TAU); g.fill();
    g.restore();
  },
  bush(g, x, y, s, r, col = '#3f8a35') {
    D.shadow(g, x + 10 * s, y + 12 * s, 34 * s, 14 * s, .32);
    const blobs = [[0, 0, 20], [-16, 5, 14], [16, 4, 15], [-6, -12, 14], [9, -10, 12]];
    blobs.forEach(([dx, dy, rr]) => { const cx = x + dx * s, cy = y + dy * s, R2 = rr * s, gr = g.createRadialGradient(cx - R2 * .4, cy - R2 * .5, R2 * .1, cx, cy, R2); gr.addColorStop(0, shade(col, .32)); gr.addColorStop(.7, col); gr.addColorStop(1, shade(col, -.35)); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R2, 0, TAU); g.fill(); });
    for (let k = 0; k < 14; k++) { const a = r() * TAU, d2 = r() * 18 * s; g.fillStyle = r() < .5 ? 'rgba(255,255,255,.14)' : 'rgba(0,40,0,.2)'; g.beginPath(); g.ellipse(x + Math.cos(a) * d2, y - 4 * s + Math.sin(a) * d2 * .8, 3 * s, 1.6 * s, a, 0, TAU); g.fill(); }
  },
  tree(g, x, y, s, r, fruit) {
    D.shadow(g, x + 22 * s, y + 26 * s, 52 * s, 22 * s, .34);
    g.fillStyle = '#5a3a20'; g.fillRect(x - 5 * s, y, 10 * s, 26 * s);
    PROP.bush(g, x, y - 6 * s, 1.7 * s, r, r() < .5 ? '#3f8a35' : '#4a9a3c');
    if (fruit) for (let k = 0; k < 5; k++) { const fx = x + (r() - .5) * 46 * s, fy = y - 8 * s + (r() - .5) * 36 * s; D.circle(g, fx, fy, 4 * s, fruit); D.circle(g, fx - 1.2 * s, fy - 1.4 * s, 1.4 * s, 'rgba(255,255,255,.5)'); }
  },
  crate(g, x, y, s) {
    D.shadow(g, x + 6 * s, y + 10 * s, 26 * s, 10 * s, .35);
    const w = 40 * s; D.rr(g, x - w / 2, y - w / 2, w, w, 3 * s, '#b07a3a', '#5a3410', 2.5 * s); MAT.over(g, [x - w / 2, y - w / 2, w, w, 3 * s], 'wood', .6);
    g.strokeStyle = '#6a4216'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x - w / 2 + 3, y - w / 2 + 3); g.lineTo(x + w / 2 - 3, y + w / 2 - 3); g.stroke();
    g.strokeRect(x - w / 2 + 4 * s, y - w / 2 + 4 * s, w - 8 * s, w - 8 * s);
  },
  barrel(g, x, y, s, col = '#8a5a2a') {
    D.shadow(g, x + 5 * s, y + 9 * s, 20 * s, 8 * s, .35);
    const gr = g.createRadialGradient(x - 6 * s, y - 6 * s, 2, x, y, 18 * s); gr.addColorStop(0, shade(col, .35)); gr.addColorStop(1, shade(col, -.35));
    D.circle(g, x, y, 17 * s, gr, '#3a2410', 2 * s); D.circle(g, x, y, 12 * s, null, 'rgba(40,30,20,.7)', 2.5 * s); D.circle(g, x, y, 4 * s, '#3a2410');
  },
  lamp(g, x, y, s, glow = 'rgba(255,230,160,.35)') {
    D.shadow(g, x + 4, y + 4, 10 * s, 5 * s, .35); D.glow(g, x, y - 6 * s, 70 * s, glow);
    D.circle(g, x, y, 7 * s, '#3a3a48', '#1a1a22', 2); D.circle(g, x, y - 4 * s, 6 * s, '#fff3c4'); D.circle(g, x - 2 * s, y - 6 * s, 2 * s, '#fff');
  },
  // dairesel kenarı olan su (gölet) — derinlik gradyanı + kostik
  pond(g, x, y, rx, ry, r) {
    g.save(); g.beginPath(); g.ellipse(x, y, rx + 8, ry + 6, 0, 0, TAU); g.fillStyle = '#7a6a50'; g.fill();
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.clip();
    const gr = g.createRadialGradient(x - rx * .2, y - ry * .3, 4, x, y, Math.max(rx, ry)); gr.addColorStop(0, '#5fd2e8'); gr.addColorStop(.6, '#2a8fb8'); gr.addColorStop(1, '#14507a'); g.fillStyle = gr; g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.5; for (let k = 0; k < 16; k++) { const cx = x + (r() - .5) * rx * 1.6, cy = y + (r() - .5) * ry * 1.6; g.beginPath(); g.ellipse(cx, cy, 8 + r() * 10, 3 + r() * 3, r() * 3, 0, Math.PI * 1.3); g.stroke(); }
    g.restore(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y + 2, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  }
};

const SCENES = {
  buzsumo(g, r) {
    const sea = g.createRadialGradient(300, 300, 120, 300, 300, 460); sea.addColorStop(0, '#1a6aa8'); sea.addColorStop(.6, '#0d4a86'); sea.addColorStop(1, '#04203f'); g.fillStyle = sea; g.fillRect(0, 0, WW, WH);
    MAT.fill(g, 'ice', .35, { scale: 2.4 });
    g.strokeStyle = 'rgba(190,235,255,.16)'; g.lineWidth = 2; for (let i = 0; i < 70; i++) { const x = r() * WW, y = r() * WH; g.beginPath(); g.ellipse(x, y, 14 + r() * 26, 3, 0, Math.PI, TAU); g.stroke(); }
    // kar kıyıları (köşeler)
    [[0, 0], [WW, 0], [0, WH], [WW, WH]].forEach(([x, y]) => { const gr = g.createRadialGradient(x, y, 20, x, y, 150); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.7, '#d6eefa'); gr.addColorStop(1, 'rgba(214,238,250,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 150, 0, TAU); g.fill(); });
    for (let i = 0; i < 14; i++) { const x = r() * WW, y = r() * WH, s = 18 + r() * 34; if (Math.hypot(x - 300, y - 300) < 290) continue;
      D.ell(g, x + 4, y + s * .5, s * 1.05, s * .35, 'rgba(0,20,50,.35)');
      g.beginPath(); const pts = []; for (let k = 0; k < 8; k++) { const a = k * TAU / 8, rr = s * (.7 + r() * .4); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * .68]); } pts.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.closePath();
      g.fillStyle = '#8fc4e0'; g.save(); g.translate(0, 7); g.fill(); g.restore();
      const gr = g.createLinearGradient(x - s, y - s, x + s, y + s); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#bfe4f5'); g.fillStyle = gr; g.fill();
      if (r() < .45) emoji(g, '🐧', x, y - 8, 18 + r() * 6); }
  },
  hazine(g, r) {
    g.fillStyle = '#e8c07a'; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'sand', .75);
    // ıslak kum bantları (dalga kenarı)
    [26, WH - 26].forEach((y, i) => { const gr = g.createLinearGradient(0, y, 0, y + (i ? -34 : 34)); gr.addColorStop(0, 'rgba(120,90,50,.35)'); gr.addColorStop(1, 'rgba(120,90,50,0)'); g.fillStyle = gr; g.fillRect(0, i ? y - 34 : y, WW, 34); });
    for (let i = 0; i < 26; i++) { const x = r() < .5 ? 6 + r() * 30 : WW - 36 + r() * 30, y = 40 + r() * 520; if (r() < .5) PROP.rock(g, x, y, .5 + r() * .4, '#a8a094'); else emoji(g, ['🐚', '⭐', '🦀', '🪸'][Math.floor(r() * 4)], x, y, 14 + r() * 4); }
  },
  lazer(g, r) {
    g.fillStyle = '#171428'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 75) for (let x = 0; x < WW; x += 75) { D.rr(g, x + 2, y + 2, 71, 71, 6, (x + y) / 75 % 2 ? '#24203a' : '#201c34'); MAT.over(g, [x + 2, y + 2, 71, 71, 6], 'metal', .45, { bevel: .8 }); [[8, 8], [63, 8], [8, 63], [63, 63]].forEach(([a, b]) => { D.circle(g, x + a + 2, y + b + 2, 2.4, '#3a3456'); D.circle(g, x + a + 1.4, y + b + 1.4, 1, 'rgba(255,255,255,.35)'); }); }
    g.strokeStyle = 'rgba(25,227,208,.28)'; g.lineWidth = 2; g.shadowColor = '#19e3d0'; g.shadowBlur = 8; for (let k = 75; k < WW; k += 150) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, WH); g.moveTo(0, k); g.lineTo(WW, k); g.stroke(); } g.shadowBlur = 0;
    [[40, 40], [560, 40], [40, 560], [560, 560]].forEach(([x, y]) => { D.shadow(g, x + 6, y + 10, 32, 12, .4); D.rr(g, x - 26, y - 26, 52, 52, 10, '#2c2450', '#19e3d0', 2); MAT.over(g, [x - 26, y - 26, 52, 52, 10], 'metal', .4); for (let k = 0; k < 6; k++) { const c = r() < .5 ? '#19e3d0' : '#ff3fa4'; D.glow(g, x - 14 + (k % 3) * 14, y - 6 + Math.floor(k / 3) * 14, 9, c + '66'); D.circle(g, x - 14 + (k % 3) * 14, y - 6 + Math.floor(k / 3) * 14, 3, c); } });
    g.save(); g.beginPath(); g.arc(300, 300, 274, 0, TAU); g.arc(300, 300, 258, 0, TAU, true); g.clip(); for (let a = 0; a < TAU; a += .12) { g.fillStyle = Math.floor(a / .12) % 2 ? '#ffd34a' : '#1b1036'; g.beginPath(); g.moveTo(300, 300); g.arc(300, 300, 280, a, a + .12); g.fill(); } g.restore();
    D.circle(g, 300, 300, 275, null, 'rgba(0,0,0,.45)', 3);
  },
  bomba(g, r) {
    g.fillStyle = '#5a3418'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 40) for (let x = -((y / 40) % 2) * 60; x < WW; x += 120) { const c = `rgb(${128 + r() * 26 | 0},${80 + r() * 18 | 0},${44 + r() * 12 | 0})`; D.rr(g, x + 1, y + 1, 117, 37, 3, c); MAT.over(g, [x + 1, y + 1, 117, 37, 3], 'wood', .7, { ox: r() * 256, oy: r() * 256 }); [[7, 10], [7, 28], [111, 10], [111, 28]].forEach(([a, b]) => D.circle(g, x + a, y + b, 1.8, '#3a2410')); }
    [[50, 50], [550, 60], [60, 545], [545, 545]].forEach(([x, y]) => PROP.crate(g, x, y, 1.15));
    for (let i = 0; i < 6; i++) { const x = 30 + r() * 540, y = 30 + r() * 540; D.shadow(g, x + 3, y + 6, 10, 4, .3); emoji(g, '🧨', x, y, 14); }
  },
  bomba_buz(g, r) {
    const ic = g.createRadialGradient(260, 220, 40, 300, 300, 420); ic.addColorStop(0, '#f4fbff'); ic.addColorStop(1, '#9fd4f0'); g.fillStyle = ic; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'ice', .6);
    for (let i = 0; i < 30; i++) D.ell(g, r() * WW, r() * WH, 16 + r() * 30, 3, 'rgba(255,255,255,.5)', r() * 3);
    for (let i = 0; i < 10; i++) { const x = r() * WW, y = r() * WH; if (Math.hypot(x - 300, y - 300) < 200) continue; emoji(g, '❄️', x, y, 12 + r() * 6); }
  },
  bomba_fabrika(g, r) {
    g.fillStyle = '#4c505c'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 60) for (let x = 0; x < WW; x += 60) { D.rr(g, x + 1, y + 1, 58, 58, 3, (x + y) / 60 % 2 ? '#555a68' : '#4c505c'); MAT.over(g, [x + 1, y + 1, 58, 58, 3], 'metal', .55, { bevel: .7 }); }
    for (let i = 0; i < 8; i++) D.ell(g, r() * WW, r() * WH, 20 + r() * 26, 9, 'rgba(20,14,8,.35)', r());
    g.fillStyle = '#ffd34a'; for (let k = 0; k < WW; k += 30) { g.save(); g.beginPath(); g.rect(0, 0, WW, 12); g.rect(0, WH - 12, WW, 12); g.clip(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 15, 0); g.lineTo(k - 5, 12); g.lineTo(k - 20, 12); g.closePath(); g.moveTo(k, WH - 12); g.lineTo(k + 15, WH - 12); g.lineTo(k - 5, WH); g.lineTo(k - 20, WH); g.closePath(); g.fill(); g.restore(); }
  },
  bomba_carsi(g, r) {
    g.fillStyle = '#8a7660'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 24) for (let x = -((y / 24) % 2) * 18; x < WW; x += 36) { const c = `rgb(${186 + r() * 28 | 0},${158 + r() * 22 | 0},${118 + r() * 16 | 0})`; D.rr(g, x + 1.5, y + 1.5, 33, 21, 7, c); MAT.over(g, [x + 1.5, y + 1.5, 33, 21, 7], 'stone', .45, { bevel: .9, ox: r() * 256 }); }
    for (let k = 0; k < 2; k++) { g.strokeStyle = 'rgba(40,30,20,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 60 + k * 480); g.quadraticCurveTo(300, 100 + k * 480, 600, 60 + k * 480); g.stroke(); for (let j = 0; j < 14; j++) { const x = j * 46, y = 60 + k * 480 + Math.sin(j / 13 * Math.PI) * 20; D.shadow(g, x + 12, y + 26, 8, 3, .25); g.fillStyle = ['#ff5a5a', '#ffe14a', '#5aa2ff', '#2bd96b'][j % 4]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y); g.lineTo(x + 8, y + 16); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 16, y); g.lineTo(x + 8, y + 16); g.closePath(); g.fill(); } }
  },
  bomba_gemi(g, r) {
    const sea = g.createLinearGradient(0, 0, 0, WH); sea.addColorStop(0, '#0f5a82'); sea.addColorStop(1, '#073650'); g.fillStyle = sea; g.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 50; i++) { const x = r() * WW, y = r() * WH; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
    const hull = () => { g.beginPath(); g.moveTo(24, 24); g.lineTo(576, 24); g.lineTo(576, 540); g.quadraticCurveTo(300, 640, 24, 540); g.closePath(); };
    g.save(); g.translate(8, 12); hull(); g.fillStyle = 'rgba(0,10,20,.45)'; g.fill(); g.restore();
    hull(); g.fillStyle = '#7a4a22'; g.fill();
    g.save(); hull(); g.clip(); for (let x = 28; x < 572; x += 34) { g.fillStyle = `rgb(${150 + r() * 25 | 0},${100 + r() * 15 | 0},${55 + r() * 10 | 0})`; g.fillRect(x, 28, 32, 600); MAT.over(g, [x, 28, 32, 600, 0], 'wood', .7, { ox: r() * 256, bevel: .6 }); for (let k = 0; k < 4; k++) D.circle(g, x + 16, 60 + r() * 500, 2, 'rgba(0,0,0,.4)'); } g.restore();
    g.strokeStyle = '#3a2410'; g.lineWidth = 9; hull(); g.stroke(); g.strokeStyle = 'rgba(255,220,170,.25)'; g.lineWidth = 2; g.save(); g.translate(-2, -2); hull(); g.stroke(); g.restore();
    [[300, 210], [300, 420]].forEach(([x, y]) => { g.strokeStyle = 'rgba(40,24,10,.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 70, y); g.lineTo(x + 70, y); g.stroke(); });
    [[60, 80], [540, 80]].forEach(([x, y]) => PROP.barrel(g, x, y, 1));
  },
  meyve(g, r) { // semt pazarı: arnavut kaldırımı meydan
    g.fillStyle = '#8a7660'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 22) for (let x = -((y / 22) % 2) * 16; x < WW; x += 32) { const c = `rgb(${176 + r() * 30 | 0},${150 + r() * 24 | 0},${116 + r() * 18 | 0})`; D.rr(g, x + 1.5, y + 1.5, 29, 19, 7, c); MAT.over(g, [x + 1.5, y + 1.5, 29, 19, 7], 'stone', .45, { bevel: .9, ox: r() * 256 }); }
    // ortada mozaik yıldız (döşeme)
    g.save(); g.translate(300, 300);
    D.circle(g, 0, 0, 128, '#cdb48a', '#7a5a3a', 4); D.circle(g, 0, 0, 112, null, '#a8865a', 2);
    for (let k = 0; k < 16; k++) { g.rotate(TAU / 16); g.fillStyle = k % 2 ? '#2a6a8a' : '#c8402e'; g.beginPath(); g.moveTo(0, -104); g.lineTo(13, -48); g.lineTo(-13, -48); g.closePath(); g.fill(); }
    for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); g.fillStyle = '#e8c860'; g.beginPath(); g.moveTo(0, -46); g.lineTo(16, 0); g.lineTo(0, 46); g.lineTo(-16, 0); g.closePath(); g.fill(); }
    D.circle(g, 0, 0, 22, '#2a6a8a', '#e8c860', 3); g.restore();
    MAT.over(g, () => { g.beginPath(); g.arc(300, 300, 128, 0, TAU); }, 'stone', .35);
    // kenarlarda tezgâh önleri: kasalar, çuvallar, sepetler (yürünebilir süs)
    const crate = (x, y, fruit, c) => { D.shadow(g, x + 4, y + 16, 22, 6, .35); D.rr(g, x - 22, y - 15, 44, 30, 4, '#b07a3a', '#5a3410', 2); MAT.over(g, [x - 22, y - 15, 44, 30, 4], 'wood', .55); for (let k = 0; k < 6; k++) { const fx = x - 13 + (k % 3) * 13, fy = y - 6 + Math.floor(k / 3) * 12; D.circle(g, fx, fy, 6.5, c, shade(c, -.35), 1); D.circle(g, fx - 2, fy - 2, 2, 'rgba(255,255,255,.55)'); } };
    const FR = [['#e8322e'], ['#ff8a1f'], ['#ffd23a'], ['#6a2a8a'], ['#3aa83a'], ['#c81e3a']];
    for (let x = 60; x < 560; x += 62) { crate(x, 26, 0, FR[(x / 62 | 0) % 6][0]); }
    for (let y = 100; y < 520; y += 66) { crate(26, y, 0, FR[(y / 66 | 0) % 6][0]); crate(574, y, 0, FR[(y / 66 + 3 | 0) % 6][0]); }
    // baharat çuvalları ve sepetler (alt köşeler)
    [[60, 560, '#d8442a'], [110, 566, '#e8a020'], [490, 566, '#8a4a1a'], [540, 560, '#c8a040']].forEach(([x, y, c]) => { D.shadow(g, x + 3, y + 12, 20, 6, .35); D.circle(g, x, y, 19, '#d8c49a', '#8a7450', 2); D.circle(g, x, y, 13, c); D.circle(g, x - 3, y - 3, 5, shade(c, .3)); });
    // yere dökülmüş birkaç meyve/sebze, kâğıt torba, yaprak
    for (let i = 0; i < 16; i++) { const x = 70 + r() * 460, y = 80 + r() * 440; if (Math.hypot(x - 300, y - 300) < 140) continue; const k = r(); if (k < .35) { D.shadow(g, x + 2, y + 5, 6, 2, .3); D.circle(g, x, y, 5, FR[Math.floor(r() * 6)][0]); } else if (k < .6) { D.ell(g, x, y, 7, 3, '#5aa83a', r() * 3); } else if (k < .75) { D.rr(g, x - 9, y - 7, 18, 14, 2, '#d8b88a', '#a8885a', 1); } }
    // flama gölgeleri (zikzak)
    g.fillStyle = 'rgba(0,0,0,.08)'; [150, 420].forEach(y0 => { for (let x = 0; x < WW; x += 30) { const y = y0 + Math.sin(x / WW * Math.PI) * 26; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20, y); g.lineTo(x + 10, y + 18); g.closePath(); g.fill(); } });
  },
  hafiza(g, r) {
    for (let x = 0; x < WW; x += 50) { g.fillStyle = `rgb(${150 + r() * 20 | 0},${96 + r() * 14 | 0},${56 + r() * 10 | 0})`; g.fillRect(x, 0, 49, WH); MAT.over(g, [x, 0, 49, WH, 0], 'wood', .75, { ox: r() * 256, bevel: .7 }); }
    D.shadow(g, 306, 500, 300, 40, .3);
    g.fillStyle = '#fff8ec'; g.beginPath(); g.ellipse(300, 470, 290, 120, 0, 0, TAU); g.fill(); MAT.over(g, () => { g.beginPath(); g.ellipse(300, 470, 290, 120, 0, 0, TAU); }, 'felt', .3); g.strokeStyle = '#d9c4a0'; g.lineWidth = 3; g.beginPath(); g.ellipse(300, 470, 290, 120, 0, 0, TAU); g.stroke();
    for (let k = 0; k < 24; k++) { const a = k * TAU / 24; D.circle(g, 300 + Math.cos(a) * 290, 470 + Math.sin(a) * 120, 5, k % 2 ? '#ff6b6b' : '#fff'); }
    D.shadow(g, 502, 166, 80, 12, .35); D.rr(g, 420, 60, 150, 100, 8, '#26342a', '#8a5a2a', 6); MAT.over(g, [423, 63, 144, 94, 6], 'stone', .35, { bevel: 0 }); D.text(g, 'MENÜ', 495, 82, 16, '#fff6d0', null, `900 ${FONT_B}`); ['Pizza', 'Burger', 'Tatlı'].forEach((s2, i) => D.text(g, `• ${s2}`, 495, 106 + i * 18, 12, '#e8f0e0', null, `800 ${FONT_B}`));
    [[40, 60], [70, 140]].forEach(([x, y]) => { D.glow(g, x, y, 90, 'rgba(255,210,140,.18)'); });
  },
  refleks(g, r) {
    const sky = g.createLinearGradient(0, 0, 0, 400); sky.addColorStop(0, '#03010a'); sky.addColorStop(1, '#241648'); g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 90; i++) D.circle(g, r() * WW, r() * 260, r() * 1.4 + .3, `rgba(255,255,255,${.3 + r() * .6})`);
    // şehir silüeti + pus
    let x = 0; while (x < WW) { const w = 26 + r() * 40, h = 40 + r() * 90; g.fillStyle = '#120c26'; g.fillRect(x, 380 - h, w, h); for (let wy = 386 - h; wy < 376; wy += 10) for (let wx = x + 4; wx < x + w - 5; wx += 8) if (r() < .25) { g.fillStyle = r() < .5 ? '#ffe9a0' : '#ffbf60'; g.fillRect(wx, wy, 3, 5); } x += w + 2; }
    const haze = g.createLinearGradient(0, 300, 0, 390); haze.addColorStop(0, 'rgba(120,80,200,0)'); haze.addColorStop(1, 'rgba(120,80,200,.35)'); g.fillStyle = haze; g.fillRect(0, 300, WW, 90);
    g.fillStyle = '#25252e'; g.beginPath(); g.moveTo(0, 600); g.lineTo(180, 380); g.lineTo(420, 380); g.lineTo(600, 600); g.closePath(); g.fill();
    MAT.over(g, () => { g.beginPath(); g.moveTo(0, 600); g.lineTo(180, 380); g.lineTo(420, 380); g.lineTo(600, 600); g.closePath(); }, 'asphalt', .6);
    g.fillStyle = '#3a3a44'; g.beginPath(); g.moveTo(0, 600); g.lineTo(180, 380); g.lineTo(172, 380); g.lineTo(0, 590); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.setLineDash([24, 22]); g.beginPath(); g.moveTo(300, 380); g.lineTo(300, 600); g.stroke(); g.setLineDash([]);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#eee' : '#111'; g.fillRect(160 + k * 35, 440, 35, 12); }
    [[60, 120], [540, 120]].forEach(([x, y]) => { g.fillStyle = '#3a3a48'; g.fillRect(x - 4, y, 8, 260); D.rr(g, x - 30, y - 20, 60, 24, 6, '#4a4a5a'); for (let k = 0; k < 4; k++) D.circle(g, x - 20 + k * 13, y - 8, 5, '#fff6d0'); D.glow(g, x, y, 140, 'rgba(255,250,210,.2)'); const cone = g.createLinearGradient(0, y, 0, 600); cone.addColorStop(0, 'rgba(255,245,200,.16)'); cone.addColorStop(1, 'rgba(255,245,200,0)'); g.fillStyle = cone; g.beginPath(); g.moveTo(x - 26, y); g.lineTo(x + 26, y); g.lineTo(x + 120, 600); g.lineTo(x - 120, 600); g.closePath(); g.fill(); });
  },
  kule(g, r) {
    const sky = g.createLinearGradient(0, 0, 0, WH); sky.addColorStop(0, '#120a3a'); sky.addColorStop(.55, '#5a2f8a'); sky.addColorStop(1, '#ff9ab0'); g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 80; i++) D.circle(g, r() * WW, r() * 280, r() * 1.4 + .3, `rgba(255,255,255,${.3 + r() * .6})`);
    D.glow(g, 90, 90, 130, 'rgba(255,246,208,.22)'); const mo = g.createRadialGradient(80, 80, 4, 90, 90, 30); mo.addColorStop(0, '#fffbe8'); mo.addColorStop(1, '#e8dcb0'); D.circle(g, 90, 90, 30, mo); [[82, 84, 5], [100, 98, 4], [94, 78, 3]].forEach(([a, b, c]) => D.circle(g, a, b, c, 'rgba(160,140,100,.25)'));
    for (let i = 0; i < 6; i++) { const cx = r() * WW, cy = 120 + r() * 200; for (let k = 0; k < 5; k++) D.ell(g, cx + k * 22 - 44, cy + Math.sin(k) * 4, 30, 9, 'rgba(255,190,220,.08)'); }
    [['#2a1a55', 420, .5, 'rgba(255,200,140,.12)'], ['#170f38', 470, 1, null]].forEach(([c, base, k, haze]) => { let x = 0; while (x < WW) { const w = 30 + r() * 50, h = 60 + r() * 160 * k, top = base - h + 140; const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, shade(c, .12)); gr.addColorStop(.3, c); gr.addColorStop(1, shade(c, -.25)); g.fillStyle = gr; g.fillRect(x, top, w, h + 60); if (r() < .3) { g.fillStyle = c; g.fillRect(x + w / 2 - 1, top - 18, 2, 18); D.circle(g, x + w / 2, top - 18, 2, '#ff4060'); } for (let wy = top + 10; wy < base + 190; wy += 14) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (r() < .35) { g.fillStyle = r() < .5 ? '#ffe9a0' : '#ffd060'; g.fillRect(wx, wy, 4, 6); } x += w + 2; } if (haze) { const hz = g.createLinearGradient(0, base, 0, base + 200); hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(1, haze); g.fillStyle = hz; g.fillRect(0, base, WW, 200); } });
  },
  araba(g, r) {
    g.fillStyle = '#34343e'; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'asphalt', .75);
    for (let i = 0; i < 12; i++) { const a = r() * TAU, rr = 100 + r() * 160; g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 6; g.beginPath(); g.arc(300, 300, rr, a, a + .6 + r()); g.stroke(); }
    for (let i = 0; i < 6; i++) D.ell(g, r() * WW, r() * WH, 30 + r() * 30, 14, 'rgba(10,10,20,.25)', r());
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 4; g.setLineDash([30, 20]); g.beginPath(); g.arc(300, 300, 160, 0, TAU); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 4; i++) { g.save(); g.translate(300, 300); g.rotate(i * Math.PI / 2 + .4); g.fillStyle = 'rgba(255,225,74,.65)'; g.beginPath(); g.moveTo(200, -14); g.lineTo(230, 0); g.lineTo(200, 14); g.closePath(); g.fill(); g.restore(); }
    [[20, 20], [580, 20], [20, 580], [580, 580]].forEach(([x, y]) => { D.shadow(g, x + 8, y + 12, 34, 14, .45); for (let k = 0; k < 5; k++) { const a = k * TAU / 5, tx = x + Math.cos(a) * 12, ty = y + Math.sin(a) * 12; const tg = g.createRadialGradient(tx - 3, ty - 4, 2, tx, ty, 11); tg.addColorStop(0, '#4a4a55'); tg.addColorStop(1, '#121216'); D.circle(g, tx, ty, 11, tg, '#000', 1.5); D.circle(g, tx, ty, 4, k % 2 ? '#ff3b5c' : '#eee'); } });
  },
  pompa(g, r) {
    const sky = g.createLinearGradient(0, 0, 0, WH); sky.addColorStop(0, '#4aa8f0'); sky.addColorStop(.7, '#bfe6ff'); sky.addColorStop(1, '#ffe9f4'); g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    D.glow(g, 520, 80, 160, 'rgba(255,246,176,.5)'); D.circle(g, 520, 80, 40, '#fff8c8');
    for (let i = 0; i < 5; i++) { const cx = 40 + r() * 520, cy = 60 + r() * 200, s = .7 + r() * .6; [[0, 0, 30], [-26, 8, 22], [26, 8, 24], [-8, -14, 22], [14, -10, 18]].forEach(([dx, dy, rr]) => { const gr = g.createRadialGradient(cx + dx * s - 6, cy + dy * s - 10, 2, cx + dx * s, cy + dy * s, rr * s); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d6e6f4'); D.circle(g, cx + dx * s, cy + dy * s, rr * s, gr); }); }
    [['#a8c8e0', 440, 1, 60], ['#9bd77a', 470, 90, 40], ['#7cc85a', 500, 70, 40]].forEach(([c, y, amp, hh]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, WH); for (let x = 0; x <= WW; x += 20) g.lineTo(x, y - Math.sin(x / 120 + amp) * hh); g.lineTo(WW, WH); g.closePath(); g.fill(); });
    MAT.over(g, () => { g.beginPath(); g.moveTo(0, WH); for (let x = 0; x <= WW; x += 20) g.lineTo(x, 470 - Math.sin(x / 120 + 90) * 40); g.lineTo(WW, WH); g.closePath(); }, 'grass', .5);
    for (let i = 0; i < 7; i++) { const x = 30 + i * 90, y = 500 - Math.sin(x / 120 + 70) * 40; PROP.tree(g, x, y - 26, .55, r); }
    g.fillStyle = '#f4e3c2'; for (let x = 0; x < WW; x += 24) { g.fillRect(x, 506, 6, 22); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x + 4, 506, 2, 22); g.fillStyle = '#f4e3c2'; } g.fillRect(0, 512, WW, 4); g.fillRect(0, 522, WW, 4);
    g.fillStyle = '#6cbf4c'; g.fillRect(0, 528, WW, 72); MAT.over(g, [0, 528, WW, 72, 0], 'grass', .6, { bevel: 0 });
  },
  lav(g, r) {
    g.fillStyle = '#1a0a06'; g.fillRect(0, 0, WW, WH);
    const lv = g.createRadialGradient(300, 300, 50, 300, 300, 420); lv.addColorStop(0, '#ff7a1a'); lv.addColorStop(.5, '#c83a08'); lv.addColorStop(1, '#4a1004'); g.fillStyle = lv; g.fillRect(0, 0, WW, WH);
    MAT.fill(g, 'basalt', .9);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(60,30,20,.55)'; g.fillRect(0, 0, WW, WH); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#ffb02a'; g.lineWidth = 2; g.shadowColor = '#ff7a00'; g.shadowBlur = 12; for (let i = 0; i < 18; i++) { let x = r() * WW, y = r() * WH; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - .5) * 70; y += (r() - .5) * 70; g.lineTo(x, y); } g.stroke(); } g.shadowBlur = 0;
    for (let i = 0; i < 10; i++) D.glow(g, r() * WW, r() * WH, 50 + r() * 40, 'rgba(255,110,20,.18)');
  },
  balon(g, r) {
    const sky = g.createLinearGradient(0, 0, 0, WH); sky.addColorStop(0, '#1e0f55'); sky.addColorStop(.65, '#b4488a'); sky.addColorStop(1, '#ffb08a'); g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 80; i++) D.circle(g, r() * WW, r() * 320, r() * 1.4 + .3, `rgba(255,255,255,${.3 + r() * .5})`);
    D.glow(g, 300, 560, 300, 'rgba(255,190,120,.3)');
    // dönme dolap silueti
    g.strokeStyle = 'rgba(30,10,50,.75)'; g.lineWidth = 3; D.circle(g, 470, 380, 90, null, 'rgba(30,10,50,.75)', 4); for (let k = 0; k < 12; k++) { const a = k * TAU / 12; g.beginPath(); g.moveTo(470, 380); g.lineTo(470 + Math.cos(a) * 90, 380 + Math.sin(a) * 90); g.stroke(); D.circle(g, 470 + Math.cos(a) * 90, 380 + Math.sin(a) * 90, 4, ['#ffe14a', '#ff5fa2', '#19e3d0'][k % 3]); } g.beginPath(); g.moveTo(440, 520); g.lineTo(470, 380); g.lineTo(500, 520); g.stroke();
    [[80, 520, '#ff5f7a'], [240, 510, '#5aa2ff'], [420, 520, '#ffb627'], [560, 515, '#2bd96b']].forEach(([x, y, c]) => { g.fillStyle = '#1a0a30'; g.beginPath(); g.moveTo(x - 52, y + 40); g.lineTo(x, y - 32); g.lineTo(x + 52, y + 40); g.closePath(); g.fill(); for (let s2 = 0; s2 < 4; s2++) { g.fillStyle = s2 % 2 ? c + 'aa' : 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(x, y - 32); g.lineTo(x - 52 + s2 * 26, y + 40); g.lineTo(x - 26 + s2 * 26, y + 40); g.closePath(); g.fill(); } g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.moveTo(x, y - 32); g.lineTo(x + 52, y + 40); g.lineTo(x + 20, y + 40); g.closePath(); g.fill(); D.glow(g, x, y + 30, 40, 'rgba(255,220,150,.3)'); });
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 470); g.quadraticCurveTo(300, 520, 600, 470); g.stroke(); for (let k = 0; k < 20; k++) { const x = k * 31, y = 470 + Math.sin(k / 19 * Math.PI) * 25; D.glow(g, x, y + 3, 16, 'rgba(255,240,160,.4)'); D.circle(g, x, y + 3, 4, ['#ffe14a', '#ff5fa2', '#19e3d0'][k % 3]); }
  },
  hedef(g, r) {
    g.fillStyle = '#0d2a4a'; g.fillRect(0, 0, WW, WH);
    [[0, 64], [536, 64]].forEach(([x0, w]) => { for (let row = 0; row < 12; row++) { const y = row * 50; D.rr(g, x0 + 2, y + 2, w - 4, 46, 4, row % 2 ? '#1a3a62' : '#163256'); MAT.over(g, [x0 + 2, y + 2, w - 4, 46, 4], 'felt', .4, { bevel: .6 }); } });
    for (let i = 0; i < 150; i++) { const x = r() < .5 ? 8 + r() * 48 : 544 + r() * 48, y = 8 + r() * 584, c = ['#ffd1ec', '#cfe8ff', '#fff6b0', '#d0ffd8', '#ffb0a0'][Math.floor(r() * 5)]; D.shadow(g, x + 1, y + 4, 4, 2, .3); D.circle(g, x, y, 4.5, c); D.circle(g, x, y + 7, 5, shade(c, -.35)); D.circle(g, x - 1.2, y - 1.4, 1.4, 'rgba(255,255,255,.6)'); }
  },
  tepe(g, r) { // kızıl kanyon tabanı; kuzeyde uçurum kenarı (Tepegöz'ün durduğu yer)
    g.fillStyle = '#b8784e'; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'sand', .55, { scale: 1.2 });
    for (let i = 0; i < 18; i++) { const x = r() * WW, y = 160 + r() * 420; D.ell(g, x, y, 40 + r() * 60, 16 + r() * 20, r() < .5 ? 'rgba(120,60,30,.18)' : 'rgba(240,190,140,.14)', r() * 3); }
    // kuru çatlaklar
    g.strokeStyle = 'rgba(70,30,14,.45)'; g.lineWidth = 1.6; for (let i = 0; i < 16; i++) { let x = r() * WW, y = 170 + r() * 400; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - .5) * 46; y += (r() - .5) * 30; g.lineTo(x, y); } g.stroke(); }
    // çakıllar, kemikler, kuru çalılar
    for (let i = 0; i < 40; i++) { const x = r() * WW, y = 165 + r() * 420, k = r(); if (k < .6) { D.shadow(g, x + 2, y + 3, 5, 2, .3); D.circle(g, x, y, 2 + r() * 4, `rgb(${150 + r() * 50 | 0},${100 + r() * 30 | 0},${70 + r() * 20 | 0})`); } else if (k < .8) { g.strokeStyle = '#7a5a2a'; g.lineWidth = 1.2; for (let j = 0; j < 5; j++) { const a = -Math.PI / 2 + (r() - .5) * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke(); } } else { D.rr(g, x - 9, y - 2, 18, 4, 2, '#f0e6d0'); D.circle(g, x - 9, y, 3, '#f0e6d0'); D.circle(g, x + 9, y, 3, '#f0e6d0'); } }
    // kuzey uçurum kenarı: kaya sırası ve gölgesi
    const cg = g.createLinearGradient(0, 0, 0, 160); cg.addColorStop(0, '#5a2a1a'); cg.addColorStop(.7, '#8a4a2a'); cg.addColorStop(1, 'rgba(138,74,42,0)'); g.fillStyle = cg; g.fillRect(0, 0, WW, 160);
    for (let x = -10; x < WW + 20; x += 34 + r() * 20) { const h = 20 + r() * 24, y = 118 + r() * 14; D.ell(g, x + 4, y + 8, 24, 10, 'rgba(40,14,6,.35)'); const gr = g.createLinearGradient(0, y - h, 0, y + 8); gr.addColorStop(0, '#c88a62'); gr.addColorStop(1, '#6a3420'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 22, y + 8); g.lineTo(x - 14, y - h); g.lineTo(x + 6, y - h - 6); g.lineTo(x + 22, y - h * .4); g.lineTo(x + 24, y + 8); g.closePath(); g.fill(); }
    g.fillStyle = 'rgba(40,14,6,.22)'; g.fillRect(0, 140, WW, 18);
  },
  yilan(g, r) {
    for (let y = 0; y < WH; y += 30) for (let x = 0; x < WW; x += 30) { g.fillStyle = (x + y) / 30 % 2 ? '#8fd46a' : '#82c85e'; g.fillRect(x, y, 30, 30); }
    MAT.fill(g, 'grass', .55); grassBlades(g, r, 900, '#4e9a3a', '#b6ec8a');
    flowers(g, r, 18, ['#fff', '#ffd1ec', '#fff27a']);
    g.fillStyle = 'rgba(0,30,0,.25)'; g.fillRect(18, 18, WW - 36, 6); g.fillRect(18, 18, 6, WH - 36);
    for (let k = 0; k < WW; k += 20) { [[k, 4], [k, WH - 18], [4, k], [WW - 18, k]].forEach(([x, y]) => { D.rr(g, x, y, 14, 14, 3, '#a8743f', '#5b3a1c', 1.5); MAT.over(g, [x, y, 14, 14, 3], 'wood', .6, { ox: x, oy: y, bevel: .8 }); }); }
  },
  mermi(g, r) { // asit gölü: zehirli yeşil, köpük, kabarcıklar; adanın çevresinde sığ kıyı lekesi
    const gr = g.createRadialGradient(300, 300, 60, 300, 300, 430); gr.addColorStop(0, '#5ee03a'); gr.addColorStop(.55, '#38b324'); gr.addColorStop(1, '#1c6a18'); g.fillStyle = gr; g.fillRect(0, 0, WW, WH);
    MAT.fill(g, 'ice', .35, { scale: 1.2 });
    for (let i = 0; i < 70; i++) { const x = r() * WW, y = r() * WH, rr = 3 + r() * 9; D.circle(g, x, y, rr, 'rgba(210,255,140,.25)', 'rgba(240,255,200,.45)', 1.2); }
    for (let i = 0; i < 26; i++) D.ell(g, r() * WW, r() * WH, 30 + r() * 60, 8 + r() * 12, 'rgba(230,255,170,.12)', r() * 3);
    D.circle(g, 300, 300, 276, 'rgba(40,90,20,.35)');
  },
  mermiTop(g, r) { // ada üstü: kum + kuru çim lekeleri + çakıl
    g.fillStyle = '#d9b77a'; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'sand', .85, { scale: 1.2 });
    for (let i = 0; i < 30; i++) D.ell(g, r() * WW, r() * WH, 26 + r() * 40, 14 + r() * 20, r() < .5 ? 'rgba(120,150,60,.32)' : 'rgba(160,110,60,.18)', r() * 3);
    for (let i = 0; i < 160; i++) D.circle(g, r() * WW, r() * WH, 1 + r() * 2.4, r() < .5 ? 'rgba(110,90,70,.5)' : 'rgba(255,240,210,.5)');
    grassBlades(g, r, 500, '#6a7a32', '#a8b060');
  },
  zlazer(g, r) {
    g.fillStyle = '#15121f'; g.fillRect(0, 0, WW, WH);
    for (let y = 0; y < WH; y += 50) for (let x = 0; x < WW; x += 50) { D.rr(g, x + 1, y + 1, 48, 48, 3, (x + y) / 50 % 2 ? '#24222f' : '#1d1b28'); MAT.over(g, [x + 1, y + 1, 48, 48, 3], 'metal', .5, { bevel: .7 }); [[6, 6], [42, 6], [6, 42], [42, 42]].forEach(([a, b]) => D.circle(g, x + a, y + b, 1.8, 'rgba(255,255,255,.16)')); }
    g.strokeStyle = 'rgba(255,45,85,.3)'; g.lineWidth = 2; g.shadowColor = '#ff2d55'; g.shadowBlur = 10; g.strokeRect(14, 14, WW - 28, WH - 28); g.shadowBlur = 0;
    for (let k = 0; k < WW; k += 40) { g.fillStyle = (k / 40) % 2 ? '#ffd34a' : '#1b1036'; g.fillRect(k, 0, 40, 8); g.fillRect(k, WH - 8, 40, 8); g.fillRect(0, k, 8, 40); g.fillRect(WW - 8, k, 8, 40); }
  },
  dlab(g, r) {
    g.fillStyle = '#1c1430'; g.fillRect(0, 0, WW, WH);
    const T = WW / 13; for (let j = 0; j < 13; j++) for (let i = 0; i < 13; i++) { const x = i * T, y = j * T; D.rr(g, x + 1, y + 1, T - 2, T - 2, 3, (i + j) % 2 ? '#3a2f55' : '#41355e'); MAT.over(g, [x + 1, y + 1, T - 2, T - 2, 3], 'stone', .5, { ox: x * 3, oy: y * 5, bevel: .6 }); }
    for (let i = 0; i < 14; i++) D.ell(g, r() * WW, r() * WH, 12 + r() * 20, 6, 'rgba(120,255,180,.05)', r());
  },
  su(g, r) { // savaş alanı: çiğnenmiş çim, çamur, krater izleri, siper hendekleri
    g.fillStyle = '#6a7a42'; g.fillRect(0, 0, WW, WH); MAT.fill(g, 'grass', .55);
    for (let i = 0; i < 26; i++) { const x = r() * WW, y = r() * WH; D.ell(g, x, y, 30 + r() * 60, 14 + r() * 26, r() < .5 ? 'rgba(90,70,40,.32)' : 'rgba(140,160,80,.2)', r() * 3); }
    for (let i = 0; i < 14; i++) { const x = 40 + r() * 520, y = 40 + r() * 520, rr = 12 + r() * 16; D.ell(g, x, y, rr + 6, (rr + 6) * .7, 'rgba(120,100,60,.45)'); D.ell(g, x, y + 2, rr, rr * .6, 'rgba(50,40,24,.55)'); D.ell(g, x - 2, y + 3, rr * .6, rr * .35, 'rgba(90,150,200,.35)'); }
    g.strokeStyle = 'rgba(60,46,26,.35)'; g.lineWidth = 7; g.setLineDash([2, 10]); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, 80 + k * 140); g.bezierCurveTo(200, 50 + k * 140, 400, 120 + k * 140, 600, 70 + k * 140); g.stroke(); } g.setLineDash([]);
    grassBlades(g, r, 900, '#4a5a2a', '#8a9a52');
  }
};
function grassBlades(g, r, n, dark, light) { g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = r() * WW, y = r() * WH, h = 3 + r() * 6, a = (r() - .5) * .8; g.strokeStyle = r() < .55 ? dark : light; g.globalAlpha = .25 + r() * .35; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * h, y - Math.cos(a) * h); g.stroke(); } g.globalAlpha = 1; }

function scene(id) {
  if (sceneCache[id]) return sceneCache[id];
  const c = document.createElement('canvas'); c.width = WW; c.height = WH;
  const g = c.getContext('2d');
  try { (SCENES[id] || (() => {}))(g, srnd(id.length * 977 + id.charCodeAt(0))); } catch (e) { console.error(e); }
  (window.CFX&&CFX.ART?CFX.ART.enrich:(c=>c))(c, { outdoor: true, seed: id.length * 977 + 11, amt: .9 });
  return (sceneCache[id] = c);
}

/* ================================================================== 1. BUZ SUMO */
const SUMO_C = 300, SUMO_R0 = 250, SUMO_R1 = 140, PR = 20;
const buzsumo = {
  id: 'buzsumo', name: 'Buz Sumo', icon: '🧊', color: '#7fd6ff', kind: 'phys', dur: 35, joy: true, btn: 'İT!', angIdx: -1,
  lerp(o, A, B, u, X) { if (A.rot != null) o.rot = X.lerpA(A.rot, B.rot, u); if (A.R != null) o.R = A.R + (B.R - A.R) * Math.min(u, 1); },
  desc: 'Dönen buz pistinde rakiplerini dışarı it! Pist yavaş yavaş küçülür. Son kalan kazanır.',
  ctl: { touch: 'Sürükle: kay · İT!: hamle', key: 'WASD/oklar: kay · Boşluk: hamle' },
  init(H) { return { p: startRing(H.n, 150).map(([x, y]) => [x, y, 0, 0, 1, 0, 0]), R: SUMO_R0, rot: 0, out: [], t0: 0 }; },
  start(d, H) { d.t0 = H.now; },
  tick(d, H, dt) {
    d.R = SUMO_R0 - (SUMO_R0 - SUMO_R1) * H.el; d.rot = (d.rot + dt * .7) % TAU;
    const al = d.p.map((q, i) => i).filter(i => d.p[i][4]);
    al.forEach(i => {
      const q = d.p[i], inp = H.inp(i); let ax = inp.x || 0, ay = inp.y || 0; const m = Math.hypot(ax, ay); if (m > 1) { ax /= m; ay /= m; }
      q[2] += ax * 600 * dt; q[3] += ay * 600 * dt;
      if (H.press(i) && H.now >= q[5]) {
        let [dx, dy] = m > .2 ? [ax / Math.max(m, .01), ay / Math.max(m, .01)] : norm(q[2] || (SUMO_C - q[0]), q[3] || (SUMO_C - q[1]));
        q[2] += dx * 430; q[3] += dy * 430; q[5] = H.now + 1600; q[6] = H.now + 380;
      }
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps, om = .38;
    for (let s = 0; s < steps; s++) {
      al.forEach(i => {
        const q = d.p[i], f = Math.exp(-.75 * h); q[2] *= f; q[3] *= f;
        const sp = Math.hypot(q[2], q[3]); if (sp > 560) { q[2] *= 560 / sp; q[3] *= 560 / sp; }
        q[0] += (q[2] - (q[1] - SUMO_C) * om) * h; q[1] += (q[3] + (q[0] - SUMO_C) * om) * h;
      });
      for (let a = 0; a < al.length; a++) for (let b = a + 1; b < al.length; b++) {
        const p = d.p[al[a]], q = d.p[al[b]], dx = q[0] - p[0], dy = q[1] - p[1], dd = Math.hypot(dx, dy) || .01;
        if (dd >= 2 * PR) continue;
        const nx = dx / dd, ny = dy / dd, mp = p[6] > H.now ? 2.6 : 1, mq = q[6] > H.now ? 2.6 : 1, im = 1 / mp + 1 / mq, ov = (2 * PR - dd) / im;
        p[0] -= nx * ov / mp; p[1] -= ny * ov / mp; q[0] += nx * ov / mq; q[1] += ny * ov / mq;
        const rv = (p[2] - q[2]) * nx + (p[3] - q[3]) * ny;
        if (rv > 0) { const J = (rv * 1.05 + 45) * 2 / im; p[2] -= nx * J / mp; p[3] -= ny * J / mp; q[2] += nx * J / mq; q[3] += ny * J / mq; if (rv > 140) H.fx({ e: 'bonk', x: r1((p[0] + q[0]) / 2), y: r1((p[1] + q[1]) / 2) }); }
      }
    }
    al.forEach(i => { const q = d.p[i]; if (dist(q[0], q[1], SUMO_C, SUMO_C) > d.R + 6) { q[4] = 0; d.out.push(i); H.emit({ t: 'mg', e: 'fall', pi: i, x: r1(q[0]), y: r1(q[1]) }, `🧊 ${H.name(i)} buzdan kaydı, düştü!`); } });
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (!me[4]) return null;
    const ctrl = (tx, ty, sp) => { const [dx, dy] = norm(tx, ty); let ix = (dx * sp - me[2]) / 170, iy = (dy * sp - me[3]) / 170; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; } return { x: ix, y: iy }; };
    const rm = dist(me[0], me[1], SUMO_C, SUMO_C);
    if (H.now - (d.t0 || H.now) < 2500) return ctrl(SUMO_C - me[0], SUMO_C - me[1], 70);   // açılışta herkese nefes payı
    if (rm > d.R * .6) return ctrl(SUMO_C - me[0] + rnd(-30, 30), SUMO_C - me[1] + rnd(-30, 30), 170);
    let best = -1, bd = 1e9; d.p.forEach((q, j) => { if (j !== pi && q[4]) { const dd = dist(q[0], q[1], me[0], me[1]); if (dd < bd) { bd = dd; best = j; } } });
    if (best < 0) return ctrl(SUMO_C - me[0], SUMO_C - me[1], 60);
    const q = d.p[best], [ox, oy] = norm(q[0] - SUMO_C, q[1] - SUMO_C);
    const o = ctrl(q[0] - me[0] + ox * 26, q[1] - me[1] + oy * 26, 240);
    o.press = bd < 80 && dist(q[0], q[1], SUMO_C, SUMO_C) > rm - 10 && Math.random() < .04;
    return o;
  },
  done(d, H) { return d.p.filter(q => q[4]).length <= (H.n > 1 ? 1 : 0); },
  score(d) { const n = d.p.length; return { pts: d.p.map((q, i) => q[4] ? 100 : d.out.indexOf(i)), lab: d.p.map((q, i) => q[4] ? 'Ayakta kaldı' : `${n - d.out.indexOf(i)}. sırada düştü`) }; },
  snap(d, H) { return { R: r1(d.R), rot: +d.rot.toFixed(2), p: d.p.map(q => [r1(q[0]), r1(q[1]), q[4], Math.max(0, r1(q[5] - H.now))]) }; },
  btnReady(R) { const q = R.d.p[R.me]; return q && q[2] && !q[3]; },
  draw(g, R) {
    const d = R.d, t = R.t;
    if (!R.v3) {   // 3B'de pist bulutların üstündeki buzul kulesinde; çevre 3B çizilir
      g.drawImage(scene('buzsumo'), 0, 0);
      g.strokeStyle = 'rgba(160,220,255,.12)'; g.lineWidth = 3; for (let y = 20; y < WH; y += 46) { g.beginPath(); for (let x = 0; x <= WW; x += 20) g.lineTo(x, y + Math.sin(x / 40 + t / 700 + y) * 5); g.stroke(); }
      D.glow(g, SUMO_C, SUMO_C, d.R + 60, 'rgba(140,220,255,.35)');
    }
    const ice = g.createRadialGradient(SUMO_C - 60, SUMO_C - 80, 20, SUMO_C, SUMO_C, d.R); ice.addColorStop(0, '#ffffff'); ice.addColorStop(.6, '#cfefff'); ice.addColorStop(1, '#8fd0f5');
    if (!R.v3) D.circle(g, SUMO_C, SUMO_C, d.R + 3, null, 'rgba(0,30,60,.35)', 8); D.circle(g, SUMO_C, SUMO_C, d.R, ice, '#e9fbff', 5); MAT.over(g, () => { g.beginPath(); g.arc(SUMO_C, SUMO_C, d.R - 3, 0, TAU); }, 'ice', .55);
    g.fillStyle = 'rgba(255,255,255,.85)'; for (let k = 0; k < 22; k++) { const a = k / 22 * TAU + 1.3, rr = d.R - 9 - (k % 3) * 4; g.beginPath(); g.ellipse(SUMO_C + Math.cos(a) * rr, SUMO_C + Math.sin(a) * rr, 14 + (k % 4) * 5, 6, a + Math.PI / 2, 0, TAU); g.fill(); }
    g.save(); g.translate(SUMO_C, SUMO_C); g.rotate(d.rot);
    g.strokeStyle = 'rgba(80,160,220,.35)'; g.lineWidth = 3; for (let k = 0; k < 6; k++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(20, 0); g.lineTo(d.R - 14, 0); g.stroke(); }
    D.circle(g, 0, 0, d.R * .45, null, 'rgba(80,160,220,.3)', 3); D.circle(g, 0, 0, 16, 'rgba(255,63,164,.45)');
    g.restore();
    // kenar uyarısı
    g.save(); g.setLineDash([14, 10]); g.lineDashOffset = -t / 30; D.circle(g, SUMO_C, SUMO_C, d.R - 4, null, 'rgba(255,90,120,.7)', 3); g.restore();
    d.p.forEach((q, i) => { if (q[2]) drawPawn(g, pawnOf(R, i, q[0], q[1], { h: Math.atan2(SUMO_C - q[1], SUMO_C - q[0]), ring: i === R.me ? '#fff' : null })); });
  }
};

/* ================================================================== 2. HAZİNE KAZISI */
const HZ_N = 8, HZ_O = 40, HZ_C = 65, HZ_LO = HZ_O + 12, HZ_HI = HZ_O + HZ_N * HZ_C - 12, HZ_SPD = 225;
const cellAt = (x, y) => { const cx = Math.floor((x - HZ_O) / HZ_C), cy = Math.floor((y - HZ_O) / HZ_C); return cx < 0 || cy < 0 || cx >= HZ_N || cy >= HZ_N ? -1 : cy * HZ_N + cx; };
const cheb = (a, b) => Math.max(Math.abs(a % HZ_N - b % HZ_N), Math.abs(Math.floor(a / HZ_N) - Math.floor(b / HZ_N)));
const cellC = c => [HZ_O + (c % HZ_N + .5) * HZ_C, HZ_O + (Math.floor(c / HZ_N) + .5) * HZ_C];
const HZ_COL = ['#ffffff', '#ff3b3b', '#ff8a1f', '#ffd23a', '#5aa2ff', '#5aa2ff', '#5aa2ff', '#5aa2ff', '#5aa2ff'];
function hzRefresh(d) {
  d.dug.forEach((v, c) => { if (v >= 0 && v < 50) d.dug[c] = d.tr.length ? Math.max(1, Math.min(...d.tr.map(tc => cheb(c, tc)))) : 9; });
}
function hzBury(d) {
  const cand = []; for (let c = 0; c < HZ_N * HZ_N; c++) if (d.dug[c] === -1 && !d.tr.includes(c) && d.tr.every(o => cheb(o, c) >= 2)) cand.push(c);
  if (cand.length) d.tr.push(pickR(cand));
}
function hzDig(d, pi, c, H) {
  if (c < 0 || c >= HZ_N * HZ_N || (d.dug[c] !== -1 && d.dug[c] !== 50) || H.now < (d.cd[pi] || 0)) return false;
  d.cd[pi] = H.now + (H.ai(pi) ? 950 : 420); d.dt[c] = H.now;
  const k = d.tr.indexOf(c);
  // hazine derinde: ilk kazı küreği sandığa çarptırır (çukur derinleşir), ikinci kazı çıkarır — o sırada başkası kapabilir
  if (k >= 0 && d.dug[c] === -1) { d.dug[c] = 50; H.fx({ e: 'dig', pi, c, v: '*' }); return true; }
  if (k >= 0) {
    d.dug[c] = 100 + pi; d.pts[pi]++; d.found++; d.tr.splice(k, 1); hzBury(d); hzRefresh(d);
    const [x, y] = cellC(c); H.emit({ t: 'mg', e: 'gem', pi, c, x: r1(x), y: r1(y) }, `💎 ${H.name(pi)} bir hazine buldu!`, 'gold');
  } else { d.dug[c] = 0; hzRefresh(d); H.fx({ e: 'dig', pi, c, v: d.dug[c] }); }
  return true;
}
const hazine = {
  id: 'hazine', name: 'Hazine Kazısı', icon: '⛏️', color: '#ffc46b', kind: 'own', dur: 40, joy: true, btn: 'KAZ!', flat: 'v3',
  proj: (x, y) => (window.__PT3M ? window.__PT3M.projHazine(x, y) : null),
  desc: 'Kumda hazineler gizli! Kazdığın çukur ne kadar kırmızıysa hazineye o kadar yakınsın (🔥 = hemen yanında). Hazineler derinde: kürek sandığa çarpınca bir kez daha kaz — o arada başkası kapabilir! En çok hazine bulan kazanır.',
  ctl: { touch: 'Sürükle: yürü · KAZ!: bulunduğun kareyi kaz', key: 'WASD/oklar: yürü · Boşluk: kaz' },
  init(H) {
    const d = { p: startRing(H.n, 200).map(([x, y]) => [x, y, 0]), pt: [], tr: [], dug: Array(HZ_N * HZ_N).fill(-1), dt: Array(HZ_N * HZ_N).fill(0), pts: Array(H.n).fill(0), cd: Array(H.n).fill(0), bt: {}, found: 0 };
    const k = H.n >= 5 ? 5 : 4; while (d.tr.length < k) hzBury(d);
    return d;
  },
  tick(d, H) {
    let ch = false;
    d.dug.forEach((v, c) => { if (v !== -1 && H.now - d.dt[c] > (v >= 100 ? 5000 : v === 50 ? 9000 : 11000)) { d.dug[c] = -1; ch = true; } });
    if (ch) hzRefresh(d);
  },
  pos(d, pi, a, H) { ownPos(d, pi, +a.x, +a.y, H, HZ_SPD, HZ_LO, HZ_HI); },
  move(o, inp, dt) { steer(o, inp.x, inp.y, HZ_SPD, dt, HZ_LO, HZ_HI); },
  act(d, pi, a, H) { if (a.k === 'dig') { const q = d.p[pi]; if (Number.isFinite(+a.x)) ownPos(d, pi, +a.x, +a.y, H, HZ_SPD, HZ_LO, HZ_HI); hzDig(d, pi, cellAt(q[0], q[1]), H); } },
  bot(d, pi, H) {
    const q = d.p[pi], b = d.bt[pi] || (d.bt[pi] = { c: -1, re: 0 });
    if (b.c < 0 || (d.dug[b.c] !== -1 && d.dug[b.c] !== 50) || H.now > b.re) {
      const hints = []; d.dug.forEach((v, c) => { if (v > 0 && v < 9) hints.push([c, v]); });
      let best = -1, bs = -1e9;
      for (let c = 0; c < HZ_N * HZ_N; c++) {
        if (d.dug[c] === 50) { const [x, y] = cellC(c), s2 = 40 - dist(x, y, q[0], q[1]) / 40; if (s2 > bs) { bs = s2; best = c; } continue; }
        if (d.dug[c] !== -1) continue;
        let s = 0, bad = false;
        for (const [k, h] of hints) { const dd = cheb(c, k); if (dd < h) { bad = true; break; } s -= (dd - h) * (h <= 2 ? 4 : h === 3 ? 1.5 : .3); }
        if (bad) s -= 50;
        const [x, y] = cellC(c); s -= dist(x, y, q[0], q[1]) / 140 + Math.random() * 4.5;
        if (s > bs) { bs = s; best = c; }
      }
      if (Math.random() < .14) { const und = []; for (let c = 0; c < HZ_N * HZ_N; c++) if (d.dug[c] === -1) und.push(c); if (und.length) best = pickR(und); }
      b.c = best; b.re = H.now + 2600;
    }
    if (b.c < 0) return { x: 0, y: 0 };
    const [tx, ty] = cellC(b.c), dd = dist(tx, ty, q[0], q[1]);
    if (dd < 14) { hzDig(d, pi, cellAt(q[0], q[1]), H); return { x: 0, y: 0 }; }
    return { x: (tx - q[0]) / dd * .72, y: (ty - q[1]) / dd * .72 };
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} hazine`) }; },
  snap(d) { return { p: d.p.map(q => [r1(q[0]), r1(q[1])]), g: d.dug.map(v => v < 0 ? '.' : v === 50 ? '*' : v >= 100 ? String.fromCharCode(97 + v - 100) : String(Math.min(8, v))).join(''), pts: d.pts.slice(), found: d.found }; },
  press(R) { const o = R.own; if (!o) return; const c = cellAt(o.x, o.y); if (c < 0 || (R.d.g[c] !== '.' && R.d.g[c] !== '*')) { R.toast('Burası zaten kazıldı'); return; } R.send({ k: 'dig', x: r1(o.x), y: r1(o.y) }); R.sfx('dig'); },
  draw(g, R) {
    const d = R.d, t = R.t;
    if (R.v3 && window.__PT3M && window.__PT3M.hazine(g, R)) { D.rr(g, WW - 170, 14, 160, 30, 15, 'rgba(10,4,26,.6)'); D.text(g, `💎 Bulunan: ${d.found || 0}`, WW - 90, 30, 15, '#fff6b0'); return; }
    g.drawImage(scene('hazine'), 0, 0);
    g.fillStyle = '#2bb6c9'; g.fillRect(0, 0, WW, 26); g.fillRect(0, WH - 26, WW, 26);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; [12, WH - 14].forEach(y => { g.beginPath(); for (let x = 0; x <= WW; x += 15) g.lineTo(x, y + Math.sin(x / 30 + t / 500) * 3); g.stroke(); });
    const myC = R.own ? cellAt(R.own.x, R.own.y) : -1;
    for (let c = 0; c < HZ_N * HZ_N; c++) {
      const x = HZ_O + (c % HZ_N) * HZ_C, y = HZ_O + Math.floor(c / HZ_N) * HZ_C, ch = d.g ? d.g[c] : '.';
      D.rr(g, x + 3, y + 6, HZ_C - 6, HZ_C - 6, 10, 'rgba(110,70,30,.35)'); MAT.tile(g, x + 3, y + 3, HZ_C - 6, HZ_C - 6, 10, (c + Math.floor(c / HZ_N)) % 2 ? '#f2cc84' : '#e9bc6e', 'rgba(150,100,40,.35)', 1.5, 'sand', .7, c);
      if (ch === '.') { if ((c * 7) % 5 === 0) { D.circle(g, x + 20, y + 22, 3, 'rgba(160,110,50,.35)'); D.circle(g, x + 42, y + 40, 2, 'rgba(160,110,50,.35)'); } }
      else if (ch === '*') { D.ell(g, x + HZ_C / 2, y + HZ_C / 2 + 3, 25, 19, '#5a3a18'); D.glow(g, x + HZ_C / 2, y + HZ_C / 2, 36, 'rgba(255,220,120,.55)'); emoji(g, '🧰', x + HZ_C / 2, y + HZ_C / 2 + 2, 24); D.text(g, 'KAZ!', x + HZ_C / 2, y + 12, 12, '#ffe14a', '#3a2208'); }
      else if (ch >= 'a') { const pi = ch.charCodeAt(0) - 97, col = (R.pl[pi] || {}).color || '#fff'; D.ell(g, x + HZ_C / 2, y + HZ_C / 2 + 4, 24, 18, '#7a4f22'); D.glow(g, x + HZ_C / 2, y + HZ_C / 2, 40, 'rgba(255,240,140,.7)'); emoji(g, '💎', x + HZ_C / 2, y + HZ_C / 2, 30); D.circle(g, x + HZ_C - 12, y + 12, 7, col, '#fff', 2); }
      else { const v = +ch; D.ell(g, x + HZ_C / 2, y + HZ_C / 2 + 3, 23, 17, '#8a5a2b'); D.glow(g, x + HZ_C / 2, y + HZ_C / 2, 34, HZ_COL[v] + '99'); D.text(g, v <= 1 ? '🔥' : String(v), x + HZ_C / 2, y + HZ_C / 2 + 2, v <= 1 ? 22 : 22, HZ_COL[v], '#3a2208'); }
      if (c === myC && R.phase === 'play') D.rr(g, x + 2, y + 2, HZ_C - 4, HZ_C - 4, 11, null, '#ffffff', 3.5);
    }
    if (myC >= 0 && R.phase === 'play' && R.own) { const [x, y] = cellC(myC); g.save(); g.globalAlpha = .7 + .3 * Math.sin(t / 150); D.rr(g, x - HZ_C / 2 + 2, y - HZ_C / 2 + 2, HZ_C - 4, HZ_C - 4, 11, null, (R.pl[R.me] || {}).color, 3); g.restore(); }
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], s: .95, bob: q[3] ? Math.abs(Math.sin(t / 90 + i)) * 3 : 0 })));
    D.rr(g, WW - 170, 30, 160, 30, 15, 'rgba(10,4,26,.6)'); D.text(g, `💎 Bulunan: ${d.found || 0}`, WW - 90, 46, 15, '#fff6b0');
  }
};

/* ================================================================== 3. LAZER ATLAMA */
const LZ_AIR = 580, LZ_CD = 120, LZ_RING = 185, LZ_ARM2 = 16000, LZ_LAG = 220;
function lzAngle(d, t) {
  let a = d.a0; if (!d.t0 || t <= d.t0) return a;
  const rel = t - d.t0;
  for (let i = 0; i < d.seg.length; i++) {
    const s = d.seg[i], e = i + 1 < d.seg.length ? d.seg[i + 1][0] : 1e9;
    if (rel <= s[0]) break;
    a += s[1] * (Math.min(rel, e) - s[0]) / 1000;
  }
  return a;
}
const lzArms = (d, t) => (d.t0 && t - d.t0 >= LZ_ARM2 ? 2 : 1);
const lzTheta = (n, i) => i / n * TAU - Math.PI / 2;
const lzAir = (ja, t) => ja > 0 && t >= ja && t <= ja + LZ_AIR;
function lzJump(d, pi, at, H) {
  if (!d.al[pi]) return;
  at = clamp(Number.isFinite(at) ? at : H.now, H.now - 350, H.now);
  if (d.ja[pi] && at < d.ja[pi] + LZ_AIR + LZ_CD) return;
  d.ja[pi] = at;
}
const lazer = {
  id: 'lazer', name: 'Lazer Atlama', icon: '⚡', color: '#ff4f6d', kind: 'ui', dur: 40, joy: false, btn: 'ATLA!',
  desc: 'Dönen lazer sana ulaşmadan zıpla! Lazer hızlanır, yön değiştirir, sonra ikiye çıkar. Son kalan kazanır.',
  ctl: { touch: 'ATLA! düğmesi ya da ekrana dokun', key: 'Boşluk / ↑: zıpla' },
  init(H) {
    const seg = [[0, 0], [1400, 1.05]]; let t = 4200, sg = 1;   // ilk 1,4 sn lazer durur (görüp hazırlan), sonra yavaş başlar
    while (t < 46000) { const k = t / 40000; if (Math.random() < .38) sg = -sg; seg.push([t, +(sg * Math.min(3.25, 1.35 + 2.1 * k) * rnd(.9, 1.06)).toFixed(2)]); t += rndi(2600, 4600); }
    return { t0: 0, a0: lzTheta(H.n, 0) + .2, seg, al: Array(H.n).fill(1), ja: Array(H.n).fill(0), out: [], chk: 0, bt: {} };
  },
  start(d, H) { d.t0 = H.now; d.chk = H.now; },
  act(d, pi, a, H) { if (a.k === 'jump') lzJump(d, pi, +a.at, H); },
  tick(d, H) {
    const until = H.now - LZ_LAG, n = d.al.length;
    if (until <= d.chk) return;
    for (let t = d.chk + 10; t <= until; t += 10) {
      const arms = lzArms(d, t), A0 = lzAngle(d, t - 10), A1 = lzAngle(d, t);
      for (let i = 0; i < n; i++) {
        if (!d.al[i]) continue;
        const th = lzTheta(n, i);
        for (let k = 0; k < arms; k++) {
          const a = wrapA(A0 + k * Math.PI - th), b = wrapA(A1 + k * Math.PI - th);
          if (Math.sign(a) !== Math.sign(b) && Math.abs(a) < 1 && Math.abs(b) < 1 && !lzAir(d.ja[i], t)) {
            d.al[i] = 0; d.out.push(i);
            H.emit({ t: 'mg', e: 'zap', pi: i }, `⚡ ${H.name(i)} lazere yakalandı!`);
            break;
          }
        }
      }
    }
    d.chk = until;
  },
  bot(d, pi, H) {
    if (!d.al[pi] || !d.t0) return null;
    const b = d.bt[pi] || (d.bt[pi] = { lead: rnd(130, 330), skip: 0 });
    if (lzAir(d.ja[pi], H.now) || (d.ja[pi] && H.now < d.ja[pi] + LZ_AIR + LZ_CD) || H.now < b.skip) return null;
    const n = d.al.length, th = lzTheta(n, pi);
    let ttc = -1;
    for (let dt = 0; dt <= 700; dt += 15) {
      const t = H.now + dt, arms = lzArms(d, t), A0 = lzAngle(d, t), A1 = lzAngle(d, t + 15);
      for (let k = 0; k < arms; k++) { const a = wrapA(A0 + k * Math.PI - th), c = wrapA(A1 + k * Math.PI - th); if (Math.sign(a) !== Math.sign(c) && Math.abs(a) < 1) { ttc = dt; break; } }
      if (ttc >= 0) break;
    }
    if (ttc >= 0 && ttc <= b.lead) {
      const sp = Math.abs(lzAngle(d, H.now + 100) - lzAngle(d, H.now)) * 10;
      if (Math.random() < .035 + .05 * sp / 3) { b.skip = H.now + ttc + 120; return null; }
      lzJump(d, pi, H.now, H); b.lead = rnd(120, 340);
    }
    return null;
  },
  done(d, H) { return d.al.filter(Boolean).length <= (H.n > 1 ? 1 : 0); },
  score(d) { const n = d.al.length; return { pts: d.al.map((a, i) => a ? 100 : d.out.indexOf(i)), lab: d.al.map((a, i) => a ? 'Hiç çarpılmadı' : `${n - d.out.indexOf(i)}. sırada yandı`) }; },
  snap(d) { return { t0: d.t0, a0: +d.a0.toFixed(3), seg: d.seg, al: d.al.slice(), ja: d.ja.slice() }; },
  press(R) {
    const d = R.d; if (!d.al || !d.al[R.me] || R.phase !== 'play') return;
    const L = R.local; if (L.ja && R.now < L.ja + LZ_AIR + LZ_CD) return;
    L.ja = R.now; R.send({ k: 'jump', at: Math.round(R.now) }); R.sfx('jump');
  },
  tap(R) { lazer.press(R); },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now, n = (d.al || []).length;
    g.drawImage(scene('lazer'), 0, 0);
    const pl = g.createRadialGradient(300, 280, 30, 300, 300, 260); pl.addColorStop(0, '#5a4a8a'); pl.addColorStop(1, '#2d2350');
    D.circle(g, 300, 300, 255, pl, '#19e3d0', 4); MAT.over(g, () => { g.beginPath(); g.arc(300, 300, 252, 0, TAU); }, 'metal', .4); D.circle(g, 300, 300, LZ_RING, null, 'rgba(25,227,208,.35)', 2);
    if (!d.seg) return;
    const A = lzAngle(d, now), arms = lzArms(d, now);
    for (let k = 0; k < arms; k++) {
      const a = A + k * Math.PI, ex = 300 + Math.cos(a) * 258, ey = 300 + Math.sin(a) * 258;
      g.save(); g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,40,80,.35)'; g.lineWidth = 22; g.beginPath(); g.moveTo(300, 300); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = '#ff2d55'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#ffe0e8'; g.lineWidth = 3; g.stroke();
      g.restore(); D.glow(g, ex, ey, 30, 'rgba(255,60,90,.8)');
    }
    if (d.t0 && now < d.t0 + LZ_ARM2 && now > d.t0 + LZ_ARM2 - 3000) D.text(g, 'İKİNCİ LAZER GELİYOR!', 300, 40, 20, '#ffe14a', '#5a0018');
    D.circle(g, 300, 300, 34, '#1b1036', '#ff2d55', 5); D.glow(g, 300, 300, 44, 'rgba(255,60,90,.5)'); emoji(g, '⚡', 300, 300, 30);
    for (let i = 0; i < n; i++) {
      const th = lzTheta(n, i), x = 300 + Math.cos(th) * LZ_RING, y = 300 + Math.sin(th) * LZ_RING;
      const ja = i === R.me && R.local.ja && R.local.ja > (d.ja[i] || 0) ? R.local.ja : d.ja[i];
      const z = lzAir(ja, now) ? Math.sin(Math.PI * (now - ja) / LZ_AIR) * 46 : 0;
      drawPawn(g, pawnOf(R, i, x, y, { z, h: th + Math.PI, alpha: d.al[i] ? 1 : .35, mood: d.al[i] ? (z > 0 ? 'happy' : null) : 'dizzy', ring: i === R.me ? '#fff' : null }));
    }
  }
};

/* ================================================================== 4. BOMBA PAS */
const BP_PIL = [[175, 175, 36], [425, 175, 36], [175, 425, 36], [425, 425, 36]], BP_LO = 34, BP_HI = 566, BP_SPD = 232, BP_HSPD = 258, BP_STUN = 1600;
// Bomba Pas haritaları: engeller (daire) + zemin fiziği
const BP_MAPS = {
  depo: { name: '📦 Eski Depo', obs: BP_PIL },
  buz: { name: '🧊 Buz Gölü', obs: [[300, 300, 50], [150, 450, 28], [460, 140, 28]], ice: true },
  fabrika: { name: '🏭 Fabrika', obs: [[110, 300, 30], [490, 300, 30], [300, 300, 34]], belts: [[95, 205, 110], [395, 505, -110]] },
  carsi: { name: '🏪 Çarşı', obs: [[150, 150, 26], [300, 120, 26], [450, 150, 26], [120, 300, 26], [480, 300, 26], [150, 450, 26], [300, 480, 26], [450, 450, 26]] },
  gemi: { name: '🏴‍☠️ Korsan Gemisi', obs: [[300, 210, 24], [300, 420, 24]], rock: true }
};
const BP_MAP_IDS = Object.keys(BP_MAPS);
function bpForce(M, y, now) {
  let fx = 0;
  if (M.belts) for (const [a, b, v] of M.belts) if (y > a && y < b) fx += v;
  if (M.rock) fx += Math.sin(now / 1300) * 95;
  return fx;
}
function bpMove(o, inp, dt, hold, mapId, now) {
  const M = BP_MAPS[mapId] || BP_MAPS.depo, n = Math.max(1, Math.ceil(dt / .02)), spd = hold ? BP_HSPD : BP_SPD;
  for (let k = 0; k < n; k++) {
    const h = dt / n;
    if (M.ice) {   // buz: düşük tutunma, kayarak hızlanır ve zor durur
      let ix = inp.x, iy = inp.y; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
      const kk = 1 - Math.exp(-2.1 * h); o.vx = (o.vx || 0) + (ix * spd * 1.1 - (o.vx || 0)) * kk; o.vy = (o.vy || 0) + (iy * spd * 1.1 - (o.vy || 0)) * kk;
      o.x += o.vx * h; o.y += o.vy * h;
      if (o.x < BP_LO || o.x > BP_HI) { o.vx *= -.6; o.x = clamp(o.x, BP_LO, BP_HI); } if (o.y < BP_LO || o.y > BP_HI) { o.vy *= -.6; o.y = clamp(o.y, BP_LO, BP_HI); }
      if (m > .1) o.h = Math.atan2(iy, ix); o.mv = Math.hypot(o.vx, o.vy) > 30 ? 1 : 0;
    } else steer(o, inp.x, inp.y, spd, h, BP_LO, BP_HI);
    const f = bpForce(M, o.y, now || Date.now()); if (f) o.x = clamp(o.x + f * h, BP_LO, BP_HI);
    for (const [px, py, pr] of M.obs) { const dd = dist(o.x, o.y, px, py), m = pr + PR; if (dd < m) { const k2 = m / (dd || .01); o.x = px + (o.x - px) * k2; o.y = py + (o.y - py) * k2; if (M.ice) { const nx = (o.x - px) / m, ny = (o.y - py) / m, vn = (o.vx || 0) * nx + (o.vy || 0) * ny; if (vn < 0) { o.vx -= 1.6 * vn * nx; o.vy -= 1.6 * vn * ny; } } } }
  }
}
function bpGive(d, H, except) {
  const cand = d.p.map((q, i) => i).filter(i => !d.hold.includes(i) && i !== except && H.now >= d.st[i]);
  const pool = cand.length ? cand : d.p.map((q, i) => i).filter(i => !d.hold.includes(i));
  if (!pool.length) return;
  const j = pickR(pool); d.hold.push(j); d.fuse.push(H.now + rnd(6000, 10000));
  H.emit({ t: 'mg', e: 'bomb', pi: j }, `💣 Bomba ${H.name(j)} oyuncusunda!`);
}
const bomba = {
  id: 'bomba', name: 'Bomba Pas', icon: '💣', color: '#ff9a3c', kind: 'own', dur: 40, joy: true, btn: null,
  desc: 'Bomba sendeyse bir rakibe dokunarak geçir! Fitil gizli; elinde patlarsa kararır, sersemlersin ve ceza yersin. En az patlayan kazanır.',
  ctl: { touch: 'Sürükle: koş · bombayı dokunarak geçir', key: 'WASD/oklar: koş' },
  init(H) { return { map: pickR(BP_MAP_IDS), p: startRing(H.n, 235).map(([x, y]) => [x, y, 0]), pt: [], hold: [], fuse: [], boom: Array(H.n).fill(0), st: Array(H.n).fill(0), held: Array(H.n).fill(0), nb: [], bt: {}, give: 0 }; },
  start(d, H) { const k = H.n >= 5 ? 2 : 1; for (let i = 0; i < k; i++) bpGive(d, H, -1); },
  pos(d, pi, a, H) { if (H.now >= d.st[pi]) ownPos(d, pi, +a.x, +a.y, H, BP_HSPD * 1.5, BP_LO, BP_HI); },
  move(o, inp, dt, R) { const d = R && R.d; if (d && d.st && d.st[R.me] > 0) { o.mv = 0; return; } bpMove(o, inp, dt, d && d.hold && d.hold.includes(R.me), d && d.map, R && R.now); },
  tick(d, H, dt) {
    d.hold.forEach(h => { d.held[h] += dt * 1000; });
    d.nb = d.nb.filter(x => x[2] > H.now);
    for (let k = 0; k < d.hold.length; k++) {
      const h = d.hold[k], ph = d.p[h];
      for (let j = 0; j < d.p.length; j++) {
        if (j === h || d.hold.includes(j) || H.now < d.st[j]) continue;
        if (d.nb.some(x => x[0] === h && x[1] === j)) continue;
        const q = d.p[j]; if (dist(ph[0], ph[1], q[0], q[1]) > 2 * PR + 10) continue;
        d.hold[k] = j; d.nb.push([j, h, H.now + 1000]);
        H.emit({ t: 'mg', e: 'pass', a: h, b: j, x: r1((ph[0] + q[0]) / 2), y: r1((ph[1] + q[1]) / 2) });
        break;
      }
    }
    for (let k = d.hold.length - 1; k >= 0; k--) {
      if (H.now < d.fuse[k]) continue;
      const h = d.hold[k]; d.hold.splice(k, 1); d.fuse.splice(k, 1); d.boom[h]++; d.st[h] = H.now + BP_STUN;
      H.emit({ t: 'mg', e: 'boom', pi: h, x: r1(d.p[h][0]), y: r1(d.p[h][1]) }, `💥 Bomba ${H.name(h)} oyuncusunun elinde patladı!`, 'bad');
      d.give = Math.max(d.give, H.now + 900); d.giveEx = h;
    }
    const want = H.n >= 5 ? 2 : 1;
    if (d.hold.length < want && d.give && H.now >= d.give && H.left > 3500) { bpGive(d, H, d.giveEx); if (d.hold.length >= want) d.give = 0; }
  },
  bot(d, pi, H) {
    if (H.now < d.st[pi]) return { x: 0, y: 0 };
    const me = d.p[pi], b = d.bt[pi] || (d.bt[pi] = { jit: rnd(0, TAU), at: 0 });
    if (H.now > b.at) { b.jit = rnd(-1, 1); b.at = H.now + rnd(500, 1100); }
    let vx = 0, vy = 0;
    if (d.hold.includes(pi)) {
      let best = -1, bd = 1e9; d.p.forEach((q, j) => { if (j !== pi && !d.hold.includes(j) && H.now >= d.st[j] && !d.nb.some(x => x[0] === pi && x[1] === j)) { const dd = dist(q[0], q[1], me[0], me[1]); if (dd < bd) { bd = dd; best = j; } } });
      if (best >= 0) { [vx, vy] = norm(d.p[best][0] - me[0], d.p[best][1] - me[1]); }
    } else {
      d.hold.forEach(h => { const q = d.p[h], dd = Math.max(30, dist(q[0], q[1], me[0], me[1])); if (dd < 320) { vx += (me[0] - q[0]) / dd * (320 / dd); vy += (me[1] - q[1]) / dd * (320 / dd); } });
      const [wx, wy] = wallsAway(me[0], me[1], BP_LO, BP_HI, 110); vx += wx * 2.2; vy += wy * 2.2;
      vx += -vy * .35 * b.jit; vy += vx * .35 * b.jit;
    }
    for (const [px, py, pr] of (BP_MAPS[d.map] || BP_MAPS.depo).obs) { const dd = dist(me[0], me[1], px, py); if (dd < pr + 50) { vx += (me[0] - px) / dd * 1.2; vy += (me[1] - py) / dd * 1.2; } }
    const m = Math.hypot(vx, vy); if (m < .05) return { x: 0, y: 0 };
    const k = d.hold.includes(pi) ? .9 : .86;
    return { x: vx / m * k, y: vy / m * k };
  },
  score(d) { return { pts: d.boom.map((b, i) => -b * 1000 - d.held[i] / 1000), lab: d.boom.map((b, i) => `${b ? `${b} kez patladı · ` : 'Hiç patlamadı · '}${(d.held[i] / 1000).toFixed(1)} sn tuttu`) }; },
  snap(d, H) { return { map: d.map, p: d.p.map(q => [r1(q[0]), r1(q[1])]), hold: d.hold.slice(), boom: d.boom.slice(), st: d.st.map(v => Math.max(0, r1(v - H.now))) }; },
  draw(g, R) {
    const d = R.d, t = R.t, mid = d.map || 'depo', M = BP_MAPS[mid] || BP_MAPS.depo, now = R.now;
    g.save();
    if (M.rock) { const a = Math.sin(now / 1300) * .045; g.translate(300, 300); g.rotate(a); g.translate(-300, -300); }
    g.drawImage(scene(mid === 'depo' ? 'bomba' : 'bomba_' + mid), 0, 0);
    if (M.belts) M.belts.forEach(([a, b, v]) => { g.save(); g.beginPath(); g.rect(20, a, 560, b - a); g.clip(); g.fillStyle = '#2d2f38'; g.fillRect(20, a, 560, b - a); const off = ((now / 1000 * v) % 40 + 40) % 40; for (let x = -40 + off; x < 640; x += 40) { g.fillStyle = '#3b3e4a'; g.fillRect(x, a, 20, b - a); g.fillStyle = 'rgba(255,214,80,.55)'; g.beginPath(); const cx = x + 10, cy = (a + b) / 2; if (v > 0) { g.moveTo(cx - 6, cy - 10); g.lineTo(cx + 8, cy); g.lineTo(cx - 6, cy + 10); } else { g.moveTo(cx + 6, cy - 10); g.lineTo(cx - 8, cy); g.lineTo(cx + 6, cy + 10); } g.closePath(); g.fill(); } g.fillStyle = '#ffd34a'; g.fillRect(20, a, 560, 4); g.fillRect(20, b - 4, 560, 4); g.restore(); });
    D.rr(g, 16, 16, WW - 32, WH - 32, 22, null, M.ice ? '#bfe8ff' : M.rock ? '#6b4422' : '#ff9a3c', 6);
    M.obs.forEach(([x, y, r], k) => {
      D.shadow(g, x + 6, y + 10, r, r * .5);
      if (mid === 'depo') { D.circle(g, x, y, r, '#ff3fa4', '#8a0f55', 4); D.circle(g, x - 8, y - 10, r * .35, 'rgba(255,255,255,.35)'); }
      else if (mid === 'buz') { g.fillStyle = '#e8f8ff'; g.beginPath(); for (let i = 0; i < 7; i++) { const a = i * TAU / 7; g.lineTo(x + Math.cos(a) * r * (i % 2 ? .85 : 1.05), y + Math.sin(a) * r * (i % 2 ? .85 : 1.05)); } g.closePath(); g.fill(); g.strokeStyle = '#8fd0f5'; g.lineWidth = 3; g.stroke(); D.circle(g, x - r * .3, y - r * .3, r * .25, 'rgba(255,255,255,.8)'); }
      else if (mid === 'fabrika') { D.circle(g, x, y, r, '#5a5f6a', '#2a2d34', 4); g.save(); g.translate(x, y); g.rotate(now / 400 * (k % 2 ? 1 : -1)); for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); D.rr(g, r - 6, -5, 12, 10, 2, '#8a8f9e'); } g.restore(); D.circle(g, x, y, r * .4, '#ffd34a', '#7a5a00', 2); }
      else if (mid === 'carsi') { D.rr(g, x - r, y - r * .7, r * 2, r * 1.4, 4, '#c98a4a', '#6b4422', 2); g.fillStyle = ['#ff5a5a', '#5aa2ff', '#2bd96b', '#ffb627'][k % 4]; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x - r + i * r / 2, y - r * .7); g.lineTo(x - r + (i + 1) * r / 2, y - r * .7); g.lineTo(x - r + (i + .5) * r / 2, y - r * .7 + 10); g.closePath(); g.fill(); } emoji(g, ['🍉', '🍞', '🧀', '🍎', '🥕', '🐟', '🌶️', '🍋'][k % 8], x, y + 2, 20); }
      else { D.circle(g, x, y, r, '#6b4422', '#3a2410', 4); D.circle(g, x, y, r * .5, '#8a5a2a'); }
    });
    D.text(g, M.name, 300, 30, 14, '#fff', '#1b1036', `900 ${FONT_B}`);
    const P = R.pos, hold = d.hold || [];
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const stun = d.st && d.st[i] > 0, hb = hold.includes(i);
      if (stun) D.ell(g, q[0], q[1] + 10, 26, 10, 'rgba(20,10,20,.55)');
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], col: stun ? '#4a4458' : undefined, ring: hb ? '#ff5a3c' : (i === R.me ? '#fff' : null), bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, mood: stun ? 'dizzy' : hb ? null : 'happy' }));
      if (stun) for (let k = 0; k < 3; k++) { const a = t / 300 + k * 2; D.circle(g, q[0] + Math.sin(a) * 9, q[1] - 34 - ((t / 9 + k * 20) % 30), 6, 'rgba(120,110,130,.6)'); }
      if (hb && !R.v3) { const y = q[1] - 40 + Math.sin(t / 120) * 2; D.glow(g, q[0], y, 26, 'rgba(255,90,40,.5)'); emoji(g, '💣', q[0], y, 26); D.circle(g, q[0] + 10, y - 13, 3 + Math.random() * 2, '#ffe14a'); }
      if (d.boom && d.boom[i]) D.text(g, '💥'.repeat(Math.min(3, d.boom[i])), q[0], q[1] + 30, 11, '#fff');
    });
    g.restore();
    if (M.rock) { const sw = Math.sin(now / 1300); D.text(g, sw > .3 ? '🌊 ➡' : sw < -.3 ? '⬅ 🌊' : '', 300, 570, 18, '#fff', '#0a3a5a'); }
  }
};

/* ================================================================== 5. MEYVE YAĞMURU */
const MY_FALL = 1500, MY_LO = 30, MY_HI = 570, MY_SPD = 255, MY_BASKET = 6000;
const MY_K = [{ e: '🍎', v: 1 }, { e: '🍌', v: 1 }, { e: '🍓', v: 1 }, { e: '🍇', v: 1 }, { e: '⭐', v: 3 }, { e: '💣', v: -2 }, { e: '🧺', v: 0 }];
const meyve = {
  id: 'meyve', name: 'Meyve Yağmuru', icon: '🍎', color: '#2bd96b', kind: 'own', dur: 40, joy: true, btn: null,
  desc: 'Gökten meyve yağıyor! Gölgelerin altında bekle, meyveyi kap. ⭐ 3 puan. Arka arkaya 3+ yakalarsan KOMBO: her meyve +1 bonus. 🧺 Sepet kısa süre geniş kapma alanı verir. Ara ara meyve sağanağı başlar! Bombalardan kaç: sersemletir, 2 puan ve kombonu götürür.',
  ctl: { touch: 'Sürükle: koş', key: 'WASD/oklar: koş' },
  init(H) { return { p: startRing(H.n, 170).map(([x, y]) => [x, y, 0]), pt: [], it: [], idn: 0, next: 0, shw: 0, pts: Array(H.n).fill(0), st: Array(H.n).fill(0), cb: Array(H.n).fill(0), lc: Array(H.n).fill(0), bk: Array(H.n).fill(0), bt: {} }; },
  start(d, H) { d.next = H.now + 300; d.shw = H.now + rndi(7000, 9000); },
  pos(d, pi, a, H) { if (H.now >= d.st[pi]) ownPos(d, pi, +a.x, +a.y, H, MY_SPD, MY_LO, MY_HI); },
  move(o, inp, dt, R) { if (R && R.d.st && R.d.st[R.me] > 0) { o.mv = 0; return; } steer(o, inp.x, inp.y, MY_SPD, dt, MY_LO, MY_HI); },
  tick(d, H) {
    if (H.now >= d.next && H.left > MY_FALL) {
      const r = Math.random(), k = r < .15 + .1 * H.el ? 5 : r < .24 + .1 * H.el ? 4 : r < .275 ? 6 : rndi(0, 3);
      d.it.push([++d.idn, rndi(55, 545), rndi(70, 545), k, Math.round(H.now + MY_FALL)]);
      d.next = H.now + (520 - 270 * H.el) / Math.max(1, Math.sqrt(H.n / 3));
    }
    // meyve sağanağı: bir bölgeye art arda 7 meyve
    if (d.shw && H.now >= d.shw && H.left > MY_FALL + 1500) {
      const cx = rndi(130, 470), cy = rndi(150, 470);
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + Math.random() * .5, rr = k ? rndi(35, 85) : 0; d.it.push([++d.idn, Math.round(clamp(cx + Math.cos(a) * rr, 50, 550)), Math.round(clamp(cy + Math.sin(a) * rr, 70, 545)), Math.random() < .2 ? 4 : rndi(0, 3), Math.round(H.now + MY_FALL + k * 180)]); }
      d.shw = H.now + rndi(8000, 11000); H.emit({ t: 'mg', e: 'shower', x: cx, y: cy }, '🌧️ Meyve sağanağı!');
    }
    d.lc.forEach((t0, j) => { if (d.cb[j] && H.now - t0 > 3000) d.cb[j] = 0; });
    for (let i = d.it.length - 1; i >= 0; i--) {
      const it = d.it[i]; if (it[4] > H.now) continue;
      d.it.splice(i, 1);
      if (it[3] === 5) {
        const hit = []; d.p.forEach((q, j) => { if (dist(q[0], q[1], it[1], it[2]) < 64) { hit.push(j); d.pts[j] = Math.max(0, d.pts[j] - 2); d.st[j] = H.now + 1300; d.cb[j] = 0; } });
        H.emit({ t: 'mg', e: 'mbomb', x: it[1], y: it[2], hit }, hit.length ? `💣 ${hit.map(j => H.name(j)).join(', ')} bombaya yakalandı!` : '');
      } else {
        let best = -1, bd = 99; d.p.forEach((q, j) => { if (H.now < d.st[j]) return; const dd = dist(q[0], q[1], it[1], it[2]), R2 = H.now < d.bk[j] ? 74 : 42; if (dd < R2 && dd < bd) { bd = dd; best = j; } });
        if (best < 0) { H.fx({ e: 'splat', k: it[3], x: it[1], y: it[2] }); continue; }
        if (it[3] === 6) { d.bk[best] = H.now + MY_BASKET; H.fx({ e: 'catch', pi: best, k: 6, x: it[1], y: it[2], txt: '🧺 SEPET!' }); continue; }
        d.cb[best]++; d.lc[best] = H.now; const bonus = d.cb[best] >= 3 ? 1 : 0, v = MY_K[it[3]].v + bonus;
        d.pts[best] += v; H.fx({ e: 'catch', pi: best, k: it[3], x: it[1], y: it[2], p: v, cb: d.cb[best] });
      }
    }
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (H.now < d.st[pi]) return { x: 0, y: 0 };
    let vx = 0, vy = 0, danger = false;
    d.it.forEach(it => { if (it[3] === 5 && it[4] - H.now < 800) { const dd = dist(it[1], it[2], me[0], me[1]); if (dd < 85) { danger = true; vx += (me[0] - it[1]) / (dd || 1); vy += (me[1] - it[2]) / (dd || 1); } } });
    if (danger) { const [x, y] = norm(vx, vy); return { x, y }; }
    let best = null, bs = 0;
    d.it.forEach(it => { if (it[3] === 5) return; const dd = dist(it[1], it[2], me[0], me[1]), reach = dd / (MY_SPD * .82) * 1000, slack = it[4] - H.now - reach; if (slack < -60) return; const val = it[3] === 6 ? 2.5 : MY_K[it[3]].v, s = val / (1 + dd / 160) * (1 + Math.random() * .4); if (s > bs) { bs = s; best = it; } });
    if (!best) { const [x, y] = norm(300 - me[0], 300 - me[1]); return dist(300, 300, me[0], me[1]) > 80 ? { x: x * .5, y: y * .5 } : { x: 0, y: 0 }; }
    const dd = dist(best[1], best[2], me[0], me[1]); if (dd < 8) return { x: 0, y: 0 };
    return { x: (best[1] - me[0]) / dd * .82, y: (best[2] - me[1]) / dd * .82 };
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} puan`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1])]), it: d.it.map(a => a.slice()), pts: d.pts.slice(), st: d.st.map(v => Math.max(0, r1(v - H.now))), cb: d.cb.slice(), bk: d.bk.map(v => Math.max(0, r1(v - H.now))) }; },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now;
    g.drawImage(scene('meyve'), 0, 0);
    D.rr(g, 8, 8, WW - 16, WH - 16, 20, null, '#6a4a2a', 6);
    // düşen meyvenin gölgesi / iniş hedefi (yaklaştıkça büyür ve koyulaşır)
    (d.it || []).forEach(it => {
      const left = clamp((it[4] - now) / MY_FALL, 0, 1); if (left >= 1) return;
      const col = it[3] === 5 ? 'rgba(160,0,30,.45)' : it[3] === 4 ? 'rgba(160,120,0,.4)' : it[3] === 6 ? 'rgba(90,50,10,.4)' : 'rgba(0,40,0,.32)';
      D.ell(g, it[1], it[2] + 6, 10 + 20 * (1 - left), 5 + 8 * (1 - left), col);
      if (left < .55) { g.save(); g.globalAlpha = (.55 - left) * 1.4; D.ell(g, it[1], it[2] + 6, 22, 10, null, it[3] === 5 ? '#ff2d55' : '#ffffff', 2); g.restore(); }
      if (it[3] === 5 && left < .5) { g.save(); g.globalAlpha = .6; D.circle(g, it[1], it[2] + 6, 64, null, '#ff2d55', 2.5); g.restore(); }
    });
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const stun = d.st && d.st[i] > 0, bk = d.bk && d.bk[i] > 0, cb = d.cb ? d.cb[i] : 0, col = (R.pl[i] || {}).color || '#fff';
      if (bk) { g.save(); g.globalAlpha = .35 + .15 * Math.sin(t / 120); D.circle(g, q[0], q[1] + 6, 74, null, col, 3); g.setLineDash([6, 8]); D.circle(g, q[0], q[1] + 6, 70, null, '#fff', 1.5); g.restore(); }
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], mood: stun ? 'dizzy' : cb >= 3 ? 'happy' : null, bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null }));
      if (stun) for (let k = 0; k < 3; k++) { const a = t / 200 + k * TAU / 3; emoji(g, '⭐', q[0] + Math.cos(a) * 18, q[1] - 34 + Math.sin(a) * 5, 11); }
      if (bk || cb >= 3) standUp(g, q[0], q[1], g2 => { if (bk) emoji(g2, '🧺', q[0] + 20, q[1] - 30, 20); if (cb >= 3) { D.rr(g2, q[0] - 30, q[1] - 74, 60, 20, 10, '#ff6a1f', '#fff', 2); D.text(g2, `🔥 x${cb}`, q[0], q[1] - 64, 12, '#fff', null, `900 ${FONT_B}`); } });
    });
    // 3B görünümde meyveler gerçek 3B model olarak çizilir; 2B/2.5B'de emoji
    if (!R.v3) (d.it || []).forEach(it => { const left = clamp((it[4] - now) / MY_FALL, 0, 1), k = MY_K[it[3]]; emoji(g, k.e, it[1], it[2] - left * left * 460 - 4, it[3] === 4 ? 30 : 28); });
  }
};

/* ================================================================== 6. HAFIZA MENÜSÜ */
const HF_FOOD = ['🍕', '🍔', '🍩', '🍉', '🍓', '🧁'], HF_SHOW = 850, HF_LEN = [5, 7];
const hfBtn = i => [40 + (i % 3) * 180, 400 + Math.floor(i / 3) * 100, 160, 86];
function hfRound(d, H) {
  d.r++; const L = HF_LEN[d.r - 1] || 7; d.seq = [];
  while (d.seq.length < L) { const f = rndi(0, HF_FOOD.length - 1); if (f !== d.seq[d.seq.length - 1]) d.seq.push(f); }
  d.ph = 'show'; d.ps = H.now; d.se = H.now + 900 + L * HF_SHOW; d.ie = 0;
  d.prog = Array(H.n).fill(0); d.fin = Array(H.n).fill(0); d.fail = Array(H.n).fill(0); d.bt = {};
  H.dirty();
}
function hfTap(d, pi, f, at, H) {
  if (d.ph !== 'input' || d.fin[pi] || d.fail[pi] || !Number.isInteger(f) || f < 0 || f >= HF_FOOD.length) return;
  at = clamp(Number.isFinite(at) ? at : H.now, d.ps, H.now);
  if (f === d.seq[d.prog[pi]]) {
    d.prog[pi]++;
    if (d.prog[pi] === d.seq.length) { const secs = (at - d.ps) / 1000; d.fin[pi] = Math.max(1, Math.round(at - d.ps)); const pts = d.seq.length + Math.max(0, 8 - secs); d.pts[pi] = Math.round((d.pts[pi] + pts) * 10) / 10; H.fx({ e: 'hfok', pi }); }
  } else { d.fail[pi] = 1; d.pts[pi] = Math.round((d.pts[pi] + d.prog[pi]) * 10) / 10; H.fx({ e: 'hfbad', pi }); }
}
const hafiza = {
  id: 'hafiza', name: 'Hafıza Menüsü', icon: '🍕', color: '#ffb627', kind: 'ui', dur: 50, joy: false, btn: null,
  desc: 'Garson siparişleri sırayla gösterecek. Aklında tut, sonra aynı sırayla dokun! Doğru ve hızlı olan kazanır.',
  ctl: { touch: 'Yiyeceklere sırayla dokun', key: '1–6 tuşları ya da tıklama' },
  init(H) { return { r: 0, seq: [], ph: 'wait', ps: 0, se: 0, ie: 0, prog: Array(H.n).fill(0), fin: Array(H.n).fill(0), fail: Array(H.n).fill(0), pts: Array(H.n).fill(0), bt: {}, over: 0 }; },
  start(d, H) { hfRound(d, H); },
  act(d, pi, a, H) { if (a.k === 'tap') hfTap(d, pi, +a.f, +a.at, H); },
  tick(d, H) {
    if (d.ph === 'show' && H.now >= d.se) { d.ph = 'input'; d.ps = H.now; d.ie = H.now + 3500 + d.seq.length * 1100; H.dirty(); }
    else if (d.ph === 'input') {
      const all = d.prog.every((_, i) => d.fin[i] || d.fail[i]);
      if (all || H.now >= d.ie) {
        d.prog.forEach((p, i) => { if (!d.fin[i] && !d.fail[i]) d.pts[i] = Math.round((d.pts[i] + p) * 10) / 10; });
        d.ph = 'gap'; d.ps = H.now; d.ie = H.now + 1900; H.dirty();
      }
    } else if (d.ph === 'gap' && H.now >= d.ie) { if (d.r < HF_LEN.length) hfRound(d, H); else { d.over = 1; } }
  },
  bot(d, pi, H) {
    if (d.ph !== 'input' || d.fin[pi] || d.fail[pi]) return null;
    const b = d.bt[pi] || (d.bt[pi] = { next: H.now + rnd(650, 1150) });
    if (H.now < b.next) return null;
    const ok = Math.random() < (d.r === 1 ? .96 : .9), want = d.seq[d.prog[pi]];
    let f = want; if (!ok) { do { f = rndi(0, HF_FOOD.length - 1); } while (f === want); }
    hfTap(d, pi, f, H.now, H); b.next = H.now + rnd(380, 820);
    return null;
  },
  done(d) { return !!d.over; },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} puan`) }; },
  snap(d) { return { r: d.r, seq: d.seq.slice(), ph: d.ph, ps: d.ps, se: d.se, ie: d.ie, prog: d.prog.slice(), fin: d.fin.slice(), fail: d.fail.slice(), pts: d.pts.slice() }; },
  tapAt(R, f) {
    const d = R.d, me = R.me; if (d.ph !== 'input' || me < 0) return;
    const L = R.local; if (L.r !== d.r) { L.r = d.r; L.taps = []; L.bad = 0; }
    if (L.bad || L.taps.length >= d.seq.length) return;
    L.taps.push(f); if (d.seq[L.taps.length - 1] !== f) { L.bad = 1; R.sfx('bad'); } else R.sfx(L.taps.length === d.seq.length ? 'good' : 'tick');
    L.flash = { f, t: R.t };
    R.send({ k: 'tap', f, at: Math.round(R.now) });
  },
  tap(R, x, y) { for (let i = 0; i < HF_FOOD.length; i++) { const [bx, by, bw, bh] = hfBtn(i); if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) { hafiza.tapAt(R, i); return; } } },
  key(R, code) { const m = /^(?:Digit|Numpad)([1-6])$/.exec(code); if (m) hafiza.tapAt(R, +m[1] - 1); },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now, me = R.me, L = R.local;
    if (L.r !== d.r) { L.r = d.r; L.taps = []; L.bad = 0; }
    g.drawImage(scene('hafiza'), 0, 0);
    for (let x = 0; x < WW; x += 40) { g.fillStyle = (x / 40) % 2 ? '#ff6b6b' : '#fff'; g.fillRect(x, 0, 40, 16); }
    D.text(g, `SİPARİŞ ${Math.max(1, d.r)}/${HF_LEN.length}`, 300, 42, 22, '#7a2a00', '#fff');
    D.ell(g, 300, 160, 150, 95, '#ffffff', 0, '#e8c9a0', 4); D.ell(g, 300, 160, 118, 72, null, 0, '#f0dcc0', 3);
    if (d.ph === 'show') {
      const k = Math.floor((now - d.ps - 450) / HF_SHOW), local = (now - d.ps - 450) - k * HF_SHOW;
      if (k >= 0 && k < d.seq.length && local < HF_SHOW - 120) { const sc = Math.min(1, local / 140); emoji(g, HF_FOOD[d.seq[k]], 300, 155, 80 * (.6 + .4 * sc)); }
      D.text(g, 'AKLINDA TUT!', 300, 282, 22, '#ff3fa4', '#fff');
      for (let i = 0; i < d.seq.length; i++) D.circle(g, 300 + (i - (d.seq.length - 1) / 2) * 26, 316, 8, i <= k ? '#ff3fa4' : 'rgba(0,0,0,.15)');
    } else if (d.ph === 'input' || d.ph === 'gap') {
      const mine = me >= 0 ? L.taps : [];
      if (d.ph === 'input') {
        const sec = Math.max(0, Math.ceil((d.ie - now) / 1000));
        D.text(g, me < 0 ? 'Oyuncular sırayı giriyor…' : (L.bad || (me >= 0 && d.fail[me])) ? '❌ YANLIŞ!' : mine.length >= d.seq.length || (me >= 0 && d.fin[me]) ? '✅ TAMAM!' : 'SIRAYLA DOKUN!', 300, 132, 24, L.bad ? '#d1123a' : '#7a2a00', '#fff');
        D.text(g, `⏱ ${sec}`, 300, 178, 20, '#7a2a00');
      } else {
        D.text(g, 'DOĞRU SIRA', 300, 112, 18, '#7a2a00');
        d.seq.forEach((f, i) => emoji(g, HF_FOOD[f], 300 + (i - (d.seq.length - 1) / 2) * 38, 160, 30));
      }
      const n = d.seq.length, w = Math.min(38, 300 / n);
      for (let i = 0; i < n; i++) { const x = 300 + (i - (n - 1) / 2) * w, f = mine[i]; D.rr(g, x - w / 2 + 2, 290, w - 4, w - 4, 8, f == null ? 'rgba(0,0,0,.08)' : (d.seq[i] === f ? '#c8f7d0' : '#ffc4cf')); if (f != null) emoji(g, HF_FOOD[f], x, 290 + (w - 4) / 2, w * .62); }
    }
    // oyuncu ilerlemesi
    const n = R.pl.length, cw = Math.min(70, 560 / n);
    for (let i = 0; i < n; i++) {
      const x = 300 + (i - (n - 1) / 2) * cw, y = 360, p = R.pl[i] || {}, len = d.seq.length || 1;
      D.rr(g, x - cw / 2 + 4, y - 9, cw - 8, 18, 9, 'rgba(0,0,0,.12)');
      D.rr(g, x - cw / 2 + 4, y - 9, (cw - 8) * clamp((d.prog[i] || 0) / len, 0, 1), 18, 9, p.color || '#888');
      D.text(g, d.fail[i] ? '✗' : d.fin[i] ? '✓' : ANIMAL_EMOJI[p.an] ? '' : '', x, y, 13, '#fff', '#000');
      if (!d.fail[i] && !d.fin[i]) emoji(g, ANIMAL_EMOJI[p.an] || '🙂', x, y - 1, 14);
    }
    for (let i = 0; i < HF_FOOD.length; i++) {
      const [bx, by, bw, bh] = hfBtn(i), on = d.ph === 'input' && me >= 0 && !L.bad && !d.fail[me] && !d.fin[me];
      const fl = L.flash && L.flash.f === i && t - L.flash.t < 180;
      D.rr(g, bx, by + 5, bw, bh, 18, 'rgba(120,50,0,.35)');
      D.rr(g, bx, by + (fl ? 4 : 0), bw, bh, 18, on ? '#ffffff' : '#f3e2cc', on ? '#ff8a00' : '#d9bf9c', 4);
      emoji(g, HF_FOOD[i], bx + bw / 2, by + bh / 2 + (fl ? 4 : 0), 44);
      D.text(g, String(i + 1), bx + 16, by + 16, 13, '#b07a40');
    }
  }
};

/* ================================================================== 7. REFLEKS DÜELLOSU */
const RF_ROUNDS = 4, RF_LATE = 1200, RF_FAULT = 1000;
function rfRound(d, H) {
  d.r++; d.rs = H.now; d.g = Math.round(H.now + rnd(1900, 4300));
  d.fk = Math.random() < .45 ? Math.round(H.now + rnd(800, Math.max(900, d.g - H.now - 600))) : 0;
  d.ph = 'wait'; d.cur = Array(d.tot.length).fill(null); d.bt = {}; H.dirty();
}
function rfTap(d, pi, at, H) {
  if (d.ph !== 'wait' || d.cur[pi] != null) return;
  at = clamp(Number.isFinite(at) ? at : H.now, d.rs, H.now);
  const rt = at - d.g;
  d.cur[pi] = rt < 0 ? -1 : Math.max(90, Math.round(rt));
  H.fx({ e: rt < 0 ? 'rfbad' : 'rfok', pi });
}
const refleks = {
  id: 'refleks', name: 'Refleks Düellosu', icon: '🚦', color: '#19e3d0', kind: 'ui', dur: 40, joy: false, btn: 'BAS!',
  desc: 'Işık YEŞİL olunca hemen bas! Kırmızıda ya da sarı tuzakta basarsan ceza yersin. 4 tur; toplam süresi en kısa olan kazanır.',
  ctl: { touch: 'Ekrana ya da BAS! düğmesine dokun', key: 'Boşluk / Enter' },
  init(H) { return { r: 0, rs: 0, g: 0, fk: 0, ph: 'wait', cur: Array(H.n).fill(null), tot: Array(H.n).fill(0), hist: Array.from({ length: H.n }, () => []), bt: {}, over: 0, re: 0 }; },
  start(d, H) { rfRound(d, H); },
  act(d, pi, a, H) { if (a.k === 'tap') rfTap(d, pi, +a.at, H); },
  tick(d, H) {
    if (d.ph === 'wait' && H.now >= d.g && (d.cur.every(v => v != null) || H.now >= d.g + 1700)) {
      d.cur.forEach((v, i) => { const x = v == null ? RF_LATE : v < 0 ? RF_FAULT : v; d.tot[i] += x; d.hist[i].push(v == null ? 'geç' : v < 0 ? 'erken' : v); });
      d.ph = 'gap'; d.re = H.now + 1800; H.dirty();
    } else if (d.ph === 'gap' && H.now >= d.re) { if (d.r < RF_ROUNDS) rfRound(d, H); else d.over = 1; }
  },
  bot(d, pi, H) {
    if (d.ph !== 'wait' || d.cur[pi] != null) return null;
    const b = d.bt[pi] || (d.bt[pi] = { at: Math.random() < .07 ? (d.fk ? d.fk + rnd(120, 260) : d.g - rnd(80, 300)) : d.g + rnd(235, 440) });
    if (H.now >= b.at) rfTap(d, pi, b.at, H);
    return null;
  },
  done(d) { return !!d.over; },
  score(d) { return { pts: d.tot.map(v => -v), lab: d.tot.map((v, i) => { const er = d.hist[i].filter(x => x === 'erken').length; return `${Math.round(v / Math.max(1, d.hist[i].length))} ms ort.${er ? ` · ${er} erken` : ''}`; }) }; },
  snap(d) { return { r: d.r, rs: d.rs, g: d.g, fk: d.fk, ph: d.ph, cur: d.cur.slice(), tot: d.tot.slice() }; },
  press(R) {
    const d = R.d; if (d.ph !== 'wait' || R.me < 0 || R.phase !== 'play') return;
    const L = R.local; if (L.r === d.r) return;
    L.r = d.r; const rt = R.now - d.g; L.rt = rt < 0 ? -1 : Math.max(90, Math.round(rt));
    R.sfx(rt < 0 ? 'bad' : 'good'); R.send({ k: 'tap', at: Math.round(R.now) });
  },
  tap(R) { refleks.press(R); },
  draw(g, R) {
    const d = R.d, now = R.now, t = R.t, me = R.me, L = R.local;
    const green = d.ph === 'wait' && now >= d.g, fake = d.ph === 'wait' && d.fk && now >= d.fk && now < d.fk + 420 && !green;
    const col = green ? '#2bff88' : fake ? '#ffe14a' : '#ff3b5c';
    g.drawImage(scene('refleks'), 0, 0);
    D.glow(g, 300, 230, 330, green ? 'rgba(43,255,136,.4)' : fake ? 'rgba(255,225,74,.35)' : 'rgba(255,59,92,.28)');
    D.text(g, `TUR ${Math.max(1, d.r)}/${RF_ROUNDS}`, 300, 34, 20, '#b9a8e6');
    D.rr(g, 210, 70, 180, 300, 40, '#2a2340', '#4a3f6a', 5);
    [['#ff3b5c', 130, !green && !fake], ['#ffe14a', 220, fake], ['#2bff88', 310, green]].forEach(([c, y, on]) => { D.circle(g, 300, y, 38, on ? c : shade(c, -.75)); if (on) D.glow(g, 300, y, 90, c + 'aa'); D.circle(g, 288, y - 12, 9, on ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.08)'); });
    const mine = me >= 0 ? (L.r === d.r ? L.rt : d.cur[me]) : null;
    let msg = d.ph === 'gap' ? 'Tur bitti' : green ? 'BAS!' : fake ? 'BEKLE!' : 'BEKLE…';
    if (mine != null && d.ph === 'wait') msg = mine < 0 ? 'ERKEN! +1000' : `${mine} ms`;
    D.text(g, msg, 300, 418, green && mine == null ? 46 : 34, mine != null && mine < 0 ? '#ff6b7d' : col, '#000');
    const n = R.pl.length, cw = Math.min(140, 580 / Math.min(n, 4)), rows = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), inRow = Math.min(4, n - row * 4), x = 300 + ((i % 4) - (inRow - 1) / 2) * cw, y = 480 + row * 52 - (rows - 1) * 10, p = R.pl[i] || {};
      const v = d.cur[i];
      D.rr(g, x - cw / 2 + 4, y - 20, cw - 8, 42, 12, 'rgba(255,255,255,.07)', p.color, 2);
      emoji(g, ANIMAL_EMOJI[p.an] || '🙂', x - cw / 2 + 22, y, 18);
      D.text(g, v == null ? (d.ph === 'gap' ? 'geç' : '…') : v < 0 ? 'erken' : `${v}`, x + 12, y - 4, 16, v != null && v < 0 ? '#ff6b7d' : '#fff', null, `900 ${FONT_B}`);
      D.text(g, `Σ ${Math.round(d.tot[i] || 0)}`, x + 12, y + 12, 11, '#b9a8e6', null, `800 ${FONT_B}`);
    }
    void t;
  }
};

/* ================================================================== 8. KULE YARIŞI */
const KL_BW = 200, KL_BH = 24, KL_CX = 210, KL_BASE = 560, KL_AMP = 175;
function klX(spawn, h, now) { const per = Math.max(950, 2000 - h * 55), ph = ((now - spawn) / per) % 1; const tri = ph < .5 ? ph * 4 - 1 : 3 - ph * 4; return KL_CX + tri * KL_AMP; }
const kule = {
  id: 'kule', name: 'Kule Yarışı', icon: '🏗️', color: '#b98bff', kind: 'ui', dur: 30, joy: false, btn: 'BIRAK!',
  desc: 'Vinçteki katı binanın tam üstüne bırak! Taşan kısım kesilip düşer, katı ıskalarsan binan biter. En yüksek binayı diken kazanır.',
  ctl: { touch: 'BIRAK! düğmesi ya da ekrana dokun', key: 'Boşluk / Enter' },
  init(H) { return { h: Array(H.n).fill(0), w: Array(H.n).fill(KL_BW), ov: Array(H.n).fill(0), lt: Array(H.n).fill(0), bt: {} }; },
  act(d, pi, a, H) {
    if (a.k !== 'drop' || d.ov[pi]) return;
    if (a.miss) { d.ov[pi] = 1; H.fx({ e: 'klmiss', pi }); return; }
    const h = +a.h, w = +a.w;
    if (h !== d.h[pi] + 1 || !(w > 0 && w <= KL_BW) || H.now - d.lt[pi] < 180) return;
    d.h[pi] = h; d.w[pi] = Math.round(w); d.lt[pi] = H.now;
  },
  bot(d, pi, H) {
    if (d.ov[pi]) return null;
    const b = d.bt[pi] || (d.bt[pi] = { next: H.now + rnd(800, 1200) });
    if (H.now < b.next) return null;
    const loss = Math.random() < .28 ? 0 : rnd(2, 15 + d.h[pi] * .6);
    const w = d.w[pi] - loss;
    if (w < 6) { d.ov[pi] = 1; H.fx({ e: 'klmiss', pi }); return null; }
    d.h[pi]++; d.w[pi] = Math.round(w); b.next = H.now + rnd(700, 1150) + d.h[pi] * 12;
    return null;
  },
  done(d) { return d.ov.every(Boolean); },
  score(d) { return { pts: d.h.slice(), lab: d.h.map(v => `${v} kat`) }; },
  snap(d) { return { h: d.h.slice(), w: d.w.slice(), ov: d.ov.slice() }; },
  kst(R) { const L = R.local; if (!L.k) L.k = { blocks: [{ x: KL_CX, w: KL_BW }], spawn: R.playAt || R.now, over: 0, cam: 0, chips: [] }; return L.k; },
  press(R) {
    if (R.phase !== 'play' || R.me < 0) return;
    const K = kule.kst(R); if (K.over || R.now < (R.playAt || 0)) return;
    const top = K.blocks[K.blocks.length - 1], h = K.blocks.length - 1, x = klX(K.spawn, h, R.now), off = x - top.x, ov = top.w - Math.abs(off);
    if (ov <= 0) { K.over = 1; K.fall = { x, w: top.w, t: R.t }; R.sfx('bad'); R.send({ k: 'drop', miss: 1 }); return; }
    let nb;
    if (Math.abs(off) < 5) { nb = { x: top.x, w: top.w }; R.sfx('good'); K.perfect = R.t; }
    else { nb = { x: top.x + off / 2, w: ov }; K.chips.push({ x: off > 0 ? top.x + top.w / 2 + off / 2 : top.x - top.w / 2 + off / 2, w: Math.abs(off), y: h + 1, t: R.t }); R.sfx('tick'); }
    K.blocks.push(nb); K.spawn = R.now;
    R.send({ k: 'drop', h: K.blocks.length - 1, w: Math.round(nb.w * 100) / 100 });
  },
  tap(R) { kule.press(R); },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now, me = R.me;
    g.drawImage(scene('kule'), 0, 0);
    // sağda tüm oyuncuların kuleleri: küçük pencereli binalar
    const n = R.pl.length, colW = Math.min(34, 160 / n), maxH = Math.max(8, ...(d.h || [0]));
    D.rr(g, 420, 20, 168, 560, 16, 'rgba(10,4,26,.45)');
    for (let i = 0; i < n; i++) {
      const x = 430 + i * (148 / n) + (148 / n - colW) / 2, hh = Math.max(6, (d.h[i] || 0) / maxH * 460), p = R.pl[i] || {}, pcol = hexRgb(p.color || '#888888');
      const gl = `rgb(${30 + pcol[0] * .18 | 0},${44 + pcol[1] * .18 | 0},${66 + pcol[2] * .2 | 0})`;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 4, 540 - hh + 4, colW, hh);
      const gr = g.createLinearGradient(x, 0, x + colW, 0); gr.addColorStop(0, shade(gl, .35)); gr.addColorStop(.5, gl); gr.addColorStop(1, shade(gl, -.35)); g.fillStyle = gr; g.fillRect(x, 540 - hh, colW, hh);
      const sky = g.createLinearGradient(0, 540 - hh, 0, 540); sky.addColorStop(0, 'rgba(255,170,210,.22)'); sky.addColorStop(1, 'rgba(120,90,200,0)'); g.fillStyle = sky; g.fillRect(x, 540 - hh, colW, hh);
      for (let y = 540 - 6; y > 540 - hh + 3; y -= 6) { g.fillStyle = 'rgba(200,200,210,.28)'; g.fillRect(x, y, colW, .8); for (let wx = x + 2; wx < x + colW - 3; wx += 5) { const v = Math.sin(wx * 3.1 + y * 1.7 + i) * 43758.5; if (v - Math.floor(v) > .7) { g.fillStyle = 'rgba(255,214,140,.85)'; g.fillRect(wx, y - 4.5, 3.5, 3.8); } } }
      for (let wx = x; wx <= x + colW; wx += 5) { g.fillStyle = 'rgba(200,200,215,.22)'; g.fillRect(wx, 540 - hh, .7, hh); }
      if (d.ov[i]) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 540 - hh, colW, hh); }
      g.fillStyle = '#8a8a94'; g.fillRect(x - 1, 540 - hh - 3, colW + 2, 3); g.fillStyle = '#c8c8d0'; g.fillRect(x + colW * .6, 540 - hh - 12, 1.2, 9); D.circle(g, x + colW * .6 + .6, 540 - hh - 13, 1.6, '#ff3b5c');
      D.text(g, String(d.h[i] || 0), x + colW / 2, 530 - hh - 14, 13, '#fff', '#000');
      emoji(g, ANIMAL_EMOJI[p.an] || '🙂', x + colW / 2, 560, Math.min(18, colW * .7));
    }
    if (me < 0) { D.text(g, 'Kuleler yükseliyor!', 210, 300, 20, '#fff', '#000'); return; }
    const K = kule.kst(R), h = K.blocks.length - 1; kule._dbg = { K, now, h };
    const want = Math.max(0, h * KL_BH - 330); K.cam += (want - K.cam) * .12;
    if (window.__PTV3ON && window.__PTV3ON() && window.__PT3M && window.__PT3M.kule && window.__PT3M.kule(g, R, K, { klX, w: 418, h: WH, dpr: Math.max(1, Math.hypot(g.getTransform().a, g.getTransform().b)) })) {
      D.text(g, `${h} KAT`, 210, 40, 28, '#fff', '#3a1f7a');
      if (K.perfect && t - K.perfect < 600) D.text(g, 'MÜKEMMEL!', 210, 82, 24, '#ffe14a', '#7a2a00');
      if (K.over) D.text(g, 'BİNAN TAMAM!', 210, 300, 26, '#ffe14a', '#3a1f7a');
      return;
    }
    g.save(); g.beginPath(); g.rect(0, 0, 418, WH); g.clip(); g.translate(0, K.cam);
    const col = (R.pl[me] || {}).color || '#19e3d0', fac = klFacade(col);
    // sokak: kaldırım, yol, ağaç ve lamba
    g.fillStyle = '#3a3a48'; g.fillRect(0, KL_BASE + 16, 418, 80); g.fillStyle = '#9a96a6'; g.fillRect(0, KL_BASE, 418, 18); g.fillStyle = '#c8c4d2'; g.fillRect(0, KL_BASE, 418, 3);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.setLineDash([22, 18]); g.beginPath(); g.moveTo(0, KL_BASE + 44); g.lineTo(418, KL_BASE + 44); g.stroke(); g.setLineDash([]);
    [[40, '#3f8a35'], [380, '#4a9a3c']].forEach(([x, c]) => { g.fillStyle = '#5a3a20'; g.fillRect(x - 3, KL_BASE - 26, 6, 28); D.circle(g, x, KL_BASE - 34, 18, c); D.circle(g, x - 6, KL_BASE - 40, 9, shade(c, .25)); });
    [[90], [330]].forEach(([x]) => { g.fillStyle = '#2a2a36'; g.fillRect(x - 2, KL_BASE - 60, 4, 62); D.circle(g, x, KL_BASE - 62, 6, '#fff3c4'); D.glow(g, x, KL_BASE - 62, 30, 'rgba(255,240,180,.35)'); });
    // katlar
    K.blocks.forEach((b, i) => klFloor(g, b.x, KL_BASE - (i + 1) * KL_BH, b.w, i, fac, { top: i === h && (K.over || R.phase !== 'play') }));
    if (!K.over && R.phase !== 'play') { const top = K.blocks[h]; klRoof(g, top.x, KL_BASE - (h + 1) * KL_BH, top.w, fac); }
    else if (K.over) { const top = K.blocks[h]; klRoof(g, top.x, KL_BASE - (h + 1) * KL_BH, top.w, fac); }
    // kesilip düşen cephe parçaları (dönerek)
    K.chips = K.chips.filter(c => t - c.t < 900);
    K.chips.forEach(c => { const k = (t - c.t) / 900, y = KL_BASE - c.y * KL_BH + k * k * 500; g.save(); g.globalAlpha = 1 - k * .7; g.translate(c.x, y - KL_BH / 2); g.rotate((c.x > KL_CX ? 1 : -1) * k * 1.4); klFloor(g, 0, -KL_BH / 2, c.w, c.y, fac, { chip: 1 }); g.restore(); });
    // vinçten sarkan yeni kat
    if (!K.over && R.phase === 'play') {
      const x = klX(K.spawn, h, now), top = K.blocks[h], y = KL_BASE - (h + 1) * KL_BH - KL_BH, cy = y - 150;
      g.strokeStyle = '#2a2a36'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - top.w * .32, y); g.lineTo(x, y - 26); g.lineTo(x + top.w * .32, y); g.stroke();
      g.beginPath(); g.moveTo(x, y - 26); g.lineTo(x, cy); g.stroke();
      g.strokeStyle = '#ffb020'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 30, 5, 0, Math.PI); g.stroke();
      // vinç kolu (kafes) ve araba
      g.fillStyle = '#ffb020'; g.fillRect(-10, cy - 10, 440, 8); g.strokeStyle = '#c87a10'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 440; k += 16) { g.moveTo(k - 10, cy - 10); g.lineTo(k + 6 - 10, cy - 2); g.lineTo(k + 16 - 10, cy - 10); } g.stroke();
      D.rr(g, x - 12, cy - 4, 24, 10, 3, '#3a3a48');
      g.save(); g.globalAlpha = .96; klFloor(g, x, y, top.w, h + 1, fac, { hang: 1 }); g.restore();
      // iniş kılavuzu: alttaki katın kenarları
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([4, 5]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(top.x - top.w / 2, y + KL_BH); g.lineTo(top.x - top.w / 2, y + 4); g.moveTo(top.x + top.w / 2, y + KL_BH); g.lineTo(top.x + top.w / 2, y + 4); g.stroke(); g.setLineDash([]);
    }
    if (K.fall) { const k = (t - K.fall.t) / 1000; if (k < 1.2) { const y = KL_BASE - (h + 1) * KL_BH + k * k * 600; g.save(); g.translate(K.fall.x, y - KL_BH / 2); g.rotate(k * 1.2); klFloor(g, 0, -KL_BH / 2, K.fall.w, h + 1, fac, { chip: 1 }); g.restore(); } }
    g.restore();
    D.text(g, `${h} KAT`, 210, 40, 28, '#fff', '#3a1f7a');
    if (K.perfect && t - K.perfect < 600) D.text(g, 'MÜKEMMEL!', 210, 82, 24, '#ffe14a', '#7a2a00');
    if (K.over) D.text(g, 'BİNAN TAMAM!', 210, 300, 26, '#ffe14a', '#3a1f7a');
  }
};
// oyuncu rengine göre cephe rengi (beton/sıva tonuna karıştırılmış)
function klFacade(col, dim) { const a = hexRgb(col), b = [214, 204, 190], k = .42, c = a.map((v, i) => Math.round(v * k + b[i] * (1 - k))); const h = '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); return dim ? shade(h, -.4) : h; }
function hexRgb(h) { h = (h || '#888888').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
// tek kat: ön cephe + sağda derinlik + pencereler (dünya ızgarasına hizalı) + kat silmesi
function klFloor(g, x, y, w, i, fac, o = {}) {
  const H = KL_BH, L = x - w / 2, Rr = x + w / 2, DX = 9, DY = 6;
  if (i === 0 && !o.chip) { // zemin kat: taş lobi, camlı kapı, tente
    g.fillStyle = shade(fac, -.45); g.beginPath(); g.moveTo(Rr, y); g.lineTo(Rr + DX, y - DY); g.lineTo(Rr + DX, y + H - DY); g.lineTo(Rr, y + H); g.closePath(); g.fill();
    const gr = g.createLinearGradient(0, y, 0, y + H); gr.addColorStop(0, '#9a8e86'); gr.addColorStop(1, '#6e645e'); g.fillStyle = gr; g.fillRect(L, y, w, H);
    D.rr(g, x - 16, y + 6, 32, H - 6, 2, '#2a3a52', '#d8d0c4', 1.5); g.fillStyle = 'rgba(255,230,160,.55)'; g.fillRect(x - 14, y + 8, 12, H - 9); g.fillRect(x + 2, y + 8, 12, H - 9);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e8e8e8' : '#d8402e'; g.fillRect(x - 24 + k * 6, y + 1, 6, 5); }
    for (const sx of [L + 8, Rr - 26]) if (sx > L && sx + 18 < Rr) D.rr(g, sx, y + 6, 18, 12, 2, '#3a5a7a', '#d8d0c4', 1);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(L, y + H - 2, w, 2); return;
  }
  // derinlik (sağ yan yüz) ve üst yüz (yalnız asılı/çip/üst kat)
  g.fillStyle = shade(fac, -.38); g.beginPath(); g.moveTo(Rr, y); g.lineTo(Rr + DX, y - DY); g.lineTo(Rr + DX, y + H - DY); g.lineTo(Rr, y + H); g.closePath(); g.fill();
  if (o.hang || o.chip) { g.fillStyle = shade(fac, .25); g.beginPath(); g.moveTo(L, y); g.lineTo(L + DX, y - DY); g.lineTo(Rr + DX, y - DY); g.lineTo(Rr, y); g.closePath(); g.fill(); }
  const gr = g.createLinearGradient(L, 0, Rr, 0); gr.addColorStop(0, shade(fac, .1)); gr.addColorStop(1, shade(fac, -.08)); g.fillStyle = gr; g.fillRect(L, y, w, H);
  // pencereler: dünya x ızgarasına hizalı → katlar arasında sütun sütun dizilir
  const WS = 22, ww = 12, wh = 13;
  for (let gx = Math.ceil((L - KL_CX + 200) / WS) * WS + KL_CX - 200 + 5; gx + ww <= Rr - 3; gx += WS) {
    if (gx < L + 3) continue;
    const hsh = Math.sin((gx * 0.37 + i * 12.9898)) * 43758.5453, lit = (hsh - Math.floor(hsh)) > .45;
    g.fillStyle = '#f4f0ea'; g.fillRect(gx - 1.5, y + 4, ww + 3, wh + 3);
    if (lit) { const lg = g.createLinearGradient(0, y + 5, 0, y + 5 + wh); lg.addColorStop(0, '#fff2b8'); lg.addColorStop(1, '#ffc860'); g.fillStyle = lg; }
    else { const lg = g.createLinearGradient(gx, y + 5, gx + ww, y + 5 + wh); lg.addColorStop(0, '#5a7aa8'); lg.addColorStop(.5, '#2a3e62'); lg.addColorStop(1, '#3a5278'); g.fillStyle = lg; }
    g.fillRect(gx, y + 5.5, ww, wh);
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(gx, y + 5.5 + wh * .6); g.lineTo(gx + ww * .6, y + 5.5); g.lineTo(gx + ww * .85, y + 5.5); g.lineTo(gx, y + 5.5 + wh * .9); g.closePath(); g.fill();
    g.fillStyle = '#f4f0ea'; g.fillRect(gx + ww / 2 - .6, y + 5.5, 1.2, wh);
    if (i % 4 === 2 && (Math.floor(gx / WS) % 3 === 0)) { g.fillStyle = shade(fac, -.3); g.fillRect(gx - 4, y + 15, ww + 8, 3); g.strokeStyle = shade(fac, -.35); g.lineWidth = 1; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(gx - 4 + k * (ww + 8) / 4, y + 15); g.lineTo(gx - 4 + k * (ww + 8) / 4, y + 9); g.stroke(); } g.beginPath(); g.moveTo(gx - 4, y + 9); g.lineTo(gx + ww + 4, y + 9); g.stroke(); }
  }
  // kat silmesi; her 5 katta korniş
  g.fillStyle = shade(fac, -.22); g.fillRect(L, y + H - 3, w, 3);
  if (i % 5 === 0) { g.fillStyle = shade(fac, .3); g.fillRect(L - 3, y - 1, w + 6, 3); g.fillStyle = shade(fac, -.3); g.fillRect(L - 3, y + 2, w + 6, 1.5); }
  if (o.hang) { g.strokeStyle = '#fff6b0'; g.lineWidth = 2; g.strokeRect(L - 1, y - 1, w + 2, H + 2); }
}
// çatı: korkuluk, su deposu, anten
function klRoof(g, x, y, w, fac) {
  const L = x - w / 2, Rr = x + w / 2;
  g.fillStyle = shade(fac, .25); g.beginPath(); g.moveTo(L, y); g.lineTo(L + 9, y - 6); g.lineTo(Rr + 9, y - 6); g.lineTo(Rr, y); g.closePath(); g.fill();
  g.fillStyle = shade(fac, -.2); g.fillRect(L - 2, y - 5, w + 4, 5);
  if (w > 50) { const tx = L + w * .28; g.fillStyle = '#5a4a3a'; g.fillRect(tx - 1, y - 20, 2, 14); g.fillRect(tx + 13, y - 20, 2, 14); D.rr(g, tx - 4, y - 34, 22, 16, 4, '#8a6a4a', '#4a3424', 1.5); g.fillStyle = '#4a3424'; g.beginPath(); g.moveTo(tx - 6, y - 34); g.lineTo(tx + 7, y - 42); g.lineTo(tx + 20, y - 34); g.closePath(); g.fill(); }
  const ax = Rr - Math.min(16, w * .2); g.strokeStyle = '#2a2a36'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, y - 5); g.lineTo(ax, y - 40); g.stroke(); D.circle(g, ax, y - 41, 3, '#ff3b5c'); D.glow(g, ax, y - 41, 12, 'rgba(255,60,90,.45)');
}

/* ================================================================== 9. ÇARPIŞAN ARABALAR */
const AR_LO = 40, AR_HI = 560, AR_R = 22;
function arStar(d, H, x, y, delay) {
  if (x == null) { let tries = 0; do { x = rndi(70, 530); y = rndi(70, 530); tries++; } while (tries < 20 && d.p.some(q => dist(q[0], q[1], x, y) < 90)); }
  d.st.push([++d.idn, r1(clamp(x, 60, 540)), r1(clamp(y, 60, 540)), Math.round(H.now + (delay || 0))]);
}
const araba = {
  id: 'araba', name: 'Çarpışan Arabalar', icon: '🚗', color: '#5aa2ff', kind: 'phys', dur: 35, joy: true, btn: 'TURBO', angIdx: 2,
  desc: 'Yıldızları topla! Rakibe hızla çarparsan elinden bir yıldız düşer. TURBO ile ani hızlan. En çok yıldızı olan kazanır.',
  ctl: { touch: 'Sürükle: sür · TURBO: hızlan', key: 'WASD/oklar: sür · Boşluk: turbo' },
  init(H) { const d = { p: startRing(H.n, 190).map(([x, y]) => [x, y, Math.atan2(300 - y, 300 - x), 0, 0, 0, 0]), pts: Array(H.n).fill(0), st: [], idn: 0 }; for (let i = 0; i < 4; i++) arStar(d, H); return d; },
  tick(d, H, dt) {
    d.p.forEach((q, i) => {
      const inp = H.inp(i); let ix = inp.x || 0, iy = inp.y || 0; const m = Math.min(1, Math.hypot(ix, iy));
      if (H.now >= q[5] && m > .15) {
        const want = Math.atan2(iy, ix); let df = wrapA(want - q[2]); const turn = 5.5 * dt; q[2] = wrapA(q[2] + clamp(df, -turn, turn));
        const th = 520 * m * (Math.abs(df) > 1.9 ? .25 : 1);
        q[3] += Math.cos(q[2]) * th * dt; q[4] += Math.sin(q[2]) * th * dt;
      }
      if (H.press(i) && H.now >= q[6] && H.now >= q[5]) { q[3] += Math.cos(q[2]) * 380; q[4] += Math.sin(q[2]) * 380; q[6] = H.now + 2200; q[7] = H.now + 450; }
      if (H.now < q[5]) q[2] += dt * 9;
    });
    const steps = Math.max(1, Math.ceil(dt / .016)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      d.p.forEach(q => {
        const f = Math.exp(-1.5 * h); q[3] *= f; q[4] *= f;
        const sp = Math.hypot(q[3], q[4]); if (sp > 620) { q[3] *= 620 / sp; q[4] *= 620 / sp; }
        q[0] += q[3] * h; q[1] += q[4] * h;
        if (q[0] < AR_LO) { q[0] = AR_LO; q[3] = Math.abs(q[3]) * .7; } if (q[0] > AR_HI) { q[0] = AR_HI; q[3] = -Math.abs(q[3]) * .7; }
        if (q[1] < AR_LO) { q[1] = AR_LO; q[4] = Math.abs(q[4]) * .7; } if (q[1] > AR_HI) { q[1] = AR_HI; q[4] = -Math.abs(q[4]) * .7; }
      });
      for (let a = 0; a < d.p.length; a++) for (let b = a + 1; b < d.p.length; b++) {
        const p = d.p[a], q = d.p[b], dx = q[0] - p[0], dy = q[1] - p[1], dd = Math.hypot(dx, dy) || .01;
        if (dd >= 2 * AR_R) continue;
        const nx = dx / dd, ny = dy / dd, mp = (p[7] || 0) > H.now ? 2.4 : 1, mq = (q[7] || 0) > H.now ? 2.4 : 1, im = 1 / mp + 1 / mq, ov = (2 * AR_R - dd) / im;
        p[0] -= nx * ov / mp; p[1] -= ny * ov / mp; q[0] += nx * ov / mq; q[1] += ny * ov / mq;
        const va = p[3] * nx + p[4] * ny, vb = -(q[3] * nx + q[4] * ny), rv = va + vb;
        if (rv <= 0) continue;
        const J = (rv * .95 + 30) * 2 / im; p[3] -= nx * J / mp; p[4] -= ny * J / mp; q[3] += nx * J / mq; q[4] += ny * J / mq;
        if (rv > 210) {
          const att = va >= vb ? a : b, vic = att === a ? b : a, V = d.p[vic];
          if (H.now >= V[5]) {
            V[5] = H.now + 650;
            if (d.pts[vic] > 0) { d.pts[vic]--; const an = rnd(0, TAU); arStar(d, H, V[0] + Math.cos(an) * 55, V[1] + Math.sin(an) * 55, 450); }
            H.emit({ t: 'mg', e: 'bump', a: att, b: vic, x: r1((p[0] + q[0]) / 2), y: r1((p[1] + q[1]) / 2) });
          }
        }
      }
    }
    for (let k = d.st.length - 1; k >= 0; k--) {
      const s = d.st[k]; if (H.now < s[3]) continue;
      const j = d.p.findIndex((q, i) => H.now >= q[5] && dist(q[0], q[1], s[1], s[2]) < 32 && i >= 0);
      if (j >= 0) { d.st.splice(k, 1); d.pts[j]++; H.fx({ e: 'star', pi: j, x: s[1], y: s[2] }); }
    }
    while (d.st.length < 4 && H.left > 2000) arStar(d, H);
  },
  bot(d, pi, H) {
    const me = d.p[pi]; let tx = 300, ty = 300, ram = false;
    let rich = -1, rs = 0; d.p.forEach((q, j) => { if (j !== pi && d.pts[j] >= 2) { const dd = dist(q[0], q[1], me[0], me[1]); const s = d.pts[j] / (1 + dd / 120); if (dd < 230 && s > rs) { rs = s; rich = j; } } });
    let best = null, bd = 1e9; d.st.forEach(s => { const dd = dist(s[1], s[2], me[0], me[1]); if (dd < bd) { bd = dd; best = s; } });
    if (rich >= 0 && (rs > 1.2 || !best || Math.random() < .002)) { tx = d.p[rich][0]; ty = d.p[rich][1]; ram = true; }
    else if (best) { tx = best[1]; ty = best[2]; }
    const [x, y] = norm(tx - me[0], ty - me[1]);
    const aim = Math.abs(wrapA(Math.atan2(y, x) - me[2])) < .3;
    return { x: x * .92, y: y * .92, press: aim && dist(tx, ty, me[0], me[1]) < (ram ? 200 : 150) && Math.random() < .05 };
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} yıldız`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1]), +q[2].toFixed(2), H.now < q[5] ? 1 : 0, Math.max(0, r1(q[6] - H.now))]), st: d.st.map(s => [s[0], s[1], s[2], H.now < s[3] ? 1 : 0]), pts: d.pts.slice() }; },
  btnReady(R) { const q = R.d.p[R.me]; return q && !q[4]; },
  draw(g, R) {
    const d = R.d, t = R.t;
    g.drawImage(scene('araba'), 0, 0);
    D.rr(g, AR_LO - AR_R - 4, AR_LO - AR_R - 4, AR_HI - AR_LO + 2 * AR_R + 8, AR_HI - AR_LO + 2 * AR_R + 8, 26, null, '#5aa2ff', 7);
    g.save(); g.setLineDash([24, 18]); g.lineDashOffset = -t / 25; D.rr(g, AR_LO - AR_R - 4, AR_LO - AR_R - 4, AR_HI - AR_LO + 2 * AR_R + 8, AR_HI - AR_LO + 2 * AR_R + 8, 26, null, '#ffe14a', 3); g.restore();
    D.circle(g, 300, 300, 70, null, 'rgba(255,63,164,.35)', 4);
    (d.st || []).forEach(s => { g.save(); g.globalAlpha = s[3] ? .5 : 1; D.glow(g, s[1], s[2], 30, 'rgba(255,225,74,.6)'); if (!R.v3) D.star(g, s[1], s[2], 15, '#ffe14a', '#a86a00', t / 500); g.restore(); });
    (d.p || []).forEach((q, i) => {
      const p = R.pl[i] || {}, c = p.color || '#5aa2ff';
      if (R.v3) { if (q[4] > 1800) D.glow(g, q[0] - Math.cos(q[2]) * 34, q[1] - Math.sin(q[2]) * 34, 22, 'rgba(255,140,40,.8)'); drawPawn(g, pawnOf(R, i, q[0], q[1] + 4, { s: .78, z: 20, h: q[2], mood: q[3] ? 'dizzy' : null, ls: 1 })); return; }
      g.save(); g.translate(q[0], q[1]);
      D.shadow(g, 3, 8, 30, 14, .35);
      g.save(); g.rotate(q[2]);
      D.rr(g, -27, -21, 54, 42, 16, '#1b1036'); D.rr(g, -24, -18, 48, 36, 13, c, shade(c, -.45), 2.5);
      D.rr(g, 12, -14, 9, 28, 4, shade(c, .5)); D.circle(g, 22, -12, 3.5, '#fff6b0'); D.circle(g, 22, 12, 3.5, '#fff6b0');
      if (q[4] > 1800) { D.glow(g, -34, 0, 22, 'rgba(255,140,40,.8)'); }
      g.restore();
      g.restore();
      drawPawn(g, pawnOf(R, i, q[0], q[1] - 6, { s: .62, h: q[2], mood: q[3] ? 'dizzy' : null, ls: 1 }));
      if (q[3]) for (let k = 0; k < 3; k++) { const a = t / 150 + k * TAU / 3; emoji(g, '⭐', q[0] + Math.cos(a) * 20, q[1] - 30 + Math.sin(a) * 5, 10); }
    });
  }
};


/* ================================================================== 10. BALON POMPALA (tuşa basma yarışı) */
const PB_GOAL = 100, PB_STEP = 4, PB_RATE = 90;
const pompa = {
  id: 'pompa', name: 'Balon Pompala', icon: '🎈', color: '#ff5fa2', kind: 'ui', dur: 22, joy: false, btn: 'POMPALA!',
  desc: 'Düğmeye olabildiğince hızlı bas, balonunu şişir! Balon patlayınca +1 puan ve yeni balon. En çok balon patlatan kazanır.',
  ctl: { touch: 'POMPALA! düğmesine art arda dokun', key: 'Boşluk / Enter art arda' },
  init(H) { return { s: Array(H.n).fill(0), pts: Array(H.n).fill(0), last: Array(H.n).fill(0), pop: Array(H.n).fill(0), bt: {} }; },
  act(d, pi, a, H) {
    if (a.k !== 'p' || H.now - d.last[pi] < PB_RATE) return;
    d.last[pi] = H.now; d.s[pi] += PB_STEP;
    if (d.s[pi] >= PB_GOAL) { d.s[pi] = 0; d.pts[pi]++; d.pop[pi] = H.now; H.fx({ e: 'pbpop', pi }); }
  },
  bot(d, pi, H) {
    const b = d.bt[pi] || (d.bt[pi] = { next: 0, rate: rnd(130, 175) });
    if (H.now >= b.next) { b.next = H.now + b.rate * rnd(.8, 1.25); pompa.act(d, pi, { k: 'p' }, H); }
    return null;
  },
  score(d) { return { pts: d.pts.map((v, i) => v + d.s[i] / 1000), lab: d.pts.map(v => `${v} balon`) }; },
  snap(d, H) { return { s: d.s.slice(), pts: d.pts.slice(), pop: d.pop.map(v => Math.max(0, r1(H.now - v))) }; },
  press(R) { if (R.me < 0 || R.phase !== 'play') return; const L = R.local; L.s = (L.s || 0) + 1; L.at = R.t; R.send({ k: 'p' }); R.sfx('tick'); },
  draw(g, R) {
    const d = R.d, t = R.t, n = R.pl.length;
    g.drawImage(scene('pompa'), 0, 0);
    for (let i = 0; i < 5; i++) { const x = ((i * 157 + t / 40) % 700) - 50, y = 60 + (i * 53) % 140; D.ell(g, x, y, 46, 16, 'rgba(255,255,255,.8)'); D.ell(g, x + 24, y - 10, 28, 14, 'rgba(255,255,255,.8)'); }
    const cols = Math.min(n, 4), rows = Math.ceil(n / 4), cw = WW / cols;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), inRow = Math.min(4, n - row * 4), x = WW / 2 + ((i % 4) - (inRow - 1) / 2) * cw, base = rows > 1 ? (row ? 560 : 330) : 560, p = R.pl[i] || {};
      const s = (d.s || [])[i] || 0, k = s / PB_GOAL, rad = 18 + k * (rows > 1 ? 48 : 70), popAge = (d.pop || [])[i];
      const by = base - 70 - rad;
      // pompa
      D.rr(g, x - 30, base - 40, 26, 40, 5, '#6b6f80', '#2a2d38', 2); const push = i === R.me && R.local.at && R.t - R.local.at < 90 ? 10 : 0;
      D.rr(g, x - 26, base - 62 + push, 18, 22, 3, '#9aa0b5'); D.rr(g, x - 36, base - 66 + push, 38, 6, 3, '#2a2d38');
      g.strokeStyle = '#2a2d38'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 4, base - 20); g.quadraticCurveTo(x + 10, base - 30, x, by + rad); g.stroke();
      if (popAge != null && popAge < 350) { const u = popAge / 350; for (let j = 0; j < 10; j++) { const a = j * TAU / 10; D.circle(g, x + Math.cos(a) * (20 + u * 70), by + Math.sin(a) * (20 + u * 70), 5 * (1 - u) + 1, p.color); } D.text(g, 'PAT!', x, by, 28, '#fff', '#3a0a20'); }
      else {
        const wob = Math.sin(t / 120 + i) * k * 3;
        D.ell(g, x + wob, by, rad * .9, rad, p.color || '#ff5fa2', 0, shade(p.color || '#ff5fa2', -.4), 2.5);
        D.ell(g, x - rad * .3 + wob, by - rad * .35, rad * .18, rad * .28, 'rgba(255,255,255,.55)', -.4);
        if (k > .8) D.text(g, '!', x + rad + 8, by - rad, 20, '#ff2d55', '#fff');
      }
      emoji(g, ANIMAL_EMOJI[p.an] || '🙂', x + 26, base - 22, 24);
      D.text(g, `🎈 ${(d.pts || [])[i] || 0}`, x + 28, base + 8, 16, '#3a1500', null, `900 ${FONT_B}`);
      D.rr(g, x - 40, base + 18, 80, 8, 4, 'rgba(0,0,0,.2)'); D.rr(g, x - 40, base + 18, 80 * k, 8, 4, p.color || '#ff5fa2');
      if (i === R.me) D.text(g, 'SEN', x - 16, base + 40, 13, '#fff', '#1b1036', `900 ${FONT_B}`);
    }
  }
};

/* ================================================================== 11. KIZGIN LAV */
const LV_N = 6, LV_T = 90, LV_O = 30, LV_SPD = 240, LV_WARN = 1300, LV_LO = 34, LV_HI = 566;
const lvTile = (x, y) => [clamp(Math.floor((x - LV_O) / LV_T), 0, LV_N - 1), clamp(Math.floor((y - LV_O) / LV_T), 0, LV_N - 1)];
const lav = {
  id: 'lav', name: 'Kızgın Lav', icon: '🌋', color: '#ff6a2a', kind: 'own', dur: 35, joy: true, btn: null,
  desc: 'Zemindeki karolar kızarınca kaç: lav fışkırır! Yanan sersemler ve 2 altın kaybeder. Karolara düşen altınları topla.',
  ctl: { touch: 'Sürükle: koş', key: 'WASD/oklar: koş' },
  init(H) { return { p: startRing(H.n, 150).map(([x, y]) => [x, y, 0]), pt: [], w: [], next: 0, coins: [], cn: 0, cnext: 0, pts: Array(H.n).fill(0), st: Array(H.n).fill(0), bt: {} }; },
  start(d, H) { d.next = H.now + 1500; d.cnext = H.now + 400; },
  pos(d, pi, a, H) { if (H.now >= d.st[pi]) ownPos(d, pi, +a.x, +a.y, H, LV_SPD, LV_LO, LV_HI); },
  move(o, inp, dt, R) { if (R && R.d.st && R.d.st[R.me] > 0) { o.mv = 0; return; } steer(o, inp.x, inp.y, LV_SPD, dt, LV_LO, LV_HI); },
  tick(d, H) {
    if (H.now >= d.next) {
      const k = 6 + Math.round(H.el * 12), set = new Set();
      while (set.size < k) set.add(rndi(0, LV_N * LV_N - 1));
      d.w.push({ at: H.now + LV_WARN, t: [...set] }); d.next = H.now + 2600 - 900 * H.el; H.dirty();
    }
    for (let i = d.w.length - 1; i >= 0; i--) {
      const w = d.w[i]; if (H.now < w.at) continue;
      if (!w.done) {
        w.done = 1; const hit = [];
        d.p.forEach((q, j) => { const [tx, ty] = lvTile(q[0], q[1]); if (w.t.includes(ty * LV_N + tx) && H.now >= d.st[j]) { hit.push(j); d.st[j] = H.now + 1500; d.pts[j] = Math.max(0, d.pts[j] - 2); } });
        d.coins = d.coins.filter(c => { const [tx, ty] = lvTile(c[1], c[2]); return !w.t.includes(ty * LV_N + tx); });
        H.fx({ e: 'lava', t: w.t, hit }); H.dirty();
      }
      if (H.now > w.at + 700) d.w.splice(i, 1);
    }
    if (H.now >= d.cnext && d.coins.length < 5 + H.n) { d.coins.push([++d.cn, rndi(60, 540), rndi(60, 540), Math.random() < .15 ? 3 : 1]); d.cnext = H.now + 700; }
    d.p.forEach((q, j) => { if (H.now < d.st[j]) return; for (let c = d.coins.length - 1; c >= 0; c--) { const co = d.coins[c]; if (dist(q[0], q[1], co[1], co[2]) < 32) { d.pts[j] += co[3]; d.coins.splice(c, 1); H.fx({ e: 'star', pi: j, x: co[1], y: co[2] }); } } });
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (H.now < d.st[pi]) return { x: 0, y: 0 };
    const danger = new Set(); d.w.forEach(w => { if (!w.done) w.t.forEach(x => danger.add(x)); });
    const [tx, ty] = lvTile(me[0], me[1]);
    if (danger.has(ty * LV_N + tx)) {
      let best = null, bd = 1e9;
      for (let y = 0; y < LV_N; y++) for (let x = 0; x < LV_N; x++) { if (danger.has(y * LV_N + x)) continue; const cx = LV_O + (x + .5) * LV_T, cy = LV_O + (y + .5) * LV_T, dd = dist(cx, cy, me[0], me[1]); if (dd < bd) { bd = dd; best = [cx, cy]; } }
      if (best) { const [x, y] = norm(best[0] - me[0], best[1] - me[1]); return { x, y }; }
    }
    let best = null, bs = 0;
    d.coins.forEach(c => { const [cx, cy] = lvTile(c[1], c[2]); if (danger.has(cy * LV_N + cx)) return; const s = c[3] / (1 + dist(c[1], c[2], me[0], me[1]) / 120); if (s > bs) { bs = s; best = c; } });
    if (!best) return { x: 0, y: 0 };
    const dd = dist(best[1], best[2], me[0], me[1]); if (dd < 6) return { x: 0, y: 0 };
    return { x: (best[1] - me[0]) / dd * .85, y: (best[2] - me[1]) / dd * .85 };
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} altın`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1])]), w: d.w.map(w => ({ in: r1(w.at - H.now), t: w.t })), coins: d.coins.map(c => c.slice()), pts: d.pts.slice(), st: d.st.map(v => Math.max(0, r1(v - H.now))) }; },
  draw(g, R) {
    const d = R.d, t = R.t;
    if (!R.v3) { g.drawImage(scene('lav'), 0, 0); for (let i = 0; i < 14; i++) { const x = (i * 97 + t / 30) % WW, y = WH - ((t / 12 + i * 61) % WH); D.circle(g, x, y, 2 + (i % 3), 'rgba(255,140,40,.35)'); } }
    const warn = new Map(); (d.w || []).forEach(w => w.t.forEach(k => { const prev = warn.get(k); if (prev == null || w.in < prev) warn.set(k, w.in); }));
    for (let y = 0; y < LV_N; y++) for (let x = 0; x < LV_N; x++) {
      const k = y * LV_N + x, px = LV_O + x * LV_T, py = LV_O + y * LV_T, w = warn.get(k);
      let fill = (x + y) % 2 ? '#5a4a42' : '#665448';
      if (w != null && w > 0) { const u = 1 - w / LV_WARN; fill = `rgb(${Math.round(102 + 150 * u)},${Math.round(84 - 20 * u)},${Math.round(72 - 50 * u)})`; }
      if (!R.v3) D.rr(g, px + 3, py + 8, LV_T - 6, LV_T - 6, 10, 'rgba(0,0,0,.5)'); MAT.tile(g, px + 3, py + 3, LV_T - 6, LV_T - 6, 10, (x + y) % 2 ? '#5a4a42' : '#665448', 'rgba(0,0,0,.45)', 2, 'stone', .75, k); if (fill[0] === 'r') { g.save(); g.globalAlpha = .7; D.rr(g, px + 3, py + 3, LV_T - 6, LV_T - 6, 10, fill); g.restore(); }
      if (w != null && w > 0 && Math.sin(t / 60) > 0) D.rr(g, px + 3, py + 3, LV_T - 6, LV_T - 6, 10, null, '#ffb627', 3);
      if (w != null && w <= 0) { const u = clamp(-w / 700, 0, 1); D.rr(g, px + 3, py + 3, LV_T - 6, LV_T - 6, 10, `rgba(255,${Math.round(120 + 80 * u)},20,${1 - u * .6})`); if (!R.v3) for (let j = 0; j < 5; j++) D.circle(g, px + 15 + j * 15, py + LV_T / 2 - Math.sin(u * Math.PI) * (30 + j * 7), 8 * (1 - u) + 3, j % 2 ? '#ffe14a' : '#ff5a1a'); }
    }
    if (!R.v3) (d.coins || []).forEach(c => { const bob = Math.sin(t / 200 + c[0]) * 3; D.glow(g, c[1], c[2] + bob, 22, 'rgba(255,214,80,.45)'); emoji(g, c[3] > 1 ? '💰' : '🪙', c[1], c[2] + bob, c[3] > 1 ? 26 : 20); });
    else (d.coins || []).forEach(c => D.glow(g, c[1], c[2], 26, 'rgba(255,214,80,.35)'));
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const stun = d.st && d.st[i] > 0;
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], mood: stun ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null }));
      if (stun) { for (let k = 0; k < 4; k++) D.circle(g, q[0] - 12 + k * 8, q[1] - 30 - ((t / 6 + k * 13) % 26), 4, 'rgba(80,80,80,.6)'); }
    });
  }
};

/* ================================================================== 12. BALON AVI (dokun-patlat) */
const BA_RISE = 4200, BA_R = 30;
const baY = (b, now) => 640 - (now - b[3]) / BA_RISE * 720;
const baX = (b, now) => b[1] + Math.sin((now - b[3]) / 500 + b[0]) * 18;
const balon = {
  id: 'balon', name: 'Balon Avı', icon: '🎯', color: '#ffb627', kind: 'ui', dur: 30, joy: false, btn: null,
  desc: 'Balonlar yükseliyor: herkesten önce dokunup patlat! Altın balon 3 puan, normal 1 puan. Siyah bomba balonuna dokunan 2 puan kaybeder.',
  ctl: { touch: 'Balonlara dokun', key: 'Fareyle tıkla' },
  init(H) { return { b: [], bn: 0, next: 0, pts: Array(H.n).fill(0), cd: Array(H.n).fill(0), bt: {} }; },
  start(d, H) { d.next = H.now + 200; },
  act(d, pi, a, H) {
    if (a.k !== 'pop' || H.now < d.cd[pi]) return;
    const i = d.b.findIndex(b => b[0] === +a.id); if (i < 0) return;
    const b = d.b[i]; d.b.splice(i, 1);
    const v = b[2] === 2 ? -2 : b[2] === 1 ? 3 : 1;
    d.pts[pi] = Math.max(0, d.pts[pi] + v); if (v < 0) d.cd[pi] = H.now + 900;
    H.fx({ e: 'bapop', pi, x: r1(baX(b, H.now)), y: r1(baY(b, H.now)), v, c: b[2] }); H.dirty();
  },
  tick(d, H) {
    if (H.now >= d.next) { const r = Math.random(); d.b.push([++d.bn, rndi(50, 550), r < .12 ? 1 : r < .24 ? 2 : 0, H.now, rndi(0, 5)]); d.next = H.now + (520 - 220 * H.el) / Math.sqrt(Math.max(1, H.n / 2)); H.dirty(); }
    d.b = d.b.filter(b => H.now - b[3] < BA_RISE);
  },
  bot(d, pi, H) {
    const b = d.bt[pi] || (d.bt[pi] = { next: H.now + rnd(900, 1500) });
    if (H.now < b.next) return null;
    b.next = H.now + rnd(1000, 1700) * Math.max(1, Math.sqrt(H.n / 3));
    const c = d.b.filter(x => H.now - x[3] > 1300 && (x[2] !== 2 || Math.random() < .08)); if (!c.length) return null;
    const t = c.sort((x, y) => (y[2] === 1) - (x[2] === 1) || x[3] - y[3])[Math.floor(Math.random() * Math.min(3, c.length))];
    balon.act(d, pi, { k: 'pop', id: t[0] }, H);
    return null;
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} puan`) }; },
  snap(d) { return { b: d.b.map(x => x.slice()), pts: d.pts.slice() }; },
  tap(R, x, y) {
    if (R.me < 0 || R.phase !== 'play') return;
    const d = R.d; let best = null, bd = BA_R + 14;
    (d.b || []).forEach(b => { if ((R.local.gone || {})[b[0]]) return; const dd = dist(x, y, baX(b, R.now), baY(b, R.now)); if (dd < bd) { bd = dd; best = b; } });
    if (!best) return;
    (R.local.gone || (R.local.gone = {}))[best[0]] = 1;
    R.send({ k: 'pop', id: best[0] }); R.sfx(best[2] === 2 ? 'bad' : 'tick');
  },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now;
    g.drawImage(scene('balon'), 0, 0);
    if (0) for (let i = 0; i < 30; i++) D.circle(g, (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * WW, (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1 * 320, 1.5, `rgba(255,255,255,${.3 + .3 * Math.sin(t / 400 + i)})`);
    const COL = ['#ff5f7a', '#5aa2ff', '#2bd96b', '#ffb627', '#c77dff', '#19e3d0'];
    (d.b || []).forEach(b => {
      if ((R.local.gone || {})[b[0]]) return;
      const x = baX(b, now), y = baY(b, now); if (y < -40) return;
      const c = b[2] === 1 ? '#ffd34a' : b[2] === 2 ? '#1c1c24' : COL[b[4]];
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + BA_R); g.quadraticCurveTo(x - 8, y + BA_R + 20, x + 2, y + BA_R + 40); g.stroke();
      D.ell(g, x, y, BA_R * .88, BA_R, c, 0, shade(c, -.4), 2);
      g.fillStyle = shade(c, -.3); g.beginPath(); g.moveTo(x - 5, y + BA_R); g.lineTo(x + 5, y + BA_R); g.lineTo(x, y + BA_R - 6); g.fill();
      D.ell(g, x - 9, y - 10, 6, 10, 'rgba(255,255,255,.5)', -.4);
      if (b[2] === 1) { D.glow(g, x, y, 50, 'rgba(255,214,80,.35)'); D.text(g, '3', x, y + 2, 18, '#7a4a00'); }
      if (b[2] === 2) emoji(g, '💀', x, y, 22);
    });
    const n = R.pl.length;
    for (let i = 0; i < n; i++) { const p = R.pl[i] || {}, x = WW / 2 + (i - (n - 1) / 2) * Math.min(140, 560 / n); D.rr(g, x - 32, 570, 64, 24, 10, 'rgba(0,0,0,.35)', p.color, 2); emoji(g, ANIMAL_EMOJI[p.an] || '🙂', x - 16, 582, 16); D.text(g, String((d.pts || [])[i] || 0), x + 12, 583, 14, '#fff', null, `900 ${FONT_B}`); }
    void t;
  }
};

/* ------------------------------------------------------------------ ortak fizik: kütleli, esnek daire çarpışması */
// bodies: [{x,y,vx,vy,r,m}] — konumları ayırır, itki uygular; büyük çarpışmaları döndürür
function circleCollide(bodies, e = .85, minFx = 160) {
  const hits = [];
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) {
    const p = bodies[a], q = bodies[b]; if (!p || !q) continue;
    const dx = q.x - p.x, dy = q.y - p.y, R = p.r + q.r, dd = Math.hypot(dx, dy) || .01;
    if (dd >= R) continue;
    const nx = dx / dd, ny = dy / dd, im = 1 / p.m + 1 / q.m, ov = (R - dd) / im;
    p.x -= nx * ov / p.m; p.y -= ny * ov / p.m; q.x += nx * ov / q.m; q.y += ny * ov / q.m;
    const rv = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
    if (rv <= 0) continue;
    const j = (1 + e) * rv / im;
    p.vx -= j * nx / p.m; p.vy -= j * ny / p.m; q.vx += j * nx / q.m; q.vy += j * ny / q.m;
    if (rv > minFx) hits.push({ a, b, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, v: rv });
  }
  return hits;
}

/* ================================================================== 13. HEDEF ATIŞI (buz üstünde taş kaydırma) */
const HT_TX = 300, HT_TY = 170, HT_R = 17, HT_ROUNDS = 3, HT_AIM = 7000, HT_ROLL = 7000, HT_SHOW = 2200, HT_L = 70, HT_RR = 530;
const htPow = (d, now) => (Math.sin((now - d.ps) / 420) + 1) / 2;
function htScore(x, y) { const r = dist(x, y, HT_TX, HT_TY); return r < 30 ? 5 : r < 70 ? 3 : r < 115 ? 1 : 0; }
function htRound(d, H) {
  d.r++; d.ph = 'aim'; d.ps = H.now; d.until = H.now + HT_AIM; d.shot = Array(H.n).fill(0); d.bt = {};
  const n = H.n; d.lane = Array.from({ length: n }, (_, i) => r1(300 + (i - (n - 1) / 2) * Math.min(62, 420 / Math.max(1, n - 1 || 1))));
  d.aim = d.lane.map(() => -Math.PI / 2); H.dirty();
}
const hedef = {
  id: 'hedef', name: 'Hedef Atışı', icon: '🥌', color: '#7fd6ff', kind: 'phys', dur: 60, joy: true, btn: 'AT!', angIdx: -1,
  // kayan taşlar: aynı sıradaki taş aynı sahipteyse ara değer (yeni atılan/çarpışmayla sıçrayan taş gerçek yerinde gösterilir)
  lerp(o, A, B, u, X) { if (!Array.isArray(A.s) || !Array.isArray(B.s)) return; o.s = B.s.map((b, i) => { const a = A.s[i]; if (!a || a[2] !== b[2] || Math.hypot(b[0] - a[0], b[1] - a[1]) > X.J) return b; const r = b.slice(); r[0] = a[0] + (b[0] - a[0]) * u; r[1] = a[1] + (b[1] - a[1]) * u; r[3] = a[3] + (b[3] - a[3]) * Math.min(u, 1); return r; }); },
  desc: 'Buz pistinde taşını hedefe kaydır! Joystick ile nişan al, güç çubuğu doluyken AT! Taşlar birbirine çarpar, rakibin taşını hedeften uçurabilirsin. 3 atış; merkeze en yakın taşlar puan alır.',
  ctl: { touch: 'Sürükle: nişan · AT!: fırlat', key: 'Oklar/WASD: nişan · Boşluk: fırlat' },
  init(H) { return { s: [], r: 0, ph: 'aim', ps: 0, until: 0, shot: [], aim: [], lane: [], pts: Array(H.n).fill(0), last: Array(H.n).fill(0), bt: {}, over: 0 }; },
  start(d, H) { htRound(d, H); },
  tick(d, H, dt) {
    if (d.ph === 'aim') {
      for (let i = 0; i < H.n; i++) {
        if (d.shot[i]) continue;
        const inp = H.inp(i), m = Math.hypot(inp.x || 0, inp.y || 0);
        if (m > .3) d.aim[i] = clamp(Math.atan2(inp.y, inp.x), -Math.PI + .35, -.35);
        if (H.press(i) || H.now >= d.until) {
          const p = H.now >= d.until && !H.ai(i) ? .5 : htPow(d, H.now), sp = 380 + 420 * p;
          d.s.push({ x: d.lane[i], y: HT_RR, vx: Math.cos(d.aim[i]) * sp, vy: Math.sin(d.aim[i]) * sp, r: HT_R, m: 1, o: i, spin: 0 });
          d.shot[i] = 1; H.fx({ e: 'htshot', pi: i });
        }
      }
      if (d.shot.every(Boolean)) { d.ph = 'roll'; d.until = H.now + HT_ROLL; H.dirty(); }
    } else if (d.ph === 'roll') {
      const steps = Math.max(1, Math.ceil(dt / .012)), h = dt / steps;
      for (let k = 0; k < steps; k++) {
        d.s.forEach(b => { const f = Math.exp(-1.6 * h); b.vx *= f; b.vy *= f; b.x += b.vx * h; b.y += b.vy * h; b.spin += Math.hypot(b.vx, b.vy) * h * .03;
          if (b.x < HT_L + b.r) { b.x = HT_L + b.r; b.vx = Math.abs(b.vx) * .6; } if (b.x > WW - HT_L - b.r) { b.x = WW - HT_L - b.r; b.vx = -Math.abs(b.vx) * .6; } });
        circleCollide(d.s, .9, 120).forEach(hh => H.fx({ e: 'bonk', x: r1(hh.x), y: r1(hh.y) }));
        d.s = d.s.filter(b => { if (b.y < 18 || b.y > 600) { H.fx({ e: 'htout', x: r1(b.x), y: r1(Math.max(20, b.y)) }); return false; } return true; });
      }
      const moving = d.s.some(b => Math.hypot(b.vx, b.vy) > 6);
      if (!moving || H.now >= d.until) {
        d.s.forEach(b => { b.vx = b.vy = 0; });
        const add = Array(H.n).fill(0); d.s.forEach(b => { add[b.o] += htScore(b.x, b.y); });
        d.last = add; d.ph = 'show'; d.until = H.now + HT_SHOW; H.dirty();
      }
    } else if (d.ph === 'show' && H.now >= d.until) {
      d.last.forEach((v, i) => { d.pts[i] += v; });
      if (d.r >= HT_ROUNDS) { d.over = 1; return; }
      htRound(d, H);
    }
  },
  bot(d, pi, H) {
    if (d.ph !== 'aim' || d.shot[pi]) return null;
    const b = d.bt[pi] || (d.bt[pi] = { ang: Math.atan2(HT_TY + rnd(-25, 25) - HT_RR, HT_TX + rnd(-30, 30) - d.lane[pi]), want: rnd(.42, .6), wait: H.now + rnd(1500, 4500) });
    const o = { x: Math.cos(b.ang), y: Math.sin(b.ang) };
    if (H.now > b.wait && Math.abs(htPow(d, H.now) - b.want) < .05) o.press = true;
    return o;
  },
  done(d) { return !!d.over; },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} puan`) }; },
  snap(d, H) { return { s: d.s.map(b => [r1(b.x), r1(b.y), b.o, +b.spin.toFixed(2)]), r: d.r, ph: d.ph, ps: d.ps, until: d.until, shot: d.shot.slice(), aim: d.aim.map(a => +a.toFixed(2)), lane: d.lane.slice(), pts: d.pts.slice(), last: d.last.slice(), now: H.now }; },
  btnReady(R) { return R.d.ph === 'aim' && !(R.d.shot || [])[R.me]; },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now;
    g.drawImage(scene('hedef'), 0, 0);
    const ice = g.createLinearGradient(0, 0, 0, WH); ice.addColorStop(0, '#e9f8ff'); ice.addColorStop(1, '#c7e9fb'); g.fillStyle = ice; g.fillRect(HT_L, 0, WW - 2 * HT_L, WH); MAT.over(g, [HT_L, 0, WW - 2 * HT_L, WH, 0], 'ice', .4, { bevel: 0 });
    g.strokeStyle = 'rgba(120,170,210,.25)'; g.lineWidth = 1; for (let i = 0; i < 18; i++) { const x = HT_L + (i * 97) % (WW - 2 * HT_L), y = (i * 151) % WH; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30, y + 8); g.stroke(); }
    [[115, '#5aa2ff'], [70, '#ffffff'], [30, '#ff3b5c']].forEach(([r, c]) => D.circle(g, HT_TX, HT_TY, r, c, 'rgba(0,0,0,.12)', 2));
    D.circle(g, HT_TX, HT_TY, 8, '#ffffff'); ['1', '3', '5'].forEach((s2, k) => D.text(g, s2, HT_TX + [92, 50, 0][k], HT_TY - [0, 0, 0][k] + (k === 2 ? 0 : 0), 14, '#1b4a7a', null, `900 ${FONT_B}`));
    g.strokeStyle = '#ff3b5c'; g.lineWidth = 3; g.beginPath(); g.moveTo(HT_L, HT_RR - 30); g.lineTo(WW - HT_L, HT_RR - 30); g.stroke();
    D.rr(g, HT_L - 8, 0, 8, WH, 3, '#8a5a2a'); D.rr(g, WW - HT_L, 0, 8, WH, 3, '#8a5a2a');
    // taşlar
    if (!R.v3) (d.s || []).forEach(([x, y, o, sp]) => { const p = R.pl[o] || {}; D.shadow(g, x + 2, y + 5, HT_R + 2, 7, .3); D.circle(g, x, y, HT_R, '#8a8f9e', '#3a3f4e', 2.5); D.circle(g, x, y, HT_R - 5, p.color || '#fff', shade(p.color || '#fff', -.4), 2); g.save(); g.translate(x, y); g.rotate(sp); D.rr(g, -9, -3, 18, 6, 3, '#2a2d38'); g.restore(); });
    // nişan
    if (d.ph === 'aim') (d.lane || []).forEach((lx, i) => {
      const p = R.pl[i] || {}, a = d.aim[i], shot = d.shot[i];
      if (!shot) {
        drawPawn(g, pawnOf(R, i, lx, HT_RR + 34, { s: .7, h: -Math.PI / 2, label: null }));
        if (!R.v3) { D.circle(g, lx, HT_RR, HT_R, '#8a8f9e', '#3a3f4e', 2.5); D.circle(g, lx, HT_RR, HT_R - 5, p.color, null); }
        if (i === R.me) {
          const pw = htPow(d, now), L = 60 + pw * 110;
          g.save(); g.setLineDash([8, 8]); g.strokeStyle = 'rgba(255,59,92,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(lx, HT_RR); g.lineTo(lx + Math.cos(a) * L, HT_RR + Math.sin(a) * L); g.stroke(); g.restore();
          D.rr(g, lx + 30, HT_RR - 60, 12, 70, 6, 'rgba(0,0,0,.25)'); D.rr(g, lx + 30, HT_RR + 10 - 70 * pw, 12, 70 * pw, 6, pw > .75 ? '#ff3b5c' : pw > .4 ? '#ffb627' : '#2bd96b');
        } else { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, HT_RR); g.lineTo(lx + Math.cos(a) * 50, HT_RR + Math.sin(a) * 50); g.stroke(); }
      }
    });
    D.text(g, `ATIŞ ${Math.max(1, d.r || 1)}/${HT_ROUNDS}`, 300, 24, 16, '#1b4a7a', null, `900 ${FONT_B}`);
    if (d.ph === 'show') { const n = R.pl.length; R.pl.forEach((p, i) => { const v = (d.last || [])[i] || 0, x = 300 + (i - (n - 1) / 2) * Math.min(110, 520 / n); D.rr(g, x - 44, 300, 88, 34, 12, 'rgba(10,20,40,.75)', p.color, 2); D.text(g, `+${v}`, x, 317, 18, v ? '#ffe14a' : '#aaa', null, `900 ${FONT_B}`); }); }
    void t;
  }
};

/* ================================================================== 14. TEPEGÖZDEN KAÇIŞ */
// Kanyonun kuzey kenarındaki dev Tepegöz, tek gözünden ışın ve ateş atar. Kayaların arkası ışından korur.
const TG_LOX = 34, TG_HIX = 566, TG_LOY = 150, TG_HIY = 566, TG_SPD = 245, TG_EYE = [300, 62], TG_HP = 3, TG_INV = 1300;
const TG_ROCKS = [[165, 330, 32], [438, 300, 34], [300, 468, 30]];
const tgPush = (x, y, r = 16) => { for (const [rx, ry, rr] of TG_ROCKS) { const dd = dist(x, y, rx, ry), m = rr + r; if (dd < m) { const [nx, ny] = norm(x - rx, y - ry); x = rx + nx * m; y = ry + ny * m; } } return [clamp(x, TG_LOX, TG_HIX), clamp(y, TG_LOY, TG_HIY)]; };
// gözden hedefe ışın: ilk kayaya çarpınca biter
function tgBeam(tx, ty) {
  const [ex, ey] = TG_EYE, [dx, dy] = norm(tx - ex, ty - ey); let L = 900;
  for (const [rx, ry, rr] of TG_ROCKS) { const fx = ex - rx, fy = ey - ry, b = fx * dx + fy * dy, c = fx * fx + fy * fy - rr * rr, disc = b * b - c; if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < L) L = t; } }
  return [ex, ey, ex + dx * L, ey + dy * L];
}
const segDist = (px, py, x1, y1, x2, y2) => { const vx = x2 - x1, vy = y2 - y1, l2 = vx * vx + vy * vy || 1, t = clamp(((px - x1) * vx + (py - y1) * vy) / l2, 0, 1); return dist(px, py, x1 + vx * t, y1 + vy * t); };
const tepe = {
  id: 'tepe', name: 'Tepegözden Kaçış', icon: '👁️', color: '#ff5a3c', kind: 'own', dur: 45, joy: true, ws: 1.35, btn: 'KAÇ!', btnReady: R => { const L = R.local || {}; return !(L.tgcd > R.now); },
  desc: 'Kanyonun kenarındaki dev Tepegöz uyandı! Tek gözünden ışın, ateş topu ve ateş yağmuru atıyor. Kırmızı nişan çizgisinden ve çemberlerden kaç, kayaların arkasına saklan — ışın kayadan geçemez. KAÇ! ile atıl. 3 canın var; son kalan ya da en uzun dayanan kazanır.',
  ctl: { touch: 'Sürükle: koş · KAÇ!: atıl', key: 'WASD/oklar: koş · Boşluk: atıl' },
  init(H) { const n = H.n; return { p: Array.from({ length: n }, (_, i) => [r1(140 + (n > 1 ? i / (n - 1) : .5) * 320), 520, -Math.PI / 2]), pt: [], hp: Array(n).fill(TG_HP), inv: Array(n).fill(0), dead: Array(n).fill(0), order: [], at: [], idn: 0, next: 0, look: [300, 360], bt: {} }; },
  start(d, H) { d.next = H.now + 2600; d.ts = H.now; },
  pos(d, pi, a, H) { if (d.dead[pi]) return; const x = +a.x, y = +a.y; if (!Number.isFinite(x)) return; ownPos(d, pi, x, y, H, TG_SPD * 2.2, 0, 600); const q = d.p[pi], [px, py] = tgPush(q[0], q[1]); q[0] = px; q[1] = py; },
  move(o, inp, dt, R) {
    if (R && R.d.dead && R.d.dead[R.me]) { o.mv = 0; return; }
    const L = R ? R.local : {}, dash = L && L.tgd > R.now, spd = dash ? TG_SPD * 2.3 : TG_SPD;
    if (dash && L.tgdir) { o.vx = L.tgdir[0] * spd; o.vy = L.tgdir[1] * spd; o.x += o.vx * dt; o.y += o.vy * dt; o.mv = 1; }
    else steer(o, inp.x, inp.y, spd, dt, 0, 600);
    const [x, y] = tgPush(o.x, o.y); o.x = x; o.y = y;
  },
  press(R) { const L = R.local, o = R.own; if (!o || R.phase !== 'play' || (L.tgcd > R.now) || (R.d.dead && R.d.dead[R.me])) return; const vx = o.vx || 0, vy = o.vy || 0, m = Math.hypot(vx, vy); L.tgdir = m > 20 ? [vx / m, vy / m] : [Math.cos(o.h || 0), Math.sin(o.h || 0)]; L.tgd = R.now + 230; L.tgcd = R.now + 1600; R.sfx('tick'); },
  tick(d, H) {
    const alive = d.p.map((q, i) => i).filter(i => !d.dead[i]);
    // yeni saldırı
    if (H.now >= d.next && alive.length && H.left > 1500) {
      const el = H.el, r = Math.random(), tgt = d.p[pickR(alive)], lead = (k) => [clamp(tgt[0] + (Math.random() - .5) * k, TG_LOX, TG_HIX), clamp(tgt[1] + (Math.random() - .5) * k, TG_LOY, TG_HIY)];
      const add = o => d.at.push(Object.assign({ id: ++d.idn }, o));
      if (el > .55 && r < .2) { const side = Math.random() < .5 ? 0 : 1; add({ k: 'sw', side, t0: H.now + 1150, t1: H.now + 1750 }); d.look = [side ? 450 : 150, 360]; }
      else if (el > .3 && r < .45) { for (let k = 0; k < 5; k++) { const x = rndi(60, 540), y = rndi(180, 550); add({ k: 'bo', x, y, t0: H.now + 900 + k * 200, t1: H.now + 1000 + k * 200 }); } d.look = [300, 380]; }
      else if (r < .78) { const [x, y] = lead(40); const B = tgBeam(x, y); add({ k: 'be', x, y, b: B.map(r1), t0: H.now + 950 - el * 250, t1: H.now + 1350 - el * 250 }); d.look = [x, y]; if (el > .6 && alive.length > 1 && Math.random() < .5) { const t2 = d.p[pickR(alive)], B2 = tgBeam(t2[0], t2[1]); add({ k: 'be', x: t2[0], y: t2[1], b: B2.map(r1), t0: H.now + 1250, t1: H.now + 1650 }); } }
      else { const [x, y] = lead(70); add({ k: 'bo', x, y, t0: H.now + 950, t1: H.now + 1050 }); d.look = [x, y]; }
      d.next = H.now + (1500 - 760 * el) * (alive.length <= 2 ? .85 : 1);
    }
    // isabetler
    d.at.forEach(a => {
      if (H.now < a.t0 || a.done) return;
      d.p.forEach((q, i) => {
        if (d.dead[i] || H.now < d.inv[i]) return;
        let hit = false;
        if (a.k === 'be') hit = segDist(q[0], q[1], ...a.b) < 26;
        else if (a.k === 'bo') hit = dist(q[0], q[1], a.x, a.y) < 58;
        else if (a.k === 'sw') hit = a.side ? q[0] >= 300 : q[0] < 300;
        if (!hit) return;
        d.hp[i]--; d.inv[i] = H.now + TG_INV; H.fx({ e: 'tghit', pi: i, x: r1(q[0]), y: r1(q[1]) });
        if (d.hp[i] <= 0) { d.dead[i] = H.now; d.order.push(i); H.emit({ t: 'mg', e: 'fall', pi: i, x: r1(q[0]), y: r1(q[1]) }, `👁️ ${H.name(i)} Tepegöz'e yakalandı!`); }
      });
      if (a.k === 'bo' && !a.fx) { a.fx = 1; H.fx({ e: 'tgboom', x: a.x, y: a.y }); }
      if (H.now >= a.t1) a.done = 1;
    });
    d.at = d.at.filter(a => H.now < a.t1 + 400);
  },
  bot(d, pi, H) {
    const q = d.p[pi]; if (d.dead[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { wx: rndi(90, 510), wy: rndi(240, 520), re: 0, skill: rnd(.6, 1) });
    let vx = 0, vy = 0, danger = 0;
    d.at.forEach(a => { if (a.done || a.t0 - H.now > 1100 * b.skill + 200) return;
      if (a.k === 'be') { const dd = segDist(q[0], q[1], ...a.b); if (dd < 60) { danger++; const [x1, y1, x2, y2] = a.b, [lx, ly] = norm(x2 - x1, y2 - y1); let nx = -ly, ny = lx; if ((q[0] - x1) * nx + (q[1] - y1) * ny < 0) { nx = -nx; ny = -ny; } vx += nx * 2; vy += ny * 2; } }
      else if (a.k === 'bo') { const dd = dist(q[0], q[1], a.x, a.y); if (dd < 90) { danger++; const [nx, ny] = norm(q[0] - a.x, q[1] - a.y); vx += nx * 2; vy += ny * 2; } }
      else if (a.k === 'sw') { const inside = a.side ? q[0] >= 290 : q[0] < 310; if (inside) { danger++; vx += a.side ? -2 : 2; } } });
    if (!danger) {
      if (H.now > b.re) { // ara sıra bir kayanın gölgesine (gözün karşı tarafına) yerleş
        if (Math.random() < .55) { const [rx, ry, rr] = pickR(TG_ROCKS), [nx, ny] = norm(rx - TG_EYE[0], ry - TG_EYE[1]); b.wx = rx + nx * (rr + 30); b.wy = ry + ny * (rr + 30); } else { b.wx = rndi(80, 520); b.wy = rndi(260, 540); }
        b.re = H.now + rndi(1500, 3000); }
      const [nx, ny] = norm(b.wx - q[0], b.wy - q[1]); if (dist(b.wx, b.wy, q[0], q[1]) > 12) { vx = nx * .7; vy = ny * .7; }
    }
    d.p.forEach((o, j) => { if (j !== pi && !d.dead[j] && dist(o[0], o[1], q[0], q[1]) < 50) { const [ax, ay] = norm(q[0] - o[0], q[1] - o[1]); vx += ax * .4; vy += ay * .4; } });
    const [wx, wy] = wallsAway(q[0], q[1], TG_LOX, TG_HIX, 50); vx += wx * .5; vy += wy * .5 + (q[1] < TG_LOY + 40 ? 1 : 0);
    const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m; }
    return { x: vx, y: vy };
  },
  done(d, H) { const al = d.dead.filter(v => !v).length; return H.n > 1 ? al <= 1 : al === 0; },
  score(d) { const ts = d.ts || 0, pts = d.dead.map((t, i) => t ? (t - ts) / 1000 : 1000 + d.hp[i] * 10); return { pts, lab: d.dead.map((t, i) => t ? `${Math.max(0, Math.round((t - ts) / 100) / 10)} sn dayandı` : `Kaçtı! ${'❤️'.repeat(d.hp[i])}`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1])]), hp: d.hp.slice(), dead: d.dead.map(v => (v ? 1 : 0)), inv: d.inv.map(v => Math.max(0, r1(v - H.now))), at: d.at.map(a => [a.id, a.k, a.t0, a.t1, a.x || 0, a.y || 0, a.side || 0, a.b || 0]), look: d.look.map(r1) }; },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now, AT = d.at || [];
    g.drawImage(scene('tepe'), 0, 0);
    // saldırı uyarıları (zemin): nişan çizgisi, hedef çemberleri, yarı alan
    AT.forEach(([id, k, t0, t1, x, y, side, B]) => {
      const pre = now < t0, u = clamp(1 - (t0 - now) / 1000, 0, 1), act = now >= t0 && now < t1;
      if (k === 'be' && B) { const [x1, y1, x2, y2] = B; g.save(); g.lineCap = 'round';
        if (pre) { g.globalAlpha = .35 + .5 * u; g.strokeStyle = '#ff2d2d'; g.lineWidth = 2 + u * 3; g.setLineDash([10, 8]); g.lineDashOffset = -t / 20; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); g.globalAlpha = .12 + .15 * u; g.lineWidth = 52; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); D.circle(g, x2, y2, 10 + u * 8, 'rgba(255,60,40,.5)'); }
        else if (act && R.v3) { }
        else if (act) { g.strokeStyle = 'rgba(255,90,20,.45)'; g.lineWidth = 64; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = '#ff7a1f'; g.lineWidth = 30; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = '#fff3b0'; g.lineWidth = 11; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); D.glow(g, x2, y2, 44, 'rgba(255,200,80,.8)'); }
        else if (!R.v3) { g.globalAlpha = clamp(1 - (now - t1) / 400, 0, 1) * .5; g.strokeStyle = '#2a1408'; g.lineWidth = 20; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
        g.restore(); }
      if (k === 'bo') { if (pre) { g.save(); g.globalAlpha = .4 + .4 * u; D.circle(g, x, y, 58, 'rgba(255,60,30,.18)', '#ff3b2d', 3); D.circle(g, x, y, 58 * (1 - u * .85), null, '#ffd23a', 2.5); g.restore(); }
        else if (now < t1 + 400) { const k2 = (now - t0) / 500; g.save(); g.globalAlpha = clamp(1 - k2, 0, 1); D.glow(g, x, y, 70 + k2 * 30, 'rgba(255,140,30,.85)'); D.circle(g, x, y, 40 + k2 * 30, null, '#fff3b0', 4); g.restore(); D.ell(g, x, y + 3, 36, 26, 'rgba(30,14,6,.35)'); } }
      if (k === 'sw') { const x0 = side ? 300 : 0; g.save(); if (pre) { g.globalAlpha = .12 + .2 * u * (Math.sin(t / 60) * .5 + .5); g.fillStyle = '#ff2d2d'; g.fillRect(x0, TG_LOY - 20, 300, WH); g.globalAlpha = .8; g.strokeStyle = '#ff2d2d'; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.moveTo(300, TG_LOY - 20); g.lineTo(300, WH); g.stroke(); } else if (now < t1) { g.globalAlpha = .55; const gr = g.createLinearGradient(0, TG_LOY, 0, WH); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(1, '#ff5a1f'); g.fillStyle = gr; g.fillRect(x0, TG_LOY - 20, 300, WH); } g.restore(); }
    });
    // kayalar (ayakta)
    if (!R.v3) TG_ROCKS.forEach(([x, y, r]) => standUp(g, x, y, g2 => { D.shadow(g2, x + 8, y + 8, r * 1.1, r * .4, .4); const gr = g2.createLinearGradient(x - r, y - r * 2, x + r, y); gr.addColorStop(0, '#c89a7a'); gr.addColorStop(.6, '#8a5a44'); gr.addColorStop(1, '#4a2a22'); g2.fillStyle = gr; g2.beginPath(); g2.moveTo(x - r * 1.05, y + 4); g2.lineTo(x - r * .9, y - r * 1.2); g2.lineTo(x - r * .2, y - r * 1.9); g2.lineTo(x + r * .7, y - r * 1.5); g2.lineTo(x + r * 1.05, y - r * .3); g2.lineTo(x + r * .9, y + 6); g2.closePath(); g2.fill(); g2.fillStyle = 'rgba(255,230,200,.18)'; g2.beginPath(); g2.moveTo(x - r * .9, y - r * 1.2); g2.lineTo(x - r * .2, y - r * 1.9); g2.lineTo(x - r * .1, y - r * .6); g2.closePath(); g2.fill(); }));
    // 2B/2.5B Tepegöz (3B'de gerçek model çizilir)
    if (!R.v3) tgDraw2D(g, d, t, now);
    // ateş topları (havada, gözden hedefe yay)
    if (!R.v3) AT.forEach(([id, k, t0, t1, x, y]) => { if (k !== 'bo' || now >= t0) return; const tt = 1 - clamp((t0 - now) / 700, 0, 1); if (tt <= 0) return; const px = TG_EYE[0] + (x - TG_EYE[0]) * tt, py = TG_EYE[1] + (y - TG_EYE[1]) * tt - Math.sin(tt * Math.PI) * 120; D.glow(g, px, py, 30, 'rgba(255,140,30,.8)'); D.circle(g, px, py, 11, '#ffd23a', '#ff5a1f', 3); });
    // oyuncular + kalpler
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const dead = d.dead && d.dead[i], inv = d.inv && d.inv[i] > 0, hp = d.hp ? d.hp[i] : TG_HP;
      g.save(); if (dead) g.globalAlpha = .35; else if (inv && Math.floor(t / 90) % 2) g.globalAlpha = .45;
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], mood: dead ? 'dizzy' : inv ? 'sad' : null, bob: q[3] ? Math.abs(Math.sin(t / 80 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null }));
      g.restore();
      if (!dead) standUp(g, q[0], q[1], g2 => { for (let k = 0; k < TG_HP; k++) emoji(g2, k < hp ? '❤️' : '🖤', q[0] - 14 + k * 14, q[1] - 64, 11); });
    });
  }
};
function tgDraw2D(g, d, t, now) {
  const [lx, ly] = d.look || [300, 360], AT = d.at || [], charging = AT.some(a => now < a[2] && a[2] - now < 900), firing = AT.some(a => now >= a[2] && now < a[3]);
  const ex = TG_EYE[0], ey = TG_EYE[1];
  g.save();
  // omuzlar ve gövde (uçurumun arkasından)
  const sk = g.createLinearGradient(0, -40, 0, 140); sk.addColorStop(0, '#9ab06a'); sk.addColorStop(1, '#5a6e3a');
  g.fillStyle = sk; g.beginPath(); g.ellipse(300, 150, 230, 90, 0, Math.PI, TAU); g.fill();
  // eller kenarda
  [[110, 138], [490, 138]].forEach(([x, y]) => { D.ell(g, x, y + 6, 46, 18, 'rgba(0,0,0,.3)'); D.ell(g, x, y, 44, 22, '#8aa060', '#3a4a22', 3); for (let k = 0; k < 4; k++) D.ell(g, x - 30 + k * 20, y + 12, 9, 12, '#9ab06a', '#3a4a22', 2); });
  // kafa
  const hg = g.createRadialGradient(270, 20, 20, 300, 60, 120); hg.addColorStop(0, '#b8cc86'); hg.addColorStop(1, '#6a8040'); D.ell(g, 300, 66, 112, 84, hg, '#3a4a22', 4);
  g.fillStyle = '#e8dcc0'; g.beginPath(); g.moveTo(258, 0); g.lineTo(272, -42); g.lineTo(284, 4); g.fill(); g.beginPath(); g.moveTo(316, 4); g.lineTo(330, -42); g.lineTo(342, 0); g.fill();
  // tek dev göz
  D.ell(g, ex, ey, 52, 42, '#fbf6ea', '#3a4a22', 4); g.strokeStyle = 'rgba(200,40,40,.35)'; g.lineWidth = 1.5; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.beginPath(); g.moveTo(ex + Math.cos(a) * 50, ey + Math.sin(a) * 38); g.quadraticCurveTo(ex + Math.cos(a + .3) * 34, ey + Math.sin(a + .3) * 26, ex + Math.cos(a) * 28, ey + Math.sin(a) * 22); g.stroke(); }
  const [nx, ny] = norm(lx - ex, ly - ey), ix = ex + nx * 18, iy = ey + ny * 14;
  D.circle(g, ix, iy, 22, charging || firing ? '#ff3b1f' : '#c8501a', '#5a1a08', 3); D.circle(g, ix, iy, 10, '#100404'); D.circle(g, ix - 6, iy - 7, 5, 'rgba(255,255,255,.85)');
  if (charging || firing) D.glow(g, ix, iy, firing ? 80 : 50 + Math.sin(t / 50) * 10, 'rgba(255,80,30,.7)');
  g.fillStyle = '#4a5a2a'; g.beginPath(); g.moveTo(240, 18); g.quadraticCurveTo(300, charging ? 34 : 8, 360, 18); g.lineTo(360, 26); g.quadraticCurveTo(300, charging ? 42 : 18, 240, 26); g.fill();
  D.ell(g, 300, 128, 46, charging ? 16 : 9, '#3a1a10'); for (let k = 0; k < 5; k++) { g.fillStyle = '#f4ecd8'; g.fillRect(270 + k * 13, 120, 9, 8); }
  g.restore();
}

/* ================================================================== 15. SU BALONU SAVAŞI */
// Savaş alanı: siperler (alçak kum torbası: üstünden lob atılır), bunker/sandık (yüksek: geçilmez), su depoları (cephane doldurur).
// Balon yay çizer ve baktığın yöndeki rakibin üstüne düşer (otomatik menzil); yolda alçaktayken çarptığını da ıslatır.
const SB_SPD = 200, SB_LO = 22, SB_HI = 578, SB_PV = 430, SB_LIFE = 820, SB_CD = 380, SB_WET = 1150, SB_AMMO = 4, SB_HMAX = 46, SB_SPLASH = 54, SB_PR = 17;
const SB_COVER = [[262, 262, 76, 76, 1], [120, 112, 96, 16, 0], [384, 112, 96, 16, 0], [120, 472, 96, 16, 0], [384, 472, 96, 16, 0], [92, 262, 24, 76, 1], [484, 262, 24, 76, 1], [246, 186, 108, 14, 0], [246, 400, 108, 14, 0], [186, 236, 14, 52, 0], [400, 312, 14, 52, 0]];
const SB_TANK = [[300, 44], [300, 556], [44, 300], [556, 300]];
const sbZ = (u, hm = SB_HMAX) => 4 * hm * u * (1 - u);
const SB_R0 = SB_PV * SB_LIFE / 1000;
// otomatik menzil: baktığın yöndeki (±24°) en uygun rakibin üstüne düşer; yoksa tam menzil
function sbRange(P, me, h, skip) { let best = SB_R0, bs = 1e9; P.forEach((q, j) => { if (j === me || !q || (skip && skip(j))) return; const dx = q[0] - P[me][0], dy = q[1] - P[me][1], dd = Math.hypot(dx, dy); if (dd < 50 || dd > SB_R0 + 30) return; const da = Math.abs(wrapA(Math.atan2(dy, dx) - h)); if (da > .42) return; const sc = da * 300 + dd * .2; if (sc < bs) { bs = sc; best = dd; } }); return Math.min(best, SB_R0); }
const sbBlock = (x, y, r = 0) => SB_COVER.find(([wx, wy, ww, wh]) => x > wx - r && x < wx + ww + r && y > wy - r && y < wy + wh + r);
const sukavgasi = {
  id: 'su', name: 'Su Balonu Savaşı', icon: '💦', color: '#4fc3ff', kind: 'own', dur: 45, joy: true, btn: 'AT!', ws: 1.45,
  // uçan balonlar: kendi hızlarıyla (aynı hız ana cihazda da kullanılıyor), gösterilen ana göre konumlanır
  lerp(o, A, B, u, X) { if (!Array.isArray(B.pr) || B.at == null || A.at == null) return; const dt = (u - 1) * (B.at - A.at) / 1000; o.pr = B.pr.map(b => { const r = b.slice(); r[0] = b[0] + b[4] * dt; r[1] = b[1] + b[5] * dt; return r; }); },
  desc: 'Su balonu cephesi! Balon yay çizerek uçar ve baktığın yöndeki rakibin üstüne düşüp çevresini ıslatır — çember kırmızıya dönünce hedefe kilitlisin; doğrudan isabet 2, sıçrama 1 puan. Kum torbası siperlerin üstünden lob atabilirsin, bunker ve sandıklar ise korur. 4 balonun var; su depolarının yanında durarak doldur. Islanan kayarak savrulur.',
  ctl: { touch: 'Sürükle: koş · AT!: fırlat', key: 'WASD/oklar: koş · Boşluk: fırlat' },
  init(H) { return { p: startRing(H.n, 205).map(([x, y]) => [x, y, Math.atan2(300 - y, 300 - x)]), pt: [], pr: [], pn: 0, cd: Array(H.n).fill(0), wet: Array(H.n).fill(0), am: Array(H.n).fill(SB_AMMO), rf: Array(H.n).fill(0), kb: Array(H.n).fill(null), pts: Array(H.n).fill(0), bt: {}, walls: SB_COVER }; },
  pos(d, pi, a, H) { if (H.now >= d.wet[pi]) { ownPos(d, pi, +a.x, +a.y, H, SB_SPD, SB_LO, SB_HI); const q = d.p[pi]; if (sbBlock(q[0], q[1], 14)) { /* duvar içi: kabul etme */ } } if (Number.isFinite(+a.h)) d.p[pi][2] = +a.h; },
  move(o, inp, dt, R) {
    if (R && R.d.wet && R.d.wet[R.me] > 0) { const q = (R.d.p || [])[R.me]; if (q) { o.x += (q[0] - o.x) * .3; o.y += (q[1] - o.y) * .3; } o.mv = 0; return; }
    const ox = o.x, oy = o.y; steer(o, inp.x, inp.y, SB_SPD, dt, SB_LO, SB_HI);
    if (sbBlock(o.x, o.y, 14)) { if (!sbBlock(o.x, oy, 14)) o.y = oy; else if (!sbBlock(ox, o.y, 14)) o.x = ox; else { o.x = ox; o.y = oy; } }
  },
  act(d, pi, a, H) {
    if (a.k !== 't' || H.now < d.cd[pi] || H.now < d.wet[pi] || d.am[pi] <= 0) return;
    const q = d.p[pi], h = Number.isFinite(+a.h) ? +a.h : q[2];
    d.cd[pi] = H.now + SB_CD; d.am[pi]--; q[2] = h;
    const Lr = sbRange(d.p, pi, h, j => H.now < d.wet[j]);
    d.pr.push({ id: ++d.pn, o: pi, x: q[0] + Math.cos(h) * 20, y: q[1] + Math.sin(h) * 20, vx: Math.cos(h) * SB_PV, vy: Math.sin(h) * SB_PV, t: H.now, z: 8, life: Math.max(160, (Lr - 20) / SB_PV * 1000), hm: 16 + 30 * Lr / SB_R0 });
    H.fx({ e: 'sbthrow', pi });
  },
  tick(d, H, dt) {
    const wetHit = (j, by, x, y, vx, vy, splash) => { if (j === by || H.now < d.wet[j]) return false; d.wet[j] = H.now + SB_WET; d.pts[by] += splash ? 1 : 2; const [nx, ny] = norm(vx, vy); d.kb[j] = { t: H.now, x0: d.p[j][0], y0: d.p[j][1], dx: nx * 70, dy: ny * 70 }; H.fx({ e: 'sbhit', pi: j, by, x: r1(x), y: r1(y), sp: splash ? 1 : 0 }); return true; };
    for (let k = d.pr.length - 1; k >= 0; k--) {
      const b = d.pr[k], u = (H.now - b.t) / (b.life || SB_LIFE); b.x += b.vx * dt; b.y += b.vy * dt; b.z = sbZ(clamp(u, 0, 1), b.hm) + 8 * (1 - u);
      let end = u >= 1 || b.x < 6 || b.x > 594 || b.y < 6 || b.y > 594, direct = false;
      const w = !end && sbBlock(b.x, b.y); if (w && (w[4] || b.z < 22)) end = true;
      if (!end && b.z < 34) for (let j = 0; j < H.n; j++) { if (j === b.o) continue; const q = d.p[j]; if (dist(q[0], q[1], b.x, b.y) < SB_PR + 8 && H.now >= d.wet[j]) { wetHit(j, b.o, b.x, b.y, b.vx, b.vy, false); direct = end = true; break; } }
      if (end) { let n = 0; if (!direct) for (let j = 0; j < H.n; j++) { const q = d.p[j]; if (dist(q[0], q[1], b.x, b.y) < SB_SPLASH && wetHit(j, b.o, b.x, b.y, q[0] - b.x || b.vx, q[1] - b.y || b.vy, true)) n++; } H.fx({ e: 'sbpop', x: r1(b.x), y: r1(b.y), big: direct || n ? 1 : 0 }); d.pr.splice(k, 1); }
    }
    d.p.forEach((q, j) => {
      const kb = d.kb[j]; if (kb) { const u = clamp((H.now - kb.t) / 520, 0, 1), e = 1 - Math.pow(1 - u, 3); let x = clamp(kb.x0 + kb.dx * e, SB_LO, SB_HI), y = clamp(kb.y0 + kb.dy * e, SB_LO, SB_HI); if (!sbBlock(x, y, 14)) { q[0] = x; q[1] = y; } d.pt[j] = H.now; if (u >= 1) d.kb[j] = null; }
      if (d.am[j] < SB_AMMO && SB_TANK.some(([tx, ty]) => dist(tx, ty, q[0], q[1]) < 52)) { if (H.now >= d.rf[j]) { d.am[j]++; d.rf[j] = H.now + 380; if (d.am[j] === SB_AMMO) H.fx({ e: 'sbfull', pi: j }); } } else d.rf[j] = Math.max(d.rf[j], H.now + 200);
    });
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (H.now < d.wet[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { strafe: Math.random() < .5 ? 1 : -1, sw: 0, skill: rnd(.6, 1) });
    if (H.now > b.sw) { b.strafe *= -1; b.sw = H.now + rnd(700, 1600); }
    const go = (tx, ty, k = 1) => { let [x, y] = norm(tx - me[0], ty - me[1]); const ax = me[0] + x * 24, ay = me[1] + y * 24; if (sbBlock(ax, ay, 16)) { const t2 = x; x = -y * b.strafe; y = t2 * b.strafe; } return { x: x * k, y: y * k }; };
    // gelen balon ya da düşeceği yer
    b.seen = b.seen || {}; for (const pr of d.pr) { if (pr.o === pi) continue; if (b.seen[pr.id] == null) b.seen[pr.id] = Math.random() < .45 * b.skill; if (!b.seen[pr.id]) continue; const left = Math.max(0, (pr.life || SB_LIFE) - (H.now - pr.t)) / 1000, lx = pr.x + pr.vx * left, ly = pr.y + pr.vy * left; if (dist(lx, ly, me[0], me[1]) < SB_SPLASH + 14 || dist(pr.x, pr.y, me[0], me[1]) < 60) { const [x, y] = norm(me[0] - lx || -pr.vy, me[1] - ly || pr.vx); return { x, y }; } }
    if (d.am[pi] === 0 || (d.am[pi] < 2 && Math.random() < .02)) { const tk = SB_TANK.reduce((a2, t2) => dist(t2[0], t2[1], me[0], me[1]) < dist(a2[0], a2[1], me[0], me[1]) ? t2 : a2); return dist(tk[0], tk[1], me[0], me[1]) > 34 ? go(tk[0], tk[1]) : { x: 0, y: 0 }; }
    let tgt = -1, bd = 1e9; d.p.forEach((q, j) => { if (j !== pi && H.now >= d.wet[j]) { const dd = dist(q[0], q[1], me[0], me[1]); if (dd < bd) { bd = dd; tgt = j; } } });
    if (tgt < 0) return { x: 0, y: 0 };
    const q = d.p[tgt], R0 = SB_PV * SB_LIFE / 1000;   // tam menzil = düşme noktası
    // ya çok yakından doğrudan, ya da tam menzilden lob
    const lp = b.lp && b.lp[tgt], vx = lp ? (q[0] - lp[0]) / Math.max(.05, (H.now - lp[2]) / 1000) : 0, vy = lp ? (q[1] - lp[1]) / Math.max(.05, (H.now - lp[2]) / 1000) : 0; b.lp = b.lp || {}; b.lp[tgt] = [q[0], q[1], H.now];
    const fly = bd / SB_PV * .85, ax = q[0] + vx * fly, ay = q[1] + vy * fly, ad = dist(ax, ay, me[0], me[1]);
    const ideal = 200, h = Math.atan2(ay - me[1], ax - me[0]); me[2] = h + rnd(-.08, .08) * (1.4 - b.skill);
    if (!d.ts0) d.ts0 = H.now;
    if (H.now - d.ts0 > 2200 && H.now >= d.cd[pi] && ad < R0 + 20 && ad > 40 && Math.random() < .35 * b.skill) sukavgasi.act(d, pi, { k: 't', h: me[2] }, H);
    const want = bd > ideal + 20 ? 1 : bd < ideal - 20 ? -1 : 0, [nx, ny] = norm(q[0] - me[0], q[1] - me[1]);
    const m = go(me[0] + (nx * want * .8 - ny * b.strafe * .6) * 40, me[1] + (ny * want * .8 + nx * b.strafe * .6) * 40, .85); return m;
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} puan`) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1]), +q[2].toFixed(2)]), pr: d.pr.map(b => [r1(b.x), r1(b.y), b.o, r1(b.z), r1(b.vx), r1(b.vy)]), wet: d.wet.map(v => Math.max(0, r1(v - H.now))), cd: d.cd.map(v => Math.max(0, r1(v - H.now))), am: d.am.slice(), pts: d.pts.slice(), walls: d.walls, at: H.now }; },
  press(R) { if (R.me < 0 || R.phase !== 'play' || !R.own) return; if (!((R.d.am || [])[R.me] > 0)) { R.toast('💧 Balonun bitti! Su deposuna git'); return; } R.send({ k: 't', h: +R.own.h.toFixed(2) }); },
  btnReady(R) { return !((R.d.cd || [])[R.me] > 0) && ((R.d.am || [])[R.me] > 0); },
  draw(g, R) {
    const d = R.d, t = R.t;
    g.drawImage(scene('su'), 0, 0);
    if (!R.v3) SB_COVER.forEach(([x, y, w, h, hi]) => { D.rr(g, x + 3, y + 7, w, h, 4, 'rgba(0,0,0,.3)'); if (hi) { D.rr(g, x, y, w, h, 4, '#6a6a5a', '#2a2a22', 2); MAT.over(g, [x, y, w, h, 4], 'stone', .6); } else { for (let k = 0; k < Math.max(w, h); k += 14) { const bx = w > h ? x + k : x, by = w > h ? y : y + k; D.rr(g, bx, by, w > h ? 14 : w, w > h ? h : 14, 5, '#c8b07a', '#6a5a34', 1.5); } } });
    // su depoları + dolum halkası
    SB_TANK.forEach(([x, y]) => { D.circle(g, x, y, 52, 'rgba(80,180,255,.08)', 'rgba(120,200,255,.45)', 2); if (!R.v3) { D.circle(g, x, y, 22, '#3a8ac8', '#14466e', 3); D.circle(g, x, y, 14, '#8fd4ff'); } });
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const wet = d.wet && d.wet[i] > 0, am = (d.am || [])[i];
      drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], mood: wet ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null, s: .9, rot: wet ? Math.sin(t / 60) * .3 : undefined }));
      if (wet) for (let k = 0; k < 5; k++) { const f = ((t / 400) + k / 5) % 1; D.ell(g, q[0] - 14 + k * 7, q[1] - 30 + f * 30, 2, 3.5, `rgba(90,180,255,${1 - f})`); }
      standUp(g, q[0], q[1], g2 => { for (let k = 0; k < SB_AMMO; k++) D.circle(g2, q[0] - 15 + k * 10, q[1] - 58, 4, k < am ? '#4fc3ff' : 'rgba(255,255,255,.25)', '#fff', 1); });
      // nişan: düşme noktası çemberi + yay
      if (i === R.me && q[2] != null && am > 0 && R.phase === 'play') { const Rr = sbRange(P, i, q[2], j => d.wet && d.wet[j] > 0), lock = Rr < SB_R0 - 1; let lx = q[0] + Math.cos(q[2]) * Rr, ly = q[1] + Math.sin(q[2]) * Rr; g.save(); g.globalAlpha = .6; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.setLineDash([5, 7]); g.beginPath(); g.moveTo(q[0] + Math.cos(q[2]) * 22, q[1] + Math.sin(q[2]) * 22); g.lineTo(lx, ly); g.stroke(); D.circle(g, lx, ly, SB_SPLASH, lock ? 'rgba(255,90,90,.16)' : 'rgba(79,195,255,.12)', lock ? '#ff6a6a' : '#bfe8ff', 2.5); if (lock) { g.setLineDash([]); D.circle(g, lx, ly, 10, null, '#ff6a6a', 2.5); } g.setLineDash([]); g.restore(); }
    });
    if (!R.v3) (d.pr || []).forEach(([x, y, o, z]) => { const p = R.pl[o] || {}; D.shadow(g, x, y + 4, 9 - z / 10, 4 - z / 20, .25); D.ell(g, x, y - z, 10, 11, p.color || '#4fc3ff', 0, shade(p.color || '#4fc3ff', -.4), 2); D.ell(g, x - 3, y - z - 4, 3, 4, 'rgba(255,255,255,.7)'); });
  }
};

/* ------------------------------------------------------------------ ortak: can kalpleri */
function hearts(g, x, y, n, max = 3, s = 1) { for (let k = 0; k < max; k++) emoji(g, k < n ? '❤️' : '🖤', x + (k - (max - 1) / 2) * 13 * s, y, 11 * s); }
const PL_R = 15;

/* ================================================================== 16. MERMİ YAĞMURU (Asit Adası — Pummel Party "Acidic Atoll" mantığı) */
/* Ada 11×11 kara bloğundan oluşur ve asit gölünün ortasındadır. Çevredeki kayalıklara dizilmiş toplar havan atışı yapar:
   gülle yay çizerek uçar, düşeceği yer kırmızı halkayla önceden görünür; düştüğü yerdeki bloklar çatlar ve aside çöker, yakındakiler savrulur.
   Kör nokta yok: hedefler 6×6 bölge döngüsünden seçilir (her bölge sırayla), zamanla oyunculara nişan oranı artar.
   Adaya patlayıcı variller düşer: üstünden geçince kaparsın, AT ile baktığın yöne fırlatırsın — patladığı yer çöker, rakipler savrulur.
   Elinde varil yokken düğme ATIL: kısa sıçrayış (tek boşluğun üstünden atlar). Aside düşen elenir; son kalan kazanır. */
const MR_N = 11, MR_TS = 48, MR_O = 36, MR_SPD = 230, MR_LO = 14, MR_HI = 586, MR_FALL = 900, MR_DASH = 260, MR_KB = 430;
const MR_MASK = Array.from({ length: MR_N * MR_N }, (_, k) => { const ix = k % MR_N, iy = Math.floor(k / MR_N), dd = Math.hypot(ix - 5, iy - 5); return dd <= 5.25 && !((ix + iy * 3) % 17 === 0 && dd > 4.6) ? 1 : 0; });
const mrK = (x, y) => { const ix = Math.floor((x - MR_O) / MR_TS), iy = Math.floor((y - MR_O) / MR_TS); return ix < 0 || iy < 0 || ix >= MR_N || iy >= MR_N ? -1 : iy * MR_N + ix; };
const mrC = k => [MR_O + (k % MR_N + .5) * MR_TS, MR_O + (Math.floor(k / MR_N) + .5) * MR_TS];
// kayalıklardaki toplar: adanın çevresinde 12 nokta (oyun düzlemi; 3B'de ada dışındaki kaya sütunlarında)
const MR_CN = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU + .26; return [300 + Math.cos(a) * 350, 300 + Math.sin(a) * 350]; });
const mrAir = (sh, now) => { const u = clamp((now - sh.t0) / (sh.t1 - sh.t0), 0, 1); return [sh.x0 + (sh.x1 - sh.x0) * u, sh.y0 + (sh.y1 - sh.y0) * u, Math.sin(u * Math.PI) * sh.hm + (1 - u) * (sh.z0 || 0), u]; };
const mrSafe = (d, x, y, now, pad = 0) => { const k = mrK(x, y); if (k < 0 || d.tl[k] !== '1') return 0; for (const s of d.sh) { const left = s.t1 - now; if (left < 1500 && dist(x, y, s.x1, s.y1) < s.rb + 22 + pad) return 0; } return 1; };
const mermi = {
  id: 'mermi', name: 'Mermi Yağmuru', icon: '☄️', color: '#7dff4a', kind: 'own', dur: 100, joy: true, btn: 'ATIL / AT',
  desc: 'Asit adası! Çevredeki kayalıklarda dizili toplar havan gibi gülle atar; güllenin düşeceği yer kırmızı halkayla önceden görünür, düştüğü bloklar çatlayıp aside çöker ve yakındakiler savrulur. Atışlar adanın her köşesine gelir ve giderek sıklaşır. Adaya düşen patlayıcı varilleri kap, AT ile rakiplerin ayağının altına fırlat! Elin boşken düğme ATIL: kısa sıçrayışla tek boşluğun üstünden atlarsın. Aside düşen elenir, son kalan kazanır.',
  ctl: { touch: 'Sürükle: koş · Düğme: varil varsa AT, yoksa ATIL', key: 'WASD/oklar: koş · Boşluk: at / atıl' },
  init(H) {
    const tl = MR_MASK.map(v => (v ? '1' : '0')).join('');
    return { p: startRing(H.n, 120).map(([x, y]) => [x, y, Math.atan2(300 - y, 300 - x)]), pt: [], tl, ct: {}, out: Array(H.n).fill(0), dash: Array(H.n).fill(0), air: Array(H.n).fill(0), kb: Array(H.n).fill(null), hold: Array(H.n).fill(0), hits: Array(H.n).fill(0), sh: [], sn: 0, br: [], bn: 0, next: 0, nextB: 0, cells: [], bt: {} };
  },
  start(d, H) { d.next = H.now + 1600; d.nextB = H.now + 900; d.t0 = H.now; },
  pos(d, pi, a, H) { if (d.out[pi] || d.kb[pi]) return; ownPos(d, pi, +a.x, +a.y, H, MR_SPD * 2.3, MR_LO, MR_HI); if (Number.isFinite(+a.h)) d.p[pi][2] = +a.h; },
  move(o, inp, dt, R) {
    const d = R && R.d; if (d && d.out && d.out[R.me]) { o.mv = 0; return; }
    if (d && d.kb && d.kb[R.me] > 0) { const q = (d.p || [])[R.me]; if (q) { o.x += (q[0] - o.x) * .35; o.y += (q[1] - o.y) * .35; } o.mv = 0; o.vx = o.vy = 0; return; }
    const boost = o.dashT && R && R.t != null && R.t < o.dashT ? 2.1 : 1;
    steer(o, inp.x, inp.y, MR_SPD * boost, dt, MR_LO, MR_HI);
  },
  // patlama: bloklar çatlar (sonra çöker), çevredekiler savrulur, eldeki varil düşer
  boom(d, H, x, y, rb, kr, kp, by, kind) {
    for (let k = 0; k < MR_N * MR_N; k++) { if (d.tl[k] !== '1') continue; const [cx, cy] = mrC(k); if (dist(cx, cy, x, y) < rb + 8) { d.tl = d.tl.slice(0, k) + '2' + d.tl.slice(k + 1); d.ct[k] = H.now + MR_FALL + rndi(0, 160); } }
    const hit = [];
    for (let j = 0; j < H.n; j++) { if (d.out[j]) continue; const q = d.p[j], dd = dist(q[0], q[1], x, y); if (dd > kr) continue;
      const [nx, ny] = dd > 1 ? [(q[0] - x) / dd, (q[1] - y) / dd] : norm(rnd(-1, 1), rnd(-1, 1)), f = kp * (1 - dd / kr * .55);
      d.kb[j] = { t: H.now, x0: q[0], y0: q[1], dx: nx * f, dy: ny * f }; hit.push(j); if (by >= 0 && by !== j) d.hits[by]++;
      if (d.hold[j]) { d.hold[j] = 0; d.br.push({ id: ++d.bn, x: clamp(q[0], MR_LO, MR_HI), y: clamp(q[1], MR_LO, MR_HI), at: H.now + 350 }); } }
    H.fx({ e: 'mrboom', x: r1(x), y: r1(y), k: kind, hit });
  },
  act(d, pi, a, H) {
    if (d.out[pi] || d.kb[pi]) return; const q = d.p[pi], h = Number.isFinite(+a.h) ? +a.h : q[2]; q[2] = h;
    if (a.k === 't' && d.hold[pi]) {
      // otomatik menzil: baktığın yöndeki (±26°) rakibin ayağının dibine; yoksa 190 px
      let L = 190, bs = 1e9; d.p.forEach((o, j) => { if (j === pi || d.out[j]) return; const dx = o[0] - q[0], dy = o[1] - q[1], dd = Math.hypot(dx, dy); if (dd < 60 || dd > 260) return; const da = Math.abs(wrapA(Math.atan2(dy, dx) - h)); if (da > .46) return; const sc = da * 300 + dd * .2; if (sc < bs) { bs = sc; L = dd; } });
      d.hold[pi] = 0; const x1 = clamp(q[0] + Math.cos(h) * L, 0, 600), y1 = clamp(q[1] + Math.sin(h) * L, 0, 600);
      d.sh.push({ id: ++d.sn, k: 'b', by: pi, x0: q[0], y0: q[1], z0: 46, x1, y1, t0: H.now, t1: H.now + 420 + L * 1.4, hm: 50 + L * .25, rb: 42, kr: 92, kp: 120 });
      H.fx({ e: 'mrthrow', pi });
    } else if (a.k === 'dash' && H.now >= d.dash[pi]) { d.dash[pi] = H.now + 1700; d.air[pi] = H.now + MR_DASH; H.fx({ e: 'mrdash', pi }); }
  },
  tick(d, H, dt) {
    const el = H.el, now = H.now, al = d.p.map((q, j) => j).filter(j => !d.out[j]);
    // 1) toplar: zorluk arttıkça aralık kısalır, salvolar büyür, gülleler hızlanır ve patlama alanı büyür
    if (now >= d.next && al.length) {
      const n = el > .7 ? rndi(2, 3) : el > .35 ? rndi(1, 2) : 1, used = new Set();
      for (let m = 0; m < n; m++) {
        let c = rndi(0, MR_CN.length - 1), g = 0; while (used.has(c) && g++ < 12) c = (c + 1) % MR_CN.length; used.add(c);
        let tx, ty;
        if (Math.random() < .22 + .38 * el) { const q = d.p[pickR(al)]; tx = q[0] + rnd(-26, 26); ty = q[1] + rnd(-26, 26); }
        else { // kör nokta yok: 6×6 bölge döngüsü; bölgede sağlam blok yoksa sıradakine geç
          for (let tries = 0; tries < 40 && tx == null; tries++) {
            if (!d.cells.length) { d.cells = Array.from({ length: 36 }, (_, k) => k); for (let k = 35; k > 0; k--) { const r2 = rndi(0, k); [d.cells[k], d.cells[r2]] = [d.cells[r2], d.cells[k]]; } }
            const cell = d.cells.pop(), cx0 = MR_O + (cell % 6) * (528 / 6), cy0 = MR_O + Math.floor(cell / 6) * (528 / 6), opts = [];
            for (let k = 0; k < MR_N * MR_N; k++) { if (d.tl[k] !== '1') continue; const [x, y] = mrC(k); if (x >= cx0 && x < cx0 + 88 && y >= cy0 && y < cy0 + 88) opts.push([x, y]); }
            if (opts.length) { const [x, y] = pickR(opts); tx = x + rnd(-14, 14); ty = y + rnd(-14, 14); } }
          if (tx == null) { const q = d.p[pickR(al)]; tx = q[0]; ty = q[1]; } }
        const [x0, y0] = MR_CN[c], fl = (1700 - 650 * el) * rnd(.92, 1.08);
        d.sh.push({ id: ++d.sn, k: 'c', c, by: -1, x0, y0, z0: 40, x1: clamp(tx, 30, 570), y1: clamp(ty, 30, 570), t0: now + m * 140, t1: now + m * 140 + fl, hm: 230, rb: 26 + 16 * el, kr: 74, kp: 92 });
        d.aim = d.aim || {}; d.aim[c] = Math.atan2(ty - y0, tx - x0); H.fx({ e: 'mrfire', c });
      }
      d.next = now + (1750 - 1250 * el) * rnd(.85, 1.15) / Math.max(1, Math.sqrt(H.n / 4));
    }
    // 2) variller: adaya gökten düşer (gölgesi önceden görünür)
    if (now >= d.nextB && d.br.length < Math.min(4, Math.max(2, al.length))) {
      const opts = []; for (let k = 0; k < MR_N * MR_N; k++) if (d.tl[k] === '1') { const [x, y] = mrC(k); if (al.every(j => dist(d.p[j][0], d.p[j][1], x, y) > 40)) opts.push([x, y]); }
      if (opts.length) { const [x, y] = pickR(opts); d.br.push({ id: ++d.bn, x, y, at: now + 800 }); }
      d.nextB = now + rnd(2600, 3800);
    }
    // 3) uçan gülle/varil: inince patla
    for (let i = d.sh.length - 1; i >= 0; i--) { const s = d.sh[i]; if (now < s.t1) continue; d.sh.splice(i, 1); mermi.boom(d, H, s.x1, s.y1, s.rb, s.kr, s.kp, s.by, s.k); }
    // 4) çatlayan bloklar çöker; üstündeki varil de aside gider
    for (const k in d.ct) if (now >= d.ct[k]) { const kk = +k; d.tl = d.tl.slice(0, kk) + '0' + d.tl.slice(kk + 1); delete d.ct[k]; d.br = d.br.filter(b => mrK(b.x, b.y) !== kk); }
    // 5) savrulma
    for (let j = 0; j < H.n; j++) { const kb = d.kb[j]; if (!kb || d.out[j]) continue; const u = clamp((now - kb.t) / MR_KB, 0, 1), e = 1 - Math.pow(1 - u, 3); d.p[j][0] = clamp(kb.x0 + kb.dx * e, MR_LO, MR_HI); d.p[j][1] = clamp(kb.y0 + kb.dy * e, MR_LO, MR_HI); d.pt[j] = now; if (u >= 1) d.kb[j] = null; }
    // 6) varil kapma + aside düşme
    for (const j of al) { const q = d.p[j];
      if (!d.hold[j] && !d.kb[j]) { const bi = d.br.findIndex(b => now >= b.at && dist(b.x, b.y, q[0], q[1]) < 30); if (bi >= 0) { d.br.splice(bi, 1); d.hold[j] = 1; H.fx({ e: 'mrpick', pi: j }); } }
      if (now < d.air[j]) continue; const k = mrK(q[0], q[1]), gone = (x, y) => { const kk = mrK(x, y); return kk < 0 || d.tl[kk] === '0'; };
      if (gone(q[0], q[1]) && gone(q[0] + 7, q[1]) && gone(q[0] - 7, q[1]) && gone(q[0], q[1] + 7) && gone(q[0], q[1] - 7)) { d.out[j] = now; d.hold[j] = 0; d.kb[j] = null; H.emit({ t: 'mg', e: 'mrout', pi: j, x: r1(q[0]), y: r1(q[1]) }, `☄️ ${H.name(j)} aside düştü!`); } }
  },
  bot(d, pi, H) {
    const me = d.p[pi], now = H.now; if (d.out[pi] || d.kb[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { th: 0, gx: 300, gy: 300, rt: 0 });
    // hedef: elde varil varsa en yakın rakip; yoksa en yakın varil; yoksa adanın sağlam iç kısmı
    let gx = 300, gy = 300;
    if (d.hold[pi]) { let best = null, bd = 1e9, shot = null; d.p.forEach((o, j) => { if (j === pi || d.out[j]) return; const dd = dist(o[0], o[1], me[0], me[1]); if (dd < bd) { bd = dd; best = o; } if (dd > 64 && dd < 240 && (!shot || dd < shot[2])) shot = [o[0], o[1], dd]; });
      if (!b.hs) b.hs = now; if (shot && now > b.th && now - b.hs > 500) { b.th = now + 600; b.hs = 0; mermi.act(d, pi, { k: 't', h: Math.atan2(shot[1] - me[1], shot[0] - me[0]) + rnd(-.12, .12) }, H); }
      else if (best) { const dd = bd || 1; gx = bd < 110 ? me[0] - (best[0] - me[0]) / dd * 80 : best[0]; gy = bd < 110 ? me[1] - (best[1] - me[1]) / dd * 80 : best[1]; } }
    else { let bd = 1e9; d.br.forEach(br => { const dd = dist(br.x, br.y, me[0], me[1]); if (dd < bd && now >= br.at - 300) { bd = dd; gx = br.x; gy = br.y; } }); if (bd > 330) { if (now > b.rt) { b.rt = now + 1500; const opts = []; for (let k = 0; k < MR_N * MR_N; k++) if (d.tl[k] === '1') opts.push(mrC(k)); if (opts.length) { opts.sort((a, c) => dist(a[0], a[1], 300, 300) - dist(c[0], c[1], 300, 300)); [b.gx, b.gy] = pickR(opts.slice(0, Math.max(1, opts.length / 2 | 0))); } } gx = b.gx; gy = b.gy; } }
    // 16 yön dene: ileride sağlam ve hedeflenmemiş blok olsun
    let best = null, bs = -1e9; const here = mrSafe(d, me[0], me[1], now);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, cx = Math.cos(a), cy = Math.sin(a); let s = 0;
      for (const L of [14, 28, 44, 60]) { const x = me[0] + cx * L, y = me[1] + cy * L; if (!mrSafe(d, x, y, now, 6) || !mrSafe(d, x - cy * 12, y + cx * 12, now) || !mrSafe(d, x + cy * 12, y - cx * 12, now)) s -= L < 20 ? 8 : L < 30 ? 5 : L < 50 ? 2.5 : 1; }
      const gd = Math.hypot(gx - me[0], gy - me[1]) || 1; s += (cx * (gx - me[0]) + cy * (gy - me[1])) / gd * 1.2;
      d.p.forEach((o, j) => { if (j === pi || d.out[j]) return; const dd = dist(o[0], o[1], me[0], me[1]); if (dd < 80) s -= (cx * (o[0] - me[0]) + cy * (o[1] - me[1])) / (dd || 1) * (80 - dd) / 80 * .9; });
      if (s > bs) { bs = s; best = [cx, cy]; } }
    const soon = d.sh.some(s => s.t1 - now < 420 && dist(me[0], me[1], s.x1, s.y1) < s.rb + 18), k0 = mrK(me[0], me[1]), crumble = k0 >= 0 && d.tl[k0] === '2' && d.ct[k0] - now < 380;
    if ((soon || crumble) && now >= d.dash[pi]) { let da = null, dbs = -1e9; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, cx = Math.cos(a), cy = Math.sin(a); if (!mrSafe(d, me[0] + cx * 115, me[1] + cy * 115, now, 10) || !mrSafe(d, me[0] + cx * 135, me[1] + cy * 135, now)) continue; const sc = cx * best[0] + cy * best[1] - Math.hypot(me[0] + cx * 120 - 300, me[1] + cy * 120 - 300) / 400; if (sc > dbs) { dbs = sc; da = [cx, cy]; } }
      if (da) { mermi.act(d, pi, { k: 'dash', h: Math.atan2(da[1], da[0]) }, H); best = da; b.dd = da; b.ddt = now + MR_DASH; } }
    if (b.ddt > now) return { x: b.dd[0], y: b.dd[1] };
    if (here && dist(me[0], me[1], gx, gy) < 14) return { x: 0, y: 0 };
    return { x: best[0], y: best[1] };
  },
  done(d, H) { const al = d.out.filter(v => !v).length; return al === 0 || (H.n > 1 && al === 1); },
  score(d) { return { pts: d.out.map((v, i) => (v ? (v - (d.t0 || 0)) / 1000 : 10000 + d.hits[i])), lab: d.out.map((v, i) => (v ? `${Math.round((v - (d.t0 || 0)) / 1000)} sn dayandı` : `Ayakta kaldı · ${d.hits[i]} savurma`)) }; },
  snap(d, H) { const now = H.now; return { p: d.p.map(q => [r1(q[0]), r1(q[1]), r1(q[2] * 100) / 100]), tl: d.tl, ct: Object.keys(d.ct).map(k => [+k, Math.max(0, r1(d.ct[k] - now))]), out: d.out.map(v => (v ? 1 : 0)), hold: d.hold.slice(), kb: d.kb.map(k => (k ? 1 : 0)),
    sh: d.sh.map(s => [s.id, s.k, r1(s.x0), r1(s.y0), r1(s.x1), r1(s.y1), r1(s.t0 - now), r1(s.t1 - now), s.hm, s.rb, s.c == null ? -1 : s.c, s.z0 || 0]), br: d.br.map(b => [b.id, r1(b.x), r1(b.y), Math.max(0, r1(b.at - now))]), aim: d.aim || {}, at: now, dash: d.dash.map(v => Math.max(0, r1(v - now))) }; },
  press(R) { if (R.me < 0 || R.phase !== 'play' || !R.own || (R.d.out || [])[R.me]) return; const o = R.own;
    if ((R.d.hold || [])[R.me]) { R.send({ k: 't', h: o.h || 0 }); R.sfx('pop'); return; }
    if ((R.d.dash || [])[R.me] > 0) return; o.dashT = R.t + 230; R.send({ k: 'dash', h: o.h || 0 }); R.sfx('jump'); },
  btnReady(R) { return !!((R.d.hold || [])[R.me]) || !((R.d.dash || [])[R.me] > 0); },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now, el = (now - (d.at || now));
    if (!R.v3) g.drawImage(scene('mermi'), 0, 0);
    const top = scene('mermiTop'), tl = d.tl || '', ct = {}; (d.ct || []).forEach(([k, left]) => { ct[k] = left; });
    // bloklar: üst yüz dokusu; 2B'de yan yüz (derinlik), çatlayanlar titrer ve kızarır
    for (let k = 0; k < MR_N * MR_N; k++) { const v = tl[k]; if (v !== '1' && v !== '2') continue; const ix = k % MR_N, iy = Math.floor(k / MR_N), x = MR_O + ix * MR_TS, y = MR_O + iy * MR_TS, left = ct[k] != null ? ct[k] - el : 1e9, cr = v === '2' ? clamp(1 - left / MR_FALL, 0, 1) : 0, sh = cr ? Math.sin(t / 24 + k) * 2.4 * cr : 0;
      if (!R.v3) { const below = iy + 1 < MR_N && (tl[k + MR_N] === '1' || tl[k + MR_N] === '2'); if (!below) { g.fillStyle = '#6b4a2c'; g.fillRect(x + sh, y + MR_TS, MR_TS, 16); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + sh, y + MR_TS + 8, MR_TS, 8); } }
      g.drawImage(top, x, y, MR_TS, MR_TS, x + sh, y, MR_TS, MR_TS);
      g.strokeStyle = 'rgba(60,40,20,.28)'; g.lineWidth = 1.2; g.strokeRect(x + sh + .6, y + .6, MR_TS - 1.2, MR_TS - 1.2);
      if (cr) { g.fillStyle = `rgba(255,70,30,${.18 + .3 * cr})`; g.fillRect(x + sh, y, MR_TS, MR_TS); g.strokeStyle = `rgba(40,16,8,${.5 + .4 * cr})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x + sh + 8, y + 10); g.lineTo(x + sh + 22, y + 24); g.lineTo(x + sh + 16, y + 40); g.moveTo(x + sh + 22, y + 24); g.lineTo(x + sh + 40, y + 20); g.stroke(); } }
    // isabet halkaları: gülle (kırmızı) ve varil (turuncu) — düşüş yaklaştıkça dolar
    (d.sh || []).forEach(([id, k, x0, y0, x1, y1, a0, a1, hm, rb]) => { const left = a1 - el, tot = a1 - a0, u = clamp(1 - left / tot, 0, 1); if (left < 0) return; const col = k === 'c' ? '255,40,40' : '255,150,30';
      g.save(); g.globalAlpha = .35 + .6 * u; D.circle(g, x1, y1, rb + 6, `rgba(${col},${.12 + .3 * u})`, `rgba(${col},.95)`, 3); D.circle(g, x1, y1, (rb + 6) * u, `rgba(${col},.28)`); g.strokeStyle = `rgba(${col},.9)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x1 - 10, y1); g.lineTo(x1 + 10, y1); g.moveTo(x1, y1 - 10); g.lineTo(x1, y1 + 10); g.stroke(); g.restore(); });
    // yerdeki variller (düşmekte olanların gölgesi)
    (d.br || []).forEach(([id, x, y, left0]) => { const left = left0 - el; if (left > 0) { const u = clamp(1 - left / 800, 0, 1); D.ell(g, x, y + 4, 8 + 10 * u, 4 + 5 * u, `rgba(0,0,0,${.15 + .3 * u})`); if (!R.v3) mrBarrel2D(g, x, y - left * .5, t); } else if (!R.v3) mrBarrel2D(g, x, y, t); });
    if (!R.v3) {
      // kayalıktaki toplar (2B: kenar halkasında)
      MR_CN.forEach(([cx, cy], c) => { const a = Math.atan2(cy - 300, cx - 300), x = 300 + Math.cos(a) * 286, y = 300 + Math.sin(a) * 286, ang = d.aim && d.aim[c] != null ? d.aim[c] : a + Math.PI; g.save(); g.translate(x, y); D.circle(g, 0, 0, 15, '#4a4038', '#1a1410', 2); g.rotate(ang); D.rr(g, -4, -6, 26, 12, 5, '#33333b', '#111', 2); g.restore(); });
      (d.sh || []).forEach(([id, k, x0, y0, x1, y1, a0, a1, hm, rb, c, z0]) => { const s = { x0, y0, x1, y1, t0: a0, t1: a1, hm, z0 }, [x, y, z, u] = mrAir(s, el); if (el < a0) return; if (k === 'c' && u < .02) return;
        D.ell(g, x, y + 4, 9, 4, 'rgba(0,0,0,.3)'); if (k === 'c') { D.circle(g, x, y - z * .55, 10, '#2e2e36', '#0d0d10', 2); D.circle(g, x - 3, y - z * .55 - 3, 3, 'rgba(255,255,255,.5)'); } else mrBarrel2D(g, x, y - z * .55, t, u * 12); });
    }
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      if (d.out && d.out[i]) return;
      const dash = i === R.me ? (R.own && R.own.dashT && R.t < R.own.dashT) : (d.dash && d.dash[i] > 1400), hop = dash ? 10 : 0;
      drawPawn(g, pawnOf(R, i, q[0], q[1] - hop, { h: q[2], bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null, mood: d.kb && d.kb[i] ? 'dizzy' : null }));
      if (d.hold && d.hold[i] && !R.v3) mrBarrel2D(g, q[0], q[1] - 52 - hop, t);
    });
  }
};
function mrBarrel2D(g, x, y, t, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); D.rr(g, -9, -12, 18, 22, 4, '#c8321e', '#3a0e08', 2); g.fillStyle = '#ffd34a'; g.fillRect(-9, -5, 18, 4); g.fillStyle = '#2a2a30'; g.fillRect(-9, -11, 18, 2); g.fillRect(-9, 7, 18, 2); D.circle(g, 0, 4, 3, '#ffd34a'); g.restore();
}

/* ================================================================== 17. ZEMİN LAZERİ */
/* Lazerler arenayı baştan sona süpüren çizgilerdir. Alçak (kırmızı, ayak hizası): üstünden ZIPLA.
   Yüksek (mavi, baş hizası): ZIPLARSAN çarpar, yerde kal. Bazılarında geçit (boşluk) vardır.
   Dalgalar: tek → karşılıklı çift → alçak+yüksek karışık → çapraz (yatay+dikey) ; hız 150→390. */
const ZL_LO = 40, ZL_HI = 560, ZL_SPD = 230, ZL_JUMP = 640, ZL_INV = 1300, ZL_W = 10;
const zlZ = (js, now) => { const u = (now - js) / ZL_JUMP; return u > 0 && u < 1 ? Math.sin(u * Math.PI) * 34 : 0; };
const zlPos = (L, now) => L.p0 + L.dir * L.v * (now - L.t0) / 1000;
const zemin = {
  id: 'zlazer', name: 'Zemin Lazeri', icon: '🔴', color: '#ff2d55', kind: 'own', dur: 60, joy: true, btn: 'ZIPLA',
  desc: 'Yerde süpüren lazerler! KIRMIZI alçak lazerin üstünden zıpla, MAVİ yüksek lazerde yerde kal. Geçitlerden sıyrılabilirsin. 3 can; lazerler hızlanır ve karmaşıklaşır.',
  ctl: { touch: 'Sürükle: yürü · ZIPLA: zıpla', key: 'WASD/oklar: yürü · Boşluk: zıpla' },
  init(H) { return { p: startRing(H.n, 120).map(([x, y]) => [x, y, 0]), pt: [], lv: Array(H.n).fill(3), inv: Array(H.n).fill(0), out: Array(H.n).fill(0), js: Array(H.n).fill(0), L: [], ln: 0, next: 0, wave: 0, bt: {} }; },
  start(d, H) { d.next = H.now + 2800; d.t0 = H.now; },
  pos(d, pi, a, H) { if (!d.out[pi]) ownPos(d, pi, +a.x, +a.y, H, ZL_SPD, ZL_LO, ZL_HI); },
  move(o, inp, dt, R) { if (R && R.d && R.d.out && R.d.out[R.me]) { o.mv = 0; return; } steer(o, inp.x, inp.y, ZL_SPD, dt, ZL_LO, ZL_HI); },
  act(d, pi, a, H) { if (a.k === 'j' && !d.out[pi] && H.now > d.js[pi] + ZL_JUMP + 60) { d.js[pi] = H.now; H.fx({ e: 'zljump', pi }); } },
  tick(d, H) {
    const el = H.el, v = 150 + 240 * el;
    if (H.now >= d.next) {
      d.wave++;
      const mk = (ax, side, hi, gap, dl) => { const p0 = side > 0 ? -20 : 620; d.L.push({ id: ++d.ln, ax, p0, dir: side, v: v * rnd(.9, 1.15), hi, gap, t0: H.now + (dl || 0), last: p0 }); };
      const gapF = () => (Math.random() < .35 + el * .2 ? (() => { const c = rnd(120, 480); return [c - 45, c + 45]; })() : null);
      const r = Math.random();
      if (el < .25) mk(pickR(['h', 'v']), pickR([1, -1]), 0, null);
      else if (el < .5) { const ax = pickR(['h', 'v']); mk(ax, 1, 0, gapF()); mk(ax, -1, r < .4 ? 1 : 0, gapF(), 400); }
      else if (el < .75) { mk('h', pickR([1, -1]), 0, gapF()); mk('h', pickR([1, -1]), 1, gapF(), 700); if (r < .5) mk('v', pickR([1, -1]), 0, null, 300); }
      else { mk('h', 1, r < .5 ? 1 : 0, gapF()); mk('v', -1, 0, gapF()); mk(pickR(['h', 'v']), pickR([1, -1]), r < .5 ? 0 : 1, null, 650); }
      d.next = H.now + (2600 - 1500 * el) * rnd(.85, 1.15);
      H.dirty();
    }
    for (let i = d.L.length - 1; i >= 0; i--) {
      const L = d.L[i]; if (H.now < L.t0) continue;
      const pos = zlPos(L, H.now), prev = L.last; L.last = pos;
      if (pos < -40 || pos > 640) { d.L.splice(i, 1); continue; }
      for (let j = 0; j < H.n; j++) {
        if (d.out[j] || H.now < d.inv[j]) continue;
        const q = d.p[j], c = L.ax === 'h' ? q[1] : q[0], o = L.ax === 'h' ? q[0] : q[1];
        const crossed = (prev - c) * (pos - c) <= 0 || Math.abs(pos - c) < ZL_W;
        if (!crossed || (L.gap && o > L.gap[0] && o < L.gap[1])) continue;
        const z = zlZ(d.js[j], H.now);
        if ((!L.hi && z < 10) || (L.hi && z > 12)) {
          d.lv[j]--; d.inv[j] = H.now + ZL_INV;
          if (d.lv[j] <= 0) { d.out[j] = H.now; H.emit({ t: 'mg', e: 'zap', pi: j }, `⚡ ${H.name(j)} lazere yandı, elendi!`); }
          else H.fx({ e: 'zlhit', pi: j, x: r1(q[0]), y: r1(q[1]), lv: d.lv[j] });
        }
      }
    }
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (d.out[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { skill: rnd(.6, .95) });
    let mx = (300 - me[0]) / 400, my = (300 - me[1]) / 400, wantJump = false, mustStay = false;
    d.p.forEach((o, j) => { if (j === pi || d.out[j]) return; const dd = dist(o[0], o[1], me[0], me[1]); if (dd < 60) { mx += (me[0] - o[0]) / (dd || 1) * .8; my += (me[1] - o[1]) / (dd || 1) * .8; } });
    d.L.forEach(L => {
      if (H.now < L.t0 - 200) return;
      const c = L.ax === 'h' ? me[1] : me[0], o = L.ax === 'h' ? me[0] : me[1], pos = zlPos(L, Math.max(H.now, L.t0)), eta = (c - pos) / (L.dir * L.v) * 1000;
      if (L.gap) { const gc = (L.gap[0] + L.gap[1]) / 2; if (eta > 0 && eta < 1600) { if (L.ax === 'h') mx += (gc - o) / 120; else my += (gc - o) / 120; } if (o > L.gap[0] + 8 && o < L.gap[1] - 8) return; }
      if (eta > 0 && eta < 340) { if (L.hi) mustStay = true; else if (eta > 160 + (1 - b.skill) * 120 && eta < 300) wantJump = true; }
    });
    if (wantJump && !mustStay && Math.random() < b.skill) zemin.act(d, pi, { k: 'j' }, H);
    const m = Math.hypot(mx, my); return m < .05 ? { x: 0, y: 0 } : { x: mx / Math.max(1, m), y: my / Math.max(1, m) };
  },
  done(d, H) { const al = d.out.filter(v => !v).length; return al === 0 || (H.n > 1 && al === 1 && d.out.filter(Boolean).length === H.n - 1); },
  score(d) { return { pts: d.out.map((v, i) => (v ? (v - (d.t0 || 0)) / 1000 : 10000 + d.lv[i])), lab: d.out.map((v, i) => (v ? `${Math.round((v - (d.t0 || 0)) / 1000)} sn dayandı` : `Hayatta · ${d.lv[i]} can`)) }; },
  snap(d, H) { return { p: d.p.map(q => [r1(q[0]), r1(q[1])]), lv: d.lv.slice(), inv: d.inv.map(v => Math.max(0, r1(v - H.now))), out: d.out.map(v => (v ? 1 : 0)), js: d.js.map(v => r1(v)), L: d.L.map(L => [L.ax, r1(L.p0), L.dir, r1(L.v), L.hi, L.gap ? [r1(L.gap[0]), r1(L.gap[1])] : 0, r1(L.t0)]) }; },
  press(R) { if (R.me < 0 || R.phase !== 'play') return; const L = R.local; if (R.now < (L.js || 0) + ZL_JUMP + 60) return; L.js = R.now; R.send({ k: 'j' }); R.sfx('jump'); },
  draw(g, R) {
    const d = R.d, t = R.t, now = R.now;
    g.drawImage(scene('zlazer'), 0, 0);
    // lazer yayıcı raylar
    [[0, 'h'], [1, 'v']].forEach(() => {});
    (d.L || []).forEach(([ax, p0, dir, v, hi, gap, t0]) => {
      const L = { p0, dir, v, t0 }, pre = now < t0, pos = pre ? p0 + dir * 30 : zlPos(L, now), col = hi ? '#4fa8ff' : '#ff2d55';
      if (pre) { g.save(); g.globalAlpha = .5 + .5 * Math.sin(t / 60); if (ax === 'h') D.rr(g, 0, clamp(pos, 4, 590) - 4, 600, 8, 4, null, col, 2); else D.rr(g, clamp(pos, 4, 590) - 4, 0, 8, 600, 4, null, col, 2); g.restore(); return; }
      const seg = (a, b2) => { if (ax === 'h') { D.glow(g, (a + b2) / 2, pos, 30, col + '55'); g.fillStyle = col; g.fillRect(a, pos - (hi ? 4 : 3), b2 - a, hi ? 8 : 6); g.fillStyle = '#fff'; g.fillRect(a, pos - 1, b2 - a, 2); } else { g.fillStyle = col; g.fillRect(pos - (hi ? 4 : 3), a, hi ? 8 : 6, b2 - a); g.fillStyle = '#fff'; g.fillRect(pos - 1, a, 2, b2 - a); } };
      g.save(); g.shadowColor = col; g.shadowBlur = 16;
      if (gap) { seg(0, gap[0]); seg(gap[1], 600); } else seg(0, 600);
      g.restore();
      const em = (x, y) => { D.rr(g, x - 9, y - 9, 18, 18, 4, '#2a2d38', col, 2); };
      if (!R.v3) { if (ax === 'h') { em(8, pos); em(592, pos); } else { em(pos, 8); em(pos, 592); } }
      if (hi) { const lab = ax === 'h' ? [300, pos - 14] : [pos + 18, 300]; D.text(g, '⬇ YERDE KAL', lab[0], lab[1], 11, '#bfe0ff', '#0a1a3a', `900 ${FONT_B}`); }
    });
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const out = d.out && d.out[i], inv = d.inv && d.inv[i] > 0;
      const js = i === R.me && R.local.js && R.local.js > ((d.js || [])[i] || 0) - 300 ? R.local.js : (d.js || [])[i] || 0, z = zlZ(js, now);
      if (out) { g.save(); g.globalAlpha = .4; drawPawn(g, pawnOf(R, i, q[0], q[1], { mood: 'dizzy', s: .9 })); g.restore(); return; }
      if (inv && Math.sin(t / 55) > 0) return;
      drawPawn(g, pawnOf(R, i, q[0], q[1], { z, h: q[2], bob: q[3] && !z ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null }));
      hearts(g, q[0], q[1] + 30, (d.lv || [])[i] || 0);
    });
  }
};

/* ================================================================== 18. DEĞİŞEN LABİRENT */
/* 13×13 karo: tek koordinatlar zemin, çift-çift sütunlar sabit, aradaki "kapı" karoları açılıp kapanır.
   Her 6 sn: 6–10 kapı değişir; kapanacaklar 1,5 sn yanıp söner (yerden yükselir), açılacaklar çöker.
   Kapanma her zemin karosu birbirine bağlı kalacak şekilde seçilir (BFS kontrolü). */
const DL_N = 13, DL_T = 600 / 13, DL_SPD = 215, DL_WARN = 1500, DL_EVERY = 6000, DL_STUN = 1300, DL_PCD = 900;
const dlIdx = (x, y) => y * DL_N + x;
const dlTile = v => clamp(Math.floor(v / DL_T), 0, DL_N - 1);
const dlFixed = (x, y) => x === 0 || y === 0 || x === DL_N - 1 || y === DL_N - 1 || (x % 2 === 0 && y % 2 === 0);
const dlDoor = (x, y) => !dlFixed(x, y) && (x % 2) !== (y % 2);
function dlConnected(G) {
  const start = dlIdx(1, 1), seen = new Uint8Array(DL_N * DL_N), q = [start]; seen[start] = 1; let n = 1;
  while (q.length) { const c = q.pop(), x = c % DL_N, y = (c - x) / DL_N; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const k = dlIdx(x + dx, y + dy); if (!seen[k] && G[k] !== '1') { seen[k] = 1; n++; q.push(k); } }); }
  let floors = 0; for (let i = 0; i < G.length; i++) if (G[i] !== '1') floors++;
  return n === floors;
}
function dlGen() {
  const G = []; for (let y = 0; y < DL_N; y++) for (let x = 0; x < DL_N; x++) G.push(dlFixed(x, y) || dlDoor(x, y) ? '1' : '0');
  const seen = new Set(['1,1']), st = [[1, 1]];
  while (st.length) { const [cx, cy] = st[st.length - 1]; const nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [cx + dx, cy + dy, dx, dy]).filter(([x, y]) => x > 0 && y > 0 && x < DL_N - 1 && y < DL_N - 1 && !seen.has(x + ',' + y)); if (!nb.length) { st.pop(); continue; } const [nx, ny, dx, dy] = pickR(nb); seen.add(nx + ',' + ny); G[dlIdx(cx + dx / 2, cy + dy / 2)] = '0'; st.push([nx, ny]); }
  for (let y = 1; y < DL_N - 1; y++) for (let x = 1; x < DL_N - 1; x++) if (dlDoor(x, y) && G[dlIdx(x, y)] === '1' && Math.random() < .28) G[dlIdx(x, y)] = '0';
  return G;
}
const dlParse = (() => { let k = '', a = null; return s => (s === k ? a : (k = s, a = s ? s.split('') : null)); })();
function dlFree(G, x, y, r = 14) {
  if (!G) return true;
  for (let ty = dlTile(y - r); ty <= dlTile(y + r); ty++) for (let tx = dlTile(x - r); tx <= dlTile(x + r); tx++) {
    const c = G[dlIdx(tx, ty)]; if (c !== '1' && c !== 'c') continue;
    const cx = clamp(x, tx * DL_T, tx * DL_T + DL_T), cy = clamp(y, ty * DL_T, ty * DL_T + DL_T); if (Math.hypot(x - cx, y - cy) < r) return false;
  }
  return true;
}
const dlSolid = c => c === '1';
const labir = {
  id: 'dlab', name: 'Değişen Labirent', icon: '🗝️', color: '#b48cff', kind: 'own', dur: 60, joy: true, btn: 'YUMRUK',
  desc: 'Duvarlar sürekli yer değiştiriyor! Anahtarları topla (altın anahtar 3 puan). YUMRUK ile yakındaki rakibi sersemlet, elindeki bir anahtarı düşürsün. Yanıp sönen duvar birazdan kapanır!',
  ctl: { touch: 'Sürükle: yürü · YUMRUK: vur', key: 'WASD/oklar: yürü · Boşluk: yumruk' },
  init(H) {
    const G = dlGen(), sp = [[1, 1], [11, 11], [11, 1], [1, 11], [5, 5], [7, 7], [5, 7], [7, 5]];
    return { G, ch: [], next: 0, p: Array.from({ length: H.n }, (_, i) => { const [tx, ty] = sp[i % 8]; return [(tx + .5) * DL_T, (ty + .5) * DL_T, 0]; }), pt: [], keys: [], kn: 0, knext: 0, pts: Array(H.n).fill(0), st: Array(H.n).fill(0), pcd: Array(H.n).fill(0), bt: {} };
  },
  start(d, H) { d.next = H.now + DL_EVERY; d.knext = H.now; },
  pos(d, pi, a, H) {
    if (H.now < d.st[pi]) return;
    const q = d.p[pi], ox = q[0], oy = q[1]; ownPos(d, pi, +a.x, +a.y, H, DL_SPD, 20, 580);
    if (!dlFree(d.G, q[0], q[1], 10)) { q[0] = ox; q[1] = oy; }
    if (Number.isFinite(+a.h)) q[2] = +a.h;
  },
  move(o, inp, dt, R) {
    const d = R && R.d, G = d ? (Array.isArray(d.G) ? d.G : dlParse(d.g)) : null;
    if (d && ((d.st && d.st[R.me] > 0) || (G && !dlFree(G, o.x, o.y, 6)))) { const sp = d.p && d.p[R.me]; if (sp && !Array.isArray(d.G)) { o.x = sp[0]; o.y = sp[1]; } o.mv = 0; o.vx = o.vy = 0; if (d.st && d.st[R.me] > 0) return; }
    const ox = o.x, oy = o.y;
    steer(o, inp.x, inp.y, DL_SPD, dt, 20, 580);
    if (!dlFree(G, o.x, o.y)) { if (dlFree(G, o.x, oy)) { o.y = oy; o.vy = 0; } else if (dlFree(G, ox, o.y)) { o.x = ox; o.vx = 0; } else { o.x = ox; o.y = oy; o.vx = o.vy = 0; } }
  },
  act(d, pi, a, H) {
    if (a.k !== 'p' || H.now < d.pcd[pi] || H.now < d.st[pi]) return;
    d.pcd[pi] = H.now + DL_PCD; const q = d.p[pi], h = Number.isFinite(+a.h) ? +a.h : q[2];
    let best = -1, bd = 58;
    d.p.forEach((o, j) => { if (j === pi) return; const dx = o[0] - q[0], dy = o[1] - q[1], dd = Math.hypot(dx, dy); if (dd < bd && (dx * Math.cos(h) + dy * Math.sin(h)) / (dd || 1) > .35) { bd = dd; best = j; } });
    H.fx({ e: 'dlpunch', pi, x: r1(q[0] + Math.cos(h) * 28), y: r1(q[1] + Math.sin(h) * 28), hit: best });
    if (best < 0 || H.now < d.st[best]) return;
    d.st[best] = H.now + DL_STUN;
    const o = d.p[best], kx = o[0] + Math.cos(h) * 26, ky = o[1] + Math.sin(h) * 26; if (dlFree(d.G, kx, ky, 12)) { o[0] = kx; o[1] = ky; }
    if (d.pts[best] > 0) { d.pts[best]--; const a2 = rnd(0, TAU); let x = o[0] + Math.cos(a2) * 40, y = o[1] + Math.sin(a2) * 40; if (!dlFree(d.G, x, y, 10)) { x = o[0]; y = o[1]; } d.keys.push([++d.kn, r1(x), r1(y), 1, H.now + 500]); }
    H.emit({ t: 'mg', e: 'bump', a: pi, b: best, x: r1(o[0]), y: r1(o[1]) });
  },
  tick(d, H) {
    // labirent değişimi
    if (H.now >= d.next - DL_WARN && !d.ch.length) {
      const doors = []; for (let y = 1; y < DL_N - 1; y++) for (let x = 1; x < DL_N - 1; x++) if (dlDoor(x, y)) doors.push(dlIdx(x, y));
      const G = d.G.slice(), k = rndi(6, 10), chosen = [];
      for (const i of shuffleA(doors)) {
        if (chosen.length >= k) break;
        if (G[i] === '1') { G[i] = '0'; chosen.push([i, 'o']); }
        else { G[i] = '1'; if (dlConnected(G)) chosen.push([i, 'c']); else G[i] = '0'; }
      }
      d.ch = chosen; chosen.forEach(([i, m]) => { d.G[i] = m === 'c' ? 'c' : 'o'; });
      H.fx({ e: 'dlwarn' }); H.dirty();
    }
    if (H.now >= d.next && d.ch.length) {
      d.ch.forEach(([i, m]) => { d.G[i] = m === 'c' ? '1' : '0'; });
      d.ch.forEach(([i, m]) => { if (m !== 'c') return; const tx = i % DL_N, ty = (i - tx) / DL_N; d.p.forEach(q => { if (dlTile(q[0]) === tx && dlTile(q[1]) === ty) { const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [tx + a, ty + b]).filter(([a, b]) => d.G[dlIdx(a, b)] === '0'); if (opts.length) { const [a, b] = pickR(opts); q[0] = (a + .5) * DL_T; q[1] = (b + .5) * DL_T; } } }); });
      d.keys = d.keys.filter(k => d.G[dlIdx(dlTile(k[1]), dlTile(k[2]))] !== '1');
      d.ch = []; d.next = H.now + DL_EVERY - 800 * H.el; H.fx({ e: 'dlshift' }); H.dirty();
    }
    // anahtarlar
    if (H.now >= d.knext && d.keys.length < H.n + 3) {
      for (let t2 = 0; t2 < 30; t2++) { const tx = 1 + 2 * rndi(0, 5), ty = 1 + 2 * rndi(0, 5), x = (tx + .5) * DL_T, y = (ty + .5) * DL_T; if (d.p.some(q => dist(q[0], q[1], x, y) < 80) || d.keys.some(k => k[1] === r1(x) && k[2] === r1(y))) continue; d.keys.push([++d.kn, r1(x), r1(y), Math.random() < .12 ? 3 : 1, H.now]); break; }
      d.knext = H.now + 900;
    }
    d.p.forEach((q, j) => { if (H.now < d.st[j]) return; for (let k = d.keys.length - 1; k >= 0; k--) { const K = d.keys[k]; if (H.now < K[4]) continue; if (dist(q[0], q[1], K[1], K[2]) < 24) { d.pts[j] += K[3]; d.keys.splice(k, 1); H.fx({ e: 'star', pi: j, x: K[1], y: K[2] }); } } });
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (H.now < d.st[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { path: null, re: 0 });
    // yumruk fırsatı
    d.p.forEach((o, j) => { if (j !== pi && dist(o[0], o[1], me[0], me[1]) < 48 && d.pts[j] > 0 && Math.random() < .08) { me[2] = Math.atan2(o[1] - me[1], o[0] - me[0]); labir.act(d, pi, { k: 'p', h: me[2] }, H); } });
    if (H.now >= b.re || !b.path || !b.path.length) {
      b.re = H.now + 500;
      const s = dlIdx(dlTile(me[0]), dlTile(me[1])), dd = new Int16Array(DL_N * DL_N).fill(-1), par = new Int16Array(DL_N * DL_N).fill(-1), q = [s]; dd[s] = 0;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % DL_N, y = (c - x) / DL_N; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, bb]) => { const k = dlIdx(x + a, y + bb); if (dd[k] < 0 && !dlSolid(d.G[k]) && d.G[k] !== 'c') { dd[k] = dd[c] + 1; par[k] = c; q.push(k); } }); }
      let goal = -1, bs = -1e9; d.keys.forEach(K => { const k = dlIdx(dlTile(K[1]), dlTile(K[2])); if (dd[k] >= 0) { const sc = K[3] * 6 - dd[k] + rnd(0, 2); if (sc > bs) { bs = sc; goal = k; } } });
      const path = []; let c = goal; while (c >= 0 && c !== s) { path.push([(c % DL_N + .5) * DL_T, (Math.floor(c / DL_N) + .5) * DL_T]); c = par[c]; }
      b.path = path.reverse();
    }
    const w = b.path && b.path[0]; if (!w) return { x: 0, y: 0 };
    if (dist(me[0], me[1], w[0], w[1]) < 8) { b.path.shift(); return { x: 0, y: 0 }; }
    const [x, y] = norm(w[0] - me[0], w[1] - me[1]); me[2] = Math.atan2(y, x); return { x, y };
  },
  score(d) { return { pts: d.pts.slice(), lab: d.pts.map(v => `${v} anahtar`) }; },
  snap(d, H) { return { g: d.G.join(''), p: d.p.map(q => [r1(q[0]), r1(q[1])]), keys: d.keys.map(k => k.slice(0, 4)), pts: d.pts.slice(), st: d.st.map(v => Math.max(0, r1(v - H.now))), pcd: d.pcd.map(v => Math.max(0, r1(v - H.now))), shiftIn: Math.max(0, r1(d.next - H.now)) }; },
  press(R) { if (R.me < 0 || R.phase !== 'play' || !R.own || (R.d.pcd || [])[R.me] > 0) return; R.local.punch = R.t; R.send({ k: 'p', h: +(R.own.h || 0).toFixed(2) }); },
  btnReady(R) { return !((R.d.pcd || [])[R.me] > 0); },
  draw(g, R) {
    const d = R.d, t = R.t, G = dlParse(d.g) || [];
    g.drawImage(scene('dlab'), 0, 0);
    for (let y = 0; y < DL_N; y++) for (let x = 0; x < DL_N; x++) {
      const c = G[dlIdx(x, y)], px = x * DL_T, py = y * DL_T;
      if (R.v3 && (c === '1' || c === 'c' || c === 'o')) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px - 2, py - 2, DL_T + 4, DL_T + 4); continue; }
      if (c === '1' || c === 'c' || c === 'o') {
        const blink = (c === 'c' || c === 'o'), k = c === 'c' ? .35 + .3 * Math.abs(Math.sin(t / 90)) : c === 'o' ? .6 + .3 * Math.sin(t / 90) : 1;
        const hh = c === 'c' ? 6 : c === 'o' ? 10 : 14;
        g.save(); g.globalAlpha = k;
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px + 3, py + 6, DL_T, DL_T);
        if (blink) { g.fillStyle = c === 'c' ? '#ff5a8a' : '#7fe3a0'; g.fillRect(px, py + hh - 14, DL_T + .5, DL_T + .5); } else MAT.tile(g, px, py + hh - 14, DL_T + .5, DL_T + .5, 0, '#6a5a9a', null, 0, 'stone', .6, x + y * 3);
        g.fillStyle = blink ? (c === 'c' ? '#ffb3cc' : '#c6ffd8') : '#9a88d0'; g.fillRect(px, py + hh - 14, DL_T + .5, 8);
        if (!blink) { g.strokeStyle = 'rgba(30,20,60,.4)'; g.lineWidth = 1; g.strokeRect(px + 4, py + 4, DL_T - 8, DL_T - 8); }
        g.restore();
        const below = y + 1 < DL_N ? G[dlIdx(x, y + 1)] : '1';
        if (STAND_HOOK && !blink && below !== '1') standUp(g, px + DL_T / 2, py + DL_T, g => {
          const fh = DL_T * .55, gr = g.createLinearGradient(0, py + DL_T - fh, 0, py + DL_T); gr.addColorStop(0, '#8676c0'); gr.addColorStop(1, '#4a3d78');
          g.fillStyle = gr; g.fillRect(px, py + DL_T - fh, DL_T + .5, fh); g.fillStyle = '#b4a6ea'; g.fillRect(px, py + DL_T - fh, DL_T + .5, 3);
          g.strokeStyle = 'rgba(30,20,60,.45)'; g.lineWidth = 1; g.strokeRect(px + .5, py + DL_T - fh + .5, DL_T - .5, fh - 1);
        });
      }
    }
    (d.keys || []).forEach(([id, x, y, v]) => { const bob = Math.sin(t / 220 + id) * 3; D.glow(g, x, y + bob, 26, v > 1 ? 'rgba(255,214,80,.6)' : 'rgba(255,240,180,.4)'); emoji(g, '🔑', x, y + bob, v > 1 ? 26 : 20); if (v > 1) D.text(g, '×3', x + 14, y - 12, 10, '#ffe14a', '#3a1500', `900 ${FONT_B}`); });
    const P = R.pos;
    P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => {
      const st = d.st && d.st[i] > 0;
      drawPawn(g, pawnOf(R, i, q[0], q[1], { s: .85, h: q[2], mood: st ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null }));
      if (st) for (let k = 0; k < 3; k++) { const a = t / 150 + k * TAU / 3; emoji(g, '⭐', q[0] + Math.cos(a) * 16, q[1] - 30 + Math.sin(a) * 5, 10); }
      D.text(g, `🗝️${(d.pts || [])[i] || 0}`, q[0], q[1] + 24, 11, '#fff', '#1b1036', `900 ${FONT_B}`);
    });
    if (d.shiftIn != null && d.shiftIn < DL_WARN + 100) D.text(g, 'LABİRENT DEĞİŞİYOR!', 300, 22, 18, '#ffb3cc', '#3a0a20');
  }
};
function shuffleA(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/* ================================================================== 19. YOKUŞ TRAFİĞİ */
/* Dünya 600 geniş, 4800 uzun; oyuncular alttan (y=4700) yukarı tırmanır. Yokuş şeritlere bölünmüş:
   yol şeritleri (araba/kamyon/motor, sağa ya da sola, hız şeride göre), çimen/dinlenme şeritleri.
   Yukarıdan aşağı yuvarlanan kütükler de var. Çarpınca geri savrulursun (yokuş aşağı itki + sersemleme).
   Kamera her cihazda kendi oyuncusunu dikeyde yumuşakça takip eder. Mesafe: başlangıçtan metre. */
const YK_H = 4800, YK_START = 4700, YK_PLAZA = 4570, YK_FIN = 170, YK_TUN = -20, YK_SPD = 205, YK_STUN = 950;
/* Trafik: 6 şerit; her araç tepedeki tünelden çıkıp yokuş aşağı oyunculara doğru iner, alttaki bariyerde durur.
   Takvim tohumdan üretilir → her istemci aynı trafiği aynı anda görür (yalnız seed + t0 eşitlenir). */
const YK_LX = k => 50 + k * 100;
const YK_DIM = { araba: [58, 90], kamyon: [62, 150], otobus: [68, 182], motor: [16, 50] };
const YK_COLS = ['#e8323c', '#2f7fe8', '#2bb860', '#f2c230', '#9b5de5', '#ff7a2a', '#f5f5f7', '#2a2d38'];
const ykSchedC = {};
function ykSched(seed) {
  if (ykSchedC[seed]) return ykSchedC[seed];
  const r = srnd(seed * 7 + 3), out = [];
  for (let ln = 0; ln < 6; ln++) {
    const lv = 300 + r() * 200;            // şeridin hızı: aynı şeritteki araçlar birbirine yetişmesin
    let t = -11000 + r() * 2500;
    while (t < 90000) {
      const prog = clamp(t / 55000, 0, 1), k = r();
      const type = k < .07 + prog * .05 ? 'otobus' : k < .2 + prog * .08 ? 'kamyon' : k < .34 ? 'motor' : 'araba';
      const sw = r() < .15 + prog * .12 ? { to: ln === 0 ? 1 : ln === 5 ? 4 : ln + (r() < .5 ? -1 : 1), at: 600 + r() * 3200 } : null;
      out.push({ ln, t, v: lv * (1 + prog * .3) * (.97 + r() * .06), type, col: YK_COLS[Math.floor(r() * YK_COLS.length)], sw });
      t += (2700 + r() * 3000) * (1 - prog * .25) * (type === 'otobus' || type === 'kamyon' ? 1.3 : 1);
    }
  }
  out.sort((x, y) => x.t - y.t); out.forEach((c, i) => { c.i = i; });
  return (ykSchedC[seed] = out);
}
// el: başlangıçtan beri geçen ms → yoldaki araçlar
function ykCarsAt(seed, el) {
  const S = ykSched(seed), out = [];
  for (const c of S) {
    if (c.t > el) break;
    const y = YK_TUN + c.v * (el - c.t) / 1000, [w, l] = YK_DIM[c.type];
    if (y > YK_PLAZA - l / 2 + 10) continue;
    let x = YK_LX(c.ln), dx = 0;
    if (c.sw && y > c.sw.at) { const u = clamp((y - c.sw.at) / 280, 0, 1), e = u * u * (3 - 2 * u); x += (YK_LX(c.sw.to) - x) * e; dx = u > 0 && u < 1 ? Math.sign(c.sw.to - c.ln) * 6 * u * (1 - u) : 0; }
    out.push({ x, y, w, l, v: c.v, type: c.type, col: c.col, i: c.i, dx });
  }
  return out;
}
window.__PTLV = { N: LV_N, T: LV_T, O: LV_O };
window.__PTHT = { L: HT_L, RR: HT_RR, R: HT_R };
window.__PTDL = { N: DL_N, T: DL_T };
window.__PTZL = { pos: (L, now) => zlPos(L, now) };
window.__PTMR = { N: MR_N, TS: MR_TS, O: MR_O, CN: MR_CN, FALL: MR_FALL, air: mrAir };
window.__PTTG = { ROCKS: TG_ROCKS, EYE: TG_EYE };
window.__PTHZ = { N: HZ_N, O: HZ_O, C: HZ_C, digs: [] };
window.__PTYK = { H: YK_H, START: YK_START, PLAZA: YK_PLAZA, FIN: YK_FIN, TUN: YK_TUN, carsAt: ykCarsAt };
const YK_NAME = { araba: 'Araba', kamyon: 'Kamyon', otobus: 'Otobüs', motor: 'Motor' };
const yokus = {
  id: 'yokus', name: 'Yokuş Trafiği', icon: '🚙', color: '#ffb627', kind: 'own', dur: 60, joy: true, btn: null, flat: 'v3',
  desc: 'Zirveye koş! Arabalar, kamyonlar, otobüsler ve motorlar yokuştan üstüne doğru iniyor; şerit değiştirerek aralarından sıyrıl. Çarpan seni aşağı savurur. Zirveye ilk çıkan kazanır, çıkamazsan en yükseğe ulaşan.',
  ctl: { touch: 'Sürükle: koş', key: 'WASD/oklar: koş' },
  proj: (x, y) => (window.__PT3M ? window.__PT3M.projYokus(x, y) : null),
  init(H) { const seed = rndi(1, 1e6); return { seed, t0: H.now, p: Array.from({ length: H.n }, (_, i) => [300 + (i - (H.n - 1) / 2) * 60, YK_START, 0]), pt: [], best: Array(H.n).fill(YK_START), st: Array(H.n).fill(0), kb: Array(H.n).fill(null), fin: Array(H.n).fill(0), bt: {} }; },
  start(d, H) { d.ts = H.now; },
  pos(d, pi, a, H) {
    if (H.now < d.st[pi] || d.kb[pi] || !Number.isFinite(+a.x)) return;
    const q = d.p[pi], last = d.pt[pi] || H.now, maxd = YK_SPD * clamp((H.now - last) / 1000, 0, 1.2) * 1.5 + 40, x = clamp(+a.x, 20, 580), y = clamp(+a.y, 80, YK_H - 40), dd = dist(x, y, q[0], q[1]);
    if (dd > maxd) { const k = maxd / dd; q[0] += (x - q[0]) * k; q[1] += (y - q[1]) * k; } else { q[0] = x; q[1] = y; } d.pt[pi] = H.now;
  },
  move(o, inp, dt, R) {
    const d = R && R.d; if (d && d.st && d.st[R.me] > 0) { o.mv = 0; o.vx = 0; o.vy = 0; const sp = d.p && d.p[R.me]; if (sp) { o.x = sp[0]; o.y = sp[1]; } return; }
    steer(o, inp.x, inp.y, YK_SPD, dt, -1e9, 1e9); o.x = clamp(o.x, 20, 580); o.y = clamp(o.y, 80, YK_H - 40);
  },
  tick(d, H) {
    const cars = ykCarsAt(d.seed, H.now - d.t0);
    d.p.forEach((q, j) => {
      if (d.kb[j]) { const k = d.kb[j], u = clamp((H.now - k.t) / 480, 0, 1), e = 1 - Math.pow(1 - u, 3); q[0] = clamp(k.x0 + k.dx * e, 20, 580); q[1] = clamp(k.y0 + k.dy * e, 80, YK_START); if (u >= 1) d.kb[j] = null; d.pt[j] = H.now; return; }
      if (d.fin[j]) return;
      d.best[j] = Math.min(d.best[j], q[1]);
      if (q[1] <= YK_FIN) { d.fin[j] = Math.max(1, H.now - (d.ts || d.t0)); H.emit({ t: 'mg', e: 'ykfin', pi: j }, `🏁 ${H.name(j)} zirvede!`); return; }
      if (H.now < d.st[j] || q[1] > YK_PLAZA) return;
      const c = cars.find(c => Math.abs(q[0] - c.x) < c.w / 2 + 11 && Math.abs(q[1] - c.y) < c.l / 2 + 10);
      if (c) { d.st[j] = H.now + YK_STUN; d.kb[j] = { t: H.now, x0: q[0], y0: q[1], dx: (q[0] < c.x ? -1 : 1) * 34, dy: 150 + c.v * .25 }; H.fx({ e: 'ykhit', pi: j, x: r1(q[0]), y: r1(q[1]), by: YK_NAME[c.type] }); }
    });
  },
  bot(d, pi, H) {
    const me = d.p[pi]; if (H.now < d.st[pi] || d.kb[pi] || d.fin[pi]) return { x: 0, y: 0 };
    const b = d.bt[pi] || (d.bt[pi] = { care: rnd(.75, 1.15), lane: -1 });
    if (me[1] > YK_PLAZA + 10) return { x: 0, y: -1 };
    const cars = ykCarsAt(d.seed, H.now - d.t0);
    const risk = lx => { let tt = 9; for (const c of cars) { if (Math.abs(c.x - lx) > c.w / 2 + 26) continue; const gap = me[1] - c.y - c.l / 2 - 14; if (Math.abs(me[1] - c.y) < c.l / 2 + 16) return 0; if (gap > 0) tt = Math.min(tt, gap / (c.v + 120)); } return tt; };
    const li = clamp(Math.round((me[0] - 50) / 100), 0, 5), here = risk(me[0]);
    let best = li, bs = -1; for (let k = Math.max(0, li - 1); k <= Math.min(5, li + 1); k++) { const v = risk(YK_LX(k)) - Math.abs(k - li) * .15 - Math.abs(k - 2.5) * .03; if (v > bs) { bs = v; best = k; } }
    const tx = YK_LX(best), sx = clamp((tx - me[0]) / 40, -1, 1);
    if (here > .75 * b.care) return { x: sx * .4, y: -1 };
    if (here > .4 * b.care) return { x: sx, y: -.5 };
    return { x: sx, y: here < .25 ? .6 : 0 };
  },
  done(d) { return d.fin.every(Boolean); },
  score(d) { return { pts: d.best.map((y, i) => (d.fin[i] ? 1e7 - d.fin[i] : YK_START - y)), lab: d.best.map((y, i) => (d.fin[i] ? `🏁 Zirve · ${(d.fin[i] / 1000).toFixed(1)} sn` : `${Math.round((YK_START - y) / 10)} m`)) }; },
  snap(d, H) { return { seed: d.seed, t0: d.t0, p: d.p.map(q => [r1(q[0]), r1(q[1])]), best: d.best.map(r1), st: d.st.map(v => Math.max(0, r1(v - H.now))), fin: d.fin.slice(), kbv: d.kb.map(k => (k ? 1 : 0)), now: H.now }; },
  draw(g, R) {
    const d = R.d, P = R.pos;
    const ok = R.v3 && window.__PT3M && window.__PT3M.yokus(g, R);
    if (!ok) ykDraw2D(g, R);
    // ilerleme göstergesi (sağ kenarda dikey çubuk) + metre
    D.rr(g, 572, 40, 14, 520, 7, 'rgba(0,0,0,.4)'); D.rr(g, 572, 40, 14, 18, 7, '#ffe14a');
    P.forEach((q, i) => { if (!q) return; const p = R.pl[i] || {}, u = 1 - clamp((q[1] - YK_FIN) / (YK_START - YK_FIN), 0, 1); D.circle(g, 579, 560 - u * 520, i === R.me ? 8 : 6, p.color || '#fff', '#fff', 2); });
    if (R.me >= 0 && P[R.me]) D.text(g, d.fin && d.fin[R.me] ? '🏁 ZİRVEDESİN!' : `${Math.max(0, Math.round((YK_START - P[R.me][1]) / 10))} m`, 300, 24, 20, '#fff', '#1b1036');
  }
};
// WebGL yoksa basit üstten görünüm
// 2B araç (yukarıdan, burnu aşağı = oyuncuya doğru): tekerler, kaporta, tavan, camlar, farlar; otobüs/kamyonda yan pencereler/kasa
function ykCar2D(g, c0) {
  const c = Object.assign({ k: c0.type }, c0), x = c.x, y = c.y, w = c.w, l = c.l, x0 = x - w / 2, y0 = y - l / 2, dk = shade(c.col, -.45);
  if (c.k !== 'motor') [[x0 - 3, y0 + l * .14], [x0 + w - 5, y0 + l * .14], [x0 - 3, y0 + l * .7], [x0 + w - 5, y0 + l * .7]].forEach(([a, b]) => D.rr(g, a, b, 8, l * .16, 3, '#16161c'));
  D.rr(g, x0, y0, w, l, c.k === 'motor' ? 7 : 11, c.col, dk, 2);
  if (c.k === 'motor') { D.rr(g, x - 3, y0 - 4, 6, 10, 3, '#16161c'); D.rr(g, x - 3, y0 + l - 6, 6, 10, 3, '#16161c'); D.circle(g, x, y - 2, 6, '#ffe0b0', '#333', 1.5); return; }
  if (c.k === 'kamyon') { D.rr(g, x0 + 3, y0 + 3, w - 6, l * .62, 5, shade(c.col, .18), dk, 1.5); for (let k = 1; k < 5; k++) g.fillRect(x0 + 5, y0 + 3 + k * l * .12, w - 10, 1.5); D.rr(g, x0 + 4, y0 + l * .7, w - 8, l * .26, 7, shade(c.col, -.15)); D.rr(g, x0 + 7, y0 + l * .86, w - 14, l * .08, 3, '#9fe0ff'); }
  else if (c.k === 'otobus') { D.rr(g, x0 + 4, y0 + 4, w - 8, l - 8, 8, shade(c.col, .15)); for (let k = 0; k < 6; k++) { D.rr(g, x0 + 1, y0 + 12 + k * (l - 30) / 6, 4, (l - 30) / 6 - 4, 1, '#9fe0ff'); D.rr(g, x0 + w - 5, y0 + 12 + k * (l - 30) / 6, 4, (l - 30) / 6 - 4, 1, '#9fe0ff'); } D.rr(g, x0 + 6, y0 + l - 18, w - 12, 12, 4, '#9fe0ff'); }
  else { D.rr(g, x0 + 5, y0 + l * .18, w - 10, l * .62, 9, shade(c.col, .2)); D.rr(g, x0 + 7, y0 + l * .62, w - 14, l * .17, 5, '#9fe0ff'); D.rr(g, x0 + 8, y0 + l * .2, w - 16, l * .1, 4, '#7fb8d6'); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x0 + 8, y0 + l * .34, w - 16, 2); }
  D.circle(g, x0 + 8, y0 + l - 4, 4, '#fff8c0'); D.circle(g, x0 + w - 8, y0 + l - 4, 4, '#fff8c0'); g.fillStyle = 'rgba(255,248,190,.16)'; g.beginPath(); g.moveTo(x0 + 4, y0 + l); g.lineTo(x0 + w - 4, y0 + l); g.lineTo(x0 + w + 10, y0 + l + 40); g.lineTo(x0 - 10, y0 + l + 40); g.fill();
  D.rr(g, x0 + 4, y0 + 1, 8, 4, 2, '#d22'); D.rr(g, x0 + w - 12, y0 + 1, 8, 4, 2, '#d22');
}
function ykDraw2D(g, R) {
  const d = R.d, P = R.pos, focus = R.me >= 0 && P[R.me] ? P[R.me][1] : Math.min(...P.map(q => q[1]));
  const cy = clamp(focus - 380, -60, YK_H - 600);
  g.save(); g.translate(0, -cy);
  g.fillStyle = '#4a4a55'; g.fillRect(0, cy, 600, 600); MAT.over(g, [0, cy, 600, 600, 0], 'asphalt', .6, { bevel: 0 });
  g.fillStyle = 'rgba(255,255,255,.6)'; for (let k = 1; k < 6; k++) for (let y = Math.floor(cy / 90) * 90; y < cy + 620; y += 90) g.fillRect(k * 100 - 2, y, 4, 46);
  g.fillStyle = '#b89a80'; g.fillRect(0, YK_PLAZA, 600, 400); for (let x = 0; x < 600; x += 30) { g.fillStyle = (x / 30) % 2 ? '#fff' : '#111'; g.fillRect(x, YK_FIN - 12, 30, 12); }
  ykCarsAt(d.seed, R.now - (d.t0 || R.now)).forEach(c => { if (c.y < cy - 200 || c.y > cy + 800) return; D.shadow(g, c.x + 4, c.y + c.l / 2, c.w / 2, 6, .35); ykCar2D(g, c); });
  P.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([q, i]) => { const st = d.st && d.st[i] > 0; drawPawn(g, pawnOf(R, i, q[0], q[1], { h: q[2], mood: st ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(R.t / 85 + i)) * 3 : 0, ring: i === R.me ? '#fff' : null })); });
  g.restore();
}

/* ================================================================== 20. YILAN YARIŞI */
/* Her oyuncu sürekli ilerleyen bir yılan. Joystick ile dönüş (dönüş hızı sınırlı), HIZ ile kısa atak.
   Elma yiyen uzar. Baş, rakip gövdesine değerse yılan elenir (çite değen seker) ve gövdesi elmaya dönüşür.
   Kafa kafaya çarpışmada ikisi de elenir. Son kalan (ya da süre bitince en uzun) kazanır. */
const YL_LO = 22, YL_HI = 578, YL_V = 104, YL_TURN = 4.4, YL_STEP = 7, YL_HR = 9, YL_BR = 8, YL_BOOST = 750, YL_BCD = 2600;
const YL_GR = new WeakMap();
function ylPath(sn) { let L = 0; for (let k = sn.b.length - 1; k > 0; k--) L += dist(sn.b[k][0], sn.b[k][1], sn.b[k - 1][0], sn.b[k - 1][1]); return L; }
const yilan = {
  id: 'yilan', name: 'Yılan Yarışı', icon: '🐍', color: '#2bd96b', kind: 'phys', dur: 60, joy: true, btn: 'HIZ', angIdx: -1, flat: 'v3',
  proj: (x, y) => (window.__PT3M ? window.__PT3M.projYilan(x, y) : null),
  desc: 'Yılanını yönlendir, elmaları yiyip uza! Başın başka bir yılanın gövdesine değerse elenirsin (çite çarpan yılan seker). Rakiplerin önünü kes. Son kalan ya da en uzun yılan kazanır.',
  ctl: { touch: 'Sürükle: yön · HIZ: atak', key: 'WASD/oklar: yön · Boşluk: atak' },
  init(H) {
    const s = startRing(H.n, 190).map(([x, y], i) => { const a = Math.atan2(300 - y, 300 - x) + 1.35; const b = []; for (let k = 0; k < 12; k++) b.push([x - Math.cos(a) * k * YL_STEP, y - Math.sin(a) * k * YL_STEP]); return { x, y, a, b: b.reverse(), len: 90, al: 1, bo: 0, cd: 0, eat: 0, dt: 0 }; });
    return { s, ap: [], an: 0, anext: 0, order: [] };
  },
  start(d, H) { d.anext = H.now; d.t0 = H.now; },
  tick(d, H, dt) {
    const v0 = YL_V * (1 + H.el * .5);
    d.s.forEach((sn, i) => {
      if (!sn.al) return;
      const inp = H.inp(i), m = Math.hypot(inp.x || 0, inp.y || 0);
      if (m > .3) { const want = Math.atan2(inp.y, inp.x); sn.a += clamp(wrapA(want - sn.a), -YL_TURN * dt, YL_TURN * dt); }
      if (H.press(i) && H.now >= sn.cd) { sn.bo = H.now + YL_BOOST; sn.cd = H.now + YL_BCD; }
      const v = v0 * (H.now < sn.bo ? 1.85 : 1);
      sn.x += Math.cos(sn.a) * v * dt; sn.y += Math.sin(sn.a) * v * dt;
      // duvar öldürmez: çite değen yılan seker (yansır)
      if (sn.x < YL_LO) { sn.x = YL_LO; sn.a = Math.PI - sn.a; } else if (sn.x > YL_HI) { sn.x = YL_HI; sn.a = Math.PI - sn.a; }
      if (sn.y < YL_LO) { sn.y = YL_LO; sn.a = -sn.a; } else if (sn.y > YL_HI) { sn.y = YL_HI; sn.a = -sn.a; }
      const last = sn.b[sn.b.length - 1]; if (dist(last[0], last[1], sn.x, sn.y) >= YL_STEP) sn.b.push([sn.x, sn.y]);
      while (sn.b.length > 3 && ylPath(sn) > sn.len) sn.b.shift();
    });
    // çarpışmalar
    const dead = new Set(), safe0 = H.now - (d.t0 || H.now) < 2000;   // açılışta 2 sn dokunulmazlık
    d.s.forEach((sn, i) => {
      if (!sn.al || safe0) return;
      d.s.forEach((o, j) => {
        if (j === i || !o.al) return;
        if (dist(sn.x, sn.y, o.x, o.y) < YL_HR * 2) { dead.add(i); dead.add(j); return; }
        for (let k = 0; k < o.b.length - 1; k++) { const p = o.b[k]; if (Math.abs(p[0] - sn.x) < 20 && Math.abs(p[1] - sn.y) < 20 && dist(p[0], p[1], sn.x, sn.y) < YL_HR + YL_BR - 2) { dead.add(i); d.s[j].kill = (d.s[j].kill || 0) + 1; return; } }
      });
    });
    dead.forEach(i => {
      const sn = d.s[i]; sn.al = 0; sn.dt = H.now; d.order.push(i);
      for (let k = 0; k < sn.b.length; k += 5) if (d.ap.length < 40) d.ap.push([++d.an, r1(clamp(sn.b[k][0], 40, 560)), r1(clamp(sn.b[k][1], 40, 560)), 0]);
      H.emit({ t: 'mg', e: 'ylout', pi: i, x: r1(sn.x), y: r1(sn.y) }, `🐍 ${H.name(i)} çarptı, elendi!`);
    });
    // elmalar
    if (H.now >= d.anext && d.ap.length < 3 + Math.ceil(H.n / 2)) { d.ap.push([++d.an, rndi(50, 550), rndi(50, 550), Math.random() < .15 ? 1 : 0]); d.anext = H.now + 900; }
    d.s.forEach((sn, i) => { if (!sn.al) return; for (let k = d.ap.length - 1; k >= 0; k--) { const a = d.ap[k]; if (dist(a[1], a[2], sn.x, sn.y) < 18) { sn.len += a[3] ? 60 : 24; sn.eat++; d.ap.splice(k, 1); H.fx({ e: 'yleat', pi: i, x: a[1], y: a[2], g: a[3] }); } } });
  },
  bot(d, pi, H) {
    const sn = d.s[pi]; if (!sn.al) return null;
    // tüm gövde noktaları için bu tick'e özel 24 px ızgara (her yönü her noktayla tek tek kıyaslamak ana bilgisayarı yoruyordu)
    let GRc = YL_GR.get(d); if (!GRc || GRc.t !== H.now) { const m = new Map(); d.s.forEach((o, j) => { if (!o.al) return; for (let k = 0; k < o.b.length; k += 2) { const key = (Math.floor(o.b[k][0] / 24) << 8) | Math.floor(o.b[k][1] / 24); let l = m.get(key); if (!l) m.set(key, l = []); l.push(j, o.b[k][0], o.b[k][1]); } }); GRc = { t: H.now, m }; YL_GR.set(d, GRc); }
    const GR = GRc.m, bodyHit = (x, y) => { const cx = Math.floor(x / 24), cy = Math.floor(y / 24); for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const l = GR.get(((cx + ox) << 8) | (cy + oy)); if (!l) continue; for (let q = 0; q < l.length; q += 3) if (l[q] !== pi && Math.abs(l[q + 1] - x) < 18 && Math.abs(l[q + 2] - y) < 18) return true; } return false; };
    const free = ang => {
      let L = 0;
      for (let st = 12; st <= 170; st += 12) {
        const x = sn.x + Math.cos(ang) * st, y = sn.y + Math.sin(ang) * st;
        if (x < YL_LO + 6 || x > YL_HI - 6 || y < YL_LO + 6 || y > YL_HI - 6) break;
        let hit = false;
        for (let j = 0; j < d.s.length && !hit; j++) { const o = d.s[j]; if (j === pi || !o.al) continue; if (dist(o.x, o.y, x, y) < 30) hit = true; else { const ox = o.x + Math.cos(o.a) * st, oy = o.y + Math.sin(o.a) * st; if (dist(ox, oy, x, y) < 44) hit = true; } }
        if (!hit && bodyHit(x, y)) hit = true;
        if (hit) break; L = st;
      }
      return L;
    };
    let tgt = null, bd = 1e9; d.ap.forEach(a => { const dd = dist(a[1], a[2], sn.x, sn.y) - (a[3] ? 80 : 0); if (dd < bd) { bd = dd; tgt = a; } });
    let best = sn.a, bs = -1e9;
    for (const da of [0, -.35, .35, -.7, .7, -1.1, 1.1, -1.6, 1.6]) {
      const a = sn.a + da, f = free(a);
      let sc = f * 1.4 - Math.abs(da) * 8;
      d.s.forEach((o, j) => { if (j === pi || !o.al) return; const dd = dist(o.x, o.y, sn.x, sn.y); if (dd < 160) { const to = Math.atan2(o.y - sn.y, o.x - sn.x); sc -= Math.max(0, Math.cos(wrapA(to - a))) * (160 - dd) * 1.2; } });
      if (tgt && f > 60) { const want = Math.atan2(tgt[2] - sn.y, tgt[1] - sn.x); sc += Math.cos(wrapA(want - a)) * 60; }
      if (sc > bs) { bs = sc; best = a; }
    }
    const o = { x: Math.cos(best), y: Math.sin(best) };
    if (tgt && bd < 120 && free(sn.a) > 120 && Math.random() < .03) o.press = true;
    return o;
  },
  done(d, H) { const al = d.s.filter(s => s.al).length; return al === 0 || (H.n > 1 && al <= 1); },
  score(d) { return { pts: d.s.map(sn => (sn.al ? 100000 + sn.len : (sn.dt - (d.t0 || 0)) / 100 + sn.eat * .01)), lab: d.s.map(sn => `${sn.al ? 'Hayatta' : `${Math.round((sn.dt - (d.t0 || 0)) / 1000)} sn dayandı`} · ${sn.eat} elma`) }; },
  snap(d, H) {
    return { s: d.s.map(sn => { const f = []; for (let k = 0; k < sn.b.length; k += 2) f.push(r1(sn.b[k][0]), r1(sn.b[k][1])); f.push(r1(sn.x), r1(sn.y)); return [r1(sn.x), r1(sn.y), +sn.a.toFixed(3), sn.al, H.now < sn.bo ? 1 : 0, f, Math.max(0, r1(sn.cd - H.now)), Math.round(sn.len), Math.round(YL_V * (1 + H.el * .5) * (H.now < sn.bo ? 1.85 : 1))]; }), ap: d.ap.map(a => a.slice()) };
  },
  // akıcı görüntü: iki anlık görüntü arasında baş konumu/açısı ara değerlenir; kendi yılanın ise en son görüntüden
  // joystick yönüne göre ileri tahmin edilir (gecikme hissi kalkar)
  interp(A, B, u, C) {
    if (!Array.isArray(B.s)) return B; const out = Object.assign({}, B);
    out.s = B.s.map((sb, i) => { const sa = (A.s || [])[i];
      if (i === C.me && sb[3]) { const L = (C.last.s || [])[i] || sb; if (!L[3]) return L; let x = L[0], y = L[1], a = L[2]; const v = L[8] || YL_V, inp = C.inp || {}, m = Math.hypot(inp.x || 0, inp.y || 0), f = L[5].slice(), st = 1 / 60;
        for (let tt = 0; tt < C.ahead; tt += st) { if (m > .3) a += clamp(wrapA(Math.atan2(inp.y, inp.x) - a), -YL_TURN * st, YL_TURN * st); x += Math.cos(a) * v * st; y += Math.sin(a) * v * st; const lx = f[f.length - 2], ly = f[f.length - 1]; if (Math.hypot(x - lx, y - ly) > 5) f.push(x, y); }
        f.push(x, y); const r = L.slice(); r[0] = x; r[1] = y; r[2] = a; r[5] = f; return r; }
      if (C.ex > 0 && sb[3]) { const v = sb[8] || YL_V, x = sb[0] + Math.cos(sb[2]) * v * C.ex, y = sb[1] + Math.sin(sb[2]) * v * C.ex, f = sb[5].slice(); f.push(x, y); const r = sb.slice(); r[0] = x; r[1] = y; r[5] = f; return r; }
      if (!sa || !sb[3] || !sa[3]) return sb;
      const x = sa[0] + (sb[0] - sa[0]) * u, y = sa[1] + (sb[1] - sa[1]) * u, a = sa[2] + wrapA(sb[2] - sa[2]) * u, f = sa[5].slice(); f.push(x, y);
      const r = sb.slice(); r[0] = x; r[1] = y; r[2] = a; r[5] = f; return r; });
    return out;
  },
  btnReady(R) { const s = R.d.s && R.d.s[R.me]; return s && s[3] && !s[6]; },
  draw(g, R) {
    if (R.v3 && window.__PT3M && window.__PT3M.yilan(g, R)) return;
    const d = R.d, t = R.t;
    g.drawImage(scene('yilan'), 0, 0);
    (d.ap || []).forEach(([id, x, y, gold]) => { const b = Math.sin(t / 250 + id) * 2; D.shadow(g, x, y + 10, 10, 4, .3); if (gold) D.glow(g, x, y + b, 26, 'rgba(255,214,80,.6)'); emoji(g, gold ? '🌟' : '🍎', x, y + b, gold ? 22 : 18); });
    const longest = (d.s || []).reduce((b, s, i) => (s[3] && (b < 0 || s[7] > d.s[b][7]) ? i : b), -1);
    (d.s || []).forEach((sn, i) => {
      const [hx, hy, a, al, bo, f] = sn, p = R.pl[i] || {}, c = al ? (p.color || '#2bd96b') : '#6d6577', dk = shade(c, -.45), lt = shade(c, .35);
      const n = f.length / 2; if (n < 2) return;
      // tek parça gövde: kuyruktan başa kalınlaşan kesintisiz şerit
      const path = (off) => { g.beginPath(); for (let k = 0; k < n; k++) { const x = f[2 * k] + off, y = f[2 * k + 1] + off; k ? g.lineTo(x, y) : g.moveTo(x, y); } };
      g.save(); if (!al) g.globalAlpha = .4; g.lineCap = 'round'; g.lineJoin = 'round';
      const seg = (from, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let k = from; k < n; k++) { const x = f[2 * k], y = f[2 * k + 1]; k === from ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
      g.save(); g.translate(3, 4); g.globalAlpha *= .25; seg(0, YL_BR * 2, '#000'); g.restore();
      const steps = 5; for (let s2 = 0; s2 < steps; s2++) { const from = Math.floor(n * s2 / (steps + 1)); seg(from, YL_BR * 2 * (.45 + .55 * (s2 + 1) / steps) + 2.5, dk); }
      for (let s2 = 0; s2 < steps; s2++) { const from = Math.floor(n * s2 / (steps + 1)); seg(from, YL_BR * 2 * (.45 + .55 * (s2 + 1) / steps) - 1, c); }
      g.setLineDash([3, 9]); seg(Math.floor(n * .15), YL_BR * .9, lt); g.setLineDash([]);
      if (bo) { g.globalAlpha = .35; seg(Math.max(0, n - 8), YL_BR * 3.2, lt); g.globalAlpha = al ? 1 : .4; }
      g.translate(hx, hy); g.rotate(a);
      D.ell(g, 2, 0, YL_HR + 4, YL_HR + 1, c, 0, dk, 2);
      [-1, 1].forEach(s3 => { D.circle(g, 5, s3 * 5.5, 4, '#fff', dk, 1); D.circle(g, 6.5, s3 * 5.5, 2, '#1b1036'); });
      if (al && Math.sin(t / 180 + i) > .4) { g.strokeStyle = '#ff3b5c'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 0); g.lineTo(21, 0); g.lineTo(24, -3); g.moveTo(21, 0); g.lineTo(24, 3); g.stroke(); }
      g.restore();
      if (al) { emoji(g, ANIMAL_EMOJI[p.an] || '🙂', hx, hy - 22, 14); if (i === longest) emoji(g, '👑', hx, hy - 38, 14); if (i === R.me) D.text(g, 'SEN', hx, hy + 22, 11, '#fff', '#1b1036', `900 ${FONT_B}`); }
      else emoji(g, '💀', hx, hy - 18, 16);
    });
  }
};

const GAMES = { buzsumo, hazine, lazer, bomba, meyve, hafiza, refleks, kule, araba, pompa, lav, balon, hedef, tepe, su: sukavgasi, mermi, zlazer: zemin, dlab: labir, yokus, yilan };
window.__PTMINI = { MAT, PROP, standUp: (g, x, y, fn) => standUp(g, x, y, fn), setPawnHook: f => { PAWN_HOOK = f; }, setStandHook: f => { STAND_HOOK = f; }, scene, vign, GAMES, ORDER: Object.keys(GAMES), D, shade, mix, drawPawn, emoji, ANIMALS, ANIMAL_EMOJI, ANIMAL_NAME, W: WW, H: WH, FONT_B, FONT_D, rrPath,
  _t: { lzAngle, lzArms, lzTheta, cellAt, cheb, klX, LZ_AIR, LZ_LAG } };
})();
