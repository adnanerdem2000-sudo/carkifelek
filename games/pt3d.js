/* =====================================================================
   PARTİ TAHTASI · GERÇEK 3D ADA (WebGL2, kütüphanesiz)
   • Arazi: Fantastik Ada geometrisinden (kıyı, yükseltiler, nehir, lav) üretilen
     yükseklik haritası; yamaçta kaya, bölgeye göre renk, yollar boyunca rampalar.
   • Su: dalgalı, yarı saydam deniz düzlemi. Lav ve nehirler ışıldar/akar.
   • Modeller: düşük poligonlu (kutu, silindir, koni, küre) yapılar tek bir statik
     ağda birleştirilir; değirmen kanatları ve gemi ayrı canlandırılır.
   • Gölge: güneşten gölge haritası (shadow map).
   • Oyun katmanı (piyonlar, efektler) 2D tuvalde çizilir; konumlar bu kameranın
     project() fonksiyonuyla 3D'den ekrana taşınır. pick() dokunuşu araziye çevirir.
   ===================================================================== */
(() => {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

/* ---------------- matris yardımcıları (sütun öncelikli) ---------------- */
const M4 = {
  persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2), r = 1 / (n - fa); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (n + fa) * r, -1, 0, 0, 2 * n * fa * r, 0]; },
  ortho(l, r, b, t, n, f) { return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]; },
  look(e, c, u) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; const zl = Math.hypot(...z); z = z.map(v => v / zl);
    let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; const xl = Math.hypot(...x); x = x.map(v => v / xl);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
  },
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  inv(m) {
    const a = m, o = new Array(16);
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  },
  xf(m, p) { const x = p[0], y = p[1], z = p[2]; const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w]; },
  trs(t, ry, s) { const c = Math.cos(ry), n = Math.sin(ry); return [c * s, 0, -n * s, 0, 0, s, 0, 0, n * s, 0, c * s, 0, t[0], t[1], t[2], 1]; }
};

/* ---------------- geometri toplayıcı ---------------- */
// her köşe: konum(3) normal(3) renk(3) parlama(1) uv(2) = 12 float
class Geo {
  constructor() { this.v = []; this.i = []; }
  vert(p, n, c, e = 0, uv = [-1, -1]) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e, uv[0], uv[1]); return this.v.length / 12 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  // düz gölgeli üçgen (low-poly görünüm)
  flat(a, b, c, col, e = 0) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    const i0 = this.vert(a, n, col, e), i1 = this.vert(b, n, col, e), i2 = this.vert(c, n, col, e); this.tri(i0, i1, i2);
  }
  quad(a, b, c, d, col, e) { this.flat(a, b, c, col, e); this.flat(a, c, d, col, e); }
  // eksene hizalı kutu (merkez alt), y yukarı; ry: y etrafında dönüş
  box(x, y, z, w, h, d, col, ry = 0, e = 0, topCol) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (dx, dy, dz) => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
    const hw = w / 2, hd = d / 2, A = P(-hw, 0, -hd), B = P(hw, 0, -hd), C = P(hw, 0, hd), D = P(-hw, 0, hd), E = P(-hw, h, -hd), F = P(hw, h, -hd), G = P(hw, h, hd), H = P(-hw, h, hd);
    const sc = k => col.map(v => v * k);
    this.quad(D, C, G, H, sc(1), e); this.quad(B, A, E, F, sc(.78), e); this.quad(C, B, F, G, sc(.88), e); this.quad(A, D, H, E, sc(.92), e); this.quad(H, G, F, E, topCol || sc(1.08), e);
  }
  // silindir/koni (r0 alt, r1 üst), n kenar
  cyl(x, y, z, r0, r1, h, col, n = 8, e = 0, cap = true, rot = 0) {
    for (let k = 0; k < n; k++) {
      const a0 = rot + k / n * TAU, a1 = rot + (k + 1) / n * TAU;
      const p0 = [x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], p1 = [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0], q0 = [x + Math.cos(a0) * r1, y + h, z + Math.sin(a0) * r1], q1 = [x + Math.cos(a1) * r1, y + h, z + Math.sin(a1) * r1];
      const sh = .82 + .18 * Math.cos((a0 + a1) / 2 - 2.2);
      if (r1 > .01) this.quad(p1, p0, q0, q1, col.map(v => v * sh), e); else this.flat(p1, p0, q0, col.map(v => v * sh), e);
      if (cap && r1 > .01) this.flat([x, y + h, z], q1, q0, col.map(v => v * 1.06), e);
    }
  }
  // düşük poligonlu küre (ikosahedron bölünmesi 1)
  ball(x, y, z, r, col, sy = 1, e = 0, jit = 0, seed = 1) {
    const t = (1 + Math.sqrt(5)) / 2; let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => { const l = Math.hypot(...p); return p.map(v => v / l); });
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mid = {}, m = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid[k] != null) return mid[k]; const p = V[a].map((v, i) => (v + V[b][i]) / 2), l = Math.hypot(...p); V.push(p.map(v => v / l)); return (mid[k] = V.length - 1); };
    const F2 = []; F.forEach(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }); F = F2;
    let sd = seed; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const P = V.map(p => { const k = 1 + (R() - .5) * jit; return [x + p[0] * r * k, y + p[1] * r * sy * k, z + p[2] * r * k]; });
    F.forEach(([a, b, c]) => this.flat(P[a], P[c], P[b], col, e));
  }
}

