/* =====================================================================
   PARTİ TAHTASI · ANA HARİTA: FANTASTİK ADA
   Tek parça büyük ada. Sıra: (1) dünya geometrisi: kıyı, yükseltiler, nehirler,
   geçitler → (2) altı bölge → (3) yollar ve bölgeye göre kareler → (4) ayakta
   duran modeller → (5) canlı katman (su, lav, kar, ateş böceği, fener, gemi…).
   Oyun kuralları değişmez: yalnız tahta tanımı (kareler/yollar) ve çizim buradadır.
   partitahtasi.js bu dosyayı window.__PTADA üzerinden kullanır.
   ===================================================================== */
(() => {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

/* ------------------------------------------------------------ 1. DÜNYA GEOMETRİSİ */
const COAST = [[150, 250], [270, 110], [480, 60], [700, 32], [950, 28], [1200, 48], [1420, 110], [1545, 250], [1585, 470], [1570, 720], [1510, 900], [1385, 1010], [1150, 1058], [900, 1066], [700, 1058], [520, 1040], [300, 1015], [140, 948], [64, 790], [56, 560], [82, 390]];
// yükseltiler: [poligon, yükseklik, üst renk(ler), yamaç rengi] — arkadan öne çizilir
const SNOW = [[560, 58], [700, 30], [960, 28], [1095, 62], [1105, 205], [1040, 252], [860, 272], [700, 266], [585, 242], [540, 150]];
const ANCIENT = [[1112, 56], [1300, 64], [1440, 140], [1462, 278], [1350, 372], [1205, 338], [1118, 276]];
const FOREST = [[118, 282], [248, 146], [452, 112], [548, 165], [596, 278], [566, 392], [470, 442], [330, 590], [250, 700], [140, 694], [86, 520]];
const VOLC = [[1336, 392], [1452, 262], [1562, 330], [1580, 560], [1556, 800], [1476, 922], [1336, 968], [1232, 912], [1262, 760], [1300, 610], [1290, 470]];
const TOWN = (() => { const o = []; for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; o.push([800 + Math.cos(a) * (300 + 18 * Math.sin(a * 3)), 505 + Math.sin(a) * (180 + 12 * Math.cos(a * 2))]); } return o; })();
const START = (() => { const o = []; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; o.push([800 + Math.cos(a) * 150, 912 + Math.sin(a) * 86]); } return o; })();
const BEACH = [[64, 770], [170, 706], [330, 732], [560, 830], [652, 930], [610, 1046], [300, 1020], [140, 952]];
const LAGOON = [[350, 640], [470, 612], [585, 690], [548, 786], [420, 800], [342, 724]];
const PLATEAUS = [
  { id: 'snow', pts: SNOW, h: 46, top: ['#f4f9ff', '#d6e6f7'], side: '#7d8fab' },
  { id: 'ancient', pts: ANCIENT, h: 40, top: ['#8fbf62', '#6e9e48'], side: '#7d6a52' },
  { id: 'forest', pts: FOREST, h: 26, top: ['#4f9c3e', '#2f7a33'], side: '#6b5a44' },
  { id: 'volcano', pts: VOLC, h: 30, top: ['#5a3430', '#2e1c1c'], side: '#201414' },
  { id: 'town', pts: TOWN, h: 14, top: ['#d8c9a6', '#bba982'], side: '#8a7a60' },
  { id: 'harbor', pts: BEACH, h: 6, top: ['#f6e2ad', '#e9cd8b'], side: '#b89a62' },
  { id: 'start', pts: START, h: 34, top: ['#cbbb98', '#a99a78'], side: '#6b6258' }
];
const PL = {}; PLATEAUS.forEach(p => { PL[p.id] = p; });
// nehirler (kar erimesi ve tapınak suyu) ile lav akıntıları ve uçurum yarığı
const RIVERS = [
  [[652, 258], [610, 330], [540, 400], [490, 470], [470, 560], [455, 640]],
  [[1192, 336], [1206, 430], [1238, 560], [1252, 700], [1214, 850], [1168, 960], [1150, 1070]]
];
const LAVA = [
  [[1466, 360], [1430, 470], [1468, 600], [1452, 740], [1400, 880], [1352, 962]],
  [[1500, 360], [1540, 500], [1534, 660], [1560, 790]]
];
const CHASM = [[1108, 52], [1104, 150], [1112, 280]];
const FALLS = [[652, 248, 46, 26], [494, 438, 26, 22], [1192, 326, 40, 22], [1170, 960, 40, 26]];   // x, y, yükseklik, genişlik

/* ------------------------------------------------------------ 3. OYUN YOLLARI (tahta tanımı) */
// Saat yönünde ana tur + 4 dal: kasaba kavşağı, saat kulesi yolu, başlangıç caddesi, liman iskelesi
const def = {
  name: 'Fantastik Ada', icon: '🏝️',
  loop: {
    pts: [[800, 930], [620, 960], [470, 930], [330, 860], [230, 760], [180, 620], [200, 470], [270, 330], [390, 230], [560, 200], [720, 150], [880, 120], [1020, 160], [1150, 200], [1290, 260], [1380, 380], [1420, 520], [1440, 680], [1380, 830], [1240, 920], [1060, 960]],
    types: 'Skikstklipkhtkilktkihlktgktikltkhkiktkk'
  },
  branches: [
    { from: [200, 470], to: [1420, 520], pts: [[380, 480], [560, 500], [800, 520], [1040, 500], [1220, 520]], types: 'kitlkspkhkilk' },
    { from: [880, 120], to: [800, 520], pts: [[860, 260], [820, 380]], types: 'tkik', joinBranch: true },
    { from: [800, 930], to: [800, 520], pts: [[800, 800], [800, 660]], types: 'kihk', joinBranch: true },
    { from: [470, 930], to: [180, 620], pts: [[380, 1010], [230, 1000], [100, 860], [96, 720]], types: 'kitkilk' }
  ]
};

/* ------------------------------------------------------------ yardımcılar */
function inPoly(x, y, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function regionAt(x, y) {
  if (inPoly(x, y, START)) return 'start';
  if (inPoly(x, y, TOWN)) return 'town';
  if (inPoly(x, y, SNOW)) return 'snow';
  if (inPoly(x, y, ANCIENT)) return 'ancient';
  if (inPoly(x, y, VOLC)) return 'volcano';
  if (inPoly(x, y, FOREST)) return 'forest';
  if (inPoly(x, y, BEACH) || y > 960) return 'harbor';
  return 'meadow';
}
function heightAt(x, y) { const r = regionAt(x, y); return r === 'meadow' ? 0 : PL[r] ? PL[r].h : 0; }
function poly(g, P, dy = 0) { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y + dy) : g.moveTo(x, y + dy))); g.closePath(); }
function smoothPoly(g, P, dy = 0) {   // yumuşatılmış kapalı eğri
  const n = P.length; g.beginPath();
  for (let i = 0; i <= n; i++) { const a = P[i % n], b = P[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + dy; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(a[0], a[1] + dy, mx, my); }
  g.closePath();
}
function segInt(a, b, c, d) {   // iki doğru parçasının kesişimi
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t, t] : null;
}
function speckle(g, P, n, cols, rmin, rmax, rnd, dy = 0) { g.save(); smoothPoly(g, P, dy); g.clip(); let xs = 1e9, ys = 1e9, xe = -1e9, ye = -1e9; P.forEach(([x, y]) => { xs = Math.min(xs, x); ys = Math.min(ys, y); xe = Math.max(xe, x); ye = Math.max(ye, y); }); for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.arc(xs + rnd() * (xe - xs), ys + rnd() * (ye - ys) + dy, rmin + rnd() * (rmax - rmin), 0, TAU); g.fill(); } g.restore(); }

// küçük görüntü önbelleği: karmaşık modeller bir kez çizilir, sonra resim olarak kullanılır
const SPR = {};
function sprite(key, w, h, ax, ay, fn) {
  let s = SPR[key];
  if (!s) { const k = 2, c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext('2d'); g.scale(k, k); g.translate(ax, ay); fn(g); s = SPR[key] = { c, w, h, ax, ay }; }
  return s;
}
const drawSpr = (g, s, x, y, sc = 1) => g.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, s.w * sc, s.h * sc);

