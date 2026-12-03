/* =====================================================================
   Parti Tahtası · Mini oyun 3D motoru (WebGL2)
   Yokuş Trafiği ve Yılan Yarışı'nı gerçek 3D sahnede çizer:
   • yön ışığı + gökyüzü/yer ortam ışığı, PCF yumuşak gölge haritası, mesafe sisi
   • düşük poligonlu modeller (araçlar, ağaçlar, evler, korkuluklar, elmalar)
   • yılan gövdesi: yoldan üretilen kesintisiz, pullu tüp
   • piyonlar: 2D karakter çizimi her kare dokuya basılıp 3D'de ayakta duran pano olarak çizilir
   Oyun mantığı partitahtasi_mini.js'te kalır; burası yalnız görüntü. WebGL2 yoksa oyunlar 2D çizime döner.
   ===================================================================== */
(() => {
'use strict';
const MINI = window.__PTMINI; if (!MINI) return;
const { D, shade, drawPawn, emoji, FONT_B } = MINI;
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (h, k = 1) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [((n >> 16) & 255) / 255 * k, ((n >> 8) & 255) / 255 * k, (n & 255) / 255 * k]; };
function srnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------------------------------------------------------- matris yardımcıları (sütun öncelikli) */
const M4 = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  ortho(l, r, b, t, n, f) { return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]; },
  look(e, c, u) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; const zl = Math.hypot(...z); z = z.map(v => v / zl);
    let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; const xl = Math.hypot(...x); x = x.map(v => v / xl);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x, e), -d(y, e), -d(z, e), 1];
  },
  // T * Ry * Rx * S(s)
  trs(x, y, z, ry = 0, rx = 0, s = 1) { const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx); return [cy * s, 0, -sy * s, 0, sy * sx * s, cx * s, cy * sx * s, 0, sy * cx * s, -sx * s, cy * cx * s, 0, x, y, z, 1]; }
};

/* ---------------------------------------------------------------- mesh oluşturucu */
class MB {
  constructor() { this.d = []; }
  v(p, n, c) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], c[3] == null ? 1 : c[3]); }
  tri(a, b, c, col, n) { if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n); if (l < 1e-9) n = [0, 1, 0]; else { n = n.map(v => v / l); if (n[1] < -.999) n = n.map(v => -v); } } this.v(a, n, col); this.v(b, n, col); this.v(c, n, col); }
  quad(a, b, c, d, col, ca, cb, cc, cd) { // köşe renkleri isteğe bağlı
    if (ca) { const n = this._n(a, b, c); this.v(a, n, ca); this.v(b, n, cb); this.v(c, n, cc); this.v(a, n, ca); this.v(c, n, cc); this.v(d, n, cd); return; }
    this.tri(a, b, c, col); this.tri(a, c, d, col);
  }
  _n(a, b, c) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n); if (l < 1e-9) return [0, 1, 0]; n = n.map(v => v / l); if (n[1] < 0) n = n.map(v => -v); return n; }
  // eksene hizalı kutu (isteğe bağlı Y ekseni dönüşü ve X eğimi)
  box(cx, cy, cz, w, h, d, col, ry = 0, rx = 0) {
    const m = M4.trs(cx, cy, cz, ry, rx), P = (x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    const N = (x, y, z) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
    const X = w / 2, Y = h / 2, Z = d / 2, c = col.length === 3 ? [...col, 1] : col;
    const F = (n, pts, k) => { const nn = N(...n), cc = [c[0] * k, c[1] * k, c[2] * k, c[3]]; const p = pts.map(q => P(...q)); this.v(p[0], nn, cc); this.v(p[1], nn, cc); this.v(p[2], nn, cc); this.v(p[0], nn, cc); this.v(p[2], nn, cc); this.v(p[3], nn, cc); };
    F([0, 1, 0], [[-X, Y, -Z], [X, Y, -Z], [X, Y, Z], [-X, Y, Z]], 1);
    F([0, -1, 0], [[-X, -Y, -Z], [-X, -Y, Z], [X, -Y, Z], [X, -Y, -Z]], 1);
    F([0, 0, 1], [[-X, -Y, Z], [-X, Y, Z], [X, Y, Z], [X, -Y, Z]], 1);
    F([0, 0, -1], [[-X, -Y, -Z], [X, -Y, -Z], [X, Y, -Z], [-X, Y, -Z]], 1);
    F([1, 0, 0], [[X, -Y, -Z], [X, -Y, Z], [X, Y, Z], [X, Y, -Z]], 1);
    F([-1, 0, 0], [[-X, -Y, -Z], [-X, Y, -Z], [-X, Y, Z], [-X, -Y, Z]], 1);
  }
  // elipsoit (yumuşak normaller)
  sphere(cx, cy, cz, rx, ry, rz, col, seg = 12, ring = 8, rot = 0) {
    const c = col.length === 3 ? [...col, 1] : col, cs = Math.cos(rot), sn = Math.sin(rot);
    const pt = (i, j) => { const th = i / seg * TAU, ph = j / ring * Math.PI - Math.PI / 2, x = Math.cos(ph) * Math.cos(th), y = Math.sin(ph), z = Math.cos(ph) * Math.sin(th); const lx = x * rx, lz = z * rz; let nx = x / rx, ny = y / ry, nz = z / rz; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; return [[cx + lx * cs - lz * sn, cy + y * ry, cz + lx * sn + lz * cs], [nx * cs - nz * sn, ny, nx * sn + nz * cs]]; };
    for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const a = pt(i, j), b = pt(i + 1, j), d = pt(i + 1, j + 1), e = pt(i, j + 1); this.v(a[0], a[1], c); this.v(b[0], b[1], c); this.v(d[0], d[1], c); this.v(a[0], a[1], c); this.v(d[0], d[1], c); this.v(e[0], e[1], c); }
  }
  // dikey silindir / koni (r1 alt, r2 üst)
  cyl(cx, cy, cz, r1, r2, h, col, seg = 10, cap = true) {
    const c = col.length === 3 ? [...col, 1] : col, sl = (r1 - r2) / h;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, n0 = [Math.cos(a0), sl, Math.sin(a0)], n1 = [Math.cos(a1), sl, Math.sin(a1)];
      const p00 = [cx + Math.cos(a0) * r1, cy, cz + Math.sin(a0) * r1], p10 = [cx + Math.cos(a1) * r1, cy, cz + Math.sin(a1) * r1], p01 = [cx + Math.cos(a0) * r2, cy + h, cz + Math.sin(a0) * r2], p11 = [cx + Math.cos(a1) * r2, cy + h, cz + Math.sin(a1) * r2];
      this.v(p00, n0, c); this.v(p10, n1, c); this.v(p11, n1, c); this.v(p00, n0, c); this.v(p11, n1, c); this.v(p01, n0, c);
      if (cap && r2 > 0) { this.v([cx, cy + h, cz], [0, 1, 0], c); this.v(p01, [0, 1, 0], c); this.v(p11, [0, 1, 0], c); }
    }
  }
  // yatay tekerlek (X eksenine paralel silindir)
  wheel(cx, cy, cz, r, w, col, seg = 10) {
    const c = col.length === 3 ? [...col, 1] : col, hub = [.75, .75, .78, 1];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, y0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, y1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
      const n0 = [0, Math.cos(a0), Math.sin(a0)], n1 = [0, Math.cos(a1), Math.sin(a1)];
      const A = [cx - w / 2, cy + y0, cz + z0], B = [cx - w / 2, cy + y1, cz + z1], C = [cx + w / 2, cy + y1, cz + z1], E = [cx + w / 2, cy + y0, cz + z0];
      this.v(A, n0, c); this.v(B, n1, c); this.v(C, n1, c); this.v(A, n0, c); this.v(C, n1, c); this.v(E, n0, c);
      [-1, 1].forEach(sd => { const x = cx + sd * w / 2, n = [sd, 0, 0]; this.v([x, cy, cz], n, hub); this.v([x, cy + y0 * .55, cz + z0 * .55], n, hub); this.v([x, cy + y1 * .55, cz + z1 * .55], n, hub); this.v([x, cy + y0 * .55, cz + z0 * .55], n, c); this.v([x, cy + y0, cz + z0], n, c); this.v([x, cy + y1, cz + z1], n, c); this.v([x, cy + y0 * .55, cz + z0 * .55], n, c); this.v([x, cy + y1, cz + z1], n, c); this.v([x, cy + y1 * .55, cz + z1 * .55], n, c); });
    }
  }
  // yere yumuşak gölge diski (alfa < .5 → gölge katmanında çizilir)
  disc(cx, cy, cz, rx, rz, a = .4, seg = 16) { for (let i = 0; i < seg; i++) { const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU; this.v([cx, cy, cz], [0, 1, 0], [0, 0, 0, a]); this.v([cx + Math.cos(a0) * rx, cy, cz + Math.sin(a0) * rz], [0, 1, 0], [0, 0, 0, 0]); this.v([cx + Math.cos(a1) * rx, cy, cz + Math.sin(a1) * rz], [0, 1, 0], [0, 0, 0, 0]); } }
}