/* ---------------- gölgelendiriciler ---------------- */
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aE; layout(location=4) in vec2 aU;
uniform mat4 uVP, uM, uL; uniform float uT;
out vec3 vN, vC, vW; out float vE; out vec2 vU; out vec4 vS;
void main(){ vec4 w = uM*vec4(aP,1.); vW=w.xyz; vN=mat3(uM)*aN; vC=aC; vE=aE; vU=aU; vS=uL*w; gl_Position=uVP*w; }`;
const FS = `#version 300 es
precision highp float;
in vec3 vN, vC, vW; in float vE; in vec2 vU; in vec4 vS;
uniform vec3 uSun, uEye, uFog; uniform float uT, uFogN, uFogF; uniform sampler2D uTex, uShadow; uniform int uUseSh;
out vec4 o;
float sh(){ if(uUseSh==0) return 1.; vec3 p=vS.xyz/vS.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.; float s=0.; vec2 px=vec2(1./2048.);
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ float d=texture(uShadow,p.xy+vec2(x,y)*px).r; s+= (p.z-.0025>d)?0.:1.; } return s/9.; }
void main(){
  vec3 n=normalize(vN); vec3 base=vC;
  if(vU.x>=0.){ vec4 tx=texture(uTex,vU); base=mix(base,tx.rgb,tx.a); }
  float dif=max(dot(n,uSun),0.); float s=sh();
  vec3 amb=mix(vec3(.24,.22,.30),vec3(.42,.50,.66),n.y*.5+.5);
  vec3 col=base*(amb+vec3(1.,.92,.80)*dif*.78*(.35+.65*s));
  col=pow(col,vec3(1.08));
  if(vE>.5){ float p=.75+.25*sin(uT*3.+vW.x*.05+vW.z*.04); col=mix(col,base*1.6*p,.85); }
  else if(vE>.05){ col+=base*vE*(.6+.4*sin(uT*2.+vW.x*.1)); }
  float d=length(vW-uEye); float f=clamp((d-uFogN)/(uFogF-uFogN),0.,1.);
  o=vec4(mix(col,uFog,f*.85),1.);
}`;
const VS_SH = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uL, uM; void main(){ gl_Position=uL*uM*vec4(aP,1.); }`;
const FS_SH = `#version 300 es
precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;
const VS_W = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; uniform mat4 uVP; uniform float uT; out vec3 vW;
void main(){ vec3 p=aP; p.y+=sin(p.x*.03+uT*1.2)*1.2+cos(p.z*.04+uT*.9)*1.2; vW=p; gl_Position=uVP*vec4(p,1.); }`;
const FS_W = `#version 300 es
precision highp float; in vec3 vW; uniform vec3 uEye, uSun, uFog; uniform float uT, uFogN, uFogF; uniform sampler2D uDepthH; out vec4 o;
void main(){
  vec2 uv=vec2(vW.x/1600.,vW.z/1100.); float h=(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)?-60.:texture(uDepthH,uv).r*400.-60.; float depth=clamp(-h/45.,0.,1.);
  vec3 shallow=vec3(.22,.82,.86), deep=vec3(.03,.27,.52); vec3 c=mix(shallow,deep,depth);
  float w=sin(vW.x*.021+uT*1.1)*cos(vW.z*.018-uT*.8)+.5*sin((vW.x+vW.z)*.013+uT*.7); c+=vec3(.05)*w;
  vec3 v=normalize(uEye-vW); vec3 n=normalize(vec3(sin(vW.x*.02+uT)*.06,1.,cos(vW.z*.017+uT*.8)*.06)); float spec=pow(max(dot(reflect(-uSun,n),v),0.),80.);
  float foam=smoothstep(.22,0.,depth)*(.6+.4*sin(uT*2.2+vW.x*.06+vW.z*.05));
  c=mix(c,vec3(1.),foam*.6)+spec*.6;
  float d=length(vW-uEye); float f=clamp((d-uFogN)/(uFogF-uFogN),0.,1.);
  o=vec4(mix(c,uFog,f*.85), mix(.55,.88,depth));
}`;