/* ------------------------------------------------------------ 4. MODELLER (ayakta duran) */
let H = null;   // partitahtasi.js'ten gelen yardımcılar (D, emoji, shade, mulberry…)
const shade = (c, t) => H.shade(c, t);
function treeM(g, s, col) {
  const D = H.D; D.ell(g, 0, 0, 22 * s, 7 * s, 'rgba(0,0,0,.25)');
  g.fillStyle = '#6b4423'; g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(-3 * s, -30 * s); g.lineTo(3 * s, -30 * s); g.lineTo(5 * s, 0); g.closePath(); g.fill();
  [[0, -46, 24], [-15, -36, 16], [15, -37, 17], [0, -62, 17]].forEach(([x, y, r], i) => D.circle(g, x * s, y * s, r * s, i === 3 ? shade(col, .18) : i ? shade(col, -.08) : col));
  D.circle(g, -7 * s, -54 * s, 6 * s, 'rgba(255,255,255,.18)');
}
function pineM(g, s, snow) {
  const D = H.D; D.ell(g, 0, 0, 16 * s, 5 * s, 'rgba(0,0,0,.25)');
  g.fillStyle = '#5a3a22'; g.fillRect(-3 * s, -10 * s, 6 * s, 10 * s);
  [[-8, 30, 20], [-24, 24, 16], [-38, 18, 12]].forEach(([y, w, h]) => { g.fillStyle = '#2f6b45'; g.beginPath(); g.moveTo(-w / 2 * s, y * s); g.lineTo(0, (y - h * 1.5) * s); g.lineTo(w / 2 * s, y * s); g.closePath(); g.fill(); if (snow) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-w / 4 * s, (y - h * .8) * s); g.lineTo(0, (y - h * 1.5) * s); g.lineTo(w / 4 * s, (y - h * .8) * s); g.closePath(); g.fill(); } });
}
function palmM(g, s) {
  const D = H.D; D.ell(g, 6 * s, 0, 22 * s, 6 * s, 'rgba(0,0,0,.25)');
  g.strokeStyle = '#8a5a2a'; g.lineWidth = 7 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(12 * s, -26 * s, 4 * s, -56 * s); g.stroke();
  for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * .62; g.strokeStyle = k % 2 ? '#2f9a4a' : '#3fb85a'; g.lineWidth = 7 * s; g.beginPath(); g.moveTo(4 * s, -56 * s); g.quadraticCurveTo(4 * s + Math.cos(a) * 22 * s, -56 * s + Math.sin(a) * 22 * s - 8 * s, 4 * s + Math.cos(a) * 38 * s, -50 * s + Math.sin(a) * 30 * s + 10 * s); g.stroke(); }
  D.circle(g, 2 * s, -52 * s, 4 * s, '#6b4423'); D.circle(g, 8 * s, -50 * s, 4 * s, '#6b4423');
}
function houseM(g, w, h, wall, roof, s = 1) {
  const D = H.D; w *= s; h *= s;
  D.ell(g, 0, 2, w * .62, 8 * s, 'rgba(0,0,0,.25)');
  // yan yüz (derinlik)
  g.fillStyle = shade(wall, -.25); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2 + 12 * s, -8 * s); g.lineTo(w / 2 + 12 * s, -h - 8 * s); g.lineTo(w / 2, -h); g.closePath(); g.fill();
  D.rr(g, -w / 2, -h, w, h, 2, wall, shade(wall, -.35), 1.5);
  // kirişler
  g.strokeStyle = shade(wall, -.45); g.lineWidth = 2 * s; g.beginPath(); g.moveTo(-w / 2, -h * .55); g.lineTo(w / 2, -h * .55); g.stroke();
  D.rr(g, -6 * s, -16 * s, 12 * s, 16 * s, 3, '#6b3f22', '#3a2010', 1);
  [[-w * .3, -h * .78], [w * .3, -h * .78], [-w * .3, -h * .3], [w * .3, -h * .3]].forEach(([x, y]) => { if (Math.abs(x) < 8 * s && y > -h * .5) return; D.rr(g, x - 5 * s, y - 5 * s, 10 * s, 9 * s, 2, '#ffe59a', '#5a3a22', 1.2); });
  // çatı
  g.fillStyle = roof; g.beginPath(); g.moveTo(-w / 2 - 6 * s, -h); g.lineTo(-w * .1, -h - 24 * s); g.lineTo(w / 2 + 12 * s, -h - 32 * s + 8 * s); g.lineTo(w / 2 + 18 * s, -h - 8 * s); g.closePath(); g.fill();
  g.fillStyle = shade(roof, -.25); g.beginPath(); g.moveTo(-w / 2 - 6 * s, -h); g.lineTo(-w * .1, -h - 24 * s); g.lineTo(-w * .1 + 4, -h - 22 * s); g.lineTo(-w / 2 + 2, -h + 1); g.closePath(); g.fill();
  g.strokeStyle = shade(roof, -.35); g.lineWidth = 1.2; for (let k = 1; k < 4; k++) { const y = -h - k * 6 * s; g.beginPath(); g.moveTo(-w / 2 + k * 6 * s, y); g.lineTo(w / 2 + 10 * s, y - 6 * s + k); g.stroke(); }
  g.fillStyle = '#7a6a5a'; g.fillRect(w * .18, -h - 30 * s, 7 * s, 12 * s);
}
function clockTowerM(g) {
  const D = H.D;
  D.ell(g, 0, 2, 46, 12, 'rgba(0,0,0,.3)');
  g.fillStyle = '#8a7a64'; g.beginPath(); g.moveTo(26, 0); g.lineTo(38, -8); g.lineTo(38, -150); g.lineTo(26, -142); g.closePath(); g.fill();
  D.rr(g, -26, -142, 52, 142, 3, '#c9b48e', '#6b5a44', 2);
  for (let y = -130; y < 0; y += 16) { g.strokeStyle = 'rgba(90,70,50,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-26, y); g.lineTo(26, y); g.stroke(); }
  D.rr(g, -9, -24, 18, 24, 8, '#5a3a22');
  D.circle(g, 0, -104, 18, '#fff8e6', '#5a4a3a', 3);
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.fillStyle = '#3a2a1a'; g.fillRect(Math.cos(a) * 14 - 1, -104 + Math.sin(a) * 14 - 1, 2, 2); }
  D.rr(g, -30, -150, 60, 10, 3, '#a89474', '#6b5a44', 1.5);
  g.fillStyle = '#c0583a'; g.beginPath(); g.moveTo(-32, -150); g.lineTo(0, -214); g.lineTo(40, -158); g.closePath(); g.fill();
  g.fillStyle = '#9a4028'; g.beginPath(); g.moveTo(0, -214); g.lineTo(40, -158); g.lineTo(32, -150); g.closePath(); g.fill();
  g.strokeStyle = '#ffd34a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -214); g.lineTo(0, -228); g.stroke(); H.D.circle(g, 0, -230, 3, '#ffd34a');
}
function stallM(g, col) {
  const D = H.D; D.ell(g, 0, 2, 30, 7, 'rgba(0,0,0,.25)');
  D.rr(g, -24, -18, 48, 18, 3, '#8a5a2a', '#4a2a10', 1.5);
  ['#ff6b6b', '#ffd34a', '#7dff5a', '#ff9a3c'].forEach((c, k) => H.D.circle(g, -16 + k * 10, -20, 4, c));
  g.strokeStyle = '#5a3a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, -18); g.lineTo(-22, -44); g.moveTo(22, -18); g.lineTo(22, -44); g.stroke();
  for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#ffffff' : col; g.beginPath(); g.moveTo(-28 + k * 9.4, -42); g.lineTo(-28 + (k + 1) * 9.4, -42); g.lineTo(-26 + (k + 1) * 9.4, -54); g.lineTo(-26 + k * 9.4, -54); g.closePath(); g.fill(); }
  for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#ffffff' : col; g.beginPath(); g.arc(-28 + k * 9.4 + 4.7, -42, 4.7, 0, Math.PI); g.fill(); }
}
function giantTreeM(g) {
  const D = H.D; D.ell(g, 0, 4, 110, 26, 'rgba(0,0,0,.3)');
  g.fillStyle = '#5a3a22'; g.beginPath(); g.moveTo(-50, 0); g.bezierCurveTo(-36, -40, -30, -90, -26, -150); g.lineTo(26, -150); g.bezierCurveTo(30, -90, 36, -40, 52, 0); g.closePath(); g.fill();
  g.strokeStyle = '#3a2412'; g.lineWidth = 3; [[-14, -10, -10, -130], [10, -6, 8, -120], [-30, -6, -40, 8], [34, -4, 46, 10]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
  // parlayan ışınlanma kapısı
  const gr = g.createRadialGradient(0, -44, 2, 0, -44, 26); gr.addColorStop(0, '#d6f3ff'); gr.addColorStop(.5, '#3bb8ff'); gr.addColorStop(1, '#1b3a8a');
  D.ell(g, 0, -40, 17, 26, gr); g.strokeStyle = '#9fe8ff'; g.lineWidth = 2; g.beginPath(); for (let a = 0; a < 12; a += .3) g.lineTo(Math.cos(a) * a * 1.2, -40 + Math.sin(a) * a * 1.7); g.stroke();
  [[0, -190, 78], [-70, -160, 54], [72, -164, 56], [-40, -222, 50], [44, -226, 52], [0, -250, 40]].forEach(([x, y, r], i) => { D.circle(g, x, y, r, i % 2 ? '#2f7a33' : '#3d9440'); D.circle(g, x - r * .3, y - r * .35, r * .35, 'rgba(255,255,255,.1)'); });
  // ağaç ev
  D.rr(g, 48, -150, 44, 30, 4, '#8a5a2a', '#4a2a10', 2); g.fillStyle = '#b5482a'; g.beginPath(); g.moveTo(42, -150); g.lineTo(70, -172); g.lineTo(98, -150); g.closePath(); g.fill(); D.rr(g, 62, -144, 12, 12, 2, '#ffe59a');
}
function mushroomM(g, s, col) {
  const D = H.D; D.ell(g, 0, 0, 12 * s, 4 * s, 'rgba(0,0,0,.25)');
  D.rr(g, -4 * s, -16 * s, 8 * s, 16 * s, 3, '#f2e6d6');
  g.fillStyle = col; g.beginPath(); g.ellipse(0, -16 * s, 15 * s, 11 * s, 0, Math.PI, TAU); g.fill();
  [[-6, -21], [5, -23], [0, -18]].forEach(([x, y]) => D.circle(g, x * s, y * s, 2.4 * s, 'rgba(255,255,255,.8)'));
}
function iceCastleM(g) {
  const D = H.D; D.ell(g, 0, 4, 120, 22, 'rgba(40,70,120,.3)');
  const ice = (x, y, w, h, roof) => { const gr = g.createLinearGradient(x, y - h, x + w, y); gr.addColorStop(0, '#e6f7ff'); gr.addColorStop(1, '#7cc7f0'); g.fillStyle = gr; g.fillRect(x, y - h, w, h); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.strokeRect(x, y - h, w, h); if (roof) { g.fillStyle = '#3d8ee0'; g.beginPath(); g.moveTo(x - 4, y - h); g.lineTo(x + w / 2, y - h - w * 1.3); g.lineTo(x + w + 4, y - h); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x + w / 2, y - h - w * 1.3); g.lineTo(x + w + 4, y - h); g.lineTo(x + w * .7, y - h); g.closePath(); g.fill(); } };
  ice(-100, 0, 200, 60, false);
  for (let k = 0; k < 10; k++) { g.fillStyle = '#d4f0ff'; g.fillRect(-100 + k * 20, -66, 12, 8); }
  ice(-110, 0, 34, 110, true); ice(76, 0, 34, 110, true); ice(-50, 0, 30, 140, true); ice(20, 0, 30, 140, true); ice(-18, 0, 36, 170, true);
  D.rr(g, -16, -40, 32, 40, 16, '#2a5a9a', '#bfe6ff', 2);
  [[-96, -60], [90, -60], [-36, -100], [34, -100], [0, -130]].forEach(([x, y]) => D.rr(g, x - 4, y - 8, 8, 14, 4, '#9fe8ff'));
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -230); g.lineTo(0, -250); g.stroke(); g.fillStyle = '#e8222e'; g.beginPath(); g.moveTo(0, -250); g.lineTo(18, -244); g.lineTo(0, -238); g.closePath(); g.fill();
}
function templeM(g) {
  const D = H.D; D.ell(g, 0, 4, 120, 22, 'rgba(0,0,0,.3)');
  for (let k = 0; k < 4; k++) D.rr(g, -110 + k * 8, -k * 10 - 10, 220 - k * 16, 12, 2, k % 2 ? '#d8c08a' : '#c9b07a', '#8a7448', 1.2);
  D.rr(g, -86, -146, 172, 104, 3, '#cfb680', '#8a7448', 2);
  for (let k = 0; k < 6; k++) { const x = -78 + k * 31; D.rr(g, x, -140, 14, 96, 4, '#eadcb4', '#9a8458', 1.4); g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x + 9, -140, 4, 96); }
  D.rr(g, -22, -96, 44, 56, 18, '#3a2a1a', '#8a7448', 2);
  g.fillStyle = '#d8c08a'; g.beginPath(); g.moveTo(-100, -146); g.lineTo(0, -196); g.lineTo(100, -146); g.closePath(); g.fill(); g.strokeStyle = '#8a7448'; g.lineWidth = 2; g.stroke();
  D.circle(g, 0, -164, 15, '#ffd34a', '#a87a00', 2);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.strokeStyle = '#ffd34a'; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.cos(a) * 17, -164 + Math.sin(a) * 17); g.lineTo(Math.cos(a) * 24, -164 + Math.sin(a) * 24); g.stroke(); }
  g.fillStyle = 'rgba(60,140,60,.75)'; [[-86, -120], [70, -60], [-60, -40], [86, -130]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 12, 7, .5, 0, TAU); g.fill(); });
}
function statueM(g, s) {
  const D = H.D; D.ell(g, 0, 2, 24 * s, 7 * s, 'rgba(0,0,0,.28)');
  D.rr(g, -16 * s, -20 * s, 32 * s, 20 * s, 3, '#bfae8a', '#7a6a4a', 1.5);
  g.fillStyle = '#a9a08c'; g.beginPath(); g.moveTo(-14 * s, -20 * s); g.lineTo(-10 * s, -70 * s); g.lineTo(10 * s, -70 * s); g.lineTo(14 * s, -20 * s); g.closePath(); g.fill();
  D.circle(g, 0, -80 * s, 11 * s, '#b8af9a'); g.fillStyle = '#8e8574'; g.fillRect(-12 * s, -66 * s, 24 * s, 6 * s);
  g.strokeStyle = '#8e8574'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(12 * s, -62 * s); g.lineTo(20 * s, -40 * s); g.stroke(); g.strokeStyle = '#7a6a4a'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(20 * s, -90 * s); g.lineTo(20 * s, -20 * s); g.stroke();
  g.fillStyle = 'rgba(70,140,60,.6)'; g.beginPath(); g.ellipse(-8 * s, -30 * s, 8 * s, 5 * s, .4, 0, TAU); g.fill();
}
function ruinM(g, s, broken) {
  const D = H.D; D.ell(g, 0, 2, 14 * s, 5 * s, 'rgba(0,0,0,.25)');
  const h = (broken ? 34 : 56) * s; D.rr(g, -7 * s, -h, 14 * s, h, 3, '#d8c8a0', '#8a7a58', 1.2);
  if (!broken) D.rr(g, -11 * s, -h - 6 * s, 22 * s, 7 * s, 2, '#e2d4ae', '#8a7a58', 1);
  else { g.fillStyle = '#d8c8a0'; g.beginPath(); g.moveTo(-7 * s, -h); g.lineTo(-2 * s, -h - 8 * s); g.lineTo(3 * s, -h - 2 * s); g.lineTo(7 * s, -h - 6 * s); g.lineTo(7 * s, -h); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(70,140,60,.55)'; g.beginPath(); g.ellipse(-3 * s, -h * .4, 6 * s, 3 * s, .5, 0, TAU); g.fill();
}
function volcanoM(g) {
  const D = H.D; D.ell(g, 0, 6, 150, 30, 'rgba(0,0,0,.35)');
  const gr = g.createLinearGradient(-140, 0, 140, 0); gr.addColorStop(0, '#5a3a32'); gr.addColorStop(.55, '#3a2420'); gr.addColorStop(1, '#22140f');
  g.fillStyle = gr; g.beginPath(); g.moveTo(-150, 0); g.quadraticCurveTo(-90, -60, -42, -196); g.lineTo(38, -198); g.quadraticCurveTo(94, -60, 150, 0); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; [[-100, -20, -60, -120], [70, -10, 40, -150], [-20, -10, -14, -160]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
  D.ell(g, -2, -197, 41, 11, '#1a0a06'); D.ell(g, -2, -197, 32, 7, '#ff6a1a'); D.ell(g, -2, -197, 20, 4, '#ffd34a');
  g.strokeStyle = '#ff5a1a'; g.lineWidth = 7; g.lineCap = 'round';
  [[-24, -192, -50, -120, -80, -40], [14, -192, 30, -110, 56, -30], [-6, -190, -8, -130, -20, -60]].forEach(([a, b, c, d, e, f]) => { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(c, d, e, f); g.stroke(); });
  g.strokeStyle = '#ffc23a'; g.lineWidth = 3; [[-24, -192, -50, -120, -80, -40], [14, -192, 30, -110, 56, -30]].forEach(([a, b, c, d, e, f]) => { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(c, d, e, f); g.stroke(); });
}
function hutM(g, s, roof) {
  const D = H.D; D.ell(g, 0, 2, 26 * s, 7 * s, 'rgba(0,0,0,.25)');
  g.strokeStyle = '#4a2a10'; g.lineWidth = 3 * s; [[-18, 0], [18, 0]].forEach(([x]) => { g.beginPath(); g.moveTo(x * s, 0); g.lineTo(x * s, -10 * s); g.stroke(); });
  D.rr(g, -20 * s, -32 * s, 40 * s, 24 * s, 2, '#8a5a2a', '#4a2a10', 1.5);
  g.strokeStyle = 'rgba(60,30,10,.5)'; g.lineWidth = 1; for (let y = -28; y < -8; y += 5) { g.beginPath(); g.moveTo(-20 * s, y * s); g.lineTo(20 * s, y * s); g.stroke(); }
  D.rr(g, -5 * s, -24 * s, 10 * s, 9 * s, 2, '#ffd27a');
  g.fillStyle = roof; g.beginPath(); g.moveTo(-26 * s, -32 * s); g.lineTo(0, -52 * s); g.lineTo(26 * s, -32 * s); g.closePath(); g.fill();
}
function lighthouseM(g) {
  const D = H.D; D.ell(g, 0, 2, 34, 10, 'rgba(0,0,0,.3)');
  D.ell(g, 0, 0, 30, 12, '#7a7a80');
  for (let k = 0; k < 5; k++) { const y0 = -k * 26, w0 = 17 - k * 1.6, w1 = 17 - (k + 1) * 1.6; g.fillStyle = k % 2 ? '#e8222e' : '#ffffff'; g.beginPath(); g.moveTo(-w0, y0); g.lineTo(-w1, y0 - 26); g.lineTo(w1, y0 - 26); g.lineTo(w0, y0); g.closePath(); g.fill(); }
  D.rr(g, -12, -150, 24, 20, 4, '#ffe59a', '#3a3a40', 2); g.fillStyle = '#3a3a40'; g.beginPath(); g.moveTo(-14, -150); g.lineTo(0, -166); g.lineTo(14, -150); g.closePath(); g.fill();
  D.rr(g, -16, -132, 32, 4, 2, '#3a3a40');
}
function shipM(g) {
  const D = H.D;
  g.fillStyle = 'rgba(0,30,60,.3)'; g.beginPath(); g.ellipse(0, 4, 96, 16, 0, 0, TAU); g.fill();
  g.fillStyle = '#6b3f1f'; g.beginPath(); g.moveTo(-96, -26); g.lineTo(90, -30); g.quadraticCurveTo(110, -40, 104, -50); g.lineTo(84, -40); g.lineTo(-86, -38); g.lineTo(-100, -52); g.quadraticCurveTo(-104, -30, -96, -26); g.closePath(); g.fill();
  g.fillStyle = '#5a3418'; g.beginPath(); g.moveTo(-96, -26); g.lineTo(90, -30); g.quadraticCurveTo(74, 2, 0, 4); g.quadraticCurveTo(-70, 2, -96, -26); g.closePath(); g.fill();
  g.strokeStyle = '#3a1e0a'; g.lineWidth = 2; for (let k = -70; k < 80; k += 26) { D.circle(g, k, -18, 4, '#1a0e06', '#c9a14a', 1.5); }
  g.strokeStyle = '#ffd34a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-96, -28); g.lineTo(90, -32); g.stroke();
  const mast = (x, h, w) => { g.strokeStyle = '#4a2a10'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, -36); g.lineTo(x, -36 - h); g.stroke(); g.fillStyle = '#1e1e24'; g.beginPath(); g.moveTo(x - w, -40 - h * .25); g.quadraticCurveTo(x, -34 - h * .1, x + w, -40 - h * .25); g.lineTo(x + w - 4, -36 - h * .9); g.quadraticCurveTo(x, -30 - h * .82, x - w + 4, -36 - h * .9); g.closePath(); g.fill(); };
  mast(-40, 110, 32); mast(26, 130, 38);
  // kafatası
  D.circle(g, 26, -102, 12, '#f2ede0'); D.circle(g, 22, -104, 3, '#1e1e24'); D.circle(g, 30, -104, 3, '#1e1e24'); g.strokeStyle = '#f2ede0'; g.lineWidth = 3; g.beginPath(); g.moveTo(12, -86); g.lineTo(40, -76); g.moveTo(40, -86); g.lineTo(12, -76); g.stroke();
  g.fillStyle = '#e8222e'; g.beginPath(); g.moveTo(26, -166); g.lineTo(50, -160); g.lineTo(26, -154); g.closePath(); g.fill();
}
function startArchM(g) {
  const D = H.D;
  [[-70], [70]].forEach(([x]) => { D.rr(g, x - 9, -96, 18, 96, 3, '#a89474', '#6b5a44', 2); });
  D.rr(g, -88, -122, 176, 34, 10, '#7a2a3a', '#ffd34a', 3);
  D.text(g, 'BAŞLANGIÇ', 0, -105, 20, '#ffd34a', '#3a0a14', `900 ${H.FONT_B}`);
  g.fillStyle = '#ffd34a'; g.beginPath(); [[-18, -122], [-12, -140], [-4, -128], [0, -146], [4, -128], [12, -140], [18, -122]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
}
function startSignM(g) {
  const D = H.D; D.rr(g, -6, -30, 12, 30, 3, '#6b5a44'); D.rr(g, -92, -50, 184, 34, 12, '#7a2a3a', '#ffd34a', 3);
  D.text(g, '👑 BAŞLANGIÇ', 0, -33, 18, '#ffd34a', '#3a0a14', `900 ${H.FONT_B}`);
}
function bannerM(g, col, t) {
  const D = H.D; g.strokeStyle = '#4a3a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -92); g.stroke(); D.circle(g, 0, -94, 4, '#ffd34a');
  const w = Math.sin(t / 300) * 3; g.fillStyle = col; g.beginPath(); g.moveTo(2, -88); g.lineTo(26 + w, -86); g.lineTo(26 + w * 1.4, -46); g.lineTo(14 + w, -52); g.lineTo(2, -46); g.closePath(); g.fill();
  D.text(g, '👑', 14 + w, -70, 12, '#ffd34a');
  D.rr(g, -6, -46, 12, 6, 2, '#5a4a3a'); flame(g, 0, -46, .9, t, col.length);
}
function torchM(g, s) { const D = H.D; g.strokeStyle = '#3a2a1a'; g.lineWidth = 4 * s; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -34 * s); g.stroke(); D.rr(g, -5 * s, -40 * s, 10 * s, 7 * s, 2, '#5a4a3a'); }
function flame(g, x, y, s, t, k) { const f = Math.sin(t / 70 + k) * .15 + 1, D = H.D; D.glow(g, x, y - 6 * s, 22 * s, 'rgba(255,170,60,.45)'); g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(x - 5 * s, y); g.quadraticCurveTo(x, y - 18 * s * f, x + 5 * s, y); g.closePath(); g.fill(); g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(x - 2.5 * s, y); g.quadraticCurveTo(x, y - 10 * s * f, x + 2.5 * s, y); g.closePath(); g.fill(); }
function rockM(g, s) { const D = H.D; D.ell(g, 0, 2, 24 * s, 6 * s, 'rgba(0,30,60,.3)'); g.fillStyle = '#6b6a72'; g.beginPath(); g.moveTo(-22 * s, 0); g.lineTo(-16 * s, -22 * s); g.lineTo(-2 * s, -34 * s); g.lineTo(14 * s, -26 * s); g.lineTo(22 * s, 0); g.closePath(); g.fill(); g.fillStyle = '#8a8992'; g.beginPath(); g.moveTo(-16 * s, -22 * s); g.lineTo(-2 * s, -34 * s); g.lineTo(0, -10 * s); g.closePath(); g.fill(); }
function fountainM(g) { const D = H.D; D.ell(g, 0, 0, 44, 16, '#bfb6a6', '#7a6a5a', 3); D.ell(g, 0, -2, 36, 12, '#4ab0e8'); D.rr(g, -6, -30, 12, 28, 4, '#d8cfbe', '#7a6a5a', 1.5); D.ell(g, 0, -30, 16, 6, '#d8cfbe', 0, '#7a6a5a', 1.5); }
function wellM(g) { const D = H.D; D.ell(g, 0, 0, 20, 8, '#8a8270', 0, '#5a5040', 2); D.rr(g, -18, -18, 36, 18, 4, '#9a9080', '#5a5040', 1.5); g.strokeStyle = '#5a3a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-16, -18); g.lineTo(-16, -46); g.moveTo(16, -18); g.lineTo(16, -46); g.stroke(); g.fillStyle = '#9a4028'; g.beginPath(); g.moveTo(-24, -44); g.lineTo(0, -60); g.lineTo(24, -44); g.closePath(); g.fill(); }
function windmillM(g, t) {
  const D = H.D; D.ell(g, 0, 2, 26, 8, 'rgba(0,0,0,.25)');
  g.fillStyle = '#e8dcc4'; g.beginPath(); g.moveTo(-20, 0); g.lineTo(-13, -76); g.lineTo(13, -76); g.lineTo(20, 0); g.closePath(); g.fill(); g.strokeStyle = '#8a7a60'; g.lineWidth = 1.5; g.stroke();
  D.rr(g, -6, -20, 12, 20, 6, '#6b3f22'); g.fillStyle = '#9a4028'; g.beginPath(); g.moveTo(-17, -76); g.lineTo(0, -96); g.lineTo(17, -76); g.closePath(); g.fill();
  g.save(); g.translate(0, -78); g.rotate(t / 1400); for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); g.fillStyle = '#f6efe0'; g.fillRect(2, -4, 40, 8); g.strokeStyle = '#8a6a4a'; g.lineWidth = 1; g.strokeRect(2, -4, 40, 8); } g.restore(); D.circle(g, 0, -78, 4, '#5a3a1a');
}

