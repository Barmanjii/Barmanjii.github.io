/* The 3D mode picker.
   Three small dioramas, one for each way in: a slab of sea with the ship sailing round an island,
   a corner of the gym with Barman doing curls, and a clipboard with the plain page on it.
   They turn slowly, lean toward the mouse (or the phone's tilt), and the one you pick dives in.

   Plain WebGL2, no library. Three ideas do most of the work:
   - toon light: the light is cut into three flat bands, so it matches the painted game;
   - ink outlines: each shape is drawn a second time, back faces only, pushed out a little
     along its normals and filled with ink (the "inverted hull" trick);
   - a shadow map: the scene is drawn once from the light to record depth, so parts can
     cast real shadows on each other and on the table.
   voyage.js loads this file only when the mode gate shows, and only where it will run well. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;

  /* ----------------------------------------------------------- vectors and matrices
     4x4 matrices are column major, the way WebGL reads them. */
  function m4() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function mul(a, b) {
    var o = new Float32Array(16), c, r, k, s;
    for (c = 0; c < 4; c++) for (r = 0; r < 4; r++) { s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
  }
  function chain() { var m = arguments[0]; for (var i = 1; i < arguments.length; i++) m = mul(m, arguments[i]); return m; }
  function T(x, y, z) { var m = m4(); m[12] = x; m[13] = y; m[14] = z; return m; }
  function S(x, y, z) { var m = m4(); m[0] = x; m[5] = y == null ? x : y; m[10] = z == null ? x : z; return m; }
  function RX(a) { var m = m4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
  function RY(a) { var m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
  function RZ(a) { var m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  function persp(fov, asp, n, f) { var t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; }
  function ortho(l, r, b, t, n, f) { var m = m4(); m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n); m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); return m; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scl(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function lookAt(e, c, up) {
    var z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  }
  function xf(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function dim(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ----------------------------------------------------------- building shapes
     A Geo collects triangles (position, colour, texture spot) under a current matrix.
     Every face is wound counter clockwise seen from outside, which is what lets the
     renderer drop back faces in the colour pass and keep only them for the ink. */
  function Geo() { this.p = []; this.c = []; this.u = []; this.m = m4(); }
  Geo.prototype.at = function (m) { this.m = m || m4(); return this; };
  Geo.prototype.v = function (p, c, uv) {
    var q = xf(this.m, p);
    this.p.push(q[0], q[1], q[2]); this.c.push(c[0], c[1], c[2]); this.u.push(uv ? uv[0] : 0.02, uv ? uv[1] : 0.02);
  };
  Geo.prototype.tri = function (a, b, c, ca, cb, cc, ua, ub, uc) { this.v(a, ca, ua); this.v(b, cb || ca, ub); this.v(c, cc || ca, uc); return this; };
  Geo.prototype.quad = function (a, b, c, d, ca, cb, cc, cd, uv) {
    cb = cb || ca; cc = cc || ca; cd = cd || ca; uv = uv || [];
    this.tri(a, b, c, ca, cb, cc, uv[0], uv[1], uv[2]);
    return this.tri(a, c, d, ca, cc, cd, uv[0], uv[2], uv[3]);
  };
  // A box between two corners. o.low shades the bottom of the sides; o.uv maps a texture on the front.
  Geo.prototype.box = function (x0, y0, z0, x1, y1, z1, top, side, o) {
    o = o || {};
    var lo = o.low || side, bot = o.bottom || dim(side, 0.8), fr = o.front || side;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bot);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o.front ? fr : lo, o.front ? fr : lo, fr, fr, o.uv);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], lo, lo, side, side);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], lo, lo, side, side);
    return this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], lo, lo, side, side);
  };
  // A cylinder, cone or frustum standing on y. o.f(angle) bends the radius for hand made shapes.
  Geo.prototype.cyl = function (r0, r1, y0, y1, n, side, top, o) {
    o = o || {};
    var f = o.f || function () { return 1; }, lo = o.low || side, bot = o.bottom || dim(side, 0.8), a0 = o.a0 || 0;
    top = top || side;
    var P = function (i, r, y) { var a = a0 + i / n * TAU, k = f(a); return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; };
    for (var i = 0; i < n; i++) {
      this.quad(P(i + 1, r0, y0), P(i, r0, y0), P(i, r1, y1), P(i + 1, r1, y1), lo, lo, side, side);
      if (r1 > 0) this.tri([0, y1, 0], P(i + 1, r1, y1), P(i, r1, y1), top);
      if (r0 > 0) this.tri([0, y0, 0], P(i, r0, y0), P(i + 1, r0, y0), bot);
    }
    return this;
  };
  // A ball, or a band of one between two latitudes (closed with flat caps).
  Geo.prototype.ball = function (r, nu, nv, col, o) {
    o = o || {};
    var b0 = o.from != null ? o.from : -Math.PI / 2, b1 = o.to != null ? o.to : Math.PI / 2, i, j;
    var P = function (i, j) { var a = i / nu * TAU, b = b0 + (b1 - b0) * j / nv; return [Math.cos(b) * Math.cos(a) * r, Math.sin(b) * r, Math.cos(b) * Math.sin(a) * r]; };
    for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) this.quad(P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1), col);
    if (b0 > -Math.PI / 2 + 1e-3) for (i = 0; i < nu; i++) this.tri([0, Math.sin(b0) * r, 0], P(i, 0), P(i + 1, 0), col);
    if (b1 < Math.PI / 2 - 1e-3) for (i = 0; i < nu; i++) this.tri([0, Math.sin(b1) * r, 0], P(i + 1, nv), P(i, nv), col);
    return this;
  };
  // A solid between two outlines on the floor plan (same point count, going round the same way).
  Geo.prototype.loft = function (lo, hi, y0, y1, side, top, low) {
    var n = lo.length, i, j, cl = [0, 0], ch = [0, 0];
    for (i = 0; i < n; i++) { cl[0] += lo[i][0] / n; cl[1] += lo[i][1] / n; ch[0] += hi[i][0] / n; ch[1] += hi[i][1] / n; }
    for (i = 0; i < n; i++) {
      j = (i + 1) % n;
      this.quad([lo[j][0], y0, lo[j][1]], [lo[i][0], y0, lo[i][1]], [hi[i][0], y1, hi[i][1]], [hi[j][0], y1, hi[j][1]], low || side, low || side, side, side);
      this.tri([ch[0], y1, ch[1]], [hi[j][0], y1, hi[j][1]], [hi[i][0], y1, hi[i][1]], top || side);
      this.tri([cl[0], y0, cl[1]], [lo[i][0], y0, lo[i][1]], [lo[j][0], y0, lo[j][1]], dim(side, 0.75));
    }
    return this;
  };
  // A pitched roof with its ridge running front to back.
  Geo.prototype.roof = function (x0, x1, z0, z1, y0, y1, col) {
    var xm = (x0 + x1) / 2, gable = dim(col, 0.86);
    this.tri([x0, y0, z1], [x1, y0, z1], [xm, y1, z1], gable);
    this.tri([x1, y0, z0], [x0, y0, z0], [xm, y1, z0], gable);
    this.quad([x0, y0, z1], [xm, y1, z1], [xm, y1, z0], [x0, y0, z0], col);
    this.quad([xm, y1, z1], [x1, y0, z1], [x1, y0, z0], [xm, y1, z0], col);
    return this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], dim(col, 0.7));
  };
  // A palm frond: a thin diamond that droops toward its tip, pointing along +x.
  Geo.prototype.frond = function (L, w, d, top, under) {
    var B = [0, 0, 0], Tp = [L, -d, 0], Lt = [L * 0.45, 0.012 - d * 0.35, w], Rt = [L * 0.45, 0.012 - d * 0.35, -w], Dn = [L * 0.45, -0.012 - d * 0.35, 0];
    this.tri(B, Lt, Tp, top); this.tri(B, Tp, Rt, top);
    this.tri(B, Dn, Lt, under); this.tri(Dn, Tp, Lt, under); this.tri(B, Rt, Dn, under); this.tri(Dn, Rt, Tp, under);
    return this;
  };

  /* ----------------------------------------------------------- shaders */
  var VS = [
    '#version 300 es',
    'layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aU;',
    'uniform mat4 uM, uV, uP, uL; uniform float uT, uWave, uInk; uniform vec2 uPx;',
    'out vec3 vW; out vec3 vC; out vec2 vU; out vec4 vL; out float vH;',
    // the same waves are worked out on the CPU so the ship bobs on them (see wave() below)
    'float wave(vec2 p) { return (sin(p.x * 5.2 + uT * 1.7) + sin(p.y * 6.1 - uT * 1.3) + 0.5 * sin((p.x - p.y) * 9.0 + uT * 2.3)) * 0.0075; }',
    'void main() {',
    '  vec3 p = aP; vH = 0.0;',
    '  if (uWave > 0.5) { float e = clamp((1.0 - max(abs(p.x), abs(p.z))) * 7.0, 0.0, 1.0); vH = wave(p.xz) * e; p.y += vH; }',
    '  vec4 w = uM * vec4(p, 1.0);',
    '  vW = w.xyz; vC = aC; vU = aU; vL = uL * w;',
    '  vec4 c = uP * (uV * w);',
    // ink pass: push the vertex out along its smoothed normal, a fixed number of pixels on screen
    '  if (uInk > 0.0) { vec3 n = mat3(uV) * mat3(uM) * aN; vec2 d = (uP * vec4(n, 0.0)).xy; float l = length(d); if (l > 1e-5) c.xy += d / l * uPx * c.w; }',
    '  gl_Position = c;',
    '}'].join('\n');
  var FS = [
    '#version 300 es',
    'precision highp float; precision highp sampler2DShadow;',
    'in vec3 vW; in vec3 vC; in vec2 vU; in vec4 vL; in float vH;',
    'uniform vec3 uLd; uniform sampler2DShadow uSh; uniform sampler2D uTex; uniform float uUseTex, uTone, uDot, uGround;',
    'out vec4 o;',
    'void main() {',
    // flat shading: the face normal comes from how the position changes across the pixel
    '  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));',
    '  vec3 L = vL.xyz / vL.w * 0.5 + 0.5;',
    '  float sh = 1.0;',
    '  if (L.x > 0.0 && L.x < 1.0 && L.y > 0.0 && L.y < 1.0) sh = texture(uSh, vec3(L.xy, L.z - 0.0018));',
    '  if (uGround > 0.5) { float a = (1.0 - sh) * 0.17 * (1.0 - smoothstep(1.3, 2.3, length(vW.xz))); o = vec4(0.0, 0.0, 0.0, a); return; }',
    '  float lit = max(dot(n, uLd), 0.0) * sh;',
    '  float k = lit > 0.5 ? 1.0 : lit > 0.12 ? 0.86 : 0.73;',
    '  if (uTone > 0.5) k = lit > 0.3 ? 1.0 : 0.7;',
    '  vec3 col = vC;',
    '  if (uUseTex > 0.5) col *= texture(uTex, vU).rgb;',
    '  col = (col + vec3(vH * 9.0)) * k;',
    // anime: halftone dots in the shade
    '  if (uDot > 0.0 && k < 0.99) { vec2 g = mod(gl_FragCoord.xy, uDot) - uDot * 0.5; if (dot(g, g) < uDot * uDot * 0.1) col *= 0.7; }',
    '  o = vec4(col, 1.0);',
    '}'].join('\n');
  var FS_INK = '#version 300 es\nprecision mediump float; uniform vec3 uInkC; out vec4 o; void main() { o = vec4(uInkC, 1.0); }';
  var FS_DEPTH = '#version 300 es\nprecision mediump float; out vec4 o; void main() { o = vec4(1.0); }';

  // CPU copy of the shader's waves, so the ship and its wake ride the water.
  function wave(x, z, t) { return (Math.sin(x * 5.2 + t * 1.7) + Math.sin(z * 6.1 - t * 1.3) + 0.5 * Math.sin((x - z) * 9.0 + t * 2.3)) * 0.0075; }

  /* ----------------------------------------------------------- the dioramas
     Each is about 2 x 2 units, its top at y = 0. A part is one mesh with its own matrix,
     so moving things (the ship, the arms, the robot) are just matrices changed each frame. */
  function part(mesh, o) { o = o || {}; return { mesh: mesh, m: m4(), ms: null, wave: !!o.wave, tex: o.tex || null, ink: o.ink !== false }; }

  var OLC = '#2b2117';
  function buildSea(mk) {
    var C = {
      sea: hex('#46bdeb'), deep: hex('#2a98d4'), deeper: hex('#17609b'), bed: hex('#e8c983'),
      sand: hex('#f5dc9c'), sandLow: hex('#d9b56d'), cliff: hex('#b98552'), cliffLow: hex('#8f5f34'), grass: hex('#7cc85a'),
      wall: hex('#fff4dc'), door: hex('#7a4b28'), glass: hex('#86d8f2'), tower: hex('#eadfc4'), towerLow: hex('#cbbd9c'),
      trunk: hex('#9a6234'), leaf: hex('#4fa64a'), leafLow: hex('#3d8a3a'), rock: hex('#9aa3ad'),
      hull: hex('#9a6234'), hullLow: hex('#6f4421'), deck: hex('#c9955c'), cabin: hex('#b98552'), mast: hex('#7a4b28'), sail: hex('#fff4dc'), flag: hex('#1d1f23'), white: [1, 1, 1], gold: hex('#f2c14e')
    };
    var parts = [], N = 26, i, j;
    // the water: a grid that the vertex shader turns into waves, walls cut like a glass tank, sand under it
    var w = new Geo();
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      var x0 = -1 + 2 * i / N, x1 = x0 + 2 / N, z0 = -1 + 2 * j / N, z1 = z0 + 2 / N;
      w.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], C.sea);
    }
    var y0 = -0.3, yb = -0.38;
    w.quad([-1, y0, 1], [1, y0, 1], [1, 0, 1], [-1, 0, 1], C.deeper, C.deeper, C.deep, C.deep);
    w.quad([1, y0, -1], [-1, y0, -1], [-1, 0, -1], [1, 0, -1], C.deeper, C.deeper, C.deep, C.deep);
    w.quad([1, y0, 1], [1, y0, -1], [1, 0, -1], [1, 0, 1], C.deeper, C.deeper, C.deep, C.deep);
    w.quad([-1, y0, -1], [-1, y0, 1], [-1, 0, 1], [-1, 0, -1], C.deeper, C.deeper, C.deep, C.deep);
    w.box(-1, yb, -1, 1, y0, 1, C.bed, C.bed, { low: hex('#cfae68') });
    parts.push(part(mk(w), { wave: true }));

    // the island: a sandy shore, a cliff and a grassy top, with a hand made wobble
    var ix = 0.08, iz = -0.16, R = 0.46;
    var f = function (a) { return 1 + 0.1 * Math.sin(3 * a + 0.7) + 0.05 * Math.sin(5 * a + 2.1); };
    var g = new Geo().at(T(ix, 0, iz));
    g.cyl(R * 1.16, R * 1.08, -0.07, 0.03, 22, C.sand, C.sand, { f: f, low: C.sandLow });
    g.cyl(R * 0.9, R * 0.86, 0.03, 0.12, 22, C.cliff, C.grass, { f: f, low: C.cliffLow });
    var gy = 0.12;
    var house = function (x, z, wd, dp, h, roof, rot) {
      var b = chain(T(ix + x, gy, iz + z), RY(rot || 0));
      g.at(b).box(-wd / 2, 0, -dp / 2, wd / 2, h, dp / 2, C.wall, C.wall, { low: dim(C.wall, 0.9) });
      g.at(b).roof(-wd / 2 - 0.012, wd / 2 + 0.012, -dp / 2 - 0.012, dp / 2 + 0.012, h, h + wd * 0.5, hex(roof));
      g.at(b).box(-0.014, 0, dp / 2, 0.014, h * 0.55, dp / 2 + 0.006, C.door, C.door);
      g.at(b).box(wd * 0.18, h * 0.5, dp / 2, wd * 0.18 + 0.022, h * 0.5 + 0.022, dp / 2 + 0.005, C.glass, C.glass);
    };
    house(-0.16, 0.12, 0.11, 0.1, 0.085, '#e0442f', 0.2);
    house(0.05, 0.19, 0.1, 0.09, 0.08, '#f29b38', -0.15);
    house(0.2, 0.0, 0.1, 0.1, 0.08, '#3a73c4', -0.5);
    // the lookout tower with the crew's flag
    g.at(T(ix - 0.04, gy, iz - 0.12)).cyl(0.052, 0.046, 0, 0.27, 10, C.tower, C.tower, { low: C.towerLow });
    for (i = 0; i < 6; i++) { var a = i / 6 * TAU; g.at(chain(T(ix - 0.04 + Math.cos(a) * 0.04, gy + 0.27, iz - 0.12 + Math.sin(a) * 0.04), RY(-a))).box(-0.012, 0, -0.012, 0.012, 0.026, 0.012, C.tower, C.tower); }
    g.at(T(ix - 0.04, gy + 0.27, iz - 0.12)).cyl(0.005, 0.005, 0, 0.16, 5, C.mast);
    g.at(T(ix - 0.04, gy + 0.37, iz - 0.12)).box(0.005, 0, -0.003, 0.08, 0.05, 0.003, C.flag, C.flag);
    g.at(T(ix - 0.04, gy + 0.37, iz - 0.12)).box(0.034, 0.018, -0.005, 0.048, 0.032, 0.005, C.white, C.white);
    // palms
    var palm = function (x, z, h, lean, spin) {
      var px = ix + x, pz = iz + z, k, s = 4;
      for (k = 0; k < s; k++) {
        var t0 = k / s, t1 = (k + 1) / s;
        g.at(T(px + lean * t0 * t0, gy + h * t0, pz)).cyl(0.017 - k * 0.002, 0.015 - k * 0.002, 0, h / s + 0.004, 6, C.trunk, C.trunk);
      }
      var top = [px + lean, gy + h, pz];
      for (k = 0; k < 6; k++) g.at(chain(T(top[0], top[1], top[2]), RY(spin + k / 6 * TAU), RZ(0.25))).frond(0.17, 0.035, 0.09, C.leaf, C.leafLow);
    };
    palm(-0.24, -0.05, 0.2, 0.05, 0.3);
    palm(0.24, -0.16, 0.17, -0.04, 1.1);
    palm(-0.02, 0.27, 0.13, 0.03, 2.0);
    // a rock out in the water
    g.at(chain(T(-0.66, 0, 0.56), S(1, 0.55, 1))).ball(0.08, 7, 4, C.rock);
    g.at(chain(T(0.7, 0, 0.66), S(1, 0.5, 1.2))).ball(0.05, 6, 3, C.rock);
    parts.push(part(mk(g)));

    // The Uptime: bow along +x, waterline at y = 0
    var s = new Geo();
    var deck = [[0.21, 0], [0.07, 0.064], [-0.06, 0.062], [-0.17, 0.05], [-0.17, -0.05], [-0.06, -0.062], [0.07, -0.064]];
    var keel = [[0.15, 0], [0.06, 0.032], [-0.06, 0.03], [-0.15, 0.026], [-0.15, -0.026], [-0.06, -0.03], [0.06, -0.032]];
    s.loft(keel, deck, -0.04, 0.06, C.hull, C.deck, C.hullLow);
    s.box(-0.168, 0.06, -0.048, -0.08, 0.108, 0.048, C.deck, C.cabin);
    s.box(-0.158, 0.075, 0.048, -0.1, 0.095, 0.052, C.gold, C.gold);
    s.at(T(0.02, 0.06, 0)).cyl(0.009, 0.007, 0, 0.42, 6, C.mast);
    s.at(T(0.03, 0, 0)).box(-0.004, 0.12, -0.095, 0.004, 0.25, 0.095, C.sail, C.sail);
    s.at(T(0.03, 0, 0)).box(-0.004, 0.28, -0.075, 0.004, 0.38, 0.075, C.sail, C.sail);
    s.at(chain(T(0.025, 0.255, 0), RX(Math.PI / 2))).cyl(0.005, 0.005, -0.105, 0.105, 5, C.mast);
    s.at(chain(T(0.025, 0.385, 0), RX(Math.PI / 2))).cyl(0.005, 0.005, -0.085, 0.085, 5, C.mast);
    s.at(chain(T(0.2, 0.04, 0), RZ(-1.2))).cyl(0.005, 0.004, 0, 0.13, 5, C.mast);
    s.at(T(0.02, 0.43, 0)).box(-0.07, 0, -0.003, 0.0, 0.045, 0.003, C.flag, C.flag);
    s.at(T(0.02, 0.43, 0)).box(-0.042, 0.016, -0.005, -0.028, 0.03, 0.005, C.white, C.white);
    var ship = part(mk(s)), SHIP = 1.3;
    parts.push(ship);
    // foam behind the ship
    var fo = new Geo().at(S(1.7, 0.22, 1)).ball(0.03, 7, 3, C.white);
    var foam = part(mk(fo), { ink: false });
    parts.push(foam);

    var ox = ix, oz = iz + 0.04, rx = 0.7, rz = 0.62;
    return {
      id: 'sea', parts: parts, floor: yb, ty: -0.08, rx: 1.42, ry: 0.98,
      dive: { eye: [ix, 0.95, iz + 0.62], at: [ix, 0.06, iz] },
      update: function (t) {
        var a = t * 0.42, px = ox + Math.cos(a) * rx, pz = oz + Math.sin(a) * rz;
        var dx = -Math.sin(a) * rx, dz = Math.cos(a) * rz, h = Math.atan2(-dz, dx);
        ship.m = chain(T(px, wave(px, pz, t), pz), RY(h), RZ(Math.cos(t * 1.7) * 0.05), RX(Math.sin(t * 2.1) * 0.07), S(SHIP));
        var ms = [];
        for (var k = 1; k <= 7; k++) {
          var b = a - k * 0.075, qx = ox + Math.cos(b) * rx, qz = oz + Math.sin(b) * rz, sz = 1 - k / 9;
          ms.push(chain(T(qx, wave(qx, qz, t) + 0.004, qz), RY(Math.atan2(-Math.cos(b) * rz, -Math.sin(b) * rx)), S(sz)));
        }
        foam.ms = ms;
      }
    };
  }

  function buildGym(mk) {
    var C = {
      wood: hex('#e9c793'), wood2: hex('#dfb985'), woodSide: hex('#c99d63'), woodLow: hex('#9f7444'),
      wall: hex('#f6f0e6'), wallTop: hex('#e4d8c6'), orange: hex('#f26b1d'), orangeLow: hex('#d8571a'),
      mirror: hex('#cfe9f3'), frame: hex('#3b4148'), white: hex('#ffffff'), mat: hex('#353b43'), matLow: hex('#22272d'),
      steel: hex('#9aa3ad'), dark: hex('#2b2f35'), red: hex('#c8372d'), blue: hex('#3a73c4'), pot: hex('#e0442f'), leaf: hex('#5fae4c'),
      skin: hex('#b9805a'), shirt: hex('#e0442f'), shorts: hex('#22262b'), hair: hex('#1b1410'), shoe: hex('#f4f6f7'),
      bot: hex('#eef2f5'), botLow: hex('#c9d1d8'), eye: hex('#4ad7f0')
    };
    var parts = [], i, g = new Geo(), n = 10;
    // floor: planks as stripes on top of a wooden slab
    for (i = 0; i < n; i++) { var z0 = -1 + 2 * i / n, z1 = z0 + 2 / n; g.quad([-1, 0, z1], [1, 0, z1], [1, 0, z0], [-1, 0, z0], i % 2 ? C.wood : C.wood2); }
    var yb = -0.3;
    g.quad([-1, yb, 1], [1, yb, 1], [1, 0, 1], [-1, 0, 1], C.woodLow, C.woodLow, C.woodSide, C.woodSide);
    g.quad([1, yb, -1], [-1, yb, -1], [-1, 0, -1], [1, 0, -1], C.woodLow, C.woodLow, C.woodSide, C.woodSide);
    g.quad([1, yb, 1], [1, yb, -1], [1, 0, -1], [1, 0, 1], C.woodLow, C.woodLow, C.woodSide, C.woodSide);
    g.quad([-1, yb, -1], [-1, yb, 1], [-1, 0, 1], [-1, 0, -1], C.woodLow, C.woodLow, C.woodSide, C.woodSide);
    g.quad([-1, yb, -1], [1, yb, -1], [1, yb, 1], [-1, yb, 1], C.woodLow);
    // the corner: two walls with an orange stripe and a mirror
    var H = 0.8;
    g.box(-1, 0, -1, 1, H, -0.9, C.wallTop, C.wall);
    g.box(-1, 0, -0.9, -0.9, H, 1, C.wallTop, C.wall);
    g.box(-0.9, 0.22, -0.9, 1, 0.3, -0.892, C.orange, C.orange);
    g.box(-0.9, 0.22, -0.9, -0.892, 0.3, 1, C.orange, C.orange);
    g.box(-0.22, 0.36, -0.9, 0.5, 0.7, -0.894, C.frame, C.frame);
    g.box(-0.2, 0.38, -0.894, 0.48, 0.68, -0.888, C.mirror, C.mirror);
    g.at(chain(T(0.06, 0.53, -0.886), RZ(0.7))).box(-0.01, -0.13, 0, 0.01, 0.13, 0.003, C.white, C.white);
    g.at(chain(T(0.16, 0.53, -0.886), RZ(0.7))).box(-0.005, -0.08, 0, 0.005, 0.08, 0.003, C.white, C.white);
    g.at();
    // a rubber mat to train on
    g.box(-0.36, 0, -0.3, 0.36, 0.022, 0.38, C.mat, C.mat, { low: C.matLow });
    // dumbbell rack against the back wall
    g.box(-0.86, 0, -0.86, -0.82, 0.24, -0.68, C.dark, C.dark);
    g.box(-0.34, 0, -0.86, -0.3, 0.24, -0.68, C.dark, C.dark);
    g.box(-0.86, 0.08, -0.86, -0.3, 0.1, -0.68, C.frame, C.frame);
    g.box(-0.86, 0.2, -0.86, -0.3, 0.22, -0.68, C.frame, C.frame);
    var plates = [C.dark, C.red, C.blue, C.dark];
    [0.1, 0.22].forEach(function (sy, row) {
      for (var k = 0; k < 4; k++) {
        var cx = -0.78 + k * 0.135, cy = sy + 0.03, col = plates[(k + row) % 4];
        g.at(chain(T(cx, cy, -0.77), RX(Math.PI / 2))).cyl(0.007, 0.007, -0.06, 0.06, 6, C.steel);
        g.at(chain(T(cx, cy, -0.77), RX(Math.PI / 2))).cyl(0.03, 0.03, -0.06, -0.034, 9, col);
        g.at(chain(T(cx, cy, -0.77), RX(Math.PI / 2))).cyl(0.03, 0.03, 0.034, 0.06, 9, col);
      }
    });
    // squat rack with a loaded bar
    g.at().box(0.36, 0, -0.86, 0.41, 0.66, -0.8, C.steel, C.steel, { low: dim(C.steel, 0.85) });
    g.box(0.84, 0, -0.86, 0.89, 0.66, -0.8, C.steel, C.steel, { low: dim(C.steel, 0.85) });
    g.box(0.33, 0, -0.88, 0.92, 0.03, -0.72, C.dark, C.dark);
    g.at(chain(T(0.625, 0.48, -0.78), RZ(Math.PI / 2))).cyl(0.009, 0.009, -0.36, 0.36, 6, C.steel);
    g.at(chain(T(0.625, 0.48, -0.78), RZ(Math.PI / 2))).cyl(0.075, 0.075, -0.33, -0.29, 12, C.red);
    g.at(chain(T(0.625, 0.48, -0.78), RZ(Math.PI / 2))).cyl(0.075, 0.075, 0.29, 0.33, 12, C.red);
    // an orange kettlebell
    g.at(chain(T(-0.64, 0.068, 0.52), S(1, 0.92, 1))).ball(0.07, 10, 6, C.orange);
    var kb = T(-0.64, 0, 0.52);
    g.at(kb).box(-0.045, 0.1, -0.012, -0.028, 0.17, 0.012, C.orangeLow, C.orangeLow);
    g.at(kb).box(0.028, 0.1, -0.012, 0.045, 0.17, 0.012, C.orangeLow, C.orangeLow);
    g.at(kb).box(-0.045, 0.155, -0.012, 0.045, 0.172, 0.012, C.orangeLow, C.orangeLow);
    // a potted plant
    g.at(T(-0.78, 0, -0.05)).cyl(0.065, 0.08, 0, 0.12, 10, C.pot, C.pot, { low: dim(C.pot, 0.8) });
    g.at(T(-0.78, 0.17, -0.05)).ball(0.075, 8, 5, C.leaf);
    g.at(T(-0.74, 0.23, -0.02)).ball(0.05, 7, 4, C.leaf);
    parts.push(part(mk(g)));

    // Barman: a body, and two arms in two pieces each so the forearms can curl
    var b = new Geo();
    b.box(-0.077, 0, -0.035, -0.02, 0.032, 0.068, C.shoe, C.shoe);
    b.box(0.02, 0, -0.035, 0.077, 0.032, 0.068, C.shoe, C.shoe);
    b.at(T(-0.047, 0, 0)).cyl(0.025, 0.027, 0.03, 0.2, 8, C.skin);
    b.at(T(0.047, 0, 0)).cyl(0.025, 0.027, 0.03, 0.2, 8, C.skin);
    b.at().box(-0.09, 0.18, -0.052, 0.09, 0.28, 0.052, C.shorts, C.shorts);
    b.loft([[0.085, -0.05], [0.085, 0.05], [-0.085, 0.05], [-0.085, -0.05]], [[0.106, -0.058], [0.106, 0.058], [-0.106, 0.058], [-0.106, -0.058]], 0.27, 0.45, C.shirt, C.shirt);
    b.box(0.022, 0.38, 0.05, 0.046, 0.404, 0.064, C.white, C.white);
    b.at(T(0, 0.44, 0)).cyl(0.027, 0.027, 0, 0.06, 8, C.skin);
    b.at(T(0, 0.55, 0)).ball(0.072, 12, 8, C.skin);
    b.at(T(0, 0.556, -0.014)).ball(0.076, 12, 4, C.hair, { from: 0.3 });
    b.at(T(0, 0.55, -0.02)).ball(0.074, 12, 3, C.hair, { from: -0.6, to: 0.3 });
    b.at(T(0, 0.55, -0.004)).cyl(0.08, 0.08, 0.016, 0.034, 12, C.orange);
    b.at().box(-0.032, 0.536, 0.06, -0.016, 0.554, 0.078, C.hair, C.hair);
    b.box(0.016, 0.536, 0.06, 0.032, 0.554, 0.078, C.hair, C.hair);
    var body = part(mk(b));
    var up = new Geo(); up.cyl(0.023, 0.025, -0.14, 0, 8, C.skin); up.cyl(0.032, 0.034, -0.055, 0.005, 8, C.shirt);
    var fa = new Geo(); fa.cyl(0.02, 0.022, -0.12, 0, 8, C.skin); fa.at(T(0, -0.135, 0)).ball(0.025, 8, 5, C.skin);
    fa.at(chain(T(0, -0.135, 0.004), RZ(Math.PI / 2))).cyl(0.008, 0.008, -0.05, 0.05, 6, C.steel);
    fa.at(chain(T(0, -0.135, 0.004), RZ(Math.PI / 2))).cyl(0.03, 0.03, -0.06, -0.034, 9, C.dark);
    fa.at(chain(T(0, -0.135, 0.004), RZ(Math.PI / 2))).cyl(0.03, 0.03, 0.034, 0.06, 9, C.dark);
    var upM = mk(up), faM = mk(fa);
    var uL = part(upM), uR = part(upM), fL = part(faM), fR = part(faM);
    parts.push(body, uL, uR, fL, fR);

    // a little floor robot doing its rounds
    var r = new Geo();
    r.cyl(0.078, 0.078, 0.006, 0.02, 16, C.frame, C.frame);
    r.cyl(0.074, 0.07, 0.02, 0.05, 16, C.bot, C.bot, { low: C.botLow });
    r.at(T(0, 0.05, 0)).cyl(0.036, 0.032, 0, 0.012, 12, C.botLow, C.white);
    r.at(T(0.056, 0.038, 0)).ball(0.012, 6, 4, C.eye);
    var robot = part(mk(r));
    parts.push(robot);

    var root = chain(T(0, 0.022, 0.04), RY(-0.18));
    return {
      id: 'gym', parts: parts, floor: yb, ty: 0.1, rx: 1.42, ry: 1.02,
      dive: { eye: [0, 0.78, 0.95], at: [0, 0.3, 0.05] },
      update: function (t) {
        body.m = root;
        [[uL, fL, -1, 0], [uR, fR, 1, Math.PI]].forEach(function (A) {
          var c = (1 - Math.cos(t * 3 + A[3])) / 2;
          var mu = chain(root, T(A[2] * 0.12, 0.44, 0), RZ(A[2] * 0.08), RX(-0.1 - c * 0.18));
          A[0].m = mu;
          A[1].m = chain(mu, T(0, -0.14, 0), RX(-c * 2.3));
        });
        var u = t * 0.5, x = Math.sin(u) * 0.62, z = 0.66 + Math.sin(2 * u) * 0.12;
        var dx = Math.cos(u) * 0.62, dz = Math.cos(2 * u) * 0.24;
        robot.m = chain(T(x, 0, z), RY(Math.atan2(-dz, dx)));
      }
    };
  }

  function buildPage(mk, tex) {
    var C = {
      desk: hex('#efe2c8'), deskSide: hex('#d8c19a'), deskLow: hex('#b99f74'), pot: hex('#3a73c4'), leaf: hex('#5fae4c'), board: hex('#3b4148'), white: hex('#ffffff'),
      steel: hex('#b8bec4'), mug: hex('#f7f7f5'), coffee: hex('#6b4226'), red: hex('#c8372d'),
      pencil: hex('#f4c430'), wood: hex('#ecc896'), lead: hex('#2b2f35'), pink: hex('#e88a9a'), note: hex('#ffe066'), note2: hex('#ff9fb2')
    };
    var parts = [], g = new Geo(), yb = -0.3;
    g.box(-1, yb, -1, 1, 0, 1, C.desk, C.deskSide, { low: C.deskLow });
    // the clipboard leans back on a stand
    var lean = chain(T(0, 0, -0.08), RX(-0.24));
    g.at(lean).box(-0.44, 0, -0.024, 0.44, 1.14, 0, C.board, C.board);
    g.at(lean).box(-0.12, 1.04, 0.0, 0.12, 1.12, 0.03, C.steel, C.steel);
    g.at(chain(T(0, 0, -0.56), RX(0.5))).box(-0.03, 0, -0.012, 0.03, 0.62, 0.012, C.board, C.board);
    // a mug, a pencil and two sticky notes
    var mug = T(0.66, 0, 0.36);
    g.at(mug).cyl(0.085, 0.085, 0, 0.17, 16, C.mug, C.coffee, { low: dim(C.mug, 0.9) });
    g.at(mug).cyl(0.088, 0.088, 0.06, 0.1, 16, C.red, C.red);
    g.at(mug).box(0.08, 0.12, -0.012, 0.135, 0.14, 0.012, C.mug, C.mug);
    g.at(mug).box(0.115, 0.04, -0.012, 0.135, 0.14, 0.012, C.mug, C.mug);
    g.at(mug).box(0.08, 0.04, -0.012, 0.135, 0.06, 0.012, C.mug, C.mug);
    var pen = chain(T(-0.4, 0.02, 0.62), RY(0.35), RZ(-Math.PI / 2));
    g.at(pen).cyl(0.02, 0.02, -0.2, 0.2, 6, C.pencil, C.pencil, { a0: 0.5 });
    g.at(pen).cyl(0.02, 0.006, 0.2, 0.26, 6, C.wood, C.wood, { a0: 0.5 });
    g.at(pen).cyl(0.006, 0, 0.26, 0.28, 6, C.lead, C.lead, { a0: 0.5 });
    g.at(pen).cyl(0.021, 0.021, -0.235, -0.2, 8, C.steel);
    g.at(pen).cyl(0.02, 0.02, -0.27, -0.235, 8, C.pink);
    g.at(chain(T(-0.66, 0, 0.12), RY(0.25))).box(-0.13, 0, -0.13, 0.13, 0.012, 0.13, C.note, C.note);
    g.at(chain(T(-0.6, 0.012, 0.36), RY(-0.2))).box(-0.11, 0, -0.11, 0.11, 0.012, 0.11, C.note2, C.note2);
    g.at(T(0.7, 0, -0.62)).cyl(0.07, 0.085, 0, 0.12, 10, C.pot, C.pot, { low: dim(C.pot, 0.8) });
    g.at(T(0.7, 0.16, -0.62)).ball(0.07, 8, 5, C.leaf);
    g.at(T(0.66, 0.22, -0.6)).ball(0.05, 7, 4, C.leaf);
    parts.push(part(mk(g)));
    // the paper, with the plain page drawn on its front
    var p = new Geo().at(lean);
    p.box(-0.39, 0.05, 0, 0.39, 1.08, 0.006, C.white, C.white, { front: C.white, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
    parts.push(part(mk(p), { tex: tex }));
    var mid = xf(lean, [0, 0.82, 0.006]), nrm = norm(sub(xf(lean, [0, 0.82, 1]), xf(lean, [0, 0.82, 0])));
    return {
      id: 'page', parts: parts, floor: yb, ty: 0.28, rx: 1.4, ry: 1.12,
      dive: { eye: add(mid, scl(nrm, 0.46)), at: mid },
      update: function () { }
    };
  }

  // The plain page, drawn small for the paper's front.
  function drawPage(c) {
    var x = c.getContext('2d'), W = c.width, H = c.height;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    var rr = function (px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); };
    x.fillStyle = '#5d6673'; x.font = '500 17px "IBM Plex Mono", monospace'; x.fillText('SOFTWARE ENGINEER \u00b7 ROBOTICS', 40, 70);
    x.fillStyle = '#1d2127'; x.font = '800 60px Archivo, "Arial Black", sans-serif'; x.fillText('Vijay Barman', 37, 134);
    x.font = '500 24px "IBM Plex Sans", Arial, sans-serif'; x.fillText('I build whole products for robots', 40, 184); x.fillText('that work in the real world.', 40, 216);
    x.fillStyle = '#d5dbe1';
    [420, 404, 430, 260].forEach(function (w, i) { rr(40, 246 + i * 22, w, 10, 5); x.fill(); });
    rr(40, 352, 150, 48, 10); x.fillStyle = '#c8372d'; x.fill();
    x.fillStyle = '#fff'; x.font = '600 21px "IBM Plex Sans", Arial, sans-serif'; x.fillText('LinkedIn', 74, 384);
    rr(206, 352, 130, 48, 10); x.lineWidth = 2.5; x.strokeStyle = '#1d2127'; x.stroke();
    x.fillStyle = '#1d2127'; x.fillText('GitHub', 236, 384);
    x.font = '800 31px Archivo, "Arial Black", sans-serif'; x.fillText('Selected work', 40, 462);
    for (var i = 0; i < 4; i++) {
      var cx = 40 + (i % 2) * 222, cy = 486 + Math.floor(i / 2) * 104;
      rr(cx, cy, 206, 92, 10); x.fillStyle = '#f1f3f5'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#d5dbe1'; x.stroke();
      x.fillStyle = '#1d2127'; rr(cx + 16, cy + 18, 120, 12, 6); x.fill();
      x.fillStyle = '#c7ccd1'; rr(cx + 16, cy + 44, 170, 8, 4); x.fill(); rr(cx + 16, cy + 62, 130, 8, 4); x.fill();
    }
  }

  /* ----------------------------------------------------------- the picker */
  window.UptimePicker3D = function (opt) {
    var canvas = document.createElement('canvas');
    canvas.id = 'p3d'; canvas.setAttribute('aria-hidden', 'true');
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    opt.host.appendChild(canvas);

    function compile(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(vs, fsSrc) {
      var p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return { p: p, u: u };
    }
    var P, PI, PD;
    try { var vs = compile(gl.VERTEX_SHADER, VS); P = program(vs, FS); PI = program(vs, FS_INK); PD = program(vs, FS_DEPTH); }
    catch (e) { canvas.remove(); return null; }

    // Upload a Geo: positions, smoothed normals (for the ink), colours and texture spots.
    function mk(g) {
      var n = g.p.length / 3, Pp = g.p, acc = {}, keys = new Array(n), i, k;
      for (i = 0; i < n; i += 3) {
        var a = [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]], b = [Pp[i * 3 + 3], Pp[i * 3 + 4], Pp[i * 3 + 5]], c = [Pp[i * 3 + 6], Pp[i * 3 + 7], Pp[i * 3 + 8]];
        var fn = cross(sub(b, a), sub(c, a));
        for (k = 0; k < 3; k++) {
          var j = i + k, key = Math.round(Pp[j * 3] * 2000) + ',' + Math.round(Pp[j * 3 + 1] * 2000) + ',' + Math.round(Pp[j * 3 + 2] * 2000);
          keys[j] = key; var s = acc[key] || (acc[key] = [0, 0, 0]); s[0] += fn[0]; s[1] += fn[1]; s[2] += fn[2];
        }
      }
      var d = new Float32Array(n * 11);
      for (i = 0; i < n; i++) {
        var nn = norm(acc[keys[i]]), o = i * 11;
        d[o] = Pp[i * 3]; d[o + 1] = Pp[i * 3 + 1]; d[o + 2] = Pp[i * 3 + 2];
        d[o + 3] = nn[0]; d[o + 4] = nn[1]; d[o + 5] = nn[2];
        d[o + 6] = g.c[i * 3]; d[o + 7] = g.c[i * 3 + 1]; d[o + 8] = g.c[i * 3 + 2];
        d[o + 9] = g.u[i * 2]; d[o + 10] = g.u[i * 2 + 1];
      }
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9]].forEach(function (A) { gl.enableVertexAttribArray(A[0]); gl.vertexAttribPointer(A[0], A[1], gl.FLOAT, false, 44, A[2] * 4); });
      gl.bindVertexArray(null);
      return { vao: vao, count: n };
    }

    // the paper's texture: drawn now, and again once the page fonts have arrived
    var pageCv = document.createElement('canvas'); pageCv.width = 512; pageCv.height = 704;
    var pageTex = gl.createTexture();
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    function uploadPage() {
      drawPage(pageCv);
      gl.bindTexture(gl.TEXTURE_2D, pageTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pageCv);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    uploadPage();
    if (document.fonts && document.fonts.load) Promise.all(['800 60px Archivo', '500 24px "IBM Plex Sans"', '500 17px "IBM Plex Mono"'].map(function (f) { return document.fonts.load(f); })).then(uploadPage, function () { });

    var scenes = { sea: buildSea(mk), gym: buildGym(mk), page: buildPage(mk, pageTex) };
    Object.keys(scenes).forEach(function (k) { var s = scenes[k]; s.t = Math.random() * 10; s.yaw = 0; s.tilt = 0; s.lift = 0; s.ph = Math.random() * TAU; });

    // a table under each diorama that only shows shadows
    var gq = new Geo(); gq.quad([-2.4, 0, 2.4], [2.4, 0, 2.4], [2.4, 0, -2.4], [-2.4, 0, -2.4], [0, 0, 0]);
    var groundMesh = mk(gq);

    // shadow map: depth seen from the light, compared in hardware (with smoothing)
    var SM = 1024, shTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    var shFb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    var LD = norm([-0.5, 1, 0.62]);
    var LV = lookAt(scl(LD, 5), [0, 0, 0], [0, 1, 0]), LP = ortho(-2.1, 2.1, -2.1, 2.1, 0.5, 10), LVP = mul(LP, LV);

    var running = false, raf = 0, last = 0, dive = null, dead = false, shown = false;
    var ptr = { x: -1, y: -1, on: false }, tiltDev = null, tilt0 = null;
    var cw = 0, chh = 0, scale = 1, frames = [], fails = 0;
    addEventListener('pointermove', function (e) { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = e.pointerType === 'mouse'; }, { passive: true });
    document.addEventListener('pointerleave', function () { ptr.on = false; });
    addEventListener('deviceorientation', function (e) {
      if (e.gamma == null) return;
      if (!tilt0) tilt0 = [e.gamma, e.beta];
      tiltDev = [clamp((e.gamma - tilt0[0]) / 25, -1, 1), clamp((e.beta - tilt0[1]) / 25, -1, 1)];
    });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); die(); });

    function endDive() {
      var g = opt.gate(); if (g) g.classList.remove('diving');
      [].forEach.call(document.querySelectorAll('.mode.picked'), function (b) { b.classList.remove('picked'); });
      dive = null;
    }
    function die() {
      if (dead) return;
      var cut = dive;
      dead = true; stop(); canvas.remove();
      if (cut) endDive();
      if (opt.fail) opt.fail();
      if (cut && !cut.fired) cut.done();   // the graphics died mid dive: still open what was picked
    }
    function slots() { return opt.slots(); }
    function rectOf(el) {
      var r = el.getBoundingClientRect(), bl = el.clientLeft, bt = el.clientTop;
      return { x: r.left + bl, y: r.top + bt, w: el.clientWidth, h: el.clientHeight };
    }
    function sizeCanvas() {
      var px = opt.style() === 'pixel', dpr = Math.min(window.devicePixelRatio || 1, 2);
      scale = px ? 1 / 3 : dpr;
      var w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale));
      if (w !== cw || h !== chh) { canvas.width = cw = w; canvas.height = chh = h; }
    }

    function drawParts(s, M, prog, ink) {
      var u = prog.u;
      s.parts.forEach(function (pt) {
        if (ink && !pt.ink) return;
        if (u.uWave) gl.uniform1f(u.uWave, pt.wave ? 1 : 0);
        if (u.uUseTex) {
          gl.uniform1f(u.uUseTex, pt.tex ? 1 : 0);
          if (pt.tex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pt.tex); }
        }
        gl.bindVertexArray(pt.mesh.vao);
        (pt.ms || [pt.m]).forEach(function (m) {
          gl.uniformMatrix4fv(u.uM, false, mul(M, m));
          gl.drawArrays(gl.TRIANGLES, 0, pt.mesh.count);
        });
      });
    }

    // Shift and scale the picture so a camera made for one rectangle draws there on the full screen.
    function lens(vr) {
      var m = m4();
      m[0] = vr.w / innerWidth; m[5] = vr.h / innerHeight;
      m[12] = (vr.x + vr.w / 2) / innerWidth * 2 - 1; m[13] = 1 - (vr.y + vr.h / 2) / innerHeight * 2;
      return m;
    }
    // Draw one diorama into one rectangle of the screen (CSS pixels). With vr, draw on the whole
    // screen as if into vr, so nothing is cut off while it grows (the dive).
    function render(s, r, cam, vr) {
      var st = opt.style(), M = s.M;
      var x = Math.round(r.x * scale), y = Math.round((innerHeight - r.y - r.h) * scale), w = Math.round(r.w * scale), h = Math.round(r.h * scale);
      if (w < 2 || h < 2 || x > cw || y > chh || x + w < 0 || y + h < 0) return;
      // 1. depth from the light
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFb);
      gl.viewport(0, 0, SM, SM); gl.disable(gl.SCISSOR_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(PD.p);
      gl.uniformMatrix4fv(PD.u.uV, false, LV); gl.uniformMatrix4fv(PD.u.uP, false, LP); gl.uniformMatrix4fv(PD.u.uL, false, LVP);
      gl.uniform1f(PD.u.uT, s.t); gl.uniform1f(PD.u.uInk, 0);
      gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3);
      drawParts(s, M, PD, false);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 2. colour, into this rectangle only
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, w, h);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.max(0, x), Math.max(0, y), Math.max(0, Math.min(cw, x + w) - Math.max(0, x)), Math.max(0, Math.min(chh, y + h) - Math.max(0, y)));
      gl.clear(gl.DEPTH_BUFFER_BIT);
      var aw = vr ? vr.w * scale : w, ah = vr ? vr.h * scale : h;
      var V = lookAt(cam.eye, cam.at, [0, 1, 0]), Pm = persp(cam.fov, aw / ah, 0.05, 30);
      if (vr) Pm = mul(lens(vr), Pm);
      gl.useProgram(P.p);
      var u = P.u;
      gl.uniformMatrix4fv(u.uV, false, V); gl.uniformMatrix4fv(u.uP, false, Pm); gl.uniformMatrix4fv(u.uL, false, LVP);
      gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uInk, 0); gl.uniform3fv(u.uLd, LD);
      gl.uniform1f(u.uTone, st === 'anime' ? 1 : 0);
      gl.uniform1f(u.uDot, st === 'anime' ? 5 * scale : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u.uSh, 0); gl.uniform1i(u.uTex, 1);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      // the table: shadows only, blended over the card
      gl.uniform1f(u.uGround, 1); gl.uniform1f(u.uWave, 0); gl.uniform1f(u.uUseTex, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniformMatrix4fv(u.uM, false, T(0, s.floor - 0.002, 0));
      gl.bindVertexArray(groundMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, groundMesh.count);
      gl.disable(gl.BLEND); gl.depthMask(true);
      gl.uniform1f(u.uGround, 0);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      drawParts(s, M, P, false);
      // 3. ink: back faces, pushed out
      gl.useProgram(PI.p);
      gl.uniformMatrix4fv(PI.u.uV, false, V); gl.uniformMatrix4fv(PI.u.uP, false, Pm); gl.uniformMatrix4fv(PI.u.uL, false, LVP);
      gl.uniform1f(PI.u.uT, s.t); gl.uniform1f(PI.u.uInk, 1);
      var px = st === 'pixel' ? 1 : (st === 'anime' ? 2.4 : 1.5) * scale;
      gl.uniform2f(PI.u.uPx, px * 2 / aw, px * 2 / ah);
      gl.uniform3fv(PI.u.uInkC, hex(st === 'anime' ? '#141016' : OLC));
      gl.cullFace(gl.FRONT);
      drawParts(s, M, PI, true);
      gl.cullFace(gl.BACK);
      gl.bindVertexArray(null);
    }

    // where the orbit camera sits so the diorama fills its frame
    function orbit(s, asp) {
      var fov = 0.56, tv = Math.tan(fov / 2), th = tv * asp, pitch = 0.5;
      var d = Math.max(s.ry / tv, s.rx / th) * (asp < 1.2 ? 1.04 : 1.24);   // square frames on phones can be filled closer
      return { fov: fov, at: [0, s.ty, 0], eye: [0, s.ty + Math.sin(pitch) * d, Math.cos(pitch) * d] };
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      // a slow device gets the flat pictures back, unless the page asked to keep 3D
      if (last && !opt.force && !dive) {
        frames.push(now - last);
        if (frames.length === 90) { frames.sort(function (a, b) { return a - b; }); if (frames[45] > 70) { die(); return; } }
      }
      last = now;
      if (!dive && !opt.open()) { hide(); return; }
      sizeCanvas();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, cw, chh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var list = slots(), act = document.activeElement;
      list.forEach(function (el) {
        var s = scenes[el.getAttribute('data-mode-pic')];
        if (!s || (dive && dive.s !== s)) return;
        var r = rectOf(el), btn = el.closest('.mode');
        var br = btn ? btn.getBoundingClientRect() : r;
        var hov = ptr.on && ptr.x >= br.left && ptr.x <= br.right && ptr.y >= br.top && ptr.y <= br.bottom;
        var hot = hov || act === btn || (dive && dive.s === s);
        s.t += dt * (hot ? 1.8 : 1);
        s.update(s.t);
        var cam;
        if (dive) {
          var k = clamp((now - dive.t0) / 1150, 0, 1), e = ease(k);
          var full = { x: 0, y: 0, w: innerWidth, h: innerHeight }, er = ease(clamp(k * 1.25, 0, 1));
          var vr = { x: dive.r0.x * (1 - er), y: dive.r0.y * (1 - er), w: dive.r0.w + (full.w - dive.r0.w) * er, h: dive.r0.h + (full.h - dive.r0.h) * er };
          cam = { fov: dive.cam.fov, eye: mix(dive.cam.eye, dive.eye, e), at: mix(dive.cam.at, dive.at, e) };
          render(s, full, cam, vr);
          if (k >= 1 && !dive.fired) { dive.fired = now; canvas.classList.remove('on'); dive.done(); }
          if (dive.fired && now - dive.fired > 420) { endDive(); hide(); }
          return;
        }
        // idle sway, a lean toward the pointer (or the phone's tilt), and a lift when chosen
        var cx = r.x + r.w / 2, cy = r.y + r.h / 2, ty = Math.sin(s.t * 0.35 + s.ph) * 0.26, tx = 0;
        if (ptr.on) { ty += clamp((ptr.x - cx) / (innerWidth * 0.5), -1, 1) * 0.32; tx = clamp((ptr.y - cy) / (innerHeight * 0.5), -1, 1) * 0.1; }
        else if (tiltDev) { ty += tiltDev[0] * 0.35; tx = tiltDev[1] * 0.1; }
        var kk = 1 - Math.exp(-dt * 5);
        s.yaw += (ty - s.yaw) * kk; s.tilt += (tx - s.tilt) * kk; s.lift += ((hot ? 1 : 0) - s.lift) * (1 - Math.exp(-dt * 8));
        s.M = chain(T(0, s.lift * 0.07, 0), RY(s.yaw), RX(s.tilt), S(1 + s.lift * 0.035));
        cam = orbit(s, r.w / r.h);
        s.cam = cam;
        render(s, r, cam, null);
      });
      if (!running) return;
      if (!shown) { shown = true; canvas.classList.add('on'); if (opt.ready) opt.ready(); }
      raf = requestAnimationFrame(frame);
    }

    function show() {
      if (dead) return;
      if (!running) { running = true; last = 0; frames = []; raf = requestAnimationFrame(frame); }
      if (shown) canvas.classList.add('on');
    }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function hide() { stop(); shown = false; canvas.classList.remove('on'); }
    // Pick a mode: the frame grows to fill the screen while the camera dives into the diorama.
    function startDive(id, done) {
      if (dead || !running || dive || !shown) return false;
      var s = scenes[id], el = slots().filter(function (e) { return e.getAttribute('data-mode-pic') === id; })[0];
      if (!s || !el || !s.cam || !s.M) return false;
      dive = { s: s, t0: performance.now(), done: done, r0: rectOf(el), cam: s.cam, eye: xf(s.M, s.dive.eye), at: xf(s.M, s.dive.at), fired: 0 };
      var g = opt.gate(); if (g) g.classList.add('diving');
      var b = el.closest('.mode'); if (b) b.classList.add('picked');
      return true;
    }
    return { show: show, hide: hide, dive: startDive };
  };
})();