/* ---------------- dünya ---------------- */
function build(A, B, opts) {
  const G = A._geo, inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const segD = (x, y, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy, u = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / (L || 1), 0, 1); return Math.hypot(x - a[0] - u * vx, y - a[1] - u * vy); };
  const polyD = (x, y, P) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segD(x, y, P[j], P[i])); return inPoly(x, y, P) ? m : -m; };
  const lineD = (x, y, L) => { let m = 1e9; for (let i = 1; i < L.length; i++) m = Math.min(m, segD(x, y, L[i - 1], L[i])); return m; };
  // değer gürültüsü
  const hsh = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hsh(xi, yi), hsh(xi + 1, yi), u), lerp(hsh(xi, yi + 1), hsh(xi + 1, yi + 1), u), v); };
  const fbm = (x, y) => vn(x, y) * .5 + vn(x * 2.1, y * 2.1) * .3 + vn(x * 4.3, y * 4.3) * .2;
  const PL = {}; G.PLATEAUS.forEach(p => { PL[p.id] = p; });
  const HGT = { snow: 120, ancient: 100, forest: 58, volcano: 66, town: 30, start: 48, harbor: 9 };
  const VOLC_C = [1478, 230];
  const rawH = (x, z) => {
    const dc = polyD(x, z, G.COAST);
    const beachy = Math.max(0, 1 - Math.max(0, polyD(x, z, PL.harbor.pts) + 60) / 60);
    let h = lerp(-58, 20 + fbm(x / 90, z / 90) * 8, beachy > .3 ? sstep(-40, 26, dc) : sstep(-8, 4, dc));
    let reg = dc > 0 ? 'meadow' : 'sea';
    for (const id of ['harbor', 'forest', 'town', 'start', 'volcano', 'ancient', 'snow']) {
      const p = PL[id], d = polyD(x, z, p.pts), edge = id === 'harbor' ? 40 : id === 'town' ? 14 : 7;
      const k = sstep(-edge, edge, d); if (k <= 0) continue;
      let ph = HGT[id] + (id === 'forest' ? fbm(x / 60, z / 60) * 10 : id === 'snow' ? fbm(x / 70, z / 70) * 14 : 0);
      if (id === 'harbor') { ph = 9; h = lerp(h, Math.max(Math.min(h, 18), ph), k); }
      else h = Math.max(h, lerp(h, ph, k));
      if (k > .5) reg = id;
    }
    // karlı zirveler (yollardan uzak arka kısım)
    if (inPoly(x, z, G.PLATEAUS.find(p => p.id === 'snow').pts)) { const m = Math.max(0, 1 - Math.hypot(x - 700, z - 45) / 160) + Math.max(0, 1 - Math.hypot(x - 1020, z - 60) / 120); h += m * m * 120 * (.7 + .3 * fbm(x / 40, z / 40)); }
    // yanardağ konisi + krater
    const dv = Math.hypot(x - VOLC_C[0], z - VOLC_C[1]);
    if (dv < 170) { const k = 1 - dv / 170; let ch = 66 + Math.pow(k, 1.6) * 300; if (dv < 40) ch -= (1 - dv / 40) * 46; h = Math.max(h, ch); reg = 'volcano'; }
    // lagün çukuru
    if (inPoly(x, z, G.LAGOON || [])) h = Math.min(h, -16);
    return [h, reg];
  };
  // ızgara
  const S = 8, NX = Math.round(1600 / S) + 1, NZ = Math.round(1100 / S) + 1, Hm = new Float32Array(NX * NZ), Rg = new Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const [h, r] = rawH(i * S, j * S); Hm[j * NX + i] = h; Rg[j * NX + i] = r; }
  // yollar boyunca rampa: kenar uçlarının yüksekliği arasında doğrusal
  const nodeH = B.nodes.map(n => { const i = Math.round(n.x / S), j = Math.round(n.y / S); return Hm[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)]; });
  const edges = []; B.nodes.forEach(n => n.next.forEach(m => edges.push([n, B.nodes[m]])));
  const PATHW = 26, BLEND = 34;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = i * S, z = j * S; let best = 1e9, bh = 0;
    for (const [a, b] of edges) { if (Math.abs(x - (a.x + b.x) / 2) > 200 || Math.abs(z - (a.y + b.y) / 2) > 200) continue; const vx = b.x - a.x, vz = b.y - a.y, L = vx * vx + vz * vz, u = clamp(((x - a.x) * vx + (z - a.y) * vz) / (L || 1), 0, 1), d = Math.hypot(x - a.x - u * vx, z - a.y - u * vz); if (d < best) { best = d; bh = lerp(nodeH[a.id], nodeH[b.id], u); } }
    for (const n of B.nodes) { const d = Math.hypot(x - n.x, z - n.y); if (d < best) { best = d; bh = nodeH[n.id]; } }
    if (best < PATHW + BLEND) { const k = 1 - sstep(PATHW * .6, PATHW + BLEND, best); Hm[j * NX + i] = lerp(Hm[j * NX + i], Math.max(bh, 2), k); }
  }
  // nehir yatakları
  const isRiver = new Uint8Array(NX * NZ), isLava = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = i * S, z = j * S;
    for (const L of G.RIVERS) { const d = lineD(x, z, L); if (d < 15) { isRiver[j * NX + i] = 1; Hm[j * NX + i] -= (1 - d / 15) * 7; } }
    for (const L of G.LAVA) { const d = lineD(x, z, L); if (d < 11) isLava[j * NX + i] = 1; }
  }
  const hAt = (x, z) => { const fx = clamp(x / S, 0, NX - 1.001), fz = clamp(z / S, 0, NZ - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; return lerp(lerp(Hm[j * NX + i], Hm[j * NX + i + 1], u), lerp(Hm[(j + 1) * NX + i], Hm[(j + 1) * NX + i + 1], u), v); };
  // renkler
  const COL = { meadow: hex('#62a845'), forest: hex('#3a8a36'), snow: hex('#eef5ff'), ancient: hex('#7fb054'), volcano: hex('#4a2c28'), town: hex('#bfa57a'), start: hex('#b8a582'), harbor: hex('#efd79a'), sea: hex('#d8c890') };
  const ROCK = { snow: hex('#8794ad'), ancient: hex('#8a7658'), forest: hex('#6e5c46'), volcano: hex('#2a1c1a'), town: hex('#9a8a70'), start: hex('#7a7064'), meadow: hex('#7a6a58'), harbor: hex('#c4a874'), sea: hex('#9a8a68') };
  const g = new Geo();
  const nAt = (i, j) => { const l = Hm[j * NX + Math.max(0, i - 1)], r = Hm[j * NX + Math.min(NX - 1, i + 1)], d = Hm[Math.max(0, j - 1) * NX + i], u = Hm[Math.min(NZ - 1, j + 1) * NX + i]; const n = [l - r, 2 * S, d - u], k = Math.hypot(...n); return n.map(v => v / k); };
  const colAt = (i, j) => {
    const k = j * NX + i, h = Hm[k], r = Rg[k], n = nAt(i, j), x = i * S, z = j * S, nz = fbm(x / 30, z / 30);
    let c = (COL[r] || COL.meadow).slice(), e = 0;
    if (r === 'meadow' || r === 'forest' || r === 'ancient') c = c.map((v, q) => v * (.85 + .3 * nz) + (q === 1 ? .02 : 0));
    if (r === 'snow' && h > 160) c = hex('#ffffff');
    if (n[1] < .72 && h > 4) { const band = .82 + .18 * Math.sin(h * .35 + nz * 3); c = (ROCK[r] || ROCK.meadow).map(v => v * band * (.85 + .3 * nz)); }
    if (r === 'town' && n[1] >= .72) { const cb = ((Math.floor(x / 9) + Math.floor(z / 9)) % 2) ? .94 : 1.04; c = c.map(v => v * cb); }
    if (h < 3 && h > -8 && r !== 'volcano') c = hex('#ead69c');
    if (h <= -8) c = hex('#cbb784').map(v => v * .8);
    if (isRiver[k] && h > -6) { c = hex('#3aa8e0'); e = .25; }
    if (isLava[k]) { c = hex('#ff5a1a'); e = 1; }
    if (r === 'volcano' && Math.hypot(x - VOLC_C[0], z - VOLC_C[1]) < 40 && h > 250) { c = hex('#ff6a1a'); e = 1; }
    return [c, e];
  };
  // arazi: köşe başına renk (yumuşak) + normal
  const base = g.v.length / 12;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const [c, e] = colAt(i, j); g.vert([i * S, Hm[j * NX + i], j * S], nAt(i, j), c, e); }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = base + j * NX + i, b = a + 1, c = a + NX, d = c + 1; g.tri(a, c, b); g.tri(b, c, d); }
  const terrainEnd = g.i.length;

  /* ---- yollar: araziyi izleyen şerit ---- */
  const PCOL = { town: hex('#e6dcc4'), start: hex('#d8cbaa'), forest: hex('#b38a56'), snow: hex('#f2f6ff'), ancient: hex('#e8d4a0'), volcano: hex('#5a4038'), harbor: hex('#c49a64'), meadow: hex('#d4b07c') };
  const regAt = (x, z) => A.regionAt(x, z);
  edges.forEach(([a, b]) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(2, Math.ceil(L / 10)), nx = -(b.y - a.y) / L, nz = (b.x - a.x) / L, col = PCOL[regAt((a.x + b.x) / 2, (a.y + b.y) / 2)] || PCOL.meadow, W = 15;
    for (let s = 0; s < steps; s++) {
      const u0 = s / steps, u1 = (s + 1) / steps, x0 = lerp(a.x, b.x, u0), z0 = lerp(a.y, b.y, u0), x1 = lerp(a.x, b.x, u1), z1 = lerp(a.y, b.y, u1);
      const P = (x, z, o) => [x + nx * o, Math.max(hAt(x + nx * o, z + nz * o), 0) + 1.6, z + nz * o];
      g.quad(P(x0, z0, -W), P(x0, z0, W), P(x1, z1, W), P(x1, z1, -W), col.map(v => v * (s % 2 ? 1 : .96)));
      // kenar taşları
      g.quad(P(x0, z0, W), P(x0, z0, W + 4), P(x1, z1, W + 4), P(x1, z1, W), col.map(v => v * .7));
      g.quad(P(x0, z0, -W - 4), P(x0, z0, -W), P(x1, z1, -W), P(x1, z1, -W - 4), col.map(v => v * .7));
    }
  });
  /* ---- köprüler (yol nehir/lav/yarık üstünden geçerken) ---- */
  const segInt = (p, q, r, s2) => { const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [s2[0] - r[0], s2[1] - r[1]], den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-9) return null; const t = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den, u = ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p[0] + d1[0] * t, p[1] + d1[1] * t] : null; };
  const bridges = [];
  [[G.RIVERS, 'w'], [G.LAVA, 's'], [[G.CHASM], 'w']].forEach(([lines, kind]) => lines.forEach(Ln => { for (let i = 1; i < Ln.length; i++) edges.forEach(([a, b]) => { const p = segInt([a.x, a.y], [b.x, b.y], Ln[i - 1], Ln[i]); if (p) bridges.push([p[0], p[1], Math.atan2(b.y - a.y, b.x - a.x), kind]); }); }));
  bridges.forEach(([x, z, an, kind]) => {
    const y = Math.max(hAt(x, z), 0) + 4, ry = -an, wood = hex(kind === 's' ? '#7a7068' : '#9a6a3a');
    g.box(x, y - 3, z, 52, 4, 36, wood, ry);
    for (const sd of [-1, 1]) { const ox = Math.sin(an) * 17 * sd, oz = -Math.cos(an) * 17 * sd; g.box(x - ox, y, z - oz, 52, 7, 3, wood.map(v => v * .8), ry); for (const e2 of [-1, 1]) g.cyl(x - ox + Math.cos(an) * 24 * e2, y, z - oz + Math.sin(an) * 24 * e2, 2.2, 2.2, 11, wood.map(v => v * .7), 5); }
  });

  /* ---- kareler: zemine gömülü yuvarlak taşlar + üstte simge dokusu ---- */
  const TYPES = Object.keys(opts.SPACES), atlas = document.createElement('canvas'), AS = 128; atlas.width = AS * TYPES.length; atlas.height = AS;
  { const ag = atlas.getContext('2d'); TYPES.forEach((t, k) => { const S0 = opts.SPACES[t], cx = k * AS + AS / 2; const gr = ag.createRadialGradient(cx - 14, AS / 2 - 16, 6, cx, AS / 2, AS * .46); gr.addColorStop(0, opts.shade(S0.col, .55)); gr.addColorStop(1, S0.col); ag.fillStyle = gr; ag.beginPath(); ag.arc(cx, AS / 2, AS * .46, 0, TAU); ag.fill(); ag.lineWidth = 7; ag.strokeStyle = 'rgba(255,255,255,.9)'; ag.stroke(); ag.font = `${AS * .5}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ag.textAlign = 'center'; ag.textBaseline = 'middle'; ag.fillText(S0.icon, cx, AS / 2 + 4); }); }
  const RIM = { town: '#8a7a60', start: '#ffd34a', forest: '#4a6a3a', snow: '#7ab8e0', ancient: '#b08a3a', volcano: '#ff6a2a', harbor: '#6b4a2a', meadow: '#7a6a40' };
  const tileTop = [];
  B.nodes.forEach(n => {
    const y = Math.max(nodeH[n.id], 0) + 2, r = n.t === 's' || n.t === 'S' ? 33 : 27, reg = regAt(n.x, n.y), rim = hex(RIM[reg] || '#7a6a40');
    g.cyl(n.x, y - 3, n.y, r + 3, r + 1, 7, rim, 14, reg === 'volcano' ? .35 : 0, false);
    const ti = TYPES.indexOf(n.t), top = y + 4, N = 20, cv = g.vert([n.x, top + .5, n.y], [0, 1, 0], [1, 1, 1], 0, [(ti + .5) / TYPES.length, .5]);
    const ring = []; for (let k = 0; k <= N; k++) { const a = k / N * TAU; ring.push(g.vert([n.x + Math.cos(a) * r, top, n.y + Math.sin(a) * r], [0, 1, 0], [1, 1, 1], 0, [(ti + .5 + Math.cos(a) * .48) / TYPES.length, .5 + Math.sin(a) * .48])); }
    for (let k = 0; k < N; k++) g.tri(cv, ring[k + 1], ring[k]);
    tileTop[n.id] = top;
  });

  /* ---- modeller ---- */
  const C = hex;
  const okAt = (x, z, m) => { for (const n of B.nodes) if (Math.hypot(n.x - x, n.y - z) < m) return false; for (const [a, b] of edges) { const vx = b.x - a.x, vz = b.y - a.y, L = vx * vx + vz * vz, u = clamp(((x - a.x) * vx + (z - a.y) * vz) / (L || 1), 0, 1); if (Math.hypot(x - a.x - u * vx, z - a.y - u * vz) < m * .8) return false; } return true; };
  const Y = (x, z) => hAt(x, z);
  const tree = (x, z, s, col, seed) => { const y = Y(x, z); g.cyl(x, y, z, 3.5 * s, 2.5 * s, 18 * s, C('#6b4423'), 6); g.ball(x, y + 30 * s, z, 15 * s, col, 1, 0, .25, seed); g.ball(x + 7 * s, y + 24 * s, z + 5 * s, 10 * s, col.map(v => v * .9), 1, 0, .25, seed + 3); };
  const pine = (x, z, s, snow) => { const y = Y(x, z); g.cyl(x, y, z, 2.5 * s, 2 * s, 8 * s, C('#5a3a22'), 5); [[8, 14, 18], [20, 11, 15], [30, 8, 12]].forEach(([yy, r, h]) => { g.cyl(x, y + yy * s, z, r * s, 0, h * s, C('#2f6b45'), 7, 0, false); if (snow) g.cyl(x, y + (yy + h * .55) * s, z, r * .5 * s, 0, h * .45 * s, C('#ffffff'), 7, 0, false); }); };
  const palm = (x, z, s) => { const y = Y(x, z); for (let k = 0; k < 6; k++) g.cyl(x + k * 1.5 * s, y + k * 6 * s, z, 2.6 * s, 2.3 * s, 6.5 * s, C('#8a5a2a'), 5); const tx = x + 9 * s, ty = y + 38 * s; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.flat([tx, ty, z], [tx + Math.cos(a) * 22 * s, ty - 6 * s, z + Math.sin(a) * 22 * s], [tx + Math.cos(a + .35) * 14 * s, ty - 2 * s, z + Math.sin(a + .35) * 14 * s], C(k % 2 ? '#2f9a4a' : '#3fb85a')); g.flat([tx, ty, z], [tx + Math.cos(a + .35) * 14 * s, ty - 2 * s, z + Math.sin(a + .35) * 14 * s], [tx + Math.cos(a) * 22 * s, ty - 6 * s, z + Math.sin(a) * 22 * s], C(k % 2 ? '#2f9a4a' : '#3fb85a')); } };
  const house = (x, z, w, d, h, wall, roof, ry) => { w *= 1.25; d *= 1.25; h *= 1.35;
    const y = Y(x, z); g.box(x, y - 2, z, w, h + 2, d, C(wall), ry);
    // beşik çatı
    const c = Math.cos(ry), sn = Math.sin(ry), P = (dx, dy, dz) => [x + dx * c + dz * sn, y + h + dy, z - dx * sn + dz * c], rc = C(roof), hw = w / 2 + 3, hd = d / 2 + 3, rh = Math.min(w, d) * .55;
    g.quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, rh, 0), P(-hw, rh, 0), rc); g.quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, rh, 0), P(hw, rh, 0), rc.map(v => v * .8));
    g.flat(P(-hw + 3, 0, -hd + 3), P(-hw + 3, 0, hd - 3), P(-hw + 3, rh, 0), C(wall).map(v => v * .9)); g.flat(P(hw - 3, 0, hd - 3), P(hw - 3, 0, -hd + 3), P(hw - 3, rh, 0), C(wall).map(v => v * .85));
    // kapı ve pencereler (ön yüz: +z)
    const F = (dx, dy, w2, h2, col, e) => { const z0 = d / 2 + .4; g.quad(P(dx - w2 / 2, dy - h - 0, z0), P(dx + w2 / 2, dy - h, z0), P(dx + w2 / 2, dy - h + h2, z0), P(dx - w2 / 2, dy - h + h2, z0), C(col), e); };
    F(0, 0, 7, 11, '#5a3418'); F(-w * .3, h * .5, 6, 6, '#ffd77a', .5); F(w * .3, h * .5, 6, 6, '#ffd77a', .5);
    g.box(x + (w * .25) * c, y + h + rh * .3, z - (w * .25) * sn, 5, rh * .9, 5, C('#7a6a5a'), ry);
  };
  /* kasaba */
  const twX = 935, twZ = 445, ty0 = Y(twX, twZ);
  g.box(twX, ty0 - 2, twZ, 40, 150, 40, C('#cdb892')); g.box(twX, ty0 + 148, twZ, 46, 8, 46, C('#a89474'));
  g.cyl(twX, ty0 + 156, twZ, 31, 0, 60, C('#c0583a'), 4, 0, false, Math.PI / 4);
  g.cyl(twX, ty0 + 110, twZ + 20.5, 14, 14, .8, C('#fff8e6'), 16, 0, true, 0); // saat yüzü (ön)
  for (const sx of [0]) { void sx; }
  const clockFace = (zz) => { const N = 16, cy2 = ty0 + 112; const cIdx = g.vert([twX, cy2, zz], [0, 0, 1], C('#fff8e6'), .2); const rr = []; for (let k = 0; k <= N; k++) { const a = k / N * TAU; rr.push(g.vert([twX + Math.cos(a) * 13, cy2 + Math.sin(a) * 13, zz], [0, 0, 1], C('#fff8e6'), .2)); } for (let k = 0; k < N; k++) g.tri(cIdx, rr[k], rr[k + 1]); };
  clockFace(twZ + 20.6);
  g.box(twX, ty0 + 104, twZ + 21, 2, 11, 1, C('#2a1a0a')); g.box(twX + 3, ty0 + 110, twZ + 21, 8, 2, 1, C('#2a1a0a'));
  const fx = 650, fz = 565, fy = Y(fx, fz); g.cyl(fx, fy, fz, 34, 34, 6, C('#bfb6a6'), 16); g.cyl(fx, fy + 6, fz, 28, 28, .5, C('#4ab0e8'), 16, .3); g.cyl(fx, fy, fz, 5, 5, 24, C('#d8cfbe'), 8); g.cyl(fx, fy + 22, fz, 12, 10, 3, C('#d8cfbe'), 10);
  [[650, 430, 44, 34, 30, '#f2e2c4', '#c0583a', .1], [725, 385, 40, 30, 34, '#e8d4b0', '#b5482a', -.1], [600, 470, 38, 30, 28, '#efdcc0', '#3a7ab8', .2], [1010, 440, 44, 32, 30, '#e6d0aa', '#c0583a', -.15], [640, 655, 44, 30, 30, '#f2e2c4', '#3a7ab8', .05], [990, 650, 42, 32, 34, '#e8d4b0', '#c0583a', -.05], [720, 690, 40, 30, 28, '#efdcc0', '#b5482a', .1], [905, 690, 44, 30, 32, '#f2e2c4', '#2f8a5a', -.1], [1000, 580, 38, 30, 28, '#efdcc0', '#8a5aa8', .15], [560, 610, 30, 26, 24, '#e6d0aa', '#c0583a', 0]].forEach(([x, z, w, d, h, wa, ro, ry]) => { if (okAt(x, z, 40)) house(x, z, w, d, h, wa, ro, ry); });
  [[740, 580, '#e8222e'], [880, 470, '#2f7bff'], [875, 590, '#ffc21a'], [745, 462, '#2bd96b']].forEach(([x, z, col]) => { if (!okAt(x, z, 32)) return; const y = Y(x, z); g.box(x, y, z, 30, 12, 16, C('#8a5a2a')); for (const sx of [-13, 13]) g.cyl(x + sx, y, z - 7, 1.5, 1.5, 28, C('#5a3a1a'), 4); g.box(x, y + 27, z - 2, 34, 3, 22, C(col)); });
  /* değirmen gövdesi (kanatlar canlı) */
  const wmX = 1056, wmZ = 640, wmY = Y(wmX, wmZ); g.cyl(wmX, wmY, wmZ, 16, 11, 60, C('#e8dcc4'), 8); g.cyl(wmX, wmY + 60, wmZ, 13, 0, 18, C('#9a4028'), 8, 0, false);
  /* orman: dev ağaç, ağaçlar, mantarlar */
  { const x = 150, z = 345, y = Y(x, z); g.cyl(x, y, z, 30, 18, 120, C('#5a3a22'), 9); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.cyl(x + Math.cos(a) * 26, y, z + Math.sin(a) * 26, 9, 3, 30, C('#4a2e1a'), 5); } [[0, 150, 0, 62], [-48, 128, 20, 44], [50, 132, 10, 46], [-22, 182, -20, 40], [24, 178, 24, 42], [0, 200, 0, 34]].forEach(([dx, dy, dz, r], k) => g.ball(x + dx, y + dy, z + dz, r, C(k % 2 ? '#2f7a33' : '#3d9440'), .85, 0, .22, 11 + k)); g.cyl(x, y + 26, z + 29, 12, 12, .8, C('#6ad8ff'), 12, 1); g.box(x + 40, y + 96, z, 34, 22, 30, C('#8a5a2a')); g.cyl(x + 40, y + 118, z, 26, 0, 16, C('#b5482a'), 4, 0, false, Math.PI / 4); }
  const R = mulberry(31);
  for (let i = 0, k = 0; i < 400 && k < 46; i++) { const x = 100 + R() * 500, z = 140 + R() * 560; if (A.regionAt(x, z) !== 'forest' || !okAt(x, z, 36) || Math.hypot(x - 150, z - 345) < 90) continue; k++; tree(x, z, .9 + R() * .5, C(['#3d9440', '#2f8a3a', '#4aa64a', '#3a8a5a', '#55a83a'][k % 5]), k * 7 + 1); }
  for (let i = 0, k = 0; i < 300 && k < 16; i++) { const x = 100 + R() * 500, z = 150 + R() * 540; if (A.regionAt(x, z) !== 'forest' || !okAt(x, z, 26)) continue; k++; const y = Y(x, z), col = C(['#b14dff', '#ff4fa2', '#7a5aff'][k % 3]); g.cyl(x, y, z, 2.5, 2.5, 9, C('#f2e6d6'), 6); g.cyl(x, y + 8, z, 9, 0, 7, col, 8, .45, false); }
  /* meyve ağaçları ve çalılar çayırlara */
  for (let i = 0, k = 0; i < 600 && k < 24; i++) { const x = 120 + R() * 1400, z = 120 + R() * 900; if (A.regionAt(x, z) !== 'meadow' || !okAt(x, z, 34) || Y(x, z) < 8) continue; k++; if (k % 3) tree(x, z, .8 + R() * .4, C(['#5ab84a', '#6abf3a', '#4aa64a'][k % 3]), k * 13); else g.ball(x, Y(x, z) + 4, z, 8 + R() * 5, C('#4a9a3a'), .6, 0, .3, k); }
  /* karlı dağlar: buz kalesi ve çamlar */
  { const x = 870, z = 76, y = Y(x, z) - 4, ice = C('#bfe6ff'), roof = C('#3d8ee0'); g.box(x, y, z, 190, 50, 50, ice, 0, .12); for (let k = 0; k < 9; k++) g.box(x - 90 + k * 22.5, y + 50, z + 22, 12, 8, 6, ice, 0, .12); [[-95, 100, 16], [95, 100, 16], [-45, 130, 14], [45, 130, 14], [0, 160, 18]].forEach(([dx, h, r]) => { g.cyl(x + dx, y, z, r, r, h, ice, 8, .12); g.cyl(x + dx, y + h, z, r + 3, 0, r * 2.4, roof, 8, .05, false); }); g.box(x, y, z + 25.5, 26, 34, 1, C('#2a5a9a')); }
  const S2 = mulberry(41);
  for (let i = 0, k = 0; i < 400 && k < 30; i++) { const x = 560 + S2() * 540, z = 40 + S2() * 230; if (A.regionAt(x, z) !== 'snow' || !okAt(x, z, 30) || Math.abs(x - 870) < 120 && z < 110) continue; k++; pine(x, z, 1 + S2() * .5, true); }
  /* antik krallık: tapınak, heykeller, sütunlar */
  { const x = 1270, z = 196, y = Y(x, z) - 2, st = C('#e2cc94'); for (let k = 0; k < 4; k++) g.box(x, y + k * 8, z + 6 - k * 3, 200 - k * 18, 8, 110 - k * 14, st.map(v => v * (k % 2 ? .95 : 1))); const top = y + 32; for (let k = 0; k < 6; k++) g.cyl(x - 70 + k * 28, top, z + 22, 6, 6, 70, C('#efe2bc'), 8); g.box(x, top, z - 10, 150, 72, 40, st.map(v => v * .9)); g.box(x, top + 70, z + 6, 170, 10, 80, st); const P = (dx, dy, dz) => [x + dx, top + 80 + dy, z + 6 + dz]; g.quad(P(-85, 0, 40), P(85, 0, 40), P(0, 36, 40), P(0, 36, 40), st); g.flat(P(-85, 0, 40), P(85, 0, 40), P(0, 36, 40), st); g.quad(P(-85, 0, 40), P(0, 36, 40), P(0, 36, -40), P(-85, 0, -40), st.map(v => v * .85)); g.quad(P(0, 36, 40), P(85, 0, 40), P(85, 0, -40), P(0, 36, -40), st.map(v => v * .8)); g.cyl(x, top + 94, z + 47, 9, 9, .6, C('#ffd34a'), 12, .8); }
  [[1150, 120], [1390, 220]].forEach(([x, z]) => { if (!okAt(x, z, 30)) return; const y = Y(x, z); g.box(x, y, z, 24, 14, 24, C('#bfae8a')); g.box(x, y + 14, z, 14, 40, 12, C('#a9a08c')); g.ball(x, y + 62, z, 9, C('#b8af9a'), 1, 0, .1, 3); });
  const A2 = mulberry(53);
  for (let i = 0, k = 0; i < 300 && k < 14; i++) { const x = 1120 + A2() * 330, z = 70 + A2() * 290; if (A.regionAt(x, z) !== 'ancient' || !okAt(x, z, 28) || Math.hypot(x - 1270, z - 196) < 120) continue; k++; const y = Y(x, z); if (k % 3) { g.cyl(x, y, z, 6, 6, k % 2 ? 26 : 44, C('#dccca4'), 8); } else tree(x, z, 1, C('#3a9a4a'), k); }
  /* volkan: kulübeler, meşale direkleri */
  const hut = (x, z, roof) => { if (!okAt(x, z, 34)) return; const y = Y(x, z); for (const [dx, dz] of [[-14, -10], [14, -10], [-14, 10], [14, 10]]) g.cyl(x + dx, y - 2, z + dz, 2, 2, 10, C('#4a2a10'), 4); g.box(x, y + 8, z, 34, 20, 26, C('#8a5a2a')); g.cyl(x, y + 28, z, 26, 0, 16, C(roof), 4, 0, false, Math.PI / 4); };
  [[1340, 690], [1500, 880], [1530, 610]].forEach(([x, z]) => hut(x, z, '#5a2a1a'));
  /* liman: palmiyeler, kulübeler, iskeleler, deniz feneri, kayalar */
  const H2 = mulberry(67);
  for (let i = 0, k = 0; i < 400 && k < 14; i++) { const x = 80 + H2() * 580, z = 720 + H2() * 330; if (A.regionAt(x, z) !== 'harbor' || !okAt(x, z, 34) || Y(x, z) < 3) continue; k++; palm(x, z, 1 + H2() * .3); }
  [[560, 900, '#3a6aa8'], [180, 900, '#8a5a2a']].forEach(([x, z, r]) => hut(x, z, r));
  [[600, 1062, 40, 70], [420, 1044, 30, 80], [250, 1026, 30, 70], [560, 770, 60, 18], [470, 626, 18, 46]].forEach(([x, z, w, d]) => { g.box(x, 3, z, w, 3, d, C('#9a6a3a')); for (let k = -1; k <= 1; k += 2) for (let q = 0; q < 3; q++) g.cyl(x + k * w / 2, -8, z - d / 2 + q * d / 2, 2.4, 2.4, 14, C('#5a3418'), 5); });
  { const x = 70, z = 1012, y = Math.max(Y(x, z), 0); g.ball(x, y - 10, z, 34, C('#6b6a72'), .5, 0, .3, 9); for (let k = 0; k < 6; k++) g.cyl(x, y + 4 + k * 20, z, 15 - k * 1.2, 15 - (k + 1) * 1.2, 20, C(k % 2 ? '#e8222e' : '#ffffff'), 10); g.cyl(x, y + 124, z, 10, 10, 16, C('#ffe59a'), 10, 1); g.cyl(x, y + 140, z, 13, 0, 14, C('#3a3a40'), 10, 0, false); }
  [[30, 300], [24, 620], [1590, 160], [1590, 900], [1250, 1080], [990, 1090], [140, 1060], [1430, 1050], [40, 880], [1560, 1040], [330, 1080]].forEach(([x, z], k) => g.ball(x, -6, z, 18 + (k % 3) * 8, C('#6b6a72'), .9, 0, .35, k + 2));
  /* başlangıç: bayrak direkleri ve tabela */
  { [[690, 962, '#e8222e'], [910, 962, '#2f7bff']].forEach(([x, z, col]) => { const y = Y(x, z); g.cyl(x, y, z, 2.5, 2.5, 80, C('#4a3a2a'), 6); g.box(x + 12, y + 50, z, 22, 28, 1.5, C(col)); g.cyl(x, y + 80, z, 4, 4, 4, C('#ffd34a'), 6, .5); }); const y = Y(800, 1040); g.box(800, y, 1040, 4, 26, 4, C('#6b5a44')); g.box(800, y + 24, 1040, 140, 26, 4, C('#7a2a3a')); }
  // meşaleler
  const torches = [[690, 900], [910, 900], [1300, 900], [1360, 420], [600, 980], [760, 520], [1210, 560]];
  torches.forEach(([x, z]) => { const y = Y(x, z); g.cyl(x, y, z, 2, 2, 26, C('#3a2a1a'), 5); g.cyl(x, y + 26, z, 4, 5, 5, C('#5a4a3a'), 6); });

  const staticEnd = g.i.length;
  /* ---- canlı parçalar (ayrı ağlar) ---- */
  const blades = new Geo(); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU, c = Math.cos(a), s = Math.sin(a); const P = (r, w) => [c * r - s * w, s * r + c * w, 0]; blades.quad(P(4, -5), P(48, -6), P(48, 6), P(4, 5), C('#f6efe0')); blades.quad(P(4, 5), P(48, 6), P(48, -6), P(4, -5), C('#e6dfd0')); } blades.box(0, -4, -2, 8, 8, 6, C('#5a3a1a'));
  const ship = new Geo(); { const hull = C('#6b3f1f'); ship.box(0, 0, 0, 160, 22, 46, hull); ship.box(70, 4, 0, 30, 26, 40, hull.map(v => v * 1.05)); ship.box(-74, 6, 0, 24, 34, 44, hull.map(v => v * .95)); ship.box(0, 22, 0, 158, 3, 44, C('#a8783e')); [[-30, 120, 60], [30, 140, 70]].forEach(([dx, h, w]) => { ship.cyl(dx, 22, 0, 3, 2.5, h, C('#4a2a10'), 6); ship.box(dx, 22 + h * .3, 4, 6, h * .6, w, C('#1e1e24'), Math.PI / 2); }); ship.box(30, 22 + 105, 4, 1, 22, 22, C('#f2ede0'), Math.PI / 2); for (let k = -60; k <= 60; k += 30) ship.cyl(k, 11, 23.5, 4, 4, 1, C('#1a0e06'), 8); }

  return { g, terrainEnd, staticEnd, blades, ship, hAt, tileTop, nodeH, NX, NZ, S, Hm, atlas, wm: [wmX, wmY + 66, wmZ + 12], shipPos: [468, 0, 712], volc: [VOLC_C[0], 300, VOLC_C[1]], torches: torches.map(([x, z]) => [x, Y(x, z) + 30, z]), lighthouse: [70, Math.max(Y(70, 1012), 0) + 132, 1012] };
}
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------- çizici ---------------- */
function compile(gl, vs, fs) { const p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
function upload(gl, geo, from = 0, to) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
  const st = 48; [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36], [4, 2, 40]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, o); });
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); const idx = new Uint32Array(geo.i.slice(from, to == null ? geo.i.length : to)); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null); return { vao, n: idx.length };
}
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

class World {
  constructor(canvas, A, B, opts) {
    this.cv = canvas; this.A = A; this.B = B;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 yok');
    this.W = build(A, B, opts);
    this.prog = compile(gl, VS, FS); this.progSh = compile(gl, VS_SH, FS_SH); this.progW = compile(gl, VS_W, FS_W);
    this.mesh = upload(gl, this.W.g); this.blades = upload(gl, this.W.blades); this.ship = upload(gl, this.W.ship);
    // su
    const wv = [], wi = [], N = 80; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) wv.push(-800 + i * 3200 / N, 0, -800 + j * 2700 / N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; wi.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    this.water = gl.createVertexArray(); gl.bindVertexArray(this.water); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wv), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(wi), gl.STATIC_DRAW); this.waterN = wi.length; gl.bindVertexArray(null);
    // dokular: simge atlası, yükseklik (su derinliği için), gölge haritası
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.W.atlas); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    { const { NX, NZ, Hm } = this.W, d = new Uint8Array(NX * NZ); for (let k = 0; k < d.length; k++) d[k] = clamp(Math.round((Hm[k] + 60) / 400 * 255), 0, 255); this.htex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.htex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NX, NZ, 0, gl.RED, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    this.SHS = 2048; this.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.SHS, this.SHS, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sun = [-.45, .78, .42], sl = Math.hypot(...sun); this.sun = sun.map(v => v / sl);
    const c = [800, 0, 550], e = [c[0] + this.sun[0] * 1400, this.sun[1] * 1400, c[2] + this.sun[2] * 1400];
    this.L = M4.mul(M4.ortho(-1050, 1050, -900, 900, 200, 2800), M4.look(e, c, [0, 1, 0]));
    this.shDirty = true; this.VP = IDENT; this.eye = [0, 0, 0];
    this.u = n => gl.getUniformLocation(this.prog, n);
  }
  modelMats(t) {
    const W = this.W;
    const bl = M4.mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, W.wm[0], W.wm[1], W.wm[2], 1], [Math.cos(t * .7), Math.sin(t * .7), 0, 0, -Math.sin(t * .7), Math.cos(t * .7), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const sp = M4.mul(M4.trs([W.shipPos[0], W.shipPos[1] - 6 + Math.sin(t * .9) * 1.5, W.shipPos[2]], .3 + Math.sin(t * .5) * .02, .8), [1, 0, 0, 0, 0, Math.cos(Math.sin(t * .8) * .03), Math.sin(Math.sin(t * .8) * .03), 0, 0, -Math.sin(Math.sin(t * .8) * .03), Math.cos(Math.sin(t * .8) * .03), 0, 0, 0, 0, 1]);
    return { bl, sp };
  }
  drawShadow(mm) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.viewport(0, 0, this.SHS, this.SHS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(this.progSh);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progSh, 'uL'), false, this.L);
    const M = gl.getUniformLocation(this.progSh, 'uM');
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    gl.uniformMatrix4fv(M, false, IDENT); gl.bindVertexArray(this.mesh.vao); gl.drawElements(gl.TRIANGLES, this.mesh.n, gl.UNSIGNED_INT, 0);
    gl.uniformMatrix4fv(M, false, mm.sp); gl.bindVertexArray(this.ship.vao); gl.drawElements(gl.TRIANGLES, this.ship.n, gl.UNSIGNED_INT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // kamera: hedef (dünya x,z), görüş genişliği (dünya birimi), yaw
  setCam(tx, tz, viewW, yaw, w, h) {
    const fov = 0.62, asp = w / Math.max(1, h), pitch = 0.84;
    const hf = 2 * Math.atan(Math.tan(fov / 2) * asp), d = clamp((viewW / 2) / Math.tan(hf / 2) * 1.02, 180, 2600);
    const ty = Math.max(this.W.hAt(tx, tz), 0);
    const e = [tx + Math.sin(yaw) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, tz + Math.cos(yaw) * Math.cos(pitch) * d];
    this.eye = e; this.P = M4.persp(fov, asp, 20, 6000); this.V = M4.look(e, [tx, ty, tz], [0, 1, 0]); this.VP = M4.mul(this.P, this.V); this.iVP = M4.inv(this.VP); this.vw = w; this.vh = h; this.dist = d;
  }
  render(t) {
    const gl = this.gl, cv = this.cv, mm = this.modelMats(t);
    if (this.shDirty) { this.drawShadow(mm); this.shDirty = false; }
    gl.viewport(0, 0, cv.width, cv.height);
    const fog = [.62, .78, .92]; gl.clearColor(.55, .74, .9, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    gl.disable(gl.CULL_FACE);   // birleştirilmiş low-poly parçalarda yön karışık olabilir
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u('uVP'), false, this.VP); gl.uniformMatrix4fv(this.u('uL'), false, this.L); gl.uniform3fv(this.u('uSun'), this.sun); gl.uniform3fv(this.u('uEye'), this.eye); gl.uniform3fv(this.u('uFog'), fog);
    gl.uniform1f(this.u('uT'), t); gl.uniform1f(this.u('uFogN'), this.dist * 1.1); gl.uniform1f(this.u('uFogF'), this.dist * 3.2);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.u('uTex'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.uniform1i(this.u('uShadow'), 1); gl.uniform1i(this.u('uUseSh'), 1);
    gl.uniformMatrix4fv(this.u('uM'), false, IDENT); gl.bindVertexArray(this.mesh.vao); gl.drawElements(gl.TRIANGLES, this.mesh.n, gl.UNSIGNED_INT, 0);
    gl.uniformMatrix4fv(this.u('uM'), false, mm.bl); gl.bindVertexArray(this.blades.vao); gl.drawElements(gl.TRIANGLES, this.blades.n, gl.UNSIGNED_INT, 0);
    gl.uniformMatrix4fv(this.u('uM'), false, mm.sp); gl.bindVertexArray(this.ship.vao); gl.drawElements(gl.TRIANGLES, this.ship.n, gl.UNSIGNED_INT, 0);
    // su
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(this.progW); const U = n => gl.getUniformLocation(this.progW, n);
    gl.uniformMatrix4fv(U('uVP'), false, this.VP); gl.uniform1f(U('uT'), t); gl.uniform3fv(U('uEye'), this.eye); gl.uniform3fv(U('uSun'), this.sun); gl.uniform3fv(U('uFog'), fog); gl.uniform1f(U('uFogN'), this.dist * 1.1); gl.uniform1f(U('uFogF'), this.dist * 3.2);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.htex); gl.uniform1i(U('uDepthH'), 2);
    gl.bindVertexArray(this.water); gl.drawElements(gl.TRIANGLES, this.waterN, gl.UNSIGNED_INT, 0);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  // dünya (x, z) + yükseklik → ekran (css px) ve o derinlikte 1 dünya biriminin piksel karşılığı
  project(x, z, dy = 0) {
    const y = (this.W.hAt(x, z) > 0 ? this.W.hAt(x, z) : 0) + dy, p = M4.xf(this.VP, [x, y, z]);
    const sx = (p[0] * .5 + .5) * this.vw, sy = (1 - (p[1] * .5 + .5)) * this.vh;
    const s = (this.P[5] * .5 * this.vh) / Math.max(1, p[3]);
    return [sx, sy, s, p[3]];
  }
  tileY(n) { return this.W.tileTop[n] || 0; }
  pick(cx, cy) {
    const nx = cx / this.vw * 2 - 1, ny = 1 - cy / this.vh * 2, a = M4.xf(this.iVP, [nx, ny, -1]), b = M4.xf(this.iVP, [nx, ny, 1]);
    let h = 30;
    for (let k = 0; k < 6; k++) { const t = (h - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; h = Math.max(this.W.hAt(x, z), 0); if (k === 5) return [x, z]; }
    return [0, 0];
  }
  dispose() { const gl = this.gl; try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch { /* */ } }
}

window.PT3D = {
  ok: (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } })(),
  create(canvas, A, B, opts) { return new World(canvas, A, B, opts); },
  _M4: M4
};
})();
