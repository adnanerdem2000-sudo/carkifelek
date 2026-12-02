/* =========================================================================
   OYUN SALONU — GÖLGE LABİRENT
   Karanlık bir zindan labirenti. Herkes yalnızca fenerinin aydınlattığı
   çevreyi görür; gezdiğin yerler hafızanda soluk kalır. Tek bir altın
   anahtar var: bul, çıkış kapısına ilk sen ulaş! Anahtar taşıyana dokunan
   anahtarı kapar. Taşıyanın yeri birkaç saniyede bir herkese parlar.
   Gerçek zamanlı: her cihaz kendi karakterini yerelde yürütür, konumunu
   hızlı kanaldan yayar; kurallar (anahtar, kapma, çıkış) yöneten cihazda.
   ========================================================================= */
(() => {
'use strict';
const { esc, Sound, FX, banner, flash, initial } = CFX;

/* ------------------------------------------------------------------ sabitler */
const TS = 64, CW = 12, CH = 9, GW = CW * 2 + 1, GH = CH * 2 + 1, W = GW * TS, H = GH * TS;
const PR = 17, SPEED = 225, VIS = 3.3 * TS, VIS_TORCH = 5.2 * TS;
const TOUCH = PR * 2 + 10, TOL = 50, PICK = PR + 22, EXIT_R = 34;
const COUNT_MS = 3500, END_MS = 6500, STUN_MS = 900, IMM_MS = 2200, TORCH_MS = 12000, BOOT_MS = 6000, BOOT_K = 1.35;
const PING_EVERY = 6000, PING_LEN = 1300, TICK = 100;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
const pick = a => a[Math.floor(Math.random() * a.length)];
const optNum = (v, ok, d) => { const n = parseInt(v, 10); return ok.includes(n) ? n : d; };
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------------ labirent (tohumdan, her cihazda aynı) */
const mazeCache = {};
function maze(seed) {
  if (mazeCache[seed]) return mazeCache[seed];
  const r = mulberry(seed), g = new Uint8Array(GW * GH).fill(1);
  const at = (x, y) => y * GW + x;
  const seen = new Uint8Array(CW * CH), stack = [[Math.floor(r() * CW), Math.floor(r() * CH)]];
  seen[stack[0][1] * CW + stack[0][0]] = 1; g[at(stack[0][0] * 2 + 1, stack[0][1] * 2 + 1)] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy, dx, dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < CW && y < CH && !seen[y * CW + x]);
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = nb[Math.floor(r() * nb.length)];
    seen[ny * CW + nx] = 1; g[at(cx * 2 + 1 + dx, cy * 2 + 1 + dy)] = 0; g[at(nx * 2 + 1, ny * 2 + 1)] = 0;
    stack.push([nx, ny]);
  }
  // döngüler: duvarların bir kısmını kaldır (çıkmaz sokakları azaltır, kovalamaca olur)
  for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
    if (!g[at(x, y)] || (x % 2 === 1 && y % 2 === 1)) continue;
    const hz = !g[at(x - 1, y)] && !g[at(x + 1, y)] && g[at(x, y - 1)] && g[at(x, y + 1)];
    const vt = !g[at(x, y - 1)] && !g[at(x, y + 1)] && g[at(x - 1, y)] && g[at(x + 1, y)];
    if ((hz || vt) && r() < .14) g[at(x, y)] = 0;
  }
  // süs: zemin çeşitleri, duvar meşaleleri
  const deco = new Uint8Array(GW * GH);
  for (let i = 0; i < deco.length; i++) deco[i] = Math.floor(r() * 256);
  return (mazeCache[seed] = { g, deco, seed });
}
const wallAt = (m, tx, ty) => tx < 0 || ty < 0 || tx >= GW || ty >= GH || m.g[ty * GW + tx] === 1;
const cellC = (cx, cy) => [(cx * 2 + 1.5) * TS, (cy * 2 + 1.5) * TS];
function collide(m, b) {
  for (let it = 0; it < 3; it++) {
    const tx0 = Math.floor((b.x - PR) / TS), tx1 = Math.floor((b.x + PR) / TS), ty0 = Math.floor((b.y - PR) / TS), ty1 = Math.floor((b.y + PR) / TS);
    let hit = false;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (!wallAt(m, tx, ty)) continue;
      const cx = clamp(b.x, tx * TS, tx * TS + TS), cy = clamp(b.y, ty * TS, ty * TS + TS), dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d >= PR) continue;
      hit = true;
      if (d > 1e-6) { b.x += dx / d * (PR - d); b.y += dy / d * (PR - d); }
      else { b.x = tx * TS + TS / 2 + (b.x < tx * TS + TS / 2 ? -TS / 2 - PR : TS / 2 + PR); }
    }
    if (!hit) break;
  }
}
function moveBody(m, b, ix, iy, spd, dt) {
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  const n = Math.max(1, Math.ceil(spd * dt / 12));
  for (let i = 0; i < n; i++) { b.x += ix * spd * dt / n; b.y += iy * spd * dt / n; collide(m, b); }
}
// hücre (tile) BFS: botlar ve yerleşim için
function bfsTiles(m, sx, sy) {
  const d = new Int16Array(GW * GH).fill(-1), par = new Int32Array(GW * GH).fill(-1), q = [sy * GW + sx]; d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], x = c % GW, y = (c - x) / GW;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (wallAt(m, nx, ny)) continue;
      const n = ny * GW + nx; if (d[n] >= 0) continue; d[n] = d[c] + 1; par[n] = c; q.push(n);
    }
  }
  return { d, par };
}
const tileOf = v => Math.floor(v / TS);

