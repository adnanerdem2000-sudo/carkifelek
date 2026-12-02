/* =========================================================================
   OYUN SALONU — SAHTE SANATÇI
   (A Fake Artist Goes to New York tarzı) Herkes aynı gizli kelimeyi görür,
   yalnızca sahte sanatçı göremez; o sadece kategoriyi bilir. Ortak tuvale
   sırayla TEK ÇİZGİ eklenir (2–3 tur). Sonra oylama: sahte kim? Yakalanırsa
   sahte sanatçı kelimeyi tahmin ederek yine de kurtulabilir.
   3–10 kişi online; tek cihazda bilgisayarlara karşı da denenebilir.
   Gizlilik: kelime sahte sanatçının görüntüsüne, sahtenin kimliği de
   başkalarının görüntüsüne oyun sonuna kadar hiç konmaz.
   ========================================================================= */
(() => {
'use strict';
const { esc, Sound, FX, banner, flash, initial } = CFX;

/* ------------------------------------------------------------------ kelimeler */
const CATS = {
  hayvan: { name: 'Hayvanlar', icon: '🐾', w: ['kedi', 'köpek', 'fil', 'zürafa', 'penguen', 'timsah', 'kaplumbağa', 'kelebek', 'ahtapot', 'tavşan', 'at', 'yılan', 'baykuş', 'deve', 'maymun', 'balina', 'tavuk', 'salyangoz', 'örümcek', 'kirpi'] },
  yiyecek: { name: 'Yiyecekler', icon: '🍕', w: ['pizza', 'dondurma', 'simit', 'karpuz', 'muz', 'hamburger', 'çilek', 'pasta', 'yumurta', 'elma', 'ananas', 'patlamış mısır', 'sosis', 'havuç', 'kiraz', 'üzüm', 'çay bardağı', 'kurabiye', 'peynir', 'mantar'] },
  esya: { name: 'Eşyalar', icon: '🧰', w: ['şemsiye', 'gözlük', 'makas', 'saat', 'telefon', 'anahtar', 'ampul', 'sandalye', 'gitar', 'kitap', 'çanta', 'ayakkabı', 'şapka', 'mum', 'çekiç', 'diş fırçası', 'yastık', 'kalem', 'ayna', 'merdiven'] },
  tasit: { name: 'Taşıtlar', icon: '🚲', w: ['bisiklet', 'uçak', 'gemi', 'tren', 'araba', 'helikopter', 'roket', 'otobüs', 'kayık', 'motosiklet', 'traktör', 'kaykay', 'denizaltı', 'sıcak hava balonu', 'itfaiye aracı'] },
  doga: { name: 'Doğa', icon: '🌋', w: ['güneş', 'ay', 'yıldız', 'bulut', 'şimşek', 'ağaç', 'çiçek', 'dağ', 'yanardağ', 'gökkuşağı', 'kar tanesi', 'yaprak', 'kaktüs', 'şelale', 'ada', 'dalga', 'mantar'] },
  yer: { name: 'Yapılar ve Yerler', icon: '🏰', w: ['ev', 'köprü', 'kale', 'deniz feneri', 'çadır', 'piramit', 'kule', 'okul', 'hastane', 'cami', 'iglo', 'değirmen', 'stadyum', 'lunapark', 'kulübe'] },
  spor: { name: 'Spor ve Oyun', icon: '⚽', w: ['futbol topu', 'basketbol potası', 'tenis raketi', 'kupa', 'bowling', 'kayak', 'dart', 'satranç', 'boks eldiveni', 'sörf tahtası', 'zar', 'uçurtma', 'paten', 'kale direği', 'madalya'] },
  beden: { name: 'Vücut', icon: '🫀', w: ['göz', 'el', 'ayak', 'burun', 'kulak', 'diş', 'kalp', 'bıyık', 'sakal', 'dudak', 'iskelet', 'parmak izi'] }
};
const CAT_IDS = Object.keys(CATS);
const trLow = s => String(s || '').toLocaleLowerCase('tr-TR');
const norm = s => trLow(s).replace(/[^a-zçğıöşü0-9]/g, '');
const trUp = s => String(s || '').toLocaleUpperCase('tr-TR');

/* ------------------------------------------------------------------ sabitler */
const SZ = 1000, MAXPTS = 500;
const T = { reveal: 7000, stroke: 30000, vote: 45000, guess: 35000, result: 10000 };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64I = {}; [...B64].forEach((ch, i) => { B64I[ch] = i; });
const enc = p => { let s = ''; for (const n of p) s += B64[(n >> 6) & 63] + B64[n & 63]; return s; };
const dec = s => { const o = []; for (let i = 0; i + 1 < s.length; i += 2) o.push(((B64I[s[i]] | 0) << 6) | (B64I[s[i + 1]] | 0)); return o; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];
const optNum = (v, ok, d) => { const n = parseInt(v, 10); return ok.includes(n) ? n : d; };

/* ------------------------------------------------------------------ kurallar (yöneten cihaz) */
const pname = (st, i) => (st.players[i] ? st.players[i].name : '?');
function setPhase(st, ph, ms, ctx) {
  st.phase = ph; st.endsAt = Date.now() + ms; st.dur = ms;
  arm(st, ctx);
}
function arm(st, ctx) {
  const id = ++st.pid, wait = Math.max(50, st.endsAt - Date.now());
  ctx.later(wait, () => { if (st.pid === id) timeUp(st, ctx); });
}
function timeUp(st, ctx) {
  if (st.phase === 'reveal') startDraw(st, ctx);
  else if (st.phase === 'draw') { ctx.emit({ t: 'skip', pi: st.seq[st.turn] }, `⏱ ${pname(st, st.seq[st.turn])} süresinde çizmedi, sıra geçti.`); nextStroke(st, ctx); }
  else if (st.phase === 'vote') resolveVote(st, ctx);
  else if (st.phase === 'guess') resolveGuess(st, ctx, null);
  else if (st.phase === 'result') nextEl(st, ctx);
}
function startEl(st, ctx) {
  const n = st.players.length;
  st.el++;
  const catId = CATS[st.catOpt] ? st.catOpt : pick(CAT_IDS);
  const pool = CATS[catId].w.filter(w => !st.used.includes(catId + ':' + w));
  const word = pick(pool.length ? pool : CATS[catId].w);
  st.used.push(catId + ':' + word);
  // sahte: en az sahte olmuş, bağlı oyunculardan rastgele
  const on = st.players.map((_, i) => i).filter(i => st.online[i] !== false);
  const cand = (on.length ? on : st.players.map((_, i) => i)).sort((a, b) => st.fakeCount[a] - st.fakeCount[b] || Math.random() - .5);
  const minC = st.fakeCount[cand[0]], fk = pick(cand.filter(i => st.fakeCount[i] === minC));
  st.fakeCount[fk]++;
  st.cat = catId; st.word = word; st.fake = fk;
  // çizim sırası: her el bir sonraki oyuncudan başlar; sahte asla ilk çizmez (kelimeyi sezemesin diye)
  let start = (st.el - 1) % n; if (start === fk) start = (start + 1) % n;
  const ord = []; for (let k = 0; k < n; k++) ord.push((start + k) % n);
  st.seq = []; for (let l = 0; l < st.laps; l++) st.seq.push(...ord);
  st.turn = 0; st.strokes = []; st.votes = {}; st.guess = null; st.res = null; st.ready = {};
  ctx.emit({ t: 'el', el: st.el }, `🎨 El ${st.el}/${st.els} · Kategori: ${CATS[catId].icon} ${CATS[catId].name}`, 'gold');
  setPhase(st, 'reveal', T.reveal, ctx);
  ctx.sync();
}
function startDraw(st, ctx) {
  setPhase(st, 'draw', T.stroke, ctx);
  ctx.emit({ t: 'draw', pi: st.seq[0] }, `✏️ Çizim başladı! İlk çizgi: ${pname(st, st.seq[0])}`);
  ctx.sync();
}
function nextStroke(st, ctx) {
  st.turn++;
  if (st.turn >= st.seq.length) {
    setPhase(st, 'vote', T.vote, ctx);
    ctx.emit({ t: 'vote' }, '🗳️ Resim tamam! Sahte sanatçı kim? Oylayın.', 'gold');
  } else setPhase(st, 'draw', T.stroke, ctx);
  ctx.sync();
}
function addStroke(st, pi, a, ctx) {
  if (st.phase !== 'draw' || st.seq[st.turn] !== pi || typeof a.p !== 'string' || a.p.length > MAXPTS * 4 || !/^[A-Za-z0-9_-]*$/.test(a.p)) return;
  const p = dec(a.p).map(v => clamp(v, 0, SZ)); if (p.length % 2) p.pop();
  if (p.length < 2) return;
  st.strokes.push({ pi, p });
  ctx.emit({ t: 'stroke', pi, k: st.strokes.length - 1 }, null);
  nextStroke(st, ctx);
}
function voters(st) { return st.players.map((_, i) => i).filter(i => st.online[i] !== false || st.players[i].isBot); }
function castVote(st, pi, v, ctx) {
  if (st.phase !== 'vote' || st.votes[pi] != null || !Number.isInteger(v) || v === pi || v < 0 || v >= st.players.length) return;
  st.votes[pi] = v;
  ctx.emit({ t: 'voted', pi }, `🗳️ ${pname(st, pi)} oyunu verdi.`);
  if (voters(st).every(i => st.votes[i] != null)) resolveVote(st, ctx); else ctx.sync();
}
function resolveVote(st, ctx) {
  if (st.phase !== 'vote') return;
  const cnt = st.players.map(() => 0); Object.values(st.votes).forEach(v => { cnt[v]++; });
  const max = Math.max(...cnt), tops = cnt.map((c, i) => (c === max ? i : -1)).filter(i => i >= 0);
  const accused = max > 0 && tops.length === 1 ? tops[0] : -1;
  st.res = { cnt, accused, caught: accused === st.fake, tie: max > 0 && tops.length > 1 };
  if (st.res.caught) {
    setPhase(st, 'guess', T.guess, ctx);
    ctx.emit({ t: 'caught', pi: st.fake }, `🎯 Yakalandı! Sahte sanatçı: ${pname(st, st.fake)}. Son şans: kelimeyi tahmin edecek.`, 'gold');
    ctx.sync();
  } else finishEl(st, ctx);
}
function resolveGuess(st, ctx, word) {
  if (st.phase !== 'guess') return;
  st.guess = word == null ? '' : String(word).slice(0, 40);
  st.res.guessed = !!word && norm(word) === norm(st.word);
  finishEl(st, ctx);
}
function finishEl(st, ctx) {
  const r = st.res, fk = st.fake, gain = st.players.map(() => 0);
  if (!r.caught) { gain[fk] = 3; r.win = 'fake'; }
  else if (r.guessed) { gain[fk] = 2; r.win = 'fake'; }
  else { r.win = 'artists'; st.players.forEach((_, i) => { if (i !== fk) gain[i] = 1 + (st.votes[i] === fk ? 1 : 0); }); }
  gain.forEach((g, i) => { st.score[i] += g; });
  r.gain = gain;
  const why = !r.caught ? (r.tie ? 'Oylar eşit çıktı' : r.accused >= 0 ? `${pname(st, r.accused)} yanlışlıkla suçlandı` : 'Kimse oy vermedi') : r.guessed ? `kelimeyi bildi (“${st.word}”)` : `kelimeyi bilemedi${st.guess ? ` (“${st.guess}” dedi)` : ''}`;
  ctx.emit({ t: 'result', win: r.win, fake: fk, word: st.word },
    r.win === 'fake' ? `🎭 Sahte sanatçı ${pname(st, fk)} kazandı: ${why}. Kelime: ${st.word}` : `🖌️ Sanatçılar kazandı! ${pname(st, fk)} ${why}. Kelime: ${st.word}`, 'gold');
  setPhase(st, 'result', T.result, ctx);
  ctx.sync();
}
function nextEl(st, ctx) {
  if (st.el < st.els) { startEl(st, ctx); return; }
  st.phase = 'over'; st.pid++;
  const ranking = st.players.map((p, i) => ({ pi: i, score: st.score[i], label: `${st.score[i]} puan` })).sort((a, b) => b.score - a.score);
  ctx.emit({ t: 'over' }, `🏁 Oyun bitti! Kazanan: ${pname(st, ranking[0].pi)}`, 'gold');
  ctx.sync();
  ctx.end({ title: `${pname(st, ranking[0].pi)} sanat galerisinin yıldızı!`, ranking, note: 'Sahte kaçarsa +3, yakalanıp kelimeyi bilirse +2. Yakalanırsa sanatçılara +1, onu oylayanlara +1 daha.' });
}

/* ---- bilgisayar ---- */
function botStroke(st, pi) {
  const all = st.strokes.flatMap(s => { const o = []; for (let i = 0; i < s.p.length; i += 2) o.push([s.p[i], s.p[i + 1]]); return o; });
  const base = all.length ? pick(all) : [500 + (Math.random() - .5) * 200, 500 + (Math.random() - .5) * 200];
  let x = clamp(base[0] + (Math.random() - .5) * 120, 120, 880), y = clamp(base[1] + (Math.random() - .5) * 120, 120, 880);
  let a = Math.random() * Math.PI * 2; const turn = (Math.random() - .5) * .35, n = 14 + Math.floor(Math.random() * 16), step = 14 + Math.random() * 10;
  const p = [];
  for (let k = 0; k < n; k++) { p.push(Math.round(x), Math.round(y)); a += turn + (Math.random() - .5) * .25; x = clamp(x + Math.cos(a) * step, 40, 960); y = clamp(y + Math.sin(a) * step, 40, 960); }
  return enc(p);
}

/* ------------------------------------------------------------------ arayüz */
let root = null, ui = null, V = null, cv = null, cg = null, live = null, my = null, sendT = 0, lastKey = '', hudT = null, ro = null, guessSent = false;
const q = s => root && root.querySelector(s);
const ME = () => (ui ? ui.me : -1);

function resize() {
  if (!cv) return;
  const w = cv.parentElement.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr); cv.style.height = w + 'px';
  draw();
}
function strokePath(g, p, k, col, alpha) {
  if (p.length < 2) return;
  g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 12 * k;
  const path = () => { g.beginPath(); g.moveTo(p[0] * k, p[1] * k); if (p.length === 2) g.lineTo(p[0] * k + .1, p[1] * k); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k); };
  path(); g.stroke();
  g.strokeStyle = col; g.lineWidth = 9 * k; path(); g.stroke();
  g.restore();
}
function draw() {
  if (!cg || !V) return;
  const g = cg, w = cv.width, k = w / SZ;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, w);
  // kâğıt dokusu
  g.strokeStyle = 'rgba(120,100,70,.07)'; g.lineWidth = 1;
  for (let y = 40; y < SZ; y += 40) { g.beginPath(); g.moveTo(0, y * k); g.lineTo(w, y * k); g.stroke(); }
  V.strokes.forEach(s => strokePath(g, s.p, k, V.players[s.pi] ? V.players[s.pi].color : '#333', 1));
  if (live && live.k === V.strokes.length && V.players[live.pi]) strokePath(g, live.p, k, V.players[live.pi].color, .85);
  if (my && my.p.length) strokePath(g, my.p, k, V.players[ME()] ? V.players[ME()].color : '#333', 1);
}
function canDraw() { return V && V.phase === 'draw' && V.cur === ME() && !V.sent; }
function ptOf(e) { const r = cv.getBoundingClientRect(); return [Math.round(clamp((e.clientX - r.left) / r.width * SZ, 0, SZ)), Math.round(clamp((e.clientY - r.top) / r.height * SZ, 0, SZ))]; }
function onDown(e) {
  if (!canDraw() || my) return;
  e.preventDefault(); Sound.init();
  try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
  my = { id: e.pointerId, p: ptOf(e), k: V.strokes.length };
  draw();
}
function onMove(e) {
  if (!my || e.pointerId !== my.id) return;
  e.preventDefault();
  const [x, y] = ptOf(e), n = my.p.length;
  if (Math.hypot(x - my.p[n - 2], y - my.p[n - 1]) < 5 || n >= MAXPTS * 2) return;
  my.p.push(x, y);
  const now = performance.now();
  if (now - sendT > 90 && ui.fast && ui.mode === 'online') { sendT = now; ui.fast({ t: 'fa', k: my.k, p: enc(my.p.slice(-400)) }); }
  draw();
}
function onUp(e) {
  if (!my || e.pointerId !== my.id) return;
  const p = my.p; my = null;
  if (!canDraw()) { draw(); return; }
  V.sent = true;
  const pts = p.length >= 4 ? p : [p[0], p[1], p[0] + 1, p[1]];
  V.strokes = V.strokes.concat([{ pi: ME(), p: pts }]);   // anında göster
  ui.send({ t: 'stroke', p: enc(pts) });
  Sound.good(); draw(); renderPanel(true);
}
function onFast(m) {
  if (!m || m.t !== 'fa' || !V || typeof m.p !== 'string' || m.p.length > MAXPTS * 4) return;
  if (m.seat !== V.cur) return;
  live = { pi: m.seat, k: +m.k, p: dec(m.p) };
  draw();
}

