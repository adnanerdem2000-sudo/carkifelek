/* =========================================================================
   OYUN SALONU — KÖYÜN SIRRI
   Feign tarzı rol oyunu, kendine ait bir köyde: meydanın çevresinde her
   oyuncunun bir evi var. Gece herkes evinde gizli rolünü kullanır; sabah
   olanlar açıklanır, gündüz meydanda konuşulur ve oylanır.
   Taraflar: Köylüler · Haydutlar · Soytarı (tarafsız).
   4–12 kişi online; tek cihazda bilgisayarlarla denenebilir.
   Gizlilik: her görüntüde yalnızca o oyuncunun kendi rolü, kendi gece
   sonuçları ve görmeye hakkı olan sohbet kanalları bulunur.
   ========================================================================= */
(() => {
'use strict';
const { esc, Sound, FX, banner, flash, initial } = CFX;

/* ------------------------------------------------------------------ roller */
const ROLES = {
  koylu: { n: 'Köylü', i: '🧑‍🌾', team: 'koy', d: 'Özel bir gücün yok ama sesin ve oyun çok değerli. Konuş, sorgula, haydutları bul ve oyla!' },
  hekim: { n: 'Hekim', i: '🩺', team: 'koy', act: 'protect', d: 'Her gece bir evi korursun; o gece oraya yapılan saldırı boşa gider. Aynı kişiyi üst üste iki gece koruyamazsın.' },
  bekci: { n: 'Bekçi', i: '🔦', team: 'koy', act: 'inspect', d: 'Her gece birinin evine fenerini tutarsın: “şüpheli” mi “temiz” mi öğrenirsin. Ama Sahtekâr izleri karıştırabilir!' },
  gozcu: { n: 'Gözcü', i: '🦉', team: 'koy', act: 'watch', d: 'Her gece bir evi gözlersin; sabah o gece o eve kimlerin uğradığını öğrenirsin (ne yaptıklarını değil).' },
  demirci: { n: 'Demirci', i: '⚒️', team: 'koy', act: 'trap', d: 'Her gece bir evin kapısına kapan kurarsın. O eve ilk uğrayan yakalanır: işi boşa gider, sen de kim olduğunu ve rolünü öğrenirsin.' },
  avci: { n: 'Avcı', i: '🏹', team: 'koy', act: 'shoot', d: 'Oyun boyunca tek okun var: bir gece birini vurabilirsin. Masum birini vurursan vicdan azabından ertesi gece sen de ölürsün!' },
  muhtar: { n: 'Muhtar', i: '🎖️', team: 'koy', d: 'Gündüz oylamasında oyun 2 sayılır. Kimliğini saklarsan haydutlar seni bulamaz.' },
  meczup: { n: 'Meczup', i: '🌀', team: 'koy', d: 'Kendini başka biri sanır; yaptıkları hiçbir işe yaramaz, öğrendikleri de rastgeledir.' },
  reis: { n: 'Haydut Reisi', i: '🗡️', team: 'hay', act: 'kill', d: 'Her gece bir köylüyü öldürürsün. Diğer haydutlar seçimini görür ve gece kendi aralarında konuşabilir.' },
  susturucu: { n: 'Susturucu', i: '🤐', team: 'hay', act: 'mute', d: 'Her gece birini susturursun: ertesi gün konuşamaz ve oy veremez. Reis ölürse öldürme işi sana geçer.' },
  sahtekar: { n: 'Sahtekâr', i: '🎭', team: 'hay', act: 'frame', d: 'Her gece birine sahte iz bırakırsın: o gece Bekçi ona bakarsa “şüpheli” görür. Reis ölürse öldürme işi sana geçebilir.' },
  soytari: { n: 'Soytarı', i: '🃏', team: 'notr', d: 'Tek amacın gündüz oylamasında köyden kovulmak! Kovulursan oyunu tek başına kazanırsın. Bekçiye “şüpheli” görünürsün.' }
};
const TEAMS = { koy: { n: 'Köylüler', c: '#6fd36a' }, hay: { n: 'Haydutlar', c: '#ff5a6a' }, notr: { n: 'Tarafsız', c: '#c58cff' } };
const ACT = {
  protect: { v: 'Koru', i: '🩺', self: true }, inspect: { v: 'İncele', i: '🔦' }, watch: { v: 'Gözle', i: '🦉' }, trap: { v: 'Kapan kur', i: '⚒️' },
  shoot: { v: 'Ok at', i: '🏹' }, kill: { v: 'Öldür', i: '🗡️' }, mute: { v: 'Sustur', i: '🤐' }, frame: { v: 'İz bırak', i: '🎭' }
};
const HAY_ORDER = ['reis', 'susturucu', 'sahtekar'];
const KOY_ORDER = ['hekim', 'bekci', 'gozcu', 'demirci', 'avci', 'meczup', 'muhtar'];
const FAKE_FOR_MECZUP = ['hekim', 'bekci', 'gozcu'];

/* ------------------------------------------------------------------ sabitler */
const T = { reveal: 9000, night: 35000, dawn: 8000, vote: 30000, exile: 8000 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuf = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const optNum = (v, ok, d) => { const n = parseInt(v, 10); return ok.includes(n) ? n : d; };
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ kurallar (yöneten cihaz) */
const pname = (st, i) => (st.players[i] ? st.players[i].name : '?');
const teamOf = (st, i) => ROLES[st.role[i]].team;
const aliveList = st => st.players.map((_, i) => i).filter(i => st.alive[i]);
function sys(st, txt, to) { st.chat.push({ k: ++st.msgN, ch: to ? 'note' : 'sys', to: to == null ? -1 : to, m: txt, d: st.day }); trimChat(st); }
function note(st, pi, txt) { st.notes[pi].push({ d: st.day, m: txt }); }
function trimChat(st) { if (st.chat.length > 160) st.chat.splice(0, st.chat.length - 160); }
function setPhase(st, ph, ms, ctx) { st.phase = ph; st.endsAt = Date.now() + ms; st.dur = ms; arm(st, ctx); }
function arm(st, ctx) { const id = ++st.pid; ctx.later(Math.max(60, st.endsAt - Date.now()), () => { if (st.pid === id) timeUp(st, ctx); }); }
function timeUp(st, ctx) {
  if (st.phase === 'reveal') startNight(st, ctx);
  else if (st.phase === 'night') dawn(st, ctx);
  else if (st.phase === 'dawn') { if (!checkWin(st, ctx)) startDay(st, ctx); }
  else if (st.phase === 'day') startVote(st, ctx);
  else if (st.phase === 'vote') resolveVote(st, ctx);
  else if (st.phase === 'exile') { if (!checkWin(st, ctx)) startNight(st, ctx); }
}
function assignRoles(st) {
  const n = st.players.length;
  const nh = n <= 5 ? 1 : n <= 8 ? 2 : 3;
  const roles = HAY_ORDER.slice(0, nh);
  if (n >= 6 && st.jester) roles.push('soytari');
  for (const r of KOY_ORDER) { if (roles.length >= n) break; if (r === 'meczup' && n < 8) continue; roles.push(r); }
  while (roles.length < n) roles.push('koylu');
  st.role = shuf(roles);
  st.fake = st.role.map(r => (r === 'meczup' ? pick(FAKE_FOR_MECZUP) : null));
}
function killerOf(st) { for (const r of HAY_ORDER) { const i = st.role.findIndex((x, k) => x === r && st.alive[k]); if (i >= 0) return i; } return -1; }
// oyuncunun bu gece yapabileceği iş (Meczup: sandığı rolün işi)
function actOf(st, i) {
  if (!st.alive[i]) return null;
  if (i === killerOf(st)) return 'kill';
  const r = st.role[i] === 'meczup' ? st.fake[i] : st.role[i], a = ROLES[r].act;
  if (a === 'kill') return null;
  if (a === 'shoot' && st.arrow[i] <= 0) return null;
  return a || null;
}
function validTarget(st, i, a, t) {
  if (!Number.isInteger(t) || t < 0 || t >= st.players.length || !st.alive[t]) return false;
  if (t === i && !(ACT[a] && ACT[a].self)) return false;
  if (a === 'protect' && st.lastProt[i] === t) return false;
  if ((a === 'kill' || a === 'frame' || a === 'mute') && teamOf(st, t) === 'hay') return false;
  return true;
}
function startNight(st, ctx) {
  st.day++; st.night = {}; st.votes = {}; st.ready = {}; st.muted = [];
  setPhase(st, 'night', T.night, ctx);
  sys(st, `🌙 ${st.day}. gece çöktü. Herkes evine çekildi…`);
  ctx.emit({ t: 'night', day: st.day }, `🌙 ${st.day}. gece`, 'gold');
  ctx.sync();
}
function nightDone(st) { return aliveList(st).every(i => !actOf(st, i) || st.night[i] !== undefined || (!st.players[i].isBot && st.online[i] === false)); }
function choose(st, pi, t, ctx) {
  if (st.phase !== 'night') return;
  const a = actOf(st, pi); if (!a) return;
  if (t === -1) st.night[pi] = -1;
  else if (validTarget(st, pi, a, t)) st.night[pi] = t; else return;
  if (nightDone(st)) { ctx.later(1200, () => { if (st.phase === 'night' && nightDone(st)) dawn(st, ctx); }); }
  ctx.sync();
}
function die(st, i, cause) {
  if (!st.alive[i]) return null;
  st.alive[i] = false; st.deadAt[i] = st.day; st.cause[i] = cause;
  return { pi: i, cause };
}
function dawn(st, ctx) {
  if (st.phase !== 'night') return;
  const acts = {}; aliveList(st).forEach(i => { const a = actOf(st, i), t = st.night[i]; if (a && Number.isInteger(t) && t >= 0) acts[i] = { a, t }; });
  const fakeAct = i => st.role[i] === 'meczup';
  const visitors = h => Object.keys(acts).map(Number).filter(i => acts[i].t === h && i !== h).sort((x, y) => (acts[y].a === 'kill') - (acts[x].a === 'kill') || x - y);
  const blocked = new Set(), deaths = [];
  // 1) kapanlar
  Object.keys(acts).map(Number).filter(i => acts[i].a === 'trap' && !fakeAct(i)).forEach(d => {
    const v = visitors(acts[d].t).filter(i => i !== d && !blocked.has(i))[0];
    if (v != null) { blocked.add(v); note(st, d, `⚒️ Kapanına ${pname(st, v)} yakalandı! Rolü: ${ROLES[st.role[v]].i} ${ROLES[st.role[v]].n}.`); note(st, v, '⚒️ Gece bir kapana yakalandın, işin boşa gitti!'); }
    else note(st, d, `⚒️ ${pname(st, acts[d].t)} evinin önüne kurduğun kapana kimse yakalanmadı.`);
  });
  const ok = i => acts[i] && !blocked.has(i) && !fakeAct(i);
  // 2) koruma, susturma, iz
  const prot = new Set(), framed = new Set();
  Object.keys(acts).map(Number).forEach(i => {
    const { a, t } = acts[i];
    if (a === 'protect') st.lastProt[i] = t;
    if (!ok(i)) return;
    if (a === 'protect') prot.add(t);
    if (a === 'mute') st.muted.push(t);
    if (a === 'frame') framed.add(t);
  });
  st.lastProt.forEach((_, i) => { if (!acts[i] || acts[i].a !== 'protect') st.lastProt[i] = -1; });
  // 3) öldürme ve ok
  Object.keys(acts).map(Number).forEach(i => {
    const { a, t } = acts[i];
    if (a === 'shoot') st.arrow[i] = 0;
    if (!ok(i) || (a !== 'kill' && a !== 'shoot')) return;
    if (prot.has(t)) {
      note(st, t, '🩺 Gece biri sana saldırdı ama Hekim seni kurtardı!');
      Object.keys(acts).map(Number).filter(h => acts[h].a === 'protect' && acts[h].t === t && ok(h)).forEach(h => note(st, h, `🩺 Koruduğun ${pname(st, t)} saldırıya uğradı — onu kurtardın!`));
      if (a === 'shoot') note(st, i, `🏹 Okun ${pname(st, t)} oyuncusuna ulaşmadı, biri onu korudu.`);
      return;
    }
    const d = die(st, t, a === 'kill' ? 'haydut' : 'ok'); if (d) deaths.push(d);
    if (a === 'shoot' && teamOf(st, t) === 'koy') { st.guilt[i] = st.day + 1; note(st, i, '🏹 Vurduğun kişi masumdu… Vicdan azabı seni yiyip bitiriyor.'); }
  });
  // vicdan azabı
  st.guilt.forEach((d, i) => { if (d && d === st.day && st.alive[i]) { const x = die(st, i, 'vicdan'); if (x) deaths.push(x); } });
  // 4) bilgi rolleri
  Object.keys(acts).map(Number).forEach(i => {
    const { a, t } = acts[i];
    if (st.role[i] === 'meczup') {   // rastgele, işe yaramaz bilgi
      if (a === 'inspect') note(st, i, `🔦 ${pname(st, t)}: ${Math.random() < .4 ? '“ŞÜPHELİ”' : '“TEMİZ”'} görünüyor.`);
      if (a === 'watch') { const fake = shuf(aliveList(st).filter(x => x !== t && x !== i)).slice(0, Math.floor(Math.random() * 3)); note(st, i, `🦉 ${pname(st, t)} evine gece ${fake.length ? fake.map(x => pname(st, x)).join(', ') + ' uğradı' : 'kimse uğramadı'}.`); }
      if (a === 'protect') note(st, i, `🩺 ${pname(st, t)} evini korudun.`);
      return;
    }
    if (!ok(i)) return;
    if (a === 'inspect') { const sus = teamOf(st, t) === 'hay' || framed.has(t) || st.role[t] === 'soytari'; note(st, i, `🔦 ${pname(st, t)}: ${sus ? '“ŞÜPHELİ” 😠' : '“TEMİZ” 🙂'}`); }
    if (a === 'watch') { const v = visitors(t).filter(x => x !== i); note(st, i, `🦉 ${pname(st, t)} evine gece ${v.length ? v.map(x => pname(st, x)).join(', ') + ' uğradı' : 'kimse uğramadı'}.`); }
  });
  // sabah haberi
  st.lastDeaths = deaths.map(d => ({ pi: d.pi, cause: d.cause, role: st.reveal ? st.role[d.pi] : null }));
  const causeTxt = { haydut: 'haydutlar tarafından öldürülmüş', ok: 'bir okla vurulmuş', vicdan: 'vicdan azabından ölmüş' };
  if (!deaths.length) sys(st, '☀️ Sabah oldu. Bu gece kimse ölmedi!');
  deaths.forEach(d => sys(st, `☀️ ${pname(st, d.pi)} sabah ${causeTxt[d.cause]} bulundu.${st.reveal ? ` Rolü: ${ROLES[st.role[d.pi]].i} ${ROLES[st.role[d.pi]].n}.` : ''}`));
  st.muted.filter(i => st.alive[i]).forEach(i => sys(st, `🤐 ${pname(st, i)} bugün susturuldu: konuşamaz ve oy veremez.`));
  setPhase(st, 'dawn', T.dawn, ctx);
  ctx.emit({ t: 'dawn', deaths: st.lastDeaths }, deaths.length ? `☀️ Sabah: ${deaths.map(d => pname(st, d.pi)).join(', ')} ölü bulundu.` : '☀️ Sabah: kimse ölmedi.', 'gold');
  ctx.sync();
}
function startDay(st, ctx) {
  st.ready = {};
  setPhase(st, 'day', st.talk * 1000, ctx);
  ctx.emit({ t: 'day' }, `🗣️ ${st.day}. gün: meydanda tartışma başladı.`);
  botChatter(st, ctx);
  ctx.sync();
}
function canSpeak(st, i) { return st.alive[i] && !st.muted.includes(i); }
function startVote(st, ctx) {
  if (st.phase !== 'day') return;
  st.votes = {};
  setPhase(st, 'vote', T.vote, ctx);
  sys(st, '🗳️ Oylama başladı! Köyden kim kovulsun?');
  ctx.emit({ t: 'vote' }, '🗳️ Oylama!');
  ctx.sync();
}
function voteDone(st) { return aliveList(st).filter(i => canSpeak(st, i)).every(i => st.votes[i] !== undefined || (!st.players[i].isBot && st.online[i] === false)); }
function castVote(st, pi, t, ctx) {
  if (st.phase !== 'vote' || !canSpeak(st, pi)) return;
  if (t !== -1 && (!Number.isInteger(t) || t === pi || !st.alive[t])) return;
  st.votes[pi] = t;
  if (voteDone(st)) ctx.later(900, () => { if (st.phase === 'vote' && voteDone(st)) resolveVote(st, ctx); });
  ctx.sync();
}
function resolveVote(st, ctx) {
  if (st.phase !== 'vote') return;
  const cnt = st.players.map(() => 0); let skip = 0;
  Object.entries(st.votes).forEach(([v, t]) => { const w = st.role[+v] === 'muhtar' ? 2 : 1; if (t === -1) skip += w; else cnt[t] += w; });
  const max = Math.max(...cnt), tops = cnt.map((c, i) => (c === max ? i : -1)).filter(i => i >= 0);
  const out = max > 0 && tops.length === 1 && max > skip ? tops[0] : -1;
  st.exile = { pi: out, cnt, skip, role: out >= 0 ? st.role[out] : null, reveal: st.reveal };
  if (out >= 0) {
    die(st, out, 'oy');
    sys(st, `⚖️ Köy kararını verdi: ${pname(st, out)} köyden kovuldu!${st.reveal ? ` Rolü: ${ROLES[st.role[out]].i} ${ROLES[st.role[out]].n}.` : ''}`);
    ctx.emit({ t: 'exile', pi: out }, `⚖️ ${pname(st, out)} köyden kovuldu.`, 'gold');
    if (st.role[out] === 'soytari') { st.winner = 'soytari'; st.winPi = out; setPhase(st, 'exile', T.exile, ctx); ctx.later(T.exile - 500, () => endGame(st, ctx)); ctx.sync(); return; }
  } else {
    sys(st, tops.length > 1 && max > 0 ? '⚖️ Oylar eşit çıktı, kimse kovulmadı.' : '⚖️ Köy kimseyi kovmamaya karar verdi.');
    ctx.emit({ t: 'exile', pi: -1 }, '⚖️ Kimse kovulmadı.');
  }
  setPhase(st, 'exile', T.exile, ctx);
  ctx.sync();
}
function checkWin(st, ctx) {
  const al = aliveList(st), hay = al.filter(i => teamOf(st, i) === 'hay').length, rest = al.length - hay;
  let w = null;
  if (hay === 0) w = 'koy'; else if (hay >= rest) w = 'hay'; else if (st.day >= 15) w = 'koy';
  if (!w) return false;
  st.winner = w; endGame(st, ctx); return true;
}
function endGame(st, ctx) {
  if (st.phase === 'over') return;
  st.phase = 'over'; st.pid++;
  const w = st.winner;
  const wins = i => (w === 'soytari' ? i === st.winPi : teamOf(st, i) === w);
  const title = w === 'soytari' ? `🃏 Soytarı ${pname(st, st.winPi)} köyü kandırıp kazandı!` : w === 'hay' ? '🗡️ Haydutlar köyü ele geçirdi!' : '🏡 Köylüler haydutları temizledi!';
  sys(st, `🏁 ${title}`);
  ctx.emit({ t: 'over', winner: w }, title, 'gold');
  ctx.sync();
  const ranking = st.players.map((p, i) => ({ pi: i, score: wins(i) ? 1 : 0, label: `${ROLES[st.role[i]].i} ${ROLES[st.role[i]].n}${st.role[i] === 'meczup' ? ` (kendini ${ROLES[st.fake[i]].n} sandı)` : ''} · ${wins(i) ? 'kazandı' : st.alive[i] ? 'kaybetti' : 'öldü'}` }))
    .sort((a, b) => b.score - a.score || (st.alive[b.pi] - st.alive[a.pi]));
  ctx.later(2600, () => ctx.end({ title, ranking, note: `${st.day} gün sürdü.` }));
}
function addChat(st, pi, m, ctx) {
  m = String(m || '').replace(/\s+/g, ' ').trim().slice(0, 160); if (!m) return;
  const now = Date.now(); if (now - (st.lastMsg[pi] || 0) < 700) return; st.lastMsg[pi] = now;
  let ch = null;
  if (st.phase === 'over') ch = 'day';
  else if (!st.alive[pi]) ch = 'ghost';
  else if (st.phase === 'night') ch = teamOf(st, pi) === 'hay' ? 'hay' : null;
  else if (st.phase === 'reveal') ch = teamOf(st, pi) === 'hay' ? 'hay' : null;
  else ch = canSpeak(st, pi) ? 'day' : null;
  if (!ch) return;
  st.chat.push({ k: ++st.msgN, ch, pi, m, d: st.day }); trimChat(st);
  ctx.emit({ t: 'chat', pi, ch }); ctx.sync();
}

/* ---- bilgisayar ---- */
const BOT_LINES = {
  any: ['Dün gece kimse bir şey duydu mu?', 'Bence biri çok sessiz…', 'Ben köylüyüm, söz!', 'Acele etmeyelim, kimseyi boşuna kovmayalım.', 'Kim kime oy veriyor, dikkat edin.', 'Bu köyde kimseye güven kalmadı 😅'],
  sus: n => [`${n} bana biraz şüpheli geliyor.`, `${n} dün çok tuhaf oy verdi.`, `Bence ${n} haydut!`, `${n}, dün gece neredeydin?`],
  bekci: (n, s) => [s ? `Bekçiyim! ${n} ŞÜPHELİ çıktı!` : `Bekçiyim, ${n} temiz çıktı.`]
};
function botTarget(st, i, a) {
  const c = aliveList(st).filter(t => validTarget(st, i, a, t));
  if (!c.length) return -1;
  if (teamOf(st, i) === 'hay') { const non = c.filter(t => teamOf(st, t) !== 'hay'); return pick(non.length ? non : c); }
  if (a === 'shoot') return Math.random() < .3 ? pick(c) : -1;
  return pick(c);
}
function botChatter(st, ctx) {
  aliveList(st).filter(i => st.players[i].isBot && canSpeak(st, i)).forEach(i => {
    if (Math.random() < .35) return;
    ctx.later(2000 + Math.random() * Math.min(25000, st.talk * 600), () => {
      if (st.phase !== 'day' || !canSpeak(st, i)) return;
      const others = aliveList(st).filter(t => t !== i), last = st.notes[i].filter(n => n.d === st.day).slice(-1)[0];
      let m;
      if (st.role[i] === 'bekci' && last && /“/.test(last.m) && Math.random() < .7) { const who = others.find(t => last.m.startsWith(`🔦 ${pname(st, t)}:`)); if (who != null) m = BOT_LINES.bekci(pname(st, who), /ŞÜPHELİ/.test(last.m))[0]; }
      if (!m) m = Math.random() < .5 && others.length ? pick(BOT_LINES.sus(pname(st, pick(others)))) : pick(BOT_LINES.any);
      addChat(st, i, m, ctx);
    });
  });
}
function botVote(st, i) {
  const others = aliveList(st).filter(t => t !== i);
  if (teamOf(st, i) === 'hay') { const non = others.filter(t => teamOf(st, t) !== 'hay'); return Math.random() < .15 ? -1 : pick(non.length ? non : others); }
  // köylü bilgisayar: kendi bilgisi ve sohbetteki "ŞÜPHELİ" iddiaları
  const sus = new Set();
  st.notes[i].forEach(n => { if (/ŞÜPHELİ/.test(n.m) && st.role[i] !== 'meczup') others.forEach(t => { if (n.m.startsWith(`🔦 ${pname(st, t)}:`)) sus.add(t); }); });
  st.chat.filter(c => c.d === st.day && c.ch === 'day' && /ŞÜPHELİ/.test(c.m)).forEach(c => others.forEach(t => { if (c.m.includes(pname(st, t))) sus.add(t); }));
  const s = [...sus].filter(t => st.alive[t] && t !== i);
  if (s.length) return pick(s);
  const cur = Object.values(st.votes).filter(t => t >= 0);
  if (cur.length && Math.random() < .5) return pick(cur);
  return Math.random() < .3 ? -1 : pick(others);
}

/* ------------------------------------------------------------------ arayüz: köy haritası */
const VW = 1000, VH = 720, CX = 500, CY = 370, RX = 400, RY = 262;
const SKINS = ['#f3d4b4', '#e2b78f', '#c98f63', '#9a6440', '#f7e0c8', '#d9a47a'];
const HATS = ['kasket', 'yazma', 'hasir', 'bere', 'fotr', 'kel', 'orgu', 'sapka'];
const HAIRS = ['#2b1a10', '#5a3418', '#8a5a2a', '#c9a050', '#1c1c1c', '#7a7a7a'];
const WALLS = ['#f1e3c6', '#e8cfa0', '#f6efe2', '#e2c39a', '#efd9b8', '#d9c4a8'];
function lookOf(i) { return { skin: SKINS[(i * 5 + 1) % SKINS.length], hat: HATS[(i * 3) % HATS.length], hair: HAIRS[(i * 7 + 2) % HAIRS.length], mus: i % 3 === 0, wall: WALLS[i % WALLS.length] }; }
function housePos(i, n) { const a = -Math.PI / 2 + i / n * TAU; return { x: CX + Math.cos(a) * RX, y: CY + Math.sin(a) * RY, a }; }
function squarePos(i, alive) { const k = alive.indexOf(i), n = alive.length, a = -Math.PI / 2 + k / Math.max(1, n) * TAU; const r = n <= 4 ? 70 : 112; return { x: CX + Math.cos(a) * r * 1.3, y: CY + 6 + Math.sin(a) * r * .8 }; }
function shade(h, k) { const n = parseInt(String(h).slice(1), 16); if (!/^#[0-9a-f]{6}$/i.test(h)) return h; const c = [n >> 16 & 255, n >> 8 & 255, n & 255], t = k < 0 ? [20, 12, 10] : [255, 255, 255], a = Math.abs(k); return `rgb(${c.map((v, i) => Math.round(v + (t[i] - v) * a)).join(',')})`; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

let root = null, ui = null, V = null, cv = null, cg = null, bg = null, bgKey = '', raf = 0, ro = null, hudT = null, lastChat = 0, panelKey = '', chatKey = '', notesKey = '';
let hover = -1, stars = [], smoke = [], talkAt = {};
const ME = () => (V ? V.me : -1);
const q = s => root && root.querySelector(s);
const isNight = v => v && (v.phase === 'night' || v.phase === 'reveal');

function buildBg() {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH; const g = c.getContext('2d');
  // çimen
  const gr = g.createRadialGradient(CX, CY, 80, CX, CY, 620); gr.addColorStop(0, '#8fc96a'); gr.addColorStop(1, '#5f9a48'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,40,0,.07)'; g.fillRect(r() * VW, r() * VH, 2, 4); }
  // dere
  g.strokeStyle = '#6fb6e0'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(-20, 640); g.bezierCurveTo(200, 590, 300, 720, 520, 700); g.bezierCurveTo(700, 690, 820, 610, 1020, 650); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.setLineDash([14, 18]); g.stroke(); g.setLineDash([]);
  // patikalar
  const n = V.players.length;
  g.strokeStyle = '#d9bf8c'; g.lineWidth = 18;
  for (let i = 0; i < n; i++) { const h = housePos(i, n); g.beginPath(); g.moveTo(CX + (h.x - CX) * .32, CY + (h.y - CY) * .32); g.quadraticCurveTo(CX + (h.x - CX) * .7 + 20, CY + (h.y - CY) * .7, h.x, h.y + 22); g.stroke(); }
  // meydan (arnavut kaldırımı)
  g.fillStyle = '#cdb68e'; g.beginPath(); g.ellipse(CX, CY + 10, 190, 125, 0, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.ellipse(CX, CY + 10, 186, 121, 0, 0, TAU); g.clip();
  for (let y = CY - 120; y < CY + 140; y += 14) for (let x = CX - 200 + ((y / 14) % 2) * 9; x < CX + 200; x += 18) { g.fillStyle = r() < .5 ? '#bea47a' : '#c9b087'; rr(g, x, y, 15, 11, 4); g.fill(); }
  g.restore();
  g.strokeStyle = '#9e8460'; g.lineWidth = 4; g.beginPath(); g.ellipse(CX, CY + 10, 190, 125, 0, 0, TAU); g.stroke();
  // çınar ağacı + kuyu
  const tree = (x, y, k) => { g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x + 8, y + 26 * k, 40 * k, 14 * k, 0, 0, TAU); g.fill(); g.fillStyle = '#6b4a2a'; g.fillRect(x - 5 * k, y, 10 * k, 26 * k); [[0, -14, 30], [-18, -2, 22], [18, -4, 22], [0, 6, 24]].forEach(([dx, dy, rr2]) => { g.fillStyle = r() < .5 ? '#3f7d35' : '#4b8f3d'; g.beginPath(); g.arc(x + dx * k, y + dy * k, rr2 * k, 0, TAU); g.fill(); }); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x - 8 * k, y - 22 * k, 12 * k, 0, TAU); g.fill(); };
  for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 1.18 + r() * .25, x = CX + Math.cos(a) * RX * d, y = CY + Math.sin(a) * RY * d; if (x > 20 && x < VW - 20 && y > 20 && y < VH - 60) tree(x, y, .6 + r() * .4); }
  // kuyu
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(CX + 118, CY - 52, 30, 12, 0, 0, TAU); g.fill();
  g.fillStyle = '#9a9a9a'; g.beginPath(); g.ellipse(CX + 112, CY - 62, 26, 18, 0, 0, TAU); g.fill(); g.fillStyle = '#2a4a6a'; g.beginPath(); g.ellipse(CX + 112, CY - 62, 17, 11, 0, 0, TAU); g.fill();
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(CX + 88, CY - 62); g.lineTo(CX + 88, CY - 92); g.lineTo(CX + 136, CY - 92); g.lineTo(CX + 136, CY - 62); g.stroke();
  // ateş çukuru taşları
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; g.fillStyle = '#7d756c'; g.beginPath(); g.ellipse(CX + Math.cos(a) * 26, CY + 10 + Math.sin(a) * 16, 8, 6, 0, 0, TAU); g.fill(); }
  // tabela
  g.fillStyle = '#6b4a2a'; g.fillRect(CX - 228, CY + 112, 6, 34); g.fillStyle = '#c99a5a'; rr(g, CX - 272, CY + 100, 94, 26, 5); g.fill(); g.fillStyle = '#3a2410'; g.font = '900 13px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText('KÖY MEYDANI', CX - 225, CY + 118);
  bg = c; bgKey = String(n);
}
function drawHouse(g, i, t) {
  const v = V, n = v.players.length, h = housePos(i, n), p = v.players[i], L = lookOf(i), alive = v.alive[i], night = isNight(v);
  const x = h.x, y = h.y, w = 92, hh = 58;
  const sel = v.myChoice === i && v.phase === 'night', can = targetable(i), hov = hover === i && can;
  g.save(); g.translate(x, y);
  // gölge
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(6, hh / 2 + 6, w * .62, 14, 0, 0, TAU); g.fill();
  if (sel || hov) { g.strokeStyle = sel ? '#ffe14a' : 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.setLineDash(sel ? [] : [8, 6]); rr(g, -w / 2 - 10, -hh - 26, w + 20, hh * 2 + 20, 16); g.stroke(); g.setLineDash([]); }
  // duvar
  g.fillStyle = alive ? L.wall : '#9a948a'; rr(g, -w / 2, -hh / 2, w, hh, 6); g.fill(); g.strokeStyle = 'rgba(60,40,20,.5)'; g.lineWidth = 2; g.stroke();
  // ahşap kirişler
  g.strokeStyle = alive ? '#7a5230' : '#5a5048'; g.lineWidth = 4; g.beginPath(); g.moveTo(-w / 2 + 4, -2); g.lineTo(w / 2 - 4, -2); g.stroke();
  // çatı (oyuncu rengi kiremit)
  const rc = alive ? p.color : '#6b6b6b';
  g.fillStyle = shade(rc, -.15); g.beginPath(); g.moveTo(-w / 2 - 10, -hh / 2 + 4); g.lineTo(0, -hh - 18); g.lineTo(w / 2 + 10, -hh / 2 + 4); g.closePath(); g.fill();
  g.strokeStyle = shade(rc, -.45); g.lineWidth = 2; g.stroke();
  for (let k = 1; k < 4; k++) { g.strokeStyle = shade(rc, -.32); g.beginPath(); g.moveTo(-w / 2 - 10 + k * 10, -hh / 2 + 4 - k * 9); g.lineTo(w / 2 + 10 - k * 10, -hh / 2 + 4 - k * 9); g.stroke(); }
  // baca + duman
  g.fillStyle = '#8a5a3a'; g.fillRect(w / 4, -hh - 6, 12, 22);
  if (alive && night) for (let k = 0; k < 3; k++) { const f = ((t / 2200) + k / 3 + i * .17) % 1; g.fillStyle = `rgba(220,220,230,${.35 * (1 - f)})`; g.beginPath(); g.arc(w / 4 + 6 + Math.sin(f * 6 + i) * 6, -hh - 10 - f * 34, 5 + f * 9, 0, TAU); g.fill(); }
  // kapı
  g.fillStyle = alive ? '#6b3f1f' : '#3a332e'; rr(g, -10, -2, 20, hh / 2 + 2, 4); g.fill(); g.fillStyle = '#e8c070'; g.beginPath(); g.arc(5, 12, 2, 0, TAU); g.fill();
  // pencereler
  const lit = alive && night;
  [-28, 28].forEach(wx => {
    g.fillStyle = lit ? `rgba(255,${200 + Math.sin(t / 300 + i + wx) * 20},110,1)` : alive ? '#8fc7e8' : '#2a2a2a'; g.fillRect(wx - 9, -14, 18, 14);
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 2; g.strokeRect(wx - 9, -14, 18, 14); g.beginPath(); g.moveTo(wx, -14); g.lineTo(wx, 0); g.stroke();
    if (!alive) { g.strokeStyle = '#111'; g.beginPath(); g.moveTo(wx - 7, -12); g.lineTo(wx + 5, -3); g.stroke(); }
  });
  if (lit) { const gl = g.createRadialGradient(0, -4, 6, 0, -4, 90); gl.addColorStop(0, 'rgba(255,200,110,.28)'); gl.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, -4, 90, 0, TAU); g.fill(); }
  // ölü: mezar taşı + çiçek
  if (!alive) {
    g.fillStyle = '#b8b4ac'; g.beginPath(); g.moveTo(w / 2 + 6, hh / 2 + 4); g.lineTo(w / 2 + 6, hh / 2 - 18); g.arc(w / 2 + 16, hh / 2 - 18, 10, Math.PI, 0); g.lineTo(w / 2 + 26, hh / 2 + 4); g.closePath(); g.fill(); g.strokeStyle = '#6a665e'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = '#6a665e'; g.beginPath(); g.moveTo(w / 2 + 16, hh / 2 - 22); g.lineTo(w / 2 + 16, hh / 2 - 6); g.moveTo(w / 2 + 10, hh / 2 - 16); g.lineTo(w / 2 + 22, hh / 2 - 16); g.stroke();
    g.fillStyle = '#ff7aa8'; g.beginPath(); g.arc(w / 2 + 4, hh / 2 + 4, 3.5, 0, TAU); g.fill();
  }
  g.restore();
  // isim tabelası
  g.save(); g.font = '900 13px Nunito, sans-serif'; g.textAlign = 'center';
  const label = (i === ME() ? '⭐ ' : '') + p.name + (v.roleOf[i] ? ` · ${ROLES[v.roleOf[i]].i}` : ''), tw = Math.min(150, g.measureText(label).width + 16);
  g.fillStyle = alive ? 'rgba(40,24,10,.85)' : 'rgba(30,30,30,.8)'; rr(g, x - tw / 2, y + hh / 2 + 10, tw, 20, 8); g.fill();
  g.fillStyle = alive ? '#fff3d6' : '#aaa'; g.fillText(label, x, y + hh / 2 + 25, 140);
  if (!p.online) { g.fillStyle = '#fff'; g.fillText('💤', x + tw / 2 + 8, y + hh / 2 + 25); }
  g.restore();
  // seçim simgesi
  if (sel && v.myAct) { g.save(); g.font = '28px serif'; g.textAlign = 'center'; g.fillText(ACT[v.myAct].i, x, y - hh - 26 + Math.sin(t / 200) * 4); g.restore(); }
  if (v.teamPick === i && v.phase === 'night') { g.save(); g.font = '24px serif'; g.textAlign = 'center'; g.fillText('🗡️', x - w / 2 - 6, y - hh / 2); g.restore(); }
}
function drawVillager(g, x, y, k, i, t, o = {}) {
  const p = V.players[i], L = lookOf(i), bob = Math.sin(t / 400 + i) * 1.5;
  g.save(); g.translate(x, y + bob); g.scale(k, k);
  if (o.ghost) g.globalAlpha = .45;
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 30, 18, 6, 0, 0, TAU); g.fill();
  // gövde (oyuncu rengi gömlek) + kollar
  g.fillStyle = p.color; g.beginPath(); g.moveTo(-15, 28); g.quadraticCurveTo(-17, 4, 0, 2); g.quadraticCurveTo(17, 4, 15, 28); g.closePath(); g.fill();
  g.strokeStyle = shade(p.color, -.45); g.lineWidth = 2; g.stroke();
  g.fillStyle = shade(p.color, -.2); g.fillRect(-3, 6, 6, 20);
  g.fillStyle = L.skin; g.beginPath(); g.arc(-15, 22, 4, 0, TAU); g.arc(15, 22, 4, 0, TAU); g.fill();
  // kafa
  g.fillStyle = L.skin; g.beginPath(); g.arc(0, -10, 14, 0, TAU); g.fill(); g.strokeStyle = shade(L.skin, -.35); g.lineWidth = 1.5; g.stroke();
  // saç / şapka
  const hc = L.hair;
  if (L.hat === 'kasket') { g.fillStyle = '#5a5a62'; g.beginPath(); g.arc(0, -14, 14, Math.PI, 0); g.fill(); g.fillRect(-2, -16, 20, 5); }
  else if (L.hat === 'yazma') { g.fillStyle = shade(p.color, .5); g.beginPath(); g.arc(0, -12, 15.5, Math.PI * .95, Math.PI * 2.05); g.lineTo(12, 2); g.lineTo(-12, 2); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; for (let d = -10; d <= 10; d += 7) { g.beginPath(); g.arc(d, -20, 1.6, 0, TAU); g.fill(); } }
  else if (L.hat === 'hasir') { g.fillStyle = '#e8c870'; g.beginPath(); g.ellipse(0, -18, 24, 6, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -19, 11, Math.PI, 0); g.fill(); g.fillStyle = '#b5452f'; g.fillRect(-11, -21, 22, 3); }
  else if (L.hat === 'bere') { g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -15, 14, Math.PI, 0); g.fill(); g.beginPath(); g.arc(0, -30, 4, 0, TAU); g.fillStyle = '#fff'; g.fill(); }
  else if (L.hat === 'fotr') { g.fillStyle = '#3a2a1a'; g.beginPath(); g.ellipse(0, -19, 20, 5, 0, 0, TAU); g.fill(); g.fillRect(-11, -32, 22, 13); g.fillStyle = '#8a1a1a'; g.fillRect(-11, -23, 22, 3); }
  else if (L.hat === 'kel') { g.fillStyle = hc; g.beginPath(); g.arc(-13, -8, 4, 0, TAU); g.arc(13, -8, 4, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(-4, -19, 4, 0, TAU); g.fill(); }
  else if (L.hat === 'orgu') { g.fillStyle = hc; g.beginPath(); g.arc(0, -13, 14.5, Math.PI * 1.05, Math.PI * 1.95); g.fill(); for (const s of [-1, 1]) for (let k2 = 0; k2 < 3; k2++) { g.beginPath(); g.arc(s * 15, -4 + k2 * 7, 3.5, 0, TAU); g.fill(); } }
  else { g.fillStyle = hc; g.beginPath(); g.arc(0, -14, 14.5, Math.PI, 0); g.fill(); g.beginPath(); g.arc(-8, -16, 6, 0, TAU); g.arc(8, -17, 6, 0, TAU); g.fill(); }
  // yüz
  g.fillStyle = '#1e140c'; const blink = Math.sin(t / 900 + i * 2) > .97;
  if (blink) { g.fillRect(-7, -10, 5, 1.5); g.fillRect(2, -10, 5, 1.5); } else { g.beginPath(); g.arc(-5, -10, 2, 0, TAU); g.arc(5, -10, 2, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(255,120,120,.35)'; g.beginPath(); g.arc(-9, -5, 3, 0, TAU); g.arc(9, -5, 3, 0, TAU); g.fill();
  if (L.mus) { g.fillStyle = hc; g.beginPath(); g.ellipse(-4, -3, 5, 2.2, .2, 0, TAU); g.ellipse(4, -3, 5, 2.2, -.2, 0, TAU); g.fill(); }
  else { g.strokeStyle = '#7a3a2a'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, -4, 3.5, .2, Math.PI - .2); g.stroke(); }
  if (o.muted) { g.fillStyle = '#eee'; g.fillRect(-8, -6, 16, 5); g.strokeStyle = '#999'; g.strokeRect(-8, -6, 16, 5); }
  if (o.ghost) { g.strokeStyle = '#fff6b0'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -30, 10, 3, 0, 0, TAU); g.stroke(); }
  g.restore();
  if (o.talk) { g.save(); g.font = '18px serif'; g.textAlign = 'center'; g.fillText('💬', x + 18 * k, y - 34 * k); g.restore(); }
}
function targetable(i) {
  const v = V; if (!v || v.me < 0) return false;
  if (v.phase === 'night') return !!v.myAct && v.targets.includes(i);
  if (v.phase === 'vote') return v.canVote && v.alive[i] && i !== v.me;
  return false;
}
function draw(t) {
  if (!cg || !V) return;
  const v = V, w = cv.width, k = w / VW, P25 = CFX.P25, v25 = P25.on;
  if (!bg || bgKey !== String(v.players.length)) buildBg();
  cg.setTransform(k, 0, 0, k, 0, 0);
  const g = v25 ? P25.begin(cg, { mode: 'fit', far: .74, bg: '#0d1a12', front: 16, edge: '#5a7a3a' }) : cg;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.drawImage(bg, 0, 0);
  const night = isNight(v);
  // ateş (gündüz kor, akşam/oylamada alev)
  const fire = v.phase === 'vote' || v.phase === 'exile' || v.phase === 'dawn' || night;
  for (let k2 = 0; k2 < (fire ? 6 : 2); k2++) { const f = ((t / 600) + k2 / 6) % 1; g.fillStyle = `rgba(255,${120 + k2 * 20},40,${(1 - f) * .8})`; g.beginPath(); g.ellipse(CX + Math.sin(t / 200 + k2) * 5, CY + 8 - f * (fire ? 30 : 12), 9 * (1 - f) + 3, 12 * (1 - f) + 3, 0, 0, TAU); g.fill(); }
  // evler (yukarıdakiler önce)
  const n = v.players.length, order = v.players.map((_, i) => i).sort((a, b) => housePos(a, n).y - housePos(b, n).y);
  order.forEach(i => { const h = housePos(i, n); P25.stand(g, h.x, h.y + 40, g => drawHouse(g, i, t)); });
  // meydandaki köylüler (gündüz)
  if (!night) {
    const al = v.players.map((_, i) => i).filter(i => v.alive[i]);
    const ord = al.slice().sort((a, b) => squarePos(a, al).y - squarePos(b, al).y);
    // oy okları
    if (v.phase === 'vote' || v.phase === 'exile') Object.entries(v.votes || {}).forEach(([a, b]) => {
      if (b < 0 || !v.alive[+a] && v.phase === 'vote') return;
      const pa = squarePos(+a, al), pb = squarePos(b, al.includes(b) ? al : al.concat([b]));
      if (!al.includes(+a) || !al.includes(b)) return;
      g.strokeStyle = v.players[+a].color; g.lineWidth = 3; g.globalAlpha = .85; g.beginPath(); g.moveTo(pa.x, pa.y - 20); g.quadraticCurveTo((pa.x + pb.x) / 2, Math.min(pa.y, pb.y) - 70, pb.x, pb.y - 34); g.stroke();
      g.fillStyle = v.players[+a].color; g.beginPath(); g.arc(pb.x, pb.y - 34, 4, 0, TAU); g.fill(); g.globalAlpha = 1;
    });
    ord.forEach(i => {
      const sp = squarePos(i, al), now = performance.now();
      if (targetable(i) && hover === i) { g.strokeStyle = '#ffe14a'; g.lineWidth = 3; g.beginPath(); g.ellipse(sp.x, sp.y + 30, 24, 9, 0, 0, TAU); g.stroke(); }
      if (v.myVote === i) { g.strokeStyle = '#ff5a6a'; g.lineWidth = 4; g.beginPath(); g.ellipse(sp.x, sp.y + 30, 26, 10, 0, 0, TAU); g.stroke(); }
      P25.stand(g, sp.x, sp.y + 30, g => drawVillager(g, sp.x, sp.y, 1.3, i, t, { muted: v.muted.includes(i), talk: now - (talkAt[i] || 0) < 2500 }));
      if (v.phase === 'vote' || v.phase === 'exile') { const c = v.tally[i]; if (c) { g.fillStyle = '#ff5a6a'; g.beginPath(); g.arc(sp.x + 16, sp.y - 30, 11, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = '900 13px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText(c, sp.x + 16, sp.y - 26); } }
      g.save(); g.font = '900 11px Nunito, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.55)'; const nw = g.measureText(v.players[i].name).width + 10; rr(g, sp.x - nw / 2, sp.y + 36, nw, 15, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(v.players[i].name, sp.x, sp.y + 47); g.restore();
    });
    if (v.phase === 'exile' && v.exile && v.exile.pi >= 0) { const hp = housePos(v.exile.pi, n); drawVillager(g, hp.x, hp.y - 70, 1, v.exile.pi, t, { ghost: true }); }
  }
  // ölüler hayalet olarak evlerinin üstünde
  v.players.forEach((_, i) => { if (!v.alive[i] && v.me >= 0 && !v.alive[v.me]) { const hp = housePos(i, n); drawVillager(g, hp.x + 50, hp.y - 50 + Math.sin(t / 500 + i) * 4, .7, i, t, { ghost: true }); } });
  // gece örtüsü
  if (night && v25) {
    P25.end(cg);
    cg.setTransform(1, 0, 0, 1, 0, 0); cg.fillStyle = 'rgba(10,16,48,.55)'; cg.fillRect(0, 0, cv.width, cv.height);
    order.forEach(i => {
      if (!v.alive[i] && !(v.myChoice === i || (hover === i && targetable(i)))) return;
      const h = housePos(i, n), [px, py] = P25.proj(h.x * k, (h.y + 10) * k), s = P25.sAt((h.y + 10) * k) * k;
      const sel = v.myChoice === i || (hover === i && targetable(i));
      const gl = cg.createRadialGradient(px, py - 20 * s, 6 * s, px, py - 20 * s, (sel ? 90 : 60) * s);
      gl.addColorStop(0, sel ? 'rgba(255,225,74,.55)' : 'rgba(255,200,110,.28)'); gl.addColorStop(1, 'rgba(255,200,110,0)');
      cg.fillStyle = gl; cg.fillRect(px - 100 * s, py - 120 * s, 200 * s, 200 * s);
      if (sel) { cg.strokeStyle = '#ffe14a'; cg.lineWidth = 3 * s; cg.beginPath(); cg.ellipse(px, py + 30 * s, 60 * s, 20 * s, 0, 0, TAU); cg.stroke(); }
    });
    return;
  }
  if (night) {
    g.fillStyle = 'rgba(10,16,48,.58)'; g.fillRect(0, 0, VW, VH);
    v.players.forEach((_, i) => { if (!v.alive[i]) return; const h = housePos(i, n); const gl = g.createRadialGradient(h.x, h.y, 8, h.x, h.y, 70); gl.addColorStop(0, 'rgba(255,200,110,.35)'); gl.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gl; g.beginPath(); g.arc(h.x, h.y, 70, 0, TAU); g.fill(); });
    const fl = g.createRadialGradient(CX, CY + 8, 4, CX, CY + 8, 60); fl.addColorStop(0, 'rgba(255,150,60,.35)'); fl.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = fl; g.beginPath(); g.arc(CX, CY + 8, 60, 0, TAU); g.fill();
    if (!stars.length) for (let s = 0; s < 70; s++) stars.push([Math.random() * VW, Math.random() * VH, Math.random() * TAU]);
    stars.forEach(([x, y, ph]) => { g.fillStyle = `rgba(255,255,230,${.25 + .25 * Math.sin(t / 700 + ph)})`; g.fillRect(x, y, 2, 2); });
    g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(VW - 70, 64, 30, 0, TAU); g.fill(); g.fillStyle = 'rgba(10,16,48,1)'; g.beginPath(); g.arc(VW - 58, 56, 27, 0, TAU); g.fill();
    // gece seçimi tekrar çiz (örtünün üstünde görünsün)
    order.forEach(i => { if (v.myChoice === i || (hover === i && targetable(i))) drawHouse(g, i, t); });
  } else if (v.phase === 'dawn') {
    const gr = g.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, 'rgba(255,170,90,.32)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  }
  if (v25) P25.end(cg);
}
function frame(t) { raf = requestAnimationFrame(frame); if (V && root) draw(t); }
function resize() {
  if (!cv) return;
  const w = cv.parentElement.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(w * VH / VW * dpr); cv.style.height = (w * VH / VW) + 'px';
}
function hitTest(e) {
  const r = cv.getBoundingClientRect(); let cx = e.clientX - r.left, cy = e.clientY - r.top;
  if (CFX.P25.on) [cx, cy] = CFX.P25.unproject(cx, cy);
  const x = cx / r.width * VW, y = cy / r.height * VH, v = V, n = v.players.length;
  if (v.phase === 'vote') { const al = v.players.map((_, i) => i).filter(i => v.alive[i]); for (const i of al) { const sp = squarePos(i, al); if (Math.hypot(x - sp.x, (y - sp.y + 4) * (CFX.P25.on ? .6 : 1)) < 30) return i; } }
  const up = CFX.P25.on ? 140 : 80;
  for (let i = 0; i < n; i++) { const h = housePos(i, n); if (Math.abs(x - h.x) < 60 && y > h.y - up && y < h.y + 52) return i; }
  return -1;
}
function onCvMove(e) { if (!V) return; const i = hitTest(e); if (i !== hover) { hover = i; cv.style.cursor = i >= 0 && targetable(i) ? 'pointer' : 'default'; } }
function onCvClick(e) { if (!V) return; const i = hitTest(e); if (i >= 0 && targetable(i)) act(i); }
function act(i) {
  const v = V; Sound.init();
  if (v.phase === 'night') { const t = v.myChoice === i ? null : i; ui.send({ t: 'choose', v: t == null ? -1 : t }); v.myChoice = t == null ? -1 : t; Sound.tick(.6); }
  else if (v.phase === 'vote') { ui.send({ t: 'vote', v: i }); v.myVote = i; Sound.tick(.6); }
  renderPanel(true);
}

/* ---- panel: rol kartı, eylem, notlar, sohbet ---- */
function roleCard(v) {
  if (v.me < 0) return '<div class="ks-role spec"><b>👀 İzleyici</b><small>Oyunu izliyorsun.</small></div>';
  const r = ROLES[v.myRole], tm = TEAMS[r.team];
  const mates = v.mates && v.mates.length ? `<p class="ks-mates">Haydut arkadaşların: ${v.mates.map(m => `<b style="color:${v.players[m.pi].color}">${esc(v.players[m.pi].name)}</b> ${ROLES[m.role].i}`).join(', ')}</p>` : '';
  return `<div class="ks-role" style="--tc:${tm.c}"><span class="ks-ri">${r.i}</span><div><small>${v.alive[v.me] ? 'Gizli rolün' : '👻 Öldün · rolün'}</small><b>${esc(r.n)}</b><em style="color:${tm.c}">${esc(tm.n)}</em></div><p>${esc(r.d)}</p>${mates}${v.myRole === 'avci' ? `<p class="ks-mates">Kalan ok: ${v.arrow}</p>` : ''}</div>`;
}
function actionBox(v) {
  const me = v.me; if (me < 0) return '';
  if (!v.alive[me]) return '<p class="ks-tip">👻 Hayalet oldun. Hayaletler sohbetinden diğer ölülerle konuşabilirsin; yaşayanlar seni duymaz.</p>';
  if (v.phase === 'reveal') return '<p class="ks-tip">🤫 Rolüne iyi bak ve kimseye gösterme. Gece birazdan çökecek…</p>';
  if (v.phase === 'night') {
    if (!v.myAct) return `<p class="ks-tip">🛏️ Bu gece yapacak bir işin yok. ${v.myRole === 'soytari' ? 'Yarın şüpheli görünmeye çalış!' : 'Sabahı bekle…'}</p>`;
    const A = ACT[v.myAct];
    return `<h3 class="ks-h">${A.i} Bu gece: ${A.v}</h3><p class="ks-tip">Haritada bir eve dokun ya da listeden seç.${v.myAct === 'protect' && v.lastProt >= 0 ? ` (Dün ${esc(v.players[v.lastProt].name)} korundu, bu gece olmaz.)` : ''}</p>
      <div class="ks-picks">${v.targets.map(i => `<button type="button" class="ks-pick ${v.myChoice === i ? 'on' : ''}" data-t="${i}" style="--pc:${v.players[i].color}"><span class="av" style="--pc:${v.players[i].color}">${initial(v.players[i].name)}</span>${esc(v.players[i].name)}${i === me ? ' (sen)' : ''}</button>`).join('')}
      <button type="button" class="ks-pick skip ${v.myChoice === -1 && v.chose ? 'on' : ''}" data-t="-1">🚫 Bu gece bir şey yapma</button></div>
      ${v.teamPick >= 0 && v.myAct !== 'kill' ? `<p class="ks-tip">🗡️ Reisin hedefi: <b>${esc(v.players[v.teamPick].name)}</b></p>` : ''}`;
  }
  if (v.phase === 'dawn') return '<p class="ks-tip">☀️ Gün doğuyor… Gece olanlar sohbette ve notlarında.</p>';
  if (v.phase === 'day') return v.muted.includes(me) ? '<p class="ks-tip">🤐 Bugün susturuldun: konuşamaz ve oy veremezsin.</p>' : `<p class="ks-tip">🗣️ Konuşun, şüphelendiğinizi söyleyin. Hazır olunca oylamaya geçebilirsin.</p><button type="button" class="btn btn-ghost ks-ready ${v.myReady ? 'on' : ''}" data-ready="1">${v.myReady ? '✓ Hazırsın' : '🗳️ Oylamaya hazırım'} (${v.readyN}/${v.readyNeed})</button>`;
  if (v.phase === 'vote') {
    if (!v.canVote) return '<p class="ks-tip">🤐 Bugün oy veremezsin.</p>';
    return `<h3 class="ks-h">🗳️ Kim kovulsun?</h3><p class="ks-tip">Meydanda bir köylüye dokun ya da listeden seç.${v.myRole === 'muhtar' ? ' Muhtar olarak oyun 2 sayılır.' : ''}</p>
      <div class="ks-picks">${v.players.map((p, i) => (v.alive[i] && i !== me ? `<button type="button" class="ks-pick ${v.myVote === i ? 'on' : ''}" data-v="${i}" style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${initial(p.name)}</span>${esc(p.name)}${v.tally[i] ? ` <i>${v.tally[i]}</i>` : ''}</button>` : '')).join('')}
      <button type="button" class="ks-pick skip ${v.myVote === -1 ? 'on' : ''}" data-v="-1">🤷 Kimseyi kovma${v.skipN ? ` <i>${v.skipN}</i>` : ''}</button></div>`;
  }
  if (v.phase === 'exile' && v.exile) return v.exile.pi >= 0 ? `<p class="ks-tip">⚖️ <b>${esc(v.players[v.exile.pi].name)}</b> köyden kovuldu${v.exile.role ? `: ${ROLES[v.exile.role].i} ${esc(ROLES[v.exile.role].n)}` : ''}.</p>` : '<p class="ks-tip">⚖️ Kimse kovulmadı. Gece yaklaşıyor…</p>';
  return '';
}
function renderPanel(force) {
  const v = V; if (!v) return;
  const key = JSON.stringify([v.phase, v.day, v.myChoice, v.myVote, v.tally, v.skipN, v.myReady, v.readyN, v.alive, v.teamPick, v.me, v.chose]);
  if (force || key !== panelKey) { panelKey = key; q('.ks-act').innerHTML = actionBox(v); }
  const rk = JSON.stringify([v.myRole, v.alive[v.me], v.mates, v.arrow]);
  if (q('.ks-rolebox').dataset.k !== rk) { q('.ks-rolebox').dataset.k = rk; q('.ks-rolebox').innerHTML = roleCard(v); }
  const nk = JSON.stringify(v.notes);
  if (nk !== notesKey) { notesKey = nk; q('.ks-notes').innerHTML = v.notes.length ? `<h3 class="ks-h">📜 Gizli notların</h3><ul>${v.notes.slice().reverse().map(n => `<li><small>${n.d}. gece</small> ${esc(n.m)}</li>`).join('')}</ul>` : ''; }
  renderChat();
}
function chatChannel(v) {
  const me = v.me; if (me < 0) return null;
  if (v.phase === 'over') return 'day';
  if (!v.alive[me]) return 'ghost';
  if (v.phase === 'night' || v.phase === 'reveal') return v.mates ? 'hay' : null;
  return v.muted.includes(me) ? null : 'day';
}
function renderChat() {
  const v = V, list = q('.ks-msgs'); if (!list) return;
  const ck = v.chat.length ? v.chat[v.chat.length - 1].k + ':' + v.chat.length : '0';
  if (ck !== chatKey) {
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    chatKey = ck;
    list.innerHTML = v.chat.map(c => {
      if (c.ch === 'sys') return `<li class="sys">${esc(c.m)}</li>`;
      const p = v.players[c.pi]; if (!p) return '';
      const tag = c.ch === 'hay' ? '<span class="ch hay">🗡️ haydut</span>' : c.ch === 'ghost' ? '<span class="ch ghost">👻</span>' : '';
      return `<li class="${c.ch}"><b style="color:${p.color}">${esc(p.name)}</b>${tag} ${esc(c.m)}</li>`;
    }).join('');
    if (atBottom || true) list.scrollTop = list.scrollHeight;
  }
  const ch = chatChannel(v), inp = q('.ks-chatform input'), btn = q('.ks-chatform button');
  inp.disabled = !ch; btn.disabled = !ch;
  inp.placeholder = !ch ? (v.me < 0 ? 'İzleyiciler yazamaz' : v.phase === 'night' ? 'Gece herkes uyuyor… 😴' : '🤐 Susturuldun') : ch === 'hay' ? '🗡️ Haydutlara gizlice yaz…' : ch === 'ghost' ? '👻 Hayaletlere yaz…' : 'Köye bir şey söyle…';
}
function statusLine(v) {
  const me = v.me;
  if (v.phase === 'reveal') return '<span class="g-turn">🎴 Roller dağıtıldı — kartına bak!</span>';
  if (v.phase === 'night') return me >= 0 && v.alive[me] && v.myAct && !v.chose ? `<span class="g-turn mine">🌙 ${v.day}. gece · ${ACT[v.myAct].i} hedefini seç</span>` : `<span class="g-turn">🌙 ${v.day}. gece · köy uyuyor…</span>`;
  if (v.phase === 'dawn') return `<span class="g-turn">☀️ ${v.day}. sabah</span>`;
  if (v.phase === 'day') return `<span class="g-turn">🗣️ ${v.day}. gün · meydanda tartışma</span>`;
  if (v.phase === 'vote') return me >= 0 && v.canVote && v.myVote === null ? '<span class="g-turn mine">🗳️ Oyunu ver!</span>' : '<span class="g-turn">🗳️ Oylama sürüyor…</span>';
  if (v.phase === 'exile') return '<span class="g-turn">⚖️ Karar açıklandı</span>';
  const w = v.winner;
  return `<span class="g-turn win">${w === 'soytari' ? '🃏 Soytarı kazandı!' : w === 'hay' ? '🗡️ Haydutlar kazandı!' : '🏡 Köylüler kazandı!'}</span>`;
}
function timerTick() {
  if (!V || !root) return;
  const left = Math.max(0, (V.endsAt - (ui.hostNow ? ui.hostNow() : Date.now())) / 1000), tb = q('.ks-timer');
  const show = V.phase !== 'over'; tb.hidden = !show; if (!show) return;
  tb.querySelector('b').textContent = left >= 60 ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : Math.ceil(left);
  tb.querySelector('i').style.width = clamp(left * 1000 / (V.dur || 1) * 100, 0, 100) + '%';
  tb.classList.toggle('night', isNight(V));
}
function chips(v) {
  return v.players.map((p, i) => `<div class="g-chip ks-chip ${i === v.me ? 'me' : ''} ${v.alive[i] ? '' : 'dead'} ${p.online ? '' : 'off'}" style="--pc:${p.color}"><span class="av" style="--pc:${p.color}">${v.alive[i] ? initial(p.name) : '💀'}</span><b>${esc(p.name)}${i === v.me ? '<small> · sen</small>' : ''}</b>${v.roleOf[i] ? `<span class="ks-tag">${ROLES[v.roleOf[i]].i}</span>` : ''}${v.muted.includes(i) && v.alive[i] ? '<span class="ks-tag">🤐</span>' : ''}</div>`).join('');
}
function render(v) {
  const prev = V;
  V = v;
  if (prev && prev.phase !== v.phase) { hover = -1; }
  q('.ks-players').innerHTML = chips(v);
  q('.ks-status').innerHTML = statusLine(v);
  root.querySelector('.ks').classList.toggle('night', isNight(v));
  q('.ks-reveal').hidden = !(v.phase === 'reveal' && v.me >= 0);
  if (v.phase === 'reveal' && v.me >= 0) { const r = ROLES[v.myRole], tm = TEAMS[r.team]; q('.ks-reveal').innerHTML = `<div class="ks-card" style="--tc:${tm.c}"><small>Senin gizli rolün</small><span>${r.i}</span><b>${esc(r.n)}</b><em style="color:${tm.c}">${esc(tm.n)}</em><p>${esc(r.d)}</p>${v.mates && v.mates.length ? `<p class="ks-mates">Diğer haydutlar: ${v.mates.map(m => esc(v.players[m.pi].name)).join(', ')}</p>` : ''}</div>`; }
  renderPanel(false); timerTick();
}
function onClick(e) {
  if (!V) return;
  const t = e.target.closest('[data-t]'); if (t && V.phase === 'night') { const i = +t.dataset.t; if (i === -1) { ui.send({ t: 'choose', v: -1 }); V.myChoice = -1; V.chose = true; Sound.tick(.4); renderPanel(true); } else act(i); return; }
  const vb = e.target.closest('[data-v]'); if (vb && V.phase === 'vote') { const i = +vb.dataset.v; if (i === -1) { ui.send({ t: 'vote', v: -1 }); V.myVote = -1; Sound.tick(.4); renderPanel(true); } else act(i); return; }
  if (e.target.closest('[data-ready]') && V.phase === 'day') { ui.send({ t: 'ready' }); Sound.tick(.5); }
}
function onSubmit(e) {
  const f = e.target.closest('.ks-chatform'); if (!f) return; e.preventDefault();
  const inp = f.querySelector('input'), m = inp.value.trim(); if (!m) return;
  const now = Date.now(); if (now - lastChat < 700) return; lastChat = now;
  ui.send({ t: 'chat', m }); inp.value = '';
}
function mount(r, api) {
  root = r; ui = api; V = null; bg = null; panelKey = ''; chatKey = ''; notesKey = ''; hover = -1; stars = []; talkAt = {};
  root.innerHTML = `<div class="g-wrap ks">
    <div class="g-players ks-players"></div>
    <div class="g-status ks-status"></div>
    <div class="ks-main">
      <section class="ks-stage">
        <div class="ks-timer" hidden><span>⏱ <b>0</b></span><div class="ks-tbar"><i></i></div></div>
        <div class="ks-map"><canvas class="ks-cv" aria-label="Köy haritası"></canvas><div class="ks-reveal" hidden></div></div>
      </section>
      <aside class="ks-side">
        <div class="ks-rolebox g-panel"></div>
        <div class="ks-act g-panel"></div>
        <div class="ks-chat g-panel"><ul class="ks-msgs" aria-live="polite"></ul><form class="ks-chatform"><input type="text" maxlength="160" autocomplete="off" aria-label="Sohbet"><button type="submit" class="btn btn-spin">Gönder</button></form></div>
        <div class="ks-notes g-panel"></div>
      </aside>
    </div>
  </div>`;
  cv = q('.ks-cv'); cg = cv.getContext('2d');
  cv.addEventListener('pointermove', onCvMove); cv.addEventListener('click', onCvClick);
  root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit);
  if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(q('.ks-map')); }
  hudT = setInterval(timerTick, 250);
  requestAnimationFrame(resize); raf = requestAnimationFrame(frame);
}
function unmount() { clearInterval(hudT); if (raf) cancelAnimationFrame(raf); if (ro) { ro.disconnect(); ro = null; } root = null; ui = null; V = null; cv = null; cg = null; raf = 0; }
function onEvent(e) {
  const me = ME();
  if (e.t === 'night') { banner(`${e.day}. GECE`, 'pink'); Sound.whoosh(); }
  else if (e.t === 'dawn') {
    if (e.deaths && e.deaths.some(d => d.pi === me)) { banner('ÖLDÜN!', 'bad'); Sound.bankrupt(); flash('bad'); }
    else if (e.deaths && e.deaths.length) { banner(`${e.deaths.length} KİŞİ ÖLDÜ`, 'bad'); Sound.bad(); }
    else { banner('KİMSE ÖLMEDİ', 'good'); Sound.good(); }
  } else if (e.t === 'day') Sound.tick(.4);
  else if (e.t === 'vote') { banner('OYLAMA!', 'pink'); Sound.special(); }
  else if (e.t === 'exile') { if (e.pi === me) { banner('KOVULDUN!', 'bad'); Sound.bankrupt(); } else if (e.pi >= 0) { banner('KOVULDU!', 'pink'); Sound.whoosh(); } }
  else if (e.t === 'chat') { talkAt[e.pi] = performance.now(); if (e.pi !== me) Sound.tick(.15); }
  else if (e.t === 'over') { const v = V; if (!v || me < 0) return; const r = v.myRole, w = e.winner === 'soytari' ? r === 'soytari' && v.winPi === me : ROLES[r].team === e.winner; banner(w ? 'KAZANDIN!' : 'KAYBETTİN', w ? 'good' : 'bad'); if (w) { Sound.solve(); FX.confetti(90); } else Sound.bankrupt(); }
}

CFX.registerGame({
  id: 'koysirri', v25: true, name: 'Köyün Sırrı', icon: '🌙', color: '#ffb347', min: 4, max: 12, hotseat: false, bot: true, localMin: 1,
  tagline: 'Gece herkes gizli rolünü oynar, gündüz köy karar verir',
  rules: 'Her oyuncu köyde bir evde yaşar ve gizli bir rol alır. Gece Hekim korur, Bekçi inceler, Gözcü gözler, Demirci kapan kurar, haydutlar öldürür, susturur ve iz bırakır. Sabah olanlar açıklanır; gündüz meydanda konuşulur ve oylamayla biri köyden kovulur. Tüm haydutlar giderse köylüler, haydutlar köylülerle eşit sayıya ulaşırsa haydutlar kazanır. Soytarı kovulursa tek başına kazanır.',
  options: [
    { key: 'konus', label: 'Tartışma süresi', def: '90', choices: [{ v: '60', label: '60 sn' }, { v: '90', label: '90 sn' }, { v: '120', label: '2 dk' }, { v: '180', label: '3 dk' }] },
    { key: 'acik', label: 'Ölenin rolü', def: '1', choices: [{ v: '1', label: 'Açıklansın' }, { v: '0', label: 'Gizli kalsın' }] },
    { key: 'soytari', label: 'Soytarı (6+ kişi)', def: '1', choices: [{ v: '1', label: 'Var' }, { v: '0', label: 'Yok' }] }
  ],
  setup(players, opts, ctx) {
    opts = opts || {};
    const n = players.length;
    const st = {
      players: players.map(p => ({ name: p.name, color: p.color, isBot: !!p.isBot })), online: players.map(() => true),
      talk: optNum(opts.konus, [60, 90, 120, 180], 90), reveal: opts.acik !== '0', jester: opts.soytari !== '0',
      role: [], fake: [], alive: Array(n).fill(true), deadAt: Array(n).fill(0), cause: Array(n).fill(null),
      arrow: Array(n).fill(1), guilt: Array(n).fill(0), lastProt: Array(n).fill(-1), notes: players.map(() => []), lastMsg: {},
      day: 0, phase: 'reveal', endsAt: 0, dur: 1, pid: 0, night: {}, votes: {}, ready: {}, muted: [], chat: [], msgN: 0,
      lastDeaths: [], exile: null, winner: null, winPi: -1
    };
    assignRoles(st);
    sys(st, '🌄 Köye hoş geldiniz! Aranızda haydutlar var… Rolünüze bakın ve kimseye göstermeyin.');
    setPhase(st, 'reveal', T.reveal, ctx);
    return st;
  },
  action(st, pi, a, ctx) {
    if (!a || typeof a.t !== 'string') return;
    if (a.t === 'choose') choose(st, pi, Number.isInteger(+a.v) ? +a.v : -1, ctx);
    else if (a.t === 'vote') castVote(st, pi, +a.v, ctx);
    else if (a.t === 'chat') addChat(st, pi, a.m, ctx);
    else if (a.t === 'ready') {
      if (st.phase !== 'day' || !st.alive[pi]) return;
      st.ready[pi] = !st.ready[pi];
      const al = aliveList(st).filter(i => st.online[i] !== false || st.players[i].isBot), need = Math.ceil(al.length * 2 / 3);
      if (al.filter(i => st.ready[i]).length >= need) startVote(st, ctx); else ctx.sync();
    }
  },
  view(st, viewer) {
    const n = st.players.length, me = Number.isInteger(viewer) && viewer >= 0 && viewer < n ? viewer : -1, over = st.phase === 'over';
    const hayMe = me >= 0 && teamOf(st, me) === 'hay';
    const myRole = me >= 0 ? (st.role[me] === 'meczup' && !over ? st.fake[me] : st.role[me]) : null;
    const myAct = me >= 0 && st.phase === 'night' ? actOf(st, me) : null;
    const al = aliveList(st).filter(i => st.online[i] !== false || st.players[i].isBot);
    const tally = st.players.map(() => 0); let skipN = 0;
    Object.entries(st.votes).forEach(([v, t]) => { const w = st.role[+v] === 'muhtar' && (st.phase === 'exile' || over) ? 2 : 1; if (t === -1) skipN += w; else tally[t] += w; });
    const ghost = me >= 0 && !st.alive[me];
    return {
      me, phase: st.phase, day: st.day, endsAt: st.endsAt, dur: st.dur,
      players: st.players.map((p, i) => ({ name: p.name, color: p.color, isBot: p.isBot, online: st.online[i] !== false })),
      alive: st.alive.slice(), muted: st.phase === 'day' || st.phase === 'vote' || st.phase === 'dawn' ? st.muted.filter(i => st.alive[i]) : [],
      roleOf: st.players.map((_, i) => (over || (st.reveal && !st.alive[i]) || i === me ? (i === me && !over ? myRole : st.role[i]) : (hayMe && teamOf(st, i) === 'hay' ? st.role[i] : null))),
      myRole, myAct, arrow: me >= 0 ? st.arrow[me] : 0, lastProt: me >= 0 ? st.lastProt[me] : -1,
      targets: myAct ? aliveList(st).filter(t => validTarget(st, me, myAct, t)) : [],
      myChoice: me >= 0 && st.night[me] !== undefined ? st.night[me] : -1, chose: me >= 0 && st.night[me] !== undefined,
      teamPick: hayMe ? (st.night[killerOf(st)] ?? -1) : -1,
      mates: hayMe ? st.players.map((_, i) => i).filter(i => i !== me && teamOf(st, i) === 'hay').map(i => ({ pi: i, role: st.role[i] })) : null,
      notes: me >= 0 ? st.notes[me].slice(-12) : [],
      votes: st.phase === 'vote' || st.phase === 'exile' ? Object.assign({}, st.votes) : {}, tally, skipN,
      myVote: me >= 0 && st.votes[me] !== undefined ? st.votes[me] : null, canVote: me >= 0 && st.phase === 'vote' && canSpeak(st, me),
      myReady: me >= 0 && !!st.ready[me], readyN: al.filter(i => st.ready[i] && st.alive[i]).length, readyNeed: Math.ceil(al.filter(i => st.alive[i]).length * 2 / 3),
      chat: st.chat.filter(c => over || c.ch === 'sys' || c.ch === 'day' || (c.ch === 'hay' && hayMe) || (c.ch === 'ghost' && (ghost || me < 0))).slice(-80),
      exile: st.phase === 'exile' || over ? st.exile : null, lastDeaths: st.lastDeaths, winner: over ? st.winner : null, winPi: st.winPi
    };
  },
  turnOf(st) {
    if (st.phase === 'night') { const b = aliveList(st).find(i => st.players[i].isBot && actOf(st, i) && st.night[i] === undefined); return b == null ? null : b; }
    if (st.phase === 'vote') { const b = aliveList(st).find(i => st.players[i].isBot && canSpeak(st, i) && st.votes[i] === undefined); return b == null ? null : b; }
    if (st.phase === 'day') { const b = aliveList(st).find(i => st.players[i].isBot && !st.ready[i]); return b == null ? null : b; }
    return null;
  },
  botDelay: 1100,
  botAct(st, pi, ctx) {
    if (st.phase === 'night') { const a = actOf(st, pi); if (a) choose(st, pi, botTarget(st, pi, a), ctx); }
    else if (st.phase === 'vote') castVote(st, pi, botVote(st, pi), ctx);
    else if (st.phase === 'day') {
      // bilgisayar, tartışmanın ortasından sonra "hazırım" der (insanlara konuşma süresi kalsın)
      const left = st.endsAt - Date.now();
      if (left < st.talk * 1000 * .5) RULES_ready(st, pi, ctx);
      else ctx.later(Math.max(500, left - st.talk * 1000 * .5 + Math.random() * 3000), () => { if (st.phase === 'day' && !st.ready[pi]) RULES_ready(st, pi, ctx); });
    }
  },
  skipTurn() { /* süreler oyunu ilerletir */ },
  onPresence(st, pi, online, ctx) {
    st.online[pi] = online;
    if (online) return;
    if (st.phase === 'night' && nightDone(st)) ctx.later(1200, () => { if (st.phase === 'night' && nightDone(st)) dawn(st, ctx); });
    if (st.phase === 'vote' && voteDone(st)) ctx.later(900, () => { if (st.phase === 'vote' && voteDone(st)) resolveVote(st, ctx); });
  },
  resume(st, ctx) { if (st.phase !== 'over') arm(st, ctx); },
  mount, render, onEvent, unmount
});
function RULES_ready(st, pi, ctx) {
  if (st.phase !== 'day' || st.ready[pi]) return;
  st.ready[pi] = true;
  const al = aliveList(st).filter(i => st.online[i] !== false || st.players[i].isBot), need = Math.ceil(al.length * 2 / 3);
  if (al.filter(i => st.ready[i]).length >= need) startVote(st, ctx); else ctx.sync();
}
})();