/* ------------------------------------------------------------------ kurallar (yöneten cihaz) */
let uiRef = null;
function fastOut(o) { if (uiRef && uiRef.fast && uiRef.mode === 'online') { try { uiRef.fast(o); } catch { /* */ } } }
const pname = (st, i) => (st.players[i] ? st.players[i].name : '?');
function setPhase(st, ph, ms) { st.phase = ph; st.endsAt = Date.now() + ms; st.dur = Math.max(1, ms); }
function startRound(st, ctx) {
  const n = st.players.length;
  st.round++; st.seed = (Math.random() * 2 ** 31) >>> 0;
  const m = maze(st.seed);
  // anahtar: ortaya yakın bir hücre
  const kc = [Math.floor(CW / 2 + (Math.random() - .5) * 3), Math.floor(CH / 2 + (Math.random() - .5) * 2)];
  const [kx, ky] = cellC(kc[0], kc[1]);
  const fk = bfsTiles(m, tileOf(kx), tileOf(ky));
  const cells = []; for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) { const [x, y] = cellC(cx, cy); cells.push({ cx, cy, x, y, d: fk.d[tileOf(y) * GW + tileOf(x)] }); }
  cells.sort((a, b) => a.d - b.d);
  const maxD = cells[cells.length - 1].d;
  // çıkış: anahtardan en uzak %20'lik dilimden
  const far = cells.filter(c => c.d >= maxD * .8), ex = pick(far);
  // başlangıç: anahtara benzer uzaklıkta (adil), birbirinden ayrık hücreler
  const band = cells.filter(c => c.d >= maxD * .45 && c.d <= maxD * .7 && dist(c.x, c.y, ex.x, ex.y) > TS * 3);
  const spawns = [];
  for (let i = 0; i < n; i++) {
    let best = null, bs = -1;
    for (let t = 0; t < 40; t++) { const c = pick(band.length ? band : cells); const s = Math.min(9999, ...spawns.map(o => dist(o.x, o.y, c.x, c.y))); if (s > bs) { bs = s; best = c; } }
    spawns.push(best);
  }
  st.pos = spawns.map(c => ({ x: c.x, y: c.y, t: Date.now() }));
  st.key = { x: kx, y: ky }; st.holder = -1; st.exit = { x: ex.x, y: ex.y };
  st.stun = Array(n).fill(0); st.imm = Array(n).fill(0); st.torch = Array(n).fill(0); st.boot = Array(n).fill(0);
  st.items = []; st.idc = 0;
  const free = cells.filter(c => c.d > 3 && dist(c.x, c.y, ex.x, ex.y) > TS * 2 && !spawns.includes(c));
  for (let i = 0; i < 2 + Math.ceil(n / 2); i++) { const c = free.splice(Math.floor(Math.random() * free.length), 1)[0]; if (c) st.items.push({ id: ++st.idc, k: i % 2 ? 'cizme' : 'fener', x: c.x, y: c.y }); }
  st.bot = {}; st.players.forEach((p, i) => { if (p.isBot) st.bot[i] = { path: null, re: 0, seen: new Set(), knowKey: false, knowExit: false, hold: null, tgt: null }; });
  st.pingAt = 0; st.last = null; st.spawnVer++;
  setPhase(st, 'count', COUNT_MS);
  ctx.emit({ t: 'round', round: st.round }, `🗝️ Tur ${st.round}/${st.rounds}: karanlık labirentte anahtarı bul, çıkışa koş!`, 'gold');
  ctx.sync();
}
function giveKey(st, pi, ctx, from) {
  const now = Date.now();
  st.holder = pi; st.key = null; st.imm[pi] = now + IMM_MS; st.pingAt = now + 1500;
  if (from >= 0) { st.stun[from] = now + STUN_MS; st.stats[pi].steal++; }
  st.stats[pi].got++;
  const p = st.pos[pi];
  ctx.emit({ t: 'key', pi, from, x: Math.round(p.x), y: Math.round(p.y) }, from >= 0 ? `🤚 ${pname(st, pi)} anahtarı ${pname(st, from)} oyuncusundan kaptı!` : `🗝️ ${pname(st, pi)} anahtarı buldu!`, 'gold');
  Object.values(st.bot).forEach(b => { b.re = 0; });
}
function hostRules(st, ctx) {
  const now = Date.now(), n = st.players.length; let dirty = false;
  // eşyalar
  for (let k = st.items.length - 1; k >= 0; k--) {
    const it = st.items[k];
    for (let i = 0; i < n; i++) {
      const p = st.pos[i]; if (dist(p.x, p.y, it.x, it.y) > PICK) continue;
      if (it.k === 'fener') st.torch[i] = now + TORCH_MS; else st.boot[i] = now + BOOT_MS;
      st.items.splice(k, 1); dirty = true;
      ctx.emit({ t: 'item', pi: i, k: it.k, x: it.x, y: it.y }, `${it.k === 'fener' ? '🔦' : '👢'} ${pname(st, i)} ${it.k === 'fener' ? 'büyük fener' : 'hız çizmesi'} buldu!`);
      break;
    }
  }
  // yerdeki anahtar
  if (st.key && st.holder < 0) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < n; i++) { if (st.stun[i] > now) continue; const p = st.pos[i], d = dist(p.x, p.y, st.key.x, st.key.y); if (d <= PICK && d < bd) { bd = d; best = i; } }
    if (best >= 0) { giveKey(st, best, ctx, -1); dirty = true; }
  }
  // kapma
  if (st.holder >= 0 && st.imm[st.holder] <= now) {
    const h = st.holder, ph = st.pos[h];
    for (let i = 0; i < n; i++) {
      if (i === h || st.stun[i] > now) continue;
      const p = st.pos[i]; if (dist(p.x, p.y, ph.x, ph.y) <= TOUCH) { giveKey(st, i, ctx, h); dirty = true; break; }
    }
  }
  // çıkış
  if (st.holder >= 0) { const p = st.pos[st.holder]; if (dist(p.x, p.y, st.exit.x, st.exit.y) <= EXIT_R) { endRound(st, ctx, st.holder); return true; } }
  if (st.holder >= 0 && now >= st.pingAt) { st.pingAt = now + PING_EVERY; ctx.emit({ t: 'ping', pi: st.holder, x: Math.round(st.pos[st.holder].x), y: Math.round(st.pos[st.holder].y) }); Object.values(st.bot).forEach(b => { b.re = 0; }); }
  return dirty;
}
function endRound(st, ctx, winner) {
  if (st.phase !== 'play') return;
  const n = st.players.length, rows = [];
  for (let i = 0; i < n; i++) {
    const s = st.stats[i], w = i === winner;
    const pts = (w ? 5 : 0) + (i === st.holder && !w ? 1 : 0) + s.steal;
    rows.push({ pi: i, pts, note: w ? 'Kapıdan kaçtı! +5' : i === st.holder ? 'Anahtar elindeydi +1' : s.steal ? `${s.steal} kapma` : '—', win: w });
    st.scores[i] += pts;
  }
  st.last = { round: st.round, winner, rows };
  st.stats = st.players.map(() => ({ got: 0, steal: 0 }));
  setPhase(st, 'end', END_MS);
  ctx.emit({ t: 'roundEnd', winner }, winner >= 0 ? `🚪 ${pname(st, winner)} anahtarla kapıdan kaçtı!` : '⏱ Süre doldu, kimse kaçamadı!', 'gold');
  ctx.sync();
}
function finish(st, ctx) {
  setPhase(st, 'over', 0);
  const ranking = st.players.map((p, i) => ({ pi: i, score: st.scores[i], label: `${st.scores[i]} puan` })).sort((a, b) => b.score - a.score);
  ctx.emit({ t: 'over' }, `🏁 Oyun bitti! Labirentin ustası: ${pname(st, ranking[0].pi)}`, 'gold');
  ctx.sync();
  ctx.later(900, () => ctx.end({ title: `${pname(st, ranking[0].pi)} labirentin ustası!`, ranking, note: 'Kaçan +5, her anahtar kapma +1, süre bitince anahtarı tutan +1.' }));
}