/* ---------------------------------------------------------------- WebGL2 motoru */
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
uniform mat4 uVP, uM, uL;
out vec3 vW; out vec3 vN; out vec4 vC; out vec4 vL;
void main(){ vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vN = mat3(uM) * aN; vC = aC; vL = uL * w; gl_Position = uVP * w; }`;
const FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vL;
uniform vec3 uSun, uSunC, uSky, uGnd, uFog, uEye; uniform float uFogN, uFogF, uShOn; uniform vec4 uTint; uniform highp sampler2D uSh;
out vec4 o;
float shadow(){
  vec3 p = vL.xyz / vL.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  vec2 ts = 1.0 / vec2(textureSize(uSh, 0)); float s = 0.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { float d = texture(uSh, p.xy + vec2(i, j) * ts).r; s += (p.z - 0.0012 > d) ? 0.0 : 1.0; }
  return s / 25.0;
}
void main(){
  vec4 c = vC; c.rgb *= uTint.rgb;
  if (c.a < 0.5) { o = vec4(0.0, 0.0, 0.0, c.a * uTint.a); return; }
  vec3 col;
  if (c.a < 0.99) col = c.rgb;
  else {
    vec3 n = normalize(vN);
    float dif = max(dot(n, uSun), 0.0), sh = uShOn > 0.5 ? shadow() : 1.0;
    vec3 amb = mix(uGnd, uSky, n.y * 0.5 + 0.5);
    vec3 v = normalize(uEye - vW); float sp = pow(max(dot(n, normalize(uSun + v)), 0.0), 28.0) * 0.22 * sh;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.12;
    col = c.rgb * (amb + uSunC * dif * sh) + sp + rim * uSky;
  }
  float f = smoothstep(uFogN, uFogF, distance(uEye, vW));
  o = vec4(mix(col, uFog, f), uTint.a);
}`;
const VS_D = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uL, uM; void main(){ gl_Position = uL * uM * vec4(aP, 1.0); }`;
const FS_D = `#version 300 es
precision mediump float; void main(){}`;
const VS_G = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; uniform mat4 uVP, uL; out vec2 vU; out vec3 vW; out vec4 vL;
void main(){ vU = aU; vW = aP; vL = uL * vec4(aP, 1.0); gl_Position = uVP * vec4(aP, 1.0); }`;
const FS_G = `#version 300 es
precision highp float; in vec2 vU; in vec3 vW; in vec4 vL; uniform sampler2D uT; uniform highp sampler2D uSh; uniform vec3 uFog, uEye, uSunC; uniform float uFogN, uFogF; out vec4 o;
float shadow(){ vec3 p = vL.xyz / vL.w * 0.5 + 0.5; if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0; vec2 ts = 1.0 / vec2(textureSize(uSh, 0)); float s = 0.0; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { float d = texture(uSh, p.xy + vec2(i, j) * ts).r; s += (p.z - 0.0012 > d) ? 0.0 : 1.0; } return s / 25.0; }
void main(){ vec4 c = texture(uT, vU); if (c.a < 0.5) discard; vec3 col = c.rgb / max(c.a, 0.001); float sh = shadow(); col *= mix(0.62, 1.0, sh) * mix(vec3(1.0), uSunC, 0.25); float f = smoothstep(uFogN, uFogF, distance(uEye, vW)); o = vec4(mix(col, uFog, f), 1.0); }`;
const VS_B = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; uniform mat4 uVP; out vec2 vU; out vec3 vW;
void main(){ vU = aU; vW = aP; gl_Position = uVP * vec4(aP, 1.0); }`;
const FS_B = `#version 300 es
precision highp float; in vec2 vU; in vec3 vW; uniform sampler2D uT; uniform vec3 uFog, uEye; uniform float uFogN, uFogF; out vec4 o;
void main(){ vec4 c = texture(uT, vU); if (c.a < 0.45) discard; float f = smoothstep(uFogN, uFogF, distance(uEye, vW)); o = vec4(mix(c.rgb / max(c.a, 0.001), uFog, f * 0.25), 1.0); }`;

function Engine(opt = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 600;
  const gl = cv.getContext('webgl2', { antialias: true, alpha: !!opt.alpha, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  let P, PD, PB, PG;
  try { P = prog(VS, FS); PD = prog(VS_D, FS_D); PB = prog(VS_B, FS_B); PG = prog(VS_G, FS_G); } catch (e) { console.warn('3D', e); return null; }
  // gölge haritası
  const SM = 2048, shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const E = {
    cv, gl, vp: M4.id(),
    mesh(mb, dyn) { const vao = gl.createVertexArray(), vbo = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb ? mb.d : []), dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24); gl.bindVertexArray(null); return { vao, vbo, n: mb ? mb.d.length / 10 : 0 }; },
    update(m, mb) { gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb.d), gl.DYNAMIC_DRAW); m.n = mb.d.length / 10; },
    _bb: null, _bbTex: new Map(),
    // S: { eye, target, fov, sun:[x,y,z], sunC, sky, gnd, fog, fogN, fogF, clear, lt:[x,y,z] (ışık merkezi), lr (ışık kutusu yarıçapı) }
    // L: [{ m: mesh, M: model, tint, ns: gölge atmaz }]  B: [{ key, cv, x, y, z, w, h }]
    frame(W, H, S, L, B, X) {
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const proj = M4.persp(S.fov, W / H, S.near || 10, S.far || 4000), view = M4.look(S.eye, S.target, [0, 1, 0]), VP = M4.mul(proj, view); this.vp = VP; this.view = view;
      const sl = Math.hypot(...S.sun), sun = S.sun.map(v => v / sl), lt = S.lt || S.target, lr = S.lr || 600;
      const LV = M4.look([lt[0] + sun[0] * 1500, lt[1] + sun[1] * 1500, lt[2] + sun[2] * 1500], lt, [0, 1, 0]), LP = M4.ortho(-lr, lr, -lr, lr, 100, 3200), LVP = M4.mul(LP, LV);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      // 1) gölge geçişi
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(PD.p); gl.uniformMatrix4fv(PD.u.uL, false, LVP);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      L.forEach(o => { if (o.ns || !o.m.n) return; gl.uniformMatrix4fv(PD.u.uM, false, o.M || M4.id()); gl.bindVertexArray(o.m.vao); gl.drawArrays(gl.TRIANGLES, 0, o.m.n); });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 2) ana geçiş
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const cc = S.clear || S.fog; gl.clearColor(cc[0], cc[1], cc[2], cc[3] == null ? 1 : cc[3]); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.p); const u = P.u;
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uL, false, LVP); gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uSunC, S.sunC); gl.uniform3fv(u.uSky, S.sky); gl.uniform3fv(u.uGnd, S.gnd); gl.uniform3fv(u.uFog, S.fog); gl.uniform3fv(u.uEye, S.eye); gl.uniform1f(u.uFogN, S.fogN); gl.uniform1f(u.uFogF, S.fogF); gl.uniform1f(u.uShOn, S.noSh ? 0 : 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u.uSh, 0);
      const draw = o => { gl.uniformMatrix4fv(u.uM, false, o.M || M4.id()); gl.uniform4fv(u.uTint, o.tint || [1, 1, 1, 1]); gl.bindVertexArray(o.m.vao); gl.drawArrays(gl.TRIANGLES, 0, o.m.n); };
      L.forEach(o => { if (!o.blend && o.m.n) draw(o); });
      // 2b) dokulu arena zemini (oyunun kendi 2D çizimi)
      if (X && X.ground) {
        const G = X.ground; if (!this._gt) { this._gt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this._gt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this._gv = gl.createVertexArray(); this._gb = gl.createBuffer(); gl.bindVertexArray(this._gv); gl.bindBuffer(gl.ARRAY_BUFFER, this._gb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
        gl.useProgram(PG.p); gl.uniformMatrix4fv(PG.u.uVP, false, VP); gl.uniformMatrix4fv(PG.u.uL, false, LVP); gl.uniform3fv(PG.u.uFog, S.fog); gl.uniform3fv(PG.u.uEye, S.eye); gl.uniform3fv(PG.u.uSunC, S.sunC); gl.uniform1f(PG.u.uFogN, S.fogN); gl.uniform1f(PG.u.uFogF, S.fogF);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(PG.u.uSh, 0);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this._gt); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, G.cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.uniform1i(PG.u.uT, 2);
        const [x0, z0, x1, z1] = G.r, y = G.y || 0;
        gl.bindVertexArray(this._gv); gl.bindBuffer(gl.ARRAY_BUFFER, this._gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y, z0, 0, 0, x1, y, z0, 1, 0, x1, y, z1, 1, 1, x0, y, z0, 0, 0, x1, y, z1, 1, 1, x0, y, z1, 0, 1]), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.useProgram(P.p);
      }
      // 2c) atlas panoları: tek doku, tek çizim
      if (X && X.atlas && X.atlas.n) {
        const A = X.atlas; if (!this._at) { this._at = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this._at); gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(A.cv.width)), gl.RGBA8, A.cv.width, A.cv.height); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this._av = gl.createVertexArray(); this._ab = gl.createBuffer(); gl.bindVertexArray(this._av); gl.bindBuffer(gl.ARRAY_BUFFER, this._ab); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
        gl.useProgram(PB.p); gl.uniformMatrix4fv(PB.u.uVP, false, VP); gl.uniform3fv(PB.u.uFog, S.fog); gl.uniform3fv(PB.u.uEye, S.eye); gl.uniform1f(PB.u.uFogN, S.fogN); gl.uniform1f(PB.u.uFogF, S.fogF);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this._at); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, A.cv.width, A.h, gl.RGBA, gl.UNSIGNED_BYTE, A.cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform1i(PB.u.uT, 1);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(this._av); gl.bindBuffer(gl.ARRAY_BUFFER, this._ab); gl.bufferData(gl.ARRAY_BUFFER, A.v, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, A.n * 6); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.useProgram(P.p);
      }
      // 3) piyon panoları (alfa testli, derinlikli)
      if (B && B.length) {
        gl.useProgram(PB.p); gl.uniformMatrix4fv(PB.u.uVP, false, VP); gl.uniform3fv(PB.u.uFog, S.fog); gl.uniform3fv(PB.u.uEye, S.eye); gl.uniform1f(PB.u.uFogN, S.fogN); gl.uniform1f(PB.u.uFogF, S.fogF); gl.uniform1i(PB.u.uT, 1);
        if (!this._bb) { this._bb = gl.createVertexArray(); this._bbv = gl.createBuffer(); gl.bindVertexArray(this._bb); gl.bindBuffer(gl.ARRAY_BUFFER, this._bbv); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
        const rx = view[0], ry = view[4], rz = view[8]; // kamera sağ vektörü
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        B.forEach(b => {
          let t = this._bbTex.get(b.key); if (!t) { t = gl.createTexture(); this._bbTex.set(b.key, t); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b.cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
          const hw = b.w / 2, x0 = b.x - rx * hw, z0 = b.z - rz * hw, x1 = b.x + rx * hw, z1 = b.z + rz * hw, y0 = b.y - (b.ay || 0), y1 = y0 + b.h;
          const vtx = new Float32Array([x0, y0, z0, 0, 1, x1, y0, z1, 1, 1, x1, y1, z1, 1, 0, x0, y0, z0, 0, 1, x1, y1, z1, 1, 0, x0, y1, z0, 0, 0]);
          gl.bindVertexArray(this._bb); gl.bindBuffer(gl.ARRAY_BUFFER, this._bbv); gl.bufferData(gl.ARRAY_BUFFER, vtx, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6);
        });
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.useProgram(P.p);
      }
      // 4) saydam katman: yumuşak gölge diskleri, parlamalar
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      L.forEach(o => { if (o.blend && o.m.n) draw(o); });
      gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    },
    // dünya → 600×600 tuval koordinatı
    proj(x, y, z) { const m = this.vp, X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], W = m[3] * x + m[7] * y + m[11] * z + m[15]; if (W <= 1) return null; return [(X / W * .5 + .5) * 600, (1 - (Y / W * .5 + .5)) * 600, 1 / W]; }
  };
  return E;
}
let ENG = null, engTried = false;
function eng() { if (!engTried) { engTried = true; try { ENG = Engine(); } catch (e) { console.warn('3D motor açılamadı', e); ENG = null; } } return ENG; }
function present(g, E, W, H) { g.save(); g.drawImage(E.cv, 0, 0, W, H, 0, 0, 600, 600); g.restore(); }
function outSize(g) { const m = g.getTransform(), k = clamp(Math.hypot(m.a, m.b), 1, 2.2); return Math.round(600 * k); }

/* ---------------------------------------------------------------- piyon panosu: 2D karakteri dokuya çiz */
const PAWN_PX = 2.6, PW = 230, PH = 230, PAY = 184;
const pawnCv = [];
function pawnSprite(i, o) {
  let c = pawnCv[i]; if (!c) { c = pawnCv[i] = document.createElement('canvas'); c.width = PW; c.height = PH; }
  const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, PW, PH);
  drawPawn(g, Object.assign({}, o, { x: PW / 2, y: PAY - 18 * PAWN_PX, s: PAWN_PX, ring: null, label: null }));
  return c;
}
// ayaklar = pano altı +PAY'den; dünya birimi = 2D piksel / PAWN_PX
const pawnBB = (i, o, x, y, z) => ({ key: 'p' + i, cv: pawnSprite(i, o), x, y, z, w: PW / PAWN_PX, h: PH / PAWN_PX, ay: (PH - PAY) / PAWN_PX });

/* ---------------------------------------------------------------- araç modelleri (yerel: +z ileri, y=0 tekerlek altı) */
const CAR_COLS = ['#e8323c', '#2f7fe8', '#2bb860', '#f2c230', '#9b5de5', '#ff7a2a', '#f5f5f7', '#2a2d38'];
function carModel(type, col) {
  const b = new MB(), C = hex(col), dk = hex(shade(col, -.35)), glass = [.16, .22, .32], tire = [.08, .08, .09], chrome = [.8, .82, .86], hl = [1, .96, .75, .9], tl = [1, .15, .12, .9];
  if (type === 'motor') {
    b.wheel(0, 9, 16, 9, 5, tire); b.wheel(0, 9, -16, 9, 5, tire);
    b.box(0, 17, 0, 9, 10, 34, C); b.box(0, 24, -6, 10, 6, 16, dk); b.box(0, 22, 15, 3, 14, 3, chrome);
    b.box(0, 32, -4, 12, 16, 10, hex('#2a2a35')); b.sphere(0, 46, -3, 7, 7, 7, C, 10, 6); b.box(0, 46, 3, 10, 4, 3, glass);
    b.box(0, 20, 18, 5, 4, 2, hl);
    b.disc(0, .6, 0, 12, 26, .38);
  } else if (type === 'kamyon') {
    [-26, -54, 40].forEach(z => [-25, 25].forEach(x => b.wheel(x, 11, z, 11, 9, tire)));
    b.box(0, 22, 44, 54, 26, 34, C); b.box(0, 46, 40, 50, 22, 26, C); b.box(0, 48, 54, 46, 14, 2, glass); b.box(-25.5, 48, 40, 1, 12, 18, glass); b.box(25.5, 48, 40, 1, 12, 18, glass);
    b.box(0, 46, -28, 60, 56, 104, hex('#e6e6ea')); b.box(0, 46, -28, 61, 8, 105, C); b.box(0, 20, -28, 50, 6, 100, hex('#3a3a44'));
    [-18, 18].forEach(x => { b.box(x, 22, 61.5, 9, 6, 2, hl); }); b.box(0, 14, 62, 50, 5, 2, chrome);
    b.disc(0, .6, 0, 40, 86, .42);
  } else if (type === 'otobus') {
    [-58, 58].forEach(z => [-29, 29].forEach(x => b.wheel(x, 12, z, 12, 9, tire)));
    b.box(0, 40, 0, 66, 56, 180, C); b.box(0, 50, 0, 67, 16, 170, glass); b.box(0, 50, 90.5, 58, 22, 1, glass); b.box(0, 70, 0, 60, 4, 170, hex('#ffffff'));
    [-22, 22].forEach(x => b.box(x, 22, 90.5, 10, 6, 2, hl));
    b.disc(0, .6, 0, 44, 104, .42);
  } else { // araba
    [-26, 26].forEach(z => [-25, 25].forEach(x => b.wheel(x, 10, z, 10, 8, tire)));
    b.box(0, 20, 0, 56, 16, 88, C); b.box(0, 13, 0, 58, 5, 90, dk);
    b.box(0, 34, -6, 48, 14, 44, C); b.box(0, 34, -6, 49, 9, 40, glass); b.box(0, 35, 16, 44, 10, 2, glass);
    b.box(0, 21, 45, 50, 6, 2, chrome); [-18, 18].forEach(x => { b.box(x, 24, 44.5, 10, 5, 2, hl); b.box(x, 24, -44.5, 10, 5, 2, tl); });
    b.box(0, 42, -6, 40, 2, 34, hex(shade(col, .2)));
    b.disc(0, .6, 0, 38, 56, .42);
  }
  return b;
}
// gölge diskini ayrı mesh'e ayır (saydam katman)
function split(mb) { const a = new MB(), s = new MB(); for (let i = 0; i < mb.d.length; i += 30) { const t = mb.d.slice(i, i + 30); (t[9] < .5 && t[19] < .5 && t[29] < .5 ? s : a).d.push(...t); } return [a, s]; }

/* ================================================================ YOKUŞ TRAFİĞİ 3D */
const YK = window.__PTYK; // sabitler ve araç fonksiyonları partitahtasi_mini.js'ten
const SL = .17;           // yokuş eğimi: oyun y'si 1 birim yukarı → .17 yükseklik
let YW = null;
function ykH(y) { const Y = YK.H; return (Y - clamp(y, -400, Y + 400)) * SL; }
function ykBuild(E) {
  const r = srnd(77), road = new MB(), side = new MB(), sh = new MB(), Y = YK.H, ZT = -500, ZB = Y + 520;
  const hAt = z => (Y - z) * SL;
  // yol: asfalt, ince renk oynamalı ızgara
  const AS = z => { const n = .26 + (Math.sin(z * .013) + Math.sin(z * .041 + 2)) * .012; return n; };
  for (let z = ZT; z < ZB; z += 40) for (let x = -300; x < 300; x += 50) {
    const c = (xx, zz) => { const k = AS(zz) + ((Math.sin(xx * .7 + zz * .3) * 43758.5) % 1) * .02; return [k, k, k * 1.06, 1]; };
    const inPlaza = z >= YK.PLAZA, inTop = z < YK.FIN - 40;
    const col = inPlaza ? [.72, .6, .5, 1] : inTop ? [.62, .6, .58, 1] : null;
    const A = [x, hAt(z), z], B2 = [x + 50, hAt(z), z], C = [x + 50, hAt(z + 40), z + 40], Dd = [x, hAt(z + 40), z + 40];
    if (col) { const k = ((x / 50 + z / 40) & 1) ? 1 : .94; road.quad(A, B2, C, Dd, [col[0] * k, col[1] * k, col[2] * k, 1]); }
    else road.quad(A, B2, C, Dd, null, c(x, z), c(x + 50, z), c(x + 50, z + 40), c(x, z + 40));
  }
  // şerit çizgileri (kesikli) ve kenar çizgileri
  const lineQ = (x, z0, z1, w, col) => { const y0 = hAt(z0) + .6, y1 = hAt(z1) + .6; road.quad([x - w / 2, y0, z0], [x + w / 2, y0, z0], [x + w / 2, y1, z1], [x - w / 2, y1, z1], col); };
  for (let k = 1; k < 6; k++) for (let z = YK.FIN; z < YK.PLAZA - 20; z += 90) lineQ(-300 + k * 100, z, z + 46, 5, [.92, .92, .88, 1]);
  [-294, 294].forEach(x => lineQ(x, YK.FIN, YK.PLAZA, 6, [.96, .84, .2, 1]));
  // bitiş çizgisi (dama)
  for (let x = -300; x < 300; x += 30) for (let k = 0; k < 2; k++) { const z0 = YK.FIN - 12 + k * 12, col = ((x / 30 + k) & 1) ? [.95, .95, .95, 1] : [.08, .08, .1, 1]; const y = hAt(z0) + .8; road.quad([x, y, z0], [x + 30, y, z0], [x + 30, hAt(z0 + 12) + .8, z0 + 12], [x, hAt(z0 + 12) + .8, z0 + 12], col); }
  // metre yazısı yerine yol üstü büyük sayılar: 100 m aralıklı beyaz bloklar (dikey çizgi)
  for (let y = YK.START - 1000; y > YK.FIN + 200; y -= 1000) { const z = y; lineQ(-300 + 8, z - 4, z + 4, 14, [1, 1, 1, 1]); lineQ(300 - 8, z - 4, z + 4, 14, [1, 1, 1, 1]); }
  // yan yamaçlar: yol kenarından dışa doğru yükselen çimen (renk lekeli)
  const grass = (x, z) => { const n = Math.sin(x * .021 + z * .013) * .5 + Math.sin(x * .007 - z * .019) * .5; return [.32 + n * .05, .58 + n * .06, .24 + n * .03, 1]; };
  const bank = (x, z) => hAt(z) + Math.max(0, Math.abs(x) - 330) * .32 + (Math.abs(x) > 330 ? Math.sin(x * .02 + z * .01) * 10 : 0);
  for (let z = ZT; z < ZB; z += 60) for (const sd of [-1, 1]) for (let k = 0; k < 10; k++) {
    const xa = sd * (300 + k * 60), xb = sd * (300 + (k + 1) * 60), g1 = grass(xa, z), g2 = grass(xb, z), g3 = grass(xb, z + 60), g4 = grass(xa, z + 60);
    side.quad([xa, bank(xa, z), z], [xb, bank(xb, z), z], [xb, bank(xb, z + 60), z + 60], [xa, bank(xa, z + 60), z + 60], null, g1, g2, g3, g4);
  }
  // kaldırım bordürü
  for (const sd of [-1, 1]) for (let z = YK.FIN - 60; z < YK.PLAZA; z += 40) side.box(sd * 309, hAt(z + 20) + 4, z + 20, 18, 8, 41, ((z / 40) & 1) ? [.85, .85, .85] : [.8, .2, .2], 0, Math.atan(SL));
  // bariyer korkuluğu (direk + şerit)
  for (const sd of [-1, 1]) {
    for (let z = YK.FIN; z < YK.PLAZA; z += 80) side.box(sd * 322, hAt(z) + 14, z, 5, 28, 5, [.6, .62, .66]);
    for (let z = YK.FIN; z < YK.PLAZA; z += 160) { const zm = z + 80; side.box(sd * 322, hAt(zm) + 24, zm, 3, 9, 162, [.82, .84, .88], 0, Math.atan(SL)); }
  }
  // sokak lambaları
  for (const sd of [-1, 1]) for (let z = YK.FIN + 150; z < YK.PLAZA; z += 420) { const y = hAt(z); side.cyl(sd * 345, y, z, 3.5, 2.5, 120, [.3, .3, .36], 8); side.box(sd * 330, y + 120, z, 34, 4, 6, [.3, .3, .36]); side.box(sd * 316, y + 116, z, 14, 4, 10, [1, .95, .7, .9]); }
  // ağaçlar, kayalar, evler (yamaçlarda)
  const tree = (x, z, s) => { const y = bank(x, z); side.cyl(x, y, z, 5 * s, 4 * s, 26 * s, [.38, .25, .14], 7); const fc = r() < .5 ? [.2, .5, .2] : [.26, .58, .24]; side.sphere(x, y + 40 * s, z, 22 * s, 20 * s, 22 * s, fc, 9, 6); side.sphere(x + 9 * s, y + 52 * s, z - 4 * s, 15 * s, 14 * s, 15 * s, [fc[0] * 1.15, fc[1] * 1.12, fc[2] * 1.1], 8, 5); sh.disc(x + 14 * s, y + 1, z + 4, 26 * s, 20 * s, .3); };
  const pine = (x, z, s) => { const y = bank(x, z); side.cyl(x, y, z, 4 * s, 3 * s, 14 * s, [.36, .24, .14], 6); [[0, 34, 26], [26, 26, 20], [46, 18, 14]].forEach(([dy, h, rr]) => side.cyl(x, y + 12 * s + dy * s, z, rr * s, 0, h * s, [.14, .4, .24], 8, false)); };
  const house = (x, z, s) => { const y = bank(x, z), w = 70 * s, d = 60 * s, h = 46 * s, wc = [[.94, .88, .76], [.86, .74, .62], [.78, .84, .9], [.95, .8, .7]][Math.floor(r() * 4)], rc = [[.7, .25, .2], [.35, .3, .45], [.25, .42, .5]][Math.floor(r() * 3)];
    side.box(x, y + h / 2 - 6, z, w, h + 12, d, wc); const ry = y + h + 6;
    for (const sd2 of [-1, 1]) side.quad([x - w / 2 - 6, ry - 2, z + sd2 * (d / 2 + 6)], [x + w / 2 + 6, ry - 2, z + sd2 * (d / 2 + 6)], [x + w / 2 + 6, ry + 26 * s, z], [x - w / 2 - 6, ry + 26 * s, z], rc);
    side.tri([x - w / 2, ry - 2, z - d / 2], [x - w / 2, ry - 2, z + d / 2], [x - w / 2, ry + 26 * s, z], wc); side.tri([x + w / 2, ry - 2, z - d / 2], [x + w / 2, ry - 2, z + d / 2], [x + w / 2, ry + 26 * s, z], wc);
    const wx = Math.sign(x) < 0 ? x + w / 2 + .6 : x - w / 2 - .6; [-1, 1].forEach(k => side.box(wx, y + h * .55, z + k * d * .25, 1.5, 12 * s, 12 * s, [1, .9, .55, .9])); side.box(wx, y + 10 * s, z, 1.5, 22 * s, 12 * s, [.4, .26, .16]); };
  for (let z = ZT + 80; z < ZB; z += 70 + r() * 80) for (const sd of [-1, 1]) {
    const x = sd * (380 + r() * 260), k = r();
    if (k < .12 && Math.abs(x) > 420) house(x, z, .9 + r() * .4); else if (k < .55) tree(x, z, .8 + r() * .6); else if (k < .8) pine(x, z, .9 + r() * .5);
    else side.sphere(x, bank(x, z) + 4, z, 12 + r() * 10, 7 + r() * 5, 10 + r() * 8, [.5, .5, .52], 7, 4);
  }
  // tepe: tünel ağzı ve bitiş takı
  const ty = hAt(YK.TUN);
  side.box(0, ty + 60, YK.TUN - 40, 760, 160, 70, [.52, .5, .48]); side.box(0, ty + 44, YK.TUN - 4, 610, 90, 4, [.03, .03, .05]); side.box(0, ty + 94, YK.TUN - 2, 640, 14, 6, [.95, .75, .15]);
  for (let x = -280; x < 300; x += 80) side.box(x, ty + 112, YK.TUN - 2, 30, 8, 4, [1, .9, .5, .9]);
  const fy = hAt(YK.FIN); [-318, 318].forEach(x => side.cyl(x, fy, YK.FIN, 6, 6, 150, [.9, .9, .92], 8)); side.box(0, fy + 150, YK.FIN, 650, 26, 10, [.95, .2, .3]); for (let x = -300; x < 310; x += 26) side.box(x, fy + 150, YK.FIN + 5.5, 13, 13, 1, ((x / 26) & 1) ? [1, 1, 1] : [.08, .08, .1]);
  // aşağıdaki meydan bariyeri (arabalar burada durur): beton blok + sarı-siyah şerit + lastik yığınları
  const by = hAt(YK.PLAZA);
  for (let x = -280; x <= 280; x += 56) { side.box(x, by + 9, YK.PLAZA, 52, 18, 16, [.78, .78, .76]); side.box(x, by + 14, YK.PLAZA + 8.2, 52, 6, .6, ((x / 56) & 1) ? [.95, .8, .1] : [.1, .1, .1]); }
  [-330, 330].forEach(x => { for (let k = 0; k < 3; k++) side.cyl(x, by + k * 11, YK.PLAZA - 10, 16, 16, 11, [.1, .1, .12], 10); });
  // uzak dağlar (siluet, sis içinde)
  for (let k = 0; k < 16; k++) { const x = -1800 + k * 240 + r() * 80, z = ZT - 500 - r() * 400, h = 380 + r() * 420; side.cyl(x, hAt(ZT) - 60, z, 260 + r() * 140, 0, h, [.32, .4, .5], 7, false); }
  const [roadA] = split(road), [sideA, sideS] = split(side);
  const shM = new MB(); shM.d = sideS.d.concat(sh.d);
  const ring = new MB(); for (let i = 0; i < 24; i++) { const a0 = i / 24 * TAU, a1 = (i + 1) / 24 * TAU; ring.quad([Math.cos(a0) * 24, 0, Math.sin(a0) * 12], [Math.cos(a1) * 24, 0, Math.sin(a1) * 12], [Math.cos(a1) * 30, 0, Math.sin(a1) * 15], [Math.cos(a0) * 30, 0, Math.sin(a0) * 15], [1, 1, 1, .9]); }
  const ps = new MB(); ps.disc(0, 0, 0, 18, 10, .42);
  return { road: E.mesh(roadA), side: E.mesh(sideA), sideSh: E.mesh(shM), cars: {}, ring: E.mesh(ring), pshadow: E.mesh(ps) };
}
function ykCarMesh(E, type, col) { const k = type + col; if (!YW.cars[k]) { const [a, s] = split(carModel(type, col)); YW.cars[k] = [E.mesh(a), E.mesh(s)]; } return YW.cars[k]; }
const ykCam = { x: 0, y: 0, ok: false };
function drawYokus3D(g, R) {
  const E = eng(); if (!E || !YK) return false;
  if (!YW) { try { YW = ykBuild(E); } catch (e) { console.error(e); ENG = null; return false; } }
  const d = R.d, now = R.now, P = R.pos || [];
  const focusI = R.me >= 0 && P[R.me] ? R.me : P.reduce((b, q, i) => (q && (b < 0 || q[1] < P[b][1]) ? i : b), -1);
  const fq = P[focusI] || [300, YK.START];
  if (!ykCam.ok || Math.abs(ykCam.y - fq[1]) > 900) { ykCam.x = fq[0]; ykCam.y = fq[1]; ykCam.ok = true; }
  ykCam.x += (fq[0] - ykCam.x) * .08; ykCam.y += (fq[1] - ykCam.y) * .12;
  const cx = (ykCam.x - 300) * .45, cz = clamp(ykCam.y, YK.FIN + 120, YK.START);
  const eye = [cx, ykH(cz + 360) + 300, cz + 360], target = [cx * .9, ykH(cz - 240) + 10, cz - 240];
  const L = [{ m: YW.road }, { m: YW.side }, { m: YW.sideSh, blend: 1, ns: 1 }];
  const cars = YK.carsAt(d.seed, now - (d.t0 || now));
  cars.forEach(c => {
    if (Math.abs(c.y - cz) > 1700) return;
    const [m, s] = ykCarMesh(E, c.type, c.col), X = c.x - 300, Z = c.y, Y = ykH(Z), yaw = c.dx ? -Math.atan2(c.dx, 1) * .6 : 0;
    const bump = Math.sin(now / 70 + c.i) * (c.type === 'motor' ? .6 : .9);
    L.push({ m, M: M4.trs(X, Y + bump, Z, yaw, Math.atan(SL)) }, { m: s, M: M4.trs(X, Y + .8, Z, yaw, Math.atan(SL)), blend: 1, ns: 1 });
  });
  // piyonlar
  const BB = [], labels = [];
  P.forEach((q, i) => {
    if (!q) return; const X = q[0] - 300, Z = q[1], Y = ykH(Z), st = d.st && d.st[i] > 0, fin = d.fin && d.fin[i] > 0;
    const o = { col: (R.pl[i] || {}).color, an: (R.pl[i] || {}).an, t: R.t, h: q[2], mood: st ? 'dizzy' : fin ? 'happy' : null, rot: st ? Math.sin(R.t / 50) * .5 : undefined, bob: q[3] ? Math.abs(Math.sin(R.t / 85 + i)) * 3 : 0 };
    BB.push(pawnBB(i, o, X, Y, Z));
    L.push({ m: YW.pshadow, M: M4.trs(X, Y + .9, Z), blend: 1, ns: 1 });
    if (i === R.me) L.push({ m: YW.ring, M: M4.trs(X, Y + 1.2, Z), tint: [1, 1, 1, .55 + .35 * Math.sin(R.t / 180)], blend: 1, ns: 1 });
    labels.push([i, X, Y + 62, Z, fin]);
  });
  const W = outSize(g);
  E.frame(W, W, { eye, target, fov: 1.02, near: 20, far: 3600, sun: [-.45, .85, .35], sunC: [1.05, .95, .82], sky: [.55, .62, .78], gnd: [.36, .32, .28], fog: [.72, .8, .9], clear: [.66, .78, .92], fogN: 900, fogF: 2600, lt: [cx, ykH(cz - 120), cz - 120], lr: 620 }, L, BB);
  present(g, E, W, W);
  // gökyüzü tonu (üst kısma hafif gradyan) ve etiketler
  const sk = g.createLinearGradient(0, 0, 0, 220); sk.addColorStop(0, 'rgba(70,110,190,.35)'); sk.addColorStop(1, 'rgba(70,110,190,0)'); g.fillStyle = sk; g.fillRect(0, 0, 600, 220);
  labels.forEach(([i, x, y, z, fin]) => { const p = E.proj(x, y, z); if (!p) return; if (i === R.me) D.text(g, 'SEN', p[0], p[1] - 4, 12, '#fff', '#1b1036', `900 ${FONT_B}`); if (fin) emoji(g, '🏁', p[0] + 16, p[1] - 10, 16); });
  return true;
}
function projYokus(x, y) { const E = ENG; if (!E || !YW) return null; const p = E.proj(x - 300, ykH(y) + 20, y); return p ? [p[0], p[1]] : null; }

/* ================================================================ YILAN YARIŞI 3D */
let YLW = null;
function ylBuild(E) {
  const r = srnd(911), ground = new MB(), deco = new MB(), sh = new MB();
  // arena zemini: iki tonlu çim kareler, hafif dalgalı renk
  const T = 30;
  for (let z = -300; z < 300; z += T) for (let x = -300; x < 300; x += T) {
    const chk = ((x + z) / T) & 1, n = Math.sin(x * .03 + z * .02) * .03 + (r() - .5) * .025;
    const c = chk ? [.38 + n, .6 + n, .27 + n, 1] : [.34 + n, .55 + n, .24 + n, 1];
    ground.quad([x, 0, z], [x + T, 0, z], [x + T, 0, z + T], [x, 0, z + T], c);
  }
  for (let i = 0; i < 260; i++) { const x = -290 + r() * 580, z = -290 + r() * 580; deco.box(x, 1.6, z, 1.2, 3.2, 1.2, [.3, .6, .22]); }
  for (let i = 0; i < 30; i++) { const x = -280 + r() * 560, z = -280 + r() * 560, c = [[1, 1, 1], [1, .85, .95], [1, .95, .5]][i % 3]; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; deco.sphere(x + Math.cos(a) * 2.4, 2, z + Math.sin(a) * 2.4, 1.8, 1, 1.8, c, 6, 3); } deco.sphere(x, 2.4, z, 1.2, 1.2, 1.2, [1, .85, .2], 6, 3); }
  // dış alan: koyu çimen halkası
  const og = (x, z) => { const n = Math.sin(x * .02 + z * .015) * .04; return [.24 + n, .46 + n, .2 + n, 1]; };
  for (let z = -900; z < 900; z += 60) for (let x = -1100; x < 1100; x += 60) { if (x >= -300 && x + 60 <= 300 && z >= -300 && z + 60 <= 300) continue; ground.quad([x, -1, z], [x + 60, -1, z], [x + 60, -1, z + 60], [x, -1, z + 60], null, og(x, z), og(x + 60, z), og(x + 60, z + 60), og(x, z + 60)); }
  // ahşap çit: direkler + iki kat tahta
  const wood = [.62, .42, .24], woodD = [.5, .33, .18];
  for (let k = -300; k <= 300; k += 30) [[k, -306], [k, 306], [-306, k], [306, k]].forEach(([x, z]) => { deco.box(x, 13, z, 9, 26, 9, woodD); deco.box(x, 27, z, 11, 3, 11, wood); });
  [[0, -306, 0], [0, 306, 0], [-306, 0, Math.PI / 2], [306, 0, Math.PI / 2]].forEach(([x, z, ry]) => { deco.box(x, 9, z, 616, 6, 4, wood, ry); deco.box(x, 19, z, 616, 6, 4, wood, ry); });
  // ağaçlar, çalılar, kayalar, gölet
  const tree = (x, z, s) => { deco.cyl(x, 0, z, 6 * s, 5 * s, 34 * s, [.4, .26, .15], 7); const fc = r() < .5 ? [.18, .5, .2] : [.24, .56, .22]; deco.sphere(x, 50 * s, z, 30 * s, 26 * s, 30 * s, fc, 10, 7); deco.sphere(x - 12 * s, 64 * s, z + 6 * s, 20 * s, 18 * s, 20 * s, fc.map(v => v * 1.15), 8, 5); for (let k = 0; k < 4; k++) deco.sphere(x + (r() - .5) * 40 * s, 50 * s + (r() - .3) * 30 * s, z + 22 * s, 3.5 * s, 3.5 * s, 3.5 * s, [.9, .12, .1], 6, 4); };
  for (let i = 0; i < 46; i++) { let x, z; do { x = -700 + r() * 1400; z = -560 + r() * 900; } while (Math.abs(x) < 360 && Math.abs(z) < 360); const k = r(); if (k < .5) tree(x, z, .8 + r() * .6); else if (k < .8) deco.sphere(x, 8, z, 18 + r() * 14, 12 + r() * 6, 16 + r() * 10, [.22, .5, .22], 9, 5); else deco.sphere(x, 3, z, 12 + r() * 10, 7 + r() * 5, 10 + r() * 8, [.55, .55, .57], 7, 4); }
  // yumuşak çit gölgesi (iç kenarda ortam kapatma şeridi)
  [[0, -296, 600, 18], [0, 296, 600, 18], [-296, 0, 18, 600], [296, 0, 18, 600]].forEach(([x, z, w, d]) => { const m = new MB(); });
  for (let k = -300; k < 300; k += 10) { sh.disc(k, .3, -298, 8, 6, .18, 8); sh.disc(k, .3, 298, 8, 6, .12, 8); sh.disc(-298, .3, k, 6, 8, .15, 8); sh.disc(298, .3, k, 6, 8, .12, 8); }
  const [dA, dS] = split(deco);
  const apple = new MB(); apple.sphere(0, 0, 0, 10, 9.5, 10, hex('#e3262e'), 14, 10); apple.sphere(-3, 4, -3, 3, 3, 3, [1, .7, .7, .85], 6, 4); apple.cyl(0, 8, 0, 1.2, .8, 6, [.4, .25, .12], 5); apple.sphere(4, 13, 0, 5, 1.2, 2.6, [.3, .7, .25], 8, 4, .5);
  const gold = new MB(); gold.sphere(0, 0, 0, 11, 11, 11, [1, .82, .2, .9], 14, 10); gold.sphere(-3, 4, -3, 4, 4, 4, [1, 1, .85, .9], 6, 4); gold.cyl(0, 9, 0, 1.2, .8, 6, [.5, .35, .1], 5);
  const ash = new MB(); ash.disc(0, 0, 0, 12, 12, .35);
  const m3 = new MB(); m3.d = dS.d.concat(sh.d);
  return { ground: E.mesh(ground), deco: E.mesh(dA), decoSh: E.mesh(m3), apple: E.mesh(apple), gold: E.mesh(gold), ash: E.mesh(ash), snakes: [], heads: [] };
}
// Catmull-Rom ile yumuşatılmış yol
function smoothPath(f) {
  const pts = []; for (let k = 0; k < f.length; k += 2) pts.push([f[k], f[k + 1]]);
  // çok yakın noktaları ele
  const q = [pts[0]]; for (let k = 1; k < pts.length; k++) { const l = q[q.length - 1]; if (Math.hypot(pts[k][0] - l[0], pts[k][1] - l[1]) > 2) q.push(pts[k]); }
  if (q.length < 2) return q;
  const out = [];
  for (let i = 0; i < q.length - 1; i++) {
    const p0 = q[Math.max(0, i - 1)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(q.length - 1, i + 2)], seg = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 6));
    for (let s = 0; s < seg; s++) { const t = s / seg, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); }
  }
  out.push(q[q.length - 1]); return out;
}
function snakeMesh(f, col, alive, t, idx) {
  const b = new MB(), P = smoothPath(f); if (P.length < 2) return b;
  const C = hex(col), Dk = hex(shade(col, -.42)), Lt = hex(shade(col, .3)), belly = [.96, .9, .72], R0 = 8.6, SEG = 9;
  const S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const tot = S[S.length - 1] || 1, rings = [];
  for (let k = 0; k < P.length; k++) {
    const a = P[Math.max(0, k - 1)], c = P[Math.min(P.length - 1, k + 1)]; let tx = c[0] - a[0], tz = c[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const u = S[k] / tot, rad = R0 * (alive ? 1 : .8) * (.28 + .72 * Math.min(1, Math.pow(u / .45, .8))) * (u > .97 ? .92 : 1);
    const wob = alive ? Math.sin(S[k] * .09 - t / 160) * .9 : 0, sx = -tz, sz = tx, X = P[k][0] - 300 + sx * wob, Z = P[k][1] - 300 + sz * wob, lift = alive ? rad * .88 : rad * .55;
    const ring = [];
    for (let j = 0; j <= SEG; j++) {
      const th = j / SEG * TAU, cs = Math.cos(th), sn = Math.sin(th), nx = sx * cs, ny = sn, nz = sz * cs;
      const band = ((S[k] / 24) % 1), top = sn > .25, dia = Math.abs(((S[k] / 24 + (th / TAU) * 2) % 1) - .5) < .14;
      let cc = sn < -.35 ? belly : (top && band < .22) ? Dk : (top && dia) ? Lt : C;
      if (!alive) cc = [.5, .48, .52];
      ring.push([[X + nx * rad, lift + ny * rad * .92, Z + nz * rad], [nx, ny, nz], [cc[0], cc[1], cc[2], 1]]);
    }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < SEG; j++) { const a = rings[k][j], b2 = rings[k][j + 1], c = rings[k + 1][j + 1], e = rings[k + 1][j]; b.v(...a); b.v(...b2); b.v(...c); b.v(...a); b.v(...c); b.v(...e); }
  // kuyruk ucu
  const r0 = rings[0], tp = P[0], tn = P[1]; let tx = tp[0] - tn[0], tz = tp[1] - tn[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const tip = [tp[0] - 300 + tx * 7, r0[0][0][1] * .0 + (alive ? 2.4 : 1.6), tp[1] - 300 + tz * 7];
  for (let j = 0; j < SEG; j++) { b.v(r0[j][0], r0[j][1], r0[j][2]); b.v(r0[j + 1][0], r0[j + 1][1], r0[j + 1][2]); b.v(tip, [tx, .3, tz], r0[j][2]); }
  return b;
}
function headMesh(col, alive, t, boost) {
  const b = new MB(), C = hex(col), Dk = hex(shade(col, -.4)), cc = alive ? C : [.5, .48, .52];
  b.sphere(4, 9, 0, 15, 9.5, 12, cc, 14, 9);                       // kafa (yerel: +x ileri)
  b.sphere(14, 7.5, 0, 7, 5, 8, alive ? hex(shade(col, .15)) : cc, 10, 6);       // burun
  b.sphere(2, 14, 0, 9, 3, 7, alive ? Dk : cc, 8, 4);                         // tepe deseni
  [-1, 1].forEach(s => { b.sphere(9, 14.5, s * 6.5, 4.6, 4.6, 4.6, [1, 1, 1, alive ? .9 : 1], 10, 6); b.sphere(11.6, 15, s * 6.9, 2.4, 2.6, 2.4, [.06, .05, .1, 1], 8, 5); b.sphere(12.4, 16.3, s * 6.2, .9, .9, .9, [1, 1, 1, .9], 5, 3); b.sphere(19.5, 9, s * 2.4, .9, .9, .9, [.1, .05, .05], 5, 3); });
  if (alive && Math.sin(t / 180) > .3) { b.box(25, 7.5, 0, 12, 1, 1.6, [.95, .2, .3, .9]); b.box(31.5, 7.5, -1.8, 4, 1, 1.4, [.95, .2, .3, .9], .6); b.box(31.5, 7.5, 1.8, 4, 1, 1.4, [.95, .2, .3, .9], -.6); }
  if (boost) for (let k = 0; k < 3; k++) b.sphere(-14 - k * 6, 9, 0, 3 - k * .6, 3 - k * .6, 3 - k * .6, [1, .95, .6, .7], 6, 4);
  return b;
}
function drawYilan3D(g, R) {
  const E = eng(); if (!E) return false;
  if (!YLW) { try { YLW = ylBuild(E); } catch (e) { console.error(e); ENG = null; return false; } }
  const d = R.d, t = R.t, L = [{ m: YLW.ground }, { m: YLW.deco }, { m: YLW.decoSh, blend: 1, ns: 1 }];
  (d.ap || []).forEach(([id, x, y, gold]) => { const b = Math.sin(t / 250 + id) * 2.5 + 13; L.push({ m: gold ? YLW.gold : YLW.apple, M: M4.trs(x - 300, b, y - 300, t / 600 + id) }, { m: YLW.ash, M: M4.trs(x - 300, .4, y - 300), blend: 1, ns: 1 }); });
  const labels = [], longest = (d.s || []).reduce((bi, s, i) => (s[3] && (bi < 0 || s[7] > d.s[bi][7]) ? i : bi), -1);
  (d.s || []).forEach((sn, i) => {
    const [hx, hy, a, al, bo, f] = sn, p = R.pl[i] || {}, col = p.color || '#2bd96b';
    const body = YLW.snakes[i] || (YLW.snakes[i] = E.mesh(null, true)); const bsig = al ? null : f.length + '|' + f[0]; if (al || YLW['ds' + i] !== bsig) { YLW['ds' + i] = bsig; E.update(body, snakeMesh(f, col, al, t, i)); } L.push({ m: body, tint: bo ? [1.25, 1.25, 1.15, 1] : [1, 1, 1, 1] });
    const tg = al && Math.sin((t + i * 300) / 180) > .3 ? 1 : 0, hk = col + '|' + (al ? 1 : 0) + tg + (bo ? 1 : 0), HC = YLW.hc || (YLW.hc = new Map()); let hd = HC.get(hk); if (!hd) { hd = E.mesh(headMesh(col, al, tg ? 283 : 0, bo)); HC.set(hk, hd); } L.push({ m: hd, M: M4.trs(hx - 300, al ? 0 : -3, hy - 300, -a), tint: bo ? [1.2, 1.2, 1.1, 1] : [1, 1, 1, 1] });
    labels.push([i, hx - 300, 34, hy - 300, al, p]);
  });
  const W = outSize(g);
  E.frame(W, W, { eye: [0, 600, 420], target: [0, 0, 24], fov: .84, near: 50, far: 3000, sun: [-.55, .85, .35], sunC: [.92, .86, .74], sky: [.44, .5, .62], gnd: [.3, .28, .22], fog: [.55, .66, .82], clear: [.5, .62, .8], fogN: 1100, fogF: 2200, lt: [0, 0, 0], lr: 460 }, L, []);
  present(g, E, W, W);
  labels.forEach(([i, x, y, z, al, p]) => { const q = E.proj(x, y, z); if (!q) return; if (al) { emoji(g, MINI.ANIMAL_EMOJI[p.an] || '🙂', q[0], q[1] - 6, 15); if (i === longest) emoji(g, '👑', q[0], q[1] - 24, 15); if (i === R.me) D.text(g, 'SEN', q[0], q[1] + 40, 11, '#fff', '#1b1036', `900 ${FONT_B}`); } else emoji(g, '💀', q[0], q[1] - 6, 16); });
  return true;
}
function projYilan(x, y) { const E = ENG; if (!E || !YLW) return null; const p = E.proj(x - 300, 12, y - 300); return p ? [p[0], p[1]] : null; }

/* ================================================================ HAZİNE KAZISI 3D: hazine adası */
let HZW = null;
const HZC = () => window.__PTHZ;
// adanın kıyı şekli: köşeleri yuvarlak kare (süperelips) + dalgalı kıyı
const hzCoast = th => { const c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th)); return 342 / Math.pow(Math.pow(c, 4) + Math.pow(s, 4), .25) + Math.sin(th * 5 + 1) * 10 + Math.sin(th * 9) * 5; };
function palm(b, x, y, z, s, r) {
  // kıvrık gövde: üst üste eğik halkalar
  let px = x, pz = z, py = y; const lean = r() * TAU, lx = Math.cos(lean), lz = Math.sin(lean);
  for (let k = 0; k < 9; k++) { const k2 = k / 9; b.cyl(px, py, pz, (7 - k * .4) * s, (6.6 - k * .4) * s, 11 * s, k % 2 ? [.55, .4, .24] : [.48, .34, .2], 8); py += 10.5 * s; px += lx * (1.5 + k2 * 4) * s; pz += lz * (1.5 + k2 * 4) * s; }
  // yapraklar: uzun ince, uçları sarkan iki parçalı kutular
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + r() * .3, ca = Math.cos(a), sa = Math.sin(a), gc = [.2 + r() * .08, .55 + r() * .12, .2];
    b.box(px + ca * 18 * s, py + 3 * s, pz + sa * 18 * s, 38 * s, 2.2 * s, 10 * s, gc, -a, 0);
    b.box(px + ca * 40 * s, py - 6 * s, pz + sa * 40 * s, 22 * s, 2 * s, 8 * s, [gc[0] * .85, gc[1] * .85, gc[2] * .85], -a, 0); }
  for (let k = 0; k < 3; k++) b.sphere(px + (r() - .5) * 8 * s, py - 4 * s, pz + (r() - .5) * 8 * s, 4.5 * s, 4.5 * s, 4.5 * s, [.42, .3, .12], 8, 5);
}
function hzBuild(E) {
  const r = srnd(4242), sand = new MB(), deco = new MB(), sh = new MB(), Z = HZC();
  // ada kumu: kutupsal ızgara, içte düz (y=0), kıyıda denize iner
  const TH = 96, RS = [0, .12, .24, .36, .48, .6, .7, .8, .88, .94, 1, 1.05, 1.1, 1.18];
  const hAt = rho => rho <= .93 ? 0 : rho <= 1.18 ? -Math.pow((rho - .93) / .25, 1.4) * 18 : -18;
  const col = (x, z, rho) => { const n = Math.sin(x * .05 + z * .031) * .025 + Math.sin(x * .013 - z * .021) * .03 + ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5) % 1) * .03; const wet = clamp((rho - .93) / .12, 0, 1); const base = [.84 + n, .71 + n, .5 + n]; return [base[0] * (1 - wet * .3), base[1] * (1 - wet * .28), base[2] * (1 - wet * .2), 1]; };
  const P = (i, j) => { const th = i / TH * TAU, rad = hzCoast(th) * RS[j], x = Math.cos(th) * rad, z = Math.sin(th) * rad; return [[x, hAt(RS[j]), z], col(x, z, RS[j])]; };
  const inSq = p => Math.abs(p[0][0]) <= 261 && Math.abs(p[0][2]) <= 261;
  for (let j = 0; j < RS.length - 1; j++) for (let i = 0; i < TH; i++) { const a = P(i, j), b2 = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); if (inSq(a) && inSq(b2) && inSq(c) && inSq(d)) continue; sand.quad(a[0], b2[0], c[0], d[0], null, a[1], b2[1], c[1], d[1]); }
  // kazı ızgarası: kumda belli belirsiz çizgiler + köşe kazıkları ve ip
  const O = Z.O - 300, S = Z.C * Z.N;
  [[O, O], [O + S, O], [O, O + S], [O + S, O + S]].forEach(([x, z]) => { deco.cyl(x, 0, z, 3, 2.5, 26, [.55, .38, .2], 6); deco.box(x, 27, z, 9, 6, 2, [.9, .2, .2]); });
  [[O, O, O + S, O], [O + S, O, O + S, O + S], [O + S, O + S, O, O + S], [O, O + S, O, O]].forEach(([x0, z0, x1, z1]) => { const L2 = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0); deco.box((x0 + x1) / 2, 18, (z0 + z1) / 2, L2, 1.2, 1.2, [.85, .78, .6], -a); for (let t2 = 0; t2 < 1; t2 += .125) deco.box(x0 + (x1 - x0) * t2, 18, z0 + (z1 - z0) * t2, 2, 6, 2, [.85, .78, .6]); });
  // palmiyeler (köşelerde ve kıyı boyunca, kazı alanı dışında)
  const outside = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 285;
  [[-318, -300], [312, -318], [-322, 300], [318, 308], [-60, -330], [120, 334]].forEach(([x, z]) => { palm(deco, x, 0, z, .95 + r() * .3, r); sh.disc(x + 30, .3, z + 14, 46, 30, .3); });
  // kayalar, deniz kabukları, deniz yıldızları
  for (let i = 0; i < 40; i++) { const th = r() * TAU, rho = .9 + r() * .15, rad = hzCoast(th) * rho, x = Math.cos(th) * rad, z = Math.sin(th) * rad; if (!outside(x, z)) continue; const k = r(), y = hAt(rho);
    if (k < .35) deco.sphere(x, y + 3, z, 8 + r() * 12, 5 + r() * 6, 7 + r() * 10, [.55 + r() * .1, .53, .5], 7, 4, r() * 3);
    else if (k < .6) { const c = [[1, .55, .4], [.95, .9, .8], [1, .75, .8]][Math.floor(r() * 3)]; deco.sphere(x, y + 1.5, z, 4, 2, 3.4, c, 7, 4, r() * 3); }
    else if (k < .8) { const a0 = r() * TAU; for (let a = 0; a < 5; a++) deco.box(x + Math.cos(a0 + a * TAU / 5) * 4, y + 1, z + Math.sin(a0 + a * TAU / 5) * 4, 9, 1.6, 3, [1, .45, .3], -(a0 + a * TAU / 5)); }
    else deco.box(x, y + .4, z, 3, 3, 5, [.4, .7, .3], r() * 3); }
  // plaj şemsiyesi + havlu, sandık yığını, kürek
  const um = (x, z, c1, c2) => { deco.cyl(x, 0, z, 1.5, 1.5, 60, [.9, .9, .9], 6); for (let k = 0; k < 8; k++) { const a0 = k / 8 * TAU, a1 = (k + 1) / 8 * TAU; deco.tri([x, 66, z], [x + Math.cos(a0) * 46, 52, z + Math.sin(a0) * 46], [x + Math.cos(a1) * 46, 52, z + Math.sin(a1) * 46], k % 2 ? c1 : c2); } sh.disc(x + 18, .3, z + 10, 44, 36, .28); deco.box(x + 26, .6, z + 30, 30, 1, 52, [.2, .6, .95], .4); };
  um(-330, 60, [1, .35, .35, 1], [1, 1, 1, 1]); um(330, -120, [1, .85, .2, 1], [.2, .6, 1, 1]);
  // batık gemi enkazı (denizde) + uzak yelkenli
  const wreck = (x, z, a) => { deco.box(x, -6, z, 150, 30, 46, [.38, .25, .14], a, .18); deco.box(x - 20, 12, z, 90, 4, 40, [.5, .35, .2], a, .18); deco.cyl(x + 10, -2, z, 3, 2.5, 90, [.4, .28, .16], 6); deco.box(x + 18, 70, z, 3, 50, 40, [.92, .88, .78, 1], a + .3, 0); };
  wreck(-540, -380, .6); wreck(600, 420, -2.4);
  const boat = (x, z) => { deco.box(x, -2, z, 60, 10, 20, [.95, .95, .95]); deco.cyl(x, 3, z, 1.5, 1.5, 70, [.6, .4, .2], 6); deco.tri([x, 70, z], [x, 12, z], [x + 36, 12, z], [1, 1, 1, 1]); deco.tri([x, 64, z], [x, 14, z], [x - 26, 14, z], [1, .4, .3, 1]); };
  boat(-850, -900); boat(950, -700);
  // uzak adalar (sisli)
  for (let k = 0; k < 6; k++) { const a = -2.6 + k * .55, x = Math.cos(a) * 1500, z = Math.sin(a) * 1100 - 300; deco.sphere(x, -10, z, 160 + r() * 120, 90 + r() * 80, 120, [.35, .55, .4], 10, 6); }
  const [dA, dS] = split(deco); const m3 = new MB(); m3.d = dS.d.concat(sh.d);
  // sandık modeli (yerel, kapak açık), altın yığını, kürek
  const chest = new MB(); chest.box(0, 9, 0, 34, 18, 22, [.5, .3, .14]); [-12, 0, 12].forEach(x => chest.box(x, 9, 0, 3, 19, 23, [.95, .75, .2])); chest.box(0, 9, 11.6, 6, 7, 1.5, [.95, .8, .3]);
  chest.box(0, 26, -14, 34, 4, 22, [.5, .3, .14], 0, -1.15); for (let i = 0; i < 16; i++) chest.sphere((i % 4 - 1.5) * 7 + Math.sin(i) * 2, 18 + (i % 3) * 2.5, (Math.floor(i / 4) - 1.5) * 4, 4, 2.2, 4, [1, .82, .25, .9], 7, 4);
  chest.sphere(-6, 24, 0, 4, 4, 4, [.3, .9, 1, .9], 8, 5); chest.sphere(6, 23, 2, 3.5, 3.5, 3.5, [1, .3, .5, .9], 8, 5);
  const coin = new MB(); coin.cyl(0, 0, 0, 4, 4, 1.4, [1, .82, .25, .9], 10);
  const chunk = new MB(); chunk.box(0, 0, 0, 3.4, 3.4, 3.4, [.86, .7, .45]);
  const ps = new MB(); ps.disc(0, 0, 0, 16, 9, .4);
  return { sand: E.mesh(sand), deco: E.mesh(dA), decoSh: E.mesh(m3), field: E.mesh(null, true), fsig: '', water: E.mesh(null, true), foam: E.mesh(null, true), holes: E.mesh(null, true), glow: E.mesh(null, true), parts: E.mesh(null, true), frame: E.mesh(null, true), chest: E.mesh(chest), coin: E.mesh(coin), pshadow: E.mesh(ps), seen: {} };
}
function hzWater(t) {
  const b = new MB(), N = 30, R0 = 1500, st = R0 * 2 / N, hz = (x, z) => -5 + Math.sin(x * .018 + t * 1.2) * 1.6 + Math.sin(z * .023 - t * 1.6) * 1.3 + Math.sin((x + z) * .04 + t * 2.3) * .6;
  const cl = (x, z) => { const rr = Math.hypot(x, z), k = clamp((rr - 330) / 420, 0, 1), sp = .06 * Math.sin(x * .05 + z * .04 + t * 2); return [.2 + (.05 - .2) * k + sp, .78 + (.36 - .78) * k + sp, .82 + (.62 - .82) * k + sp, 1]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x0 = -R0 + i * st, z0 = -R0 + j * st, x1 = x0 + st, z1 = z0 + st; b.quad([x0, hz(x0, z0), z0], [x1, hz(x1, z0), z0], [x1, hz(x1, z1), z1], [x0, hz(x0, z1), z1], null, cl(x0, z0), cl(x1, z0), cl(x1, z1), cl(x0, z1)); }
  // kıyı köpüğü: kıyı çizgisinde nefes alan beyaz şerit
  const f = new MB(), TH = 96;
  for (let i = 0; i < TH; i++) { const a0 = i / TH * TAU, a1 = (i + 1) / TH * TAU, w = 1 + .025 * Math.sin(t * 1.4 + i * .4), r0a = hzCoast(a0) * (1.035 * w), r1a = hzCoast(a0) * (1.07 * w), r0b = hzCoast(a1) * (1.035 * w), r1b = hzCoast(a1) * (1.07 * w);
    f.quad([Math.cos(a0) * r0a, -3.2, Math.sin(a0) * r0a], [Math.cos(a1) * r0b, -3.2, Math.sin(a1) * r0b], [Math.cos(a1) * r1b, -3.4, Math.sin(a1) * r1b], [Math.cos(a0) * r1a, -3.4, Math.sin(a0) * r1a], [1, 1, 1, .9]); }
  return [b, f];
}
const hzHeat = ['#ffffff', '#ff3b3b', '#ff8a1f', '#ffd23a', '#5aa2ff', '#5aa2ff', '#5aa2ff', '#5aa2ff', '#5aa2ff'];
// kazı alanı yükseklik yüzeyi: hücre başına ~8 kare; çukurlar çanak, kenarında kum tepeciği, derinleştikçe ıslak-koyu kum
function hzField(Z, O, holes) {
  const b = new MB(), S = Z.C * Z.N, N = Z.N * 8, st = S / N, RH = 25, RM = 35;
  const H = new Float32Array((N + 1) * (N + 1)), Dp = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = O + i * st, z = O + j * st; let h = 0, dp = 0;
    for (const [cx, cz, D] of holes) { const r = Math.hypot(x - cx, z - cz); if (r > RM + 2) continue; if (r < RH) { const k = 1 - (r / RH) * (r / RH); h -= D * k * k; dp = Math.max(dp, D * k * k); } else h += Math.sin(Math.PI * (r - RH) / (RM - RH)) * Math.min(7, D * .22); }
    H[j * (N + 1) + i] = h; Dp[j * (N + 1) + i] = dp; }
  const col = (i, j) => { const x = O + i * st, z = O + j * st, k = j * (N + 1) + i, dp = Dp[k], hh = H[k], n = Math.sin(x * .05 + z * .031) * .025 + ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5) % 1) * .025;
    const grid = (Math.abs(((x - O) % Z.C)) < 1.6 || Math.abs(((z - O) % Z.C)) < 1.6) && dp < 1 ? .93 : 1, w = clamp(dp / 46, 0, 1), m = hh > 0 ? Math.min(1, hh / 7) * .06 : 0;
    return [(.84 + n + m) * grid * (1 - w * .55), (.71 + n + m) * grid * (1 - w * .6), (.5 + n + m * .5) * grid * (1 - w * .62), 1]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const P = (a, c) => [O + a * st, H[c * (N + 1) + a], O + c * st];
    const p00 = P(i, j), p10 = P(i + 1, j), p11 = P(i + 1, j + 1), p01 = P(i, j + 1);
    const nrm = (a, b2, c) => { const u = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n2 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n2) || 1; n2 = n2.map(v => v / l); if (n2[1] < 0) n2 = n2.map(v => -v); return n2; };
    const n1 = nrm(p00, p10, p11), n2 = nrm(p00, p11, p01);
    b.v(p00, n1, col(i, j)); b.v(p10, n1, col(i + 1, j)); b.v(p11, n1, col(i + 1, j + 1)); b.v(p00, n2, col(i, j)); b.v(p11, n2, col(i + 1, j + 1)); b.v(p01, n2, col(i, j + 1)); }
  return b;
}
function drawHazine3D(g, R) {
  const E = eng(), Z = HZC(); if (!E || !Z) return false;
  if (!HZW) { try { HZW = hzBuild(E); } catch (e) { console.error(e); ENG = null; return false; } }
  const d = R.d, t = R.t, tn = performance.now(), ts = tn / 1000, G = d.g || '', O = Z.O - 300;
  if (!(tn - (HZW.wt || 0) < 50)) { HZW.wt = tn; const [wm, fm] = hzWater(ts); E.update(HZW.water, wm); E.update(HZW.foam, fm); }
  const L = [{ m: HZW.water, ns: 1 }, { m: HZW.sand }, { m: HZW.deco }, { m: HZW.decoSh, blend: 1, ns: 1 }, { m: HZW.foam, blend: 1, ns: 1, tint: [1, 1, 1, .55 + .2 * Math.sin(ts * 1.4)] }];
  // kazı alanı: gerçek yükseklik yüzeyi — her çukur kumu aşağı çökertir, kenarına tepecik yığar
  const holes = [], glow = new MB(), labels = [], chests = []; let anim = false;
  HZW.gone = HZW.gone || {};
  for (let c = 0; c < Z.N * Z.N; c++) {
    const ch = G[c], cx = O + (c % Z.N + .5) * Z.C, cz = O + (Math.floor(c / Z.N) + .5) * Z.C;
    if (!ch || ch === '.') { if (HZW.seen[c]) { HZW.gone[c] = { t: tn, D: HZW.seen[c].D }; delete HZW.seen[c]; } const gn = HZW.gone[c]; if (gn) { const u = (tn - gn.t) / 600; if (u >= 1) delete HZW.gone[c]; else { holes.push([cx, cz, gn.D * (1 - u) * (1 - u)]); anim = true; } } continue; }
    const D0 = ch === '*' ? 54 : ch >= 'a' ? 66 : 34;
    let sn = HZW.seen[c]; if (!sn) sn = HZW.seen[c] = { t: tn, D: 0, from: 0 }; if (sn.target !== D0) { sn.from = sn.D; sn.target = D0; sn.t = tn; }
    const u = clamp((tn - sn.t) / 550, 0, 1), e = 1 - Math.pow(1 - u, 3); sn.D = sn.from + (D0 - sn.from) * e; if (u < 1) anim = true;
    holes.push([cx, cz, sn.D]); delete HZW.gone[c];
    const bot = -sn.D * .92;
    if (ch >= 'a') { chests.push([c, cx, cz, (tn - sn.t) / 1000, ch.charCodeAt(0) - 97, bot]); continue; }
    if (ch === '*') { chests.push([c, cx, cz, -1, -1, bot]); labels.push([cx, 14, cz, -2, e]); continue; }
    const v = +ch, hc = hex(hzHeat[v] || '#5aa2ff'), R1 = 20 * (v <= 2 ? 1.3 : 1.05);
    for (let k = 0; k < 18; k++) { const a0 = k / 18 * TAU, a1 = (k + 1) / 18 * TAU; glow.v([cx, bot + 1.5, cz], [0, 1, 0], [hc[0], hc[1], hc[2], .9]); glow.v([cx + Math.cos(a0) * R1, bot + 1.5 + 6, cz + Math.sin(a0) * R1], [0, 1, 0], [hc[0] * .25, hc[1] * .25, hc[2] * .25, .9]); glow.v([cx + Math.cos(a1) * R1, bot + 1.5 + 6, cz + Math.sin(a1) * R1], [0, 1, 0], [hc[0] * .25, hc[1] * .25, hc[2] * .25, .9]); }
    labels.push([cx, 16, cz, v, e]);
  }
  const sig = holes.map(h => h.map(v => Math.round(v)).join(',')).join(';');
  if (sig !== HZW.fsig || anim) { HZW.fsig = sig; E.update(HZW.field, hzField(Z, O, holes)); }
  E.update(HZW.glow, glow);
  L.push({ m: HZW.field }, { m: HZW.glow, blend: 1, ns: 1, tint: [1, 1, 1, .6 + .2 * Math.sin(ts * 5)] });
  // sandıklar: topraktan yükselir, döner, parlar
  chests.forEach(([c, cx, cz, age, pi, bot]) => { if (age < 0) { L.push({ m: HZW.chest, M: M4.trs(cx, bot - 10, cz, .4) }); return; } const u = clamp(age / .8, 0, 1), y = bot - 14 + (14 - bot + 2) * (1 - Math.pow(1 - u, 3)) + Math.sin(ts * 3 + c) * 1.2; L.push({ m: HZW.chest, M: M4.trs(cx, y, cz, Math.sin(ts * .8 + c) * .3) }); labels.push([cx, 44, cz, -1, 1, pi]); });
  // kazı parçacıkları: kum topakları (ve hazine anında altın paralar)
  const parts = new MB(), now = tn;
  (Z.digs || []).forEach(dg => { const a = (now - dg.t) / 1000; if (a < 0 || a > .9) return; const cx = O + (dg.c % Z.N + .5) * Z.C, cz = O + (Math.floor(dg.c / Z.N) + .5) * Z.C, rr = srnd(dg.c * 97 + Math.floor(dg.t));
    for (let k = 0; k < (dg.gem ? 26 : 16); k++) { const ang = rr() * TAU, sp = 40 + rr() * 90, vy = 90 + rr() * 110, x = cx + Math.cos(ang) * sp * a, z = cz + Math.sin(ang) * sp * a, y = 4 + vy * a - 260 * a * a; if (y < 0) continue; const s = dg.gem && k % 2 ? 1 : 0;
      if (s) parts.cyl(x, y, z, 3.6, 3.6, 1.2, [1, .82, .25, .9], 8); else parts.box(x, y, z, 3.6, 3.6, 3.6, [.86, .7, .45], ang); } });
  E.update(HZW.parts, parts); L.push({ m: HZW.parts });
  // benim karem: oyuncu renginde parlayan çerçeve
  if (R.own && R.phase === 'play') { const cxI = Math.floor((R.own.x - Z.O) / Z.C), czI = Math.floor((R.own.y - Z.O) / Z.C);
    if (cxI >= 0 && czI >= 0 && cxI < Z.N && czI < Z.N) { const x0 = O + cxI * Z.C + 3, z0 = O + czI * Z.C + 3, w = Z.C - 6, pc = hex((R.pl[R.me] || {}).color || '#ffffff'), fr = new MB(), cc = [pc[0], pc[1], pc[2], .9], free = G[czI * Z.N + cxI] === '.' || G[czI * Z.N + cxI] === '*';
      [[x0 + w / 2, z0, w, 3], [x0 + w / 2, z0 + w, w, 3], [x0, z0 + w / 2, 3, w], [x0 + w, z0 + w / 2, 3, w]].forEach(([x, z, a, b2]) => fr.box(x, 1.2, z, a, 1.4, b2, free ? cc : [.6, .6, .6, .9]));
      E.update(HZW.frame, fr); L.push({ m: HZW.frame, blend: 1, ns: 1, tint: [1, 1, 1, .6 + .35 * Math.sin(ts * 7)] }); } }
  // piyonlar (kazarken eğilip zıplar)
  const BB = [], plab = [], P = R.pos || [];
  P.forEach((q, i) => { if (!q) return; const X = q[0] - 300, Zp = q[1] - 300; let dig = 0; for (const dg of Z.digs || []) if (dg.pi === i && now - dg.t < 450) dig = 1 - (now - dg.t) / 450;
    const o = { col: (R.pl[i] || {}).color, an: (R.pl[i] || {}).an, t, h: q[2], bob: q[3] ? Math.abs(Math.sin(t / 90 + i)) * 3 : Math.abs(Math.sin(dig * Math.PI * 2)) * 8, rot: dig ? Math.sin(dig * Math.PI * 3) * .25 : undefined, mood: dig ? 'happy' : null };
    BB.push([i, o, X, Zp]); L.push({ m: HZW.pshadow, M: M4.trs(X, .6, Zp), blend: 1, ns: 1 }); plab.push([i, X, Zp, dig]); });
  const W = outSize(g);
  E.frame(W, W, { eye: [0, 560, 445], target: [0, -10, 22], fov: .9, near: 40, far: 4000, sun: [-.5, .8, .4], sunC: [.9, .82, .68], sky: [.44, .52, .64], gnd: [.36, .3, .24], fog: [.62, .8, .92], clear: [.55, .76, .92], fogN: 1000, fogF: 2400, lt: [0, 0, 0], lr: 520 }, L, []);
  present(g, E, W, W);
  // karakterler: 3B sahnenin üstüne doğrudan 2D çizilir (doku olarak küçültülünce silikleşiyordu) — boyut derinliğe göre
  BB.sort((a, b) => a[3] - b[3]).forEach(([i, o, X, Zp]) => { const f = E.proj(X, 0, Zp), hd = E.proj(X, 40, Zp); if (!f || !hd) return; const k = Math.hypot(f[0] - hd[0], f[1] - hd[1]) / 40 * 1.7; drawPawn(g, Object.assign({}, o, { x: f[0], y: f[1] - 18 * k, s: k, ring: i === R.me ? '#fff' : null })); });
  // ipucu sayıları ve sandık bayrakları (2D, keskin)
  labels.forEach(([x, y, z, v, op, pi]) => { const p = E.proj(x, y, z); if (!p) return; g.save(); g.globalAlpha = op;
    if (v === -2) { D.rr(g, p[0] - 28, p[1] - 12, 56, 22, 11, 'rgba(60,30,4,.8)', '#ffd23a', 2); D.text(g, '⛏️ KAZ!', p[0], p[1], 12, '#ffe14a', null, `900 ${FONT_B}`); }
    else if (v < 0) { const pc = (R.pl[pi] || {}).color || '#fff'; D.circle(g, p[0] + 16, p[1] - 6, 8, pc, '#fff', 2); emoji(g, '💎', p[0] - 4, p[1] - 10, 18); }
    else { const s = v <= 1 ? 26 : 22; D.circle(g, p[0], p[1], 15, 'rgba(30,14,4,.72)', hzHeat[v], 2.5); D.text(g, v <= 1 ? '🔥' : String(v), p[0], p[1] + 1, s * .8, hzHeat[v], '#2a1404'); }
    g.restore(); });
  plab.forEach(([i, x, z, dig]) => { if (dig > 0) { const p = E.proj(x + 14, 30, z); if (p) { g.save(); g.translate(p[0], p[1]); g.rotate(-.8 + Math.sin(dig * Math.PI * 2) * .9); emoji(g, '⛏️', 0, 0, 22); g.restore(); } } if (i === R.me) { const p = E.proj(x, 62, z); if (p) D.text(g, 'SEN', p[0], p[1], 11, '#fff', '#1b1036', `900 ${FONT_B}`); } });
  return true;
}
function projHazine(x, y) { const E = ENG; if (!E || !HZW) return null; const p = E.proj(x - 300, 20, y - 300); return p ? [p[0], p[1]] : null; }

/* ================================================================ ORTAK 3D ARENA
   Joystick'li mini oyunlar (2.5B yolundaki düz tuval + ayakta duranlar kuyruğu) burada gerçek 3D'ye çıkar:
   • oyunun kendi 2D çizimi arenanın zemin dokusu olur (gölge alır, sisle karışır)
   • piyonlar ve ayağa kalkan nesneler tek bir atlas dokusuna çizilip kameraya dönük panolar olarak durur
   • arenanın çevresi temaya göre gerçek 3D: park, buzul, stadyum, volkan, çöl, bilimkurgu, uzay, zindan, saray, kasaba */
const AR_THEME = { buzsumo: 'icepeak', bomba: 'town', araba: 'lunapark', meyve: 'pazar', lav: 'lavalake', hedef: 'rink', tepe: 'canyon', su: 'warzone', mermi: 'atoll', zlazer: 'scifi', dlab: 'dungeon', cekic: 'forge', toplar: 'icepeak', cokus: 'lavalake', tac: 'palace' };
const AR_ENV = {};
// ortam ışığı / sis / gökyüzü
const AR_LIGHT = {
  park: { sun: [-.5, .85, .35], sunC: [1, .93, .8], sky: [.5, .6, .74], gnd: [.34, .32, .24], fog: [.66, .8, .92], clear: [.58, .76, .94], fogN: 900, fogF: 2600 },
  garden: { sun: [-.5, .85, .35], sunC: [1, .93, .8], sky: [.5, .6, .74], gnd: [.34, .32, .24], fog: [.7, .82, .92], clear: [.62, .79, .95], fogN: 900, fogF: 2600 },
  ice: { sun: [-.4, .8, .45], sunC: [.95, .95, 1], sky: [.62, .7, .84], gnd: [.5, .55, .62], fog: [.8, .88, .96], clear: [.74, .84, .96], fogN: 800, fogF: 2400 },
  rink: { sun: [-.3, .9, .3], sunC: [.95, .95, 1], sky: [.42, .46, .62], gnd: [.3, .3, .38], fog: [.12, .14, .3], clear: [.08, .09, .22], fogN: 1100, fogF: 2600 },
  stadium: { sun: [-.3, .9, .3], sunC: [1, .96, .9], sky: [.42, .44, .6], gnd: [.3, .28, .32], fog: [.1, .1, .24], clear: [.06, .06, .18], fogN: 1100, fogF: 2600 },
  volcano: { sun: [-.4, .8, .4], sunC: [1, .62, .4], sky: [.5, .3, .28], gnd: [.4, .16, .08], fog: [.3, .1, .06], clear: [.2, .06, .05], fogN: 700, fogF: 2200 },
  desert: { sun: [-.55, .75, .35], sunC: [1.05, .9, .7], sky: [.6, .58, .62], gnd: [.45, .36, .26], fog: [.92, .82, .7], clear: [.86, .78, .7], fogN: 900, fogF: 2600 },
  scifi: { sun: [-.3, .9, .3], sunC: [.75, .8, 1], sky: [.3, .32, .5], gnd: [.2, .18, .3], fog: [.06, .05, .14], clear: [.04, .03, .1], fogN: 900, fogF: 2400 },
  space: { sun: [-.5, .8, .3], sunC: [1, .9, 1], sky: [.32, .28, .5], gnd: [.18, .12, .26], fog: [.05, .03, .12], clear: [.03, .02, .08], fogN: 1400, fogF: 3400 },
  dungeon: { sun: [-.3, .9, .4], sunC: [.85, .7, .55], sky: [.28, .26, .36], gnd: [.2, .16, .14], fog: [.07, .05, .08], clear: [.05, .04, .06], fogN: 700, fogF: 1900 },
  palace: { sun: [-.3, .9, .4], sunC: [1, .9, .75], sky: [.5, .44, .5], gnd: [.36, .28, .24], fog: [.2, .12, .16], clear: [.16, .1, .14], fogN: 1000, fogF: 2400 },
  warzone: { sun: [-.5, .7, .45], sunC: [1.05, .92, .78], sky: [.5, .54, .58], gnd: [.34, .32, .24], fog: [.66, .68, .66], clear: [.6, .64, .66], fogN: 1300, fogF: 3400 },
  atoll: { sun: [-.5, .78, .38], sunC: [1.05, .98, .82], sky: [.5, .6, .5], gnd: [.3, .42, .2], fog: [.56, .7, .5], clear: [.5, .66, .48], fogN: 1200, fogF: 3400 },
  fort: { sun: [-.55, .75, .35], sunC: [1.08, .92, .72], sky: [.6, .58, .64], gnd: [.45, .36, .26], fog: [.9, .8, .68], clear: [.84, .76, .66], fogN: 1000, fogF: 2800 },
  lunapark: { sun: [-.4, .85, .4], sunC: [1, .9, .85], sky: [.4, .36, .6], gnd: [.3, .24, .32], fog: [.12, .08, .24], clear: [.08, .05, .18], fogN: 1100, fogF: 2800 },
  lavalake: { sun: [-.4, .8, .4], sunC: [1, .6, .4], sky: [.45, .26, .24], gnd: [.6, .22, .08], fog: [.32, .1, .06], clear: [.22, .06, .05], fogN: 900, fogF: 2600 },
  canyon: { sun: [-.55, .6, .5], sunC: [1.25, .86, .6], sky: [.55, .45, .48], gnd: [.45, .26, .16], fog: [.92, .66, .5], clear: [.94, .62, .46], fogN: 1200, fogF: 3400 },
  forge: { sun: [-.5, .7, .45], sunC: [1.2, .78, .5], sky: [.5, .36, .4], gnd: [.42, .2, .12], fog: [.46, .26, .2], clear: [.5, .3, .26], fogN: 1300, fogF: 3600 },
  pazar: { sun: [-.55, .78, .35], sunC: [1.04, .9, .74], sky: [.52, .56, .7], gnd: [.4, .32, .24], fog: [.9, .84, .76], clear: [.68, .8, .95], fogN: 1000, fogF: 2800 },
  orchard: { sun: [-.55, .8, .35], sunC: [1.02, .9, .72], sky: [.5, .58, .72], gnd: [.36, .32, .22], fog: [.86, .84, .78], clear: [.7, .82, .95], fogN: 1000, fogF: 2900 },
  icepeak: { sun: [-.45, .75, .45], sunC: [1.02, .98, .96], sky: [.6, .7, .88], gnd: [.48, .56, .7], fog: [.8, .88, .98], clear: [.62, .78, .96], fogN: 1300, fogF: 4200 },
  glacier: { sun: [-.45, .78, .42], sunC: [1, .98, 1.02], sky: [.6, .7, .86], gnd: [.52, .58, .68], fog: [.84, .9, .97], clear: [.76, .86, .97], fogN: 900, fogF: 2700 },
  town: { sun: [-.5, .8, .4], sunC: [1, .9, .76], sky: [.5, .56, .7], gnd: [.36, .3, .26], fog: [.72, .74, .86], clear: [.62, .72, .9], fogN: 900, fogF: 2600 }
};
function arTree(b, sh, r, x, z, s, y = 0, fruit) { b.cyl(x, y, z, 6 * s, 5 * s, 30 * s, [.4, .26, .15], 7); const fc = r() < .5 ? [.2, .5, .2] : [.26, .56, .22]; b.sphere(x, y + 46 * s, z, 28 * s, 25 * s, 28 * s, fc, 10, 7); b.sphere(x - 11 * s, y + 60 * s, z + 5 * s, 19 * s, 17 * s, 19 * s, fc.map(v => v * 1.15), 8, 5); if (fruit) for (let k = 0; k < 4; k++) b.sphere(x + (r() - .5) * 40 * s, y + 46 * s + (r() - .3) * 26 * s, z + 20 * s, 3.5 * s, 3.5 * s, 3.5 * s, fruit, 6, 4); if (sh) sh.disc(x + 18 * s, y + .3, z + 8 * s, 34 * s, 24 * s, .3); }
function arPine(b, x, z, s, y = 0, snow) { b.cyl(x, y, z, 4 * s, 3 * s, 14 * s, [.36, .24, .14], 6); [[0, 34, 26], [24, 28, 20], [44, 22, 14]].forEach(([dy, h, rr]) => { b.cyl(x, y + 12 * s + dy * s, z, rr * s, 0, h * s, [.14, .38, .24], 8, false); if (snow) b.cyl(x, y + 12 * s + dy * s + h * s * .55, z, rr * s * .46, 0, h * s * .45, [.95, .97, 1], 8, false); }); }
function arRing(r, n, rMin, rMax, fn) { for (let i = 0; i < n; i++) { const a = r() * TAU, d = rMin + r() * (rMax - rMin), x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d - 80; if (Math.max(Math.abs(x), Math.abs(z)) < 360 || z > 240) continue; fn(x, z, a, d); } }
function arGround(b, R0, col, y = -1, noise = .04, seed = 1) { const st = 100; for (let z = -R0; z < R0; z += st) for (let x = -R0 * 1.4; x < R0 * 1.4; x += st) { const c = (xx, zz) => { const n = (Math.sin(xx * .011 + zz * .007 + seed) + Math.sin(xx * .023 - zz * .017)) * noise; return [col[0] + n, col[1] + n, col[2] + n * .6, 1]; }; b.quad([x, y, z], [x + st, y, z], [x + st, y, z + st], [x, y, z + st], null, c(x, z), c(x + st, z), c(x + st, z + st), c(x, z + st)); } }
function arStands(b, r, col, crowd = true) { // dört yanda basamaklı tribün + seyirciler
  [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]].forEach(([sx, sz, ry]) => { if (sz === 1) return; for (let k = 0; k < 6; k++) { const d = 360 + k * 34, h = 12 + k * 18, len = sx ? 700 : 900; const x = sx * d, z = sz * d; b.box(x, h / 2, z, sx ? 34 : len, h, sx ? len : 34, k % 2 ? col : col.map(v => v * .85)); if (crowd) for (let j = 0; j < 26; j++) { const t = (j / 25 - .5) * (len - 60), px = sx ? x : t, pz = sx ? t : z, cc = [[1, .3, .3], [.3, .6, 1], [1, .85, .2], [.3, .85, .4], [1, .55, .8], [.95, .95, .95]][Math.floor(r() * 6)]; if (r() < .8) { b.box(px, h + 7, pz, 10, 12, 10, cc); b.sphere(px, h + 17, pz, 5, 5, 5, [.95, .78, .6], 6, 4); } } } });
}
function arLightTower(b, x, z) { b.cyl(x, 0, z, 5, 4, 260, [.5, .52, .56], 8); b.box(x, 266, z, 70, 34, 8, [.3, .3, .34]); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.box(x - 22 + i * 22, 258 + j * 16, z + 4.5, 16, 12, 1, [1, .98, .85, .9]); }
function arLamp(b, x, z, s = 1, y = 0) { b.cyl(x, y, z, 3 * s, 2.5 * s, 90 * s, [.22, .22, .26], 8); b.sphere(x, y + 96 * s, z, 8 * s, 9 * s, 8 * s, [1, .92, .65, .9], 8, 6); b.cyl(x, y + 104 * s, z, 9 * s, 0, 8 * s, [.22, .22, .26], 8, false); }
function arHouse(b, r, x, z, s, ry = 0) { const w = 80 * s, d = 70 * s, h = 60 * s, wc = [[.94, .88, .76], [.86, .74, .62], [.8, .86, .92], [.95, .8, .7], [.9, .9, .7]][Math.floor(r() * 5)], rc = [[.7, .25, .2], [.35, .3, .45], [.25, .42, .5], [.6, .35, .2]][Math.floor(r() * 4)];
  b.box(x, h / 2, z, w, h, d, wc, ry); const cs = Math.cos(ry), sn = Math.sin(ry), P = (lx, y, lz) => [x + lx * cs + lz * sn, y, z - lx * sn + lz * cs];
  for (const sd of [-1, 1]) b.quad(P(-w / 2 - 6, h, sd * (d / 2 + 6)), P(w / 2 + 6, h, sd * (d / 2 + 6)), P(w / 2 + 6, h + 34 * s, 0), P(-w / 2 - 6, h + 34 * s, 0), rc);
  b.tri(P(-w / 2, h, -d / 2), P(-w / 2, h, d / 2), P(-w / 2, h + 34 * s, 0), wc); b.tri(P(w / 2, h, -d / 2), P(w / 2, h, d / 2), P(w / 2, h + 34 * s, 0), wc);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p = P(-w * .25 + i * w * .5, h * .3 + j * h * .4, d / 2 + .7); b.box(p[0], p[1], p[2], 14 * s, 12 * s, 1.5, [1, .9, .55, .9], ry); } }
const AR_BUILD = {
  park(b, sh, r) { arGround(b, 1600, [.34, .58, .26], -1, .05); arRing(r, 70, 380, 1100, (x, z) => { const k = r(); if (k < .6) arTree(b, sh, r, x, z, .9 + r() * .7, -1, r() < .3 ? [.9, .15, .1] : null); else if (k < .85) b.sphere(x, 6, z, 20 + r() * 16, 13 + r() * 6, 18 + r() * 10, [.22, .5, .22], 9, 5); else b.sphere(x, 2, z, 12 + r() * 10, 7 + r() * 5, 10 + r() * 8, [.55, .55, .57], 7, 4); });
    for (let k = 0; k < 9; k++) b.sphere(-1600 + k * 400 + r() * 100, -60, -1400 - r() * 200, 400 + r() * 200, 220 + r() * 140, 260, [.3, .52, .3], 12, 6);
    for (let k = -300; k <= 300; k += 40) [[k, -330], [-340, k], [340, k]].forEach(([x, z]) => { b.box(x, 10, z, 6, 20, 6, [.95, .95, .92]); }); [[0, -330, 0], [-340, 0, Math.PI / 2], [340, 0, Math.PI / 2]].forEach(([x, z, ry]) => { b.box(x, 15, z, 640, 4, 3, [.95, .95, .92], ry); b.box(x, 7, z, 640, 4, 3, [.95, .95, .92], ry); });
    for (let i = 0; i < 120; i++) { const x = (r() - .5) * 1600, z = -340 - r() * 600, c = [[1, 1, 1], [1, .5, .7], [1, .9, .3], [.7, .5, 1]][Math.floor(r() * 4)]; b.sphere(x, 2, z, 2.4, 1.6, 2.4, c, 5, 3); }
    [[-420, -40], [420, -60]].forEach(([x, z]) => arLamp(b, x, z)); },
  garden(b, sh, r) { AR_BUILD.park(b, sh, r); const R = 420; for (let a = 0; a < TAU; a += .26) { const x = Math.cos(a) * R * 1.1, z = Math.sin(a) * R; if (z > 200) continue; b.sphere(x, 14, z, 26, 18, 26, [.2, .45, .2], 9, 5); } b.cyl(-520, 0, -420, 40, 34, 22, [.85, .85, .82], 14); b.cyl(-520, 22, -420, 30, 30, 2, [.3, .65, .85, .9], 14); b.cyl(-520, 0, -420, 6, 5, 60, [.85, .85, .82], 8); },
  ice(b, sh, r) { // buz sumo: deniz + buz kütleleri + karlı kıyı
    const st = 120; for (let z = -1500; z < 1500; z += st) for (let x = -2000; x < 2000; x += st) { const c = (xx, zz) => { const k = clamp((Math.hypot(xx, zz) - 400) / 900, 0, 1), n = Math.sin(xx * .02 + zz * .03) * .03; return [.1 + n, .35 - k * .15 + n, .55 - k * .15 + n, 1]; }; b.quad([x, -14, z], [x + st, -14, z], [x + st, -14, z + st], [x, -14, z + st], null, c(x, z), c(x + st, z), c(x + st, z + st), c(x, z + st)); }
    arRing(r, 40, 420, 1300, (x, z) => { const s = 30 + r() * 70; b.cyl(x, -14, z, s, s * .8, 12 + r() * 20, [.9, .96, 1], 7); b.cyl(x, -14, z, s * 1.02, s * 1.02, 3, [.6, .8, .95], 7, false); if (r() < .35) { b.sphere(x, 14 + 6, z, 7, 10, 7, [.1, .1, .14], 8, 5); b.sphere(x, 20, z + 4, 4.5, 6, 3, [1, 1, 1], 8, 5); b.box(x, 22, z + 7, 3, 2, 4, [1, .6, .1]); } });
    for (let k = 0; k < 10; k++) { const x = -2000 + k * 420 + r() * 120, z = -1500 - r() * 300, h = 500 + r() * 500; b.cyl(x, -14, z, 300 + r() * 160, 0, h, [.82, .88, .96], 7, false); b.cyl(x, -14 + h * .62, z, 120, 0, h * .38, [1, 1, 1], 7, false); }
    b.cyl(0, -30, 0, 330, 300, 16, [.72, .86, .96], 24); },
  rink(b, sh, r) { arGround(b, 1600, [.2, .22, .3], -1, .02); arStands(b, r, [.25, .32, .55]); [[-560, -560], [560, -560], [-560, 300], [560, 300]].forEach(([x, z]) => arLightTower(b, x, z)); for (let k = 0; k < 8; k++) b.box(-300 + k * 86, 30, -340, 70, 30, 3, [[1, .3, .3], [.3, .6, 1], [1, .85, .2], [.3, .85, .4]][k % 4]); },
  stadium(b, sh, r) { arGround(b, 1600, [.28, .27, .3], -1, .02); arStands(b, r, [.55, .25, .3]); [[-560, -560], [560, -560], [-560, 300], [560, 300]].forEach(([x, z]) => arLightTower(b, x, z));
    for (let k = 0; k < 12; k++) [[-320, -300 + k * 52], [320, -300 + k * 52]].forEach(([x, z]) => { for (let j = 0; j < 3; j++) b.cyl(x, j * 12, z, 18, 18, 12, j % 2 ? [.9, .9, .92] : [.1, .1, .12], 10); }); },
  volcano(b, sh, r) { arGround(b, 1600, [.16, .1, .09], -2, .03);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 420 + r() * 700, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 200; if (z > 240 || Math.max(Math.abs(x), Math.abs(z)) < 340) continue; const w = 30 + r() * 60; b.box(x, -1.4, z, w * 3, 1, w, [1, .45, .08, .9], a); b.box(x, -1.2, z, w * 2, 1, w * .5, [1, .8, .3, .9], a); }
    arRing(r, 60, 380, 1200, (x, z) => { const s = 20 + r() * 40; b.sphere(x, s * .3, z, s, s * .9, s * .8, [.22 + r() * .06, .16, .14], 7, 5, r() * 3); if (r() < .3) b.cyl(x, 0, z, s * .5, 0, s * 2.4, [.18, .12, .1], 6, false); });
    b.cyl(0, -20, -1500, 900, 220, 900, [.2, .12, .1], 14, false); b.cyl(0, 878, -1500, 220, 200, 4, [1, .5, .1, .9], 14); b.cyl(0, 860, -1500, 230, 230, 18, [1, .35, .05, .9], 14, false);
    b.box(0, -10, 0, 640, 18, 640, [.25, .15, .12]); },
  desert(b, sh, r) { arGround(b, 1600, [.86, .7, .48], -1, .05);
    arRing(r, 40, 420, 1400, (x, z) => { b.sphere(x, -20, z, 160 + r() * 200, 50 + r() * 50, 100 + r() * 120, [.88, .72, .5], 12, 6, r() * 3); });
    arRing(r, 40, 360, 1000, (x, z) => { const k = r(); if (k < .5) { const h = 50 + r() * 50; b.cyl(x, 0, z, 9, 8, h, [.3, .6, .3], 8); b.sphere(x, h, z, 8, 8, 8, [.3, .6, .3], 8, 4); [-1, 1].forEach(sd => { if (r() < .7) { const hy = h * (.35 + r() * .3); b.box(x + sd * 14, hy, z, 18, 7, 7, [.3, .6, .3]); b.cyl(x + sd * 22, hy, z, 6, 6, 24, [.3, .6, .3], 7); } }); sh.disc(x + 16, .3, z + 8, 22, 12, .3); } else b.sphere(x, 4, z, 16 + r() * 14, 10 + r() * 8, 14 + r() * 10, [.72, .5, .36], 7, 4, r() * 3); });
    for (let k = 0; k < 6; k++) { const x = -1500 + k * 600 + r() * 200, z = -1300 - r() * 300, h = 200 + r() * 200, w = 260 + r() * 200; b.box(x, h / 2, z, w, h, w * .6, [.72, .4, .26]); b.box(x, h + 8, z, w * 1.05, 16, w * .64, [.82, .5, .32]); } },
  scifi(b, sh, r) { const st = 80; for (let z = -1400; z < 1400; z += st) for (let x = -1800; x < 1800; x += st) { const k = ((x / st + z / st) & 1) ? .16 : .13; b.quad([x + 1, -1, z + 1], [x + st - 1, -1, z + 1], [x + st - 1, -1, z + st - 1], [x + 1, -1, z + st - 1], [k, k * .95, k * 1.4, 1]); }
    for (let k = -1800; k < 1800; k += 160) { b.box(k, -.6, 0, 3, 1, 2800, [.1, .9, .85, .9]); }
    arRing(r, 30, 420, 1100, (x, z) => { const h = 60 + r() * 220; b.box(x, h / 2, z, 36, h, 36, [.2, .2, .3]); b.box(x, h * .7, z + 18.5, 6, h * .5, 1, r() < .5 ? [.1, .9, .85, .9] : [1, .25, .6, .9]); b.box(x, h + 3, z, 40, 6, 40, [.3, .3, .42]); });
    [[-380, -200], [380, -200], [-380, 100], [380, 100]].forEach(([x, z]) => { b.box(x, 22, z, 60, 44, 34, [.26, .24, .4]); b.box(x, 40, z + 17.5, 48, 18, 1, [.05, .3, .4, .9]); }); },
  space(b, sh, r) { // yıldızlar, gezegenler, süzülen kayalar; arena kristal bir ada
    for (let i = 0; i < 420; i++) { const a = r() * TAU, el = r() * 1.2 - .1, d = 2600, x = Math.cos(a) * Math.cos(el) * d, y = Math.sin(el) * d - 300, z = Math.sin(a) * Math.cos(el) * d - 600, s = 3 + r() * 6; b.box(x, y, z, s, s, s, [1, 1, .95, .9]); }
    b.sphere(-900, 500, -1700, 380, 380, 380, [.85, .5, .35], 18, 12); b.cyl(-900, 500, -1700, 620, 620, 4, [.9, .75, .55, .9], 30, false); b.sphere(1100, 300, -1500, 180, 180, 180, [.35, .5, .9], 14, 10);
    for (let i = 0; i < 18; i++) { const a = r() * TAU, d = 500 + r() * 700, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 300, y = -100 + r() * 260, s = 20 + r() * 50; b.sphere(x, y, z, s, s * .6, s, [.4, .34, .46], 7, 5, r() * 3); b.sphere(x, y + s * .5, z, s * .9, s * .2, s * .9, [.4, .6, .35], 7, 3); }
    b.cyl(0, -420, 0, 30, 170, 380, [.3, .22, .4], 10, false); b.sphere(0, -60, 0, 180, 40, 180, [.36, .28, .46], 12, 5); },
  dungeon(b, sh, r) { arGround(b, 1300, [.2, .18, .17], -1, .02);
    for (let k = -380; k <= 380; k += 40) [[k, -370, 0], [-380, k, 1], [380, k, 1]].forEach(([x, z, v]) => { if (v === 1 && k > 300) return; const h = 120 + (r() < .2 ? 20 : 0); b.box(x, h / 2, z, v ? 30 : 40, h, v ? 40 : 30, [.32 + r() * .06, .3 + r() * .05, .3 + r() * .05]); });
    [[-200, -360], [0, -360], [200, -360], [-370, -150], [370, -150], [-370, 100], [370, 100]].forEach(([x, z]) => { b.box(x, 80, z, 6, 16, 6, [.3, .2, .1]); b.sphere(x, 92, z, 6, 9, 6, [1, .6, .2, .9], 8, 6); });
    [[-330, -330], [330, -330]].forEach(([x, z]) => { b.cyl(x, 0, z, 26, 26, 160, [.36, .34, .34], 10); });
    for (let i = 0; i < 12; i++) b.box(-300 + r() * 600, 1, -340 - r() * 20, 12, 3, 8, [.85, .82, .74]); },
  palace(b, sh, r) { const st = 100; for (let z = -1300; z < 1300; z += st) for (let x = -1700; x < 1700; x += st) { const k = ((x / st + z / st) & 1) ? [.9, .87, .8] : [.3, .24, .3]; b.quad([x, -1, z], [x + st, -1, z], [x + st, -1, z + st], [x, -1, z + st], [...k, 1]); }
    for (let k = -1; k <= 1; k += 2) for (let z = -900; z < 400; z += 200) { const x = k * 430; b.cyl(x, 0, z, 26, 24, 260, [.94, .92, .86], 14); b.box(x, 266, z, 64, 14, 64, [.95, .78, .3]); b.box(x, 6, z, 60, 12, 60, [.95, .78, .3]); }
    b.box(0, 150, -1000, 1400, 300, 30, [.6, .2, .25]); b.box(0, 0.2, -650, 160, 1, 700, [.75, .12, .16]);
    b.box(0, 40, -900, 80, 80, 60, [.95, .78, .3]); b.box(0, 100, -925, 80, 60, 10, [.75, .12, .16]);
    for (let i = 0; i < 3; i++) { const z = -650 + i * 300; b.cyl(0, 380, z, 50, 30, 30, [.95, .78, .3], 12); for (let k = 0; k < 8; k++) b.sphere(Math.cos(k / 8 * TAU) * 48, 372, z + Math.sin(k / 8 * TAU) * 48, 5, 7, 5, [1, .95, .75, .9], 6, 4); } },
  warzone(b, sh, r) { // su balonu cephesi: çamurlu toprak, dikenli tel, kamuflaj ağlı kuleler, çadırlar, cip, varil yığınları
    arGround(b, 2200, [.36, .4, .24], -1, .06, 11);
    b.box(0, -16, 0, 880, 30, 880, [.4, .32, .22]);
    for (let k = -440; k <= 440; k += 40) [[k, -446], [k, 446], [-446, k], [446, k]].forEach(([x, z]) => { b.box(x, 14, z, 4, 28, 4, [.4, .3, .2]); });
    [[0, -446, 880, 0], [0, 446, 880, 0], [-446, 0, 0, 880], [446, 0, 0, 880]].forEach(([x, z, w, d2]) => { for (let j = 0; j < 3; j++) b.box(x, 8 + j * 8, z, w || 1.2, 1.2, d2 || 1.2, [.55, .55, .58]); });
    const tower = (x, z) => { [[-20, -20], [20, -20], [-20, 20], [20, 20]].forEach(([dx, dz]) => kLine(b, [x + dx * 1.4, 0, z + dz * 1.4], [x + dx, 120, z + dz], 4, [.42, .3, .18])); b.box(x, 124, z, 60, 6, 60, [.48, .34, .2]); for (const sd of [-1, 1]) { b.box(x + sd * 28, 140, z, 4, 30, 60, [.44, .48, .3]); b.box(x, 140, z + sd * 28, 60, 30, 4, [.44, .48, .3]); } b.cyl(x, 156, z, 46, 0, 26, [.36, .42, .26], 4, false); };
    [[-560, -560], [560, -560], [-620, 300], [620, 280]].forEach(([x, z]) => tower(x, z));
    const tent = (x, z, ry) => { const cs = Math.cos(ry), sn = Math.sin(ry), P = (lx, y, lz) => [x + lx * cs + lz * sn, y, z - lx * sn + lz * cs]; for (const sd of [-1, 1]) b.quad(P(-60, 0, sd * 40), P(60, 0, sd * 40), P(60, 46, 0), P(-60, 46, 0), [.4, .44, .28, 1]); b.tri(P(-60, 0, -40), P(-60, 0, 40), P(-60, 46, 0), [.34, .38, .24, 1]); b.tri(P(60, 0, -40), P(60, 0, 40), P(60, 46, 0), [.34, .38, .24, 1]); };
    tent(-300, -640, 0); tent(300, -660, 0); tent(-720, -100, Math.PI / 2);
    const jeep = (x, z, ry) => { b.box(x, 24, z, 90, 26, 50, [.36, .42, .26], ry); b.box(x - 8, 44, z, 40, 16, 46, [.3, .36, .22], ry); [-1, 1].forEach(a => [-1, 1].forEach(c => b.wheel(x + a * 30 * Math.cos(ry), 13, z + c * 26 - a * 30 * Math.sin(ry), 13, 8, [.1, .1, .1], 10))); };
    jeep(700, -260, .3);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d2 = 520 + r() * 700, x = Math.cos(a) * d2 * 1.2, z = Math.sin(a) * d2 - 200; if (z > 380) continue; const k = r(); if (k < .4) { for (let j = 0; j < 3; j++) b.cyl(x + j * 22, 0, z, 10, 10, 30, [[.25, .4, .7], [.7, .2, .2], [.3, .35, .3]][j], 10); } else if (k < .7) arTree(b, sh, r, x, z, .9 + r() * .4, -1); else b.sphere(x, -4, z, 40 + r() * 30, 8, 30 + r() * 20, [.3, .24, .16], 8, 3); }
    for (let k = 0; k < 9; k++) b.sphere(-2200 + k * 550, -60, -1900 - r() * 200, 460 + r() * 200, 220 + r() * 120, 300, [.34, .42, .3], 12, 6);
  },
  atoll(b, sh, r) { // asit gölü: parlayan yeşil yüzey, adanın altında kaya kökü, çevrede kayalıklar, ölü palmiyeler, batık gemi
    const st = 60, AY = -44; for (let z = -1700; z < 1500; z += st) for (let x = -2100; x < 2100; x += st) { const c = (xx, zz) => { const n = Math.sin(xx * .011 + zz * .008) * .5 + Math.sin(xx * .027 - zz * .031) * .5 + Math.sin(xx * .061 + zz * .047) * .25, k = Math.max(0, n), dk = Math.max(0, -n); return [.2 + k * .55 - dk * .08, .62 + k * .38 - dk * .2, .1 + k * .12, .9]; }; b.quad([x, AY, z], [x + st, AY, z], [x + st, AY, z + st], [x, AY, z + st], null, c(x, z), c(x + st, z), c(x + st, z + st), c(x, z + st)); }
    b.cyl(0, AY - 140, 0, 250, 300, 120, [.3, .24, .2], 20, false);                  // ada kökü (asidin içinde)
    // kayalık halka (topların durduğu sütunlar + aralardaki kaya yığınları)
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26, x = Math.cos(a) * 350, z = Math.sin(a) * 350; const top = z > 150 ? -22 : 40; b.cyl(x, AY - 20, z, 46, 34, top - AY + 20, [.34, .29, .25], 9); b.cyl(x, top, z, 34, 30, 4, [.42, .36, .3], 9);
      const a2 = a + TAU / 24, x2 = Math.cos(a2) * (380 + r() * 40), z2 = Math.sin(a2) * (380 + r() * 40); if (z2 < 260) b.sphere(x2, AY + 6, z2, 24 + r() * 20, 18 + r() * 26, 24 + r() * 20, [.3 + r() * .06, .26, .22], 8, 6); }
    // uzak kayalıklar ve ölü palmiyeler
    for (let i = 0; i < 40; i++) { const a = r() * TAU, d = 620 + r() * 900, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 250; if (z > 300) continue; const w = 50 + r() * 110, h = 30 + r() * 180; b.cyl(x, AY - 20, z, w, w * .55, h + 20, [.3 + r() * .05, .27, .22], 7, false); b.cyl(x, AY + h, z, w * .55, w * .4, 6, [.36, .4, .22], 7);
      if (r() < .45) { const ph = 60 + r() * 50, lean = (r() - .5) * .5; kLine(b, [x, AY + h, z], [x + lean * ph, AY + h + ph, z], 5, [.42, .34, .24]); for (let k = 0; k < 5; k++) { const aa = k / 5 * TAU; kLine(b, [x + lean * ph, AY + h + ph, z], [x + lean * ph + Math.cos(aa) * 30, AY + h + ph - 14, z + Math.sin(aa) * 30], 2.5, [.46, .4, .26]); } } }
    // batık korsan gemisi (kuzeyde) ve yüzen variller
    { const x = 520, z = -640; b.box(x, AY + 10, z, 260, 50, 80, [.36, .24, .14], .5, .12); b.box(x - 40, AY + 50, z - 10, 16, 160, 16, [.4, .3, .2], .5, -.3); b.box(x - 30, AY + 130, z - 20, 90, 60, 3, [.85, .82, .72], .5, -.3); }
    for (let i = 0; i < 10; i++) { const a = r() * TAU, d = 420 + r() * 300, x = Math.cos(a) * d, z = Math.sin(a) * d - 80; if (z > 250) continue; b.cyl(x, AY - 6, z, 12, 12, 24, [.8, .2, .12], 10); b.cyl(x, AY + 6, z, 12.4, 12.4, 4, [1, .82, .2], 10); }
    // asitten yükselen buhar
    for (let i = 0; i < 22; i++) { const a = r() * TAU, d = 300 + r() * 600, x = Math.cos(a) * d, z = Math.sin(a) * d - 200; if (z > 250 || Math.hypot(x, z) < 330) continue; for (let k = 0; k < 3; k++) b.sphere(x + k * 6, AY + 20 + k * 26, z, 22 + k * 8, 14 + k * 4, 22 + k * 8, [.8, 1, .7, .62], 8, 5); }
  },
  fort(b, sh, r) { // çöl kalesi: kum avlu, dört yanda mazgallı surlar, köşe kuleleri, surlarda toplar
    AR_BUILD.desert(b, sh, r);
    const st = [.82, .66, .46], dk = [.66, .5, .34];
    [[0, -340, 760, 30, 0], [-360, 0, 30, 700, 1], [360, 0, 30, 700, 1]].forEach(([x, z, w, d2, v]) => { b.box(x, 40, z, w, 80, d2, st); const L2 = v ? d2 : w; for (let k = -L2 / 2 + 10; k < L2 / 2; k += 30) b.box(v ? x : x + k, 90, v ? z + k : z, v ? w : 16, 20, v ? 16 : d2, dk); });
    // güney (kameraya yakın) sur: alçak, mazgallı; alanı dört taraftan kapatır
    b.box(0, 22, 345, 760, 44, 26, st); for (let k = -370; k < 380; k += 30) b.box(k, 50, 345, 16, 14, 26, dk);
    [[-360, -340], [360, -340], [-360, 345], [360, 345]].forEach(([x, z]) => { b.cyl(x, 0, z, 56, 50, 140, st, 14); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; b.box(x + Math.cos(a) * 50, 150, z + Math.sin(a) * 50, 18, 20, 12, dk, -a); } b.cyl(x, 140, z, 4, 4, 70, [.4, .3, .2], 6); b.box(x + 18, 196, z, 34, 20, 2, [.85, .2, .15]); });

  },
  lunapark(b, sh, r) { // çarpışan araba pisti: lunapark gecesi
    arGround(b, 1700, [.24, .2, .26], -1, .02);
    // dönme dolap
    const fw = (x, z, R2) => { const y0 = R2 + 30; for (let k = 0; k < 24; k++) { const a0 = k / 24 * TAU, a1 = (k + 1) / 24 * TAU; kLine(b, [x + Math.cos(a0) * R2, y0 + Math.sin(a0) * R2, z], [x + Math.cos(a1) * R2, y0 + Math.sin(a1) * R2, z], 5, [.85, .85, .9]); if (k % 2 === 0) { kLine(b, [x, y0, z], [x + Math.cos(a0) * R2, y0 + Math.sin(a0) * R2, z], 2.5, [.7, .7, .76]); b.sphere(x + Math.cos(a0) * R2, y0 + Math.sin(a0) * R2, z, 6, 6, 6, [[1, .3, .4], [1, .85, .2], [.3, .8, 1]][k % 3].concat(.9), 6, 4); const cx = x + Math.cos(a0) * R2, cy = y0 + Math.sin(a0) * R2 - 22; b.box(cx, cy, z, 26, 20, 22, [[.9, .2, .3], [.2, .6, .9], [1, .8, .2], [.3, .8, .4]][k % 4]); } } kLine(b, [x - 60, 0, z - 30], [x, y0, z], 8, [.6, .6, .66]); kLine(b, [x + 60, 0, z - 30], [x, y0, z], 8, [.6, .6, .66]); kLine(b, [x - 60, 0, z + 30], [x, y0, z], 8, [.6, .6, .66]); kLine(b, [x + 60, 0, z + 30], [x, y0, z], 8, [.6, .6, .66]); b.sphere(x, y0, z, 14, 14, 14, [1, .9, .5, .9], 8, 6); };
    fw(-620, -620, 230);
    // atlıkarınca
    const cx = 600, cz = -420; b.cyl(cx, 0, cz, 130, 130, 14, [.9, .85, .75], 20); b.cyl(cx, 14, cz, 20, 20, 120, [.95, .8, .3], 10); b.cyl(cx, 130, cz, 150, 0, 60, [.85, .2, .3], 20, false); for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; b.sphere(cx + Math.cos(a) * 150, 130, cz + Math.sin(a) * 150, 4, 4, 4, [1, .9, .55, .9], 6, 4); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, x = cx + Math.cos(a) * 100, z = cz + Math.sin(a) * 100; b.cyl(x, 14, z, 2, 2, 116, [.9, .85, .6], 6); b.box(x, 50 + (k % 2) * 14, z, 12, 18, 34, [[1, 1, 1], [.4, .3, .2], [.9, .7, .5]][k % 3], -a); }
    // çadırlar, ışıklı direkler, ışık ipleri
    for (let i = 0; i < 7; i++) { const x = -900 + i * 300, z = -900 - (i % 2) * 80; b.cyl(x, 0, z, 80, 80, 60, i % 2 ? [.9, .2, .25] : [.95, .95, .95], 12); b.cyl(x, 60, z, 90, 0, 80, i % 2 ? [.95, .95, .95] : [.2, .4, .9], 12, false); }
    for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) { const x = sd * 420, z = -320 + k * 150; b.cyl(x, 0, z, 4, 3, 120, [.3, .3, .35], 6); b.sphere(x, 124, z, 8, 8, 8, [1, .85, .5, .9], 8, 5); if (k < 4) for (let j = 1; j < 8; j++) { const u = j / 8; b.sphere(x, 120 - Math.sin(u * Math.PI) * 24, z + 150 * u, 3.5, 3.5, 3.5, [[1, .3, .4], [1, .85, .2], [.3, .8, 1], [.4, 1, .5]][j % 4].concat(.9), 5, 3); } }
    // pist zemini kenarı: yastıklı duvarlar arena çizicisinde
  },
  lavalake(b, sh, r) { // lav gölünden yükselen bazalt sütunlar; çevrede yanardağ kayaları
    const st = 50; for (let z = -1500; z < 1300; z += st) for (let x = -2000; x < 2000; x += st) { const c = (xx, zz) => { const n = Math.sin(xx * .013 + zz * .009) * .5 + Math.sin(xx * .031 - zz * .027) * .5, k = Math.max(0, n); return [1, .32 + k * .4, .05 + k * .12, .9]; }; b.quad([x, -140, z], [x + st, -140, z], [x + st, -140, z + st], [x, -140, z + st], null, c(x, z), c(x + st, z), c(x + st, z + st), c(x, z + st)); }
    for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 460 + r() * 900, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 300; if (z > 220) continue; const w = 40 + r() * 90, h = 60 + r() * 260; b.cyl(x, -150, z, w, w * .6, h + 150, [.16 + r() * .05, .1, .09], 7, false); b.cyl(x, h, z, w * .6, w * .5, 6, [.26, .14, .1], 7); }
    b.cyl(0, -150, -1500, 1000, 220, 1100, [.18, .1, .08], 14, false); b.cyl(0, 940, -1500, 224, 210, 12, [1, .5, .1, .9], 14); b.cyl(0, 930, -1500, 236, 236, 22, [1, .32, .05, .9], 14, false);
    for (let i = 0; i < 30; i++) { const x = (r() - .5) * 1600, z = -500 - r() * 700; b.sphere(x, -138, z, 30 + r() * 40, 5, 30 + r() * 40, [1, .85, .4, .9], 8, 3); }
  },
  canyon(b, sh, r, ws = 1) { // kızıl kanyon: katmanlı mesalar, kuzeyde Tepegöz'ün arkasında yükselen uçurum
    arGround(b, 2000, [.66, .4, .26], -1, .05, 7);
    const A = 300 * ws; b.box(0, -20, 0, 2 * A + 12, 38, 2 * A + 12, [.55, .32, .2]);
    // arena kenarı: yarı gömülü kaya sırası
    for (let k = -A; k <= A; k += 34) [[k, -A - 14], [k, A + 14], [-A - 14, k], [A + 14, k]].forEach(([x, z], j) => b.sphere(x + (r() - .5) * 8, 2, z + (r() - .5) * 8, 14 + r() * 8, 8 + r() * 7, 12 + r() * 6, [.5 + r() * .12, .3, .2], 7, 4, r() * 3));
    // dev bir yaratığın iskeleti (sol), kırık taş sütunlar ve meşaleler (sağ)
    const bone = [.92, .88, .78]; for (let k = 0; k < 7; k++) { const z = -260 + k * 46, x0 = -A - 120; kLine(b, [x0, 0, z], [x0 - 30, 70 - Math.abs(k - 3) * 6, z + 6], 7, bone); kLine(b, [x0 - 30, 70 - Math.abs(k - 3) * 6, z + 6], [x0 - 90, 8, z + 12], 6, bone); } kLine(b, [-A - 130, 64, -280], [-A - 130, 40, 60], 10, bone); b.sphere(-A - 120, 26, -320, 34, 26, 40, bone, 10, 7);
    for (let k = 0; k < 4; k++) { const x = A + 110 + (k % 2) * 60, z = -220 + k * 120, h = 60 + r() * 110; b.cyl(x, 0, z, 18, 16, h, [.78, .66, .5], 10); for (let j = 0; j < h; j += 22) b.cyl(x, j, z, 19, 19, 3, [.6, .5, .38], 10); b.box(x + 18, 6, z + 20, 26, 12, 22, [.74, .62, .46], r()); }
    [[-A - 40, -A + 40], [A + 40, -A + 40], [-A - 40, A - 40], [A + 40, A - 40]].forEach(([x, z]) => { b.cyl(x, 0, z, 4, 3, 70, [.35, .22, .12], 6); b.cyl(x, 66, z, 9, 12, 10, [.25, .18, .12], 8); b.sphere(x, 82, z, 9, 14, 9, [1, .62, .2, .9], 8, 6); b.sphere(x, 80, z, 5, 8, 5, [1, .92, .55, .9], 6, 4); });
    const band = (y) => [[.62, .32, .2], [.74, .44, .28], [.55, .26, .16], [.8, .54, .36]][Math.floor(y / 40) % 4];
    const mesa = (x, z, w, d, h) => { for (let y = 0; y < h; y += 40) { const sh2 = 1 - y / h * .18; b.box(x, y + 20, z, w * sh2, 40, d * sh2, band(y)); } b.box(x, h + 3, z, w * .82, 6, d * .82, [.84, .6, .42]); };
    // kuzey uçurum (Tepegöz'ün arkasında) + mesalar arası halat köprü
    for (let k = 0; k < 24; k++) { const x = -330 + k * 28, y = 330 - Math.sin(k / 23 * Math.PI) * 50; b.box(x, y, -900, 24, 3, 40, [.5, .34, .2]); } kLine(b, [-340, 352, -880], [340, 352, -880], 2, [.7, .6, .4]); kLine(b, [-340, 352, -920], [340, 352, -920], 2, [.7, .6, .4]);
    for (let k = 0; k < 9; k++) mesa(-900 + k * 225, -860 - (k % 2) * 60, 260, 220, 360 + ((k * 53) % 160));
    // yan duvarlar
    for (let k = 0; k < 6; k++) { mesa(-600 - (k % 2) * 60, -380 + k * 150, 180, 160, 160 + ((k * 71) % 120)); mesa(600 + (k % 2) * 60, -360 + k * 150, 180, 160, 150 + ((k * 37) % 130)); }
    // uzak tepeler
    for (let k = 0; k < 10; k++) mesa(-2200 + k * 480, -1800 - (k % 3) * 160, 340, 260, 500 + ((k * 97) % 300));
    // kuru ağaçlar, kayalar, kemikler
    arRing(r, 34, 360, 900, (x, z) => { const k = r(); if (k < .3) { b.cyl(x, 0, z, 5, 3, 60, [.36, .24, .16], 6); for (let j = 0; j < 4; j++) { const a = r() * TAU; kLine(b, [x, 40 + j * 6, z], [x + Math.cos(a) * 30, 62 + j * 8, z + Math.sin(a) * 30], 3, [.36, .24, .16]); } } else b.sphere(x, 6, z, 16 + r() * 20, 10 + r() * 10, 14 + r() * 16, [.6 + r() * .1, .36, .24], 7, 4, r() * 3); });
  },
  forge(b, sh, r) { // Demirci Kalesi: taş kule tepesinde platform; kayalık dağlar, kale kuleleri, ocaklar, zincirler, lav nehri
    const stone = k => [.42 + k * .1, .38 + k * .09, .35 + k * .08];
    // platformu taşıyan taş kule (taş sıraları)
    for (let i = 0; i < 12; i++) { const y0 = -40 - i * 70, rT = 286 - i * 4, rB = 286 - (i + 1) * 4; b.cyl(0, y0 - 70, 0, rB, rT, 70, stone(i % 2 ? .1 : .35), 28, false); for (let k = 0; k < 28; k++) { const a = (k + (i % 2) * .5) / 28 * TAU; b.box(Math.cos(a) * (rT + .5), y0 - 35, Math.sin(a) * (rT + .5), 2, 70, 2, [.25, .22, .2], -a); } }
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; b.box(Math.cos(a) * 298, -26, Math.sin(a) * 298, 26, 34, 18, stone(.3), -a + Math.PI / 2); }   // konsol taşları
    // aşağıda lav nehri ve kızıl kaya zemini
    for (let z = -3200; z < 2200; z += 200) for (let x = -3600; x < 3600; x += 200) { const n = Math.sin(x * .004 + z * .003) * .03; b.quad([x, -902, z], [x + 200, -902, z], [x + 200, -902, z + 200], [x, -902, z + 200], [.24 + n, .14 + n, .12, 1]); }
    [[-1400, .0011, 260, 0], [600, .0009, 300, 2], [-300, .0014, 220, 4]].forEach(([z0, f, amp, ph]) => { const zc = x => z0 + Math.sin(x * f + ph) * amp; for (let x = -3600; x < 3600; x += 60) { const za = zc(x), zb = zc(x + 60), w1 = 70 + Math.sin(x * .003 + ph) * 25, w2 = 70 + Math.sin((x + 60) * .003 + ph) * 25;
      b.quad([x, -899, za - w1 - 30], [x + 60, -899, zb - w2 - 30], [x + 60, -899, zb + w2 + 30], [x, -899, za + w1 + 30], [.9, .3, .05, .9]);
      b.quad([x, -898, za - w1 * .55], [x + 60, -898, zb - w2 * .55], [x + 60, -898, zb + w2 * .55], [x, -898, za + w1 * .55], [1, .62, .14, .9]);
      b.quad([x, -897.5, za - w1 * .18], [x + 60, -897.5, zb - w2 * .18], [x + 60, -897.5, zb + w2 * .18], [x, -897.5, za + w1 * .18], [1, .88, .45, .9]); } });
    // çevre kayalık zirveler (sivri, katmanlı)
    for (let i = 0; i < 24; i++) { const a = r() * TAU, d = 800 + r() * 1800, x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d - 700; if (z > 100) continue; const h = 700 + r() * 900, w = 160 + r() * 220; b.cyl(x, -900, z, w * 1.6, w * .4, h, [.3 + r() * .06, .22, .2], 7, false); b.cyl(x, -900 + h, z, w * .4, 0, 120 + r() * 160, [.26, .2, .18], 6, false); }
    // kale kuleleri (bayraklı) + aralarda zincirler
    const tower = (x, z, s2) => { const top = -40 + 120 * s2; b.cyl(x, -900, z, 90 * s2, 80 * s2, top + 900, stone(.25), 14); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; b.box(x + Math.cos(a) * 80 * s2, top + 14, z + Math.sin(a) * 80 * s2, 26 * s2, 28, 16 * s2, stone(.3), -a); } b.cyl(x, top, z, 74 * s2, 0, 120 * s2, [.42, .16, .12], 12, false); b.cyl(x, top + 110 * s2, z, 2, 2, 70, [.3, .3, .3], 6); b.box(x + 22, top + 110 * s2 + 56, z, 40, 22, 1.5, [.85, .15, .12]); for (let k = 0; k < 3; k++) b.box(x + Math.cos(k) * 82 * s2, top - 40, z + Math.sin(k) * 82 * s2 + 4, 8, 14, 2, [1, .7, .3, .9]); return [x, top, z]; };
    const T = [tower(-760, -560, 1.1), tower(760, -620, 1.2), tower(-980, 60, .9), tower(980, 0, .95)];
    T.forEach(([x, y, z]) => { const a = [0, -30, 0], c = [x * .97, y - 20, z * .97], n = 26; for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, sag = t => -Math.sin(t * Math.PI) * 120, P = t => [Math.cos(Math.atan2(z, x)) * 300 + (c[0] - Math.cos(Math.atan2(z, x)) * 300) * t, a[1] + (c[1] - a[1]) * t + sag(t), Math.sin(Math.atan2(z, x)) * 300 + (c[2] - Math.sin(Math.atan2(z, x)) * 300) * t]; const p0 = P(t0), p1 = P(t1); kLine(b, p0, p1, 5, k % 2 ? [.32, .32, .36] : [.42, .42, .46]); } });
    // ocaklar (yan çıkıntılarda): taş fırın, kızgın ağız, örs, kıvılcımlı duman
    [[-520, -300], [540, -260]].forEach(([x, z]) => { b.cyl(x, -200, z, 120, 140, 180, stone(.2), 12); b.box(x, 0, z, 120, 70, 90, stone(.15)); b.box(x, -8, z + 45.5, 54, 38, 2, [1, .5, .1, .9]); b.box(x, -2, z + 46.5, 40, 22, 1, [1, .85, .4, .9]); b.cyl(x - 30, 36, z - 20, 16, 12, 140, stone(.1), 10, false); b.box(x + 90, 6, z + 10, 46, 16, 22, [.22, .22, .25]); b.box(x + 90, 18, z + 10, 60, 8, 20, [.3, .3, .34]); b.box(x + 90, -10, z + 10, 18, 18, 14, [.22, .22, .25]); });
  },
  pazar(b, sh, r) { // semt pazarı: tenteli tezgâhlar, kasalarla meyve-sebze, baharat, satıcılar, flamalar, cumbalı evler, cami
    // arnavut kaldırımı zemin
    b.quad([-2000, -1.6, -1600], [2000, -1.6, -1600], [2000, -1.6, 1400], [-2000, -1.6, 1400], [.26, .23, .2, 1]);   // derz
    const st = 30; for (let z = -1500; z < 1300; z += st) for (let x = -1900; x < 1900; x += st) { const ox = ((z / st) & 1) * 15, h = ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5) % 1 + 1) % 1, k = .44 + h * .14, w = h > .5 ? .9 : 0; b.quad([x + ox + 2, -1 + w, z + 2], [x + ox + st - 2, -1 + w, z + 2], [x + ox + st - 2, -1 + w, z + st - 2], [x + ox + 2, -1 + w, z + st - 2], [k * 1.02, k * .95, k * .86, 1]); }
    const PROD = [[.86, .14, .12], [1, .55, .1], [1, .88, .2], [.38, .14, .46], [.22, .6, .2], [.85, .1, .25], [.95, .72, .4]];
    const AWN = [[[.9, .2, .2], [1, 1, 1]], [[.2, .45, .85], [1, 1, 1]], [[.1, .55, .3], [1, .95, .7]], [[1, .7, .1], [.85, .2, .2]], [[.55, .2, .55], [1, .9, .5]]];
    const person = (x, z, ry) => { const c = [[.2, .3, .6], [.6, .2, .2], [.25, .5, .3], [.5, .4, .25], [.85, .7, .2]][Math.floor(r() * 5)]; b.cyl(x, 0, z, 9, 7, 44, c, 8); b.sphere(x, 54, z, 9, 10, 9, [.92, .74, .58], 8, 6); b.sphere(x, 59, z, 9.5, 5, 9.5, r() < .5 ? [.2, .15, .1] : [.9, .9, .9], 8, 4); b.box(x, 30, z + Math.cos(ry) * 8, 22, 18, 3, [.95, .95, .95], ry); };
    // tezgâh: masa + kasalar (meyve/sebze yığını) + direkler + eğimli çizgili tente + fiyat tabelası + satıcı
    const stall = (cx, cz, ry, w = 130) => {
      const cs = Math.cos(ry), sn = Math.sin(ry), P = (lx, y, lz) => [cx + lx * cs + lz * sn, y, cz - lx * sn + lz * cs];
      const t = P(0, 0, 0); b.box(t[0], 22, t[2], w, 44, 54, [.6, .4, .22], ry); b.box(t[0], 45, t[2], w + 6, 3, 58, [.72, .5, .28], ry);
      const kinds = [0, 1, 2, 3, 4, 5, 6].sort(() => r() - .5).slice(0, 3);
      kinds.forEach((kd, i) => { const lx = -w / 2 + w / 6 + i * w / 3, c = P(lx, 0, 4); b.box(c[0], 52, c[2], w / 3 - 8, 12, 40, [.66, .46, .24], ry); const col = PROD[kd];
        for (let j = 0; j < 12; j++) { const p = P(lx - 12 + (j % 4) * 8, 0, 4 - 12 + Math.floor(j / 4) * 12); b.sphere(p[0], 62 + Math.floor(j / 4) % 2 * 2 + (j % 3 ? 0 : 3), p[2], 5.6, 5.6, 5.6, col.map(v => v * (.88 + r() * .2)), 7, 5); } });
      if (r() < .45) { const p = P(w / 2 + 26, 0, 10); b.sphere(p[0], 14, p[2], 16, 14, 16, [.15, .45, .18], 10, 7); b.sphere(p[0] + 10, 12, p[2] + 14, 14, 12, 14, [.18, .5, .2], 10, 7); }   // karpuzlar
      [-1, 1].forEach(sd => [-1, 1].forEach(fd => { const p = P(sd * (w / 2 + 2), 0, fd * 28); b.cyl(p[0], 0, p[2], 2.6, 2.6, fd < 0 ? 128 : 108, [.45, .3, .16], 6); }));
      const aw = AWN[Math.floor(r() * AWN.length)], n = 8;
      for (let k = 0; k < n; k++) { const x0 = -w / 2 - 10 + (w + 20) * k / n, x1 = -w / 2 - 10 + (w + 20) * (k + 1) / n; b.quad(P(x0, 130, -36), P(x1, 130, -36), P(x1, 104, 46), P(x0, 104, 46), [...aw[k % 2], 1]); const fl = P((x0 + x1) / 2, 0, 46); b.box(fl[0], 98, fl[2], (w + 20) / n - 1, 12, 1.5, [...aw[k % 2]], ry); }
      const sg = P(0, 0, 30); b.box(sg[0], 72, sg[2], 26, 16, 2, [1, 1, .96], ry); b.box(sg[0], 72, sg[2] + .2, 18, 3, 2.2, [.85, .1, .1], ry);
      const sp = P(-w / 4, 0, -46); person(sp[0], sp[2], ry);
      sh.disc(t[0] + 20, .2, t[2] + 30, w * .7, 50, .3);
    };
    // arka sıra ve yanlar
    for (let k = 0; k < 6; k++) stall(-560 + k * 224, -430, 0);
    for (let k = 0; k < 3; k++) { stall(-430, -230 + k * 190, Math.PI / 2, 120); stall(430, -230 + k * 190, -Math.PI / 2, 120); }
    // baharat tezgâhı: renkli koni yığınlar
    [[-640, 80], [640, 60]].forEach(([x, z]) => { b.box(x, 20, z, 110, 40, 60, [.55, .36, .2]); [[.85, .2, .1], [.95, .65, .1], [.6, .3, .1], [.95, .85, .2], [.35, .5, .2], [.8, .4, .3]].forEach((c, i) => { const px = x - 40 + (i % 3) * 40, pz = z - 14 + Math.floor(i / 3) * 28; b.cyl(px, 40, pz, 14, 14, 6, [.85, .75, .55], 10); b.cyl(px, 46, pz, 13, 0, 18, c, 10, false); }); });
    // el arabaları
    [[-620, -120], [600, -160]].forEach(([x, z], i) => { b.box(x, 34, z, 80, 22, 50, [.62, .38, .18], i); [-1, 1].forEach(sd => b.wheel(x + sd * 44, 22, z, 22, 6, [.4, .26, .14], 12)); b.box(x - 60, 30, z, 50, 4, 4, [.5, .32, .16], i); for (let j = 0; j < 5; j++) b.sphere(x - 24 + j * 12, 52, z + (j % 2 ? 8 : -8), 12, 10, 12, [.16, .46, .18], 9, 6); });
    // flamalı fener ipleri (yüksekte, sahneyi kapatmaz)
    const bunting = (x0, z0, x1, z1, y) => { const N = 22; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, sag = k => y - Math.sin(k * Math.PI) * 30, xa = x0 + (x1 - x0) * t0, za = z0 + (z1 - z0) * t0, xb = x0 + (x1 - x0) * t1, zb = z0 + (z1 - z0) * t1, c = [[.9, .2, .2], [1, .85, .2], [.2, .5, .9], [.2, .7, .35], [.95, .5, .8]][i % 5]; b.tri([xa, sag(t0), za], [xb, sag(t1), zb], [(xa + xb) / 2, sag((t0 + t1) / 2) - 20, (za + zb) / 2], [...c, 1]); if (i % 3 === 0) b.sphere(xa, sag(t0) - 6, za, 5, 6, 5, [1, .85, .5, .9], 7, 5); } };
    bunting(-560, -430, 560, -430, 170); bunting(-430, -430, -430, 160, 150); bunting(430, -430, 430, 160, 150); bunting(-430, -250, 430, -250, 210);
    // cumbalı eski evler (arka) + cami kubbesi ve minare
    for (let k = 0; k < 9; k++) { const x = -1000 + k * 250, z = -680 - (k % 2) * 30, h = 120 + r() * 50, wc = [[.95, .9, .8], [.9, .75, .62], [.82, .86, .92], [.96, .84, .72], [.85, .9, .78]][k % 5];
      b.box(x, h / 2, z, 200, h, 120, wc); b.box(x, h * .7, z + 70, 120, h * .38, 22, wc.map(v => v * .92)); for (let j = 0; j < 3; j++) b.box(x - 40 + j * 40, h * .72, z + 81.2, 22, 26, 1, [.3, .45, .55, .9]);
      b.box(x - 40, h * .32, z + 60.6, 26, 40, 1, [.45, .3, .18]); for (const sd of [-1, 1]) b.quad([x - 108, h, z + sd * 66], [x + 108, h, z + sd * 66], [x + 108, h + 46, z], [x - 108, h + 46, z], [.72, .32, .2]); b.tri([x - 100, h, z - 60], [x - 100, h, z + 60], [x - 100, h + 46, z], wc); b.tri([x + 100, h, z - 60], [x + 100, h, z + 60], [x + 100, h + 46, z], wc); }
    b.box(150, 110, -1250, 520, 220, 340, [.92, .88, .8]); b.sphere(150, 220, -1250, 170, 140, 170, [.72, .78, .82], 16, 8); b.cyl(150, 350, -1250, 4, 2, 50, [.85, .7, .3], 6); [-1, 1].forEach(sd => b.sphere(150 + sd * 200, 220, -1150, 60, 50, 60, [.72, .78, .82], 12, 6));
    b.cyl(-250, 0, -1180, 24, 20, 470, [.95, .93, .88], 12); b.cyl(-250, 330, -1180, 32, 32, 14, [.9, .88, .82], 12); b.cyl(-250, 470, -1180, 22, 0, 90, [.72, .78, .82], 12, false);
    // ağaçlar (çınar) köşelerde
    [[-760, 240], [760, 220], [-860, -520], [880, -540]].forEach(([x, z]) => arTree(b, sh, r, x, z, 1.5, -1));
  },
  orchard(b, sh, r) { // meyve bahçesi: sıra sıra meyve ağaçları, ahır, yel değirmeni, tezgâh, saman balyaları, ayçiçekleri
    arGround(b, 1700, [.38, .6, .26], -1, .05, 3);
    // sürülmüş tarla şeritleri (arkada)
    for (let k = 0; k < 14; k++) { const z = -1500 + k * 46; b.box(0, -.4, z, 2600, 1, 30, k % 2 ? [.5, .36, .22] : [.44, .3, .18]); }
    // meyve ağacı sıraları (elma, portakal, limon)
    const fr = [[.88, .12, .12], [1, .55, .1], [1, .9, .2]];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { const x = -1000 + i * 250 + (row % 2) * 125, z = -480 - row * 190; if (Math.abs(x) < 380 && z > -400) continue; arTree(b, sh, r, x, z, 1.1 + r() * .3, -1, fr[(i + row) % 3]); }
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) arTree(b, sh, r, sd * (470 + (i % 2) * 120), -300 + i * 150, 1 + r() * .3, -1, fr[i % 3]);
    // kırmızı ahır
    const bx = -720, bz = -300; b.box(bx, 60, bz, 180, 120, 140, [.72, .16, .14]); for (const sd of [-1, 1]) b.quad([bx - 96, 120, bz + sd * 76], [bx + 96, 120, bz + sd * 76], [bx + 96, 178, bz], [bx - 96, 178, bz], [.3, .28, .3]);
    b.tri([bx + 90, 120, bz - 70], [bx + 90, 120, bz + 70], [bx + 90, 175, bz], [.72, .16, .14]); b.tri([bx - 90, 120, bz - 70], [bx - 90, 120, bz + 70], [bx - 90, 175, bz], [.72, .16, .14]);
    b.box(bx + 90.6, 46, bz, 1, 80, 70, [.95, .95, .92]); b.box(bx + 91.2, 46, bz, 1, 72, 6, [.72, .16, .14]); b.box(bx + 91.2, 46, bz, 1, 6, 64, [.72, .16, .14]); b.box(bx + 90.6, 140, bz, 1, 26, 30, [.95, .95, .92]);
    // yel değirmeni
    const wx = 760, wz = -420; b.cyl(wx, 0, wz, 46, 30, 200, [.92, .88, .8], 10); b.cyl(wx, 200, wz, 36, 0, 50, [.55, .3, .2], 10, false);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .3; b.box(wx + Math.cos(a) * 70, 190 + Math.sin(a) * 70, wz + 36, 14, 130, 3, [.95, .93, .88], 0, 0); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .3, ca = Math.cos(a), sa = Math.sin(a); const P = (u, v) => [wx + ca * u - sa * v, 190 + sa * u + ca * v, wz + 37]; b.quad(P(18, -9), P(128, -9), P(128, 9), P(18, 9), [.96, .94, .9]); }
    // meyve tezgâhı + sandıklar
    const sx = 540, sz = -120; b.box(sx, 26, sz, 120, 52, 50, [.62, .42, .22]); for (let k = 0; k < 8; k++) b.box(sx - 52 + k * 15, 92, sz, 15, 4, 64, k % 2 ? [1, 1, 1] : [.9, .2, .2]); [-54, 54].forEach(x => b.cyl(sx + x, 52, sz + 22, 2.5, 2.5, 40, [.5, .34, .18], 6));
    for (let k = 0; k < 3; k++) { const c = fr[k]; b.box(sx - 36 + k * 36, 56, sz, 30, 10, 30, [.58, .38, .18]); for (let j = 0; j < 6; j++) b.sphere(sx - 44 + k * 36 + (j % 3) * 8, 64, sz - 6 + Math.floor(j / 3) * 12, 5, 5, 5, c, 7, 5); }
    [[-440, -60], [-470, 10], [-430, 60], [450, 120]].forEach(([x, z], i) => { b.box(x, 13, z, 34, 26, 26, [.66, .45, .22], i); for (let j = 0; j < 4; j++) b.sphere(x - 8 + (j % 2) * 16, 28, z - 6 + Math.floor(j / 2) * 12, 6, 6, 6, fr[i % 3], 7, 5); });
    // saman balyaları, ayçiçekleri
    [[-560, 120], [-600, 150], [620, 60], [-300, -560], [330, -580]].forEach(([x, z]) => { b.cyl(x - 14, 0, z, 22, 22, 26, [.9, .76, .36], 12); b.cyl(x + 18, 0, z + 8, 22, 22, 26, [.86, .72, .32], 12); });
    for (let i = 0; i < 26; i++) { const x = -380 + i * 30 + (r() - .5) * 10, z = -370 - r() * 20; b.cyl(x, 0, z, 1.6, 1.4, 40 + r() * 16, [.3, .55, .2], 5); const y = 44 + r() * 14; b.sphere(x, y, z + 2, 9, 9, 3, [1, .82, .1], 10, 4); b.sphere(x, y, z + 4, 4, 4, 2, [.4, .25, .1], 8, 4); }
    // uzak tepeler
    for (let k = 0; k < 9; k++) b.sphere(-1800 + k * 450 + r() * 100, -60, -1700 - r() * 200, 420 + r() * 200, 240 + r() * 140, 280, [.34, .55, .3], 12, 6);
  },
  icepeak(b, sh, r) { // bulutların üstünde dev buz sütunu; çevrede başka buz kuleleri, aşağıda donmuş deniz
    const ice = (k) => [.62 + k * .2, .82 + k * .1, .96, 1];
    // ana sütun: yukarıda dar, aşağı genişleyen, katman katman (renk bantlı) buz
    for (let i = 0; i < 14; i++) { const y0 = -30 - i * 100, rT = 150 + i * 14, rB = 150 + (i + 1) * 14; b.cyl(0, y0 - 100, 0, rB, rT, 100, ice(i % 2 ? .2 : .55), 12, false); }
    b.cyl(0, -64, 0, 120, 150, 36, [.8, .92, 1], 16, false);   // platformun altındaki taşıyıcı yaka
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = Math.cos(a) * 128, z = Math.sin(a) * 128, h = 30 + r() * 60; b.cyl(x, -64 - h, z, 0, 9 + r() * 6, h, [.85, .95, 1], 6, false); }   // sarkıtlar
    // çevrede buz kuleleri (tepeleri karlı)
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = 900 + r() * 1500, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d - 600; if (z > 150) continue; const top = -380 + r() * 520, w = 90 + r() * 140; b.cyl(x, -1400, z, w * 1.6, w, top + 1400, ice(r() * .6), 9, false); b.cyl(x, top, z, w, w * .7, 30, [.96, .98, 1], 9); if (r() < .6) b.cyl(x, top + 30, z, w * .7, 0, 80 + r() * 140, [.86, .94, 1], 7, false); }
    // bulut denizi (sütunların ortasında)
    for (let i = 0; i < 160; i++) { const a = r() * TAU, d = 320 + r() * 2200, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 500; if (z > 400) continue; const s2 = 70 + r() * 140; b.sphere(x, -560 + r() * 60, z, s2 * 1.5, s2 * .45, s2, [1, 1, 1, .9], 9, 5, r() * 3); }
    // aşağıda donmuş deniz ve uzak karlı dağlar
    for (let z = -4000; z < 2000; z += 500) for (let x = -5000; x < 5000; x += 500) b.quad([x, -1400, z], [x + 500, -1400, z], [x + 500, -1400, z + 500], [x, -1400, z + 500], [.8, .9, .98, 1]);
    for (let k = 0; k < 14; k++) { const x = -4200 + k * 640 + r() * 200, z = -3300 - r() * 500, h = 1700 + r() * 900; b.cyl(x, -1400, z, 700 + r() * 300, 0, h, [.66, .76, .9], 7, false); b.cyl(x, -1400 + h * .6, z, 300, 0, h * .4, [1, 1, 1], 7, false); }
  },
  glacier(b, sh, r) { // donmuş göl: ortada buz kütleleri (oyun), çevrede karlı kıyı, buzdağları, çamlar
    const lake = (x, z) => Math.pow(x / 600, 2) + Math.pow((z + 40) / 540, 2);
    // göl suyu (derin mavi, kıyıya doğru turkuaz)
    const st = 60; for (let z = -720; z < 720; z += st) for (let x = -900; x < 900; x += st) { const c = (xx, zz) => { const k = clamp(lake(xx, zz), 0, 1), n = Math.sin(xx * .03 + zz * .02) * .03; return [.06 + k * .12 + n, .24 + k * .3 + n, .42 + k * .26 + n, 1]; }; b.quad([x, -24, z], [x + st, -24, z], [x + st, -24, z + st], [x, -24, z + st], null, c(x, z), c(x + st, z), c(x + st, z + st), c(x, z + st)); }
    // karlı arazi: gölün dışında, uzaklaştıkça yükselen tümsekli kar
    const sh2 = (x, z) => { const L = lake(x, z); if (L < 1) return -30; return -6 + Math.min(1, (L - 1) * 2.2) * 10 + Math.max(0, L - 1.6) * 40 + Math.sin(x * .013 + z * .009) * 8 + Math.sin(x * .031 - z * .027) * 4; };
    const sc = (x, z) => { const n = Math.sin(x * .02 + z * .017) * .02 + Math.sin(x * .07) * .01; return [.93 + n, .96 + n, 1, 1]; };
    const S2 = 80; for (let z = -2000; z < 1200; z += S2) for (let x = -2600; x < 2600; x += S2) { if (lake(x + S2 / 2, z + S2 / 2) < .8) continue; b.quad([x, sh2(x, z), z], [x + S2, sh2(x + S2, z), z], [x + S2, sh2(x + S2, z + S2), z + S2], [x, sh2(x, z + S2), z + S2], null, sc(x, z), sc(x + S2, z), sc(x + S2, z + S2), sc(x, z + S2)); }
    // kıyı buzu halkası
    for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, x = Math.cos(a) * 600 * 1.0, z = Math.sin(a) * 540 - 40; if (z > 260) continue; b.sphere(x, -18, z, 60 + r() * 40, 10, 40 + r() * 30, [.86, .94, 1], 8, 4, a); }
    // gölde yüzen küçük buz parçaları
    for (let i = 0; i < 40; i++) { const a = r() * TAU, d = 340 + r() * 180, x = Math.cos(a) * d * 1.1, z = Math.sin(a) * d - 40; if (Math.max(Math.abs(x), Math.abs(z)) < 330 || z > 250 || lake(x, z) > .9) continue; const s2 = 10 + r() * 22; b.cyl(x, -24, z, s2, s2 * .85, 6, [.92, .97, 1], 6); }
    // karlı çamlar, kar tepecikleri, buz sarkıtlı kayalar
    for (let i = 0; i < 140; i++) { const a = r() * TAU, d = 700 + r() * 1300, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 300; if (z > 240 || lake(x, z) < 1.15) continue; const y = sh2(x, z), k = r();
      if (k < .62) arPine(b, x, z, 1 + r() * .9, y - 2, true); else if (k < .82) b.sphere(x, y, z, 40 + r() * 50, 16 + r() * 14, 34 + r() * 30, [.95, .97, 1], 9, 5, r() * 3); else { b.sphere(x, y + 6, z, 22 + r() * 18, 14 + r() * 10, 18 + r() * 14, [.5, .54, .62], 7, 4, r() * 3); b.sphere(x, y + 18, z, 18, 6, 14, [.97, .98, 1], 7, 3); } }
    // buzdağları (sivri, iki tonlu) ve uzak karlı dağlar
    [[-760, -620, 1.3], [820, -560, 1.1], [-980, -120, .9], [1000, -40, 1]].forEach(([x, z, s3]) => { b.cyl(x, -24, z, 110 * s3, 0, 260 * s3, [.78, .9, 1], 7, false); b.cyl(x + 40 * s3, -24, z + 20, 80 * s3, 0, 190 * s3, [.66, .84, .98], 6, false); b.cyl(x - 50 * s3, -24, z - 10, 60 * s3, 0, 140 * s3, [.9, .96, 1], 6, false); });
    for (let k = 0; k < 12; k++) { const x = -2600 + k * 470 + r() * 120, z = -1900 - r() * 300, h = 600 + r() * 600; b.cyl(x, -10, z, 380 + r() * 180, 0, h, [.7, .78, .9], 7, false); b.cyl(x, -10 + h * .55, z, 175, 0, h * .45, [1, 1, 1], 7, false); }
    // iglo, kardan adam, penguenler (kıyıda, arkada)
    const ig = [-520, -520]; b.sphere(ig[0], sh2(...ig), ig[1], 70, 56, 70, [.96, .98, 1], 14, 8); for (let k = 0; k < 4; k++) b.box(ig[0], sh2(...ig) + 14 + k * 13, ig[1], 140 - k * 18, .8, 140 - k * 18, [.78, .86, .94]); b.box(ig[0] + 40, sh2(...ig) + 18, ig[1] + 56, 40, 36, 30, [.96, .98, 1]); b.box(ig[0] + 40, sh2(...ig) + 16, ig[1] + 71.5, 24, 26, 1, [.2, .25, .35, .9]);
    const sm = [560, -470], sy = sh2(...sm); b.sphere(sm[0], sy + 24, sm[1], 26, 24, 26, [1, 1, 1], 12, 8); b.sphere(sm[0], sy + 60, sm[1], 18, 17, 18, [1, 1, 1], 12, 8); b.sphere(sm[0], sy + 86, sm[1], 13, 12, 13, [1, 1, 1], 12, 8); b.cyl(sm[0], sy + 86, sm[1] + 12, 2.6, 0, 12, [1, .5, .1], 6); [-5, 5].forEach(x => b.sphere(sm[0] + x, sy + 90, sm[1] + 11, 2, 2, 2, [.05, .05, .05], 5, 3)); b.cyl(sm[0], sy + 96, sm[1], 14, 14, 3, [.15, .15, .2], 10); b.cyl(sm[0], sy + 98, sm[1], 9, 9, 16, [.15, .15, .2], 10); b.box(sm[0], sy + 76, sm[1], 40, 5, 6, [.85, .15, .2]);
    [[-640, -330], [-600, -300], [660, -260], [700, -300], [-300, -600], [320, -620]].forEach(([x, z]) => { const y = sh2(x, z); b.sphere(x, y + 14, z, 9, 15, 8, [.08, .08, .12], 8, 6); b.sphere(x, y + 14, z + 4, 6, 11, 5, [1, 1, 1], 8, 6); b.sphere(x, y + 32, z, 7, 7, 7, [.08, .08, .12], 8, 5); b.box(x, y + 31, z + 7, 3, 2, 5, [1, .6, .1]); });
  },
  town(b, sh, r) { arGround(b, 1500, [.62, .56, .5], -1, .03);
    for (let i = 0; i < 28; i++) { const a = -Math.PI + (i / 27) * Math.PI * 1.0 - .1, d = 520 + r() * 180; const x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 60; if (z > 260) continue; arHouse(b, r, x, z, .9 + r() * .5, -a - Math.PI / 2); }
    [[-380, -260], [380, -260], [-380, 120], [380, 120]].forEach(([x, z]) => arLamp(b, x, z));
    [[-420, -40], [420, -60]].forEach(([x, z], i) => { b.box(x, 22, z, 70, 44, 50, [.6, .4, .2]); for (let k = 0; k < 6; k++) b.box(x - 30 + k * 12, 52, z, 12, 4, 58, k % 2 ? [1, 1, 1] : [.85, .2, .2]); });
    arRing(r, 16, 400, 900, (x, z) => arTree(b, sh, r, x, z, .9 + r() * .4, -1)); }
};
function arEnv(E, th, ws = 1) {
  const key = th + '|' + ws; if (AR_ENV[key]) return AR_ENV[key];
  const r = srnd(th.length * 1009 + 7), b = new MB(), sh = new MB();
  (AR_BUILD[th] || AR_BUILD.park)(b, sh, r, ws);
  // arenanın kendisi: kalın taban (kenarlar), zeminin altında
  const slab = { ice: [.75, .88, .98], rink: [.3, .32, .45], stadium: [.36, .3, .4], volcano: [.3, .18, .14], desert: [.7, .55, .36], scifi: [.22, .2, .34], space: [.46, .38, .62], dungeon: [.3, .28, .28], palace: [.85, .75, .5], town: [.55, .45, .38], park: [.45, .36, .26], garden: [.45, .36, .26] }[th] || [.45, .36, .26];
  if (!['space', 'glacier', 'icepeak', 'forge', 'canyon', 'lavalake', 'warzone', 'atoll'].includes(th)) { b.box(0, -15, 0, 612, 27, 612, slab); b.box(0, -2.2, 0, 618, 1.4, 618, slab.map(v => Math.min(1, v * 1.2))); }
  const [a, s2] = split(b), m = new MB(); m.d = s2.d.concat(sh.d);
  return (AR_ENV[key] = { m: E.mesh(a), sh: E.mesh(m) });
}
// atlas: ayaktakiler tek tuvale
let AT = null;
function atlas() { if (!AT) { AT = document.createElement('canvas'); AT.width = 2048; AT.height = 2048; } return AT; }
const arCam = { key: '', D: 0 };
function arFit(E, asp, fov, tilt, top, extra, tg = [0, 0, 30], ws = 1) {
  const key = asp.toFixed(3) + '|' + top.toFixed(3) + '|' + tilt.toFixed(3) + '|' + (extra ? 1 : 0) + '|' + ws; if (arCam.key === key) return arCam.D;
  const corners = [[-300, 0, -300], [300, 0, -300], [-300, 0, 300], [300, 0, 300], [-300, 40, -300], [300, 40, -300]].map(c => [c[0] * ws, c[1], c[2] * ws]).concat(extra || []);
  let lo = 300, hi = 4000;
  for (let i = 0; i < 30; i++) { const D = (lo + hi) / 2, eye = [tg[0], tg[1] + D * Math.sin(tilt), D * Math.cos(tilt) + tg[2]], VP = M4.mul(M4.persp(fov, asp, 20, 6000), M4.look(eye, tg, [0, 1, 0]));
    const ok = corners.every(([x, y, z]) => { const X = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], Y = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], W = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; return W > 0 && Math.abs(X / W) < (asp < .85 ? 1.07 : .97) && Y / W < 1 - top * 2 && Y / W > -.97; });
    if (ok) hi = D; else lo = D; }
  arCam.key = key; arCam.D = hi; return hi;
}
// o: { id, flat, fk, q, sw, sh, dpr, sx, sy, top, t, R }
// oyuna özel 3B nesneler (zemin dokusu + panolara ek)
const AR_EXTRA = {};
let FRUIT = null;
function fruitModels(E) {
  if (FRUIT) return FRUIT;
  const S = 1.35, M = [];
  { const b = new MB(); b.sphere(0, 0, 0, 11 * S, 10.5 * S, 11 * S, [.86, .12, .12], 14, 10); b.sphere(-3.5 * S, 4 * S, -3.5 * S, 3.2 * S, 3.2 * S, 3.2 * S, [1, .7, .7, .85], 6, 4); b.cyl(0, 8.5 * S, 0, 1.2 * S, .9 * S, 6 * S, [.42, .26, .12], 5); b.sphere(4.5 * S, 13 * S, 0, 5.5 * S, 1.3 * S, 2.8 * S, [.3, .7, .25], 8, 4, .5); M.push(b); }                     // elma
  { const b = new MB(); for (let i = 0; i <= 8; i++) { const a = -1 + i / 8 * 2, x = Math.sin(a) * 15 * S, y = (1 - Math.cos(a)) * 9 * S - 4 * S, rr = (4.6 - Math.abs(a) * 1.6) * S; b.sphere(x, y, 0, rr, rr, rr, [.98, .86, .22], 8, 6); } b.sphere(-12.6 * S, 4.4 * S, 0, 1.8 * S, 1.8 * S, 1.8 * S, [.35, .25, .1], 5, 3); b.sphere(12.6 * S, 4.4 * S, 0, 1.6 * S, 1.6 * S, 1.6 * S, [.35, .25, .1], 5, 3); M.push(b); }  // muz
  { const b = new MB(); b.cyl(0, -10 * S, 0, 1.5 * S, 10 * S, 18 * S, [.9, .12, .2], 10, false); b.sphere(0, 8 * S, 0, 10 * S, 3 * S, 10 * S, [.9, .12, .2], 10, 4); for (let k = 0; k < 14; k++) { const a = k * 2.4, h = -6 + (k % 5) * 3, rr = (1.5 + (h + 10) / 18 * 8.5) * S; b.box(Math.cos(a) * rr, h * S, Math.sin(a) * rr, 1.2 * S, 1.6 * S, 1.2 * S, [1, .9, .4, .9]); } for (let k = 0; k < 6; k++) b.box(Math.cos(k) * 6 * S, 10 * S, Math.sin(k) * 6 * S, 9 * S, 1.2 * S, 3.4 * S, [.25, .65, .25], -k); M.push(b); }  // çilek
  { const b = new MB(); [[0, 6, 0], [-5, 3, 3], [5, 3, -2], [0, 1, -5], [-4, -2, -3], [4, -2, 3], [0, -4, 2], [-2, -8, -1], [2, -8, 1], [0, -12, 0], [-7, 1, -3], [7, 1, 2]].forEach(([x, y, z]) => b.sphere(x * S, y * S, z * S, 4.4 * S, 4.4 * S, 4.4 * S, [.5, .18, .62], 8, 6)); b.cyl(0, 9 * S, 0, 1, .8, 6 * S, [.4, .28, .14], 5); b.sphere(4 * S, 12 * S, 0, 5 * S, 1.2 * S, 3 * S, [.3, .65, .25], 8, 4); M.push(b); }  // üzüm
  { const b = new MB(), pts = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU - Math.PI / 2, rr = (k % 2 ? 6.5 : 15) * S; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } const col = [1, .82, .2, .9], z0 = -4 * S, z1 = 4 * S; for (let k = 0; k < 10; k++) { const p = pts[k], q = pts[(k + 1) % 10]; b.tri([0, 0, z1 + 2 * S], [p[0], p[1], z1], [q[0], q[1], z1], col); b.tri([0, 0, z0 - 2 * S], [q[0], q[1], z0], [p[0], p[1], z0], col); b.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], [1, .7, .1, .9]); } M.push(b); }  // yıldız
  { const b = new MB(); b.sphere(0, 0, 0, 12 * S, 12 * S, 12 * S, [.12, .12, .16], 14, 10); b.sphere(-4 * S, 5 * S, -4 * S, 3 * S, 3 * S, 3 * S, [.6, .6, .7, .85], 6, 4); b.cyl(0, 10 * S, 0, 3.4 * S, 3.4 * S, 4 * S, [.4, .4, .45], 8); b.cyl(0, 14 * S, 0, 1 * S, 1 * S, 7 * S, [.75, .65, .45], 5); M.push(b); }  // bomba
  { const b = new MB(); b.cyl(0, -8 * S, 0, 9 * S, 13 * S, 14 * S, [.66, .42, .2], 12, false); for (let k = 0; k < 3; k++) b.cyl(0, (-6 + k * 4.5) * S, 0, (9.6 + k * 1.3) * S, (9.8 + k * 1.3) * S, 1.4 * S, [.52, .32, .14], 12, false); for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; b.box(Math.cos(a) * 12 * S, 6 * S + Math.sin(a) * 12 * S, 0, 3 * S, 3 * S, 3 * S, [.55, .34, .16]); } [[-4, 7, 2, [.86, .12, .12]], [4, 7, -2, [.98, .86, .22]], [0, 8, 4, [.5, .18, .62]]].forEach(([x, y, z, c]) => b.sphere(x * S, y * S, z * S, 4.5 * S, 4.5 * S, 4.5 * S, c, 8, 5)); M.push(b); }  // sepet
  const spark = new MB(); spark.sphere(0, 0, 0, 4, 4, 4, [1, .75, .2, .9], 8, 5);
  FRUIT = { m: M.map(b => E.mesh(b)), spark: E.mesh(spark) };
  return FRUIT;
}
// Buz Sumo: pist, buzul kulesinin tepesinde kalın bir buz kütlesi; pist daraldıkça kütle de daralır
AR_EXTRA.buzsumo = (E, R, L) => {
  const Rr = Math.round(((R.d && R.d.R) || 250) * 2) / 2, st = AR_EXTRA._bs || (AR_EXTRA._bs = { R: -1, m: E.mesh(null, true) });
  if (st.R !== Rr) { st.R = Rr; const b = new MB(), seg = 64;
    for (let i = 0; i < seg; i++) { const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      // katmanlı yan yüz: üstte kar bandı, altta mavi buz tabakaları, aşağı doğru daralan kütle
      const bands = [[-1, -9, Rr, Rr, [.97, .99, 1, 1]], [-9, -22, Rr, Rr - 3, [.72, .88, .98, 1]], [-22, -34, Rr - 3, Rr - 8, [.58, .8, .96, 1]], [-34, -60, Rr - 8, Rr * .72, [.5, .74, .94, 1]], [-60, -96, Rr * .72, 150, [.44, .68, .9, 1]]];
      bands.forEach(([y0, y1, r0, r1, c]) => b.quad(P(a0, r0, y0), P(a1, r0, y0), P(a1, r1, y1), P(a0, r1, y1), c));
      if (i % 2 === 0) { const a = (a0 + a1) / 2, r = Rr - 6, h = 16 + ((i * 37) % 24); b.cyl(Math.cos(a) * r, -34 - h, Math.sin(a) * r, 0, 4.5, h, [.86, .96, 1], 5, false); } }
    E.update(st.m, b); }
  L.push({ m: st.m });
};
// Dönen Çekiç: gerçek balyoz(lar) + dişli göbek + platform kenarı
let HAMMER = null;
function hammerModel(E) {
  if (HAMMER) return HAMMER;
  const mk = (band) => { const b = new MB(), CR = 280, HUB = 46;
    // meşe sap: halkalı, uca doğru incelir (yerel +x radyal)
    const L0 = HUB - 6, L1 = CR - 64, seg = 10; for (let k = 0; k < seg; k++) { const x0 = L0 + (L1 - L0) * k / seg, x1 = L0 + (L1 - L0) * (k + 1) / seg; b.box((x0 + x1) / 2, 22, 0, x1 - x0 + .4, 13 - k * .25, 13 - k * .25, k % 2 ? [.62, .42, .22] : [.58, .38, .2]); }
    b.box(L1 - 8, 22, 0, 18, 15.5, 15.5, [.3, .3, .34]); b.box(L0 + 18, 22, 0, 24, 15, 15, [.25, .2, .18]);
    // çelik kafa: gövde + vuruş yüzleri (pahlı) + kama + boya bandı
    const hx = CR - 34; b.box(hx, 30, 0, 64, 52, 84, [.36, .37, .42]); b.box(hx, 30, 43, 56, 44, 4, [.58, .6, .66]); b.box(hx, 30, -43, 56, 44, 4, [.58, .6, .66]); b.box(hx, 30, 46, 46, 34, 3, [.72, .74, .8]); b.box(hx, 30, -46, 46, 34, 3, [.72, .74, .8]);
    b.box(hx, 56.5, 0, 66, 2, 86, [.48, .5, .56]); b.box(hx, 30, 0, 66, 10, 86, band); b.box(hx - 8, 57.8, 0, 14, 1.2, 12, [.62, .42, .22]);
    return E.mesh(b); };
  const hub = new MB(); hub.cyl(0, 0, 0, 52, 48, 34, [.3, .3, .34], 20); hub.cyl(0, 34, 0, 40, 34, 18, [.42, .42, .48], 20); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; hub.box(Math.cos(a) * 50, 17, Math.sin(a) * 50, 8, 26, 10, [.5, .5, .56], -a); } for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; hub.sphere(Math.cos(a) * 30, 52, Math.sin(a) * 30, 3, 2, 3, [.7, .7, .76], 6, 3); } hub.cyl(0, 52, 0, 12, 10, 8, [1, .72, .1], 12);
  const rim = new MB(); for (let i = 0; i < 72; i++) { const a0 = i / 72 * TAU, a1 = (i + 1) / 72 * TAU, P = (a, r2, y) => [Math.cos(a) * r2, y, Math.sin(a) * r2]; rim.quad(P(a0, 280, -1), P(a1, 280, -1), P(a1, 282, -40), P(a0, 282, -40), [.3, .3, .34, 1]); rim.quad(P(a0, 282, -12), P(a1, 282, -12), P(a1, 283, -22), P(a0, 283, -22), [.5, .5, .55, 1]); }
  HAMMER = { red: mk([.75, .16, .12]), blue: mk([.15, .45, .85]), hub: E.mesh(hub), rim: E.mesh(rim) };
  return HAMMER;
}
AR_EXTRA.cekic = (E, R, L) => {
  const H = hammerModel(E), d = R.d || {};
  L.push({ m: H.rim }, { m: H.hub, M: M4.trs(0, 0, 0, -(d.a1 || 0) * 2) });
  L.push({ m: H.red, M: M4.trs(0, 0, 0, -(d.a1 || 0)) });
  if (d.two) L.push({ m: H.blue, M: M4.trs(0, 0, 0, -(d.a2 || 0)) });
};
// Tepegözden Kaçış: dev Tepegöz + göz ışınları + ateş topları
let CYC = null;
// gerçek model (tepegoz_model.js) varsa: ölçek ve konum
const TGM = { s: 225, x0: .15, z0: -540, y0: 24 };
const TGE = window.__TEPEGOZ ? [(.06 - TGM.x0) * TGM.s, TGM.y0 + (.745 + .95) * TGM.s, TGM.z0 + .3 * TGM.s] : [0, 292, -232];   // 3B göz merkezi
function tgLoad() {
  const M = window.__TEPEGOZ; if (!M) return null;
  const dec = s2 => Uint8Array.from(atob(s2), c => c.charCodeAt(0)).buffer, P = new Uint16Array(dec(M.p)), Nn = new Int8Array(dec(M.nr)), Cc = new Uint8Array(dec(M.c)), I = M.i32 ? new Uint32Array(dec(M.i)) : new Uint16Array(dec(M.i));
  const b = new MB(), d = b.d, mn = M.mn, ex = [M.mx[0] - mn[0], M.mx[1] - mn[1], M.mx[2] - mn[2]];
  for (let k = 0; k < I.length; k++) { const v = I[k], px = mn[0] + P[v * 3] / 65535 * ex[0], py = mn[1] + P[v * 3 + 1] / 65535 * ex[1], pz = mn[2] + P[v * 3 + 2] / 65535 * ex[2];
    d.push((px - TGM.x0) * TGM.s, TGM.y0 + (pz + .95) * TGM.s, TGM.z0 - py * TGM.s, Nn[v * 3] / 127, Nn[v * 3 + 2] / 127, -Nn[v * 3 + 1] / 127, Cc[v * 3] / 255, Cc[v * 3 + 1] / 255, Cc[v * 3 + 2] / 255, 1); }
  b.disc((.2 - TGM.x0) * TGM.s, TGM.y0 + 1, TGM.z0, 170, 100, .45);
  // ayağının bastığı kaya çıkıntısı: katmanlı taş, ön yüzü arenaya bakar, çatlaklar ve döküntü
  const px0 = 0, pz0 = TGM.z0 - 20, band = k => [[.55, .3, .2], [.66, .4, .26], [.5, .26, .17], [.72, .48, .32]][k % 4];
  for (let k = 0; k < 4; k++) { const h = TGM.y0 / 4, yy = k * h + h / 2, sc = 1 - k * .04; b.box(px0, yy, pz0, 460 * sc, h, 230 * sc, band(k)); }
  b.box(px0, TGM.y0 - 1, pz0, 440, 2, 222, [.78, .55, .38]);
  for (let k = 0; k < 12; k++) { const x = -210 + k * 38, z = pz0 + 112 + (k % 3) * 4; b.sphere(x, 6 + (k % 2) * 5, z, 16 + (k % 4) * 5, 10 + (k % 3) * 4, 12, band(k + 1), 7, 4, k); }
  for (let k = 0; k < 5; k++) b.box(-180 + k * 90, TGM.y0 * .5, pz0 + 115.5, 3, TGM.y0 * .8, 1, [.3, .16, .1]);
  return b;
}
function cycModel(E) {
  if (CYC) return CYC;
  const real = tgLoad();
  if (real) { const iris = new MB(); iris.sphere(0, 0, 0, 15, 15, 5, [.75, .9, 1, .9], 16, 8); iris.sphere(0, 0, 0, 12, 12, 5.5, [.3, .65, 1, .9], 16, 8); iris.sphere(0, 0, 4.5, 5.5, 5.5, 2.5, [.02, .04, .1], 12, 6); iris.sphere(-4, 4, 6, 2.4, 2.4, 1.2, [1, 1, 1, .9], 8, 4);
    const sock = new MB(); sock.sphere(0, 0, -4, 34, 27, 16, [.4, .46, .54], 18, 10); sock.sphere(0, 0, 0, 29, 24, 15, [.96, .97, 1], 18, 12); sock.sphere(0, 22, 2, 34, 7, 14, [.17, .18, .22], 12, 5);
    const glow = new MB(); glow.sphere(0, 0, 0, 30, 30, 30, [.5, .8, 1, .9], 12, 8);
    const ball = new MB(); ball.sphere(0, 0, 0, 14, 14, 14, [.55, .85, 1, .9], 10, 7); ball.sphere(0, 0, 0, 8, 8, 8, [1, 1, 1, .9], 8, 5);
    const [a2, s2] = split(real);
    CYC = { real: 1, body: E.mesh(a2), bodySh: E.mesh(s2), sock: E.mesh(sock), iris: E.mesh(iris), glow: E.mesh(glow), ball: E.mesh(ball), fx: E.mesh(null, true) }; return CYC; }
  const b = new MB(), skin = [.5, .6, .34], dk = [.32, .4, .2];
  b.sphere(0, 120, -400, 210, 190, 120, skin, 16, 10);                       // gövde
  b.box(0, 40, -420, 300, 120, 140, [.45, .3, .2]);                          // kemer/peştamal
  b.sphere(0, 300, -320, 118, 108, 104, skin, 18, 12);                       // kafa
  const limb = (a, c, r0, r1) => { const n = 10; for (let k = 0; k <= n; k++) { const u = k / n; b.sphere(a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u, r0 + (r1 - r0) * u, r0 + (r1 - r0) * u, r0 + (r1 - r0) * u, skin, 12, 8); } };
  [-1, 1].forEach(sd => { b.cyl(sd * 52, 380, -330, 16, 0, 80, [.92, .88, .76], 10, false); b.sphere(sd * 205, 210, -380, 72, 66, 70, skin, 14, 10); limb([sd * 210, 196, -380], [sd * 226, 96, -262], 40, 32); limb([sd * 226, 96, -262], [sd * 192, 38, -198], 30, 24); b.sphere(sd * 190, 30, -190, 46, 22, 40, skin, 12, 6); for (let k = 0; k < 4; k++) b.sphere(sd * 190 - 30 + k * 20, 26, -156, 10, 10, 14, dk, 8, 5); });
  b.sphere(0, 236, -228, 46, 14, 20, [.24, .1, .08], 12, 6); for (let k = 0; k < 5; k++) b.box(-28 + k * 14, 244, -212, 10, 10, 4, [.96, .94, .86]);  // ağız + dişler
  b.box(0, 348, -232, 150, 18, 30, dk, 0, .2);                                // kaş
  b.sphere(0, 292, -246, 74, 62, 34, [.98, .96, .9], 16, 10);                 // göz akı
  const iris = new MB(); iris.sphere(0, 0, 0, 34, 34, 9, [.86, .32, .1], 16, 8); iris.sphere(0, 0, 0, 30, 30, 9.5, [.95, .5, .12], 16, 8); iris.sphere(0, 0, 7, 15, 15, 4, [.05, .02, .02], 12, 6); iris.sphere(-10, 10, 10, 6, 6, 2, [1, 1, 1, .9], 8, 4);
  const glow = new MB(); glow.sphere(0, 0, 0, 34, 34, 34, [1, .45, .15, .9], 12, 8);
  const ball = new MB(); ball.sphere(0, 0, 0, 14, 14, 14, [1, .62, .15, .9], 10, 7); ball.sphere(0, 0, 0, 8, 8, 8, [1, .95, .6, .9], 8, 5);
  CYC = { body: E.mesh(b), iris: E.mesh(iris), glow: E.mesh(glow), ball: E.mesh(ball), fx: E.mesh(null, true) };
  return CYC;
}
// kayalar (siper) 3B
let TGROCK = null, TGST = { scorch: {} };
AR_EXTRA.tepe = (E, R, L, XB, WS = 1) => {
  const C = cycModel(E), d = R.d || {}, now = R.now, AT = d.at || [], t = performance.now() / 1000, Z = window.__PTTG || { ROCKS: [] };
  const P = (x, y) => [(x - 300) * WS, (y - 300) * WS];
  if (!TGROCK) { const b = new MB(); Z.ROCKS.forEach(([x, y, rr], k) => { const [X, Zz] = P(x, y), R2 = rr * WS; b.sphere(X, R2 * .45, Zz, R2 * 1.05, R2 * .95, R2 * .9, [.56, .34, .24], 9, 6, k); b.sphere(X - R2 * .25, R2 * 1.05, Zz + R2 * .1, R2 * .7, R2 * .6, R2 * .65, [.64, .4, .28], 8, 5, k + 1); b.sphere(X + R2 * .4, R2 * .25, Zz + R2 * .5, R2 * .45, R2 * .35, R2 * .4, [.5, .3, .2], 7, 4, k + 2); b.disc(X + 10, .5, Zz + 10, R2 * 1.5, R2 * 1.1, .4); }); const [a2, s2] = split(b); TGROCK = [E.mesh(a2), E.mesh(s2)]; }
  L.push({ m: TGROCK[0] }, { m: TGROCK[1], blend: 1, ns: 1 });
  const [lx0, ly0] = d.look || [300, 360], [tx, tz] = P(lx0, ly0), dx = tx - TGE[0], dy = 0 - TGE[1], dz = tz - TGE[2], dl = Math.hypot(dx, dy, dz);
  const charge = AT.filter(a => now < a[2] && a[2] - now < 1000 && a[1] === 'be'), firing = AT.some(a => now >= a[2] && now < a[3]), cu = charge.length ? 1 - Math.min(...charge.map(a => a[2] - now)) / 1000 : 0;
  L.push({ m: C.body }); if (C.bodySh) L.push({ m: C.bodySh, blend: 1, ns: 1 }); if (C.sock) L.push({ m: C.sock, M: M4.trs(TGE[0], TGE[1], TGE[2] - 4) });
  const k0 = C.real ? 14 : 26, ix = TGE[0] + dx / dl * k0, iy = TGE[1] + dy / dl * k0, iz = TGE[2] + dz / dl * k0 - (C.real ? 0 : 18), yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz));
  L.push({ m: C.iris, M: M4.trs(ix, iy, iz, yaw, pitch) });
  if (cu > 0 || firing) L.push({ m: C.glow, M: M4.trs(ix, iy, iz + 6, 0, 0, firing ? 1.5 : .5 + cu * 1.1 + .15 * Math.sin(t * 30)), blend: 1, ns: 1, tint: [1, 1, 1, firing ? .75 : .3 + cu * .4] });
  const fx = new MB(), fb = new MB(), BL = [.35, .7, 1, .9], WH = [.95, .98, 1, .9];
  // şarj: göze doğru dönerek akan kıvılcımlar
  if (cu > 0) for (let j = 0; j < 14; j++) { const a = j / 14 * TAU + t * 4, rr = (1 - ((t * 1.6 + j / 14) % 1)) * 70 * (1.2 - cu * .6); fx.sphere(ix + Math.cos(a) * rr, iy + Math.sin(a) * rr * .7, iz + 10, 2.4, 2.4, 2.4, WH, 5, 3); }
  AT.forEach(([id, k, t0, t1, x, y, side, B]) => {
    if (k === 'be' && B) {
      const [e0x, e0z] = P(B[0], B[1]), E0 = [e0x, 4, e0z], cl = (() => { const sx = B[0], sy = B[1], ddx = B[2] - sx, ddy = B[3] - sy; let u = 1; if (ddx) u = Math.min(u, ((ddx > 0 ? 600 : 0) - sx) / ddx); if (ddy) u = Math.min(u, ((ddy > 0 ? 600 : 0) - sy) / ddy); u = Math.max(0, u); return P(sx + ddx * u, sy + ddy * u); })(), G1 = [cl[0], 4, cl[1]], [ax, az] = P(x, y);
      if (now < t0 && t0 - now < 1000) { const u = 1 - (t0 - now) / 1000, w = .8 + u * 2.4 + (Math.sin(t * 40) > 0 ? .6 : 0);
        kLine(fx, [ix, iy, iz], E0, w, [1, .15, .1, .9]); kLine(fx, [E0[0], 3, E0[2]], [G1[0], 3, G1[2]], w, [1, .15, .1, .9]);
        for (let j = 0; j < 20; j++) { const a0 = j / 20 * TAU, a1 = (j + 1) / 20 * TAU, R1 = 30 - u * 12; kLine(fx, [ax + Math.cos(a0) * R1, 3, az + Math.sin(a0) * R1], [ax + Math.cos(a1) * R1, 3, az + Math.sin(a1) * R1], 2.2, [1, .25, .15, .9]); } }
      else if (now >= t0 && now < t1) { const u = (now - t0) / (t1 - t0), pulse = 1 + .15 * Math.sin(t * 50);
        const seg = (p0, p1) => { kLine(fb, p0, p1, 46 * pulse, [.3, .6, 1, .9]); kLine(fx, p0, p1, 18 * pulse, BL); kLine(fx, p0, p1, 7, WH);
          const L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), n = Math.max(6, Math.round(L2 / 26)); for (let h = 0; h < 3; h++) { let prev = null; for (let j = 0; j <= n; j++) { const v = j / n, cx = p0[0] + (p1[0] - p0[0]) * v, cy = p0[1] + (p1[1] - p0[1]) * v, cz = p0[2] + (p1[2] - p0[2]) * v, a = v * 14 + t * 22 + h * 2.1, rr = 16 + Math.sin(t * 70 + j * 3 + h) * 6, pt = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * (p1[1] === p0[1] ? .4 : 1), cz + Math.sin(a) * rr * (p1[1] === p0[1] ? 1 : .3)]; if (prev) kLine(fx, prev, pt, 2.2, [.75, .9, 1, .9]); prev = pt; } } };
        seg([ix, iy, iz], E0); seg([E0[0], 8, E0[2]], [G1[0], 8, G1[2]]);
        fx.sphere(E0[0], 10, E0[2], 26 * pulse, 16, 26 * pulse, [.7, .9, 1, .9], 10, 6);
        for (let j = 0; j < 16; j++) { const v = ((j * .618 + t * 3) % 1), px = E0[0] + (G1[0] - E0[0]) * v, pz = E0[2] + (G1[2] - E0[2]) * v, hgt = ((t * 140 + j * 37) % 60); fx.sphere(px + Math.sin(j * 7 + t * 20) * 14, 4 + hgt, pz + Math.cos(j * 5 + t * 18) * 14, 3 * (1 - hgt / 60) + 1, 3 * (1 - hgt / 60) + 1, 3 * (1 - hgt / 60) + 1, j % 2 ? WH : BL, 5, 3); }
        TGST.scorch[id] = { a: [E0[0], E0[2]], b: [G1[0], G1[2]], t: now }; }
    }
    if (k === 'bo' && now < t0) { const tt = 1 - clamp((t0 - now) / 700, 0, 1); if (tt > 0) { const [X2, Z2] = P(x, y), px = ix + (X2 - ix) * tt, pz = iz + (Z2 - iz) * tt, py = iy + (6 - iy) * tt + Math.sin(tt * Math.PI) * 120; L.push({ m: C.ball, M: M4.trs(px, py, pz, t * 6) }); for (let j = 1; j < 6; j++) { const t2 = Math.max(0, tt - j * .035), qx = ix + (X2 - ix) * t2, qz = iz + (Z2 - iz) * t2, qy = iy + (6 - iy) * t2 + Math.sin(t2 * Math.PI) * 120; fx.sphere(qx, qy, qz, 9 - j * 1.4, 9 - j * 1.4, 9 - j * 1.4, C.real ? [.5 + j * .08, .8, 1, .9] : [1, .5 + j * .08, .15, .9], 6, 4); } } }
    if (k === 'bo' && now >= t0 && now < t0 + 520) { const u = (now - t0) / 520, [X, Zz] = P(x, y), R0 = (30 + u * 34) * WS, Hh = 46 * (1 - u * .7); fx.sphere(X, Hh * .45, Zz, R0, Hh, R0, [.95, .32, .08, .9], 12, 8); fx.sphere(X, Hh * .55, Zz, R0 * .68, Hh * .8, R0 * .68, [1, .62, .16, .9], 10, 6); fx.sphere(X, Hh * .6, Zz, R0 * .36, Hh * .5, R0 * .36, [1, .95, .65, .9], 8, 5); TGST.scorch['b' + id] = { c: [X, Zz], r: R0 * .9, t: now }; }
    if (k === 'sw' && now >= t0 && now < t1) { const u = (now - t0) / (t1 - t0); for (let j = 0; j < 5; j++) { const zz = (-200 + j * 100) * WS, xe = (side ? 30 + (1 - u) * 250 : -30 - (1 - u) * 250) * WS; kLine(fb, [ix, iy, iz], [xe, 4, zz], 30, [.3, .6, 1, .9]); kLine(fx, [ix, iy, iz], [xe, 4, zz], 10, C.real ? BL : [1, .5, .12, .9]); fx.sphere(xe, 8, zz, 16, 10, 16, WH, 8, 4); } }
  });
  // yanık izleri: ışının ve ateşin bıraktığı kararmış zemin, yavaşça söner
  for (const [key, sc] of Object.entries(TGST.scorch)) { const a = (now - sc.t) / 3000; if (a >= 1 || a < 0) { delete TGST.scorch[key]; continue; } const al = (1 - a) * .9;
    if (sc.a) { const [x0, z0] = sc.a, [x1, z1] = sc.b, L2 = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L2 * 16, nz = (x1 - x0) / L2 * 16; fb.quad([x0 + nx, .8, z0 + nz], [x1 + nx, .8, z1 + nz], [x1 - nx, .8, z1 - nz], [x0 - nx, .8, z0 - nz], [.08 + .5 * (1 - a) * (1 - a), .05 + .25 * (1 - a) * (1 - a), .06 + .6 * (1 - a) * (1 - a), al]); }
    else { const [X, Zz] = sc.c; for (let j = 0; j < 16; j++) { const a0 = j / 16 * TAU, a1 = (j + 1) / 16 * TAU; fb.tri([X, .9, Zz], [X + Math.cos(a0) * sc.r, .9, Zz + Math.sin(a0) * sc.r], [X + Math.cos(a1) * sc.r, .9, Zz + Math.sin(a1) * sc.r], [.1, .06, .04, al]); } } }
  E.update(C.fx, fx); L.push({ m: C.fx, ns: 1 });
  if (!C.fb) C.fb = E.mesh(null, true); E.update(C.fb, fb); L.push({ m: C.fb, blend: 1, ns: 1, tint: [1, 1, 1, .45] });
};
// Kızgın Lav: karolar lav gölünden yükselen bazalt sütunlar; kızaran sütundan lav fışkırır; altınlar 3B döner
let LVM = null;
AR_EXTRA.lav = (E, R, L) => {
  const Z = window.__PTLV; if (!Z) return;
  if (!LVM) { const b = new MB(), O = Z.O - 300; for (let y = 0; y < Z.N; y++) for (let x = 0; x < Z.N; x++) { const cx = O + (x + .5) * Z.T, cz = O + (y + .5) * Z.T, w = Z.T - 6; for (let k = 0; k < 6; k++) { const y0 = -2 - k * 26, s2 = 1 + k * .03; b.box(cx, y0 - 13, cz, w * s2, 26, w * s2, k % 2 ? [.24, .2, .19] : [.3, .25, .23]); } b.box(cx, -166, cz, w * 1.2, 20, w * 1.2, [.5, .2, .08]); }
    const coin = new MB(); coin.cyl(0, -2, 0, 11, 11, 4, [1, .8, .2, .9], 16); coin.cyl(0, -2.5, 0, 8, 8, 5, [1, .9, .45, .9], 16);
    const bag = new MB(); bag.sphere(0, 10, 0, 15, 14, 15, [.7, .5, .25], 10, 7); bag.cyl(0, 20, 0, 6, 9, 8, [.6, .42, .2], 8); bag.sphere(0, 30, 0, 7, 4, 7, [1, .82, .2, .9], 8, 5);
    LVM = { cols: E.mesh(b), coin: E.mesh(coin), bag: E.mesh(bag), fx: E.mesh(null, true) }; }
  L.push({ m: LVM.cols });
  const d = R.d || {}, t = performance.now() / 1000, fx = new MB(), O = Z.O - 300;
  (d.w || []).forEach(w => { if (w.in > 0) { w.t.forEach(k => { const cx = O + (k % Z.N + .5) * Z.T, cz = O + (Math.floor(k / Z.N) + .5) * Z.T, u = 1 - w.in / 1300; for (let j = 0; j < 4; j++) fx.sphere(cx + Math.sin(t * 7 + j * 2 + k) * 24, 4 + ((t * 40 + j * 9) % 18), cz + Math.cos(t * 6 + j * 3 + k) * 24, 3 + u * 3, 3 + u * 3, 3 + u * 3, [1, .5, .1, .9], 6, 4); }); return; }
    const u = clamp(-w.in / 700, 0, 1), H = Math.sin(u * Math.PI) * 140;
    w.t.forEach(k => { const cx = O + (k % Z.N + .5) * Z.T, cz = O + (Math.floor(k / Z.N) + .5) * Z.T;
      for (let j = 0; j < 7; j++) { const yy = H * j / 6, rr = (30 - j * 2.6) * (1 - u * .4); fx.sphere(cx + Math.sin(j + t * 9) * 4, yy, cz + Math.cos(j + t * 8) * 4, rr, rr * .9, rr, j > 4 ? [1, .92, .5, .9] : j % 2 ? [1, .62, .14, .9] : [1, .38, .06, .9], 10, 6); }
      for (let j = 0; j < 8; j++) { const a = j / 8 * TAU + k, dd = u * 70, yy = Math.sin(u * Math.PI) * 90 - u * u * 40; fx.sphere(cx + Math.cos(a) * dd, Math.max(2, yy), cz + Math.sin(a) * dd, 6 * (1 - u) + 2, 6 * (1 - u) + 2, 6 * (1 - u) + 2, [1, .55, .12, .9], 6, 4); } }); });
  E.update(LVM.fx, fx); L.push({ m: LVM.fx, ns: 1 });
  (d.coins || []).forEach(c => L.push({ m: c[3] > 1 ? LVM.bag : LVM.coin, M: c[3] > 1 ? M4.trs(c[1] - 300, Math.sin(t * 3 + c[0]) * 3, c[2] - 300, t) : M4.trs(c[1] - 300, 18 + Math.sin(t * 3 + c[0]) * 4, c[2] - 300, t * 3, Math.PI / 2) }));
};
// Çarpışan Arabalar: gerçek çarpışan arabalar (kauçuk tampon, koltuk, direksiyon, tavan direği kıvılcımı), yastıklı duvarlar, 3B yıldızlar
let BCAR = {};
function bumperCar(E, col) {
  if (BCAR[col]) return BCAR[col];
  const b = new MB(), C = hex(col), dk = hex(shade(col, -.35)), lt = hex(shade(col, .3));
  b.cyl(0, 2, 0, 30, 30, 9, [.1, .1, .12], 20); b.cyl(0, 11, 0, 31, 31, 3, [.2, .2, .22], 20);           // kauçuk tampon halkası
  b.sphere(0, 18, 2, 26, 12, 28, C, 16, 8); b.sphere(0, 24, 12, 20, 10, 14, lt, 12, 6);                    // gövde + ön kaput
  b.box(0, 26, -10, 26, 14, 14, dk); b.box(0, 34, -16, 26, 16, 4, dk);                                      // koltuk
  b.cyl(0, 26, 10, 1.5, 1.5, 10, [.2, .2, .2], 6); b.cyl(0, 36, 12, 7, 7, 1.5, [.12, .12, .14], 12);      // direksiyon
  b.cyl(0, 30, -24, 1.6, 1.2, 110, [.75, .75, .8], 6); b.sphere(0, 142, -24, 3, 3, 3, [.75, .75, .8], 6, 4);  // tavan direği
  [-1, 1].forEach(s2 => b.box(s2 * 14, 24, 28, 7, 4, 2, [1, .96, .7, .9]));
  b.disc(0, .5, 0, 38, 38, .4);
  const [a, s3] = split(b); return (BCAR[col] = [E.mesh(a), E.mesh(s3)]);
}
let BCW = null;
AR_EXTRA.araba = (E, R, L) => {
  const d = R.d || {}, t = performance.now() / 1000;
  if (!BCW) { const b = new MB(), lo = 40 - 21 - 4 - 300, hi = 560 + 21 + 4 - 300, n = 22;
    for (let k = 0; k < n; k++) { const u0 = lo + (hi - lo) * k / n, u1 = lo + (hi - lo) * (k + 1) / n, c = k % 2 ? [.2, .45, .95] : [1, .82, .15], m = (u0 + u1) / 2, w = u1 - u0 - 2;
      b.box(m, 16, lo - 8, w, 32, 16, c); b.box(m, 16, hi + 8, w, 32, 16, c); b.box(lo - 8, 16, m, 16, 32, w, c); b.box(hi + 8, 16, m, 16, 32, w, c); }
    [lo - 8, hi + 8].forEach(z => b.box(0, 34, z, hi - lo + 32, 4, 18, [.92, .92, .96])); [lo - 8, hi + 8].forEach(x => b.box(x, 34, 0, 18, 4, hi - lo + 32, [.92, .92, .96]));
    const star = new MB(), pts = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU - Math.PI / 2, rr = k % 2 ? 7 : 17; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } for (let k = 0; k < 10; k++) { const p = pts[k], q = pts[(k + 1) % 10]; star.tri([0, 0, 6], [p[0], p[1], 4], [q[0], q[1], 4], [1, .85, .2, .9]); star.tri([0, 0, -6], [q[0], q[1], -4], [p[0], p[1], -4], [1, .85, .2, .9]); star.quad([p[0], p[1], -4], [q[0], q[1], -4], [q[0], q[1], 4], [p[0], p[1], 4], [1, .7, .1, .9]); }
    const spark = new MB(); spark.sphere(0, 0, 0, 5, 5, 5, [.7, .9, 1, .9], 8, 5);
    BCW = { wall: E.mesh(b), star: E.mesh(star), spark: E.mesh(spark) }; }
  L.push({ m: BCW.wall });
  (d.st || []).forEach(s2 => L.push({ m: BCW.star, M: M4.trs(s2[1] - 300, 24 + Math.sin(t * 3 + s2[0]) * 4, s2[2] - 300, t * 2.4 + s2[0]) }));
  (d.p || []).forEach((q, i) => { const col = (R.pl[i] || {}).color || '#5aa2ff', [m, sh] = bumperCar(E, col), ry = Math.PI / 2 - q[2], bump = q[3] ? Math.sin(t * 30) * 2 : 0;
    L.push({ m, M: M4.trs(q[0] - 300, bump, q[1] - 300, ry) }, { m: sh, M: M4.trs(q[0] - 300, .3, q[1] - 300, ry), blend: 1, ns: 1 });
    if (Math.sin(t * 13 + i * 3) > .55) { const px = q[0] - 300 - Math.sin(ry) * 24, pz = q[1] - 300 - Math.cos(ry) * 24; L.push({ m: BCW.spark, M: M4.trs(px, 142, pz, 0, 0, .6 + Math.random() * .8), ns: 1 }); } });
};
// Hedef Atışı: 3B curling taşları (granit + renk bandı + kol), pist kenar bantları
let CURL = {}, CURLB = null;
function curlStone(E, col) { if (CURL[col]) return CURL[col]; const b = new MB(), C = hex(col); b.cyl(0, 0, 0, 15, 17, 6, [.5, .52, .56], 20); b.cyl(0, 6, 0, 17, 17, 4, C, 20); b.cyl(0, 10, 0, 17, 14, 6, [.55, .57, .62], 20); b.cyl(0, 16, 0, 9, 9, 3, [.2, .2, .22], 14); b.box(0, 22, 0, 6, 8, 6, C); b.box(0, 26, 6, 6, 4, 16, C); b.disc(0, .4, 0, 22, 22, .35); const [a, sh] = split(b); return (CURL[col] = [E.mesh(a), E.mesh(sh)]); }
AR_EXTRA.hedef = (E, R, L) => {
  const Z = window.__PTHT, d = R.d || {}; if (!Z) return;
  if (!CURLB) { const b = new MB(), x0 = Z.L - 300, x1 = 300 - Z.L; [x0 - 6, x1 + 6].forEach((x, sd) => { b.box(x, 12, 0, 10, 24, 600, [.95, .95, .98]); b.box(x, 25, 0, 12, 3, 604, [.2, .35, .75]); for (let z = -280; z < 300; z += 80) b.box(x + (sd ? 5.6 : -5.6), 12, z, .8, 16, 70, [[.9, .2, .25], [.2, .5, .9], [1, .8, .2], [.2, .7, .4]][((z + 280) / 80) % 4]); for (let z = -300; z <= 300; z += 60) b.box(x, 42, z, 2, 34, 2, [.8, .85, .9]); b.box(x, 58, 0, 3, 2, 600, [.8, .85, .9]); }); CURLB = E.mesh(b); }
  L.push({ m: CURLB });
  (d.s || []).forEach(([x, y, o, sp]) => { const [m, sh] = curlStone(E, (R.pl[o] || {}).color || '#fff'); L.push({ m, M: M4.trs(x - 300, 0, y - 300, -sp) }, { m: sh, M: M4.trs(x - 300, .3, y - 300), blend: 1, ns: 1 }); });
  if (d.ph === 'aim') (d.lane || []).forEach((lx, i) => { if (d.shot && d.shot[i]) return; const [m, sh] = curlStone(E, (R.pl[i] || {}).color || '#fff'); L.push({ m, M: M4.trs(lx - 300, 0, Z.RR - 300, -(d.aim ? d.aim[i] : 0) - Math.PI / 2) }, { m: sh, M: M4.trs(lx - 300, .3, Z.RR - 300), blend: 1, ns: 1 }); });
};
// Su Balonu Savaşı: 3B kum torbası siperler, beton bunker, sandık yığınları, su depoları, yay çizen 3B balonlar
let SUW = null, SUB = {};
AR_EXTRA.su = (E, R, L, XB, WS = 1) => {
  const d = R.d || {}, t = performance.now() / 1000, P = (x, z) => [(x - 300) * WS, (z - 300) * WS];
  if (!SUW) { const b = new MB();
    (d.walls || []).forEach(([x, y, w, h, hi]) => { const [X, Z] = P(x, y), W = w * WS, Hh = h * WS;
      if (hi && w > 40) { b.box(X + W / 2, 30, Z + Hh / 2, W, 60, Hh, [.5, .5, .46]); b.box(X + W / 2, 63, Z + Hh / 2, W + 8, 6, Hh + 8, [.42, .42, .38]); b.box(X + W / 2, 40, Z + Hh + .6, W * .5, 8, 1, [.08, .08, .08]); b.box(X + W / 2, 40, Z - .6, W * .5, 8, 1, [.08, .08, .08]); b.cyl(X + W / 2, 66, Z + Hh / 2, 2, 2, 50, [.5, .5, .5], 6); b.box(X + W / 2 + 14, 108, Z + Hh / 2, 28, 18, 1.4, [.3, .6, .95]); }
      else if (hi) { const n = Math.round(Hh / 30); for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) b.box(X + W / 2, 14 + j * 28, Z + 15 + k * Hh / n, W, 27, Hh / n - 2, [.62, .44, .24], (k + j) * .07); }
      else { const horiz = w > h, L2 = horiz ? W : Hh, n = Math.round(L2 / 22); for (let row = 0; row < 2; row++) for (let k = 0; k < n - row; k++) { const u = (k + .5 + row * .5) * L2 / n, cx = horiz ? X + u : X + W / 2, cz = horiz ? Z + Hh / 2 : Z + u; b.sphere(cx, 8 + row * 11, cz, horiz ? L2 / n / 2 + 1 : 12, 7, horiz ? 12 : L2 / n / 2 + 1, row ? [.74, .64, .42] : [.68, .58, .38], 8, 5); } } });
    [[300, 44], [300, 556], [44, 300], [556, 300]].forEach(([x, y]) => { const [X, Z] = P(x, y); b.cyl(X, 0, Z, 26, 26, 50, [.3, .5, .75], 16); b.cyl(X, 50, Z, 26, 20, 8, [.25, .42, .62], 16); b.cyl(X, 18, Z, 27, 27, 4, [.85, .85, .9], 16); b.cyl(X + 26, 10, Z, 4, 4, 8, [.6, .6, .65], 8); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + .4; b.box(X + Math.cos(a) * 24, 25, Z + Math.sin(a) * 24, 4, 50, 4, [.45, .45, .5]); } });
    SUW = { m: E.mesh(b) }; }
  L.push({ m: SUW.m });
  (d.pr || []).forEach(([x, y, o, z, vx, vy], k) => { const col = (R.pl[o] || {}).color || '#4fc3ff'; if (!SUB[col]) { const b = new MB(), C = hex(col); b.sphere(0, 0, 0, 11, 12, 11, C, 12, 9); b.sphere(-3, 5, -4, 3, 3.5, 2, [1, 1, 1, .9], 6, 4); b.cyl(0, 11, 0, 2.5, 1, 4, hex(shade(col, -.3)), 6); b.disc(0, -999, 0, 1, 1, 0); SUB[col] = E.mesh(b); } const [X, Z] = P(x, y); L.push({ m: SUB[col], M: M4.trs(X, 14 + (z || 0) * 1.6, Z, t * 5 + k, Math.sin(t * 7 + k) * .4) }); });
};
// Değişen Labirent: 3B taş duvarlar; kapanacak duvar yerden yükselir (kırmızı), açılacak duvar yere gömülür (yeşil)
let DLW = null;
AR_EXTRA.dlab = (E, R, L) => {
  const Z = window.__PTDL, d = R.d || {}, g = d.g || ''; if (!Z || !g) return;
  if (!DLW) DLW = { m: E.mesh(null, true), key: '' };
  const t = performance.now() / 1000, blink = /[co]/.test(g), key = g + (blink ? Math.floor(t * 30) : '');
  if (key !== DLW.key) { DLW.key = key; const b = new MB(), T = Z.T, HW = 34;
    for (let y = 0; y < Z.N; y++) for (let x = 0; x < Z.N; x++) { const c = g[y * Z.N + x]; if (c !== '1' && c !== 'c' && c !== 'o') continue;
      const cx = (x + .5) * T - 300, cz = (y + .5) * T - 300, pulse = .5 + .5 * Math.sin(t * 10), h = c === '1' ? HW : c === 'c' ? HW * (.18 + .22 * pulse) : HW * (.55 + .25 * pulse);
      const s1 = ((x * 7 + y * 13) % 5) * .012, base = c === 'c' ? [.85, .3, .42] : c === 'o' ? [.35, .8, .5] : [.42 + s1, .38 + s1, .46 + s1];
      const courses = Math.max(1, Math.round(h / 12)); for (let k = 0; k < courses; k++) { const yy = k * h / courses, off = (k % 2) * .5; b.box(cx + (off - .25) * 2, yy + h / courses / 2, cz, T - 1.5, h / courses - 1.2, T - 1.5, k % 2 ? base : base.map(v => v * .9)); }
      b.box(cx, h + 2, cz, T + 1, 4, T + 1, c === '1' ? [.62, .58, .66] : base.map(v => Math.min(1, v * 1.25)));
      if (c === '1' && (x * 31 + y * 17) % 11 === 0) { b.box(cx, h + 10, cz, 4, 12, 4, [.35, .22, .12]); b.sphere(cx, h + 20, cz, 4, 6, 4, [1, .62, .2, .9], 6, 5); } }
    E.update(DLW.m, b); }
  L.push({ m: DLW.m });
};
// Zemin Lazeri: gerçek 3B lazer ışınları (kırmızı alçak / mavi yüksek), kayan yayıcı direkler, korkuluklu güverte
let ZLW = null;
AR_EXTRA.zlazer = (E, R, L) => {
  const Z = window.__PTZL, d = R.d || {}, now = R.now, t = performance.now() / 1000; if (!Z) return;
  if (!ZLW) { const b = new MB(); for (let k = -300; k <= 300; k += 50) [[k, -312], [k, 312], [-312, k], [312, k]].forEach(([x, z]) => { b.box(x, 22, z, 5, 44, 5, [.5, .52, .6]); b.sphere(x, 46, z, 4, 4, 4, [.2, .9, .85, .9], 6, 4); }); [[0, -312, 624, 4], [0, 312, 624, 4], [-312, 0, 4, 624], [312, 0, 4, 624]].forEach(([x, z, w, dd]) => { b.box(x, 40, z, w, 4, dd, [.62, .65, .72]); b.box(x, 18, z, w, 3, dd, [.5, .52, .6]); b.box(x, 2, z, w + 6, 4, dd + 6, [.1, .9, .85, .9]); }); ZLW = { m: E.mesh(b), fx: E.mesh(null, true) }; }
  L.push({ m: ZLW.m });
  const fx = new MB();
  (d.L || []).forEach(([ax, p0, dir, v, hi, gap, t0]) => {
    const pre = now < t0, pos = (pre ? p0 + dir * 30 : Z.pos({ p0, dir, v, t0 }, now)) - 300, y = hi ? 46 : 9, col = hi ? [.35, .65, 1, .9] : [1, .2, .3, .9], core = [1, 1, 1, .9];
    const post = (x, z) => { fx.box(x, 30, z, 14, 60, 14, [.22, .22, .3]); fx.box(x, y, z, 16, 8, 16, col); fx.box(x, 62, z, 18, 4, 18, [.4, .4, .5]); };
    if (ax === 'h') { post(-306, pos); post(306, pos); } else { post(pos, -306); post(pos, 306); }
    if (pre) { const a = .5 + .5 * Math.sin(t * 18); if (a > .5) { if (ax === 'h') fx.box(0, y, pos, 600, 1.2, 1.2, col); else fx.box(pos, y, 0, 1.2, 1.2, 600, col); } return; }
    const seg = (a, b2) => { const m = (a + b2) / 2 - 300, w = b2 - a; if (w <= 0) return; if (ax === 'h') { fx.box(m, y, pos, w, 6, 6, col); fx.box(m, y, pos, w, 2.2, 2.2, core); } else { fx.box(pos, y, m, 6, 6, w, col); fx.box(pos, y, m, 2.2, 2.2, w, core); } };
    if (gap) { seg(0, gap[0]); seg(gap[1], 600); } else seg(0, 600);
  });
  E.update(ZLW.fx, fx); L.push({ m: ZLW.fx, ns: 1 });
};
// Çöken Kule: dört kat gerçek yüksekliklerinde; çatlayan karo titrer, çöken karo dönerek lava düşer; oyuncular kendi katlarında
const CKY = L => -L * 70, CKLC = [[[.62, .56, .5], [.54, .49, .44]], [[.5, .68, .86], [.42, .6, .8]], [[.46, .62, .38], [.4, .55, .32]], [[.72, .48, .62], [.64, .4, .55]]];
let CKM = null;
AR_EXTRA.cokus = (E, R, L, XB) => {
  const Z = window.__PTCK, d = R.d || {}, T = d.T || [], now = performance.now(), t = now / 1000; if (!Z) return;
  if (!CKM) CKM = { m: E.mesh(null, true), lv: [0, 1, 2, 3].map(() => E.mesh(null, true)), prev: [], fall: [] };
  for (let Lv = 0; Lv < Z.L; Lv++) { const row = T[Lv] || '', pr = CKM.prev[Lv] || ''; for (let k = 0; k < row.length; k++) if ((pr[k] === '2' || pr[k] === '3') && row[k] === '0') CKM.fall.push({ L: Lv, k, t: now }); CKM.prev[Lv] = row; }
  CKM.fall = CKM.fall.filter(f => now - f.t < 1600);
  const b = new MB(), O = Z.O - 300, W = Z.T - 6, mine = (d.p || [])[R.me], al = (d.p || []).filter(p2 => p2 && p2[2]).map(p2 => p2[4] || 0), focus = mine && mine[2] ? (mine[4] || 0) : al.length ? Math.min(...al) : 0;
  CKM.sig = CKM.sig || []; CKM.l3 = CKM.l3 || [];
  for (let Lv = 0; Lv < Z.L; Lv++) { const row = T[Lv] || '', y0 = CKY(Lv), sig = row.replace(/3/g, '0'), stale = CKM.sig[Lv] !== sig; if (stale) CKM.sig[Lv] = sig; const bl = new MB(), b3 = new MB();
    for (let k = 0; k < Z.N * Z.N; k++) { const v = row[k]; if (v !== '1' && v !== '2' && v !== '3') continue; if (v !== '3' && !stale) continue; const b = v === '3' ? b3 : bl; const cx = O + (k % Z.N + .5) * Z.T, cz = O + (Math.floor(k / Z.N) + .5) * Z.T, sh = v === '3' ? Math.sin(t * 40 + k) * 2.5 : 0, c = CKLC[Lv][(k % Z.N + Math.floor(k / Z.N)) % 2], cc = v === '1' ? c : v === '2' ? c.map(q => q * .82) : c.map(q => q * .65);
      b.box(cx + sh, y0 - 6, cz, W, 12, W, cc); b.box(cx + sh, y0 - .2, cz, W - 6, .6, W - 6, cc.map(q => Math.min(1, q * 1.1)));
      if (v !== '1') { b.box(cx + sh - 6, y0 + .3, cz - 4, 20, .5, 2, [.2, .08, .04]); b.box(cx + sh + 6, y0 + .3, cz + 6, 2, .5, 18, [.2, .08, .04]); } }
    // kat köşelerinde taşıyıcı sütunlar
    if (stale && Lv < Z.L - 1) [[O + 6, O + 6], [O + Z.N * Z.T - 6, O + 6], [O + 6, O + Z.N * Z.T - 6], [O + Z.N * Z.T - 6, O + Z.N * Z.T - 6]].forEach(([x, z]) => bl.box(x, y0 - 12 - 29, z, 8, 58, 8, [.35, .28, .24]));
    if (stale) E.update(CKM.lv[Lv], bl); const m3 = CKM.l3[Lv] || (CKM.l3[Lv] = E.mesh(null, true)); E.update(m3, b3);
    [CKM.lv[Lv], m3].forEach(m => L.push(Lv < focus ? { m, blend: 1, ns: 1, tint: [1, 1, 1, .28] } : { m })); }
  CKM.fall.forEach(f => { const a = (now - f.t) / 1000, cx = O + (f.k % Z.N + .5) * Z.T, cz = O + (Math.floor(f.k / Z.N) + .5) * Z.T, y = CKY(f.L) - 6 - 300 * a * a, rot = a * 3, c = CKLC[f.L][0].map(q => q * .6), bb = new MB(); bb.box(0, 0, 0, W, 12, W, c);
    const cs = Math.cos(rot), sn = Math.sin(rot); for (let i = 0; i < bb.d.length; i += 10) { const px = bb.d[i], py = bb.d[i + 1]; b.d.push(cx + px * cs - py * sn, y + px * sn + py * cs, cz + bb.d[i + 2], bb.d[i + 3] * cs - bb.d[i + 4] * sn, bb.d[i + 3] * sn + bb.d[i + 4] * cs, bb.d[i + 5], bb.d[i + 6], bb.d[i + 7], bb.d[i + 8], bb.d[i + 9]); } });
  E.update(CKM.m, b); L.push({ m: CKM.m });
  (R.pos || []).forEach((q, i) => { const raw = (d.p || [])[i] || []; if (!q || !raw[2]) return; const falling = raw[5] > 0, k = falling ? 1 - raw[5] / 380 : 0, Y = CKY(raw[4] || 0) - k * 70 + (raw[3] || 0) * .6;
    XB.push(pawnBB(i, { col: (R.pl[i] || {}).color, an: (R.pl[i] || {}).an, t: R.t, h: q[2], mood: falling ? 'dizzy' : null, bob: q[3] ? Math.abs(Math.sin(R.t / 80 + i)) * 3 : 0 }, q[0] - 300, Y, q[1] - 300)); });
};
// Mermi Yağmuru: 3B parlayan gülleler + iz; Taç Kapmaca: 3B taç; Bomba Pas: elden ele 3B fitilli bomba
let MRB = {};
let MRC = null;
function mrCannon(E) { if (MRC) return MRC; const base = new MB(); base.cyl(0, 0, 0, 20, 18, 10, [.4, .28, .16], 12); [-1, 1].forEach(sd => base.wheel(sd * 16, 13, 0, 13, 5, [.35, .24, .14], 10)); base.box(0, 16, 0, 20, 10, 30, [.45, .3, .17]); base.disc(0, .4, 0, 28, 28, .35);
  const barrel = new MB(); barrel.cyl(0, 0, 0, 0, 0, 0, [0, 0, 0], 3); kLine(barrel, [0, 0, -12], [0, 0, 30], 15, [.2, .2, .23]); barrel.sphere(0, 0, -14, 9, 9, 9, [.2, .2, .23], 8, 6); barrel.cyl(0, -7.5, 30, 0, 0, 0, [0, 0, 0], 3); for (const zz of [6, 26]) kLine(barrel, [0, 0, zz - 2], [0, 0, zz + 2], 17, [.55, .45, .2]);
  const fl = new MB(); fl.sphere(0, 0, 0, 12, 12, 16, [1, .7, .25, .9], 10, 6); fl.sphere(0, 0, 4, 7, 7, 9, [1, .95, .7, .9], 8, 5);
  const [b1, s1] = split(base); MRC = { base: E.mesh(b1), sh: E.mesh(s1), barrel: E.mesh(barrel), flash: E.mesh(fl), fire: {} }; return MRC; }
let MRW = null;
function mrModels(E) { if (MRW) return MRW;
  const ball = new MB(); ball.sphere(0, 0, 0, 13, 13, 13, [.18, .18, .21], 14, 10); ball.sphere(-4, 5, -4, 3.4, 3.4, 3.4, [.7, .7, .75], 6, 4); ball.sphere(0, 9, 0, 4, 4, 4, [1, .55, .15, .9], 6, 4);
  const brl = new MB(); brl.cyl(0, 0, 0, 13, 13, 34, [.78, .18, .1], 14); for (const y of [2, 32]) brl.cyl(0, y - 1.5, 0, 13.8, 13.8, 3, [.25, .25, .28], 14); brl.cyl(0, 13, 0, 13.6, 13.6, 7, [1, .82, .16], 14); brl.cyl(0, 34, 0, 10, 10, 1.2, [.6, .14, .08], 12); brl.cyl(5, 35, 0, 2.4, 2.4, 3, [.3, .3, .32], 8);
  const smk = new MB(); smk.sphere(0, 0, 0, 9, 9, 9, [.75, .72, .68, .6], 8, 5);
  const fl = new MB(); fl.sphere(0, 0, 0, 1, 1, 1, [1, .7, .2, .9], 10, 6);
  MRW = { ball: E.mesh(ball), brl: E.mesh(brl), smk: E.mesh(smk), fl: E.mesh(fl), tiles: E.mesh(null, true), prev: '', fall: [], fire: {} }; return MRW; }
// Mermi Yağmuru (Asit Adası): blokların 3B gövdesi + çöken bloklar, kayalık topları (havan), uçan gülleler, variller
AR_EXTRA.mermi = (E, R, L) => {
  const Z = window.__PTMR, d = R.d || {}; if (!Z) return; const W = mrModels(E), Cn = mrCannon(E), now = performance.now(), t = now / 1000, el = R.now - (d.at || R.now), tl = d.tl || '';
  for (let k = 0; k < tl.length; k++) if (W.prev && (W.prev[k] === '1' || W.prev[k] === '2') && tl[k] === '0') W.fall.push({ k, t: now }); W.prev = tl; W.fall = W.fall.filter(f => now - f.t < 1500);
  const ct = {}; (d.ct || []).forEach(([k, left]) => { ct[k] = left; });
  const b = new MB(), bd = b, N = Z.N, TS = Z.TS, O = Z.O - 300, solid = k => tl[k] === '1' || tl[k] === '2', stale = W.sig !== tl, bs = new MB(); if (stale) W.sig = tl;
  for (let k = 0; k < N * N; k++) { if (!solid(k)) continue; if (tl[k] === '1' && !stale) continue; const b = tl[k] === '1' ? bs : bd; const ix = k % N, iy = Math.floor(k / N), cx = O + (ix + .5) * TS, cz = O + (iy + .5) * TS, cr = tl[k] === '2' ? Math.max(0, 1 - ((ct[k] || 0) - el) / Z.FALL) : 0, sh = cr ? Math.sin(t * 46 + k) * 2.4 * cr : 0, dep = 34 + ((ix * 7 + iy * 13) % 5) * 6;
    b.box(cx + sh, -10, cz, TS - .5, 18.6, TS - .5, cr ? [.62, .4, .26] : [.6, .46, .3]);
    b.box(cx + sh, -19 - dep / 2, cz, TS - 6, dep, TS - 6, [.38, .3, .24]);
    if (!solid(k + N) || iy === N - 1) b.box(cx + sh, -3.5, cz + TS / 2 - 1, TS - 2, 5, 2.4, [.42, .58, .26]); }
  W.fall.forEach(f => { const a = (now - f.t) / 1000, ix = f.k % N, iy = Math.floor(f.k / N), cx = O + (ix + .5) * TS, cz = O + (iy + .5) * TS, y = -10 - 160 * a * a, rot = a * 1.6 * ((f.k % 2) ? 1 : -1), bb = new MB(); bb.box(0, 0, 0, TS - 2, 18, TS - 2, [.55, .4, .26]); bb.box(0, 1, 0, TS - 2, 17.5, TS - 2.4, [.7, .58, .38]);
    const cs = Math.cos(rot), sn = Math.sin(rot); for (let i = 0; i < bb.d.length; i += 10) { const px = bb.d[i], py = bb.d[i + 1]; b.d.push(cx + px * cs - py * sn, y + px * sn + py * cs, cz + bb.d[i + 2], bb.d[i + 3] * cs - bb.d[i + 4] * sn, bb.d[i + 3] * sn + bb.d[i + 4] * cs, bb.d[i + 5], bb.d[i + 6], bb.d[i + 7], bb.d[i + 8], bb.d[i + 9]); }
    if (a > .25) { const u = Math.min(1, (a - .25) / 1), rr = 20 + u * 40; for (let q = 0; q < 10; q++) { const an = q / 10 * TAU; b.box(cx + Math.cos(an) * rr, -42, cz + Math.sin(an) * rr, 8, 3 + (1 - u) * 8, 8, [.8, 1, .55, .9 - u * .4]); } } });
  E.update(W.tiles, b); L.push({ m: W.tiles }); if (!W.st) W.st = E.mesh(null, true); if (stale) E.update(W.st, bs); L.push({ m: W.st });
  // kayalık topları: ağız yukarı kalkık havan, sıradaki hedefe döner; ateşte geri teper
  const fired = {}; (d.sh || []).forEach(s => { if (s[1] === 'c' && s[10] >= 0) { const left0 = s[6] - el; if (left0 > -260 && left0 < 0) fired[s[10]] = Math.max(fired[s[10]] || 0, 1 + left0 / 260); } });
  Z.CN.forEach(([x, y], c) => { const X = x - 300, Zz = y - 300, Y0 = Zz > 150 ? -18 : 44, ang = d.aim && d.aim[c] != null ? d.aim[c] : Math.atan2(300 - y, 300 - x), ry = Math.PI / 2 - ang, rec = fired[c] || 0;
    L.push({ m: Cn.base, M: M4.trs(X, Y0, Zz, ry) }, { m: Cn.barrel, M: M4.trs(X - Math.sin(ry) * rec * 8, Y0 + 22, Zz - Math.cos(ry) * rec * 8, ry, -.62) });
    if (rec > .15) { L.push({ m: Cn.flash, M: M4.trs(X + Math.sin(ry) * 24, Y0 + 44, Zz + Math.cos(ry) * 24, ry, -.62, 1.5 * rec), ns: 1 }); for (let q = 0; q < 3; q++) L.push({ m: W.smk, M: M4.trs(X + Math.sin(ry) * (26 + q * 8), Y0 + 50 + (1 - rec) * 30 + q * 10, Zz + Math.cos(ry) * (26 + q * 8), 0, 0, 1 + (1 - rec) * 1.5 + q * .4), ns: 1 }); } });
  // uçan gülleler ve fırlatılan variller (gerçek yay), ardında duman
  (d.sh || []).forEach(([id, k, x0, y0, x1, y1, a0, a1, hm, rb, c, z0]) => { if (el < a0) return; const S = { x0, y0, x1, y1, t0: a0, t1: a1, hm, z0 }, [x, y, z, u] = Z.air(S, el);
    if (k === 'c') { const sx = x0 + (x1 - x0) * u, h = z + (1 - u) * 46; L.push({ m: W.ball, M: M4.trs(sx - 300, h + 8, y - 300, t * 3) }); for (let q = 1; q < 5; q++) { const [px, py, pz] = Z.air(S, el - q * 45); if (q * 45 > el - a0) break; L.push({ m: W.smk, M: M4.trs(px - 300, pz + (1 - Math.max(0, (el - q * 45 - a0) / (a1 - a0))) * 46 + 8, py - 300, 0, 0, .6 + q * .2), ns: 1 }); } }
    else L.push({ m: W.brl, M: M4.trs(x - 300, z, y - 300, u * 9, u * 5) }); });
  // yerdeki / düşen variller + eldeki varil
  (d.br || []).forEach(([id, x, y, left0]) => { const left = Math.max(0, left0 - el); L.push({ m: W.brl, M: M4.trs(x - 300, left * .7, y - 300, id * 1.3 + left / 200, 0) }); });
  (d.hold || []).forEach((h, i) => { if (!h) return; const q = (R.pos || [])[i]; if (!q) return; L.push({ m: W.brl, M: M4.trs(q[0] - 300, 64 + Math.sin(t * 6 + i) * 2, q[1] - 300, t * .8, .15) }); });
};
let CROWN = null;
function crownModel(E) { if (CROWN) return CROWN; const b = new MB(); b.cyl(0, 0, 0, 16, 16, 9, [1, .78, .18], 16, false); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; b.cyl(Math.cos(a) * 14, 9, Math.sin(a) * 14, 4, 0, 12, [1, .8, .2], 6, false); b.sphere(Math.cos(a) * 14, 22, Math.sin(a) * 14, 2.4, 2.4, 2.4, [1, .95, .6, .9], 6, 4); b.sphere(Math.cos(a + .4) * 16, 4.5, Math.sin(a + .4) * 16, 2.6, 2.6, 1.4, [[.9, .1, .2], [.2, .5, 1], [.2, .8, .3]][k % 3].concat(.9), 6, 4); } b.cyl(0, 1, 0, 15, 15, 7, [.65, .1, .15], 16); return (CROWN = E.mesh(b)); }
AR_EXTRA.tac = (E, R, L) => {
  const d = R.d || {}, t = performance.now() / 1000, C = crownModel(E);
  if (d.king >= 0) { const q = (R.pos || [])[d.king]; if (q) L.push({ m: C, M: M4.trs(q[0] - 300, 82 + Math.sin(t * 4) * 2, q[1] - 300, t * 1.2, 0, 1.15) }); }
  else if (d.c) L.push({ m: C, M: M4.trs(d.c[0] - 300, 30 + Math.sin(t * 2.4) * 6, d.c[1] - 300, t * 1.6, .25, 1.6) });
};
let BOMB = null;
AR_EXTRA.bomba = (E, R, L) => {
  const d = R.d || {}, t = performance.now() / 1000;
  if (!BOMB) { const b = new MB(); b.sphere(0, 0, 0, 14, 14, 14, [.12, .12, .16], 14, 10); b.sphere(-5, 5, -5, 4, 4, 4, [.6, .6, .7, .9], 6, 4); b.cyl(0, 11, 0, 4.5, 4.5, 5, [.45, .45, .5], 8); kLine(b, [0, 16, 0], [4, 24, 2], 2, [.75, .62, .4]); const sp = new MB(); sp.sphere(0, 0, 0, 4, 4, 4, [1, .85, .3, .9], 6, 4); BOMB = { m: E.mesh(b), sp: E.mesh(sp) }; }
  (d.hold || []).forEach(i => { const q = (R.pos || [])[i]; if (!q) return; const y = 80 + Math.sin(t * 8) * 2; L.push({ m: BOMB.m, M: M4.trs(q[0] - 300, y, q[1] - 300, t * .8, Math.sin(t * 5) * .15) }, { m: BOMB.sp, M: M4.trs(q[0] - 300 + 4, y + 25, q[1] - 300 + 2, 0, 0, .7 + Math.random() * .7), ns: 1 }); });
};
AR_EXTRA.meyve = (E, R, L) => {
  const F = fruitModels(E), d = R.d, now = R.now, t = performance.now() / 1000;
  (d.it || []).forEach(it => {
    const left = clamp((it[4] - now) / 1500, 0, 1); if (left >= 1) return;
    const k = it[3], X = it[1] - 300, Z = it[2] - 300, y = 16 + left * left * 560, spin = it[0] * 1.7 + (1 - left) * (k === 4 ? 9 : 5);
    L.push({ m: F.m[k], M: M4.trs(X, y, Z, spin, k === 4 ? 0 : Math.sin(spin) * .5, 1) });
    if (k === 5) { const fl = .7 + .3 * Math.sin(t * 40 + it[0]); L.push({ m: F.spark, M: M4.trs(X + Math.sin(spin) * 2, y + 30 * 1.35 * .9, Z, 0, 0, fl), ns: 1 }); }
  });
};
// buz platformu dilimlerinin 3B kalınlığı + düşen dilimler
function sectorPrism(b, T, y0, y1, col, ox = 0, oz = 0, rot = 0, cy = 0) {
  const C = 300, seg = T.r0 === 0 ? 24 : Math.max(3, Math.round((T.a1 - T.a0) / TAU * 48)), pad = 2.5;
  const ring = (rad, yy) => { const out = []; for (let i = 0; i <= seg; i++) { const a = T.r0 === 0 ? i / seg * TAU : T.a0 + pad / T.r1 + (T.a1 - T.a0 - 2 * pad / T.r1) * i / seg; out.push([Math.cos(a) * rad, yy, Math.sin(a) * rad]); } return out; };
  const tf = p => { const cs = Math.cos(rot), sn = Math.sin(rot), x = p[0] - ox, y = p[1] - cy; return [ox + x * cs - y * sn, cy + x * sn + y * cs, p[2]]; };
  const shift = p => [p[0] + ox * 0, p[1], p[2]];
  const oT = ring(T.r1 - pad, y0), oB = ring(T.r1 - pad, y1), dk = col.map((v, i) => i < 3 ? v * .78 : v), lt = col.map((v, i) => i < 3 ? Math.min(1, v * 1.08) : v);
  const P = p => { const q = rot ? tf(p) : p; return [q[0] + (rot ? 0 : ox), q[1], q[2] + oz]; };
  for (let i = 0; i < seg; i++) b.quad(P(oT[i]), P(oT[i + 1]), P(oB[i + 1]), P(oB[i]), dk);
  if (T.r0 > 0) { const iT = ring(T.r0 + pad, y0), iB = ring(T.r0 + pad, y1); for (let i = 0; i < seg; i++) b.quad(P(iT[i]), P(iT[i + 1]), P(iB[i + 1]), P(iB[i]), dk); [0, seg].forEach(i => b.quad(P(oT[i]), P(iT[i]), P(iB[i]), P(oB[i]), col)); for (let i = 0; i < seg; i++) b.quad(P(oB[i]), P(oB[i + 1]), P(iB[i + 1]), P(iB[i]), dk); }
  else for (let i = 0; i < seg; i++) b.tri(P([0, y1, 0]), P(oB[i]), P(oB[i + 1]), dk);
  return lt;
}
function stDyn(E, env, R, L) {
  const ST = window.__PTST; if (!ST) return;
  const tl = (R.d && R.d.tl) || '', now = performance.now(), st = env.st || (env.st = { prev: '', fall: [] });
  for (let k = 0; k < ST.tiles.length; k++) { const was = st.prev[k], is = tl[k]; if ((was === '1' || was === '2') && is === '0') st.fall.push({ k, t: now }); }
  st.prev = tl; st.fall = st.fall.filter(f => now - f.t < 2600); const b0 = new MB();
  const b = new MB(), t = now / 1000, ssig = tl.replace(/2/g, '0'), stale = st.ssig !== ssig, bs = new MB(); if (stale) st.ssig = ssig;
  for (let k = 0; k < ST.tiles.length; k++) { const v = tl[k]; if (v !== '1' && v !== '2') continue; if (v === '1' && !stale) continue; const b = v === '1' ? bs : b0; const T = ST.tiles[k], sh = v === '2' ? Math.sin(t * 33 + k) * 2.2 : 0; sectorPrism(b, T, -2.6, -30, v === '2' ? [.5, .72, .9, 1] : [.72, .88, 1, 1], sh, 0); if (T.r0 > 0) { const mid = (T.a0 + T.a1) / 2, rr = T.r1 - 10; b.cyl(Math.cos(mid) * rr + sh, -30 - 22 - (k % 3) * 8, Math.sin(mid) * rr, 0, 6, 22 + (k % 3) * 8, [.85, .95, 1, 1], 5, false); } }
  st.fall.forEach(f => { const T = ST.tiles[f.k], a = (now - f.t) / 1000, y = -260 * a * a, mid = (T.a0 + T.a1) / 2, out = (T.r0 + T.r1) / 2, dx = Math.cos(mid) * a * 60, dz = Math.sin(mid) * a * 60;
    // düşen dilim: kendi yerinden dışa kayarak ve devrilerek iner (üst yüzü dahil)
    const bb = new MB(); sectorPrism(bb, T, 0, -28, [.78, .9, 1, 1]); const top = []; const seg = 10; for (let i = 0; i < seg; i++) { const a0 = T.a0 + (T.a1 - T.a0) * i / seg, a1 = T.a0 + (T.a1 - T.a0) * (i + 1) / seg; bb.quad([Math.cos(a0) * T.r1, 0, Math.sin(a0) * T.r1], [Math.cos(a1) * T.r1, 0, Math.sin(a1) * T.r1], [Math.cos(a1) * Math.max(1, T.r0), 0, Math.sin(a1) * Math.max(1, T.r0)], [Math.cos(a0) * Math.max(1, T.r0), 0, Math.sin(a0) * Math.max(1, T.r0)], [.9, .97, 1, 1]); }
    const cx = Math.cos(mid) * out, cz = Math.sin(mid) * out, tilt = a * 2.2, cs = Math.cos(tilt), sn = Math.sin(tilt), ux = -Math.sin(mid), uz = Math.cos(mid);
    for (let i = 0; i < bb.d.length; i += 10) { // radyal eksende devir (Rodrigues)
      let px = bb.d[i] - cx, py = bb.d[i + 1], pz = bb.d[i + 2] - cz; const dot = px * ux + pz * uz, crx = uz * py, cry = -(ux * pz - uz * px), crz = -ux * py;
      const nx = px * cs + crx * sn + ux * dot * (1 - cs), ny = py * cs + cry * sn, nz = pz * cs + crz * sn + uz * dot * (1 - cs);
      b.d.push(nx + cx + dx, ny + y, nz + cz + dz, bb.d[i + 3], bb.d[i + 4], bb.d[i + 5], bb.d[i + 6], bb.d[i + 7], bb.d[i + 8], bb.d[i + 9]); } });
  b.d = b.d.concat(b0.d); if (!env.tiles) env.tiles = E.mesh(null, true); E.update(env.tiles, b); L.push({ m: env.tiles });
  if (!env.tilesS) env.tilesS = E.mesh(null, true); if (stale) E.update(env.tilesS, bs); L.push({ m: env.tilesS });
}
function drawArena3D(g, o) {
  const E = eng(); if (!E) return false;
  const th = o.id === 'bomba' && o.R && o.R.d ? ({ depo: 'town', buz: 'glacier', fabrika: 'scifi', carsi: 'pazar', gemi: 'ice' })[o.R.d.map] || 'town' : AR_THEME[o.id] || 'park', env = arEnv(E, th, o.ws || 1), LT = AR_LIGHT[th] || AR_LIGHT.park;
  const W = Math.round(clamp(o.sw * o.dpr, 200, 1800)), H = Math.round(clamp(o.sh * o.dpr, 200, 1800)), asp = W / H;
  const fov = .78, tilt = (asp < .85 ? .92 : .76) - (th === 'glacier' ? .16 : th === 'icepeak' ? .1 : th === 'canyon' ? .34 : 0), topFrac = (o.top + 8) / o.sh;
  const WS = o.ws || 1, TG = th === 'canyon' ? [0, 90, -40] : [0, 0, 30 * WS], D = arFit(E, asp, fov, tilt, topFrac, th === 'canyon' ? (window.__TEPEGOZ ? [[TGE[0], TGE[1] + 30, TGE[2]]] : [[0, 395, -320], [-120, 380, -330], [120, 380, -330]]) : null, TG, WS), eye = [o.sx * .6 + TG[0], TG[1] + D * Math.sin(tilt), D * Math.cos(tilt) + TG[2] + o.sy * .6], target = [o.sx * .6 + TG[0], TG[1], TG[2]];
  const view = M4.look(eye, target, [0, 1, 0]), rx = [view[0], view[4], view[8]], up = [view[1], view[5], view[9]];
  // atlas doldur
  const A = atlas(), ag = A.getContext('2d'), fk = o.fk, CS = Math.min(256, Math.max(128, Math.round(190 * fk))), cols = Math.floor(2048 / CS), maxN = cols * cols, AY = CS * .84;
  ag.setTransform(1, 0, 0, 1, 0, 0);
  const items = o.q.filter(q => q.x > -120 && q.x < 720 && q.y > -60 && q.y < 680).sort((a, b) => a.y - b.y).slice(0, maxN);
  const rows = Math.ceil(items.length / cols) || 1; ag.clearRect(0, 0, 2048, rows * CS);
  const V = new Float32Array(items.length * 30); let n = 0;
  items.forEach((q, k) => {
    const cx = (k % cols) * CS, cy = Math.floor(k / cols) * CS;
    ag.save(); ag.beginPath(); ag.rect(cx, cy, CS, CS); ag.clip(); ag.globalAlpha = q.a == null ? 1 : q.a;
    try {
      if (q.fn) { const m = q.m; ag.setTransform(m.a, m.b, m.c, m.d, m.e - q.ax + cx + CS / 2, m.f - q.ay + cy + AY); q.fn(ag); }
      else { const s = (q.o.s || 1) * (q.k || 1) * 1.12; ag.setTransform(fk, 0, 0, fk, cx + CS / 2, cy + AY - 12 * s * fk); MINI.drawPawn(ag, Object.assign({}, q.o, { x: 0, y: 0, s })); }
    } catch (e) { console.error(e); }
    ag.restore();
    // dünya: x,z; pano kamera sağ/yukarı vektörleriyle (her zaman dik ve tam görünür)
    const X = (q.x - 300) * WS, Z = (q.y - 300) * WS, w = CS / fk, hb = (CS - AY) / fk, ht = AY / fk;
    const P = (u, v) => [X + rx[0] * u + up[0] * v, up[1] * v, Z + rx[2] * u + up[2] * v];
    const u0 = cx / 2048, u1 = (cx + CS) / 2048, v0 = cy / 2048, v1 = (cy + CS) / 2048;
    const a = P(-w / 2, -hb), b2 = P(w / 2, -hb), c = P(w / 2, ht), d = P(-w / 2, ht);
    V.set([...a, u0, v1, ...b2, u1, v1, ...c, u1, v0, ...a, u0, v1, ...c, u1, v0, ...d, u0, v0], n * 30); n++;
  });
  const L = [{ m: env.m }, { m: env.sh, blend: 1, ns: 1 }];
  if (th === 'icepeak' && o.R) stDyn(E, env, o.R, L);
  const XB = []; if (AR_EXTRA[o.id] && o.R) try { AR_EXTRA[o.id](E, o.R, L, XB, WS); } catch (e) { console.error(e); }
  if (th === 'glacier' || th === 'icepeak') { // yağan kar: kameranın önündeki hacimde, zamana göre süzülen taneler
    const sn = new MB(), ts = performance.now() / 1000; for (let i = 0; i < 260; i++) { const h1 = Math.sin(i * 12.9898) * 43758.5 % 1, h2 = Math.sin(i * 78.233) * 43758.5 % 1, h3 = Math.sin(i * 39.425) * 43758.5 % 1, x = (Math.abs(h1) - .5) * 1500 + Math.sin(ts * .7 + i) * 20, z = (Math.abs(h2) - .7) * 1300, y = 520 - ((ts * (38 + Math.abs(h3) * 30) + Math.abs(h3) * 520) % 560); sn.box(x, y, z, 3.2, 3.2, 3.2, [1, 1, 1, .9], ts + i); }
    if (!env.snow) env.snow = E.mesh(null, true); if (!(performance.now() - (env.snt || 0) < 40)) { env.snt = performance.now(); E.update(env.snow, sn); } L.push({ m: env.snow, ns: 1 });
  }
  const fogK = Math.max(1, D / 820); E.frame(W, H, Object.assign({ eye, target, fov, near: 20, far: 6000, lt: [0, 0, 0], lr: 520 }, LT, { fogN: LT.fogN * fogK, fogF: LT.fogF * fogK }), L, XB, { ground: { cv: o.flat, r: [-300 * WS, -300 * WS, 300 * WS, 300 * WS], y: 0 }, atlas: { cv: A, h: rows * CS, v: V, n } });
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(E.cv, 0, 0, W, H, 0, 0, g.canvas.width, g.canvas.height); g.restore();
  return true;
}

/* ================================================================ KULE YARIŞI 3B: gerçekçi gökdelen */
let KENG = null, KW = null;
function keng() { if (KENG === null) { try { KENG = Engine({ alpha: true }) || false; } catch (e) { KENG = false; } } return KENG; }
const KBH = 24, KD = 74;
function kFloor(b, x, y0, w, i, glass, o = {}) {
  const hw = w / 2, z1 = KD / 2;
  if (i === 0 && !o.chip) { // lobi: taş kaplama, cam kapılar, saçak
    b.box(x, y0 + KBH / 2, 0, w, KBH, KD, [.62, .58, .54]);
    b.box(x, y0 + 8.5, z1 + .6, Math.min(44, w * .4), 15, 1, [1, .86, .58, .9]); for (let k = -1; k <= 1; k++) b.box(x + k * Math.min(44, w * .4) / 3, y0 + 8.5, z1 + 1, 1.2, 15, 1.4, [.25, .25, .28]);
    b.box(x, y0 + 17.5, z1 + 7, Math.min(70, w * .6), 2, 14, [.2, .2, .24]);
    for (let bx = x - hw + 10; bx < x + hw - 14; bx += 22) if (Math.abs(bx + 6 - x) > Math.min(44, w * .4) / 2 + 6) b.box(bx + 6, y0 + 11, z1 + .6, 13, 12, 1, [.18, .26, .34]);
    b.box(x, y0 + KBH - 1.5, 0, w + 4, 3, KD + 4, [.78, .76, .72]); return;
  }
  const bay = 15, seed = (k, s) => { const v = Math.sin(k * 12.9898 + i * 78.233 + s) * 43758.5453; return v - Math.floor(v); };
  b.box(x, y0 + 2, 0, w + 3, 4, KD + 3, [.8, .79, .76]);                       // beton döşeme bandı
  b.box(x, y0 + 4 + (KBH - 4) / 2, 0, w - 1, KBH - 4, KD - 1, glass);           // cam çekirdek
  // ön cephe: bölmeler (ışıklı ofis / yansıyan cam) + dikmeler
  const nb = Math.max(1, Math.floor((w - 2) / bay)), bw = (w - 2) / nb;
  for (let k = 0; k < nb; k++) { const bx = x - hw + 1 + k * bw, lit = seed(Math.round((bx + 1000) / bay) + (i % 3) * 7, 1) > .62;
    const c = lit ? [1, .78 + seed(k, 2) * .14, .5 + seed(k, 3) * .2, .9] : [glass[0] * 1.15, glass[1] * 1.15, glass[2] * 1.2];
    b.box(bx + bw / 2, y0 + 4 + (KBH - 4) / 2, z1 - .2, bw - 1.6, KBH - 5.5, .8, c);
    if (lit && seed(k, 5) > .6) b.box(bx + bw / 2, y0 + 7, z1 - .1, bw * .6, 3, .6, [.3, .26, .24]); }   // masa/eşya silueti
  for (let k = 0; k <= nb; k++) b.box(x - hw + 1 + k * bw, y0 + 4 + (KBH - 4) / 2, z1 + .5, 1.4, KBH - 4, 1.6, [.62, .64, .68]);
  b.box(x, y0 + 4 + (KBH - 4) * .62, z1 + .4, w - 1, 1, 1.2, [.58, .6, .64]);
  // sağ yan cephe
  const ns = 4, sw = (KD - 2) / ns;
  for (let k = 0; k < ns; k++) { const lit = seed(k + 40, 7) > .55, c = lit ? [1, .8, .55, .9] : [glass[0] * .95, glass[1] * .95, glass[2]]; b.box(x + hw - .3, y0 + 4 + (KBH - 4) / 2, -KD / 2 + 1 + sw * (k + .5), .8, KBH - 5.5, sw - 1.6, c); b.box(x + hw + .5, y0 + 4 + (KBH - 4) / 2, -KD / 2 + 1 + sw * k, 1.6, KBH - 4, 1.4, [.62, .64, .68]); }
  if (i % 6 === 5) b.box(x, y0 + KBH - .8, 0, w + 5, 1.6, KD + 5, [.86, .85, .82]);   // teknik kat çizgisi
}
function kRoof(b, x, y0, w, i) {
  b.box(x, y0 + 3, 0, w + 2, 6, KD + 2, [.72, .7, .68]); b.box(x, y0 + 6.5, KD / 2, w + 2, 3, 2, [.6, .58, .56]);
  if (w > 40) { b.box(x - w * .22, y0 + 13, -8, Math.min(30, w * .3), 14, 26, [.66, .68, .7]); for (let k = 0; k < 3; k++) b.cyl(x - w * .22 - 8 + k * 8, y0 + 20, -8, 3, 3, 1.5, [.3, .3, .32], 8); }
  if (w > 24) b.box(x + w * .2, y0 + 10, 10, 14, 8, 14, [.55, .56, .6]);
  b.cyl(x + w * .32, y0 + 6, -14, 1.2, .8, 46, [.75, .75, .78], 6); b.sphere(x + w * .32, y0 + 53, -14, 2.4, 2.4, 2.4, [1, .15, .2, .9], 6, 4);
}
function kLine(b, a, c, r, col) { // iki nokta arası ince çubuk (halat)
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz), m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
  const ry = Math.atan2(dx, dz), rx = -Math.atan2(dy, Math.hypot(dx, dz)); b.box(m[0], m[1], m[2], r, r, L, col, ry, rx);
}
function drawKule3D(g, R, K, o) {
  const E = keng(); if (!E) return false;
  const h = K.blocks.length - 1, now = R.now, t = R.t, col = (R.pl[R.me] || {}).color || '#19e3d0', pc = hex(col);
  const glass = [.12 + pc[0] * .14, .2 + pc[1] * .14, .3 + pc[2] * .16];
  KW = KW || { sig: '', tower: E.mesh(null, true), dyn: E.mesh(null, true), street: null, cam: 0 };
  if (!KW.street) { const b = new MB(); b.quad([-900, 0, -400], [900, 0, -400], [900, 0, 600], [-900, 0, 600], [.2, .2, .24, 1]); b.box(0, 1.5, 70, 1800, 3, 50, [.55, .54, .56]); b.box(0, 1.5, -70, 1800, 3, 50, [.5, .49, .52]); for (let x = -880; x < 900; x += 60) b.box(x, .3, 140, 30, .4, 3, [.9, .9, .85]);
    [[-170, 70], [170, 70], [-300, 70], [300, 70]].forEach(([x, z], k) => { if (k < 2) { b.cyl(x, 3, z, 3, 2, 26, [.36, .24, .14], 6); b.sphere(x, 38, z, 16, 18, 16, [.2, .42, .2], 9, 6); } else { b.cyl(x, 3, z, 1.6, 1.4, 70, [.2, .2, .24], 6); b.sphere(x, 74, z, 4, 4, 4, [1, .92, .7, .9], 6, 4); } });
    KW.street = E.mesh(b); }
  const sig = col + '|' + K.blocks.map(b => b.x.toFixed(1) + ':' + b.w.toFixed(1)).join(',') + '|' + (K.over || R.phase !== 'play' ? 1 : 0);
  if (sig !== KW.sig) { KW.sig = sig; const b = new MB(); K.blocks.forEach((bl, i) => kFloor(b, bl.x - 210, i * KBH, bl.w, i, glass)); if (K.over || R.phase !== 'play') { const tp = K.blocks[h]; kRoof(b, tp.x - 210, (h + 1) * KBH, tp.w, h); } E.update(KW.tower, b); }
  // dinamik: vinç, asılı kat, kesilen parçalar, düşen kat
  const d = new MB(); let hy = (h + 1) * KBH;
  if (!K.over && R.phase === 'play') {
    const x = o.klX(K.spawn, h, now) - 210, top = K.blocks[h], fy = (h + 1) * KBH + 2, jy = fy + 150;
    kFloor(d, x, fy, top.w, h + 1, glass, { chip: 1 });
    // kule vinci: sarı kafes kol + karşı ağırlık + araba + çelik halatlar
    for (let k = -260; k < 260; k += 20) { d.box(k + 10, jy, -10, 20, 2, 2, [1, .72, .1]); d.box(k + 10, jy, 10, 20, 2, 2, [1, .72, .1]); d.box(k + 10, jy + 14, 0, 20, 2, 2, [1, .72, .1]); kLine(d, [k, jy, -10], [k + 20, jy + 14, 0], 1.3, [.95, .66, .08]); kLine(d, [k, jy, 10], [k + 20, jy + 14, 0], 1.3, [.95, .66, .08]); }
    d.box(-250, jy - 4, 0, 30, 14, 22, [.5, .5, .52]);
    d.box(x, jy - 4, 0, 16, 6, 24, [.3, .3, .34]); const hk = [x, fy + KBH + 22, 0];
    kLine(d, [x, jy - 7, 0], hk, .9, [.15, .15, .17]); d.sphere(hk[0], hk[1], hk[2], 3, 3, 3, [1, .72, .1], 8, 5);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => kLine(d, hk, [x + sx * top.w * .42, fy + KBH, sz * KD * .38], .6, [.2, .2, .22]));
  }
  K.chips.forEach(c => { const k = (t - c.t) / 900; if (k >= 1) return; const b = new MB(); kFloor(b, 0, -KBH / 2, c.w, c.y, glass, { chip: 1 }); const M = M4.trs(c.x - 210 + (c.x > 210 ? 1 : -1) * k * 40, c.y * KBH + KBH / 2 - k * k * 500, 0, 0, 0); const rz = (c.x > 210 ? -1 : 1) * k * 1.6, cs = Math.cos(rz), sn = Math.sin(rz);
    for (let i = 0; i < b.d.length; i += 10) { const px = b.d[i], py = b.d[i + 1]; d.d.push(M[12] + px * cs - py * sn, M[13] + px * sn + py * cs, b.d[i + 2], b.d[i + 3] * cs - b.d[i + 4] * sn, b.d[i + 3] * sn + b.d[i + 4] * cs, b.d[i + 5], b.d[i + 6], b.d[i + 7], b.d[i + 8], b.d[i + 9]); } });
  if (K.fall) { const k = (t - K.fall.t) / 1000; if (k < 1.4) { const b = new MB(); kFloor(b, 0, -KBH / 2, K.fall.w, h + 1, glass, { chip: 1 }); const rz = k * 1.2, cs = Math.cos(rz), sn = Math.sin(rz), X = K.fall.x - 210, Y = (h + 1) * KBH + KBH / 2 - k * k * 600; for (let i = 0; i < b.d.length; i += 10) { const px = b.d[i], py = b.d[i + 1]; d.d.push(X + px * cs - py * sn, Y + px * sn + py * cs, b.d[i + 2], b.d[i + 3] * cs - b.d[i + 4] * sn, b.d[i + 3] * sn + b.d[i + 4] * cs, b.d[i + 5], b.d[i + 6], b.d[i + 7], b.d[i + 8], b.d[i + 9]); } } }
  E.update(KW.dyn, d);
  // kamera: kulenin tepesini izler; hafif sağdan, aşağıdan-yukarı
  const want = Math.max(170, (h + 1) * KBH - 30); KW.cam += (want - KW.cam) * .1; const cy = KW.cam;
  const W = Math.round(clamp(o.w * o.dpr, 200, 1400)), Hh = Math.round(clamp(o.h * o.dpr, 200, 1800));
  E.frame(W, Hh, { eye: [150, cy + 40, 640], target: [0, cy - 10, 0], fov: .92, near: 40, far: 4000, sun: [-.65, .42, .62], sunC: [1.25, .82, .6], sky: [.42, .36, .62], gnd: [.22, .2, .3], fog: [.4, .3, .55], clear: [0, 0, 0, 0], fogN: 3000, fogF: 6000, lt: [0, cy - 120, 0], lr: 520 }, [{ m: KW.street }, { m: KW.tower }, { m: KW.dyn }], []);
  g.drawImage(E.cv, 0, 0, W, Hh, 0, 0, o.w, o.h);
  return true;
}
window.__PT3M = { kule: drawKule3D, arena: drawArena3D, hazine: drawHazine3D, projHazine, yokus: drawYokus3D, yilan: drawYilan3D, projYokus, projYilan, M4, MB, eng };
})();