/* ------------------------------------------------------------ 2+4. ZEMİN ve DEKOR YERLEŞİMİ */
function ground(g, B, h, push) {
  H = h; const D = H.D, BW = H.BW, BH = H.BH, R = H.mulberry(2026);
  // deniz
  const sea = g.createRadialGradient(800, 560, 300, 800, 560, 1050); sea.addColorStop(0, '#1d8fc0'); sea.addColorStop(1, '#0a3a66'); g.fillStyle = sea; g.fillRect(0, 0, BW, BH);
  // sığ su halesi
  g.save(); g.lineJoin = 'round'; smoothPoly(g, COAST); g.strokeStyle = 'rgba(80,220,230,.45)'; g.lineWidth = 90; g.stroke(); g.strokeStyle = 'rgba(160,240,240,.5)'; g.lineWidth = 46; g.stroke(); g.restore();
  // adanın kayalık tabanı (bütün dünyanın ortak yamacı)
  smoothPoly(g, COAST, 44); g.fillStyle = '#4a4650'; g.fill();
  smoothPoly(g, COAST, 22); g.fillStyle = '#625d66'; g.fill();
  g.save(); smoothPoly(g, COAST, 44); g.clip(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let i = 0; i < 160; i++) { const x = R() * BW, y = R() * BH; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + 20); g.stroke(); } g.restore();
  // kıyı köpüğü
  g.save(); smoothPoly(g, COAST, 44); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 6; g.stroke(); g.restore();
  // ana çayır
  smoothPoly(g, COAST); const mg = g.createLinearGradient(0, 0, 0, BH); mg.addColorStop(0, '#6cb04e'); mg.addColorStop(1, '#4f9a3c'); g.fillStyle = mg; g.fill();
  speckle(g, COAST, 520, ['rgba(255,255,255,.06)', 'rgba(0,60,0,.08)', 'rgba(180,230,120,.12)'], 3, 11, R);
  // yükseltiler (arkadan öne): yamaç + üst yüzey + bölge dokusu
  PLATEAUS.forEach(p => {
    if (p.id === 'harbor') return;      // kumsal, kıyıya yayılır
    smoothPoly(g, p.pts, p.h); g.fillStyle = p.side; g.fill();
    g.save(); smoothPoly(g, p.pts, p.h); g.clip(); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2; for (let i = 0; i < 140; i++) { const q = p.pts[i % p.pts.length], x = q[0] + (R() - .5) * 300, y = q[1] + R() * p.h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 8, y + p.h * .6); g.stroke(); } g.restore();
    smoothPoly(g, p.pts); const tg = g.createLinearGradient(0, Math.min(...p.pts.map(q => q[1])), 0, Math.max(...p.pts.map(q => q[1]))); tg.addColorStop(0, p.top[0]); tg.addColorStop(1, p.top[1]); g.fillStyle = tg; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3; g.stroke();
  });
  // kumsal
  smoothPoly(g, BEACH); g.fillStyle = PL.harbor.top[0]; g.fill(); speckle(g, BEACH, 120, ['rgba(200,160,90,.25)', 'rgba(255,255,255,.3)'], 2, 5, R);
  // bölge dokuları
  speckle(g, SNOW, 160, ['rgba(160,190,230,.35)', 'rgba(255,255,255,.7)'], 4, 16, R);
  speckle(g, FOREST, 260, ['rgba(20,80,30,.35)', 'rgba(140,210,90,.25)'], 6, 18, R);
  speckle(g, ANCIENT, 120, ['rgba(220,200,150,.35)', 'rgba(60,120,40,.3)'], 5, 14, R);
  speckle(g, VOLC, 200, ['rgba(0,0,0,.25)', 'rgba(120,60,40,.3)', 'rgba(255,90,30,.12)'], 4, 14, R);
  // kasaba: parke taş
  g.save(); smoothPoly(g, TOWN); g.clip(); g.strokeStyle = 'rgba(110,90,60,.28)'; g.lineWidth = 1.2; for (let y = 320; y < 700; y += 14) for (let x = 490 + ((y / 14) % 2) * 10; x < 1110; x += 22) g.strokeRect(x, y, 20, 12); g.restore();
  // kasaba meydanı
  D.ell(g, 800, 520, 150, 78, '#e2d6bc', 0, '#9a8a6a', 4); D.ell(g, 800, 520, 112, 56, null, 0, 'rgba(154,138,106,.6)', 2);
  // başlangıç plazası
  g.save(); smoothPoly(g, START); g.clip(); g.strokeStyle = 'rgba(90,80,60,.35)'; g.lineWidth = 1.5; for (let k = 1; k < 6; k++) { g.beginPath(); g.ellipse(800, 912, k * 28, k * 16, 0, 0, TAU); g.stroke(); } g.restore();
  // ancient zemin taşları
  g.save(); smoothPoly(g, ANCIENT); g.clip(); D.ell(g, 1270, 220, 120, 60, 'rgba(230,212,170,.75)'); g.strokeStyle = 'rgba(140,110,60,.35)'; g.lineWidth = 1.2; for (let k = 0; k < 40; k++) { const x = 1160 + R() * 220, y = 170 + R() * 110; g.strokeRect(x, y, 22, 14); } g.restore();
  // donmuş göl
  D.ell(g, 760, 190, 70, 26, '#bfe8ff', 0, '#ffffff', 3); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(720, 184); g.lineTo(760, 196); g.lineTo(790, 182); g.stroke();
  // lagün (korsan limanı)
  smoothPoly(g, LAGOON, 8); g.fillStyle = '#a0835a'; g.fill(); smoothPoly(g, LAGOON); const lg = g.createRadialGradient(470, 700, 20, 470, 700, 140); lg.addColorStop(0, '#3ad0e0'); lg.addColorStop(1, '#1488b8'); g.fillStyle = lg; g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.stroke();
  // orman gölü
  D.ell(g, 330, 330, 52, 22, '#2fb0c8', 0, '#bff3ff', 2);
  // nehirler (kıvrımlı, açık kenarlı)
  RIVERS.forEach(rv => { g.lineCap = 'round'; g.lineJoin = 'round'; [[34, '#7a6a52'], [26, '#2a9ad0'], [14, '#5ad0f0']].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); rv.forEach(([x, y], i) => (i ? g.lineTo(x, y + heightBias(x, y)) : g.moveTo(x, y))); g.stroke(); }); });
  // lav akıntıları
  LAVA.forEach(rv => { g.lineCap = 'round'; g.lineJoin = 'round'; [[26, '#2a0e08'], [18, '#ff4a12'], [8, '#ffc23a']].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); rv.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }); });
  // kar-tapınak yarığı
  g.strokeStyle = '#151018'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); CHASM.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 2; g.stroke();
  // iskeleler (liman)
  [[600, 1046, 40, 70], [420, 1028, 30, 80], [250, 1010, 30, 70], [560, 760, 60, 18], [470, 612, 18, 46]].forEach(([x, y, w, hh]) => { D.rr(g, x - w / 2, y, w, hh, 3, '#9a6a3a', '#4a2a10', 2); g.strokeStyle = 'rgba(60,30,10,.5)'; g.lineWidth = 1; for (let k = 6; k < hh; k += 8) { g.beginPath(); g.moveTo(x - w / 2, y + k); g.lineTo(x + w / 2, y + k); g.stroke(); } });

  /* ---- ayakta duran modeller (alanı yollara göre seçilir; büyük yapılar karelerin önünü kapatmaz) ---- */
  const okAt = (x, y, m, hgt = 60) => { if (!H.farFromPath(B, x, y, m)) return false; for (const n of B.nodes) if (Math.abs(n.x - x) < m + 12 && n.y < y + 20 && n.y > y - hgt - 34) return false; return true; };
  const put = (x, y, fn, key, spr) => push({ x, y, fn: spr ? (g2 => drawSpr(g2, spr, x, y)) : (g2 => { g2.save(); g2.translate(x, y); fn(g2, H.pnow()); g2.restore(); }), key });
  // simge yapılar
  put(935, 445, null, 0, sprite('clock', 90, 240, 45, 236, clockTowerM));
  put(650, 565, null, 0, sprite('fountain', 100, 70, 50, 40, fountainM));
  { const sp = sprite('gtree', 240, 290, 120, 280, giantTreeM); push({ x: 150, y: 345, fn: g2 => drawSpr(g2, sp, 150, 345, .75) }); }
  put(870, 76, null, 0, sprite('icecastle', 250, 270, 125, 262, iceCastleM));
  put(1270, 196, null, 0, sprite('temple', 250, 210, 125, 204, templeM));
  put(1478, 328, null, 0, sprite('volcano', 310, 220, 155, 210, volcanoM));
  put(80, 1010, null, 0, sprite('lighthouse', 80, 180, 40, 172, lighthouseM));
  put(800, 1050, null, 0, sprite('sign', 190, 60, 95, 52, startSignM));
  [[690, 962, '#e8222e'], [910, 962, '#2f7bff']].forEach(([x, y, c]) => push({ x, y, fn: g2 => { g2.save(); g2.translate(x, y); bannerM(g2, c, H.pnow()); g2.restore(); } }));
  // gemi (yavaşça sallanır)
  push({ x: 468, y: 742, fn: g2 => { const t = H.pnow(), sp = sprite('ship', 230, 190, 115, 176, shipM); g2.save(); g2.translate(468, 742 + Math.sin(t / 700) * 2.5); g2.rotate(Math.sin(t / 900) * .025); drawSpr(g2, sp, 0, 0); g2.restore(); } });
  push({ x: 1056, y: 640, fn: g2 => { g2.save(); g2.translate(1056, 640); windmillM(g2, H.pnow()); g2.restore(); } });
  // kasaba evleri ve pazar
  const houses = [[650, 430, '#f2e2c4', '#c0583a'], [725, 385, '#e8d4b0', '#b5482a'], [600, 470, '#efdcc0', '#3a7ab8'], [1010, 440, '#e6d0aa', '#c0583a'], [640, 655, '#f2e2c4', '#3a7ab8'], [990, 650, '#e8d4b0', '#c0583a'], [720, 680, '#efdcc0', '#b5482a'], [905, 680, '#f2e2c4', '#2f8a5a'], [1000, 580, '#efdcc0', '#8a5aa8']];
  houses.forEach(([x, y, w, r], k) => { if (okAt(x, y, 46, 70)) put(x, y, null, 0, sprite('house' + k, 110, 110, 46, 96, g2 => houseM(g2, 44 + (k % 3) * 6, 34 + (k % 2) * 8, w, r))); });
  [[740, 580, '#e8222e'], [880, 470, '#2f7bff'], [875, 590, '#ffc21a'], [745, 462, '#2bd96b']].forEach(([x, y, c], k) => { if (okAt(x, y, 38, 60)) put(x, y, null, 0, sprite('stall' + k, 70, 70, 35, 60, g2 => stallM(g2, c))); });
  put(560, 610, null, 0, sprite('well', 60, 70, 30, 62, wellM));
  // orman
  const fr = H.mulberry(31);
  for (let i = 0, k = 0; i < 260 && k < 30; i++) { const x = 110 + fr() * 480, y = 150 + fr() * 540; if (!inPoly(x, y, FOREST) || !okAt(x, y, 44, 110) || dist(x, y, 150, 300) < 110 || dist(x, y, 330, 330) < 60) continue; const s = .9 + fr() * .5; k++; put(x, y, null, 0, sprite('ftree' + (k % 5), 70, 100, 35, 92, g2 => treeM(g2, 1.1, ['#3d9440', '#2f8a3a', '#4aa64a', '#3a8a5a', '#55a83a'][k % 5]))); void s; }
  for (let i = 0, k = 0; i < 200 && k < 14; i++) { const x = 110 + fr() * 470, y = 160 + fr() * 520; if (!inPoly(x, y, FOREST) || !okAt(x, y, 34, 30)) continue; k++; const col = ['#b14dff', '#ff4fa2', '#7a5aff'][k % 3]; put(x, y, null, 0, sprite('mush' + (k % 3), 40, 40, 20, 34, g2 => mushroomM(g2, 1.1, col))); }
  put(250, 560, null, 0, sprite('fhut', 70, 70, 35, 60, g2 => hutM(g2, 1.1, '#3a7a3a')));
  // karlı dağlar
  const sr = H.mulberry(41);
  for (let i = 0, k = 0; i < 260 && k < 18; i++) { const x = 560 + sr() * 540, y = 50 + sr() * 220; if (!inPoly(x, y, SNOW) || !okAt(x, y, 36, 60) || dist(x, y, 870, 60) < 150 || dist(x, y, 760, 190) < 80) continue; k++; put(x, y, null, 0, sprite('pine', 50, 80, 25, 72, g2 => pineM(g2, 1.1, true))); }
  // antik krallık
  [[1150, 120], [1390, 220]].forEach(([x, y]) => { if (okAt(x, y, 40, 100)) put(x, y, null, 0, sprite('statue', 60, 110, 30, 104, g2 => statueM(g2, 1.1))); });
  const ar = H.mulberry(53);
  for (let i = 0, k = 0; i < 200 && k < 12; i++) { const x = 1120 + ar() * 330, y = 70 + ar() * 290; if (!inPoly(x, y, ANCIENT) || !okAt(x, y, 34, 60) || dist(x, y, 1270, 180) < 130) continue; k++; put(x, y, null, 0, k % 3 ? sprite('ruin' + (k % 2), 30, 80, 15, 72, g2 => ruinM(g2, 1, k % 2)) : sprite('jtree', 70, 100, 35, 92, g2 => treeM(g2, 1, '#3a9a4a'))); }
  // volkan: maden kulübeleri, meşaleler
  [[1340, 690], [1500, 880], [1530, 610]].forEach(([x, y], k) => { if (okAt(x, y, 44, 70)) put(x, y, null, 0, sprite('mhut' + k, 70, 70, 35, 60, g2 => hutM(g2, 1.1, '#5a2a1a'))); });
  // liman: palmiyeler, kulübeler, kayalar
  const hr = H.mulberry(67);
  for (let i = 0, k = 0; i < 300 && k < 12; i++) { const x = 90 + hr() * 560, y = 720 + hr() * 320; if (!inPoly(x, y, BEACH) || !okAt(x, y, 44, 110) || inPoly(x, y, LAGOON)) continue; k++; put(x, y, null, 0, sprite('palm', 90, 90, 40, 80, g2 => palmM(g2, 1.1))); }
  [[560, 900, '#3a6aa8'], [180, 900, '#8a5a2a']].forEach(([x, y, r], k) => { if (okAt(x, y, 44, 70)) put(x, y, null, 0, sprite('bhut' + k, 70, 70, 35, 60, g2 => hutM(g2, 1.1, r))); });
  [[30, 300], [24, 620], [1590, 160], [1590, 900], [1250, 1080], [990, 1090], [140, 1060], [1430, 1050], [40, 880]].forEach(([x, y], k) => put(x, y, null, 0, sprite('rock' + (k % 3), 60, 50, 30, 42, g2 => rockM(g2, .9 + (k % 3) * .25))));
  // meşaleler (başlangıç, kasaba girişi, volkan köprüleri)
  [[690, 960], [910, 960], [700, 880], [900, 880], [1300, 900], [1360, 420], [600, 980]].forEach(([x, y], k) => push({ x, y, fn: g2 => { g2.save(); g2.translate(x, y); torchM(g2, 1); g2.restore(); flame(g2, x, y - 40, 1, H.pnow(), k); } }));
}
// nehrin yükselti farkını hafifçe yansıt (şelale noktalarında aşağı kayma görünümü)
function heightBias() { return 0; }