/* ---- botlar: keşfet, gördüğünü kovala ---- */
function botStep(st, pi, dt, now) {
  const b = st.bot[pi], p = st.pos[pi], m = maze(st.seed);
  if (st.stun[pi] > now) return;
  const vis = st.torch[pi] > now ? VIS_TORCH : VIS;
  const tx = tileOf(p.x), ty = tileOf(p.y);
  for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) if (x >= 0 && y >= 0 && x < GW && y < GH && dist(p.x, p.y, (x + .5) * TS, (y + .5) * TS) < vis) b.seen.add(y * GW + x);
  if (st.key && dist(p.x, p.y, st.key.x, st.key.y) < vis) b.knowKey = true;
  if (dist(p.x, p.y, st.exit.x, st.exit.y) < vis) b.knowExit = true;
  if (st.holder >= 0 && st.holder !== pi) { const h = st.pos[st.holder]; if (dist(p.x, p.y, h.x, h.y) < vis || now < st.pingAt - PING_EVERY + PING_LEN) b.hold = { x: h.x, y: h.y, at: now }; }
  if (now >= b.re || !b.path || !b.path.length) {
    b.re = now + 450 + Math.random() * 250;
    const f = bfsTiles(m, tx, ty);
    let goal = -1;
    const T = (x, y) => tileOf(y) * GW + tileOf(x);
    if (st.holder === pi) goal = T(st.exit.x, st.exit.y);   // anahtar pusulası çıkışı gösterir
    else if (st.key && b.knowKey) goal = T(st.key.x, st.key.y);
    else if (st.holder >= 0 && b.hold && now - b.hold.at < 4000) goal = T(b.hold.x, b.hold.y);
    if (goal < 0) {   // keşif: en yakın görülmemiş karo
      let bd = 1e9;
      for (let c = 0; c < f.d.length; c++) { if (f.d[c] <= 0 || b.seen.has(c)) continue; const s = f.d[c] + Math.random() * 3; if (s < bd) { bd = s; goal = c; } }
      if (goal < 0) { const cs = []; for (let c = 0; c < f.d.length; c++) if (f.d[c] > 4) cs.push(c); goal = pick(cs); }
    }
    const path = []; let c = goal, k = 0; while (c >= 0 && f.d[c] > 0 && k++ < 400) { path.push([(c % GW + .5) * TS, (Math.floor(c / GW) + .5) * TS]); c = f.par[c]; }
    b.path = path.reverse();
    if (goal >= 0 && st.key && st.holder < 0 && goal === T(st.key.x, st.key.y)) b.path.push([st.key.x, st.key.y]);
  }
  let ix = 0, iy = 0;
  if (b.path && b.path.length) {
    let w = b.path[0];
    if (dist(p.x, p.y, w[0], w[1]) < 10) { b.path.shift(); w = b.path[0]; }
    if (w) { const d = dist(p.x, p.y, w[0], w[1]) || 1; ix = (w[0] - p.x) / d; iy = (w[1] - p.y) / d; }
  }
  // anahtar taşıyan yakındaysa doğrudan üstüne
  if (st.holder >= 0 && st.holder !== pi) { const h = st.pos[st.holder], d = dist(p.x, p.y, h.x, h.y); if (d < TS * 1.2 && d > 1) { ix = (h.x - p.x) / d; iy = (h.y - p.y) / d; } }
  const body = { x: p.x, y: p.y };
  moveBody(m, body, ix, iy, SPEED * .88 * (st.boot[pi] > now ? BOOT_K : 1), dt);
  st.pos[pi] = { x: Math.round(body.x * 10) / 10, y: Math.round(body.y * 10) / 10, t: now };
}
function tick(st, ctx) {
  const now = Date.now(), dt = clamp((now - st.lastTick) / 1000, 0, .25); st.lastTick = now;
  let dirty = false;
  if (st.phase === 'count') { if (now >= st.endsAt) { setPhase(st, 'play', st.time * 1000); st.pos.forEach(p => { p.t = now; }); st.pingAt = now + PING_EVERY; ctx.emit({ t: 'go' }, 'Fenerler yandı, KOŞ!'); dirty = true; } }
  else if (st.phase === 'play') {
    const arr = [];
    Object.keys(st.bot).forEach(k => { botStep(st, +k, dt, now); const p = st.pos[k]; arr.push([+k, Math.round(p.x), Math.round(p.y)]); });
    if (arr.length) { arr.forEach(a => feedUI(a[0], a[1], a[2])); fastOut({ t: 'b', p: arr }); }
    if (hostRules(st, ctx)) dirty = true;
    if (st.phase === 'play' && now >= st.endsAt) { endRound(st, ctx, -1); dirty = true; }
  } else if (st.phase === 'end') { if (now >= st.endsAt) { if (st.round < st.rounds) startRound(st, ctx); else finish(st, ctx); dirty = true; } }
  if (dirty || now - st.lastSync >= 1000) { st.lastSync = now; ctx.sync(); }
}
function runLoop(st, ctx) {
  const id = ++st.loopId;
  const step = () => { if (st.loopId !== id || st.phase === 'over') return; try { tick(st, ctx); } catch (e) { console.error(e); } if (st.phase !== 'over') ctx.later(TICK, step); };
  ctx.later(TICK, step);
}
function applyPos(st, pi, x, y) {
  if (st.phase !== 'play' || !st.players[pi] || st.players[pi].isBot || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const p = st.pos[pi], now = Date.now(), maxd = SPEED * BOOT_K * clamp((now - p.t) / 1000, 0, 1.5) * 1.4 + 50, d = dist(x, y, p.x, p.y);
  if (st.stun[pi] > now) return;
  if (d > maxd) { const k = maxd / d; x = p.x + (x - p.x) * k; y = p.y + (y - p.y) * k; }
  st.pos[pi] = { x: clamp(x, TS, W - TS), y: clamp(y, TS, H - TS), t: now };
}
function hostPos(seat, x, y, cid) {
  const R0 = CFX.Room, g = R0 && R0.game;
  if (!g || !g.state || g.def.id !== 'golgelabirent' || !R0.isRunner() || g.result) return;
  if (cid !== undefined && (!g.players[seat] || g.players[seat].cid !== cid)) return;
  applyPos(g.state, seat, x, y);
}

/* ------------------------------------------------------------------ arayüz */
let root = null, ui = null, V = null, cv = null, cg = null, fogCv = null, stage = null, mini = null;
let sw = 300, sh = 300, dpr = 1, cam = { x: 0, y: 0, s: 1 }, raf = 0, lastT = 0, ro = null, hudT = null;
let av = null, rp = [], keys = new Set(), joy = { on: false, id: null, bx: 0, by: 0, dx: 0, dy: 0 }, joyEl = null;
let miniN = 0, seenMap = null, seenSeed = -1, spawnSeen = -1, lastSend = 0, mazeCv = null, mazeFor = -1, parts = [], pings = [], chipKey = '', popT = null;
const ME = () => (V ? V.me : -1);
const q = s => root && root.querySelector(s);
const hostClock = () => (ui && ui.hostNow ? ui.hostNow() : Date.now());
const isTouch = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;

function feedUI(pi, x, y) { if (!root || !V) return; const r = rp[pi] || (rp[pi] = { x, y, buf: [], walk: 0, ph: 0, h: 0 }); r.buf.push([performance.now(), x, y]); if (r.buf.length > 20) r.buf.shift(); }
function onFast(m) {
  if (!m || !V) return;
  if (m.t === 'p') { if (ui && ui.isHost) hostPos(m.seat, +m.x, +m.y, m.id); if (m.seat !== ME()) feedUI(m.seat, +m.x, +m.y); }
  else if (m.t === 'b' && Array.isArray(m.p)) { if (ui && ui.isHost) return; m.p.forEach(a => { if (Array.isArray(a) && V.players[a[0]] && a[0] !== ME()) feedUI(a[0], +a[1], +a[2]); }); }
}
function stepRemotes(dt) {
  const t = performance.now() - 130;
  rp.forEach((r, i) => {
    if (!r || i === ME()) return;
    let x = r.x, y = r.y;
    const b = r.buf;
    while (b.length > 2 && b[1][0] <= t) b.shift();
    if (b.length >= 2 && b[0][0] <= t) { const [t0, x0, y0] = b[0], [t1, x1, y1] = b[1], k = clamp((t - t0) / Math.max(1, t1 - t0), 0, 1); x = x0 + (x1 - x0) * k; y = y0 + (y1 - y0) * k; }
    else if (b.length) { x = b[b.length - 1][1]; y = b[b.length - 1][2]; }
    const mv = Math.hypot(x - r.x, y - r.y);
    if (mv > .3) r.h = Math.atan2(y - r.y, x - r.x);
    r.walk = clamp(r.walk + (mv > .4 ? dt * 6 : -dt * 6), 0, 1); r.ph += mv * .12;
    r.x = x; r.y = y;
  });
}
function stepMe(dt) {
  if (!av || !V || ME() < 0) return;
  const me = ME(), now = hostClock();
  if (V.phase !== 'play' || V.stun[me] > now) { av.walk = Math.max(0, av.walk - dt * 6); return; }
  let ix = 0, iy = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) ix -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) ix += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) iy -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) iy += 1;
  if (joy.on) { ix = joy.dx; iy = joy.dy; }
  const x0 = av.x, y0 = av.y;
  moveBody(maze(V.seed), av, ix, iy, SPEED * (V.boot[me] > now ? BOOT_K : 1), dt);
  const mv = Math.hypot(av.x - x0, av.y - y0);
  if (mv > .2) av.h = Math.atan2(av.y - y0, av.x - x0);
  av.walk = clamp(av.walk + (mv > .3 ? dt * 6 : -dt * 6), 0, 1); av.ph += mv * .12;
  const t = performance.now();
  if (t - lastSend > 95) {
    lastSend = t;
    if (ui.isHost) hostPos(me, av.x, av.y);
    if (ui.mode === 'online' && ui.fast) ui.fast({ t: 'p', x: Math.round(av.x), y: Math.round(av.y) });
  }
}
function posOf(i) { if (i === ME() && av) return av; return rp[i] || (V && V.pos[i] ? { x: V.pos[i][0], y: V.pos[i][1], walk: 0, ph: 0, h: 0 } : { x: 0, y: 0 }); }
function visR(i) { return V.torch[i] > hostClock() ? VIS_TORCH : VIS; }