function chips(v) {
  return v.players.map((p, i) => {
    const cur = v.phase === 'draw' && v.cur === i, voted = v.phase === 'vote' && v.voted.includes(i);
    const role = v.phase === 'result' && i === v.fake ? '<span class="sf-tag fake">🎭 Sahte</span>' : cur ? '<span class="sf-tag cur">✏️ Çiziyor</span>' : voted ? '<span class="sf-tag ok">✓ Oy</span>' : '';
    const gain = v.phase === 'result' && v.res && v.res.gain[i] ? `<i class="sf-gain">+${v.res.gain[i]}</i>` : '';
    return `<div class="g-chip sf-chip ${cur ? 'active' : ''} ${i === ME() ? 'me' : ''} ${p.online ? '' : 'off'}" style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${initial(p.name)}</span><b>${esc(p.name)}${i === ME() ? '<small> · sen</small>' : ''}</b>${role}<span class="g-num">${p.score}${gain}</span></div>`;
  }).join('');
}
function wordCard(v) {
  const c = CATS[v.cat] || { name: '?', icon: '' };
  if (ME() < 0) return `<div class="sf-word spec"><small>Kategori</small><b>${c.icon} ${esc(c.name)}</b></div>`;
  if (v.iAmFake) return `<div class="sf-word fake"><small>🎭 SAHTE SANATÇI SENSİN!</small><b>Kategori: ${c.icon} ${esc(c.name)}</b><em>Kelimeyi bilmiyorsun. Diğerlerinin çizgilerinden anlamaya çalış, çaktırma!</em></div>`;
  return `<div class="sf-word"><small>Gizli kelime · ${c.icon} ${esc(c.name)}</small><b>${esc(trUp(v.word))}</b><em>Sahte sanatçıya kelimeyi belli etmeden, ama bildiğini göstererek tek çizgi çiz.</em></div>`;
}
function statusLine(v) {
  const me = ME(), nm = i => `<b style="color:${v.players[i].color}">${esc(v.players[i].name)}</b>`;
  if (v.phase === 'reveal') return '<span class="g-turn">🤫 Kelimene bak… çizim birazdan başlıyor</span>';
  if (v.phase === 'draw') {
    if (v.cur === me && !v.sent) return '<span class="g-turn mine">✏️ Sıra sende! Tuvale <u>tek çizgi</u> çiz (parmağını kaldırınca biter)</span>';
    return `<span class="g-turn">✏️ ${nm(v.cur)} çiziyor… <small>çizgi ${v.turn + 1}/${v.total}</small></span>`;
  }
  if (v.phase === 'vote') return me >= 0 && !v.myVote ? '<span class="g-turn mine">🗳️ Sahte sanatçı kim? Oyunu ver!</span>' : `<span class="g-turn">🗳️ Oylar toplanıyor… ${v.voted.length}/${v.nVoters}</span>`;
  if (v.phase === 'guess') return v.iAmFake ? '<span class="g-turn mine">🎯 Yakalandın! Kelimeyi tahmin et, belki kurtulursun</span>' : `<span class="g-turn">🎯 ${nm(v.fake)} yakalandı! Kelimeyi tahmin ediyor…</span>`;
  if (v.phase === 'result') return `<span class="g-turn win">${v.res.win === 'fake' ? '🎭 Sahte sanatçı kazandı!' : '🖌️ Sanatçılar kazandı!'}</span>`;
  return '<span class="g-turn win">🏁 Oyun bitti!</span>';
}
function renderPanel(force) {
  const v = V, me = ME(), pnl = q('.sf-panel'); if (!pnl) return;
  const key = JSON.stringify([v.phase, v.el, v.turn, v.sent, v.voted, v.myVote, v.res && v.res.win, me]);
  if (!force && key === lastKey) return; lastKey = key;
  let h = '';
  if (v.phase === 'reveal' || v.phase === 'draw') {
    h = `<h3 class="sf-h">Çizim sırası</h3><ol class="sf-order">${v.seq.map((pi, k) => `<li class="${k < v.turn ? 'done' : k === v.turn && v.phase === 'draw' ? 'now' : ''}" style="--pc:${v.players[pi].color}"><span class="av" style="--pc:${v.players[pi].color}">${initial(v.players[pi].name)}</span>${esc(v.players[pi].name)}${pi === me ? ' (sen)' : ''}</li>`).join('')}</ol>
      <p class="sf-tip">Her oyuncu her turda yalnızca <b>bir çizgi</b> çizer. Çok belirgin çizersen sahte sanatçı kelimeyi anlar; çok belirsiz çizersen sen şüpheli olursun!</p>`;
  } else if (v.phase === 'vote') {
    if (me < 0) h = '<p class="sf-tip">Oyuncular oyluyor…</p>';
    else if (v.myVote) h = `<h3 class="sf-h">Oyun verildi ✓</h3><p class="sf-tip">${esc(v.players[v.myVote - 1] ? v.players[v.myVote - 1].name : '')} için oy verdin. Diğerleri bekleniyor…</p>`;
    else h = `<h3 class="sf-h">Sahte sanatçı kim?</h3><div class="sf-votes">${v.players.map((p, i) => i === me ? '' : `<button type="button" class="sf-vbtn" data-vote="${i}" style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${initial(p.name)}</span><b>${esc(p.name)}</b><i style="background:${p.color}"></i></button>`).join('')}</div>
      <p class="sf-tip">${v.iAmFake ? 'Sen sahtesin: başka birini suçla! Eşit oy çıkarsa kurtulursun.' : 'Eşit oy çıkarsa sahte sanatçı kaçar.'}</p>`;
  } else if (v.phase === 'guess') {
    if (v.iAmFake) {
      const c = CATS[v.cat];
      h = `<h3 class="sf-h">Kelime neydi?</h3><form class="sf-guess"><input type="text" maxlength="30" placeholder="Tahminin…" autocomplete="off" aria-label="Kelime tahmini"><button type="submit" class="btn btn-spin">Tahmin et</button></form>
        <p class="sf-tip">İpucu listesi (${c.icon} ${esc(c.name)}):</p><div class="sf-hints">${c.w.map(w => `<button type="button" data-hint="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
    } else h = `<h3 class="sf-h">Son şans</h3><p class="sf-tip"><b style="color:${v.players[v.fake].color}">${esc(v.players[v.fake].name)}</b> kelimeyi tahmin ediyor. Bilirse yine de kazanır!</p>`;
  } else if (v.phase === 'result' || v.phase === 'over') {
    const r = v.res; if (!r) { pnl.innerHTML = ''; return; }
    const fk = v.players[v.fake];
    const rows = v.players.map((p, i) => ({ p, i, n: r.cnt[i] })).sort((a, b) => b.n - a.n);
    h = `<div class="sf-reveal ${r.win}"><small>Sahte sanatçı</small><b style="color:${fk.color}">🎭 ${esc(fk.name)}</b><small>Kelime</small><b class="sf-rw">${esc(trUp(v.word))}</b>
      <p>${!r.caught ? (r.tie ? 'Oylar eşit çıktı, sahte kaçtı!' : r.accused >= 0 ? `${esc(v.players[r.accused].name)} yanlışlıkla suçlandı!` : 'Kimse oy vermedi.') : r.guessed ? `Yakalandı ama kelimeyi bildi: “${esc(v.guess)}”` : `Yakalandı ve kelimeyi bilemedi${v.guess ? `: “${esc(v.guess)}”` : ''}.`}</p></div>
      <h3 class="sf-h">Oylar</h3><ul class="sf-tally">${rows.map(({ p, i, n }) => `<li style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${initial(p.name)}</span><b>${esc(p.name)}${i === v.fake ? ' 🎭' : ''}</b><span class="sf-bar"><i style="width:${v.nVoters ? n / v.nVoters * 100 : 0}%;background:${p.color}"></i></span><em>${n}</em></li>`).join('')}</ul>`;
  }
  pnl.innerHTML = h;
  const inp = pnl.querySelector('.sf-guess input'); if (inp && !guessSent) setTimeout(() => { try { inp.focus(); } catch { /* */ } }, 60);
}
function timerTick() {
  if (!V || !root) return;
  const left = Math.max(0, (V.endsAt - (ui.hostNow ? ui.hostNow() : Date.now())) / 1000);
  const tb = q('.sf-timer'); if (!tb) return;
  const show = ['reveal', 'draw', 'vote', 'guess', 'result'].includes(V.phase);
  tb.hidden = !show;
  if (show) { tb.querySelector('b').textContent = Math.ceil(left); tb.querySelector('i').style.width = clamp(left * 1000 / (V.dur || 1) * 100, 0, 100) + '%'; tb.classList.toggle('low', left < 6 && V.phase !== 'result' && V.phase !== 'reveal'); }
}
function render(v) {
  const prevPhase = V && V.phase, prevEl = V && V.el;
  if (V && V.sent && v.phase === 'draw' && v.turn === V.turn && v.el === V.el) v.sent = true;   // gönderdik, onay bekleniyor
  V = v;
  if (prevEl !== v.el || prevPhase !== v.phase) { guessSent = false; live = null; }
  if (live && live.k < v.strokes.length) live = null;
  q('.sf-players').innerHTML = chips(v);
  q('.sf-status').innerHTML = statusLine(v);
  q('.sf-wordbox').innerHTML = v.phase === 'result' || v.phase === 'over' ? '' : wordCard(v);
  q('.sf-meta').textContent = `El ${v.el}/${v.els} · ${v.laps} tur çizim`;
  root.querySelector('.sf').classList.toggle('drawing', canDraw());
  renderPanel(false); timerTick(); draw();
}
function onClick(e) {
  const vb = e.target.closest('[data-vote]');
  if (vb && V && V.phase === 'vote') { Sound.init(); Sound.tick(.6); ui.send({ t: 'vote', v: +vb.dataset.vote }); V.myVote = +vb.dataset.vote + 1; renderPanel(true); return; }
  const hb = e.target.closest('[data-hint]');
  if (hb) { const inp = q('.sf-guess input'); if (inp) { inp.value = hb.dataset.hint; inp.focus(); } }
}
function onSubmit(e) {
  const f = e.target.closest('.sf-guess'); if (!f) return;
  e.preventDefault();
  const w = f.querySelector('input').value.trim(); if (!w || guessSent) return;
  guessSent = true; ui.send({ t: 'guess', w }); f.querySelector('button').disabled = true; Sound.tick(.5);
}
function mount(r, api) {
  root = r; ui = api; V = null; live = null; my = null; lastKey = ''; guessSent = false;
  root.innerHTML = `<div class="g-wrap sf">
    <div class="g-players sf-players"></div>
    <div class="g-status sf-status"></div>
    <div class="sf-main">
      <section class="sf-stage">
        <div class="sf-wordbox"></div>
        <div class="sf-timer" hidden><span>⏱ <b>0</b></span><div class="sf-tbar"><i></i></div></div>
        <div class="sf-board"><canvas class="sf-cv" aria-label="Ortak tuval"></canvas><span class="sf-frame"></span></div>
        <p class="g-sub sf-meta"></p>
      </section>
      <aside class="sf-panel g-panel"></aside>
    </div>
  </div>`;
  cv = q('.sf-cv'); cg = cv.getContext('2d');
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('touchstart', e => { if (canDraw()) e.preventDefault(); }, { passive: false });
  root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit);
  if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(q('.sf-board')); }
  hudT = setInterval(timerTick, 250);
  requestAnimationFrame(resize);
}
function unmount() {
  clearInterval(hudT); if (ro) { ro.disconnect(); ro = null; }
  root = null; ui = null; V = null; cv = null; cg = null; live = null; my = null;
}
function onEvent(e) {
  const me = ME();
  if (e.t === 'el') { Sound.whoosh(); }
  else if (e.t === 'draw') { if (e.pi === me) { banner('SIRA SENDE!', 'pink'); Sound.special(); } }
  else if (e.t === 'stroke') { if (e.pi !== me) Sound.tick(.4); }
  else if (e.t === 'skip') { Sound.bad(); }
  else if (e.t === 'vote') { banner('OYLAMA!', 'pink'); Sound.whoosh(); }
  else if (e.t === 'voted') Sound.tick(.3);
  else if (e.t === 'caught') { banner('YAKALANDI!', e.pi === me ? 'bad' : 'good'); if (e.pi === me) { Sound.bad(); flash('bad'); } else Sound.good(); }
  else if (e.t === 'result') {
    const iFake = e.fake === me, won = (e.win === 'fake') === iFake;
    banner(e.win === 'fake' ? 'SAHTE KAZANDI!' : 'SANATÇILAR KAZANDI!', won ? 'good' : 'bad');
    if (won && me >= 0) { Sound.solve(); FX.confetti(60); } else Sound.bankrupt();
  }
}