/* ------------------------------------------------------------ 3. YOLLAR, KÖPRÜLER, KARELER */
const PATHSTYLE = {
  town: ['#7a6a52', '#d9ccae', 'rgba(120,100,70,.45)'], start: ['#6b6258', '#cbbb98', 'rgba(100,90,70,.45)'], forest: ['#4a3a24', '#a07a4a', 'rgba(60,110,40,.5)'],
  snow: ['#7d8fab', '#eaf3ff', 'rgba(150,180,220,.6)'], ancient: ['#8a7448', '#e2cc94', 'rgba(150,120,70,.45)'], volcano: ['#1a0e0c', '#4a3430', 'rgba(255,90,30,.45)'],
  harbor: ['#5a3a1a', '#b5895a', 'rgba(70,40,15,.5)'], meadow: ['#6b5a3a', '#c9a874', 'rgba(110,80,40,.4)']
};
function paths(g, B, h) {
  H = h; const D = H.D, edges = [];
  B.nodes.forEach(n => n.next.forEach(m => edges.push([n, B.nodes[m]])));
  g.lineCap = 'round'; g.lineJoin = 'round';
  // dış hat, dolgu, doku: her kenar bulunduğu bölgenin malzemesiyle
  [0, 1].forEach(layer => edges.forEach(([a, b]) => { const st = PATHSTYLE[regionAt((a.x + b.x) / 2, (a.y + b.y) / 2)] || PATHSTYLE.meadow; g.strokeStyle = st[layer]; g.lineWidth = layer ? 30 : 42; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }));
  edges.forEach(([a, b]) => { const st = PATHSTYLE[regionAt((a.x + b.x) / 2, (a.y + b.y) / 2)] || PATHSTYLE.meadow; g.strokeStyle = st[2]; g.lineWidth = 3; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]); });
  // köprüler: yolun nehir, lav ya da yarıkla kesiştiği her yer
  const cross = [];
  const test = (lines, kind) => lines.forEach(L => { for (let i = 1; i < L.length; i++) edges.forEach(([a, b]) => { const p = segInt([a.x, a.y], [b.x, b.y], L[i - 1], L[i]); if (p) cross.push({ x: p[0], y: p[1], an: Math.atan2(b.y - a.y, b.x - a.x), kind }); }); });
  test(RIVERS, 'wood'); test(LAVA, 'stone'); test([CHASM], 'rope');
  cross.forEach(c => {
    g.save(); g.translate(c.x, c.y); g.rotate(c.an);
    const len = c.kind === 'rope' ? 50 : 44, w = 34;
    D.rr(g, -len / 2 - 2, -w / 2 + 4, len + 4, w, 4, 'rgba(0,0,0,.3)');
    if (c.kind === 'stone') { D.rr(g, -len / 2, -w / 2, len, w, 6, '#6b6258', '#3a3430', 2); for (let k = -len / 2 + 6; k < len / 2; k += 10) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(k, -w / 2); g.lineTo(k, w / 2); g.stroke(); } }
    else { D.rr(g, -len / 2, -w / 2, len, w, 3, '#a8763e', '#4a2a10', 2); for (let k = -len / 2 + 5; k < len / 2; k += 7) { g.strokeStyle = 'rgba(60,30,10,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(k, -w / 2); g.lineTo(k, w / 2); g.stroke(); } }
    g.strokeStyle = c.kind === 'stone' ? '#8a8078' : '#6b3f1f'; g.lineWidth = 4; g.beginPath(); g.moveTo(-len / 2, -w / 2 - 1); g.lineTo(len / 2, -w / 2 - 1); g.moveTo(-len / 2, w / 2 + 1); g.lineTo(len / 2, w / 2 + 1); g.stroke();
    [[-len / 2, -w / 2], [len / 2, -w / 2], [-len / 2, w / 2], [len / 2, w / 2]].forEach(([x, y]) => D.circle(g, x, y, 4, c.kind === 'stone' ? '#9a9088' : '#5a3418'));
    g.restore();
  });
  // yön okları
  edges.forEach(([a, b]) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, an = Math.atan2(b.y - a.y, b.x - a.x); g.save(); g.translate(mx, my); g.rotate(an); g.fillStyle = 'rgba(40,25,10,.55)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(-5, -7); g.lineTo(-5, 7); g.closePath(); g.fill(); g.restore(); });
}
const TILESTYLE = {
  town: { base: '#ddd1b6', rim: '#8a7a60', deco: (g, x, y, r) => { g.strokeStyle = 'rgba(110,90,60,.45)'; g.lineWidth = 1; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .72, y + Math.sin(a) * r * .72); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } } },
  start: { base: '#ffffff', rim: '#ffd34a' },
  forest: { base: '#8da06a', rim: '#4a6a3a', deco: (g, x, y, r) => { [[-.7, -.4], [.6, .5], [.2, -.8]].forEach(([a, b]) => H.D.circle(g, x + a * r, y + b * r, r * .2, 'rgba(60,140,50,.7)')); } },
  snow: { base: '#e6f6ff', rim: '#7ab8e0', deco: (g, x, y, r) => { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * .82, Math.PI * 1.1, Math.PI * 1.5); g.stroke(); } },
  ancient: { base: '#e6cc8e', rim: '#9a7a3a', deco: (g, x, y, r) => { g.strokeStyle = 'rgba(154,122,58,.7)'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.lineTo(x + Math.cos(a) * r * .86, y + Math.sin(a) * r * .86); } g.closePath(); g.stroke(); } },
  volcano: { base: '#3a2a2e', rim: '#ff6a2a', glow: 'rgba(255,90,30,.5)', deco: (g, x, y, r) => { g.strokeStyle = 'rgba(255,120,40,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - r * .8, y + r * .2); g.lineTo(x - r * .3, y + r * .4); g.lineTo(x, y + r * .9); g.stroke(); } },
  harbor: { base: '#c49a64', rim: '#5a3a1a', deco: (g, x, y, r) => { g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.strokeStyle = 'rgba(70,40,15,.45)'; g.lineWidth = 1.2; for (let k = -r; k < r; k += 7) { g.beginPath(); g.moveTo(x - r, y + k); g.lineTo(x + r, y + k); g.stroke(); } g.restore(); } },
  meadow: { base: '#e0d0a8', rim: '#7a6a40' }
};
function tiles(g, B, h) {
  H = h; const D = H.D, SP = H.SPACES;
  B.nodes.forEach(n => {
    const S = SP[n.t], big = n.t === 's' || n.t === 'S', rr = big ? 36 : 30, reg = regionAt(n.x, n.y), ts = TILESTYLE[reg] || TILESTYLE.meadow;
    // zemine gömülü taban (gölge + kalınlık)
    D.ell(g, n.x + 2, n.y + 7, rr + 3, rr * .62, 'rgba(0,0,0,.35)');
    D.ell(g, n.x, n.y + 4, rr, rr * .9, shade(ts.rim, -.2));
    if (ts.glow) D.glow(g, n.x, n.y, rr * 1.6, ts.glow);
    D.circle(g, n.x, n.y, rr, ts.base, ts.rim, 3);
    if (ts.deco) ts.deco(g, n.x, n.y, rr);
    // kare türü: ortadaki renkli mühür + simge (işlev aynı kalır)
    const gr = g.createRadialGradient(n.x - 5, n.y - 6, 2, n.x, n.y, rr * .68); gr.addColorStop(0, shade(S.col, .5)); gr.addColorStop(1, S.col);
    D.circle(g, n.x, n.y, rr * .66, gr, 'rgba(255,255,255,.85)', 2);
    H.emoji(g, S.icon, n.x, n.y + 1, big ? 26 : 20);
    if (n.t === 's' || n.t === 'S' || n.t === 'g' || n.t === 'p') { g.font = `900 12px ${H.FONT_B}`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(20,8,40,.85)'; const lab = n.t === 's' ? 'MAĞAZA' : n.t === 'S' ? 'BAŞLA' : n.t === 'g' ? 'MEZARLIK' : 'IŞINLANMA'; g.strokeText(lab, n.x, n.y + rr + 13); g.fillStyle = '#fff'; g.fillText(lab, n.x, n.y + rr + 13); }
  });
}

/* ------------------------------------------------------------ 5. CANLI ÇEVRE */
function live(g, t, h) {
  H = h; const D = H.D, BW = H.BW;
  // dalgalar
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2.5;
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, rx = 840 + Math.cos(a) * 30, x = 800 + Math.cos(a) * (790 + 18 * Math.sin(t / 900 + i)), y = 560 + Math.sin(a) * (560 + 14 * Math.sin(t / 900 + i)); void rx; if (x < 10 || x > BW - 10) continue; const k = (Math.sin(t / 700 + i * 1.7) + 1) / 2; g.globalAlpha = .2 + .4 * k; g.beginPath(); g.arc(x, y, 12, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
  g.globalAlpha = 1;
  // nehir akışı ve şelaleler
  g.lineCap = 'round';
  RIVERS.forEach((rv, ri) => { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.setLineDash([10, 22]); g.lineDashOffset = -t / 40 - ri * 7; g.beginPath(); rv.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
  g.setLineDash([]);
  FALLS.forEach(([x, y, hh, w], k) => { const gr = g.createLinearGradient(0, y, 0, y + hh + 14); gr.addColorStop(0, '#bff3ff'); gr.addColorStop(1, '#3ab0e0'); g.fillStyle = gr; g.fillRect(x - w / 2, y, w, hh + 6); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; for (let j = 0; j < 4; j++) { const yy = y + ((t / 12 + j * hh / 4 + k * 9) % (hh + 6)); g.beginPath(); g.moveTo(x - w / 2 + 3 + j * (w - 6) / 3, yy); g.lineTo(x - w / 2 + 3 + j * (w - 6) / 3, yy + 8); g.stroke(); } for (let j = 0; j < 5; j++) D.circle(g, x - w / 2 + j * w / 4, y + hh + 8 + Math.sin(t / 150 + j + k) * 2, 5, 'rgba(255,255,255,.75)'); });
  // lav nabzı
  LAVA.forEach((rv, ri) => { g.strokeStyle = `rgba(255,230,120,${.35 + .25 * Math.sin(t / 300 + ri)})`; g.lineWidth = 4; g.setLineDash([6, 26]); g.lineDashOffset = -t / 60; g.beginPath(); rv.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
  g.setLineDash([]);
  // volkan dumanı ve kıvılcımlar
  for (let k = 0; k < 6; k++) { const f = ((t / 3000) + k / 6) % 1; D.circle(g, 1476 + Math.sin(f * 5 + k) * 18, 120 - f * 150, 14 + f * 34, `rgba(70,60,70,${.5 * (1 - f)})`); }
  for (let k = 0; k < 6; k++) { const f = ((t / 1200) + k / 6) % 1; D.circle(g, 1476 + Math.sin(k * 2.3) * 30 * f, 125 - Math.sin(f * Math.PI) * 60, 2.5, `rgba(255,${150 + k * 15},60,${1 - f})`); }
  // kar yağışı (dağlar)
  g.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 46; i++) { const x = 560 + ((i * 97 + t / 40 * (1 + (i % 3) * .3)) % 540), y = 30 + ((i * 53 + t / 18) % 240) ; if (!inPoly(x, y, SNOW)) continue; D.circle(g, x + Math.sin(t / 600 + i) * 4, y, 1.5 + (i % 3) * .6, 'rgba(255,255,255,.85)'); }
  // ateş böcekleri (orman)
  for (let i = 0; i < 22; i++) { const x = 150 + ((i * 131) % 400) + Math.sin(t / 900 + i) * 20, y = 200 + ((i * 77) % 420) + Math.cos(t / 700 + i * 2) * 14; if (!inPoly(x, y, FOREST)) continue; const a = .3 + .7 * Math.max(0, Math.sin(t / 300 + i * 1.3)); D.glow(g, x, y, 9, `rgba(220,255,120,${a * .6})`); D.circle(g, x, y, 1.8, `rgba(250,255,190,${a})`); }
  // mantar parıltısı
  // deniz feneri ışığı
  { const a = t / 1600, x = 80, y = 860; g.save(); g.globalAlpha = .22; const gr = g.createRadialGradient(x, y, 4, x, y, 420); gr.addColorStop(0, 'rgba(255,250,200,.9)'); gr.addColorStop(1, 'rgba(255,250,200,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 420, a, a + .32); g.closePath(); g.fill(); g.restore(); D.glow(g, x, y, 22, 'rgba(255,240,170,.8)'); }
  // kasaba bayrakları
  [[650, 430, 760, 400], [840, 400, 960, 430], [650, 610, 760, 640], [840, 640, 960, 610]].forEach(([x1, y1, x2, y2], k) => { g.strokeStyle = 'rgba(80,60,40,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x1, y1 - 60); g.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 40, x2, y2 - 60); g.stroke(); for (let j = 1; j < 9; j++) { const u = j / 9, x = x1 + (x2 - x1) * u, y = (1 - u) * (1 - u) * (y1 - 60) + 2 * (1 - u) * u * ((y1 + y2) / 2 - 40) + u * u * (y2 - 60), sw = Math.sin(t / 250 + j + k) * 2; g.fillStyle = ['#e8222e', '#ffd34a', '#2f7bff', '#2bd96b'][(j + k) % 4]; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.lineTo(x + sw, y + 9); g.closePath(); g.fill(); } });
  // adanın etrafında dolaşan tekne ve martılar
  { const u = (t / 70000) % 1, a = u * TAU, x = 800 + Math.cos(a) * 770, y = 560 + Math.sin(a) * 540; if (x > 20 && x < BW - 20) { g.save(); g.translate(x, y + Math.sin(t / 400) * 2); D.rr(g, -22, -5, 44, 12, 6, '#f2ede0', '#5a3a1a', 2); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -5); g.lineTo(0, -34); g.lineTo(18, -8); g.closePath(); g.fill(); g.restore(); } }
  for (let i = 0; i < 4; i++) { const mx = (t / 28 + i * 420) % (BW + 200) - 100, my = 60 + i * 60 + Math.sin(t / 500 + i) * 10, w = Math.sin(t / 120 + i) * 6; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(mx - 10, my - w); g.quadraticCurveTo(mx - 4, my - 6, mx, my); g.quadraticCurveTo(mx + 4, my - 6, mx + 10, my - w); g.stroke(); }
  // ışınlanma karesi girdabı ve mantar parıltısı
  { const p = (Math.sin(t / 400) + 1) / 2; D.glow(g, 150, 315, 30 + p * 12, `rgba(80,200,255,${.25 + p * .25})`); }
}

window.__PTADA = { def, ground, paths, tiles, live, regionAt, heightAt, sea: '#0e4f7a', _geo: { COAST, PLATEAUS, RIVERS, LAVA, CHASM, LAGOON } };
})();