/* ---- çizim ---- */
function buildMaze() {
  const m = maze(V.seed), k = 1, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const g = c.getContext('2d');
  for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) {
    const x = tx * TS, y = ty * TS, d = m.deco[ty * GW + tx];
    if (!wallAt(m, tx, ty)) {
      const sh = 42 + (d % 12);
      g.fillStyle = `rgb(${sh + 8},${sh},${sh + 18})`; g.fillRect(x, y, TS, TS);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, TS / 2 - 1, TS / 2 - 1); g.strokeRect(x + TS / 2, y + 1, TS / 2 - 1, TS / 2 - 1); g.strokeRect(x + 1, y + TS / 2, TS / 2 - 1, TS / 2 - 1); g.strokeRect(x + TS / 2, y + TS / 2, TS / 2 - 1, TS / 2 - 1);
      if (d < 18) { g.fillStyle = 'rgba(90,140,70,.35)'; g.beginPath(); g.arc(x + 12 + d, y + 20 + (d % 7) * 4, 6 + d % 5, 0, TAU); g.fill(); }        // yosun
      if (d > 244) { g.strokeStyle = 'rgba(230,220,200,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 20, y + 40); g.lineTo(x + 44, y + 34); g.moveTo(x + 30, y + 30); g.lineTo(x + 34, y + 46); g.stroke(); }   // kemik
      if (d > 200 && d < 210) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(x + 10, y + 50); g.lineTo(x + 30, y + 38); g.lineTo(x + 26, y + 52); g.closePath(); g.fill(); }
    } else {
      const top = !wallAt(m, tx, ty + 1);
      g.fillStyle = '#1c1626'; g.fillRect(x, y, TS, TS);
      const br = 70 + (d % 18);
      for (let r = 0; r < 4; r++) for (let cI = 0; cI < 2; cI++) {
        const bx = x + cI * 32 - (r % 2 ? 16 : 0), by = y + r * 16;
        g.fillStyle = `rgb(${br + 12 + ((d >> (r + cI)) & 7)},${br - 2},${br - 10})`;
        g.fillRect(Math.max(x, bx + 2), by + 2, Math.min(28, x + TS - bx - 4), 12);
        if (r % 2) { g.fillRect(x + 50, by + 2, 12, 12); }
      }
      if (top) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + TS - 8, TS, 8); if (d % 9 === 0) { g.fillStyle = '#6b4423'; g.fillRect(x + 28, y + 30, 8, 18); } }   // meşale sapı
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, y, TS, 3);
    }
  }
  mazeCv = c; mazeFor = V.seed;
  // 2.5B: kameraya bakan duvar yüzü (ayakta çizilir)
  const f = document.createElement('canvas'); f.width = TS; f.height = WALL_H; const fg = f.getContext('2d');
  const gr = fg.createLinearGradient(0, 0, 0, WALL_H); gr.addColorStop(0, '#6e5a52'); gr.addColorStop(1, '#3a2c2a'); fg.fillStyle = gr; fg.fillRect(0, 0, TS, WALL_H);
  for (let r = 0; r < 3; r++) for (let cI = -1; cI < 3; cI++) { const bx = cI * 32 + (r % 2 ? 16 : 0), by = r * (WALL_H / 3); fg.fillStyle = `rgba(${120 + r * 6},${96 + cI * 4},${84},.85)`; fg.fillRect(bx + 2, by + 2, 28, WALL_H / 3 - 4); }
  fg.fillStyle = 'rgba(255,255,255,.14)'; fg.fillRect(0, 0, TS, 3); fg.fillStyle = 'rgba(0,0,0,.35)'; fg.fillRect(0, WALL_H - 5, TS, 5);
  wallFace = f;
}
const WALL_H = 46;
let wallFace = null;
function standWalls(g, f, vr, spect) {
  const m = maze(V.seed), vw = sw / cam.s, vh = sh / cam.s;
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1), x1 = Math.min(GW - 1, Math.ceil((cam.x + vw) / TS) + 1), y1 = Math.min(GH - 2, Math.ceil((cam.y + vh) / TS) + 2);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!wallAt(m, tx, ty) || wallAt(m, tx, ty + 1)) continue;
    if (!spect && !(seenMap && (seenMap[ty * GW + tx] || seenMap[(ty + 1) * GW + tx]))) continue;
    const x = tx * TS, y = (ty + 1) * TS, d = spect ? 0 : dist(x + TS / 2, y, f.x, f.y), dark = spect ? 0 : clamp((d - vr * .55) / (vr * .5), 0, 1) * .55 + (d > vr ? .25 : 0);
    CFX.P25.stand(g, x + TS / 2, y, gg => { gg.drawImage(wallFace, x, y - WALL_H, TS, WALL_H); if (dark > 0) { gg.fillStyle = `rgba(5,3,10,${dark.toFixed(2)})`; gg.fillRect(x, y - WALL_H, TS, WALL_H); } });
  }
}
function drawKey(g, x, y, t, s = 1) {
  g.save(); g.translate(x, y + Math.sin(t / 300) * 3); g.scale(s, s); g.rotate(-.5);
  const gl = g.createRadialGradient(0, 0, 2, 0, 0, 34); gl.addColorStop(0, 'rgba(255,220,90,.55)'); gl.addColorStop(1, 'rgba(255,220,90,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
  g.fillStyle = '#ffd34a'; g.strokeStyle = '#7a4a00'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(-10, 0, 9, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#7a4a00'; g.beginPath(); g.arc(-10, 0, 3.5, 0, TAU); g.fill();
  g.fillStyle = '#ffd34a'; g.fillRect(-2, -3, 22, 6); g.strokeRect(-2, -3, 22, 6); g.fillRect(12, 2, 4, 7); g.fillRect(17, 2, 3, 5);
  g.restore();
}
function drawExit(g, x, y, t, open) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#0b0710'; g.beginPath(); g.ellipse(0, 4, 30, 26, 0, 0, TAU); g.fill();
  for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(${open ? '120,255,170' : '180,140,255'},${.18 - i * .035})`; g.beginPath(); g.ellipse(0, 4, 18 + i * 6 + Math.sin(t / 300 + i) * 2, 14 + i * 5, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#3a2a4a'; g.strokeStyle = '#8a6ab0'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) { g.fillRect(-20 + i * 2, -14 + i * 7, 40 - i * 4, 6); }
  g.font = '900 13px Nunito, sans-serif'; g.textAlign = 'center'; g.fillStyle = open ? '#9dffb8' : '#d7c4ff'; g.fillText('ÇIKIŞ', 0, -24);
  g.restore();
}
function drawItem(g, it, t) {
  g.save(); g.translate(it.x, it.y + Math.sin(t / 260 + it.id) * 3);
  const gl = g.createRadialGradient(0, 0, 2, 0, 0, 26); gl.addColorStop(0, it.k === 'fener' ? 'rgba(255,200,90,.6)' : 'rgba(120,200,255,.5)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill();
  g.font = '24px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.k === 'fener' ? '🔦' : '👢', 0, 0);
  g.restore();
}
function drawHero(g, i, pos, t) {
  const p = V.players[i], now = hostClock(), hold = V.holder === i, me = i === ME();
  const bob = Math.abs(Math.sin(pos.ph || 0)) * 3 * (pos.walk || 0);
  g.save(); g.translate(pos.x, pos.y);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 14, 16, 6, 0, 0, TAU); g.fill();
  g.translate(0, -bob);
  if (V.imm[i] > now && Math.sin(t / 70) > 0) g.globalAlpha = .6;
  // pelerin
  g.fillStyle = shade(p.color, -.35); g.beginPath(); g.moveTo(-15, -2); g.quadraticCurveTo(0, 22, 15, -2); g.lineTo(12, 12); g.quadraticCurveTo(0, 20, -12, 12); g.closePath(); g.fill();
  // gövde + kukuleta
  const gr = g.createRadialGradient(-5, -8, 2, 0, 0, PR + 2); gr.addColorStop(0, shade(p.color, .35)); gr.addColorStop(1, p.color);
  g.fillStyle = gr; g.strokeStyle = shade(p.color, -.5); g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, PR, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#f2d2b0'; g.beginPath(); g.ellipse(Math.cos(pos.h || 0) * 3, 2 + Math.sin(pos.h || 0) * 2, 10, 9, 0, 0, TAU); g.fill();
  const ex = Math.cos(pos.h || 0) * 3.5, ey = 1 + Math.sin(pos.h || 0) * 2.5;
  g.fillStyle = '#1a0f22'; g.beginPath(); g.arc(-4 + ex, ey, 2, 0, TAU); g.arc(4 + ex, ey, 2, 0, TAU); g.fill();
  // fener (bakılan yönde)
  const lx = Math.cos(pos.h || 0) * 20, ly = Math.sin(pos.h || 0) * 20;
  g.fillStyle = '#4a3020'; g.fillRect(lx - 4, ly - 6, 8, 10);
  g.fillStyle = `rgba(255,${200 + Math.sin(t / 90) * 30},90,.95)`; g.beginPath(); g.arc(lx, ly - 1, 4, 0, TAU); g.fill();
  if (V.stun[i] > now) for (let k = 0; k < 3; k++) { const a = t / 200 + k * TAU / 3; g.fillStyle = '#fff59a'; g.beginPath(); g.arc(Math.cos(a) * 14, -PR - 6 + Math.sin(a) * 4, 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  if (hold) drawKey(g, 0, -PR - 16, t, .8);
  g.restore();
  // isim
  g.save(); g.font = '900 12px Nunito, sans-serif'; g.textAlign = 'center';
  const label = me ? 'SEN' : p.name, w = g.measureText(label).width + 12, y = pos.y - PR - (hold ? 40 : 14);
  g.fillStyle = me ? '#ffffff' : p.color; g.beginPath(); g.roundRect ? g.roundRect(pos.x - w / 2, y - 9, w, 17, 8) : g.rect(pos.x - w / 2, y - 9, w, 17); g.fill();
  g.fillStyle = '#1a0b2e'; g.fillText(label, pos.x, y + 4); g.restore();
}
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function shade(h, k) { if (!/^#[0-9a-f]{6}$/i.test(h)) return h; const c = hex2rgb(h), tgt = k < 0 ? [20, 10, 30] : [255, 255, 255], a = Math.abs(k); return `rgb(${c.map((v, i) => Math.round(v + (tgt[i] - v) * a)).join(',')})`; }

function resize() {
  if (!stage || !cv) return;
  const r = stage.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
  sw = Math.max(200, r.width); sh = Math.max(200, r.height);
  cv.width = Math.round(sw * dpr); cv.height = Math.round(sh * dpr);
  fogCv.width = cv.width; fogCv.height = cv.height;
  cam.s = clamp(Math.min(sw, sh) / (TS * 7.5), .55, 1.25);
}
function updateSeen() {
  if (!V || ME() < 0 || !av) return;
  if (seenSeed !== V.seed) { seenMap = new Uint8Array(GW * GH); seenSeed = V.seed; }
  const r = visR(ME()), tx = tileOf(av.x), ty = tileOf(av.y), n = Math.ceil(r / TS) + 1;
  for (let y = ty - n; y <= ty + n; y++) for (let x = tx - n; x <= tx + n; x++) if (x >= 0 && y >= 0 && x < GW && y < GH && dist(av.x, av.y, (x + .5) * TS, (y + .5) * TS) < r + TS * .5) seenMap[y * GW + x] = 1;
}
function draw(t) {
  if (!cg || !V) return;
  if (mazeFor !== V.seed) buildMaze();
  const g0 = cg, me = ME(), spect = me < 0, now = hostClock(), P25 = CFX.P25, v25 = P25.on;
  const f = spect ? { x: W / 2, y: H / 2 } : posOf(me);
  if (spect) cam.s = Math.min(sw / W, sh / H);
  const vw = sw / cam.s, vh = sh / cam.s;
  cam.x = W > vw ? clamp(f.x - vw / 2, 0, W - vw) : (W - vw) / 2;
  cam.y = H > vh ? clamp(f.y - vh / 2, 0, H - vh) : (H - vh) / 2;
  g0.setTransform(dpr, 0, 0, dpr, 0, 0); g0.fillStyle = '#07040c'; g0.fillRect(0, 0, sw, sh);
  let g = v25 ? P25.begin(g0, { mode: 'fill', far: .68, bg: '#07040c' }) : g0;
  g.save(); g.scale(cam.s, cam.s); g.translate(-cam.x, -cam.y);
  g.drawImage(mazeCv, 0, 0);
  drawExit(g, V.exit.x, V.exit.y, t, V.holder === me && me >= 0);
  V.items.forEach(it => drawItem(g, it, t));
  if (V.key) drawKey(g, V.key.x, V.key.y, t, 1.1);
  const vr = spect ? 1e9 : visR(me);
  const list = V.players.map((_, i) => i).filter(i => spect || i === me || dist(posOf(i).x, posOf(i).y, f.x, f.y) < vr + 10).sort((a, b) => posOf(a).y - posOf(b).y);
  if (v25 && wallFace) standWalls(g, f, vr, spect);
  list.forEach(i => { const p = posOf(i); P25.stand(g, p.x, p.y, gg => drawHero(gg, i, p, t)); });
  parts = parts.filter(p => { p.l -= 1 / 60; p.x += p.vx / 60; p.y += p.vy / 60; if (p.l <= 0) return false; g.globalAlpha = clamp(p.l * 1.5, 0, 1); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); g.globalAlpha = 1; return true; });
  g.restore();
  // sis
  if (!spect) {
    const fg = fogCv.getContext('2d');
    fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, sw, sh);
    const x0 = Math.max(0, Math.floor(cam.x / TS)), y0 = Math.max(0, Math.floor(cam.y / TS)), x1 = Math.min(GW - 1, Math.floor((cam.x + vw) / TS)), y1 = Math.min(GH - 1, Math.floor((cam.y + vh) / TS));
    fg.fillStyle = '#05030a'; fg.fillRect(0, 0, sw, sh);
    fg.globalCompositeOperation = 'destination-out';
    fg.fillStyle = 'rgba(0,0,0,.32)';      // hafızadaki yerler soluk görünür
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (seenMap && seenMap[y * GW + x]) fg.fillRect((x * TS - cam.x) * cam.s - .5, (y * TS - cam.y) * cam.s - .5, TS * cam.s + 1, TS * cam.s + 1);
    const sx = (f.x - cam.x) * cam.s, sy = (f.y - cam.y) * cam.s, rr = vr * cam.s * (1 + Math.sin(t / 140) * .015);
    const gr = fg.createRadialGradient(sx, sy, rr * .25, sx, sy, rr);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.7, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    fg.fillStyle = gr; fg.beginPath(); fg.arc(sx, sy, rr, 0, TAU); fg.fill();
    fg.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fogCv, 0, 0);
    // fener sıcaklığı
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wg = g.createRadialGradient(sx, sy, 0, sx, sy, rr); wg.addColorStop(0, 'rgba(255,190,90,.10)'); wg.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = wg; g.fillRect(0, 0, sw, sh);
  }
  if (v25) { P25.end(g0); g = g0; }
  // anahtar pusulası: taşıyan, çıkışın yönünü görür
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!spect && V.holder === me && V.phase === 'play') {
    const ex = (V.exit.x - cam.x) * cam.s, ey = (V.exit.y - cam.y) * cam.s;
    if (ex < 30 || ey < 30 || ex > sw - 30 || ey > sh - 30) {
      const cx = sw / 2, cy = sh / 2, a = Math.atan2(ey - cy, ex - cx), rr = Math.min(sw, sh) / 2 - 34;
      const ax = cx + Math.cos(a) * rr, ay = cy + Math.sin(a) * rr, pulse = 1 + Math.sin(t / 160) * .12;
      g.save(); g.translate(ax, ay); g.rotate(a); g.scale(pulse, pulse);
      g.fillStyle = '#9dffb8'; g.strokeStyle = '#0b3a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 0); g.lineTo(-10, -13); g.lineTo(-4, 0); g.lineTo(-10, 13); g.closePath(); g.fill(); g.stroke();
      g.restore();
      g.font = '18px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚪', ax - Math.cos(a) * 30, ay - Math.sin(a) * 30);
    }
  }
  pings = pings.filter(pg => {
    const k = (performance.now() - pg.at) / PING_LEN; if (k >= 1) return false;
    let sx = (pg.x - cam.x) * cam.s, sy = (pg.y - cam.y) * cam.s;
    const off = sx < 0 || sy < 0 || sx > sw || sy > sh;
    sx = clamp(sx, 24, sw - 24); sy = clamp(sy, 24, sh - 24);
    g.strokeStyle = `rgba(255,211,74,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, 10 + k * 46, 0, TAU); g.stroke();
    g.fillStyle = `rgba(255,211,74,${1 - k * .6})`; g.font = '900 20px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(off ? '🗝️' : '', sx, sy);
    return true;
  });
}
function drawMini() {
  if (!mini || !V || !mazeCv) return;
  const g = mini.getContext('2d'), w = mini.width, h = mini.height, k = w / W, me = ME();
  g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(5,3,10,.85)'; g.fillRect(0, 0, w, h);
  const m = maze(V.seed);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (me >= 0 && !(seenMap && seenMap[y * GW + x])) continue;
    g.fillStyle = wallAt(m, x, y) ? '#5a4a6a' : '#2a2236'; g.fillRect(x * TS * k, y * TS * k, TS * k + .5, TS * k + .5);
  }
  const ex = V.exit, et = tileOf(ex.y) * GW + tileOf(ex.x);
  if (me < 0 || (seenMap && seenMap[et])) { g.fillStyle = '#b48cff'; g.fillRect(ex.x * k - 3, ex.y * k - 3, 6, 6); }
  if (V.key) { const kt = tileOf(V.key.y) * GW + tileOf(V.key.x); if (me < 0 || (seenMap && seenMap[kt])) { g.fillStyle = '#ffd34a'; g.beginPath(); g.arc(V.key.x * k, V.key.y * k, 3, 0, TAU); g.fill(); } }
  if (me >= 0) { const p = posOf(me); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x * k, p.y * k, 3.2, 0, TAU); g.fill(); }
  else V.players.forEach((p, i) => { const s = posOf(i); g.fillStyle = p.color; g.beginPath(); g.arc(s.x * k, s.y * k, 3, 0, TAU); g.fill(); });
}
function frame(t) {
  raf = requestAnimationFrame(frame);
  if (!V || !root) return;
  const dt = clamp((t - (lastT || t)) / 1000, 0, .05); lastT = t;
  stepMe(dt); stepRemotes(dt); updateSeen(); draw(t);
  if (++miniN % 6 === 0) drawMini();
}
function pop(text, cls) { const el = q('.gl-pop'); if (!el) return; el.textContent = text; el.className = 'gl-pop show ' + (cls || ''); clearTimeout(popT); popT = setTimeout(() => { if (el) el.className = 'gl-pop'; }, 1300); }
function burst(x, y, cols, n = 16) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 60 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .6 + Math.random() * .4, r: 2 + Math.random() * 3, c: pick(cols) }); } }