CFX.registerGame({
  id: 'sahtesanatci', name: 'Sahte Sanatçı', icon: '🎭', color: '#ff6fae', min: 3, max: 10, hotseat: false, bot: true, localMin: 1,
  tagline: 'Herkes tek çizgi çizer — kelimeyi bilmeyen kim?',
  rules: 'Herkes aynı gizli kelimeyi görür; aranızdaki sahte sanatçı yalnızca kategoriyi bilir. Ortak tuvale sırayla tek çizgi eklenir. Sonra oylama yapılır: sahte kaçarsa +3 alır. Yakalanırsa kelimeyi tahmin eder; bilirse +2 alır, bilemezse sanatçılar +1, onu oylayanlar +1 daha kazanır.',
  options: [
    { key: 'kat', label: 'Kategori', def: 'karisik', choices: [{ v: 'karisik', label: '🎲 Karışık' }].concat(CAT_IDS.map(id => ({ v: id, label: `${CATS[id].icon} ${CATS[id].name}` }))) },
    { key: 'el', label: 'El sayısı', def: '3', choices: [{ v: '3', label: '3 el' }, { v: '5', label: '5 el' }, { v: '7', label: '7 el' }] },
    { key: 'tur', label: 'Çizim turu', def: '2', choices: [{ v: '2', label: 'Herkes 2 çizgi' }, { v: '3', label: 'Herkes 3 çizgi' }] }
  ],
  setup(players, opts, ctx) {
    opts = opts || {};
    const st = {
      players: players.map(p => ({ name: p.name, color: p.color, isBot: !!p.isBot })),
      online: players.map(() => true), score: players.map(() => 0), fakeCount: players.map(() => 0),
      catOpt: CATS[opts.kat] ? opts.kat : 'karisik', els: optNum(opts.el, [3, 5, 7], 3), laps: optNum(opts.tur, [2, 3], 2),
      el: 0, used: [], cat: null, word: null, fake: -1, seq: [], turn: 0, strokes: [], votes: {}, guess: null, res: null,
      phase: 'reveal', endsAt: 0, dur: 1, pid: 0, ready: {}
    };
    startEl(st, ctx);
    return st;
  },
  action(st, pi, a, ctx) {
    if (!a) return;
    if (a.t === 'stroke') addStroke(st, pi, a, ctx);
    else if (a.t === 'vote') castVote(st, pi, +a.v, ctx);
    else if (a.t === 'guess') { if (st.phase === 'guess' && pi === st.fake && typeof a.w === 'string') resolveGuess(st, ctx, a.w); }
  },
  view(st, viewer) {
    const me = Number.isInteger(viewer) && viewer >= 0 && viewer < st.players.length ? viewer : -1;
    const open = st.phase === 'result' || st.phase === 'over';
    const fakeKnown = open || st.phase === 'guess';
    return {
      phase: st.phase, el: st.el, els: st.els, laps: st.laps, cat: st.cat, endsAt: st.endsAt, dur: st.dur,
      word: open || (me >= 0 && me !== st.fake) ? st.word : null,
      iAmFake: me >= 0 && me === st.fake, fake: fakeKnown || me === st.fake ? st.fake : -1,
      seq: st.seq.slice(), turn: st.turn, total: st.seq.length, cur: st.phase === 'draw' ? st.seq[st.turn] : -1,
      strokes: st.strokes.map(s => ({ pi: s.pi, p: s.p })),
      voted: Object.keys(st.votes).map(Number), myVote: me >= 0 && st.votes[me] != null ? st.votes[me] + 1 : 0, nVoters: voters(st).length,
      guess: open ? st.guess : null,
      res: open ? st.res : null,
      players: st.players.map((p, i) => ({ name: p.name, color: p.color, isBot: p.isBot, online: st.online[i] !== false, score: st.score[i] }))
    };
  },
  turnOf(st) {
    if (st.phase === 'draw') return st.seq[st.turn];
    if (st.phase === 'vote') { const b = st.players.findIndex((p, i) => p.isBot && st.votes[i] == null); return b >= 0 ? b : null; }
    if (st.phase === 'guess') return st.fake;
    return null;
  },
  botDelay: 1400,
  botAct(st, pi, ctx) {
    if (st.phase === 'draw' && st.seq[st.turn] === pi) addStroke(st, pi, { p: botStroke(st, pi) }, ctx);
    else if (st.phase === 'vote' && st.votes[pi] == null) {
      const others = st.players.map((_, i) => i).filter(i => i !== pi);
      // sanatçı bilgisayar, sahteyi biraz daha sık sezer
      castVote(st, pi, pi !== st.fake && Math.random() < .35 ? st.fake : pick(others), ctx);
    } else if (st.phase === 'guess' && pi === st.fake) resolveGuess(st, ctx, Math.random() < .3 ? st.word : pick(CATS[st.cat].w));
  },
  skipTurn(st, pi, ctx) {
    if (st.phase === 'draw' && st.seq[st.turn] === pi) { ctx.emit({ t: 'skip', pi }, `${pname(st, pi)} bağlı değil, çizgisi geçildi.`); nextStroke(st, ctx); }
    else if (st.phase === 'guess' && pi === st.fake) resolveGuess(st, ctx, null);
  },
  onPresence(st, pi, online, ctx) {
    st.online[pi] = online;
    if (!online && st.phase === 'vote' && voters(st).every(i => st.votes[i] != null)) resolveVote(st, ctx);
  },
  resume(st, ctx) { if (st.phase !== 'over') arm(st, ctx); },
  mount, render, onEvent, onFast, unmount
});
})();
