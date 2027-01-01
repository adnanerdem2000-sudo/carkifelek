/* =========================================================================
   OYUN SALONU — KAPALI ÇARŞI
   (Double Dealers tarzı blöf ve açık artırma oyunu) Her elde bir oyuncu
   satıcıdır: elindeki gizemli antikalardan birini tezgâha koyar. Gerçek
   değeri ve iki gizli maddeyi (Altın Madde, Lanetli Madde, Sahte Mühür…)
   yalnızca o görür; alıcılara istediği değeri ve maddeleri söyleyebilir —
   yalan da olabilir. Canlı açık artırma: tokmak inince gerçek ortaya çıkar.
   Herkes bir kez sattıktan sonra Çarşı evresi: eşyaları hemen bozdur ya da
   dönem seti için elde tut; altınla hile kartları al (Büyüteç, Ekspertiz,
   Dondur, Sigorta). Sonda altın + koleksiyon değeri en yüksek olan kazanır.
   3–6 kişi online; tek cihazda bilgisayarlara karşı da oynanır.
   Gizlilik: tezgâhtaki eşyanın gerçek değeri ve maddeleri satıcı dışında
   (Büyüteç kullanan hariç) hiçbir görüntüye tokmak inene kadar konmaz.
   ========================================================================= */
(() => {
'use strict';
const { esc, Sound, FX, banner, flash, initial } = CFX;

/* ------------------------------------------------------------------ veri */
const ERAS = {
  osm: { name: 'Osmanlı', icon: '🕌', col: '#e0574f' },
  biz: { name: 'Bizans', icon: '⛪', col: '#b48cff' },
  sel: { name: 'Selçuklu', icon: '🏺', col: '#3fc6b0' },
  ant: { name: 'Antik', icon: '🏛️', col: '#e8b04a' }
};
const ERA_IDS = Object.keys(ERAS);
const ITEMS = {
  osm: [['Gümüş Nargile', '🪔'], ['Tuğralı Ferman', '📜'], ['Yeniçeri Kılıcı', '🗡️'], ['İznik Çinisi', '🟦'], ['Sedef Kakma Sandık', '🧰'], ['Kahve Değirmeni', '☕'],
    ['Hat Levhası', '🖋️'], ['Sultan Yüzüğü', '💍'], ['Bakır Sahan', '🍲'], ['İpek Kaftan', '👘'], ['Cep Saati', '⏱️'], ['Lale Vazo', '🌷']],
  biz: [['İkon Tablosu', '🖼️'], ['Altın Solidus', '🪙'], ['Mozaik Parçası', '🧩'], ['Fildişi Kutu', '📦'], ['Bronz Haç', '✝️'], ['Kurşun Mühür', '🔏'],
    ['Kilise Kandili', '🏮'], ['İmparator Büstü', '🗿'], ['Mor İpek Kumaş', '🧣'], ['Zümrüt Kolye', '📿'], ['Elyazması İncil', '📖'], ['Gümüş Kadeh', '🏆']],
  sel: [['Çini Kase', '🥣'], ['Kapı Tokmağı', '🚪'], ['Usturlap', '🧭'], ['Halı Parçası', '🧶'], ['Mineli Hançer', '🔪'], ['Gümüş Sikke', '🪙'],
    ['Minyatür', '🎨'], ['Kartal Kabartma', '🦅'], ['Kervan Çanı', '🔔'], ['Taş Kitabe', '🪨'], ['Bakır İbrik', '🫖'], ['Okçu Yayı', '🏹']],
  ant: [['Amfora', '🏺'], ['Lidya Sikkesi', '🟡'], ['Hitit Mührü', '🔶'], ['Mermer Baş', '🗿'], ['Bronz Miğfer', '⛑️'], ['Kil Tablet', '🧱'],
    ['Yağ Kandili', '🪔'], ['Truva Oku', '➶'], ['Altın Taç', '👑'], ['Cam Şişe', '🧪'], ['Kalkan', '🛡️'], ['Arp', '🎼']]
};
const CL = {
  altin: { name: 'Altın Madde', icon: '🥇', good: 's', d: 'Satıcı, satış fiyatının %15’i kadar bonus alır.' },
  komisyon: { name: 'Simsar Payı', icon: '🤝', good: 'b', d: 'Satıcı, satış fiyatının %15’ini simsara öder.' },
  lanet: { name: 'Lanetli Madde', icon: '💀', good: 's', d: 'Alıcı rastgele bir kartını kaybeder (kartı yoksa 15 altın öder).' },
  cep: { name: 'Gizli Bölme', icon: '💰', good: 'b', d: 'Alıcı, eşyanın içinde 20 altın bulur.' },
  vergi: { name: 'Gümrük Vergisi', icon: '🧾', good: 's', d: 'Alıcı bankaya 15 altın vergi öder.' },
  sahte: { name: 'Sahte Mühür', icon: '🎭', good: 's', d: 'Eşya replika çıkar: değeri %30’una düşer.' },
  tarihi: { name: 'Tarihi Kayıt', icon: '📜', good: 'b', d: 'Belgeli parça: değeri +30.' },
  kirik: { name: 'Kırık Kulp', icon: '🔨', good: 's', d: 'Hasarlı: değeri −25.' },
  nadir: { name: 'Nadir Seri', icon: '⭐', good: 'b', d: 'Dönem setinde 2 eşya sayılır.' },
  moda: { name: 'Moda Parça', icon: '📈', good: 'b', d: 'Çarşıda bozdururken %30 fazla eder.' }
};
const CL_IDS = Object.keys(CL);
const CARDS = {
  buyutec: { name: 'Büyüteç', icon: '🔍', cost: 20, d: 'Açık artırmada kullan: tezgâhtaki eşyanın gerçek değerini yalnız sen görürsün.' },
  ekspertiz: { name: 'Ekspertiz', icon: '🧐', cost: 15, d: 'Açık artırmada kullan: eşyanın gerçek maddelerinden biri herkese açıklanır.' },
  dondur: { name: 'Dondur', icon: '🧊', cost: 25, d: 'Açık artırmada kullan: seçtiğin oyuncu bu artırmada teklif veremez.' },
  sigorta: { name: 'Sigorta', icon: '🛡️', cost: 20, d: 'Elinde durur: pahalıya aldığın bir eşyada zararının yarısı geri ödenir.' }
};
const CARD_IDS = Object.keys(CARDS);
const SAYS = {
  s: ['Bu parça müzelik!', 'Dedemden yadigâr…', 'Kaçırırsan pişman olursun!', 'Son fiyat değil bu!', 'Belgesi bende, yemin ederim.', 'Bu fiyata hediye!'],
  b: ['Sahte bu!', 'Çok pahalı!', 'Bırak, almam.', 'Mühür şüpheli…', 'Benimdir o!', 'Bir tur daha!']
};
const T = { deal: 7000, pick: 30000, auction: 15000, ext: 5000, reveal: 7500, market: 35000 };
const START_GOLD = 120, MAX_CARDS = 3, SET_BONUS = 50;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const optNum = (v, ok, d) => { const n = parseInt(v, 10); return ok.includes(n) ? n : d; };
const r5 = v => Math.round(v / 5) * 5;
const has = (it, c) => it.cl.includes(c);
function fv(it) {   // gerçek değer (maddeler işlenmiş)
  if (has(it, 'sahte')) return Math.max(5, r5(it.base * .3));
  return Math.max(5, it.base + (has(it, 'tarihi') ? 30 : 0) - (has(it, 'kirik') ? 25 : 0));
}
const setW = it => (has(it, 'nadir') ? 2 : 1);

/* ------------------------------------------------------------------ kurallar (yöneten cihaz) */
const pname = (st, i) => (st.players[i] ? st.players[i].name : '?');
function setPhase(st, ph, ms, ctx) { st.phase = ph; st.endsAt = Date.now() + ms; st.dur = ms; arm(st, ctx); }
function arm(st, ctx) {
  const id = ++st.pid, wait = Math.max(50, st.endsAt - Date.now());
  ctx.later(wait, () => { if (st.pid === id) timeUp(st, ctx); });
  if (st.phase === 'auction') botLoop(st, ctx, id);
}
function timeUp(st, ctx) {
  if (st.phase === 'deal') startPick(st, ctx);
  else if (st.phase === 'pick') autoPick(st, st.seller, ctx);
  else if (st.phase === 'auction') hammer(st, ctx);
  else if (st.phase === 'reveal') afterReveal(st, ctx);
  else if (st.phase === 'market') endMarket(st, ctx);
}
function makeItem(st, era) {
  const [name, icon] = pick(ITEMS[era]);
  const base = r5(20 + Math.pow(Math.random(), 1.35) * 125);
  const cl = [];
  while (cl.length < 2) { const c = pick(CL_IDS); if (!cl.includes(c) && !(c === 'sahte' && cl.includes('tarihi')) && !(c === 'tarihi' && cl.includes('sahte'))) cl.push(c); }
  return { id: st.uid++, era, name, icon, base, cl };
}
function deal(st) {
  const n = st.players.length;
  st.stock = st.players.map(() => []);
  for (let i = 0; i < n; i++) for (let k = 0; k < st.tours; k++) st.stock[i].push(makeItem(st, pick(ERA_IDS)));
  // aynı isim aynı oyuncuda iki kez olmasın
  st.stock.forEach(s => s.forEach((it, k) => { if (s.findIndex(o => o.name === it.name) !== k) { const alt = ITEMS[it.era].filter(x => !s.some(o => o.name === x[0])); if (alt.length) { const a = pick(alt); it.name = a[0]; it.icon = a[1]; } } }));
}
function startPick(st, ctx) {
  st.cur = null; st.bids = []; st.top = -1; st.price = 0; st.frozen = []; st.peek = []; st.exp = []; st.shill = false; st.res = null;
  setPhase(st, 'pick', T.pick, ctx);
  ctx.emit({ t: 'pick', pi: st.seller }, `🛒 Tur ${st.tour}/${st.tours} · Satıcı: ${pname(st, st.seller)} — tezgâha ne koyacak?`, 'gold');
  ctx.sync();
}
function placeItem(st, pi, a, ctx) {
  if (st.phase !== 'pick' || pi !== st.seller) return;
  const it = st.stock[pi].find(x => x.id === +a.id); if (!it) return;
  const claim = clamp(r5(+a.claim || fv(it)), 5, 300);
  const cc = Array.isArray(a.cc) ? [...new Set(a.cc.filter(c => CL[c]))].slice(0, 2) : [];
  st.stock[pi] = st.stock[pi].filter(x => x !== it);
  st.cur = { it, claim, cc, seller: pi };
  st.bids = []; st.top = -1; st.price = 0;
  setPhase(st, 'auction', T.auction, ctx);
  ctx.emit({ t: 'auction', pi }, `🔨 ${pname(st, pi)} tezgâha ${it.icon} ${it.name} koydu: “Değeri ${claim} altın!” Açık artırma başladı.`, 'gold');
  ctx.sync();
}
function autoPick(st, pi, ctx) {
  const s = st.stock[pi]; if (!s.length) { nextSeller(st, ctx); return; }
  const it = s.slice().sort((a, b) => fv(a) - fv(b))[Math.floor(s.length / 2)];
  const good = it.cl.filter(c => CL[c].good === 'b');
  placeItem(st, pi, { id: it.id, claim: fv(it), cc: good }, ctx);
}
function minBid(st) { return st.top < 0 ? 10 : st.price + 5; }
function bid(st, pi, inc, ctx) {
  if (st.phase !== 'auction' || !st.cur || pi === st.top || st.frozen.includes(pi)) return false;
  inc = [5, 10, 25].includes(inc) ? inc : 5;
  const price = st.top < 0 ? Math.max(10, inc === 5 ? 10 : inc) : st.price + inc;
  const isSeller = pi === st.cur.seller;
  if (isSeller && st.shill) return false;   // satıcı yalnız bir kez şişirebilir
  if (!isSeller && st.gold[pi] < price) return false;
  if (isSeller && st.gold[pi] < Math.round(price * .15)) return false;
  if (isSeller) st.shill = true;
  st.price = price; st.top = pi; st.bids.push({ pi, p: price });
  const now = Date.now();
  if (st.endsAt - now < T.ext) { st.endsAt = now + T.ext; st.dur = T.ext; arm(st, ctx); }
  ctx.emit({ t: 'bid', pi, p: price }, null);
  ctx.sync();
  return true;
}
function useCard(st, pi, a, ctx) {
  const k = a.k; if (!CARDS[k] || k === 'sigorta' || st.phase !== 'auction' || !st.cur) return;
  const ci = st.cards[pi].indexOf(k); if (ci < 0) return;
  if (k === 'buyutec') { if (pi === st.cur.seller || st.peek.includes(pi)) return; st.peek.push(pi); }
  else if (k === 'ekspertiz') {
    const left = st.cur.it.cl.filter(c => !st.exp.includes(c)); if (!left.length) return;
    st.exp.push(pick(left));
  } else if (k === 'dondur') {
    const t = +a.to; if (!Number.isInteger(t) || t === pi || t < 0 || t >= st.players.length || st.frozen.includes(t) || t === st.cur.seller) return;
    st.frozen.push(t);
  }
  st.cards[pi].splice(ci, 1);
  const msg = k === 'buyutec' ? `🔍 ${pname(st, pi)} Büyüteç’le eşyayı inceledi…`
    : k === 'ekspertiz' ? `🧐 Ekspertiz raporu: eşyada ${CL[st.exp[st.exp.length - 1]].icon} ${CL[st.exp[st.exp.length - 1]].name} var!`
      : `🧊 ${pname(st, pi)}, ${pname(st, +a.to)} oyuncusunu dondurdu: bu artırmada teklif veremez!`;
  ctx.emit({ t: 'card', pi, k, to: +a.to }, msg, 'gold');
  ctx.sync();
}
function say(st, pi, a, ctx) {
  const now = Date.now();
  if ((st.sayT[pi] || 0) > now - 1500) return;
  const role = st.cur && st.cur.seller === pi ? 's' : 'b';
  const txt = SAYS[role][+a.k]; if (!txt) return;
  st.sayT[pi] = now;
  st.bubble[pi] = { txt, at: now };
  ctx.emit({ t: 'say', pi, txt }, `💬 ${pname(st, pi)}: “${txt}”`);
  ctx.sync();
}
function loseCard(st, b) {
  if (st.cards[b].length) { const k = st.cards[b].splice(Math.floor(Math.random() * st.cards[b].length), 1)[0]; return `${CARDS[k].icon} ${CARDS[k].name} kartını kaybetti`; }
  st.gold[b] -= 15; return '15 altın lanet cezası ödedi';
}
function hammer(st, ctx) {
  if (st.phase !== 'auction') return;
  const c = st.cur, it = c.it, s = c.seller, b = st.top, P = st.price, v = fv(it);
  const r = { seller: s, buyer: b, price: P, value: v, notes: [], d: st.players.map(() => 0), shill: false };
  const g0 = st.gold.slice();
  if (b < 0) {
    st.coll[s].push(it); r.notes.push('Teklif gelmedi — eşya satıcının koleksiyonuna geçti.');
  } else if (b === s) {
    const fee = Math.round(P * .15); st.gold[s] -= fee; st.coll[s].push(it); r.shill = true;
    r.notes.push(`Satıcı kendi fiyatını şişirdi ve tokmak ona kaldı! Simsara ${fee} altın ödedi, eşya elinde kaldı.`);
  } else {
    st.gold[b] -= P; st.gold[s] += P; st.coll[b].push(it);
    if (has(it, 'altin')) { const x = Math.round(P * .15); st.gold[s] += x; r.notes.push(`🥇 Altın Madde: satıcıya +${x} bonus.`); }
    if (has(it, 'komisyon')) { const x = Math.round(P * .15); st.gold[s] -= x; r.notes.push(`🤝 Simsar Payı: satıcı ${x} altın ödedi.`); }
    if (has(it, 'vergi')) { st.gold[b] -= 15; r.notes.push('🧾 Gümrük Vergisi: alıcı 15 altın ödedi.'); }
    if (has(it, 'cep')) { st.gold[b] += 20; r.notes.push('💰 Gizli Bölme: alıcı içinden 20 altın buldu!'); }
    if (has(it, 'lanet')) r.notes.push(`💀 Lanetli Madde: alıcı ${loseCard(st, b)}.`);
    if (v < P) {
      const si = st.cards[b].indexOf('sigorta');
      if (si >= 0) { const x = Math.round((P - v) / 2); st.gold[b] += x; st.cards[b].splice(si, 1); r.notes.push(`🛡️ Sigorta devrede: alıcıya ${x} altın geri ödendi.`); }
    }
    st.trust[s] = st.trust[s] * .5 + clamp(v / Math.max(5, c.claim), .2, 1.4) * .5;
  }
  st.gold = st.gold.map(g => Math.max(0, g));
  r.d = st.gold.map((g, i) => g - g0[i]);
  r.lied = c.claim > v * 1.25 || c.cc.some(x => !it.cl.includes(x));
  st.res = r;
  const head = b < 0 ? `🔕 ${it.icon} ${it.name} satılamadı.` : b === s ? `🎭 ${pname(st, s)} kendi malını ${P} altına geri aldı!` : `🔨 SATILDI! ${it.icon} ${it.name} → ${pname(st, b)} (${P} altın).`;
  ctx.emit({ t: 'hammer', b, s, p: P, v }, `${head} Gerçek değer: ${v} altın. Maddeler: ${it.cl.map(x => CL[x].icon + ' ' + CL[x].name).join(', ')}.`, 'gold');
  st.history.push({ s, b, p: P, v, name: it.name, icon: it.icon, claim: c.claim });
  setPhase(st, 'reveal', T.reveal, ctx);
  ctx.sync();
}
function afterReveal(st, ctx) { nextSeller(st, ctx); }
function nextSeller(st, ctx) {
  st.cur = null; st.res = null;
  st.done.push(st.seller);
  const n = st.players.length;
  for (let k = 1; k <= n; k++) {
    const c = (st.seller + k) % n;
    if (!st.done.includes(c) && st.stock[c].length) { st.seller = c; startPick(st, ctx); return; }
  }
  startMarket(st, ctx);
}
function startMarket(st, ctx) {
  const e = shuffle(ERA_IDS.slice());
  st.news = { up: e[0], down: e[1] };
  st.ready = {};
  setPhase(st, 'market', T.market, ctx);
  ctx.emit({ t: 'market' }, `🏪 Çarşı açıldı! Haber: ${ERAS[e[0]].icon} ${ERAS[e[0]].name} eşyaları %30 değerlendi, ${ERAS[e[1]].icon} ${ERAS[e[1]].name} %30 düştü.`, 'gold');
  st.players.forEach((p, i) => { if (p.isBot) ctx.later(800 + Math.random() * 2500, () => { if (st.phase === 'market' && !st.ready[i]) botMarket(st, i, ctx); }); });
  ctx.sync();
}
function sellPrice(st, it) {
  let m = 1;
  if (st.news && st.news.up === it.era) m += .3;
  if (st.news && st.news.down === it.era) m -= .3;
  if (has(it, 'moda')) m += .3;
  return Math.max(5, Math.round(fv(it) * m));
}
function sellItem(st, pi, id, ctx) {
  if (st.phase !== 'market' || st.ready[pi]) return;
  const k = st.coll[pi].findIndex(x => x.id === +id); if (k < 0) return;
  const it = st.coll[pi][k], p = sellPrice(st, it);
  st.coll[pi].splice(k, 1); st.gold[pi] += p;
  ctx.emit({ t: 'sold', pi, p }, `💱 ${pname(st, pi)} ${it.icon} ${it.name} eşyasını ${p} altına bozdurdu.`);
  ctx.sync();
}
function buyCard(st, pi, k, ctx) {
  if (st.phase !== 'market' || st.ready[pi] || !CARDS[k] || st.cards[pi].length >= MAX_CARDS || st.gold[pi] < CARDS[k].cost) return;
  st.gold[pi] -= CARDS[k].cost; st.cards[pi].push(k);
  ctx.emit({ t: 'buy', pi, k }, `🃏 ${pname(st, pi)} bir kart aldı.`);
  ctx.sync();
}
function setReady(st, pi, ctx) {
  if (st.phase !== 'market' || st.ready[pi]) return;
  st.ready[pi] = true;
  ctx.emit({ t: 'ready', pi }, null);
  const all = st.players.every((p, i) => st.ready[i] || (!p.isBot && st.online[i] === false));
  if (all) endMarket(st, ctx); else ctx.sync();
}
function endMarket(st, ctx) {
  if (st.phase !== 'market') return;
  st.news = null;
  if (st.tour >= st.tours || st.stock.every(s => !s.length)) { finish(st, ctx); return; }
  st.tour++; st.done = [];
  st.seller = (st.firstSeller + st.tour - 1) % st.players.length;
  if (!st.stock[st.seller].length) { st.done = []; const c = st.players.findIndex((_, i) => st.stock[i].length); st.seller = c < 0 ? 0 : c; }
  startPick(st, ctx);
}
function collScore(coll) {
  const by = {}; coll.forEach(it => { (by[it.era] = by[it.era] || []).push(it); });
  let total = 0, bonus = 0; const parts = [];
  Object.keys(by).forEach(e => {
    const list = by[e], cnt = list.reduce((s, it) => s + setW(it), 0), sum = list.reduce((s, it) => s + fv(it), 0);
    let val = cnt >= 2 ? sum : Math.round(sum * .6);
    if (cnt >= 3) { bonus += SET_BONUS; }
    total += val; parts.push({ era: e, cnt, val, set: cnt >= 3 });
  });
  return { total, bonus, parts };
}
function finish(st, ctx) {
  st.phase = 'over'; st.pid++;
  st.final = st.players.map((_, i) => { const c = collScore(st.coll[i]); return { gold: st.gold[i], items: c.total, bonus: c.bonus, total: st.gold[i] + c.total + c.bonus, parts: c.parts }; });
  const ranking = st.final.map((f, i) => ({ pi: i, score: f.total, label: `${f.total} altın` })).sort((a, b) => b.score - a.score);
  ctx.emit({ t: 'over' }, `🏁 Çarşı kapandı! En zengin tüccar: ${pname(st, ranking[0].pi)} (${ranking[0].score} altın)`, 'gold');
  ctx.sync();
  ctx.end({ title: `${pname(st, ranking[0].pi)} çarşının en kurnaz tüccarı!`, ranking, note: 'Puan = altın + koleksiyon. Tek kalan dönem eşyası %60 sayılır; aynı dönemden 2+ eşya tam değer, 3+ eşya +50 set bonusu.' });
}

/* ---- bilgisayar ---- */
function botEstimate(st, pi) {
  const c = st.cur, it = c.it;
  if (st.peek.includes(pi)) return fv(it);
  const t = st.trust[c.seller];
  let est = 62 * .45 + c.claim * clamp(t, .3, 1.1) * .55;
  st.exp.forEach(x => { if (x === 'sahte') est *= .35; if (x === 'tarihi') est += 25; if (x === 'kirik') est -= 20; if (x === 'cep') est += 15; if (x === 'vergi' || x === 'lanet') est -= 12; });
  const same = st.coll[pi].filter(o => o.era === it.era).length;
  if (same >= 1) est *= 1.12 + (same >= 2 ? .12 : 0);
  return Math.max(5, est * st.bot[pi].aggr);
}
function botLoop(st, ctx, id) {
  ctx.later(650 + Math.random() * 500, () => {
    if (st.pid !== id || st.phase !== 'auction') return;
    const left = st.endsAt - Date.now(), c = st.cur;
    const bots = shuffle(st.players.map((p, i) => i).filter(i => st.players[i].isBot));
    for (const i of bots) {
      if (i === st.top || st.frozen.includes(i)) continue;
      if (i === c.seller) {
        // şişirme: fiyat iddianın çok altındaysa ve süre azsa, nadiren
        if (!st.shill && st.top >= 0 && left < 3200 && st.price < c.claim * .45 && st.price + 10 < fv(c.it) * .7 && Math.random() < .3) { if (bid(st, i, 10, ctx)) break; }
        continue;
      }
      // kart kullan
      if (st.cards[i].includes('buyutec') && !st.peek.includes(i) && st.price > 25 && Math.random() < .25) { useCard(st, i, { k: 'buyutec' }, ctx); break; }
      if (st.cards[i].includes('ekspertiz') && st.exp.length < 2 && Math.random() < .15) { useCard(st, i, { k: 'ekspertiz' }, ctx); break; }
      if (st.cards[i].includes('dondur') && st.top >= 0 && st.top !== c.seller && st.top !== i && Math.random() < .12) { useCard(st, i, { k: 'dondur', to: st.top }, ctx); break; }
      const est = botEstimate(st, i), next = st.top < 0 ? 10 : st.price + 5;
      if (next > est || next > st.gold[i] * .85) continue;
      const room = est - next, urg = left < 2500 ? .7 : .32;
      if (Math.random() < urg) {
        const inc = room > 40 && Math.random() < .4 ? 25 : room > 15 && Math.random() < .5 ? 10 : 5;
        if (bid(st, i, st.top < 0 ? 5 : inc, ctx)) break;
      }
    }
    if (st.pid === id && st.phase === 'auction') botLoop(st, ctx, id);
  });
}
function botMarket(st, i, ctx) {
  const by = {}; st.coll[i].forEach(it => { by[it.era] = (by[it.era] || 0) + setW(it); });
  const lastTour = st.tour >= st.tours;
  st.coll[i].slice().forEach(it => {
    const keep = by[it.era] >= 2 || (!lastTour && st.stock.some(s => s.some(o => o.era === it.era)) && Math.random() < .35);
    const p = sellPrice(st, it);
    if (!keep || p > fv(it) * 1.25 || (lastTour && by[it.era] < 2)) sellItem(st, i, it.id, ctx);
  });
  if (!lastTour) {
    let tries = 2;
    while (tries-- > 0 && st.gold[i] > 90 && st.cards[i].length < MAX_CARDS && Math.random() < .6) buyCard(st, i, pick(CARD_IDS), ctx);
  }
  setReady(st, i, ctx);
}
function botPick(st, pi, ctx) {
  const s = st.stock[pi]; if (!s.length) return;
  const it = s.slice().sort((a, b) => fv(a) - fv(b))[Math.random() < .5 ? 0 : s.length - 1];
  const v = fv(it), bluff = st.bot[pi].bluff;
  const claim = r5(Math.max(v, 40) * (1 + Math.random() * bluff));
  const good = it.cl.filter(c => CL[c].good === 'b');
  const fake = Math.random() < bluff ? [pick(['tarihi', 'cep', 'nadir', 'moda'])] : [];
  placeItem(st, pi, { id: it.id, claim, cc: [...new Set(good.concat(fake))].slice(0, 2) }, ctx);
}

/* ------------------------------------------------------------------ arayüz */
let root = null, ui = null, V = null, hudT = null, lastKey = '', sel = null, claim = 60, ccSel = [], freezeOpen = false;
const q = s => root && root.querySelector(s);
const ME = () => (ui ? ui.me : -1);
const nowH = () => (ui && ui.hostNow ? ui.hostNow() : Date.now());
const eraTag = e => `<span class="kc-era" style="--ec:${ERAS[e].col}">${ERAS[e].icon} ${ERAS[e].name}</span>`;
const clChip = (c, cls) => `<span class="kc-cl ${CL[c].good === 'b' ? 'gb' : 'gs'} ${cls || ''}" title="${esc(CL[c].d)}">${CL[c].icon} ${esc(CL[c].name)}</span>`;
const gold = n => `<b class="kc-gold">${n}</b>`;

function itemCard(it, opts) {
  opts = opts || {};
  return `<div class="kc-item ${opts.cls || ''}" ${opts.data || ''} style="--ec:${ERAS[it.era].col}">
    <span class="kc-ico">${it.icon}</span>
    <div class="kc-it-b"><b>${esc(it.name)}</b>${eraTag(it.era)}
      ${it.cl ? `<div class="kc-cls">${it.cl.map(c => clChip(c)).join('')}</div>` : ''}</div>
    ${it.v != null ? `<span class="kc-val"><small>${opts.vLabel || 'Değer'}</small>${gold(opts.price != null ? opts.price : it.v)}</span>` : ''}
    ${opts.btn || ''}
  </div>`;
}
function chips(v) {
  const now = nowH();
  return v.players.map((p, i) => {
    const seller = v.cur && v.cur.seller === i, top = v.phase === 'auction' && v.top === i, fr = v.frozen && v.frozen.includes(i);
    const tag = seller ? '<span class="kc-tag s">🧑‍💼 Satıcı</span>' : top ? '<span class="kc-tag t">🔨 En yüksek</span>' : fr ? '<span class="kc-tag f">🧊</span>' : v.phase === 'market' && v.ready.includes(i) ? '<span class="kc-tag ok">✓</span>' : '';
    const bub = p.bubble && now - p.bubble.at < 2800 ? `<span class="kc-bub">${esc(p.bubble.txt)}</span>` : '';
    const d = v.phase === 'reveal' && v.res && v.res.d[i] ? `<i class="kc-d ${v.res.d[i] > 0 ? 'up' : 'dn'}">${v.res.d[i] > 0 ? '+' : ''}${v.res.d[i]}</i>` : '';
    return `<div class="g-chip kc-chip ${seller ? 'active' : ''} ${i === ME() ? 'me' : ''} ${p.online ? '' : 'off'}" style="--pc:${p.color}">${bub}<span class="av" style="--pc:${p.color}">${initial(p.name)}</span><b>${esc(p.name)}${i === ME() ? '<small> · sen</small>' : ''}</b>${tag}<span class="g-num">💰${p.gold}${d}</span><span class="kc-mini">🏺${p.nColl} 🃏${p.nCards}</span></div>`;
  }).join('');
}
function statusLine(v) {
  const me = ME(), nm = i => `<b style="color:${v.players[i].color}">${esc(v.players[i].name)}</b>`;
  if (v.phase === 'deal') return '<span class="g-turn">🤫 Tezgâhına bak: malların ve gizli maddeleri yalnız sende…</span>';
  if (v.phase === 'pick') return v.seller === me ? '<span class="g-turn mine">🧑‍💼 Sıra sende! Bir eşya seç, değerini istediğin gibi söyle (blöf serbest!)</span>' : `<span class="g-turn">🧑‍💼 ${nm(v.seller)} tezgâhı hazırlıyor…</span>`;
  if (v.phase === 'auction') {
    if (v.cur.seller === me) return '<span class="g-turn mine">🗣️ Malını öv, fiyatı yükselt! İstersen bir kez sahte teklifle şişirebilirsin.</span>';
    return `<span class="g-turn ${v.top === me ? '' : 'mine'}">🔨 Açık artırma! ${v.top >= 0 ? `En yüksek: ${nm(v.top)} · ${v.price} altın` : 'Henüz teklif yok'}</span>`;
  }
  if (v.phase === 'reveal') return '<span class="g-turn win">🔎 Gerçek ortaya çıktı!</span>';
  if (v.phase === 'market') return v.ready.includes(me) ? '<span class="g-turn">✓ Hazırsın. Diğer tüccarlar bekleniyor…</span>' : '<span class="g-turn mine">🏪 Çarşı: eşya boz, kart al, sonra “Hazırım”</span>';
  return '<span class="g-turn win">🏁 Çarşı kapandı!</span>';
}
function hammerTxt(left) { return left > 5 ? '' : left > 3.4 ? 'BİR…' : left > 1.7 ? 'İKİ…' : 'ÜÇ…'; }
function stageHtml(v) {
  const me = ME();
  if (v.phase === 'deal') {
    const mine = v.myStock || [];
    return `<div class="kc-panel"><h3 class="kc-h">Senin tezgâhın (${mine.length} mal)</h3><div class="kc-list">${mine.map(it => itemCard(it)).join('') || '<p class="kc-tip">İzliyorsun.</p>'}</div>
      <p class="kc-tip">Her turda bu mallardan birini açık artırmaya çıkaracaksın. Gerçek değeri ve maddeleri yalnız sen bilirsin — söylediğin değer yalan olabilir!</p></div>`;
  }
  if (v.phase === 'pick') {
    if (v.seller !== me) return `<div class="kc-panel kc-wait"><span class="kc-big">🧑‍💼</span><p><b>${esc(v.players[v.seller].name)}</b> hangi malı satacağını seçiyor.</p>${myCollHtml(v)}</div>`;
    const mine = v.myStock || [];
    if (sel == null || !mine.some(x => x.id === sel)) { sel = mine.length ? mine[0].id : null; const it = mine.find(x => x.id === sel); if (it) { claim = it.v; ccSel = it.cl.filter(c => CL[c].good === 'b'); } }
    return `<div class="kc-panel"><h3 class="kc-h">1 · Tezgâha koyacağın malı seç</h3>
      <div class="kc-list">${mine.map(it => itemCard(it, { cls: 'pickable ' + (it.id === sel ? 'on' : ''), data: `data-sel="${it.id}"` })).join('')}</div>
      <h3 class="kc-h">2 · Alıcılara ne diyeceksin?</h3>
      <label class="kc-claim"><span>“Bu malın değeri <b class="kc-cv">${claim}</b> altın!”</span><input type="range" min="10" max="250" step="5" value="${claim}" data-claim aria-label="Söylenen değer"></label>
      <p class="kc-tip">Gösterilecek maddeler (en fazla 2, yalan olabilir):</p>
      <div class="kc-ccs">${CL_IDS.map(c => `<button type="button" class="kc-cc ${ccSel.includes(c) ? 'on' : ''} ${CL[c].good === 'b' ? 'gb' : 'gs'}" data-cc="${c}">${CL[c].icon} ${esc(CL[c].name)}</button>`).join('')}</div>
      <button type="button" class="btn btn-spin kc-go" data-place>🔨 Tezgâha koy, artırma başlasın</button></div>`;
  }
  if (v.phase === 'auction' || v.phase === 'reveal') {
    const c = v.cur, it = c.it, seller = c.seller === me, left = Math.max(0, (v.endsAt - nowH()) / 1000);
    const known = it.cl || null, val = it.v;
    const rv = v.phase === 'reveal';
    let h = `<div class="kc-tezgah ${rv ? 'rev' : ''}" style="--ec:${ERAS[it.era].col}">
      <div class="kc-cloth"></div>
      <span class="kc-ico big">${it.icon}</span>
      <div class="kc-tz-b"><b class="kc-name">${esc(it.name)}</b>${eraTag(it.era)}
        <p class="kc-say">🗣️ ${esc(v.players[c.seller].name)}: “Değeri <b>${c.claim}</b> altın!”</p>
        ${c.cc.length ? `<div class="kc-cls"><small>İddia edilen:</small>${c.cc.map(x => clChip(x, rv && known && !known.includes(x) ? 'lie' : '')).join('')}</div>` : '<div class="kc-cls"><small>Madde iddiası yok</small></div>'}
        ${v.exp.length ? `<div class="kc-cls"><small>🧐 Ekspertiz:</small>${v.exp.map(x => clChip(x, 'exp')).join('')}</div>` : ''}
        ${val != null ? `<div class="kc-secret"><small>${rv ? 'GERÇEK DEĞER' : seller ? 'Gerçek değer (yalnız sen görüyorsun)' : '🔍 Büyüteç: gerçek değer'}</small><b>${val} altın</b>
          ${known ? `<div class="kc-cls">${known.map(x => clChip(x, 'real')).join('')}</div>` : ''}</div>` : ''}
      </div>
      <div class="kc-price"><small>${rv ? (v.res.buyer < 0 ? 'Satılmadı' : 'Satış') : v.top >= 0 ? 'En yüksek teklif' : 'Açılış'}</small><b>${rv ? (v.res.buyer < 0 ? '—' : v.res.price) : v.top >= 0 ? v.price : 10}</b>
        <span>${!rv && v.top >= 0 ? esc(v.players[v.top].name) : rv && v.res.buyer >= 0 ? esc(v.players[v.res.buyer].name) : ''}</span>
        ${!rv ? `<em class="kc-ham">${hammerTxt(left)}</em>` : ''}</div>
    </div>`;
    if (rv) {
      const r = v.res, pr = r.buyer >= 0 && r.buyer !== r.seller ? r.value - r.price : null;
      h += `<div class="kc-panel kc-res"><p class="kc-verdict ${pr == null ? '' : pr >= 0 ? 'good' : 'bad'}">${pr == null ? (r.shill ? '🎭 Şişirme geri tepti!' : '🔕 Alıcı çıkmadı') : pr >= 0 ? `💎 Kelepir! Alıcı ${pr} altın kârda` : `🤡 Kazık! Alıcı ${-pr} altın zararda`}${r.lied ? ' · <span class="kc-liar">Satıcı blöf yaptı!</span>' : ''}</p>
        ${r.notes.map(n => `<p class="kc-tip">${esc(n)}</p>`).join('')}
        <div class="kc-allcl">${known.map(x => `<p>${CL[x].icon} <b>${esc(CL[x].name)}</b> — ${esc(CL[x].d)}</p>`).join('')}</div></div>`;
      return h;
    }
    // kontroller
    const frozen = v.frozen.includes(me), iTop = v.top === me, g = me >= 0 ? v.players[me].gold : 0;
    const nb = inc => (v.top < 0 ? Math.max(10, inc === 5 ? 10 : inc) : v.price + inc);
    if (me >= 0) {
      if (seller) {
        h += `<div class="kc-ctl"><div class="kc-bids">${v.shill ? '<p class="kc-tip">Şişirme hakkını kullandın.</p>' : `<button type="button" class="kc-bid shill" data-bid="10" ${v.top < 0 || iTop ? 'disabled' : ''}>🎭 Sahte teklif (+10)<small>Tokmak sana kalırsa %15 öder, mal sende kalır</small></button>`}</div></div>`;
      } else {
        h += `<div class="kc-ctl"><div class="kc-bids">${[5, 10, 25].map(inc => `<button type="button" class="kc-bid" data-bid="${inc}" ${frozen || iTop || g < nb(inc) ? 'disabled' : ''}>+${inc}<small>${nb(inc)} altın</small></button>`).join('')}</div>
          ${frozen ? '<p class="kc-tip bad">🧊 Donduruldun: bu artırmada teklif veremezsin.</p>' : iTop ? '<p class="kc-tip">Şu an en yüksek teklif senin. Tokmak inene kadar bekle…</p>' : ''}</div>`;
      }
      const usable = v.myCards.filter(k => k !== 'sigorta');
      if (usable.length && !seller) {
        h += `<div class="kc-cards">${usable.map((k, j) => `<button type="button" class="kc-card" data-use="${k}" ${k === 'buyutec' && val != null ? 'disabled' : ''}>${CARDS[k].icon} ${CARDS[k].name}</button>`).join('')}</div>`;
        if (freezeOpen) h += `<div class="kc-freeze"><small>Kimi donduracaksın?</small>${v.players.map((p, i) => i === me || i === c.seller || v.frozen.includes(i) ? '' : `<button type="button" data-freeze="${i}" style="--pc:${p.color}">${esc(p.name)}</button>`).join('')}</div>`;
      }
      const role = seller ? 's' : 'b';
      h += `<div class="kc-says">${SAYS[role].map((t, k) => `<button type="button" data-say="${k}">${esc(t)}</button>`).join('')}</div>`;
    }
    return h;
  }
  if (v.phase === 'market') {
    const me2 = me >= 0, rd = v.ready.includes(me);
    const n = v.news;
    let h = `<div class="kc-news"><b>📰 Çarşı haberi</b><span class="up">${ERAS[n.up].icon} ${ERAS[n.up].name} ▲ %30</span><span class="dn">${ERAS[n.down].icon} ${ERAS[n.down].name} ▼ %30</span></div>`;
    if (!me2) return h + '<p class="kc-tip">Tüccarlar alışverişte…</p>';
    const coll = v.myColl || [];
    h += `<div class="kc-panel"><h3 class="kc-h">Koleksiyonun · bozdur ya da sakla</h3>
      <div class="kc-list">${coll.map(it => itemCard(it, { vLabel: 'Bozdur', price: it.sp, btn: rd ? '' : `<button type="button" class="kc-sell" data-sell="${it.id}">💱 ${it.sp}</button>` })).join('') || '<p class="kc-tip">Koleksiyonun boş.</p>'}</div>
      <p class="kc-tip">Oyun sonunda elde kalan: aynı dönemden <b>2+</b> eşya tam değer, <b>3+</b> eşya <b>+${SET_BONUS} set bonusu</b>; dönemde tek kalan eşya yalnız %60 sayılır.</p></div>`;
    if (v.tour < v.tours) {
      h += `<div class="kc-panel"><h3 class="kc-h">Hile kartları (en fazla ${MAX_CARDS})</h3><div class="kc-shop">${CARD_IDS.map(k => `<button type="button" class="kc-buy" data-buy="${k}" ${rd || v.myCards.length >= MAX_CARDS || v.players[me].gold < CARDS[k].cost ? 'disabled' : ''}><span>${CARDS[k].icon}</span><b>${CARDS[k].name}</b><small>${esc(CARDS[k].d)}</small><i>${CARDS[k].cost} altın</i></button>`).join('')}</div>
        ${v.myCards.length ? `<p class="kc-tip">Elindeki kartlar: ${v.myCards.map(k => CARDS[k].icon + ' ' + CARDS[k].name).join(', ')}</p>` : ''}</div>`;
    } else h += '<p class="kc-tip">Son tur bitti — kart almanın anlamı yok. Setini düşün ve hazır ol!</p>';
    h += `<button type="button" class="btn btn-spin kc-go" data-ready ${rd ? 'disabled' : ''}>${rd ? '✓ Hazırsın' : '✅ Hazırım'}</button>`;
    return h;
  }
  if (v.phase === 'over' && v.final) {
    const rows = v.players.map((p, i) => ({ p, i, f: v.final[i] })).sort((a, b) => b.f.total - a.f.total);
    return `<div class="kc-panel"><h3 class="kc-h">🏁 Hesap kitap</h3><table class="kc-tbl"><tr><th></th><th>Altın</th><th>Koleksiyon</th><th>Set</th><th>Toplam</th></tr>
      ${rows.map(({ p, i, f }, r) => `<tr class="${r === 0 ? 'win' : ''}"><td><span class="av" style="--pc:${p.color}">${initial(p.name)}</span> ${esc(p.name)}</td><td>${f.gold}</td><td>${f.items}</td><td>${f.bonus ? '+' + f.bonus : '—'}</td><td><b>${f.total}</b></td></tr>`).join('')}</table></div>`;
  }
  return '';
}
function myCollHtml(v) {
  const coll = v.myColl || []; if (!coll.length) return '';
  return `<p class="kc-tip">Koleksiyonun: ${coll.map(it => `${it.icon} ${esc(it.name)} (${it.v})`).join(' · ')}</p>`;
}
function timerTick() {
  if (!V || !root) return;
  const left = Math.max(0, (V.endsAt - nowH()) / 1000), tb = q('.kc-timer'); if (!tb) return;
  const show = ['deal', 'pick', 'auction', 'reveal', 'market'].includes(V.phase);
  tb.hidden = !show;
  if (show) {
    tb.querySelector('b').textContent = Math.ceil(left);
    tb.querySelector('i').style.width = clamp(left * 1000 / (V.dur || 1) * 100, 0, 100) + '%';
    tb.classList.toggle('low', left < 5 && V.phase === 'auction');
  }
  const hm = q('.kc-ham'); if (hm && V.phase === 'auction') { const t = hammerTxt(left); if (hm.textContent !== t) { hm.textContent = t; if (t) Sound.tick(.35); } }
  const bubs = root.querySelectorAll('.kc-bub'); if (bubs.length) { const nk = JSON.stringify(V.players.map(p => p.bubble && nowH() - p.bubble.at < 2800)); if (nk !== timerTick.k) { timerTick.k = nk; q('.kc-players').innerHTML = chips(V); } }
}
function render(v) {
  V = v;
  if (v.phase !== 'auction') freezeOpen = false;
  q('.kc-players').innerHTML = chips(v);
  q('.kc-status').innerHTML = statusLine(v);
  q('.kc-meta').textContent = `Tur ${v.tour}/${v.tours}${v.phase === 'pick' || v.phase === 'auction' ? ` · ${v.left} satış kaldı` : ''}`;
  const key = JSON.stringify([v.phase, v.tour, v.seller, v.top, v.price, v.frozen, v.exp, v.shill, v.myCards, v.myColl && v.myColl.length, v.myStock && v.myStock.length, v.ready, v.players.map(p => p.gold), v.cur && v.cur.it.v, freezeOpen, v.phase === 'pick' ? [sel, ccSel, claim] : 0]);
  if (key !== lastKey) {
    lastKey = key;
    const st = q('.kc-stage'), y = st.scrollTop;
    st.innerHTML = stageHtml(v); st.scrollTop = y;
  }
  timerTick();
  if (window.KC3D) KC3D.update(v, ME());
}
function onClick(e) {
  if (!V) return;
  const t = e.target.closest('button,[data-sel]'); if (!t) return;
  Sound.init();
  const d = t.dataset;
  if (d.sel) { sel = +d.sel; const it = (V.myStock || []).find(x => x.id === sel); if (it) { claim = it.v; ccSel = it.cl.filter(c => CL[c].good === 'b'); } Sound.tick(.4); render(V); return; }
  if (d.cc) { if (ccSel.includes(d.cc)) ccSel = ccSel.filter(x => x !== d.cc); else if (ccSel.length < 2) ccSel = ccSel.concat([d.cc]); else ccSel = [ccSel[1], d.cc]; Sound.tick(.3); render(V); return; }
  if (d.place != null) { if (sel == null) return; ui.send({ t: 'place', id: sel, claim, cc: ccSel }); Sound.special(); t.disabled = true; return; }
  if (d.bid) { ui.send({ t: 'bid', inc: +d.bid }); Sound.tick(.7); t.disabled = true; return; }
  if (d.use) { if (d.use === 'dondur') { freezeOpen = !freezeOpen; render(V); return; } ui.send({ t: 'card', k: d.use }); Sound.special(); t.disabled = true; return; }
  if (d.freeze) { ui.send({ t: 'card', k: 'dondur', to: +d.freeze }); freezeOpen = false; Sound.special(); return; }
  if (d.say) { ui.send({ t: 'say', k: +d.say }); Sound.tick(.3); return; }
  if (d.sell) { ui.send({ t: 'sell', id: +d.sell }); Sound.good(); t.disabled = true; return; }
  if (d.buy) { ui.send({ t: 'buy', k: d.buy }); Sound.good(); t.disabled = true; return; }
  if (d.ready != null) { ui.send({ t: 'ready' }); t.disabled = true; Sound.tick(.5); }
}
function onInput(e) {
  if (e.target.matches('[data-claim]')) { claim = +e.target.value; const b = q('.kc-cv'); if (b) b.textContent = claim; }
}
function mount(r, api) {
  root = r; ui = api; V = null; lastKey = ''; sel = null; ccSel = []; freezeOpen = false;
  root.innerHTML = `<div class="g-wrap kc">
    <div class="g-players kc-players"></div>
    <div class="g-status kc-status"></div>
    <div class="kc-timer" hidden><span>⏱ <b>0</b></span><div class="kc-tbar"><i></i></div></div>
    <div class="kc-3d"></div>
    <section class="kc-stage"></section>
    <p class="g-sub kc-meta"></p>
  </div>`;
  root.addEventListener('click', onClick); root.addEventListener('input', onInput);
  hudT = setInterval(timerTick, 200);
  if (window.KC3D) {
    const host = q('.kc-3d'), wrap = q('.kc');
    KC3D.mount(host).then(ok => { if (ok && wrap.isConnected) { wrap.classList.add('kc-has3d'); if (V) KC3D.update(V, ME()); } else host.remove(); });
  }
}
function unmount() { clearInterval(hudT); if (window.KC3D) KC3D.unmount(); root = null; ui = null; V = null; }
function onEvent(e) {
  const me = ME();
  if (window.KC3D) KC3D.event(e, me);
  if (e.t === 'pick') { if (e.pi === me) { banner('SATICI SENSİN!', 'pink'); Sound.special(); } else Sound.whoosh(); }
  else if (e.t === 'auction') { banner('AÇIK ARTIRMA!', 'pink'); Sound.whoosh(); }
  else if (e.t === 'bid') { if (e.pi !== me) Sound.tick(.55); }
  else if (e.t === 'card') { Sound.special(); if (e.k === 'dondur' && e.to === me) { flash('bad'); banner('DONDURULDUN!', 'bad'); } }
  else if (e.t === 'hammer') {
    if (e.b < 0) { Sound.bad(); return; }
    banner('SATILDI!', 'gold');
    if (e.b === me) { if (e.v >= e.p) { Sound.solve(); FX.confetti(40); } else { Sound.bankrupt(); flash('bad'); } }
    else if (e.s === me && e.b !== me) { if (e.p > e.v) { Sound.solve(); FX.confetti(40); } else Sound.good(); }
    else Sound.good();
  } else if (e.t === 'market') { banner('ÇARŞI AÇILDI!', 'good'); Sound.whoosh(); }
  else if (e.t === 'over') { Sound.solve(); FX.confetti(80); }
}

CFX.registerGame({
  id: 'kapalicarsi', name: 'Kapalı Çarşı', icon: '🏺', color: '#e8b04a', min: 3, max: 6, hotseat: false, bot: true, localMin: 1,
  tagline: 'Antika sat, blöf yap, kazık atma — kazık yeme!',
  rules: 'Sırayla satıcı olursun: gizemli antikalarından birini tezgâha koyar, değerini istediğin gibi söylersin (yalan serbest). Gerçek değeri ve iki gizli maddeyi yalnız sen bilirsin. Diğerleri canlı açık artırmada teklif verir; tokmak inince gerçek ortaya çıkar ve maddeler (Altın Madde, Lanetli Madde, Sahte Mühür, Gizli Bölme…) işler. Herkes sattıktan sonra Çarşı açılır: eşyaları haberlere göre bozdurur ya da dönem seti için saklarsın, altınla Büyüteç, Ekspertiz, Dondur, Sigorta kartları alırsın. Sonda altın + koleksiyon en yüksek olan kazanır.',
  options: [
    { key: 'tur', label: 'Tur sayısı', def: '3', choices: [{ v: '2', label: '2 tur (kısa)' }, { v: '3', label: '3 tur' }, { v: '4', label: '4 tur (uzun)' }] }
  ],
  setup(players, opts, ctx) {
    opts = opts || {};
    const n = players.length;
    const st = {
      players: players.map(p => ({ name: p.name, color: p.color, isBot: !!p.isBot })),
      online: players.map(() => true), gold: players.map(() => START_GOLD), cards: players.map(() => []), coll: players.map(() => []),
      trust: players.map(() => .8), sayT: players.map(() => 0), bubble: players.map(() => null),
      bot: players.map(() => ({ aggr: .82 + Math.random() * .3, bluff: .25 + Math.random() * .6 })),
      tours: optNum(opts.tur, [2, 3, 4], 3), tour: 1, stock: [], seller: 0, firstSeller: Math.floor(Math.random() * n), done: [],
      cur: null, bids: [], top: -1, price: 0, frozen: [], peek: [], exp: [], shill: false, res: null, news: null, ready: {}, history: [], final: null,
      phase: 'deal', endsAt: 0, dur: 1, pid: 0, uid: 1
    };
    deal(st);
    st.seller = st.firstSeller;
    setPhase(st, 'deal', T.deal, ctx);
    ctx.emit({ t: 'deal' }, '🏺 Kapalı Çarşı açıldı! Herkese gizemli antikalar dağıtıldı.', 'gold');
    return st;
  },
  action(st, pi, a, ctx) {
    if (!a) return;
    if (a.t === 'place') placeItem(st, pi, a, ctx);
    else if (a.t === 'bid') bid(st, pi, +a.inc, ctx);
    else if (a.t === 'card') useCard(st, pi, a, ctx);
    else if (a.t === 'say') say(st, pi, a, ctx);
    else if (a.t === 'sell') sellItem(st, pi, a.id, ctx);
    else if (a.t === 'buy') buyCard(st, pi, a.k, ctx);
    else if (a.t === 'ready') setReady(st, pi, ctx);
  },
  view(st, viewer) {
    const me = Number.isInteger(viewer) && viewer >= 0 && viewer < st.players.length ? viewer : -1;
    const open = st.phase === 'reveal';
    const pub = it => ({ id: it.id, era: it.era, name: it.name, icon: it.icon, v: fv(it), cl: it.cl.slice() });
    let cur = null;
    if (st.cur) {
      const c = st.cur, see = open || me === c.seller, peek = me >= 0 && st.peek.includes(me);
      cur = { seller: c.seller, claim: c.claim, cc: c.cc.slice(), it: { era: c.it.era, name: c.it.name, icon: c.it.icon, v: see || peek ? fv(c.it) : null, cl: see ? c.it.cl.slice() : null } };
    }
    const left = st.players.reduce((s, _, i) => s + (st.done.includes(i) || i === st.seller ? 0 : (st.stock[i].length ? 1 : 0)), 0) + (st.phase === 'pick' || st.phase === 'auction' ? 1 : 0);
    return {
      phase: st.phase, tour: st.tour, tours: st.tours, endsAt: st.endsAt, dur: st.dur, seller: st.seller, left,
      cur, top: st.top, price: st.price, frozen: st.frozen.slice(), exp: st.exp.slice(), shill: st.shill,
      res: open ? st.res : null, news: st.news, ready: Object.keys(st.ready).map(Number),
      myStock: me >= 0 ? st.stock[me].map(pub) : null,
      myColl: me >= 0 ? st.coll[me].map(it => Object.assign(pub(it), { sp: st.phase === 'market' ? sellPrice(st, it) : null })) : null,
      myCards: me >= 0 ? st.cards[me].slice() : [],
      final: st.final,
      players: st.players.map((p, i) => ({ name: p.name, color: p.color, isBot: p.isBot, online: st.online[i] !== false, gold: st.gold[i], nCards: st.cards[i].length, nColl: st.coll[i].length, bubble: st.bubble[i] }))
    };
  },
  turnOf(st) {
    if (st.phase === 'pick') return st.seller;
    return null;
  },
  botDelay: 1800,
  botAct(st, pi, ctx) { if (st.phase === 'pick' && pi === st.seller) botPick(st, pi, ctx); },
  skipTurn(st, pi, ctx) { if (st.phase === 'pick' && pi === st.seller) autoPick(st, pi, ctx); },
  onPresence(st, pi, online, ctx) {
    st.online[pi] = online;
    if (!online && st.phase === 'market' && st.players.every((p, i) => st.ready[i] || (!p.isBot && st.online[i] === false))) endMarket(st, ctx);
  },
  resume(st, ctx) { if (st.phase !== 'over') arm(st, ctx); },
  mount, render, onEvent, unmount
});
})();