function renderHud() {
  const v = V, me = ME(), now = hostClock();
  const ck = JSON.stringify([v.players.map(p => [p.name, p.online, p.score]), v.holder, me, v.phase]);
  if (ck !== chipKey) {
    chipKey = ck;
    q('.gl-players').innerHTML = v.players.map((p, i) => `<div class="g-chip ${v.holder === i ? 'active' : ''} ${i === me ? 'me' : ''} ${p.online ? '' : 'off'}" style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${initial(p.name)}</span><b>${esc(p.name)}${i === me ? '<small> · sen</small>' : ''}</b>${v.holder === i ? '<span class="gl-tag">🗝️</span>' : ''}<span class="g-num">${p.score}</span></div>`).join('');
  }
  let st = '', cls = '';
  const nm = i => `<b style="color:${v.players[i].color}">${esc(v.players[i].name)}</b>`;
  if (v.phase === 'count') st = '🕯️ Fenerler yanıyor… hazırlan!';
  else if (v.phase === 'play') {
    if (me >= 0 && v.stun[me] > now) { st = '😵 Anahtarı kaptırdın! Sersemledin…'; cls = 'bad'; }
    else if (me >= 0 && v.holder === me) { st = '🗝️ ANAHTAR SENDE! Yeşil oku izle, çıkışa koş!'; cls = 'mine'; }
    else if (v.holder >= 0) st = `🗝️ Anahtar ${nm(v.holder)} oyuncusunda — yakala ve kap!`;
    else st = '🔦 Karanlıkta altın anahtarı ara!';
  } else if (v.phase === 'end') { st = v.last && v.last.winner >= 0 ? `🚪 ${nm(v.last.winner)} kaçtı!` : '⏱ Kimse kaçamadı'; cls = 'win'; }
  else { st = '🏆 Oyun bitti!'; cls = 'win'; }
  q('.gl-status').innerHTML = `<span class="g-turn ${cls}">${st}</span>`;
  const left = Math.max(0, v.endsAt - now) / 1000;
  q('.gl-timer b').textContent = v.phase === 'play' ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : '—';
  q('.gl-timer').classList.toggle('low', v.phase === 'play' && left < 15);
  q('.gl-round').textContent = `Tur ${v.round}/${v.rounds}`;
  const fx = [];
  if (me >= 0 && v.torch[me] > now) fx.push(`🔦 ${Math.ceil((v.torch[me] - now) / 1000)}`);
  if (me >= 0 && v.boot[me] > now) fx.push(`👢 ${Math.ceil((v.boot[me] - now) / 1000)}`);
  q('.gl-fx').innerHTML = fx.map(s => `<span>${s}</span>`).join('');
  const cnt = q('.gl-count');
  if (v.phase === 'count') { cnt.hidden = false; cnt.querySelector('b').textContent = Math.max(1, Math.ceil((v.endsAt - now) / 1000)); }
  else cnt.hidden = true;
  const en = q('.gl-end');
  if ((v.phase === 'end' || v.phase === 'over') && v.last) {
    if (en.hidden) {
      const rows = v.last.rows.slice().sort((a, b) => b.pts - a.pts);
      en.innerHTML = `<div class="gl-ecard"><small>TUR ${v.last.round}/${v.rounds}</small><h3>${v.last.winner >= 0 ? `🚪 ${esc(v.players[v.last.winner].name)} kaçtı!` : '⏱ Süre doldu'}</h3>
        <ol>${rows.map(r => `<li class="${r.win ? 'w' : ''}" style="--pc:${v.players[r.pi].color}"><span class="av" style="--pc:${v.players[r.pi].color}">${initial(v.players[r.pi].name)}</span><b>${esc(v.players[r.pi].name)}</b><small>${esc(r.note)}</small><em>+${r.pts}</em></li>`).join('')}</ol>
        <p>${v.phase === 'over' || v.round >= v.rounds ? 'Sonuçlar geliyor…' : 'Yeni labirent hazırlanıyor…'}</p></div>`;
      en.hidden = false;
    }
  } else en.hidden = true;
}
function render(v) {
  const prevSpawn = V ? V.spawnVer : -1;
  V = v;
  if (v.spawnVer !== spawnSeen || prevSpawn !== v.spawnVer) {
    spawnSeen = v.spawnVer; rp = [];
    v.pos.forEach((p, i) => { rp[i] = { x: p[0], y: p[1], buf: [], walk: 0, ph: 0, h: 0 }; });
    if (v.me >= 0) av = { x: v.pos[v.me][0], y: v.pos[v.me][1], walk: 0, ph: 0, h: 0 }; else av = null;
    seenMap = new Uint8Array(GW * GH); seenSeed = v.seed;
  }
  if (v.me >= 0 && av && v.phase === 'play') { const sp = v.pos[v.me], d = dist(sp[0], sp[1], av.x, av.y); if (d > SPEED * 1.2) { av.x = sp[0]; av.y = sp[1]; } }   // yöneten cihaz düzeltti
  root.querySelector('.gl').classList.toggle('spect', v.me < 0);
  renderHud();
}
function onEvent(e) {
  const me = ME();
  if (e.t === 'round') { Sound.whoosh(); }
  else if (e.t === 'go') { banner('KOŞ!', 'pink'); Sound.special(); }
  else if (e.t === 'key') {
    burst(e.x, e.y, ['#ffd34a', '#fff6b0', '#ff9a3c'], 22);
    pings.push({ x: e.x, y: e.y, at: performance.now() });
    if (e.pi === me) { pop(e.from >= 0 ? 'KAPTIN!' : 'ANAHTAR SENDE!', 'good'); Sound.solve(); flash('good'); }
    else if (e.from === me) { pop('KAPTIRDIN!', 'bad'); Sound.bad(); flash('bad'); }
    else { pop(e.from >= 0 ? 'ANAHTAR EL DEĞİŞTİRDİ!' : 'ANAHTAR BULUNDU!', 'pink'); Sound.tick(.6); }
  } else if (e.t === 'ping') { pings.push({ x: e.x, y: e.y, at: performance.now() }); if (e.pi !== me) Sound.tick(.25); }
  else if (e.t === 'item') { burst(e.x, e.y, e.k === 'fener' ? ['#ffd34a', '#fff'] : ['#7fd6ff', '#fff'], 12); if (e.pi === me) { pop(e.k === 'fener' ? 'BÜYÜK FENER!' : 'HIZ ÇİZMESİ!', 'good'); Sound.buy(); } }
  else if (e.t === 'roundEnd') { if (e.winner === me) { banner('KAÇTIN!', 'good'); Sound.solve(); FX.confetti(80); } else { banner(e.winner >= 0 ? 'KAÇTI!' : 'SÜRE DOLDU', 'pink'); Sound.bankrupt(); } }
}

