/* =========================================================================
   KAPALI ÇARŞI — 3B sahne (Three.js, vendor/three.min.js ilk açılışta yüklenir)
   Kubbeli bir antikacı dükkânı: ortada yuvarlak ahşap masa, masanın arkasında
   oturan tüccarlar (fes/sarık/kalpak), tezgâhta dönen antika, asılı lambalar,
   raflarda vazolar. Teklifte kürek kalkar, tokmak inince altınlar uçar.
   Dışarıya: window.KC3D = { mount(host), update(view, me), event(e, me), unmount() }
   ========================================================================= */
(() => {
'use strict';
let THREE = null, loading = null;
function ensure() {
  if (window.THREE) { THREE = window.THREE; return Promise.resolve(true); }
  if (loading) return loading;
  loading = new Promise(res => {
    const s = document.createElement('script');
    s.src = 'vendor/three.min.js?v=r160';
    s.onload = () => { THREE = window.THREE || null; res(!!THREE); };
    s.onerror = () => res(false);
    document.head.appendChild(s);
  });
  return loading;
}

let S = null;   // sahne durumu
const isPhone = () => innerWidth < 760 || matchMedia('(pointer: coarse)').matches;

/* ---------------- dokular */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function woodTex(base, dark) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(${dark},${.05 + Math.random() * .12})`; g.lineWidth = 1 + Math.random() * 3;
      const y = Math.random() * h; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .02 + i) * 6 + (Math.random() - .5) * 3);
      g.stroke();
    }
  });
}
function floorTex() {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 128;
      for (let c = -1; c < 3; c++) {
        const x = c * 256 + off, y = r * 64;
        g.fillStyle = `hsl(${24 + Math.random() * 8},${38 + Math.random() * 10}%,${22 + Math.random() * 8}%)`;
        g.fillRect(x + 1, y + 1, 254, 62);
        g.strokeStyle = 'rgba(0,0,0,.08)';
        for (let k = 0; k < 6; k++) { g.beginPath(); const yy = y + 8 + k * 9; g.moveTo(x, yy); g.lineTo(x + 256, yy + (Math.random() - .5) * 4); g.stroke(); }
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5);
  return t;
}
function rugTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#7a1622'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8b04a'; g.lineWidth = 14; g.strokeRect(16, 16, w - 32, h - 32);
    g.strokeStyle = '#1f3d6b'; g.lineWidth = 10; g.strokeRect(36, 36, w - 72, h - 72);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      g.fillStyle = i % 2 ? '#e8b04a' : '#2d5d8a';
      g.beginPath(); g.ellipse(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140, 26, 12, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#1f3d6b'; g.beginPath(); g.arc(cx, cy, 90, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8b04a'; for (let i = 0; i < 8; i++) { g.save(); g.translate(cx, cy); g.rotate(i * Math.PI / 4); g.beginPath(); g.moveTo(0, -80); g.lineTo(18, 0); g.lineTo(0, 80); g.lineTo(-18, 0); g.fill(); g.restore(); }
    g.fillStyle = '#7a1622'; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fill();
  });
}
function wallTex() {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9a77a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 32; x < w; x += 64) {
      g.fillStyle = `hsl(${30 + Math.random() * 6},${30 + Math.random() * 10}%,${56 + Math.random() * 10}%)`;
      g.fillRect(x + 2, y + 2, 60, 28);
    }
    // çini kuşak
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = '#f4efe4'; g.fillRect(x, 352, 64, 64);
      g.fillStyle = '#1f5fa8'; g.beginPath(); g.arc(x + 32, 384, 24, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f4efe4'; g.beginPath(); g.arc(x + 32, 384, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d13b3b'; g.beginPath(); g.arc(x + 32, 384, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3fc6b0'; g.fillRect(x, 352, 64, 5); g.fillRect(x, 411, 64, 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1.2);
  return t;
}
const emojiCache = {};
function emojiTex(e) {
  if (emojiCache[e]) return emojiCache[e];
  return (emojiCache[e] = canvasTex(256, 256, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '190px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillText(e, w / 2, h / 2 + 12);
  }));
}
function glowTex(col) {
  return canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

/* ---------------- parçalar */
const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .75, metalness: 0 }, o || {}));
const rot = (m, a, v) => { m.rotation[a] = v; return m; };
function mesh(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; m.receiveShadow = true; return m; }
const SKIN = ['#f1c7a0', '#d9a57b', '#b97b52', '#8d5a3b', '#f5d3b5', '#c98e63'];
const HATS = ['fes', 'sarik', 'kalpak', 'yazma', 'fes', 'sarik'];
function makeChar(color, idx) {
  const g = new THREE.Group();
  const col = new THREE.Color(color), dark = col.clone().multiplyScalar(.55);
  const skin = M(SKIN[idx % SKIN.length]);
  // tabure
  const stool = mesh(new THREE.CylinderGeometry(.34, .3, .5, 10), M('#4a2a14'), 0, .25, 0); g.add(stool);
  const body = new THREE.Group(); body.position.y = .5; g.add(body); g.userData.body = body;
  const torso = mesh(new THREE.CylinderGeometry(.3, .42, .85, 12), M(col), 0, .45, 0); body.add(torso);
  const vest = mesh(new THREE.CylinderGeometry(.305, .425, .6, 12, 1, true, -1.1, 2.2), M(dark, { side: THREE.DoubleSide }), 0, .5, 0); vest.rotation.y = Math.PI; body.add(vest);
  const belt = mesh(new THREE.TorusGeometry(.37, .05, 6, 16), M('#e8b04a', { metalness: .5, roughness: .4 }), 0, .2, 0); belt.rotation.x = Math.PI / 2; body.add(belt);
  const head = new THREE.Group(); head.position.y = 1.12; body.add(head); g.userData.head = head;
  head.add(mesh(new THREE.SphereGeometry(.3, 18, 14), skin, 0, 0, 0));
  const eyeM = M('#1a1a1a', { roughness: .3 }), whiteM = M('#ffffff', { roughness: .4 });
  [-.11, .11].forEach(x => { head.add(mesh(new THREE.SphereGeometry(.065, 10, 8), whiteM, x, .05, .25)); head.add(mesh(new THREE.SphereGeometry(.038, 8, 6), eyeM, x, .05, .3)); });
  head.add(mesh(new THREE.SphereGeometry(.06, 8, 6), skin, 0, -.03, .3));   // burun
  if (idx % 3 !== 2) { const mu = mesh(new THREE.BoxGeometry(.24, .05, .06), M('#2a1a10'), 0, -.1, .27); mu.rotation.z = 0; head.add(mu); }
  // kaş
  [-.11, .11].forEach(x => { const b = mesh(new THREE.BoxGeometry(.1, .025, .03), M('#2a1a10'), x, .15, .27); head.add(b); (g.userData.brows = g.userData.brows || []).push(b); });
  const hat = HATS[idx % HATS.length];
  if (hat === 'fes') {
    head.add(mesh(new THREE.CylinderGeometry(.19, .25, .3, 14), M('#b3202a'), 0, .34, 0));
    head.add(mesh(new THREE.SphereGeometry(.04, 6, 6), M('#1a1a1a'), .12, .42, .1));
  } else if (hat === 'sarik') {
    const t = mesh(new THREE.TorusGeometry(.25, .1, 8, 18), M('#f4efe4'), 0, .22, 0); t.rotation.x = Math.PI / 2; head.add(t);
    head.add(mesh(new THREE.SphereGeometry(.24, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#f4efe4'), 0, .26, 0));
    head.add(mesh(new THREE.SphereGeometry(.05, 8, 6), M(col, { emissive: col, emissiveIntensity: .3 }), 0, .32, .25));
  } else if (hat === 'kalpak') {
    head.add(mesh(new THREE.CylinderGeometry(.27, .29, .3, 14), M('#3a2a20', { roughness: 1 }), 0, .3, 0));
  } else {
    head.add(mesh(new THREE.SphereGeometry(.32, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), M(col.clone().offsetHSL(.5, 0, 0)), 0, .02, -.02));
  }
  // kollar + kürek
  const armM = M(col);
  const armL = new THREE.Group(); armL.position.set(-.38, .78, 0); armL.add(mesh(new THREE.CylinderGeometry(.08, .08, .55, 8), armM, 0, -.26, 0)); armL.add(mesh(new THREE.SphereGeometry(.09, 8, 6), skin, 0, -.55, 0)); armL.rotation.x = -.9; body.add(armL);
  const armR = new THREE.Group(); armR.position.set(.38, .78, 0); armR.add(mesh(new THREE.CylinderGeometry(.08, .08, .55, 8), armM, 0, -.26, 0)); armR.add(mesh(new THREE.SphereGeometry(.09, 8, 6), skin, 0, -.55, 0)); armR.rotation.x = -.9; body.add(armR);
  const paddle = new THREE.Group(); paddle.position.set(0, -.58, .05);
  paddle.add(mesh(new THREE.CylinderGeometry(.025, .025, .45, 6), M('#6b4423'), 0, .22, 0));
  const pd = mesh(new THREE.CylinderGeometry(.18, .18, .03, 18), M('#fff6dc', { emissive: col, emissiveIntensity: .15 }), 0, .52, 0); pd.rotation.x = Math.PI / 2; paddle.add(pd);
  const ring = mesh(new THREE.TorusGeometry(.18, .025, 6, 18), M(col), 0, .52, 0); paddle.add(ring);
  paddle.rotation.x = Math.PI * .9; paddle.visible = false;
  armR.add(paddle);
  Object.assign(g.userData, { armL, armR, paddle, raise: 0, jump: 0, stand: 0, cheer: 0, sad: 0, seed: Math.random() * 10 });
  return g;
}
function makeVase(h, col) {
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(.05 + Math.sin(t * Math.PI) * .18 * h + (t > .8 ? .04 : 0), t * h)); }
  return mesh(new THREE.LatheGeometry(pts, 14), M(col, { roughness: .35, metalness: .1 }));
}
function makeLamp(col) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.008, .008, 1.4, 4), M('#222'), 0, .7, 0));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, transparent: true, opacity: .9, roughness: .2 }));
  g.add(glass);
  g.add(mesh(new THREE.ConeGeometry(.12, .16, 8), M('#b8862b', { metalness: .8, roughness: .3 }), 0, .26, 0));
  g.add(rot(mesh(new THREE.ConeGeometry(.08, .12, 8), M('#b8862b', { metalness: .8, roughness: .3 }), 0, -.25, 0), 'x', Math.PI));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(1.3, 1.3, 1); g.add(halo);
  return g;
}

/* ---------------- sahne kurulumu */
function build(host) {
  const phone = isPhone();
  const wrap = document.createElement('div'); wrap.className = 'kc3-wrap';
  const cv = document.createElement('canvas'); cv.className = 'kc3-cv';
  const ov = document.createElement('div'); ov.className = 'kc3-ov';
  wrap.append(cv, ov); host.appendChild(wrap);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !phone, powerPreference: 'high-performance' }); } catch (e) { wrap.remove(); return null; }
  renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = !phone; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a0f08');
  scene.fog = new THREE.Fog('#1a0f08', 9, 20);
  const cam = new THREE.PerspectiveCamera(45, 2, .1, 60);

  // ışık
  scene.add(new THREE.HemisphereLight('#ffe2b0', '#2a1408', .55));
  const key = new THREE.DirectionalLight('#ffd9a0', .9); key.position.set(3, 7, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); key.shadow.bias = -.0015; scene.add(key);
  const warm = new THREE.PointLight('#ffb060', 14, 9, 1.6); warm.position.set(0, 3.2, 0); scene.add(warm);
  const spot = new THREE.SpotLight('#fff1c8', 40, 10, .32, .5, 1.2); spot.position.set(0, 5.5, 2.2); spot.castShadow = !phone; scene.add(spot); scene.add(spot.target);
  const sellerSpot = new THREE.SpotLight('#ffe08a', 0, 9, .28, .6, 1.2); sellerSpot.position.set(0, 5.5, -1); scene.add(sellerSpot); scene.add(sellerSpot.target);

  // oda
  const floor = mesh(new THREE.PlaneGeometry(24, 24), M('#ffffff', { map: floorTex(), roughness: .85 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const rug = mesh(new THREE.PlaneGeometry(6.4, 6.4), M('#ffffff', { map: rugTex(), roughness: 1 }), 0, .01, -.3); rug.rotation.x = -Math.PI / 2; scene.add(rug);
  const wm = M('#ffffff', { map: wallTex(), roughness: .95 });
  const back = mesh(new THREE.PlaneGeometry(16, 7), wm, 0, 3.5, -5.2); scene.add(back);
  const left = mesh(new THREE.PlaneGeometry(14, 7), wm, -6.5, 3.5, 0); left.rotation.y = Math.PI / 2; scene.add(left);
  const right = mesh(new THREE.PlaneGeometry(14, 7), wm, 6.5, 3.5, 0); right.rotation.y = -Math.PI / 2; scene.add(right);
  // kemerler (arka duvar)
  const archM = M('#8b5a2b', { roughness: .6 }), archIn = M('#2a160a', { roughness: 1 });
  [-3.6, 0, 3.6].forEach(x => {
    const a = mesh(new THREE.CylinderGeometry(1.15, 1.15, .12, 24, 1, false, 0, Math.PI), archIn, x, 3.2, -5.12); a.rotation.x = Math.PI / 2; a.rotation.y = 0; a.rotation.z = -Math.PI / 2; scene.add(a);
    const r = mesh(new THREE.BoxGeometry(2.3, 3.2, .1), archIn, x, 1.6, -5.13); scene.add(r);
    const fr = mesh(new THREE.TorusGeometry(1.18, .09, 8, 24, Math.PI), archM, x, 3.2, -5.05); scene.add(fr);
    [-1.18, 1.18].forEach(dx => scene.add(mesh(new THREE.BoxGeometry(.18, 3.2, .18), archM, x + dx, 1.6, -5.05)));
    // raf + vazolar
    for (let k = 0; k < 2; k++) {
      const y = .9 + k * 1.1; scene.add(mesh(new THREE.BoxGeometry(2.1, .07, .45), archM, x, y, -4.9));
      for (let j = 0; j < 4; j++) { const v = makeVase(.35 + Math.random() * .35, ['#1f5fa8', '#3fc6b0', '#c0392b', '#e8b04a', '#f4efe4', '#6a3d9a'][Math.floor(Math.random() * 6)]); v.position.set(x - .75 + j * .5, y + .035, -4.9); scene.add(v); }
    }
  });
  // sandıklar, yer vazoları
  [[-5, -3.6], [5.2, -3.2], [-5.4, 1.5], [5.4, 1.8]].forEach(([x, z], i) => {
    const b = mesh(new THREE.BoxGeometry(1, .7, .7), M(i % 2 ? '#5a3216' : '#6b3e1c', { map: woodTex('#6b3e1c', '40,20,8') }), x, .35, z); b.rotation.y = Math.random(); scene.add(b);
    scene.add(rot(mesh(new THREE.BoxGeometry(1.02, .08, .72), M('#b8862b', { metalness: .7, roughness: .35 }), x, .5, z), 'y', b.rotation.y));
    const v = makeVase(1.1, ['#1f5fa8', '#c0392b', '#3fc6b0', '#e8b04a'][i]); v.position.set(x + (x < 0 ? 1 : -1), 0, z + .6); scene.add(v);
  });
  // lambalar
  const lamps = [];
  [['#ff4d6d', -2.4, 3.1, -1.6], ['#4dc3ff', 2.5, 3.3, -1.2], ['#ffd34d', 0, 3.6, -3], ['#6dff8e', -3.8, 3.4, 1], ['#c38dff', 3.9, 3.2, 1.3]].forEach(([c, x, y, z]) => { const l = makeLamp(c); l.position.set(x, y, z); scene.add(l); lamps.push(l); });

  // masa
  const woodM = M('#ffffff', { map: woodTex('#7a4a24', '50,25,10'), roughness: .5 });
  const table = new THREE.Group(); scene.add(table);
  table.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, .14, 48), woodM, 0, 1.05, 0));
  table.add(rot(mesh(new THREE.TorusGeometry(2.6, .06, 8, 48), M('#b8862b', { metalness: .7, roughness: .35 }), 0, 1.05, 0), 'x', Math.PI / 2));
  table.add(mesh(new THREE.CylinderGeometry(.35, .6, .98, 16), woodM, 0, .49, 0));
  const runner = mesh(new THREE.CylinderGeometry(1.2, 1.2, .01, 40), M('#7a1622', { roughness: 1 }), 0, 1.125, 0); table.add(runner);
  // kaide
  const ped = new THREE.Group(); ped.position.set(0, 1.12, .3); scene.add(ped);
  ped.add(mesh(new THREE.CylinderGeometry(.42, .5, .2, 20), M('#6b3e1c', { roughness: .35, metalness: .1 }), 0, .1, 0));
  ped.add(rot(mesh(new THREE.TorusGeometry(.42, .03, 8, 24), M('#e8b04a', { metalness: .8, roughness: .3 }), 0, .2, 0), 'x', Math.PI / 2));
  const cushion = mesh(new THREE.SphereGeometry(.38, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#5b1a8a', { roughness: .9 }), 0, .2, 0); cushion.scale.y = .35; ped.add(cushion);
  const item = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('🏺'), transparent: true }));
  item.scale.set(.95, .95, 1); item.position.set(0, .8, 0); ped.add(item);
  const itemGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,214,120,.9)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  itemGlow.scale.set(1.9, 1.9, 1); itemGlow.position.set(0, .8, -.05); ped.add(itemGlow);
  const cloth = mesh(new THREE.ConeGeometry(.45, .8, 20, 1, true), M('#8b1d2c', { roughness: 1, side: THREE.DoubleSide }), 0, .6, 0); ped.add(cloth);
  const qmark = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('❔'), transparent: true })); qmark.scale.set(.5, .5, 1); qmark.position.set(0, 1.25, 0); ped.add(qmark);
  // tokmak
  const gavel = new THREE.Group(); scene.add(gavel);
  const gh = new THREE.Group(); gavel.add(gh);
  gh.add(rot(mesh(new THREE.CylinderGeometry(.03, .03, .6, 8), M('#5a3216'), 0, 0, .3), 'x', Math.PI / 2));
  gh.add(rot(mesh(new THREE.CylinderGeometry(.1, .1, .3, 12), M('#6b3e1c', { map: woodTex('#6b3e1c', '40,20,8') }), 0, 0, 0), 'z', Math.PI / 2));
  const block = mesh(new THREE.CylinderGeometry(.18, .2, .07, 16), M('#3a1e0c'), 0, 1.15, 0); scene.add(block);
  // masadaki altın yığınları, uçan altınlar
  const coinGeo = new THREE.CylinderGeometry(.09, .09, .025, 14), coinM = M('#ffcf3a', { metalness: .85, roughness: .25, emissive: '#5a3a00', emissiveIntensity: .3 });
  const fly = [];
  for (let i = 0; i < 16; i++) { const c = mesh(coinGeo, coinM); c.visible = false; scene.add(c); fly.push({ m: c, t: 1, a: null, b: null, d: 0 }); }
  const sparkleTex = glowTex('rgba(255,240,180,1)');

  return {
    renderer, scene, cam, wrap, cv, ov, spot, sellerSpot, warm, lamps, ped, item, itemGlow, cloth, qmark, gavel, gh, block,
    chars: [], stacks: [], labels: [], coinGeo, coinM, fly, sparkleTex, puffs: [],
    n: 0, me: -1, t0: performance.now(), last: performance.now(), shake: 0, gavelT: 1, v: null, itemKey: '', revealT: 0, raf: 0, phone,
    camBase: new THREE.Vector3(), look: new THREE.Vector3(0, 1.45, -.5), zoom: 0, zoomTo: 0
  };
}
function seatPos(i, n) {
  // masanın arka yarısında yay: kameraya dönük
  const span = Math.min(Math.PI * .95, .5 + n * .3), a0 = Math.PI / 2 + span / 2;
  const a = n === 1 ? Math.PI / 2 : a0 - span * i / (n - 1);
  const R = 3.05;
  return new THREE.Vector3(Math.cos(a) * R, 0, -Math.sin(a) * R * .85);
}
function setupPlayers(v) {
  S.chars.forEach(c => S.scene.remove(c)); S.stacks.forEach(s => S.scene.remove(s)); S.ov.innerHTML = '';
  S.chars = []; S.stacks = []; S.labels = [];
  S.n = v.players.length;
  v.players.forEach((p, i) => {
    const c = makeChar(p.color, i), pos = seatPos(i, S.n);
    c.position.copy(pos); c.lookAt(0, 0, .6);
    S.scene.add(c); S.chars.push(c);
    const stack = new THREE.Group();
    const dir = new THREE.Vector3(-pos.x, 0, -pos.z).normalize();
    stack.position.set(pos.x + dir.x * 1.05, 1.12, pos.z + dir.z * 1.05);
    S.scene.add(stack); S.stacks.push(stack); stack.userData.n = -1;
    const lb = document.createElement('div'); lb.className = 'kc3-lb';
    lb.innerHTML = `<b></b><span></span><i class="kc3-bub"></i>`;
    lb.style.setProperty('--pc', p.color);
    S.ov.appendChild(lb); S.labels.push(lb);
  });
  const price = document.createElement('div'); price.className = 'kc3-price'; S.ov.appendChild(price); S.priceEl = price;
  const big = document.createElement('div'); big.className = 'kc3-big'; S.ov.appendChild(big); S.bigEl = big;
}
function setStack(i, gold) {
  const st = S.stacks[i], n = Math.max(0, Math.min(18, Math.round(gold / 15)));
  if (st.userData.n === n) return; st.userData.n = n;
  while (st.children.length) st.remove(st.children[0]);
  for (let k = 0; k < n; k++) {
    const col = k % 3, h = Math.floor(k / 3);
    const c = new THREE.Mesh(S.coinGeo, S.coinM); c.castShadow = true;
    c.position.set((col - 1) * .2 + (Math.random() - .5) * .02, .013 + h * .026, (Math.random() - .5) * .02);
    st.add(c);
  }
}
function resize() {
  if (!S) return;
  const w = S.wrap.clientWidth, h = S.wrap.clientHeight;
  if (!w || !h) return;
  S.renderer.setSize(w, h, false);
  const asp = w / h; S.cam.aspect = asp;
  S.cam.fov = asp < .8 ? 66 : asp < 1.2 ? 60 : asp < 1.7 ? 48 : 40;
  S.narrow = asp < 1.2;
  S.camBase.set(0, asp < 1.2 ? 3.9 : 3.7, asp < 1.2 ? 4.9 : 5.9);
  S.look.set(0, asp < 1.2 ? 1.5 : 1.45, asp < 1.2 ? -1 : -.5);
  S.cam.updateProjectionMatrix();
}
function project(obj, yOff) {
  const p = new THREE.Vector3(); obj.getWorldPosition(p); p.y += yOff || 0;
  p.project(S.cam);
  return [(p.x + 1) / 2 * S.wrap.clientWidth, (1 - p.y) / 2 * S.wrap.clientHeight, p.z];
}
function loop() {
  if (!S) return;
  S.raf = requestAnimationFrame(loop);
  if (document.hidden) return;
  const now = performance.now(), dt = Math.min(.05, (now - S.last) / 1000), t = (now - S.t0) / 1000; S.last = now;
  const v = S.v;
  // kamera
  S.zoom += (S.zoomTo - S.zoom) * Math.min(1, dt * 2.5);
  const shake = S.shake > 0 ? S.shake * .06 : 0; S.shake = Math.max(0, S.shake - dt * 2.5);
  S.cam.position.set(S.camBase.x + Math.sin(t * .25) * .25 + (Math.random() - .5) * shake, S.camBase.y - S.zoom * .9 + (Math.random() - .5) * shake, S.camBase.z - S.zoom * (S.narrow ? .8 : 1.6));
  S.cam.lookAt(S.look.x, S.look.y - S.zoom * .15, S.look.z);
  // lambalar sallanır
  S.lamps.forEach((l, i) => { l.rotation.z = Math.sin(t * .8 + i) * .05; l.rotation.x = Math.cos(t * .6 + i * 2) * .04; });
  S.warm.intensity = 14 + Math.sin(t * 7) * .6 + Math.sin(t * 13) * .4;
  // eşya
  S.item.position.y = .8 + Math.sin(t * 2) * .05;
  S.itemGlow.material.opacity = .55 + Math.sin(t * 3) * .2;
  S.qmark.position.y = 1.25 + Math.sin(t * 3) * .06;
  // karakterler
  const seller = v && v.cur ? v.cur.seller : (v && v.phase === 'pick' ? v.seller : -1);
  S.chars.forEach((c, i) => {
    const u = c.userData, b = u.body;
    u.jump = Math.max(0, u.jump - dt * 2.2); u.raise = Math.max(0, u.raise - dt * .55); u.cheer = Math.max(0, u.cheer - dt * .5); u.sad = Math.max(0, u.sad - dt * .45);
    const standTo = i === seller ? 1 : 0; u.stand += (standTo - u.stand) * Math.min(1, dt * 4);
    const jy = Math.sin(Math.min(1, 1 - u.jump) * Math.PI) * (u.jump > 0 ? .35 : 0);
    b.position.y = .5 + u.stand * .32 + jy + Math.sin(t * 2 + u.seed) * .015 + (u.cheer > 0 ? Math.abs(Math.sin(t * 12)) * .12 : 0);
    b.rotation.z = Math.sin(t * 1.3 + u.seed) * .03 + (u.cheer > 0 ? Math.sin(t * 10) * .12 : 0);
    b.rotation.x = u.sad > 0 ? .25 * Math.min(1, u.sad * 2) : 0;
    u.head.rotation.y = Math.sin(t * .7 + u.seed) * .25;
    u.head.rotation.x = u.sad > 0 ? .35 : 0;
    const up = u.raise > 0 ? Math.min(1, u.raise * 3) : 0;
    u.armR.rotation.x = -.9 - up * 2.3 - (u.cheer > 0 ? 2 + Math.sin(t * 14) * .3 : 0);
    u.armL.rotation.x = -.9 - (u.cheer > 0 ? 2 + Math.cos(t * 14) * .3 : 0) - (i === seller && v && v.phase === 'auction' ? 1 + Math.sin(t * 4) * .6 : 0);
    u.paddle.visible = up > 0;
    u.brows.forEach((br, k) => { br.rotation.z = (k ? -1 : 1) * (u.sad > 0 ? -.4 : u.cheer > 0 ? .3 : 0); });
  });
  // satıcı spotu
  if (seller >= 0 && S.chars[seller]) {
    const p = S.chars[seller].position; S.sellerSpot.target.position.set(p.x, 1, p.z); S.sellerSpot.position.set(p.x * .6, 5.5, p.z + 1.5);
    S.sellerSpot.intensity += (45 - S.sellerSpot.intensity) * Math.min(1, dt * 3);
  } else S.sellerSpot.intensity *= .9;
  // tokmak
  if (seller >= 0 && S.chars[seller]) {
    const p = S.chars[seller].position, dir = new THREE.Vector3(-p.x, 0, -p.z).normalize();
    const bx = p.x + dir.x * 1.1 + dir.z * .55, bz = p.z + dir.z * 1.1 - dir.x * .55;
    S.block.position.set(bx, 1.15, bz); S.gavel.position.set(bx, 1.35, bz);
    S.gavel.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI;
  }
  S.gavelT = Math.min(1, S.gavelT + dt * 1.6);
  const gp = S.gavelT < 1 ? Math.sin(S.gavelT * Math.PI * 3) * (1 - S.gavelT) : 0;
  S.gh.position.y = .12 + Math.max(0, gp) * .5; S.gh.rotation.x = -gp * .9;
  S.gavel.visible = S.block.visible = seller >= 0;
  // uçan altınlar
  S.fly.forEach(f => {
    if (f.t >= 1) { f.m.visible = false; return; }
    f.t = Math.min(1, f.t + dt / f.d);
    if (f.t < 0) return;
    f.m.visible = true; const k = Math.max(0, f.t);
    f.m.position.lerpVectors(f.a, f.b, k); f.m.position.y += Math.sin(k * Math.PI) * 1.6;
    f.m.rotation.x += dt * 14; f.m.rotation.z += dt * 9;
  });
  // puf parçacıkları
  S.puffs = S.puffs.filter(p => { p.t += dt; p.s.position.y += dt * .8; p.s.material.opacity = Math.max(0, 1 - p.t / p.life); p.s.scale.setScalar(p.sc * (1 + p.t)); if (p.t >= p.life) { S.scene.remove(p.s); return false; } return true; });
  S.renderer.render(S.scene, S.cam);
  // etiketler
  const W = S.wrap.clientWidth;
  S.chars.forEach((c, i) => {
    const [x, y, z] = project(c.userData.head, .5 + (S.narrow && S.n > 3 && i % 2 ? .5 : 0)), lb = S.labels[i];
    lb.style.transform = `translate(${Math.round(clamp(x, 40, W - 40))}px,${Math.round(y)}px) translate(-50%,-100%)`;
    lb.style.zIndex = String(1000 - Math.round(z * 900));
  });
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function puff(pos, emoji) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoji ? emojiTex(emoji) : S.sparkleTex, transparent: true, depthWrite: false }));
  s.position.copy(pos); s.scale.setScalar(.5); S.scene.add(s);
  S.puffs.push({ s, t: 0, life: 1.2, sc: .5 });
}
function coinsFly(from, to, n) {
  const a = from.clone(), b = to.clone(); a.y = 1.3; b.y = 1.3;
  let k = 0;
  S.fly.forEach(f => { if (k >= n || f.t < 1) return; f.a = a.clone().add(new THREE.Vector3((Math.random() - .5) * .3, 0, (Math.random() - .5) * .3)); f.b = b.clone().add(new THREE.Vector3((Math.random() - .5) * .3, 0, (Math.random() - .5) * .3)); f.d = .8 + Math.random() * .3; f.t = -k * .07; k++; });
}
function stackPos(i) { const p = new THREE.Vector3(); S.stacks[i].getWorldPosition(p); return p; }

/* ---------------- dışa açık */
const KC3D = {
  ready: false,
  mount(host) {
    KC3D.unmount();
    return ensure().then(ok => {
      if (!ok || !host.isConnected) return false;
      S = build(host); if (!S) return false;
      S.ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (S.ro) S.ro.observe(S.wrap);
      addEventListener('resize', resize); resize();
      KC3D.ready = true; loop();
      if (KC3D._pend) { const [v, me] = KC3D._pend; KC3D._pend = null; KC3D.update(v, me); }
      return true;
    });
  },
  update(v, me) {
    if (!S) { KC3D._pend = [v, me]; return; }
    if (S.n !== v.players.length) setupPlayers(v);
    S.v = v; S.me = me;
    v.players.forEach((p, i) => {
      setStack(i, p.gold);
      const lb = S.labels[i]; if (!lb) return;
      lb.querySelector('b').textContent = (i === me ? '⭐ ' : '') + p.name;
      lb.querySelector('span').textContent = `💰${p.gold}`;
      const bub = lb.querySelector('.kc3-bub'), on = p.bubble && Date.now() - p.bubble.at < 2800;
      bub.textContent = on ? p.bubble.txt : ''; bub.classList.toggle('on', !!on);
      lb.classList.toggle('top', v.phase === 'auction' && v.top === i);
      lb.classList.toggle('seller', !!(v.cur && v.cur.seller === i) || (v.phase === 'pick' && v.seller === i));
      lb.classList.toggle('me', i === me);
      lb.classList.toggle('off', !p.online);
    });
    // eşya
    const showItem = !!v.cur && (v.phase === 'auction' || v.phase === 'reveal');
    S.item.visible = S.itemGlow.visible = showItem;
    S.cloth.visible = S.qmark.visible = v.phase === 'pick';
    if (showItem) {
      const k = v.cur.it.icon; if (S.itemKey !== k) { S.itemKey = k; S.item.material.map = emojiTex(k); S.item.material.needsUpdate = true; }
    }
    S.zoomTo = v.phase === 'auction' ? .35 : v.phase === 'reveal' ? .55 : 0;
    // fiyat etiketi
    if (S.priceEl) {
      let h = '';
      if (v.phase === 'auction') h = `<small>${v.top >= 0 ? esc(v.players[v.top].name) : 'Açılış'}</small><b>${v.top >= 0 ? v.price : 10}</b>`;
      else if (v.phase === 'reveal' && v.res) h = `<small>Gerçek değer</small><b class="${v.res.buyer >= 0 && v.res.buyer !== v.res.seller ? (v.res.value >= v.res.price ? 'g' : 'r') : ''}">${v.res.value}</b>`;
      S.priceEl.innerHTML = h; S.priceEl.hidden = !h;
    }
    const sahte = v.phase === 'reveal' && v.cur && v.cur.it.cl && v.cur.it.cl.includes('sahte');
    S.item.material.color.set(sahte ? '#777777' : '#ffffff');
    S.itemGlow.material.color.set(v.phase === 'reveal' && v.res ? (v.res.buyer >= 0 && v.res.buyer !== v.res.seller && v.res.value < v.res.price ? '#ff4040' : '#60ff90') : '#ffffff');
  },
  event(e, me) {
    if (!S || !S.chars.length) return;
    const ch = i => S.chars[i] && S.chars[i].userData;
    if (e.t === 'bid' && ch(e.pi)) { ch(e.pi).raise = 1; ch(e.pi).jump = 1; puff(stackPos(e.pi).setY(2.6), null); }
    else if (e.t === 'hammer') {
      S.gavelT = 0; S.shake = 1;
      if (e.b >= 0 && e.b !== e.s && ch(e.b)) {
        coinsFly(stackPos(e.b), stackPos(e.s), 10);
        setTimeout(() => { if (!S) return; const good = e.v >= e.p; (good ? ch(e.b) : ch(e.s)).cheer = 2.2; (good ? ch(e.s) : ch(e.b)).sad = 2.2; puff(S.ped.position.clone().setY(2.3), good ? '💎' : '🤡'); }, 900);
      } else if (e.b < 0 && ch(e.s)) { ch(e.s).sad = 2; puff(S.ped.position.clone().setY(2.3), '🔕'); }
      else if (ch(e.s)) { ch(e.s).sad = 2; puff(S.ped.position.clone().setY(2.3), '🎭'); }
    } else if (e.t === 'card' && ch(e.pi)) { const icons = { buyutec: '🔍', ekspertiz: '🧐', dondur: '🧊' }; puff(stackPos(e.pi).setY(2.5), icons[e.k]); if (e.k === 'dondur' && ch(e.to)) { ch(e.to).sad = 2; puff(stackPos(e.to).setY(2.5), '🧊'); } }
    else if (e.t === 'say' && ch(e.pi)) ch(e.pi).jump = .6;
    else if (e.t === 'sold' && ch(e.pi)) { coinsFly(new THREE.Vector3(0, 1.3, 2.5), stackPos(e.pi), 4); }
    else if (e.t === 'buy' && ch(e.pi)) puff(stackPos(e.pi).setY(2.4), '🃏');
    else if (e.t === 'pick' && ch(e.pi)) ch(e.pi).jump = 1;
    else if (e.t === 'over') S.chars.forEach(c => { c.userData.cheer = 3; });
  },
  unmount() {
    if (!S) return;
    cancelAnimationFrame(S.raf); if (S.ro) S.ro.disconnect(); removeEventListener('resize', resize);
    try { S.renderer.dispose(); S.renderer.forceContextLoss(); } catch (e) { /* */ }
    S.wrap.remove(); S = null; KC3D.ready = false;
  }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
window.KC3D = KC3D;
})();