/* ---- giriş ---- */
function onDown(e) {
  if (!V || ME() < 0 || joy.on) return;
  e.preventDefault(); Sound.init();
  const r = stage.getBoundingClientRect();
  joy = { on: true, id: e.pointerId, bx: e.clientX - r.left, by: e.clientY - r.top, dx: 0, dy: 0 };
  try { stage.setPointerCapture(e.pointerId); } catch { /* */ }
  joyEl.hidden = false; joyEl.style.left = joy.bx + 'px'; joyEl.style.top = joy.by + 'px'; joyEl.querySelector('i').style.transform = '';
  const hint = q('.gl-joyhint'); if (hint) hint.hidden = true;
}
function onMove(e) {
  if (!joy.on || e.pointerId !== joy.id) return;
  const r = stage.getBoundingClientRect(), JR = 46;
  let dx = (e.clientX - r.left - joy.bx) / JR, dy = (e.clientY - r.top - joy.by) / JR; const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; }
  const dead = Math.hypot(dx, dy) < .14; joy.dx = dead ? 0 : dx; joy.dy = dead ? 0 : dy;
  joyEl.querySelector('i').style.transform = `translate(${dx * JR * .7}px, ${dy * JR * .7}px)`;
}
function onUp(e) { if (e.pointerId !== joy.id) return; joy.on = false; joy.dx = joy.dy = 0; joyEl.hidden = true; }
function onKey(e) {
  if (!V || !root || (e.target && e.target.closest && e.target.closest('input,textarea,select'))) return;
  const codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  if (!codes.includes(e.code)) return;
  if (e.type === 'keydown') { keys.add(e.code); if (ME() >= 0) e.preventDefault(); } else keys.delete(e.code);
}
function onBlur() { keys.clear(); joy.on = false; joy.dx = joy.dy = 0; if (joyEl) joyEl.hidden = true; }

function mount(r, api) {
  root = r; ui = api; uiRef = api; V = null; av = null; rp = []; keys = new Set(); parts = []; pings = []; chipKey = ''; spawnSeen = -1; mazeFor = -1; lastT = 0;
  root.innerHTML = `<div class="g-wrap gl">
    <div class="g-players gl-players"></div>
    <div class="g-status gl-status"></div>
    <div class="gl-stage">
      <canvas class="gl-cv" aria-label="Gölge labirent"></canvas>
      <div class="gl-tl"><span class="gl-round"></span><span class="gl-timer">⏱ <b>—</b></span><div class="gl-fx"></div></div>
      <canvas class="gl-mini" width="200" height="152" aria-label="Keşfedilen harita"></canvas>
      <div class="gl-joy" hidden><i></i></div>
      <div class="gl-joyhint" hidden><i></i><span>Sürükle ve koş</span></div>
      <div class="gl-pop" aria-live="polite"></div>
      <div class="gl-count" hidden><div><small>GÖLGE LABİRENT</small><b>3</b><p>Altın anahtarı bul 🗝️ · çıkış kapısına koş 🚪<br>Anahtar taşıyana dokunan anahtarı kapar!</p></div></div>
      <div class="gl-end" hidden></div>
    </div>
    <p class="g-sub gl-help">${isTouch() ? '👆 Ekranda parmağını sürükleyerek yürü' : '⌨️ WASD / oklarla yürü · fareyle sürükleyerek de yürüyebilirsin'} · 🔦 büyük fener görüşünü açar · 👢 çizme hızlandırır · anahtar sende olunca yeşil ok çıkışı gösterir · taşıyanın yeri 6 sn'de bir herkese parlar</p>
  </div>`;
  stage = q('.gl-stage'); cv = q('.gl-cv'); cg = cv.getContext('2d'); fogCv = document.createElement('canvas'); mini = q('.gl-mini'); joyEl = q('.gl-joy');
  if (isTouch()) q('.gl-joyhint').hidden = false;
  stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKey); addEventListener('blur', onBlur);
  if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(stage); }
  addEventListener('resize', resize);
  hudT = setInterval(() => { if (V && root) renderHud(); }, 250);
  requestAnimationFrame(resize);
  raf = requestAnimationFrame(frame);
}
function unmount() {
  document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKey); removeEventListener('blur', onBlur); removeEventListener('resize', resize);
  if (ro) { ro.disconnect(); ro = null; } clearInterval(hudT); clearTimeout(popT); if (raf) cancelAnimationFrame(raf);
  raf = 0; root = null; ui = null; uiRef = null; V = null; cv = null; cg = null; stage = null; mini = null; av = null; rp = [];
}

CFX.registerGame({
  id: 'golgelabirent', v25: true, name: 'Gölge Labirent', icon: '🗝️', color: '#b48cff', min: 1, max: 8, hotseat: false, bot: true, localMin: 1,
  tagline: 'Karanlıkta anahtarı bul, çıkışa ilk sen koş!',
  rules: 'Zifiri karanlık bir labirentte herkes yalnızca fenerinin aydınlattığı çevreyi görür. Altın anahtarı bulup çıkış kapısına ilk ulaşan turu kazanır (+5). Anahtar taşıyana dokunan anahtarı kapar (+1). Anahtarın pusulası taşıyana çıkışın yönünü gösterir, ama taşıyanın yeri de 6 saniyede bir herkese parlar. Büyük fener görüşünü genişletir, hız çizmesi hızlandırır.',
  options: [
    { key: 'sure', label: 'Tur süresi', def: '150', choices: [{ v: '120', label: '2 dk' }, { v: '150', label: '2,5 dk' }, { v: '210', label: '3,5 dk' }] },
    { key: 'tur', label: 'Tur sayısı', def: '3', choices: [{ v: '1', label: '1 tur' }, { v: '3', label: '3 tur' }, { v: '5', label: '5 tur' }] }
  ],
  setup(players, opts, ctx) {
    opts = opts || {};
    const st = {
      players: players.map(p => ({ name: p.name, color: p.color, isBot: !!p.isBot })), online: players.map(() => true),
      scores: players.map(() => 0), stats: players.map(() => ({ got: 0, steal: 0 })),
      time: optNum(opts.sure, [120, 150, 210], 150), rounds: optNum(opts.tur, [1, 3, 5], 3),
      round: 0, phase: 'count', endsAt: 0, dur: 1, seed: 1, pos: [], key: null, holder: -1, exit: null, items: [], idc: 0,
      stun: [], imm: [], torch: [], boot: [], bot: {}, pingAt: 0, last: null, spawnVer: 0, lastTick: Date.now(), lastSync: 0, loopId: 0
    };
    startRound(st, ctx); runLoop(st, ctx);
    return st;
  },
  serialize(st) { return Object.assign({}, st, { bot: {} }); },
  deserialize(o) { const st = Object.assign({}, o); st.bot = {}; st.players.forEach((p, i) => { if (p.isBot) st.bot[i] = { path: null, re: 0, seen: new Set(), knowKey: false, knowExit: false, hold: null }; }); return st; },
  action() { /* tüm kurallar konumlardan, yöneten cihazın döngüsünde işlenir */ },
  view(st, viewer) {
    const n = st.players.length, me = Number.isInteger(viewer) && viewer >= 0 && viewer < n ? viewer : -1;
    return {
      me, phase: st.phase, round: st.round, rounds: st.rounds, endsAt: st.endsAt, dur: st.dur, seed: st.seed, spawnVer: st.spawnVer,
      pos: st.pos.map(p => [Math.round(p.x), Math.round(p.y)]), key: st.key, holder: st.holder, exit: st.exit,
      items: st.items.map(o => ({ id: o.id, k: o.k, x: o.x, y: o.y })),
      stun: st.stun.slice(), imm: st.imm.slice(), torch: st.torch.slice(), boot: st.boot.slice(),
      players: st.players.map((p, i) => ({ name: p.name, color: p.color, isBot: p.isBot, online: st.online[i] !== false, score: st.scores[i] })),
      last: st.phase === 'end' || st.phase === 'over' ? st.last : null
    };
  },
  turnOf() { return null; }, skipTurn() { /* gerçek zamanlı */ }, botAct() { /* döngüde */ },
  onPresence(st, pi, online) { st.online[pi] = online; },
  resume(st, ctx) { if (st.phase === 'over') return; const now = Date.now(); st.lastTick = now; st.pos.forEach(p => { p.t = now; }); runLoop(st, ctx); },
  mount, render, onEvent, onFast, unmount
});
})();
