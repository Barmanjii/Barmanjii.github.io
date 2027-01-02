/* The voyage. A small canvas game: sail The Uptime around a sea where every island is one part of the portfolio.
   Content lives in the HTML log (index.html); this file only draws the sea and opens panels from it. No libraries. */
(function () {
  'use strict';
  var doc = document, html = doc.documentElement;

  // Copy buttons work in both views, including inside an island panel.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.copy');
    if (!b) return;
    var label = b.querySelector('span') || b, text = b.getAttribute('data-copy');
    var done = function () { label.textContent = 'Copied'; setTimeout(function () { label.textContent = 'Copy email'; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { label.textContent = text; });
    else label.textContent = text;
  });

  if (!html.classList.contains('sea')) return;

  /* ------------------------------------------------------------------ world */
  var WORLD = { w: 4000, h: 2800 };
  var OCEAN = 520;          // open water past the edge of the chart, before the sea ends
  var SQ = 0.74;            // islands are squashed vertically for a three quarter view
  var OL = '#2b2117';       // outline ink
  var LWK = 1;              // outline weight; thicker in pixel mode so lines survive the small buffer, and in anime for ink
  var TOUR = ['home', 'two-regions', 'offline', 'gateway', 'licenses', 'discovery', 'backend', 'shipyard', 'skills', 'life', 'ai', 'contact'];
  // back: how far the scenery rises above the far shore on screen, so the ship can't slip behind it.
  var SEA_PLACES = {
    'home':        { x: 1350, y: 1350, r: 175, h: 16, seed: 3,  tall: 140, back: 44 },
    'two-regions': { x: 1950, y: 780,  r: 165, h: 18, seed: 8,  tall: 150, back: 41 },
    'offline':     { x: 2750, y: 560,  r: 155, h: 14, seed: 21, tall: 105, back: 40 },
    'gateway':     { x: 3420, y: 950,  r: 118, h: 26, seed: 5,  tall: 165, back: 89, rock: true },
    'licenses':    { x: 3480, y: 1690, r: 138, h: 20, seed: 13, tall: 115, back: 33 },
    'discovery':   { x: 2850, y: 2200, r: 128, h: 8,  seed: 34, tall: 115, back: 46, grass: 0.66 },
    'backend':     { x: 2280, y: 1560, r: 165, h: 16, seed: 17, tall: 150, back: 75 },
    'shipyard':    { x: 1640, y: 2160, r: 148, h: 12, seed: 29, tall: 140, back: 39 },
    'skills':      { x: 900,  y: 2250, r: 138, h: 18, seed: 41, tall: 100, back: 34 },
    'life':        { x: 620,  y: 1560, r: 158, h: 10, seed: 55, tall: 165, back: 55, grass: 0.7 },
    'ai':          { x: 900,  y: 760,  r: 138, h: 16, seed: 61, tall: 115, back: 45 },
    'contact':     { x: 380,  y: 340,  r: 100, h: 6,  seed: 77, tall: 85, back: 34,  grass: 0.58 }
  };

  var q = new URLSearchParams(location.search);
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = matchMedia('(pointer: coarse)').matches;

  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(x, y, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }

  function makeShape(seed, r) {
    var R = rng(seed), hs = [], i;
    for (i = 2; i <= 6; i++) hs.push({ k: i, a: (0.05 + R() * 0.07) / Math.sqrt(i - 1), p: R() * 6.2832 });
    var f = function (th) { var s = 1; for (var j = 0; j < hs.length; j++) s += hs[j].a * Math.sin(hs[j].k * th + hs[j].p); return r * s; };
    var pts = [], N = 84;
    for (i = 0; i < N; i++) { var th = i / N * 6.2832, rr = f(th); pts.push([Math.cos(th) * rr, Math.sin(th) * rr * SQ]); }
    return { f: f, pts: pts };
  }
  function trace(ctx, pts, s, ox, oy) {
    var n = pts.length, a = pts[n - 1], b = pts[0];
    ctx.moveTo((a[0] + b[0]) / 2 * s + ox, (a[1] + b[1]) / 2 * s + oy);
    for (var i = 0; i < n; i++) {
      var p = pts[i], nx = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p[0] * s + ox, p[1] * s + oy, (p[0] + nx[0]) / 2 * s + ox, (p[1] + nx[1]) / 2 * s + oy);
    }
    ctx.closePath();
  }
  function svgPath(pts, s, ox, oy) {
    var n = pts.length, a = pts[n - 1], b = pts[0], f = function (v) { return Math.round(v); };
    var d = 'M' + f((a[0] + b[0]) / 2 * s + ox) + ' ' + f((a[1] + b[1]) / 2 * s + oy);
    for (var i = 0; i < n; i++) {
      var p = pts[i], nx = pts[(i + 1) % n];
      d += 'Q' + f(p[0] * s + ox) + ' ' + f(p[1] * s + oy) + ' ' + f((p[0] + nx[0]) / 2 * s + ox) + ' ' + f((p[1] + nx[1]) / 2 * s + oy);
    }
    return d + 'Z';
  }

  // The places of the current world: islands at sea, stations in the gym. Rebuilt when the world changes.
  var G = null, ISLES = [], byId = {};
  function buildPlaces() {
    ISLES = TOUR.map(function (id) {
      var sec = doc.getElementById(id), p = G.places[id], o = {};
      for (var k in p) o[k] = p[k];
      o.id = id; o.sec = sec; o.kicker = sec.getAttribute('data-' + G.id + '-kicker') || sec.getAttribute('data-kicker');
      o.name = (G.names && G.names[id]) || sec.getAttribute('data-name');
      o.shape = G.shape ? G.shape(p) : makeShape(p.seed, p.r);
      o.g = p.grass || (p.rock ? 0.86 : 0.9);
      return o;
    });
    byId = Object.create(null);   // ids come from the address bar, so names like 'constructor' must not match
    ISLES.forEach(function (is) { byId[is.id] = is; });
  }

  // Small rocks to give the open water some texture. Seeded, kept clear of islands and the start.
  var ROCKS = [];
  (function () {
    var R = rng(909), tries = 0;
    while (ROCKS.length < 18 && tries++ < 600) {
      var x = 160 + R() * (WORLD.w - 320), y = 160 + R() * (WORLD.h - 320), ok = true;
      for (var id in SEA_PLACES) { var P = SEA_PLACES[id]; if (Math.hypot(x - P.x, (y - P.y) / SQ) < P.r * 1.9 + 120) { ok = false; break; } }
      for (var j = 0; j < ROCKS.length && ok; j++) if (Math.hypot(x - ROCKS[j].x, y - ROCKS[j].y) < 260) ok = false;
      if (x > 3450 && y > 2350) ok = false; // the serpent's corner
      if (ok) ROCKS.push({ x: x, y: y, s: 0.7 + R() * 0.7, seed: (R() * 1e6) | 0 });
    }
  })();
  var SERPENT = { x: 3700, y: 2560 };
  // A few more out in the open ocean, off the chart.
  (function () {
    var R = rng(515), tries = 0, n = 0, m = OCEAN - 160;
    while (n < 14 && tries++ < 600) {
      var x = -m + R() * (WORLD.w + 2 * m), y = -m + R() * (WORLD.h + 2 * m);
      if (x > -60 && x < WORLD.w + 60 && y > -60 && y < WORLD.h + 60) continue;
      if (ROCKS.some(function (r) { return Math.hypot(x - r.x, y - r.y) < 420; })) continue;
      ROCKS.push({ x: x, y: y, s: 0.8 + R() * 0.8, seed: (R() * 1e6) | 0 }); n++;
    }
  })();

  /* ------------------------------------------------------------- painting kit */
  function fs(ctx, fill, w) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (w !== 0) { ctx.lineWidth = (w || 2) * LWK; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  }
  function rect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  // Circles merged under one outline: stroke all, then fill all.
  function puffs(ctx, list, fill, w, line) {
    var i;
    ctx.lineWidth = (w || 2) * 2 * LWK; ctx.strokeStyle = line || OL;
    for (i = 0; i < list.length; i++) { ctx.beginPath(); ctx.arc(list[i][0], list[i][1], list[i][2], 0, 6.2832); ctx.stroke(); }
    ctx.fillStyle = fill;
    for (i = 0; i < list.length; i++) { ctx.beginPath(); ctx.arc(list[i][0], list[i][1], list[i][2], 0, 6.2832); ctx.fill(); }
  }
  function leaf(ctx, x, y, a, L, col) {
    var ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.55 + L * 0.35;
    var mx = (x + ex) / 2, my = (y + ey) / 2 - L * 0.28, nx = -(ey - y) * 0.16, ny = (ex - x) * 0.16;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx + nx, my + ny, ex, ey);
    ctx.quadraticCurveTo(mx - nx, my - ny, x, y);
    fs(ctx, col, 1.5);
  }
  function palm(ctx, x, y, s, lean) {
    s = s || 1; lean = lean == null ? 8 : lean;
    var tx = x + lean * s, ty = y - 56 * s, cx = x + lean * 0.2 * s, cy = y - 30 * s;
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, y); ctx.quadraticCurveTo(cx - 3 * s, cy, tx - 2.5 * s, ty);
    ctx.lineTo(tx + 2.5 * s, ty); ctx.quadraticCurveTo(cx + 3 * s, cy, x + 4 * s, y); ctx.closePath();
    fs(ctx, '#b07a43', 1.8);
    ctx.strokeStyle = 'rgba(43,33,23,.35)'; ctx.lineWidth = 1.1;
    for (var k = 1; k < 6; k++) {
      var t = k / 6, bx = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * cx + t * t * tx, by = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * cy + t * t * ty;
      ctx.beginPath(); ctx.moveTo(bx - 3.2 * s, by); ctx.lineTo(bx + 3.2 * s, by + 1); ctx.stroke();
    }
    var A = [-2.95, -2.35, -1.85, -1.3, -0.75, -0.2];
    for (var i = 0; i < A.length; i++) leaf(ctx, tx, ty, A[i], 30 * s, i % 2 ? '#3f9e48' : '#55b84f');
    ctx.beginPath(); ctx.arc(tx - 3 * s, ty + 4 * s, 3.2 * s, 0, 6.2832); fs(ctx, '#7a4a22', 1.2);
    ctx.beginPath(); ctx.arc(tx + 3 * s, ty + 5 * s, 3.2 * s, 0, 6.2832); fs(ctx, '#7a4a22', 1.2);
  }
  function bush(ctx, x, y, s) {
    s = s || 1;
    puffs(ctx, [[x - 7 * s, y, 8 * s], [x + 6 * s, y - 1 * s, 9 * s], [x, y - 7 * s, 9 * s]], '#5aa947', 1.8);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(x - 2 * s, y - 10 * s, 3.5 * s, 0, 6.2832); ctx.fill();
  }
  function house(ctx, x, y, w, h, roof, wall) {
    rect(ctx, x - w / 2, y - h, w, h); fs(ctx, wall || '#fff4dc', 2);
    ctx.beginPath(); ctx.moveTo(x - w / 2 - 5, y - h + 2); ctx.lineTo(x, y - h - w * 0.55); ctx.lineTo(x + w / 2 + 5, y - h + 2); ctx.closePath(); fs(ctx, roof, 2);
    rect(ctx, x - 4, y - 12, 8, 12, 2); fs(ctx, '#7a4b28', 1.4);
    rect(ctx, x + w / 4 - 3, y - h + 7, 7, 7, 1); fs(ctx, '#86d8f2', 1.4);
    rect(ctx, x - w / 4 - 4, y - h + 7, 7, 7, 1); fs(ctx, '#86d8f2', 1.4);
  }
  function mountain(ctx, x, y, w, h, base, snow) {
    var body = function () {
      ctx.beginPath(); ctx.moveTo(x - w / 2, y);
      ctx.quadraticCurveTo(x - w * 0.22, y - h * 0.72, x - w * 0.06, y - h);
      ctx.quadraticCurveTo(x, y - h * 1.05, x + w * 0.06, y - h);
      ctx.quadraticCurveTo(x + w * 0.26, y - h * 0.66, x + w / 2, y); ctx.closePath();
    };
    body(); fs(ctx, base, 0);
    ctx.save(); body(); ctx.clip();
    ctx.beginPath(); ctx.moveTo(x + w * 0.04, y - h * 1.1); ctx.quadraticCurveTo(x + w * 0.1, y - h * 0.45, x + w * 0.16, y + 4); ctx.lineTo(x + w, y + 4); ctx.lineTo(x + w, y - h * 1.1); ctx.closePath();
    ctx.fillStyle = 'rgba(30,60,40,.2)'; ctx.fill();
    if (snow) {
      ctx.beginPath(); ctx.moveTo(x - w * 0.4, y - h * 0.62);
      var zz = [[-0.2, 0.72], [-0.12, 0.64], [-0.03, 0.76], [0.07, 0.66], [0.16, 0.74], [0.4, 0.6]];
      for (var i = 0; i < zz.length; i++) ctx.lineTo(x + w * zz[i][0], y - h * zz[i][1]);
      ctx.lineTo(x + w * 0.4, y - h * 1.2); ctx.lineTo(x - w * 0.4, y - h * 1.2); ctx.closePath();
      ctx.fillStyle = '#fbfdff'; ctx.fill();
      ctx.strokeStyle = 'rgba(80,120,160,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
    body(); fs(ctx, null, 2.2);
  }
  function crenels(ctx, x0, x1, y, step, fill) {
    for (var x = x0; x < x1 - 2; x += step * 2) { rect(ctx, x, y - 8, step, 8); fs(ctx, fill, 1.8); }
  }
  function robot(ctx, x, y, s, lit) {
    s = s || 1;
    rect(ctx, x - 7 * s, y - 11 * s, 14 * s, 10 * s, 3 * s); fs(ctx, '#f4f6f7', 1.5);
    rect(ctx, x - 4 * s, y - 9 * s, 8 * s, 4 * s, 2 * s); fs(ctx, lit ? '#4fe0ff' : '#2d3b45', 1.1);
    ctx.beginPath(); ctx.arc(x - 4 * s, y - 1 * s, 2.2 * s, 0, 6.2832); fs(ctx, '#3a3a3a', 1);
    ctx.beginPath(); ctx.arc(x + 4 * s, y - 1 * s, 2.2 * s, 0, 6.2832); fs(ctx, '#3a3a3a', 1);
  }
  function crate(ctx, x, y, w, h, label) {
    rect(ctx, x - w / 2, y - h, w, h, 2); fs(ctx, '#d9a35f', 1.8);
    ctx.strokeStyle = 'rgba(43,33,23,.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, y - h + 3); ctx.lineTo(x + w / 2 - 3, y - 3); ctx.stroke();
    if (label) {
      rect(ctx, x - w / 2 + 3, y - h / 2 - 6, w - 6, 11, 2); fs(ctx, '#fff3d6', 1);
      ctx.fillStyle = OL; ctx.font = '700 8px Archivo, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y - h / 2 - 0.5);
    }
  }
  function chest(ctx, x, y, open) {
    rect(ctx, x - 16, y - 16, 32, 16, 2); fs(ctx, '#9a5a2a', 1.8);
    rect(ctx, x - 16, y - 12, 32, 3); fs(ctx, '#e0a326', 1.1);
    if (open) {
      ctx.beginPath(); ctx.ellipse(x, y - 16, 14, 6, 0, Math.PI, 0); fs(ctx, '#ffd54a', 1.5);
      ctx.beginPath(); ctx.moveTo(x - 16, y - 16); ctx.lineTo(x - 13, y - 32); ctx.lineTo(x + 13, y - 32); ctx.lineTo(x + 16, y - 16); ctx.closePath(); fs(ctx, '#7f4a22', 1.8);
    } else {
      ctx.beginPath(); ctx.moveTo(x - 16, y - 16); ctx.quadraticCurveTo(x, y - 30, x + 16, y - 16); ctx.closePath(); fs(ctx, '#7f4a22', 1.8);
    }
    rect(ctx, x - 3, y - 15, 6, 6, 1); fs(ctx, '#e0a326', 1.1);
  }
  function label(ctx, text, x, y, size, color) {
    ctx.fillStyle = color || OL; ctx.font = '700 ' + size + 'px Archivo, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
  }
  function flag(ctx, x, y, w, h, t, col, emblem) {
    // pole
    ctx.beginPath(); ctx.moveTo(x, y + h + 20); ctx.lineTo(x, y - 3); fs(ctx, null, 2.4);
    ctx.beginPath();
    var n = 8, i, pts = [];
    for (i = 0; i <= n; i++) { var u = i / n; pts.push([x + u * w, y + Math.sin(t * 5 - u * 4) * 2.6 * u]); }
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i <= n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    for (i = n; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + h);
    ctx.closePath(); fs(ctx, col, 1.5);
    if (emblem && rogerCv) ctx.drawImage(rogerCv, x + w * 0.5 - h * 0.45, y + 0.1 * h + Math.sin(t * 5 - 2) * 1.3, h * 0.9, h * 0.9);
  }
  function cloud(ctx, x, y, s, dark, alpha) {
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    var list = [[x - 22 * s, y, 13 * s], [x - 6 * s, y - 9 * s, 16 * s], [x + 13 * s, y - 4 * s, 14 * s], [x + 26 * s, y + 2 * s, 10 * s], [x + 2 * s, y + 4 * s, 13 * s]];
    puffs(ctx, list, dark ? '#5d6673' : '#ffffff', 1.2, dark ? 'rgba(30,30,40,.6)' : 'rgba(70,120,160,.35)');
    ctx.fillStyle = dark ? 'rgba(20,24,30,.35)' : 'rgba(150,190,220,.35)';
    ctx.beginPath(); ctx.ellipse(x + 2 * s, y + 8 * s, 30 * s, 6 * s, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  // The flag emblem, rasterised once so every sail and flag can stamp it cheaply.
  var rogerImg = new Image(), rogerCv = null;
  rogerImg.onload = function () {
    var cv = doc.createElement('canvas'); cv.width = cv.height = 128;
    cv.getContext('2d', { willReadFrequently: true }).drawImage(rogerImg, 0, 0, 128, 128);
    rogerCv = cv;
    if (typeof drawPreviews === 'function') drawPreviews();
  };
  (function () {
    var sym = doc.getElementById('roger');
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + sym.innerHTML + '</svg>';
    rogerImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  })();

  /* ------------------------------------------------- landmarks, one per island */
  // Coordinates are relative to the centre of the island's raised top. Things are drawn back to front.
  function sortDraw(list) { list.sort(function (a, b) { return a[0] - b[0]; }); list.forEach(function (d) { d[1](); }); }

  var LAND = {
    'home': {
      onBeach: function (ctx, is) {
        // pier out into the water, drawn before the cliff so it tucks under the island
        var x = 34, y0 = is.r * 0.62, y1 = is.r * 1.22;
        rect(ctx, x - 13, y0, 26, y1 - y0, 2); fs(ctx, '#b98552', 2);
        ctx.strokeStyle = 'rgba(43,33,23,.4)'; ctx.lineWidth = 1.2;
        for (var y = y0 + 8; y < y1; y += 9) { ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.stroke(); }
        [[x - 15, y1 - 6], [x + 15, y1 - 6], [x - 15, y1 - 40], [x + 15, y1 - 40]].forEach(function (p) { rect(ctx, p[0] - 3, p[1] - 4, 6, 14, 2); fs(ctx, '#7a4b28', 1.5); });
      },
      paint: function (ctx) {
        var d = [];
        [[-95, -8, 34, 26, '#d9573b'], [-52, -46, 30, 24, '#2f9fa8'], [44, -52, 32, 26, '#e3a62f'], [92, -14, 34, 24, '#3a73c4'], [-62, 36, 36, 26, '#e3a62f'], [34, 24, 34, 26, '#d9573b'], [96, 44, 28, 22, '#2f9fa8']]
          .forEach(function (h) { d.push([h[1], function () { house(ctx, h[0], h[1], h[2], h[3], h[4]); }]); });
        d.push([-24, function () {
          rect(ctx, -22, -24 - 82, 28, 82, 2); fs(ctx, '#e2d6bd', 2.2);
          crenels(ctx, -22, 6, -106, 5, '#e2d6bd');
          rect(ctx, -12, -84, 8, 14, 3); fs(ctx, '#2d3b45', 1.4);
          rect(ctx, -14, -38, 12, 14, 2); fs(ctx, '#7a4b28', 1.4);
        }]);
        d.push([10, function () { palm(ctx, -132, 12, 1, 8); }]);
        d.push([-20, function () { palm(ctx, 128, -20, 0.95, -8); }]);
        d.push([70, function () { palm(ctx, -14, 72, 0.85, 6); }]);
        d.push([-70, function () { bush(ctx, 0, -70, 1); bush(ctx, -100, -50, 0.9); bush(ctx, 100, -58, 0.9); }]);
        d.push([82, function () {
          [[52, 80], [64, 84], [58, 74]].forEach(function (b) { rect(ctx, b[0] - 5, b[1] - 12, 10, 12, 3); fs(ctx, '#a0602c', 1.4); });
        }]);
        sortDraw(d);
      },
      fx: function (ctx, is, t) { flag(ctx, -8, -146, 30, 18, t, '#1b1410', true); }
    },

    'two-regions': {
      paint: function (ctx) {
        mountain(ctx, -58, 26, 132, 136, '#8bb873', true);
        mountain(ctx, 62, 30, 122, 118, '#7fae6c', true);
        // rope bridge between the two peaks
        ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-34, -62); ctx.quadraticCurveTo(2, -30, 38, -52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-34, -72); ctx.quadraticCurveTo(2, -42, 38, -62); ctx.stroke();
        for (var i = 1; i < 9; i++) {
          var u = i / 9, bx = (1 - u) * (1 - u) * -34 + 2 * (1 - u) * u * 2 + u * u * 38, by = (1 - u) * (1 - u) * -62 + 2 * (1 - u) * u * -30 + u * u * -52;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 10); ctx.stroke();
        }
        house(ctx, -64, 56, 30, 22, '#f29b38');
        house(ctx, 70, 62, 30, 22, '#3a73c4');
        palm(ctx, -134, 22, 0.9, 6); palm(ctx, 132, 40, 0.85, -6); bush(ctx, 0, 54, 1); bush(ctx, -118, -30, 0.9);
      },
      fx: function (ctx, is, t) {
        flag(ctx, -58, -136, 20, 13, t, '#f29b38'); label(ctx, 'A', -48, -129.5, 8, '#2b2117');
        flag(ctx, 62, -114, 20, 13, t + 1, '#3a73c4'); label(ctx, 'B', 72, -107.5, 8, '#fff');
        cloud(ctx, -60 + Math.sin(t * 0.5) * 10, -168, 0.9, false, 0.95);
        cloud(ctx, 66 + Math.sin(t * 0.5 + 2) * 10, -150, 0.8, false, 0.95);
      }
    },

    'offline': {
      paint: function (ctx) {
        bush(ctx, -112, -36, 1); bush(ctx, 104, -40, 0.9);
        // antenna with a no signal sign
        ctx.beginPath(); ctx.moveTo(-118, 14); ctx.lineTo(-118, -66); fs(ctx, null, 2.6);
        ctx.beginPath(); ctx.arc(-118, -70, 5, 0, 6.2832); fs(ctx, '#9aa3ad', 1.6);
        ctx.beginPath(); ctx.arc(-98, -48, 11, 0, 6.2832); fs(ctx, '#fff', 2);
        ctx.strokeStyle = '#c8372d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-98, -48, 8, 0, 6.2832); ctx.moveTo(-104, -54); ctx.lineTo(-92, -42); ctx.stroke();
        // factory with a sawtooth roof
        var x0 = -84, top = -22, base = 32;
        rect(ctx, x0, top, 150, base - top); fs(ctx, '#e7e0d2', 2.2);
        for (var i = 0; i < 5; i++) {
          var a = x0 + i * 30;
          ctx.beginPath(); ctx.moveTo(a, top); ctx.lineTo(a + 24, top - 24); ctx.lineTo(a + 30, top - 24); ctx.lineTo(a + 30, top); ctx.closePath(); fs(ctx, '#9aa3ad', 2);
          rect(ctx, a + 25, top - 20, 4, 18); fs(ctx, '#86d8f2', 1);
        }
        for (var w = 0; w < 6; w++) { rect(ctx, x0 + 10 + w * 23, -8, 12, 10, 1); fs(ctx, '#86d8f2', 1.4); }
        rect(ctx, -22, 8, 34, 24, 1); fs(ctx, '#c3b9a6', 1.8);
        ctx.strokeStyle = 'rgba(43,33,23,.35)'; ctx.lineWidth = 1;
        for (var s = 12; s < 32; s += 4) { ctx.beginPath(); ctx.moveTo(-21, s); ctx.lineTo(11, s); ctx.stroke(); }
        rect(ctx, 38, -96, 16, 74, 1); fs(ctx, '#b5523b', 2);
        rect(ctx, 38, -88, 16, 6); fs(ctx, '#f4efe6', 1.2);
        palm(ctx, 118, 30, 0.85, -6); palm(ctx, -128, 46, 0.8, 6);
      },
      fx: function (ctx, is, t) {
        for (var i = 0; i < 6; i++) {
          var p = ((t * 0.25 + i / 6) % 1);
          ctx.save(); ctx.globalAlpha = (1 - p) * 0.85;
          puffs(ctx, [[46 + p * 40 + Math.sin(p * 6 + i) * 5, -100 - p * 90, 6 + p * 14]], '#eef1f4', 0.8, 'rgba(80,90,100,.35)');
          ctx.restore();
        }
        for (var k = 0; k < 3; k++) robot(ctx, -60 + k * 45 + Math.sin(t * 0.7 + k * 2) * 16, 58 + k * 6, 1, (t * 2 + k) % 3 < 1.5);
        // fog banks drifting round the island
        ctx.save();
        for (var f = 0; f < 7; f++) {
          var a = f / 7 * 6.2832 + t * 0.05, rx = is.r * 1.05;
          var fx = Math.cos(a) * rx, fy = Math.sin(a) * rx * SQ + 10;
          ctx.drawImage(blobFog, fx - 90, fy - 40, 180, 80);
        }
        ctx.restore();
      }
    },

    'gateway': {
      paint: function (ctx) {
        [[-70, 8, 14], [70, 18, 12], [-20, 58, 10], [52, 56, 9]].forEach(function (r) {
          puffs(ctx, [[r[0], r[1], r[2]], [r[0] + r[2] * 0.8, r[1] + 3, r[2] * 0.7]], '#a7b0b4', 1.6);
        });
        house(ctx, -52, 36, 30, 20, '#5b6770');
        // lighthouse
        ctx.beginPath(); ctx.moveTo(-20, 14); ctx.lineTo(-13, -110); ctx.lineTo(13, -110); ctx.lineTo(20, 14); ctx.closePath(); fs(ctx, '#fbfbf7', 0);
        ctx.save(); ctx.beginPath(); ctx.moveTo(-20, 14); ctx.lineTo(-13, -110); ctx.lineTo(13, -110); ctx.lineTo(20, 14); ctx.closePath(); ctx.clip();
        ctx.fillStyle = '#d23c31'; [-14, -58].forEach(function (y) { ctx.fillRect(-30, y - 22, 60, 22); });
        ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(4, -120, 30, 140);
        ctx.restore();
        ctx.beginPath(); ctx.moveTo(-20, 14); ctx.lineTo(-13, -110); ctx.lineTo(13, -110); ctx.lineTo(20, 14); ctx.closePath(); fs(ctx, null, 2.2);
        rect(ctx, -5, -2, 10, 16, 3); fs(ctx, '#7a4b28', 1.4);
        rect(ctx, -3, -40, 6, 9, 2); fs(ctx, '#2d3b45', 1.2);
        rect(ctx, -19, -118, 38, 8, 2); fs(ctx, '#3b3f44', 1.8);
        rect(ctx, -11, -140, 22, 22, 2); fs(ctx, '#ffe9a0', 1.8);
        ctx.beginPath(); ctx.moveTo(0, -140); ctx.lineTo(0, -118); fs(ctx, null, 1.2);
        ctx.beginPath(); ctx.arc(0, -140, 13, Math.PI, 0); ctx.closePath(); fs(ctx, '#d23c31', 2);
        ctx.beginPath(); ctx.moveTo(0, -153); ctx.lineTo(0, -160); fs(ctx, null, 2);
        bush(ctx, 64, -20, 0.8);
      },
      fx: function (ctx, is, t) {
        var a = t * 1.1, c = Math.cos(a), s = Math.sin(a), L = 50 + 250 * Math.abs(c), dir = c < 0 ? -1 : 1, lx = 0, ly = -129;
        var tx = lx + dir * L, ty = ly + s * 16, half = 18 + 36 * Math.abs(c);
        var g = ctx.createLinearGradient(lx, ly, tx, ty);
        g.addColorStop(0, 'rgba(255,246,190,.75)'); g.addColorStop(1, 'rgba(255,246,190,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly - 4); ctx.lineTo(tx, ty - half); ctx.lineTo(tx, ty + half); ctx.lineTo(lx, ly + 4); ctx.closePath(); ctx.fill();
        var gl = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
        gl.addColorStop(0, 'rgba(255,250,210,.9)'); gl.addColorStop(1, 'rgba(255,250,210,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lx, ly, 34, 0, 6.2832); ctx.fill();
      }
    },

    'licenses': {
      paint: function (ctx) {
        var stone = '#d3ccbf', dark = '#b4ac9d';
        bush(ctx, -112, -20, 0.9); bush(ctx, 110, -26, 0.9);
        // keep
        rect(ctx, -28, -98, 56, 104); fs(ctx, stone, 2.2);
        crenels(ctx, -28, 28, -98, 7, stone);
        rect(ctx, -12, -54, 24, 20, 3); fs(ctx, '#e3a62f', 2);
        ctx.beginPath(); ctx.arc(0, -54, 8, Math.PI, 0); ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#c5ccd2'; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -46, 2.6, 0, 6.2832); ctx.fillStyle = OL; ctx.fill(); ctx.fillRect(-1, -46, 2, 6);
        rect(ctx, -6, -86, 12, 14, 5); fs(ctx, '#2d3b45', 1.4);
        // wall and towers
        rect(ctx, -74, -10, 148, 44); fs(ctx, stone, 2.2);
        crenels(ctx, -74, 74, -10, 7, stone);
        ctx.strokeStyle = 'rgba(43,33,23,.25)'; ctx.lineWidth = 1;
        for (var y = 0; y < 34; y += 10) for (var x = -70 + (y % 20 ? 8 : 0); x < 70; x += 18) { ctx.beginPath(); ctx.moveTo(x, -10 + y + 10); ctx.lineTo(x + 12, -10 + y + 10); ctx.stroke(); }
        [-84, 60].forEach(function (x) { rect(ctx, x, -34, 24, 70); fs(ctx, dark, 2.2); crenels(ctx, x, x + 24, -34, 5, dark); });
        ctx.beginPath(); ctx.moveTo(-14, 34); ctx.lineTo(-14, 14); ctx.arc(0, 14, 14, Math.PI, 0); ctx.lineTo(14, 34); ctx.closePath(); fs(ctx, '#7a4b28', 2);
        palm(ctx, 120, 46, 0.8, -6);
      },
      fx: function (ctx, is, t) {
        flag(ctx, 0, -128, 22, 14, t, '#1b1410', true);
        // the storm: rain, a dark cloud and a lightning strike that the keep shrugs off
        ctx.save(); ctx.strokeStyle = 'rgba(120,150,180,.55)'; ctx.lineWidth = 1.6;
        for (var i = 0; i < 16; i++) {
          var x = -80 + i * 11 + hash(i, 1, 7) * 6, p = (t * 1.6 + hash(i, 2, 7)) % 1, y = -170 + p * 120;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12); ctx.stroke();
        }
        ctx.restore();
        var ph = (t % 4.4) / 4.4;
        if (ph < 0.09 && !reduceMotion) {
          ctx.save(); ctx.globalAlpha = 1 - ph / 0.09;
          ctx.beginPath(); ctx.moveTo(-14, -176); ctx.lineTo(-2, -152); ctx.lineTo(-12, -148); ctx.lineTo(4, -118); ctx.lineTo(-6, -114); ctx.lineTo(2, -104);
          ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,240,140,.55)'; ctx.stroke();
          ctx.lineWidth = 3; ctx.strokeStyle = '#fff6b0'; ctx.stroke();
          var gl = ctx.createRadialGradient(0, -110, 4, 0, -110, 90); gl.addColorStop(0, 'rgba(255,250,200,.45)'); gl.addColorStop(1, 'rgba(255,250,200,0)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -110, 90, 0, 6.2832); ctx.fill();
          ctx.restore();
        }
        cloud(ctx, -30 + Math.sin(t * 0.4) * 6, -186, 1.25, true, 0.95);
        cloud(ctx, 26 + Math.sin(t * 0.4 + 1) * 6, -178, 1, true, 0.95);
      }
    },

    'discovery': {
      under: function (ctx, is, R) {
        for (var i = 0; i < 16; i++) {
          var a = R() * 6.2832, rr = is.shape.f(a) * (1.2 + R() * 0.15), x = Math.cos(a) * rr, y = Math.sin(a) * rr * SQ, col = R() < 0.5 ? '#ff8a7a' : '#ffb35c';
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.moveTo(x, y - 5); ctx.lineTo(x - 5, y - 11); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5, y - 12); ctx.stroke();
        }
      },
      paint: function (ctx) {
        bush(ctx, -60, -40, 0.8); bush(ctx, 64, -42, 0.8);
        house(ctx, -56, 26, 28, 20, '#2f9fa8');
        // lattice mast with a dish
        ctx.beginPath(); ctx.moveTo(-16, 18); ctx.lineTo(0, -88); ctx.lineTo(16, 18); fs(ctx, null, 2.6);
        ctx.lineWidth = 1.4;
        for (var y = 8; y > -80; y -= 16) { var w = 16 * (y + 88) / 106; ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w * 0.8, y - 14); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(10, -70, 10, 14, -0.5, 0, 6.2832); fs(ctx, '#eef1f4', 1.8);
        palm(ctx, 50, 34, 0.75, -5);
      },
      bots: [[-74, -10], [70, -18], [40, 52], [-30, 54]],
      fx: function (ctx, is, t) {
        var bots = LAND.discovery.bots, period = 3, i;
        var rings = [];
        for (i = 0; i < 3; i++) rings.push(((t / period + i / 3) % 1) * 300);
        ctx.save();
        rings.forEach(function (r) {
          ctx.globalAlpha = (1 - r / 300) * 0.8;
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(0, -84, r * 0.6, r * 0.6 * SQ, 0, 0, 6.2832); ctx.stroke();
          ctx.strokeStyle = '#4fe0ff'; ctx.lineWidth = 1.5; ctx.stroke();
        });
        ctx.restore();
        bots.forEach(function (b) {
          var d = Math.hypot(b[0], (b[1] + 84) / SQ) / 0.6, lit = rings.some(function (r) { return Math.abs(r - d) < 26; });
          robot(ctx, b[0], b[1], 1.1, lit);
          if (lit) { label(ctx, '!', b[0], b[1] - 20, 11, '#c8372d'); }
        });
        ctx.beginPath(); ctx.arc(0, -90, 3.5, 0, 6.2832); ctx.fillStyle = (t % 1) < 0.5 ? '#ff4b3a' : '#7a2a24'; ctx.fill();
      }
    },

    'backend': {
      paint: function (ctx) {
        var d = [];
        var blds = [[-62, -16, 44, 82, '#e9d6b2'], [-8, -28, 46, 122, '#f3e9d6'], [46, -22, 42, 74, '#e8d9bd'], [-106, 26, 40, 54, '#f0e4cf'], [96, 22, 38, 50, '#f0e4cf']];
        blds.forEach(function (b) {
          d.push([b[1], function () {
            var x = b[0], y = b[1], w = b[2], h = b[3];
            rect(ctx, x - w / 2, y - h, w, h, 2); fs(ctx, b[4], 2.2);
            rect(ctx, x - w / 2 - 2, y - h - 5, w + 4, 6, 2); fs(ctx, '#8d7b66', 1.8);
            for (var yy = y - h + 9; yy < y - 14; yy += 13) for (var xx = x - w / 2 + 6; xx < x + w / 2 - 8; xx += 12) { rect(ctx, xx, yy, 8, 8, 1); fs(ctx, hash(xx, yy, 3) < 0.75 ? '#6fd6f2' : '#3b5566', 1.1); }
            rect(ctx, x - 5, y - 12, 10, 12, 2); fs(ctx, '#7a4b28', 1.4);
          }]);
        });
        d.push([-30, function () { ctx.beginPath(); ctx.moveTo(-8, -150); ctx.lineTo(-8, -176); fs(ctx, null, 2.2); }]);
        d.push([56, function () {
          ctx.beginPath(); ctx.moveTo(10, 62); ctx.lineTo(10, 40); ctx.moveTo(60, 62); ctx.lineTo(60, 40); fs(ctx, null, 2.6);
          rect(ctx, 2, 6, 66, 38, 4); fs(ctx, '#1f2a33', 2.2);
        }]);
        d.push([40, function () { palm(ctx, -136, 40, 0.85, 6); palm(ctx, 134, -2, 0.85, -6); }]);
        d.push([-70, function () { bush(ctx, -110, -40, 0.9); bush(ctx, 106, -50, 0.9); }]);
        sortDraw(d);
      },
      fx: function (ctx, is, t) {
        var cols = ['#ffcf3f', '#4fe0ff', '#7ddc7a', '#ff8a7a'];
        for (var i = 0; i < 4; i++) {
          var h = 8 + (Math.sin(t * 1.7 + i * 1.3) * 0.5 + 0.5) * 20;
          rect(ctx, 11 + i * 13, 38 - h, 9, h, 1); ctx.fillStyle = cols[i]; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(-8, -178, 3.5, 0, 6.2832); ctx.fillStyle = (t % 1.2) < 0.6 ? '#ff4b3a' : '#7a2a24'; ctx.fill();
      }
    },

    'shipyard': {
      paint: function (ctx) {
        bush(ctx, -110, -46, 0.9); bush(ctx, 30, -70, 0.9);
        // slipway
        ctx.beginPath(); ctx.moveTo(-96, 40); ctx.lineTo(80, 40); ctx.lineTo(96, 60); ctx.lineTo(-80, 60); ctx.closePath(); fs(ctx, '#c79a62', 2);
        // scaffold
        ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 3;
        [-78, -30, 22, 70].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x, -64); ctx.stroke(); });
        ctx.beginPath(); ctx.moveTo(-82, -20); ctx.lineTo(74, -20); ctx.moveTo(-82, -58); ctx.lineTo(74, -58); ctx.stroke();
        // half built hull: planked at the stern, bare ribs at the bow
        var hull = function () { ctx.beginPath(); ctx.moveTo(-74, -30); ctx.lineTo(56, -30); ctx.lineTo(74, -40); ctx.quadraticCurveTo(66, 30, 26, 36); ctx.lineTo(-50, 36); ctx.quadraticCurveTo(-76, 30, -74, -30); ctx.closePath(); };
        ctx.save(); hull(); ctx.clip();
        ctx.fillStyle = '#9a6234'; ctx.fillRect(-80, -50, 82, 100);
        ctx.strokeStyle = 'rgba(43,33,23,.35)'; ctx.lineWidth = 1.2;
        for (var y = -22; y < 36; y += 8) { ctx.beginPath(); ctx.moveTo(-80, y); ctx.lineTo(2, y); ctx.stroke(); }
        ctx.restore();
        ctx.strokeStyle = OL; ctx.lineWidth = 2.6;
        for (var x = 8; x < 66; x += 11) { ctx.beginPath(); ctx.moveTo(x, -30 - (x > 50 ? (x - 50) * 0.6 : 0)); ctx.quadraticCurveTo(x - 2, 10, x - 6 - x * 0.1, 34); ctx.stroke(); }
        hull(); fs(ctx, null, 2.4);
        ctx.beginPath(); ctx.moveTo(-50, 36); ctx.lineTo(26, 36); ctx.lineWidth = 4; ctx.stroke();
        // crane
        ctx.beginPath(); ctx.moveTo(98, 46); ctx.lineTo(112, -112); ctx.lineTo(126, 46); fs(ctx, null, 3);
        ctx.beginPath(); ctx.moveTo(112, -112); ctx.lineTo(30, -122); fs(ctx, null, 3.2);
        // sign
        ctx.beginPath(); ctx.moveTo(-126, 72); ctx.lineTo(-126, 46); ctx.moveTo(-64, 72); ctx.lineTo(-64, 46); fs(ctx, null, 2.6);
        rect(ctx, -136, 24, 82, 28, 3); fs(ctx, '#f6d886', 2);
        label(ctx, 'NEW BUILD', -95, 34, 9);
        ctx.save(); rect(ctx, -132, 42, 74, 6); ctx.clip(); ctx.fillStyle = '#ffcf3f'; ctx.fillRect(-132, 42, 74, 6); ctx.fillStyle = OL;
        for (var k = -132; k < -56; k += 8) { ctx.beginPath(); ctx.moveTo(k, 48); ctx.lineTo(k + 4, 42); ctx.lineTo(k + 8, 42); ctx.lineTo(k + 4, 48); ctx.fill(); }
        ctx.restore();
        palm(ctx, 128, 70, 0.75, -4);
      },
      fx: function (ctx, is, t) {
        var a = Math.sin(t * 1.3) * 0.18, len = 70, hx = 30 + Math.sin(a) * len, hy = -122 + Math.cos(a) * len;
        ctx.beginPath(); ctx.moveTo(30, -122); ctx.lineTo(hx, hy); fs(ctx, null, 1.4);
        crate(ctx, hx, hy + 16, 18, 16, '');
      }
    },

    'skills': {
      paint: function (ctx) {
        bush(ctx, -112, -30, 0.9); bush(ctx, 112, -26, 0.9);
        // armory hall
        rect(ctx, -62, -70, 124, 62, 2); fs(ctx, '#c58e5a', 2.2);
        ctx.strokeStyle = 'rgba(43,33,23,.3)'; ctx.lineWidth = 1.2;
        for (var x = -50; x < 62; x += 12) { ctx.beginPath(); ctx.moveTo(x, -70); ctx.lineTo(x, -8); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-70, -68); ctx.lineTo(0, -108); ctx.lineTo(70, -68); ctx.closePath(); fs(ctx, '#7f4a22', 2.2);
        ctx.beginPath(); ctx.moveTo(-18, -8); ctx.lineTo(-18, -38); ctx.arc(0, -38, 18, Math.PI, 0); ctx.lineTo(18, -8); ctx.closePath(); fs(ctx, '#4a2e18', 2);
        rect(ctx, -30, -64, 60, 14, 3); fs(ctx, '#f6d886', 1.8); label(ctx, 'ARMORY', 0, -57, 9);
        // cannon
        ctx.save(); ctx.translate(-96, 30); ctx.rotate(-0.35);
        rect(ctx, -4, -9, 40, 14, 6); fs(ctx, '#3a3f45', 2); ctx.restore();
        ctx.beginPath(); ctx.arc(-92, 38, 7, 0, 6.2832); fs(ctx, '#7a4b28', 1.8);
        // cargo
        [[-56, 30, 'PY'], [-24, 44, 'SQL'], [56, 28, 'AWS'], [88, 44, 'TF'], [24, 50, 'ROS'], [72, 64, 'C++']].sort(function (a, b) { return a[1] - b[1]; })
          .forEach(function (c) { crate(ctx, c[0], c[1], 28, 22, c[2]); });
        chest(ctx, -2, 72, true);
      },
      fx: function (ctx, is, t) {
        for (var i = 0; i < 4; i++) {
          var p = (t * 0.8 + i / 4) % 1, x = -2 + (hash(i, 9, 2) - 0.5) * 26, y = 52 - p * 22, s = Math.sin(p * Math.PI) * 4;
          ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.4, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.4, y); ctx.closePath(); ctx.fill();
        }
      }
    },

    'life': {
      paint: function (ctx) {
        mountain(ctx, -30, -18, 150, 150, '#8fb27a', true);
        bush(ctx, 40, -50, 0.9); bush(ctx, -112, -10, 0.9);
        // hammock between two palms
        palm(ctx, 56, 18, 0.9, -6);
        palm(ctx, 122, 4, 0.9, 6);
        ctx.beginPath(); ctx.moveTo(56, -10); ctx.quadraticCurveTo(90, 18, 124, -22); ctx.lineTo(124, -16); ctx.quadraticCurveTo(90, 26, 56, -4); ctx.closePath(); fs(ctx, '#e8574a', 1.8);
        ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(62, -4); ctx.quadraticCurveTo(90, 18, 118, -14); ctx.stroke();
        // guitar leaning on the palm
        ctx.save(); ctx.translate(134, 30); ctx.rotate(0.35);
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -40); fs(ctx, null, 3);
        puffs(ctx, [[0, 0, 8], [0, -10, 6]], '#c8743a', 1.4); ctx.beginPath(); ctx.arc(0, -4, 2.4, 0, 6.2832); ctx.fillStyle = OL; ctx.fill();
        ctx.restore();
        // chess board on the sand
        ctx.save(); ctx.translate(24, 92); ctx.transform(1, 0, -0.35, SQ, 0, 0);
        for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? '#2b2117' : '#fff3d6'; ctx.fillRect(i * 8 - 16, j * 8 - 16, 8, 8); }
        ctx.strokeStyle = OL; ctx.lineWidth = 1.6; ctx.strokeRect(-16, -16, 32, 32);
        ctx.restore();
        // badminton net
        ctx.beginPath(); ctx.moveTo(-112, 82); ctx.lineTo(-112, 56); ctx.moveTo(-44, 88); ctx.lineTo(-44, 62); fs(ctx, null, 2.4);
        ctx.strokeStyle = 'rgba(43,33,23,.5)'; ctx.lineWidth = 1;
        for (var k = 0; k <= 8; k++) { var x = -112 + k * 8.5, y = 56 + k * 0.75; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-112, 56); ctx.lineTo(-44, 62); ctx.moveTo(-112, 62); ctx.lineTo(-44, 68); ctx.moveTo(-112, 68); ctx.lineTo(-44, 74); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-112, 56); ctx.lineTo(-44, 62); ctx.stroke();
      },
      fx: function (ctx, is, t) {
        flag(ctx, -30, -180, 16, 10, t, '#ffcf3f');
        var p = (t * 0.55) % 2, u = p < 1 ? p : 2 - p, x = lerp(-140, -14, u), y = 60 - Math.sin(u * Math.PI) * 52;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p < 1 ? 0.6 : -0.6);
        ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(4, -3); ctx.lineTo(1.5, 4); ctx.lineTo(-1.5, 4); ctx.closePath(); fs(ctx, '#fff', 1.2);
        ctx.beginPath(); ctx.arc(0, 4.5, 2, 0, 6.2832); fs(ctx, '#e8574a', 1);
        ctx.restore();
      }
    },

    'ai': {
      paint: function (ctx) {
        bush(ctx, -112, 10, 0.9); bush(ctx, 26, -66, 0.9);
        // compass rose painted on the ground
        ctx.save(); ctx.translate(46, 34);
        ctx.beginPath(); ctx.ellipse(0, 0, 44, 44 * SQ, 0, 0, 6.2832); fs(ctx, '#f6e7c1', 2);
        ctx.beginPath(); ctx.ellipse(0, 0, 36, 36 * SQ, 0, 0, 6.2832); fs(ctx, null, 1);
        for (var i = 0; i < 8; i++) {
          var a = i / 8 * 6.2832 - Math.PI / 2, L = i % 2 ? 22 : 38, w = i % 2 ? 4 : 7;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * L, Math.sin(a) * L * SQ);
          ctx.lineTo(Math.cos(a + 1.57) * w, Math.sin(a + 1.57) * w * SQ);
          ctx.lineTo(0, 0); ctx.lineTo(Math.cos(a - 1.57) * w, Math.sin(a - 1.57) * w * SQ); ctx.closePath();
          fs(ctx, i === 0 ? '#c8372d' : (i % 2 ? '#8d7b66' : '#2b2117'), 1.2);
        }
        ctx.restore();
        // observatory
        rect(ctx, -84, -78, 64, 66, 2); fs(ctx, '#efe6d4', 2.2);
        ctx.beginPath(); ctx.arc(-52, -78, 34, Math.PI, 0); ctx.closePath(); fs(ctx, '#8394a8', 2.2);
        ctx.save(); ctx.translate(-48, -100); ctx.rotate(-0.6); rect(ctx, 0, -6, 46, 12, 4); fs(ctx, '#3a3f45', 2); rect(ctx, 40, -8, 8, 16, 2); fs(ctx, '#e0a326', 1.6); ctx.restore();
        rect(ctx, -58, -38, 12, 26, 2); fs(ctx, '#7a4b28', 1.6);
        rect(ctx, -78, -64, 10, 10, 5); fs(ctx, '#86d8f2', 1.4);
        // signpost: the five steps
        ctx.beginPath(); ctx.moveTo(108, 20); ctx.lineTo(108, -96); fs(ctx, null, 3);
        ['RULES', 'PLAN', 'BUILD', 'CHECK', 'LEARN'].forEach(function (w, k) {
          var y = -92 + k * 19, left = k % 2 === 1, x0 = left ? 70 : 110, x1 = left ? 106 : 148;
          ctx.beginPath();
          if (left) { ctx.moveTo(x1, y); ctx.lineTo(x0 + 6, y); ctx.lineTo(x0, y + 7); ctx.lineTo(x0 + 6, y + 14); ctx.lineTo(x1, y + 14); }
          else { ctx.moveTo(x0, y); ctx.lineTo(x1 - 6, y); ctx.lineTo(x1, y + 7); ctx.lineTo(x1 - 6, y + 14); ctx.lineTo(x0, y + 14); }
          ctx.closePath(); fs(ctx, '#f6d886', 1.6);
          label(ctx, w, (x0 + x1) / 2 + (left ? 2 : -2), y + 7.5, 7.5);
        });
        palm(ctx, -120, 46, 0.8, 6);
      },
      fx: function (ctx, is, t) {
        var a = Math.sin(t * 0.6) * 0.9 - Math.PI / 2;
        ctx.save(); ctx.translate(46, 34);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30 * SQ); ctx.lineTo(Math.cos(a + 1.57) * 3, Math.sin(a + 1.57) * 3 * SQ); ctx.lineTo(Math.cos(a + Math.PI) * 14, Math.sin(a + Math.PI) * 14 * SQ); ctx.lineTo(Math.cos(a - 1.57) * 3, Math.sin(a - 1.57) * 3 * SQ); ctx.closePath();
        fs(ctx, '#e0a326', 1.4);
        ctx.restore();
      }
    },

    'contact': {
      paint: function (ctx) {
        palm(ctx, -40, -8, 0.95, 8);
        bush(ctx, 40, -30, 0.8);
        // message in a bottle
        ctx.save(); ctx.translate(-58, 58); ctx.rotate(-0.3);
        rect(ctx, -10, -5, 18, 10, 5); fs(ctx, 'rgba(120,200,160,.9)', 1.6);
        rect(ctx, 8, -2.5, 7, 5, 1.5); fs(ctx, '#5f8f70', 1.4); rect(ctx, 14, -2, 3, 4, 1); fs(ctx, '#b07a43', 1);
        rect(ctx, -6, -2.5, 10, 5, 1); fs(ctx, '#fff3d6', 0);
        ctx.restore();
      }
    }
  };

  /* ------------------------------------------------------ island sprites */
  var spriteScale = 1;
  function islandColors(is) {
    if (is.rock) return { top0: '#a8b6a6', top1: '#86968a', cliff: '#7d7a72', cliffDark: '#5f5c56', tuft: '#6f8270' };
    return { top0: '#98d872', top1: '#64b24c', cliff: '#b98247', cliffDark: '#8d5d31', tuft: '#4d9a3c' };
  }
  // Every place is painted once into its own canvas (a sprite) and stamped each frame.
  function paintIsle(is) {
    var b = G.box(is), S = spriteScale, cv = doc.createElement('canvas');
    cv.width = Math.ceil(b.w * S); cv.height = Math.ceil(b.h * S);
    // in pixel mode the frame is read back every tick, so keep sprites on the CPU side too
    var c = cv.getContext('2d', { willReadFrequently: pixel });
    c.scale(S, S); c.translate(-b.x, -b.y);
    G.paint(c, is, rng(is.seed * 31 + 7));
    is.sprite = cv; is.spriteBox = b;
  }
  function seaBox(is) {
    var r = is.r, padX = r * 1.75, top = r * SQ + is.h + is.tall, bottom = r * 1.75 * SQ + 8;
    return { x: -padX, y: -top, w: padX * 2, h: top + bottom };
  }
  function seaPaint(ctx, is, R) {
    var r = is.r, pts = is.shape.pts, C = islandColors(is), i;

    // shallow water glow
    for (i = 0; i < 8; i++) { ctx.beginPath(); trace(ctx, pts, 1.62 - i * 0.06, 0, 0); ctx.fillStyle = 'rgba(160,242,232,.11)'; ctx.fill(); }
    ctx.beginPath(); trace(ctx, pts, 1.2, 0, 0); ctx.fillStyle = 'rgba(200,250,240,.35)'; ctx.fill();
    if (LAND[is.id].under) LAND[is.id].under(ctx, is, R);
    // beach
    ctx.beginPath(); trace(ctx, pts, is.rock ? 1.04 : 1.1, 0, 0); ctx.fillStyle = '#f5dc9c'; ctx.fill(); ctx.lineWidth = 2 * LWK; ctx.strokeStyle = '#c99d57'; ctx.stroke();
    ctx.beginPath(); trace(ctx, pts, is.rock ? 1.0 : 1.03, 0, 4); ctx.strokeStyle = 'rgba(201,157,87,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (LAND[is.id].onBeach) LAND[is.id].onBeach(ctx, is, R);
    // raised top: stack the shape to make a cliff, then cap it with grass
    var g = is.g;
    for (i = 0; i <= is.h; i++) { ctx.beginPath(); trace(ctx, pts, g, 0, -i); ctx.fillStyle = i < 3 ? C.cliffDark : C.cliff; ctx.fill(); }
    ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.lineWidth = 2.4 * LWK; ctx.strokeStyle = OL; ctx.stroke();
    ctx.strokeStyle = 'rgba(43,33,23,.3)'; ctx.lineWidth = 1.4;
    for (i = 0; i < 26; i++) {
      var th = 0.12 * Math.PI + (i / 25) * 0.76 * Math.PI, rr = is.shape.f(th) * g, x = Math.cos(th) * rr, y = Math.sin(th) * rr * SQ;
      ctx.beginPath(); ctx.moveTo(x, y - is.h * 0.2); ctx.lineTo(x + 1, y - is.h * (0.55 + hash(i, is.seed, 1) * 0.3)); ctx.stroke();
    }
    ctx.translate(0, -is.h);
    var grad = ctx.createLinearGradient(0, -r * SQ, 0, r * SQ);
    grad.addColorStop(0, C.top0); grad.addColorStop(1, C.top1);
    ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.fillStyle = grad; ctx.fill(); ctx.lineWidth = 2.4 * LWK; ctx.strokeStyle = OL; ctx.stroke();
    ctx.save(); ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.clip();
    ctx.beginPath(); trace(ctx, pts, g * 0.92, 0, -4); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.stroke();
    ctx.strokeStyle = C.tuft; ctx.lineWidth = 1.4 * LWK;
    for (i = 0; i < r / 5; i++) {
      var a = R() * 6.2832, d = Math.sqrt(R()) * 0.85, tx = Math.cos(a) * is.shape.f(a) * g * d, ty = Math.sin(a) * is.shape.f(a) * g * d * SQ;
      ctx.beginPath(); ctx.moveTo(tx - 3, ty - 3); ctx.lineTo(tx, ty + 1); ctx.lineTo(tx + 3, ty - 3); ctx.stroke();
    }
    ctx.restore();
    LAND[is.id].paint(ctx, is, R);
  }

  var cloudSprites = [], CLOUDS = [];
  (function () {
    var R = rng(4242);
    for (var i = 0; i < 7; i++) CLOUDS.push({ x: R() * WORLD.w, y: R() * WORLD.h, s: 2.2 + R() * 1.6, seed: i });
  })();
  function paintClouds() {
    cloudSprites = CLOUDS.map(function (c) {
      var S = spriteScale * (pixel ? 1.15 : 1), w = 90 * c.s, h = 50 * c.s, cv = doc.createElement('canvas');
      cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
      var ctx = cv.getContext('2d', { willReadFrequently: pixel }); ctx.scale(S, S);
      cloud(ctx, w / 2 - 2 * c.s, h / 2 + 2 * c.s, c.s, false, 1);
      return { cv: cv, w: w, h: h };
    });
  }
  // Soft round blobs for light on the water and for fog: painted once, stretched every frame.
  function softBlob(rgb, a) {
    var cv = doc.createElement('canvas'); cv.width = cv.height = 64;
    var g = cv.getContext('2d', { willReadFrequently: true }), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); rg.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    return cv;
  }
  var blobLight = softBlob('130,225,250', 0.22), blobFog = softBlob('255,255,255', 0.55);
  function paintAll() { ISLES.forEach(paintIsle); if (G.paintExtra) G.paintExtra(spriteScale, pixel); labelW = {}; }

  /* --------------------------------------------------------------- the ship */
  // The Uptime is a small 3D model: x runs stern to bow, y from port (-) to starboard (+), z up.
  // Each frame it is turned to its heading, heeled by the wind and the turn, then projected the way
  // the islands are drawn: ground y squashed by SQ, height straight up the screen.
  var TAU = Math.PI * 2;
  var WIND = 0.95;              // the wind blows toward the south east, so the sails usually face the viewer
  var MAXV = 320;               // top speed, ground units a second
  var K = 0.9;                  // model scale
  var WAKE_LIFE = 1.8;
  // hull stations: x, half beam at the rail, half beam at the waterline, rail height
  var HULL = [[-60, 15, 11, 31], [-46, 19, 14, 27], [-22, 21, 15, 23], [8, 21, 15, 22], [32, 17, 11, 23], [50, 10, 5, 26], [63, 0, 0, 30]];
  // masts: x, height above the deck, square sails as [top, bottom, half width at top, half width at bottom]
  var MASTS = [
    { x: -27, h: 66, sails: [[62, 36, 15, 18]] },
    { x: 2, h: 102, sails: [[90, 64, 17, 21], [60, 27, 23, 27]], nest: 76, flag: true, roger: 1 },
    { x: 31, h: 84, sails: [[76, 54, 14, 17], [50, 24, 20, 24]] }
  ];
  function hullAt(x, k) {
    for (var i = 0; i < HULL.length - 1; i++) {
      var a = HULL[i], b = HULL[i + 1];
      if (x <= b[0]) return lerp(a[k], b[k], clamp((x - a[0]) / (b[0] - a[0]), 0, 1));
    }
    return HULL[HULL.length - 1][k];
  }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; }
  var PJ = { ch: 1, sh: 0, cr: 1, sr: 0, pz: 0, bob: 0 };
  function pj(x, y, z) {
    var y1 = y * PJ.cr - z * PJ.sr, z1 = y * PJ.sr + z * PJ.cr + x * PJ.pz;
    return [(x * PJ.ch - y1 * PJ.sh) * K, ((x * PJ.sh + y1 * PJ.ch) * SQ - z1) * K - PJ.bob];
  }
  function poly(c, p) { c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); }
  function seg(c, a, b) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
  // Signed area on screen: positive means the points run clockwise, which is how every face is listed when seen from outside.
  function area(p) { var s = 0; for (var i = 0, n = p.length; i < n; i++) { var a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s; }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function tone(c, k) { return 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')'; }
  function lit(nx, ny) { // brightness for an outward normal in ship space; the sun sits low in the west
    var gx = nx * PJ.ch - ny * PJ.sh, gy = nx * PJ.sh + ny * PJ.ch, l = Math.hypot(gx, gy) || 1;
    return 0.86 + 0.24 * (gx * -0.92 + gy * 0.4) / l;
  }
  var C_HULL = hexRgb('#9a6234'), C_CABIN = hexRgb('#b98552'), C_SAIL = hexRgb('#fff4dc');
  function spar(c, a, b, w, col) {
    seg(c, a, b); c.lineCap = 'round';
    c.strokeStyle = OL; c.lineWidth = (w + 1.6) * LWK; c.stroke();
    seg(c, a, b); c.strokeStyle = col || '#6b3f1e'; c.lineWidth = w * LWK; c.stroke();
  }

  // s.sail is how far the sails are let down (1 is full); s.paint swaps the hull and sail colours
  var SAIL_OPEN = 1;
  function drawShip(c, t, s, crew, pose) {
    var hull0 = C_HULL, sail0 = C_SAIL;
    if (s.paint) { C_HULL = s.paint[0]; C_SAIL = s.paint[1]; }
    SAIL_OPEN = s.sail === undefined ? 1 : s.sail;
    paintShip(c, t, s, crew, pose);
    C_HULL = hull0; C_SAIL = sail0;
  }
  function paintShip(c, t, s, crew, pose) {
    var sp = clamp(s.v / MAXV, 0, 1), rel = angDiff(WIND, s.h), n = HULL.length, i, k, sg, q, hs;
    PJ.ch = Math.cos(s.h); PJ.sh = Math.sin(s.h); PJ.cr = Math.cos(s.heel); PJ.sr = Math.sin(s.heel);
    PJ.pz = reduceMotion ? 0 : Math.sin(t * 1.3) * 0.02; PJ.bob = 0;
    c.lineJoin = 'round'; c.lineCap = 'round';

    // on the water: a shadow, foam where the hull meets the sea, the bow wave
    var ring = [];
    for (i = 0; i < n; i++) ring.push(pj(HULL[i][0], -HULL[i][2] - 1, 0));
    for (i = n - 1; i >= 0; i--) ring.push(pj(HULL[i][0], HULL[i][2] + 1, 0));
    c.save(); c.translate(9 * K, 6 * K); poly(c, ring); c.fillStyle = 'rgba(10,60,100,.22)'; c.fill(); c.restore();
    poly(c, ring); c.strokeStyle = 'rgba(255,255,255,' + (0.5 + sp * 0.4).toFixed(2) + ')'; c.lineWidth = (2.2 + sp * 2.6) * LWK; c.stroke();
    if (sp > 0.04) {
      c.strokeStyle = 'rgba(255,255,255,' + (sp * 0.9).toFixed(2) + ')'; c.lineWidth = (1.4 + sp * 3) * LWK;
      for (sg = -1; sg <= 1; sg += 2) {
        var b0 = pj(65, 0, 0), b1 = pj(46, sg * (13 + sp * 10), 0), b2 = pj(18, sg * (22 + sp * 20), 0);
        c.beginPath(); c.moveTo(b0[0], b0[1]); c.quadraticCurveTo(b1[0], b1[1], b2[0], b2[1]); c.stroke();
      }
    }

    // the hull rides the swell
    PJ.bob = reduceMotion ? 0 : Math.sin(t * 2.1) * 1.5;
    var G = [[], []], WL = [[], []], TP = [[], []];
    for (i = 0; i < n; i++) for (k = 0; k < 2; k++) {
      sg = k ? 1 : -1; hs = HULL[i];
      G[k].push(pj(hs[0], sg * hs[1], hs[3])); WL[k].push(pj(hs[0], sg * hs[2], 0)); TP[k].push(pj(hs[0], sg * hs[1], hs[3] + 5));
    }
    var hb = function (x, z) { return lerp(hullAt(x, 2), hullAt(x, 1), z / hullAt(x, 3)); };
    for (k = 0; k < 2; k++) {
      sg = k ? 1 : -1;
      for (i = 0; i < n - 1; i++) {
        q = [G[k][i], G[k][i + 1], WL[k][i + 1], WL[k][i]];
        if (area(q) * sg <= 0) continue;
        var col = tone(C_HULL, lit(HULL[i][1] - HULL[i + 1][1], sg * (HULL[i + 1][0] - HULL[i][0])));
        poly(c, q); c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = 0.8; c.stroke();
        var xa = HULL[i][0], xb = HULL[i + 1][0], za = HULL[i][3] - 6, zb = HULL[i + 1][3] - 6;
        seg(c, pj(xa, sg * hb(xa, za), za), pj(xb, sg * hb(xb, zb), zb)); c.strokeStyle = '#e0a326'; c.lineWidth = 2.4 * K * LWK; c.stroke();
        seg(c, pj(xa, sg * hb(xa, 2.5), 2.5), pj(xb, sg * hb(xb, 2.5), 2.5)); c.strokeStyle = '#4a2a14'; c.lineWidth = 3.4 * K * LWK; c.stroke();
        seg(c, WL[k][i], WL[k][i + 1]); c.strokeStyle = OL; c.lineWidth = 1.6 * LWK; c.stroke();
        if (i >= 1 && i <= 3) for (var u = 0.3; u < 0.8; u += 0.4) {
          var gx = lerp(xa, xb, u), z0 = 9, z1 = 14;
          poly(c, [pj(gx - 2.6, sg * hb(gx - 2.6, z1), z1), pj(gx + 2.6, sg * hb(gx + 2.6, z1), z1), pj(gx + 2.6, sg * hb(gx + 2.6, z0), z0), pj(gx - 2.6, sg * hb(gx - 2.6, z0), z0)]);
          c.fillStyle = '#24160c'; c.fill(); c.strokeStyle = '#e0a326'; c.lineWidth = 1 * LWK; c.stroke();
        }
      }
    }
    q = [G[0][0], G[1][0], WL[1][0], WL[0][0]];
    if (area(q) > 0) {
      poly(c, q); fs(c, tone(C_HULL, lit(-1, 0) * 0.95), 1.6);
      for (var wy = -8; wy <= 8; wy += 8) { poly(c, [pj(-60.3, wy - 2.4, 25), pj(-60.3, wy + 2.4, 25), pj(-60.3, wy + 2.4, 19.5), pj(-60.3, wy - 2.4, 19.5)]); fs(c, '#ffd77a', 1); }
    }
    // the deck, with planks
    var deck = G[0].concat(G[1].slice().reverse());
    poly(c, deck); c.fillStyle = '#d6a868'; c.fill();
    c.save(); poly(c, deck); c.clip();
    c.strokeStyle = 'rgba(122,75,40,.35)'; c.lineWidth = 1 * LWK;
    for (var py = -15; py <= 15; py += 6) {
      c.beginPath();
      for (i = 0; i < n; i++) { var dp = pj(HULL[i][0], py, HULL[i][3]); if (i) c.lineTo(dp[0], dp[1]); else c.moveTo(dp[0], dp[1]); }
      c.stroke();
    }
    c.restore();
    // bulwarks: the far ones show their inside and sit behind everything on deck, the near ones go in front
    var nearB = [], farB = [];
    for (k = 0; k < 2; k++) {
      sg = k ? 1 : -1;
      for (i = 0; i < n - 1; i++) {
        q = [TP[k][i], TP[k][i + 1], G[k][i + 1], G[k][i]];
        var out = area(q) * sg > 0;
        (out ? nearB : farB).push({ q: q, c: out ? tone(C_HULL, lit(HULL[i][1] - HULL[i + 1][1], sg * (HULL[i + 1][0] - HULL[i][0])) * 1.06) : tone(C_HULL, 0.72), top: [TP[k][i], TP[k][i + 1]] });
      }
    }
    q = [TP[0][0], TP[1][0], G[1][0], G[0][0]];
    (area(q) > 0 ? nearB : farB).push({ q: q, c: area(q) > 0 ? tone(C_HULL, lit(-1, 0)) : tone(C_HULL, 0.72), top: [TP[0][0], TP[1][0]] });
    var bulwarks = function (list) {
      list.forEach(function (b) { poly(c, b.q); c.fillStyle = b.c; c.fill(); c.strokeStyle = b.c; c.lineWidth = 0.8; c.stroke(); });
      c.strokeStyle = '#4a2c16'; c.lineWidth = 2.4 * K * LWK;
      list.forEach(function (b) { seg(c, b.top[0], b.top[1]); c.stroke(); });
    };
    bulwarks(farB);
    // stays between the mast heads
    var head = function (m, f) { return pj(m.x, 0, hullAt(m.x, 3) + m.h * f); };
    c.strokeStyle = 'rgba(43,33,23,.5)'; c.lineWidth = 0.9 * LWK;
    seg(c, head(MASTS[0], 1), head(MASTS[1], 0.72)); c.stroke();
    seg(c, head(MASTS[1], 1), head(MASTS[2], 0.9)); c.stroke();
    // things on deck, far to near
    var objs = [[-48 * PJ.sh, function () { drawCabin(c, t, s, crew, pose); }]];
    MASTS.forEach(function (m) { objs.push([m.x * PJ.sh, function () { drawMast(c, t, m, s, rel, sp); }]); });
    objs.push([70 * PJ.sh, function () { drawJib(c, rel, sp); }]);
    objs.sort(function (a, b) { return a[0] - b[0]; });
    for (i = 0; i < objs.length; i++) objs[i][1]();
    bulwarks(nearB);
  }

  function box(c, x0, x1, y0, y1, z0, z1, col, deco) {
    var f = [
      [[pj(x0, y1, z1), pj(x1, y1, z1), pj(x1, y1, z0), pj(x0, y1, z0)], 0, 1],
      [[pj(x1, y0, z1), pj(x0, y0, z1), pj(x0, y0, z0), pj(x1, y0, z0)], 0, -1],
      [[pj(x1, y1, z1), pj(x1, y0, z1), pj(x1, y0, z0), pj(x1, y1, z0)], 1, 0],
      [[pj(x0, y0, z1), pj(x0, y1, z1), pj(x0, y1, z0), pj(x0, y0, z0)], -1, 0]
    ];
    for (var i = 0; i < 4; i++) if (area(f[i][0]) > 0) { poly(c, f[i][0]); fs(c, tone(col, lit(f[i][1], f[i][2])), 1.4); if (deco) deco(f[i][1], f[i][2]); }
    poly(c, [pj(x0, y0, z1), pj(x1, y0, z1), pj(x1, y1, z1), pj(x0, y1, z1)]); fs(c, tone(col, 1.1), 1.4);
  }
  function drawCabin(c, t, s, crew, pose) {
    var z0 = hullAt(-48, 3) - 1, z1 = z0 + 11;
    box(c, -58, -38, -12, 12, z0, z1, C_CABIN, function (nx, ny) {
      if (!ny) return;
      for (var x = -53; x <= -43; x += 10) { poly(c, [pj(x - 2, ny * 12.2, z0 + 8), pj(x + 2, ny * 12.2, z0 + 8), pj(x + 2, ny * 12.2, z0 + 4), pj(x - 2, ny * 12.2, z0 + 4)]); fs(c, '#86d8f2', 1); }
    });
    spar(c, pj(-57, 0, z1), pj(-57, 0, z1 + 8), 1.2);
    var lp = pj(-57, 0, z1 + 9);
    c.beginPath(); c.arc(lp[0], lp[1], 2.6 * K, 0, TAU); fs(c, '#ffd54a', 1.2);
    var wheel = function () {
      var cx = -42, cz = z1 + 7, r = 5, a, th;
      spar(c, pj(cx, 0, z1), pj(cx, 0, cz), 1.4);
      for (a = 0; a < 4; a++) {
        th = a / 4 * Math.PI + (s.wheel || 0);
        seg(c, pj(cx, Math.cos(th) * (r + 1.8), cz + Math.sin(th) * (r + 1.8)), pj(cx, -Math.cos(th) * (r + 1.8), cz - Math.sin(th) * (r + 1.8)));
        c.strokeStyle = '#5a3419'; c.lineWidth = 1.1 * LWK; c.stroke();
      }
      c.beginPath();
      for (a = 0; a <= 14; a++) { th = a / 14 * TAU; var p = pj(cx, Math.cos(th) * r, cz + Math.sin(th) * r); if (a) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
      c.strokeStyle = OL; c.lineWidth = 2.8 * LWK; c.stroke(); c.strokeStyle = '#a06a3a'; c.lineWidth = 1.4 * LWK; c.stroke();
    };
    var hero = function () { if (!crew) return; var p = pj(-50, 0, z1); drawCrew(c, crew, p[0], p[1], K * 0.78, t, pose, PJ.ch >= 0 ? 1 : -1); };
    if (PJ.sh > 0) { hero(); wheel(); } else { wheel(); hero(); }
  }
  function drawMast(c, t, m, s, rel, sp) {
    var dz = hullAt(m.x, 3), cb = Math.cos(s.brace), sb = Math.sin(s.brace), fill = Math.cos(rel - s.brace);
    // full when the wind is behind the yard, slack and shivering when it is not, pressed back when it is ahead
    var B = 13 * fill * (0.5 + 0.5 * sp) + (reduceMotion ? 0 : (1 - Math.min(1, Math.abs(fill) * 2.5)) * Math.sin(t * 13 + m.x) * 2.2);
    c.strokeStyle = 'rgba(43,33,23,.55)'; c.lineWidth = 0.9 * LWK;
    var hi = pj(m.x, 0, dz + m.h * 0.78);
    for (var sg = -1; sg <= 1; sg += 2) for (var o = -6; o <= 2; o += 8) { seg(c, hi, pj(m.x + o, sg * hullAt(m.x + o, 1), hullAt(m.x + o, 3) + 5)); c.stroke(); }
    var pole = function () {
      spar(c, pj(m.x, 0, dz), pj(m.x, 0, dz + m.h + (m.flag ? 12 : 2)), 4 * K);
      if (m.nest) {
        var a = pj(m.x, 0, dz + m.nest), rx = 6.5 * K, ry = rx * SQ, hg = 4.5 * K;
        c.beginPath(); c.ellipse(a[0], a[1], rx, ry, 0, 0, Math.PI); c.lineTo(a[0] - rx, a[1] - hg); c.ellipse(a[0], a[1] - hg, rx, ry, 0, Math.PI, TAU); c.closePath(); fs(c, '#8a5a30', 1.3);
        c.beginPath(); c.ellipse(a[0], a[1] - hg, rx, ry, 0, 0, TAU); fs(c, '#a8703e', 1.1);
      }
    };
    var sails = function () { for (var i = 0; i < m.sails.length; i++) drawSail(c, m, m.sails[i], dz, B, cb, sb, m.roger === i); };
    // sails hang just forward of the mast, so the mast is in front when the stern faces us
    if (PJ.sh > 0) { pole(); sails(); } else { sails(); pole(); }
    if (m.flag) drawFlag(c, t, m, dz, rel);
  }
  function drawSail(c, m, sl, dz, B, cb, sb, roger) {
    var P = function (u, v) {
      var half = lerp(sl[2], sl[3], v) * (1 + 0.05 * Math.sin(Math.PI * v));
      var bel = B * Math.max(0, 1 - u * u) * (0.3 + 0.7 * Math.sin(Math.PI * (0.1 + 0.9 * v)));
      return pj(m.x + 2 - sb * u * half + cb * bel, cb * u * half + sb * bel, dz + lerp(sl[0], sl[1], v * SAIL_OPEN));
    };
    var N = 6, top = [], bot = [], j;
    for (j = 0; j <= N; j++) { top.push(P(-1 + 2 * j / N, 0)); bot.push(P(-1 + 2 * j / N, 1)); }
    var front = area([top[0], top[N], bot[N], bot[0]]) < 0;      // looking at the forward face
    poly(c, top.concat(bot.slice().reverse()));
    fs(c, tone(C_SAIL, clamp(lit(front ? cb : -cb, front ? sb : -sb) * (front ? 1.02 : 0.94), 0.8, 1.06)), 1.5);
    c.strokeStyle = 'rgba(140,110,70,.3)'; c.lineWidth = 1 * LWK;
    for (var u = -0.5; u <= 0.5; u += 0.5) { var a = P(u, 0.04), b = P(u, 0.5), d = P(u, 0.97); c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(b[0], b[1], d[0], d[1]); c.stroke(); }
    if (roger && rogerCv && SAIL_OPEN > 0.5) {
      var e0 = P(-0.6, 0.12), e1 = P(0.6, 0.12), e2 = P(-0.6, 0.92);
      c.save(); c.globalAlpha = front ? 0.3 : 1;
      c.transform(e1[0] - e0[0], e1[1] - e0[1], e2[0] - e0[0], e2[1] - e0[1], e0[0], e0[1]);
      c.drawImage(rogerCv, 0, 0, 1, 1);
      c.restore();
    }
    spar(c, P(-1.1, 0), P(1.1, 0), 2.6 * K);
  }
  function drawFlag(c, t, m, dz, rel) {
    var zt = dz + m.h + 11, L = 24, F = 13, cr = Math.cos(rel), sr = Math.sin(rel), up = [], dn = [];
    for (var k = 0; k <= 6; k++) {
      var u = k / 6, w = (reduceMotion ? 0.3 : Math.sin(t * 7 - u * 5)) * 2.6 * u;
      var fx = m.x + cr * u * L - sr * w, fy = sr * u * L + cr * w;
      up.push(pj(fx, fy, zt)); dn.push(pj(fx, fy, zt - F));
    }
    poly(c, up.concat(dn.slice().reverse())); fs(c, '#1b1410', 1.2);
    if (rogerCv) {
      var a = up[2], b = up[5], d = dn[2];
      c.save(); c.transform(b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]); c.drawImage(rogerCv, 0, 0, 1, 1); c.restore();
    }
  }
  function drawJib(c, rel, sp) {
    var bz = hullAt(58, 3), fm = MASTS[2], fz = hullAt(fm.x, 3), tip = pj(90, 0, bz + 14);
    spar(c, pj(56, 0, bz + 1), tip, 3 * K);
    c.strokeStyle = 'rgba(43,33,23,.6)'; c.lineWidth = 1 * LWK; seg(c, tip, pj(fm.x, 0, fz + fm.h)); c.stroke();
    var lee = Math.sin(rel) >= 0 ? 1 : -1, bel = (3 + 7 * sp) * (0.4 + 0.6 * Math.abs(Math.sin(rel)));
    var A = pj(87, 0, bz + 13), Bp = pj(fm.x + 4, 0, fz + fm.h * 0.85), C = pj(58, 0, bz + 8);
    var m1 = pj((fm.x + 62) / 2 + 4, lee * bel, (fz + fm.h * 0.85 + bz + 8) / 2), m2 = pj(72, lee * bel * 0.6, bz + 8);
    c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(Bp[0], Bp[1]); c.quadraticCurveTo(m1[0], m1[1], C[0], C[1]); c.quadraticCurveTo(m2[0], m2[1], A[0], A[1]); c.closePath();
    fs(c, tone(C_SAIL, clamp(lit(0, lee), 0.85, 1.04)), 1.4);
  }

  /* --------------------------------------------------------------- the crew */
  // Barman, and a small fan drawing of Boa Hancock from One Piece. Feet at the origin, facing right, about 40 units tall.
  var CREW = { barman: 'Barman', boa: 'Boa Hancock' };
  var OLD_CREW = { vijay: 'barman', mira: 'boa' };   // names saved by earlier visits
  var STEP = 0, WALK = false, OUTFIT = 'sea';   // walk cycle phase, and which clothes the crew wear
  // Exercise poses: EXPH is where in the rep the crew is (0 to 1), BEND bends the knees, SPREAD opens the legs.
  var EXPH = 0.5, BEND = 0, SPREAD = 0;
  var SPD = { squat: 4.4, deadlift: 4, press: 4.4, pulldown: 4.4, jacks: 8, drink: 3, swing: 4.2, lift: 4.2, dig: 7.5 };
  var BARS = { squat: 1, deadlift: 1, press: 1, pulldown: 1 };
  // In a gym station the crew use real kit: a longer bar with bigger plates, and the tower's own cables.
  var KIT = null, BARY = 0, AIR = false;
  var BUFF = 0;   // 0 to 1: how much muscle the training has put on (assets/growth.js)
  function barbell(c, y, pose) {
    var bx = 1, half = KIT ? KIT.half : 13, pr = KIT ? KIT.plate : 4.6, pw = KIT ? 3.4 : 2.8;   // the bar sits across the body, not on one hand
    BARY = y;
    if (pose === 'pulldown' && !KIT) {
      limb(c, [[bx, y - 1], [bx, -50]], '#c9c0ae', 0.8);
      c.beginPath(); c.arc(bx, -51.5, 2.6, 0, TAU); fs(c, '#5c6670', 0.8);
    }
    c.beginPath(); c.rect(bx - half, y - 0.9, half * 2, 1.8); fs(c, '#c9c0ae', 0.7);
    if (pose === 'pulldown') return;
    var col = KIT ? KIT.col : '#c8372d';
    rect(c, bx - half + 0.5, y - pr, pw, pr * 2, 0.8); fs(c, col, 0.8); rect(c, bx + half - 0.5 - pw, y - pr, pw, pr * 2, 0.8); fs(c, col, 0.8);
  }
  function limb(c, pts, col, w) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = OL; c.lineWidth = (w + 1.8) * LWK; c.stroke();
    c.strokeStyle = col; c.lineWidth = w * LWK; c.stroke();
  }
  function dot(c, x, y, r, col) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = col || OL; c.fill(); }
  function arm(c, t, pose, col, hand, front) {
    var sx = front ? 2.5 + BUFF * 2.2 : -0.5 - BUFF * 3.4, pts, bell = false, shovel = null;
    if (pose === 'helm') pts = [[sx, -19], [sx + 5, -15.5], [sx + 9.5, -16.5 + (front ? 0 : 1.5)]];
    else if (pose === 'wave' && front) { var w = reduceMotion ? 0 : Math.sin(t * 9) * 2.2; pts = [[sx, -19], [sx + 4.5, -24], [sx + 6 + w, -30]]; }
    else if (pose === 'lift') {
      // alternating dumbbell curls: the forearm swings up round the elbow
      var ph = reduceMotion ? 0.6 : (Math.sin(t * 4.2 + (front ? 0 : Math.PI)) + 1) / 2, a = 0.35 + ph * 2.3, ex = sx + 1.2, ey = -13.2;
      pts = [[sx, -19], [ex, ey], [ex + Math.sin(a) * 6.4, ey + Math.cos(a) * 6.4]]; bell = true;
    }
    else if (pose === 'walk') { var sw = Math.sin(STEP) * (front ? 1 : -1) * 2.6; pts = [[sx, -19], [sx + 0.8 + sw * 0.6, -14], [sx + 1.2 + sw * 1.4, -10]]; }
    else if (pose === 'run') { var sr = Math.sin(STEP) * (front ? 1 : -1) * 3.4; pts = [[sx, -19], [sx + sr * 0.7, -14.5], [sx + sr * 0.7 + 3.4, -15.5]]; }
    else if (pose === 'circles') { var ca = (reduceMotion ? 0.5 : t * 6) + (front ? 0 : Math.PI); pts = [[sx, -19], [sx + Math.cos(ca) * 4.6, -19 + Math.sin(ca) * 4.6], [sx + Math.cos(ca) * 9, -19 + Math.sin(ca) * 9]]; }
    else if (pose === 'jump') pts = front ? [[sx, -19], [sx + 4.4, -22.5], [sx + 7, -27]] : [[sx, -19], [sx - 4.4, -21.5], [sx - 7.5, -25.5]];
    else if (pose === 'squat') pts = [[sx, -19], [sx - 3.2, -15], [sx + (front ? 2 : -1.5), -21.5]];
    else if (pose === 'deadlift') pts = [[sx, -19], [sx + 1, -14], [sx + 1.4, -9.2]];
    else if (pose === 'press') { var hy = -21 - EXPH * 15; pts = [[sx, -19], [sx + 3.6 - EXPH * 2, (-19 + hy) / 2 + 2.5 * (1 - EXPH)], [sx + 1.2, hy]]; }
    else if (pose === 'pulldown') { var py = -36 + EXPH * 12; pts = [[sx, -19], [sx + 1.4 + EXPH * 2.4, (-19 + py) / 2 + 2 * EXPH], [sx + 1.2, py]]; }
    else if (pose === 'reach') pts = [[sx, -19], [sx + 0.4, -26], [sx + 0.8, -33]];
    else if (pose === 'jacks') { var th = 1.3 - EXPH * 2.9, jx = Math.cos(th) * (front ? 1 : -1); pts = [[sx, -19], [sx + jx * 4.5, -19 + Math.sin(th) * 4.5], [sx + jx * 9, -19 + Math.sin(th) * 9]]; }
    else if (pose === 'swing') {
      var sa = -2.5 + EXPH * 3.2;
      pts = front ? [[sx, -19], [sx + Math.cos(sa) * 4.6, -19 + Math.sin(sa) * 4.6], [sx + Math.cos(sa) * 9, -19 + Math.sin(sa) * 9]] : [[sx, -19], [sx + 4, -21], [sx + 7.5, -23]];
    }
    else if (pose === 'punch') { var hit = reduceMotion ? 0 : Math.max(0, Math.sin(t * 7) * (front ? 1 : -1)); pts = [[sx, -19], [sx + 1.6 + hit * 3.4, -16.5 - hit * 2], [sx + 4 + hit * 6.5, -22.5 + hit * 0.5]]; }
    else if (pose === 'dig') { shovel = [[1, -23 + EXPH * 3], [14, 1 - EXPH * 10]]; var sk = front ? 0.62 : 0.3; pts = [[sx, -19], [sx + 2.4, -14.5], [lerp(shovel[0][0], shovel[1][0], sk), lerp(shovel[0][1], shovel[1][1], sk)]]; }
    else if (pose === 'drink' && front) pts = [[sx, -19], [sx + 3.8, -14 - EXPH * 3], [sx + 2.4 + EXPH * 1.4, -12 - EXPH * 12]];
    else pts = [[sx, -19], [sx + 2.2, -14], [sx + 3, -10]];
    if (shovel && front) {
      limb(c, shovel, '#a06a3a', 1.4);
      c.save(); c.translate(shovel[1][0], shovel[1][1]); c.rotate(Math.atan2(shovel[1][1] - shovel[0][1], shovel[1][0] - shovel[0][0]));
      rect(c, -1, -2.8, 7, 5.6, 2); fs(c, '#aab4bd', 1); c.restore();
    }
    limb(c, pts, col, 3.2 + BUFF * 2);
    if (BUFF > 0.15) { c.beginPath(); c.arc((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2, 1.6 + BUFF * 2.3, 0, TAU); c.fillStyle = col; c.fill(); }   // the biceps
    var e = pts[pts.length - 1];
    if (bell) {
      c.beginPath(); c.rect(e[0] - 4.2, e[1] - 0.8, 8.4, 1.6); fs(c, '#9aa3ad', 0.7);
      rect(c, e[0] - 5.6, e[1] - 2.9, 2.4, 5.8, 0.8); fs(c, '#2b2117', 0.7);
      rect(c, e[0] + 3.2, e[1] - 2.9, 2.4, 5.8, 0.8); fs(c, '#2b2117', 0.7);
    }
    if (front && BARS[pose]) {
      barbell(c, e[1], pose);   // across both hands
    }
    if (front && pose === 'swing') {
      var rx = e[0] + Math.cos(sa) * 9, ry = e[1] + Math.sin(sa) * 9;
      limb(c, [[e[0], e[1]], [e[0] + Math.cos(sa) * 5, e[1] + Math.sin(sa) * 5]], '#3a3f45', 0.9);
      c.beginPath(); c.ellipse(rx, ry, 3.4, 4.6, sa + Math.PI / 2, 0, TAU); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); c.strokeStyle = OL; c.lineWidth = 1 * LWK; c.stroke();
    }
    if (front && pose === 'drink') { rect(c, e[0] - 1.6, e[1] - 4.2, 3.4, 4.4, 0.6); fs(c, '#86d8f2', 0.8); }
    c.beginPath(); c.arc(e[0], e[1], 1.9, 0, TAU); fs(c, hand, 1);
  }
  function legs(c, col, boot) {
    if (AIR) {   // knees tucked in a jump
      [[-2.4, 0.6, -3.4, -4], [2.4, 5.6, 2.4, -2.6]].forEach(function (L) {
        limb(c, [[L[0], -9], [L[1], -6.4], [L[2], L[3]]], col, 3.4);
        rect(c, L[2] - 2.6, L[3] - 1, 5.4, 3, 1.2); fs(c, boot, 1);
      });
      return;
    }
    if (BEND || SPREAD) {
      // knees forward in a squat (the body is lowered, the feet stay on the floor); feet apart in a jumping jack
      var D = BEND * 5.5, fy = -2 - D, kx = 4.6 * BEND;
      [[-2.4, -1], [2.4, 1]].forEach(function (L) {
        var hx = L[0], fx = hx + L[1] * SPREAD * 3.6;
        limb(c, [[hx, -9], [(hx + fx) / 2 + kx, (-9 + fy) / 2], [fx, fy]], col, 3.4);
        rect(c, fx - 2.6, fy - 1, 5.4, 3, 1.2); fs(c, boot, 1);
      });
      return;
    }
    var a = WALK ? Math.sin(STEP) * 2.6 : 0, l1 = WALK ? Math.max(0, Math.cos(STEP)) * 1.4 : 0, l2 = WALK ? Math.max(0, -Math.cos(STEP)) * 1.4 : 0;
    limb(c, [[-2.4, -9], [-2.8 + a, -2 - l1]], col, 3.4); limb(c, [[2.4, -9], [2.8 - a, -2 - l2]], col, 3.4);
    rect(c, -6 + a, -3 - l1, 5.4, 3, 1.2); fs(c, boot, 1); rect(c, 0.6 - a, -3 - l2, 5.4, 3, 1.2); fs(c, boot, 1);
  }
  // Shoulders grow wider with training. The path is scaled, the outline is not.
  function broad(c, path) { c.save(); c.scale(1 + BUFF * 0.42, 1); path(); c.restore(); }
  function torso(c) { broad(c, function () { torsoPath(c); }); }
  function torsoPath(c) { c.beginPath(); c.moveTo(-6.5, -7.5); c.lineTo(-5.4, -19.5); c.quadraticCurveTo(0, -22.5, 5.4, -19.5); c.lineTo(6.5, -7.5); c.quadraticCurveTo(0, -6, -6.5, -7.5); c.closePath(); }
  var CREW_DRAW = {
    barman: function (c, t, pose) {
      var skin = '#b9805a', coat = '#c8372d';
      arm(c, t, pose, coat, skin, false);
      legs(c, '#2b3550', '#1b1410');
      torso(c); fs(c, coat, 1.4);
      c.beginPath(); c.moveTo(-1.6, -21); c.lineTo(1, -14.5); c.lineTo(3.4, -21); c.closePath(); fs(c, '#fff3d6', 1);
      rect(c, -6.2, -12.4, 12.4, 2.2); c.fillStyle = '#2b2117'; c.fill();
      rect(c, -0.6, -12.9, 2.6, 3.2, 0.6); fs(c, '#e0a326', 0.8);
      dot(c, -0.8, -27.6, 7.2, '#1b1410');
      c.beginPath(); c.arc(0.6, -27, 6.6, 0, TAU); fs(c, skin, 1.3);
      c.beginPath(); c.arc(0.9, -26.4, 5.3, 0.3, 2.7); c.strokeStyle = '#1b1410'; c.lineWidth = 2.2 * LWK; c.stroke();
      dot(c, 3.4, -27.9, 0.95); dot(c, 0.3, -27.9, 0.95);
      c.beginPath(); c.moveTo(-9, -31); c.quadraticCurveTo(0.6, -35.5, 10, -31); c.quadraticCurveTo(7, -41.5, 0.6, -40); c.quadraticCurveTo(-6, -41.5, -9, -31); c.closePath(); fs(c, '#1b1410', 1.2);
      c.beginPath(); c.moveTo(-8.2, -31.5); c.quadraticCurveTo(0.6, -35.7, 9.2, -31.5); c.strokeStyle = '#e0a326'; c.lineWidth = 1.1 * LWK; c.stroke();
      dot(c, 0.8, -37, 1.6, '#fff');
      arm(c, t, pose, coat, skin, true);
    },
    boa: function (c, t, pose) {
      var skin = '#f3cdb0', top = '#b3203a', hair = '#17131f', sw = reduceMotion ? 0 : Math.sin(t * 2.2 + STEP) * 0.9;
      // Salome, her snake, looks over her shoulder
      limb(c, [[-6, -9], [-11.5, -14], [-9.5, -21], [-13, -27 + sw * 0.5]], '#f6d9e2', 2.4);
      c.beginPath(); c.ellipse(-12.4, -28.6 + sw * 0.5, 3.5, 2.5, -0.2, 0, TAU); fs(c, '#f6d9e2', 1); dot(c, -11.2, -29.2 + sw * 0.5, 0.7);
      // hair down to the waist
      c.beginPath(); c.moveTo(-5.6, -32); c.quadraticCurveTo(-11 + sw, -20, -9 + sw, -7); c.lineTo(-1, -8.5); c.lineTo(4, -20); c.lineTo(3, -31); c.closePath(); fs(c, hair, 1.2);
      arm(c, t, pose, top, skin, false);
      legs(c, skin, top);
      torso(c); fs(c, top, 1.4);
      c.beginPath(); c.moveTo(-6.4, -12.4); c.lineTo(6.4, -12.4); c.lineTo(8.2, -4.4); c.quadraticCurveTo(0, -2.6, -8.2, -4.4); c.closePath(); fs(c, '#6a3d9a', 1.3);
      c.beginPath(); c.moveTo(-7.8, -5.8); c.quadraticCurveTo(0, -4, 7.8, -5.8); c.strokeStyle = '#e0a326'; c.lineWidth = 1.2 * LWK; c.stroke();
      rect(c, -6.4, -13.4, 12.8, 2.2, 0.6); fs(c, '#e0a326', 0.8);
      boaFace(c, skin, hair);
      arm(c, t, pose, top, skin, true);
    }
  };
  function boaFace(c, skin, hair) {
    c.beginPath(); c.arc(0.6, -27, 6.4, 0, TAU); fs(c, skin, 1.3);
    // a straight fringe, and a long lock down each side
    c.beginPath(); c.moveTo(-6.6, -20.5); c.lineTo(-6.6, -29); c.quadraticCurveTo(-5.4, -35.4, 0.8, -35.2); c.quadraticCurveTo(7.2, -35, 7.7, -29); c.lineTo(7.6, -22); c.lineTo(6, -22.4); c.lineTo(5.9, -29.4); c.lineTo(-3.4, -29.4); c.lineTo(-3.8, -20.8); c.closePath(); fs(c, hair, 1.1);
    [[0.4, -27.2], [3.8, -27.2]].forEach(function (e) { dot(c, e[0], e[1], 1.05, '#2b4fa8'); seg(c, [e[0] - 1.4, e[1] - 1.1], [e[0] + 1.3, e[1] - 1.3]); c.strokeStyle = OL; c.lineWidth = 0.8 * LWK; c.stroke(); });
    c.beginPath(); c.arc(2.3, -24.4, 1.1, 0.3, 2.8); c.strokeStyle = '#b3203a'; c.lineWidth = 0.9 * LWK; c.stroke();
    // golden snake earring
    c.beginPath(); c.moveTo(-4.4, -23.4); c.quadraticCurveTo(-6.6, -21.6, -4.6, -20.4); c.quadraticCurveTo(-2.8, -19.4, -4.6, -18); c.strokeStyle = '#e0a326'; c.lineWidth = 1.2 * LWK; c.stroke();
  }
  // Gym clothes.
  var GYM_DRAW = {
    barman: function (c, t, pose) {
      var skin = '#b9805a';
      arm(c, t, pose, skin, skin, false);
      legs(c, skin, '#f4f6f7');
      c.beginPath(); c.moveTo(-6.4, -12.6); c.lineTo(6.4, -12.6); c.lineTo(6.2, -6.4); c.lineTo(0.9, -6.4); c.lineTo(0, -8.8); c.lineTo(-0.9, -6.4); c.lineTo(-6.2, -6.4); c.closePath(); fs(c, '#22262b', 1.2);
      broad(c, function () { c.beginPath(); c.moveTo(-6.3, -11.4); c.lineTo(-6.6, -19); c.quadraticCurveTo(0, -22.8, 6.6, -19); c.lineTo(6.3, -11.4); c.quadraticCurveTo(0, -10.2, -6.3, -11.4); c.closePath(); }); fs(c, '#e0442f', 1.4);
      dot(c, 2.6, -16.4, 1.3, '#fff');
      dot(c, -0.8, -27.6, 7.2, '#1b1410');
      c.beginPath(); c.arc(0.6, -27, 6.6, 0, TAU); fs(c, skin, 1.3);
      c.beginPath(); c.arc(0.6, -27, 6.9, Math.PI * 1.02, Math.PI * 1.98); c.quadraticCurveTo(3, -29.6, -6.2, -27.8); c.closePath(); fs(c, '#1b1410', 1.2);
      c.beginPath(); c.moveTo(-6.2, -29.9); c.quadraticCurveTo(0.6, -33, 7.4, -29.7); c.strokeStyle = '#f26b1d'; c.lineWidth = 2.3 * LWK; c.stroke();
      c.beginPath(); c.arc(0.9, -26.4, 5.3, 0.3, 2.7); c.strokeStyle = '#1b1410'; c.lineWidth = 2.2 * LWK; c.stroke();
      dot(c, 3.4, -27.9, 0.95); dot(c, 0.3, -27.9, 0.95);
      arm(c, t, pose, skin, skin, true);
    },
    boa: function (c, t, pose) {
      var skin = '#f3cdb0', hair = '#17131f', sw = reduceMotion ? 0 : Math.sin(t * 5 + STEP) * 1.5;
      c.beginPath(); c.moveTo(-4, -33); c.quadraticCurveTo(-14, -31 + sw, -12 + sw, -13); c.quadraticCurveTo(-8, -20, -3, -27); c.closePath(); fs(c, hair, 1.2);
      arm(c, t, pose, skin, skin, false);
      legs(c, '#22262b', '#f4f6f7');
      broad(c, function () { c.beginPath(); c.moveTo(-6, -9); c.lineTo(-5.2, -19.5); c.quadraticCurveTo(0, -22, 5.2, -19.5); c.lineTo(6, -9); c.quadraticCurveTo(0, -7.6, -6, -9); c.closePath(); }); fs(c, '#b3203a', 1.4);
      rect(c, -6.2, -10.4, 12.4, 3.6, 1.2); fs(c, '#6a3d9a', 1.1);
      boaFace(c, skin, hair);
      arm(c, t, pose, skin, skin, true);
    }
  };
  // step is the walk cycle phase; outfit picks sea or gym clothes (default: the current world's).
  function drawCrew(c, id, x, y, s, t, pose, dir, step, outfit, kitBag) {
    var pK = KIT, pA = AIR, pW = WALK, pS = STEP, pO = OUTFIT, pE = EXPH, pB = BEND, pSp = SPREAD, run = pose === 'run';
    WALK = pose === 'walk' || run; STEP = run ? (reduceMotion ? 0 : t * 15) : (step || 0); if (outfit) OUTFIT = outfit;
    EXPH = reduceMotion ? 0.5 : (Math.sin(t * (SPD[pose] || 4)) + 1) / 2;
    BEND = pose === 'squat' ? EXPH : pose === 'deadlift' ? EXPH * 0.8 : 0;
    SPREAD = pose === 'jacks' ? EXPH : 0;
    KIT = kitBag || null; AIR = pose === 'jump';
    c.save(); c.translate(x, y); c.scale(s * dir, s);
    if (WALK) c.translate(0, -Math.abs(Math.cos(STEP)) * (run ? 1.6 : 0.8));
    if (BEND) c.translate(0, BEND * 5.5);
    if (pose === 'jacks') c.translate(0, -EXPH * 2.2);
    if (pose === 'reach' && !reduceMotion) c.rotate(Math.sin(t * 1.6) * 0.13);
    c.lineJoin = 'round'; c.lineCap = 'round';
    ((OUTFIT === 'gym' && GYM_DRAW[id]) || CREW_DRAW[id] || CREW_DRAW.barman)(c, t, pose);
    c.restore();
    WALK = pW; STEP = pS; OUTFIT = pO; EXPH = pE; BEND = pB; SPREAD = pSp; KIT = pK; AIR = pA;
  }

  /* ------------------------------------------------------------ pixel mode */
  // Pixel mode draws the same world into a small buffer, snaps every pixel to a fixed palette,
  // then scales it up without smoothing. Island names go on top, crisp, in a pixel font.
  var PAL = ['#123e6b', '#1b5e9a', '#2481c4', '#2c9fd8', '#45b8e8', '#7fd6f2', '#b8eef2', '#ffffff', '#fff4dc', '#f1e3c0',
    '#f5dc9c', '#e2bf7a', '#c99d57', '#d6a868', '#b98552', '#9a6234', '#7a4b28', '#5a3419', '#3b2612', '#2b2117', '#161014',
    '#a8dd78', '#7cc55a', '#5aa947', '#3f8a3c', '#2b5e33', '#8bb873', '#6c9a63', '#e4dccb', '#c9c0ae', '#a3acb1', '#7d8790',
    '#5d6673', '#3a3f45', '#2d3b45', '#ff8a7a', '#e8574a', '#c8372d', '#8e2a24', '#f29b38', '#e0a326', '#ffcf3f', '#fff0a8',
    '#3a73c4', '#2f9fa8', '#4fe0ff', '#86d8f2', '#e8b796', '#b9805a', '#9cc3dc',
    '#f26b1d', '#e7c28c', '#3d9a5b', '#d0603f', '#22262b', '#eef2f4', '#d5dce1'];
  var LUT = null;
  function buildLut() {
    var P = PAL.map(hexRgb), n = P.length;
    LUT = new Uint32Array(32768);
    for (var r = 0; r < 32; r++) for (var g = 0; g < 32; g++) for (var b = 0; b < 32; b++) {
      var R = r * 8 + 4, G = g * 8 + 4, B = b * 8 + 4, best = 0, bd = Infinity;
      for (var i = 0; i < n; i++) {
        var p = P[i], dr = R - p[0], dg = G - p[1], db = B - p[2], rm = (R + p[0]) / 2;
        var d = (512 + rm) * dr * dr + 1024 * dg * dg + (767 - rm) * db * db;
        if (d < bd) { bd = d; best = i; }
      }
      var c = P[best];
      LUT[(r << 10) | (g << 5) | b] = ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
    }
  }
  function quantize(g, w, h, keepAlpha) {
    if (!LUT) buildLut();
    var img = g.getImageData(0, 0, w, h), d = new Uint32Array(img.data.buffer), L = LUT;
    for (var i = 0, n = d.length; i < n; i++) {
      var c = d[i];
      if (keepAlpha && (c >>> 24) < 110) { d[i] = 0; continue; }
      d[i] = L[((c & 0xf8) << 7) | ((c >>> 6) & 0x3e0) | ((c >>> 19) & 0x1f)];
    }
    g.putImageData(img, 0, 0);
  }
  var lcv = null, lctx = null, LW = 0, LH = 0, PXD = 3, ZL = 1;
  function setupPixel() {
    if (!lcv) { lcv = doc.createElement('canvas'); lctx = lcv.getContext('2d', { willReadFrequently: true }); }
    PXD = Math.max(2, Math.round((W < 700 ? 2.5 : 3) * DPR));
    LW = Math.ceil(canvas.width / PXD); LH = Math.ceil(canvas.height / PXD);
    lcv.width = LW; lcv.height = LH;
  }
  // Paint something small (a portrait, a preview), pixelated when asked.
  var smallBuf = null, smallG = null;
  function paintSmall(cv, draw, S, ink) {
    var c = cv.getContext('2d'), w = cv.width, h = cv.height, old = LWK;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    if (ink) { LWK = 1.6; draw(c); LWK = old; c.setTransform(1, 0, 0, 1, 0, 0); inkSmall(c, w, h); return; }
    if (!S) { LWK = 1; draw(c); LWK = old; return; }
    if (!smallBuf) { smallBuf = doc.createElement('canvas'); smallG = smallBuf.getContext('2d', { willReadFrequently: true }); }
    var bw = Math.ceil(w / S), bh = Math.ceil(h / S);
    smallBuf.width = bw; smallBuf.height = bh;
    smallG.setTransform(1 / S, 0, 0, 1 / S, 0, 0); LWK = 1.5; draw(smallG); LWK = old;
    quantize(smallG, bw, bh, true);
    c.imageSmoothingEnabled = false; c.drawImage(smallBuf, 0, 0, bw * S, bh * S);
  }

  /* ------------------------------------------------------------ anime mode */
  // Anime draws the painted world as usual, then one WebGL pass turns the frame into ink and screentone:
  // light is cut into a few hard bands (cel shading), colours get a little punchier, hard edges get
  // inked, and darker tones become halftone dots, like a printed manga page.
  var inkCv = null, gl = null, inkTex = null, inkU = {}, inkFailed = false;
  var INK_VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  var INK_FS = [
    'precision mediump float;',
    'uniform sampler2D img;uniform vec2 res;uniform float pitch;varying vec2 uv;',
    'const vec3 Y=vec3(.299,.587,.114);',
    'void main(){',
    '  vec3 c=texture2D(img,uv).rgb;',
    '  float v=max(c.r,max(c.g,c.b));',
    // cel shading: snap brightness to six bands, keep the hue, push the colour a little
    '  float vq=floor(v*6.+.5)/6.;',
    '  vec3 col=c*(vq/max(v,.001));',
    '  col=clamp(vec3(vq)-(vec3(vq)-col)*1.18,0.,1.);',
    // screentone: darker tones get dots on a 45 degree grid, bigger where it is darker
    '  vec2 q=mat2(.7071,-.7071,.7071,.7071)*(gl_FragCoord.xy/pitch);',
    '  float d=length(fract(q)-.5);',
    '  float tone=clamp((.64-v)/.42,0.,1.);',
    '  float rad=.48*sqrt(tone);',
    '  float dotm=(1.-smoothstep(rad-.07,rad+.07,d))*step(.001,tone);',
    '  col=mix(col,col*.42,dotm);',
    // ink: hard edges in the original frame, and anything already near black
    '  vec2 px=1./res;',
    '  float gx=dot(texture2D(img,uv+vec2(px.x,0.)).rgb-texture2D(img,uv-vec2(px.x,0.)).rgb,Y);',
    '  float gy=dot(texture2D(img,uv+vec2(0.,px.y)).rgb-texture2D(img,uv-vec2(0.,px.y)).rgb,Y);',
    '  float e=smoothstep(.26,.46,length(vec2(gx,gy)));',
    '  vec3 INK=vec3(.08,.06,.09);',
    '  col=mix(col,INK,max(e*.8,step(v,.14)));',
    // paper white
    '  col=mix(col,vec3(1.,.99,.97),step(.95,v)*step(max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)),.08));',
    '  gl_FragColor=vec4(col,1.);',
    '}'].join('\n');
  function setupInk() {
    if (gl) return true;
    if (inkFailed) return false;
    try {
      inkCv = doc.createElement('canvas'); inkCv.id = 'ink'; inkCv.setAttribute('aria-hidden', 'true');
      canvas.parentNode.insertBefore(inkCv, canvas.nextSibling);
      gl = inkCv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false });
      if (!gl) throw new Error('no webgl');
      var sh = function (type, src) {
        var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
        return o;
      };
      var pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, INK_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, INK_FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      inkTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, inkTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      inkU.res = gl.getUniformLocation(pr, 'res'); inkU.pitch = gl.getUniformLocation(pr, 'pitch');
      inkCv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; inkFailed = true; html.classList.add('no-ink'); });
      return true;
    } catch (err) {
      inkFailed = true; gl = null;
      if (inkCv && inkCv.parentNode) inkCv.parentNode.removeChild(inkCv);
      inkCv = null; html.classList.add('no-ink');
      return false;
    }
  }
  function inkPass() {
    if (inkCv.width !== canvas.width || inkCv.height !== canvas.height) {
      inkCv.width = canvas.width; inkCv.height = canvas.height; gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.bindTexture(gl.TEXTURE_2D, inkTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
    gl.uniform2f(inkU.res, canvas.width, canvas.height);
    gl.uniform1f(inkU.pitch, 5 * DPR);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // The same look on the CPU, for small canvases (portraits, previews, the crew badge).
  function inkSmall(g, w, h) {
    var img = g.getImageData(0, 0, w, h), d = img.data, P = 4.2, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var i = (y * w + x) * 4; if (d[i + 3] < 24) continue;
      var r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, v = Math.max(r, gg, b);
      if (v <= 0.14) { d[i] = 20; d[i + 1] = 15; d[i + 2] = 23; continue; }
      var vq = Math.floor(v * 6 + 0.5) / 6, k = vq / v;
      r = clamp(vq - (vq - r * k) * 1.18, 0, 1); gg = clamp(vq - (vq - gg * k) * 1.18, 0, 1); b = clamp(vq - (vq - b * k) * 1.18, 0, 1);
      var tone = clamp((0.64 - v) / 0.42, 0, 1);
      if (tone > 0) {
        var u = (x + y) * 0.7071 / P, t = (x - y) * 0.7071 / P, fu = u - Math.floor(u) - 0.5, ft = t - Math.floor(t) - 0.5;
        if (Math.sqrt(fu * fu + ft * ft) < 0.48 * Math.sqrt(tone)) { r *= 0.42; gg *= 0.42; b *= 0.42; }
      }
      d[i] = r * 255; d[i + 1] = gg * 255; d[i + 2] = b * 255;
    }
    g.putImageData(img, 0, 0);
  }
  // Manga speed lines from the edges of the screen when moving fast.
  function drawSpeedLines(t) {
    var top = G.maxv, k = clamp((Math.abs(ship.v) - top * 0.8) / (top * 0.7), 0, 1);   // a hint at full speed, strong on a long autopilot run
    if (k < 0.04 || reduceMotion) return;
    var cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2 + 30, m = Math.min(W, H), R2 = rng(Math.floor(t * 14) * 7 + 3), i;
    ctx.save(); ctx.fillStyle = '#141016';
    for (i = 0; i < 120; i++) {
      if (R2() > k * 0.85 + 0.15) continue;
      var a = (i + R2() * 0.9) / 120 * TAU, len = (0.12 + R2() * 0.24) * m * (0.7 + 0.5 * k), w = 0.6 + R2() * 1.8;
      var ca = Math.cos(a), sa = Math.sin(a), x0 = cx + ca * R, y0 = cy + sa * R, x1 = cx + ca * (R - len), y1 = cy + sa * (R - len);
      ctx.beginPath(); ctx.moveTo(x0 - sa * w, y0 + ca * w); ctx.lineTo(x0 + sa * w, y0 - ca * w); ctx.lineTo(x1, y1); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- state */
  var canvas = doc.getElementById('sea'), mainCtx = canvas.getContext('2d', { alpha: false }), ctx = mainCtx;
  var W = 0, H = 0, DPR = 1, zoom = 1, quality = 1;
  var zoomBase = 1, zoomMul = 1, zoomTo = 1;   // the camera zooms in when you arrive somewhere
  var arrival = null;            // the arrival scene in the gym; at sea see assets/shore.js
  var ship = { x: 1420, y: 1580, h: -0.5, v: 0, vx: 0, vy: 0, turn: 0, heel: 0, brace: 0, wheel: 0, step: 0, z: 0, vz: 0, dir: 1, sail: 1, wake: [], route: [] };
  var cam = { x: ship.x, y: ship.y };
  var auto = null;                  // autopilot target {x, y, isle, fast}
  var keys = {};
  var mode = 'intro';               // intro | sail | panel | chart
  var openId = null;
  var T = 0, last = 0;
  var particles = [], spray = [];
  var hintShown = true;
  var pixel = false, anime = false, style = 'painted', crewId = 'barman';
  var STYLES = ['painted', 'pixel', 'anime'], STYLE_NAME = { painted: 'Painted', pixel: 'Pixel art', anime: 'Anime' };
  var visited = {};
  try { (JSON.parse(localStorage.getItem('uptime.visited') || '[]') || []).forEach(function (id) { if (TOUR.indexOf(id) >= 0) visited[id] = 1; }); } catch (e) { }
  function saveVisited() { try { localStorage.setItem('uptime.visited', JSON.stringify(Object.keys(visited))); } catch (e) { } }
  function saveTrip() {
    try { sessionStorage.setItem('uptime.trip.' + G.id, JSON.stringify({ x: ship.x, y: ship.y, h: ship.h, route: ship.route.slice(-300) })); } catch (e) { }
  }
  function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  var el = {
    intro: doc.getElementById('intro'), setSail: doc.getElementById('set-sail'),
    panel: doc.getElementById('panel'), panelIsle: doc.getElementById('panel-isle'), panelBody: doc.getElementById('panel-body'),
    panelClose: doc.getElementById('panel-close'), panelNext: doc.getElementById('panel-next'), panelBack: doc.getElementById('panel-back'),
    chart: doc.getElementById('chart'), chartMap: doc.getElementById('chart-map'), chartList: doc.getElementById('chart-list'),
    chartOpen: doc.getElementById('open-chart'), chartClose: doc.getElementById('chart-close'),
    land: doc.getElementById('land'), landName: doc.getElementById('land-name'),
    compass: doc.getElementById('compass'), needle: doc.getElementById('needle'), nextName: doc.getElementById('next-name'), nextDist: doc.getElementById('next-dist'),
    foundN: doc.getElementById('found-n'), foundOf: doc.getElementById('found-of'), foundBar: doc.getElementById('found-bar'),
    hint: doc.getElementById('hint'), jump: doc.getElementById('jump'), toast: doc.getElementById('toast'),
    crewBtn: doc.getElementById('open-crew'), crewBadge: doc.getElementById('crew-badge'),
    styleBtn: doc.getElementById('toggle-style'), styleLabel: doc.getElementById('style-label'),
    arrive: doc.getElementById('arrive'), arriveKick: doc.getElementById('arrive-kick'), arriveTitle: doc.getElementById('arrive-title'),
    arriveLine: doc.getElementById('arrive-line'), arriveCues: doc.getElementById('arrive-cues'), arriveStatus: doc.getElementById('arrive-status'),
    arriveBar: doc.getElementById('arrive-bar'), arriveGo: doc.getElementById('arrive-go'),
    modeBtn: doc.getElementById('open-mode'), gate: doc.getElementById('gate'), introCard: doc.querySelector('.intro-card'), changeMode: doc.getElementById('change-mode')
  };
  el.foundOf.textContent = TOUR.length;

  /* ------------------------------------------------------------- geometry */
  // How far the ship or the lifter keeps from a place, by direction. Behind a place it is as far as its
  // tallest part reaches up the screen, so nobody ends up hidden behind a tower or a rack.
  function margin(th, is) {
    var m = G.margin(th), up = -Math.sin(th);
    return up <= 0.2 ? m : Math.max(m, lerp(m, (is.back || 0) / SQ + 8, clamp((up - 0.2) / 0.5, 0, 1)));
  }
  function edge(is, th) { return is.shape.f(th) * (is.ek || (is.rock ? 1.04 : 1.1)); }
  function relTh(is, x, y) { return Math.atan2((y - is.y) / SQ, x - is.x); }
  function distSq(is, x, y) { return Math.hypot(x - is.x, (y - is.y) / SQ); }
  function dockPoint(is, fromX, fromY) {
    var th = relTh(is, fromX, fromY);
    if (G.dockTh) th = G.dockTh(th);
    var rr = edge(is, th) + margin(th, is) + 26;
    return { x: is.x + Math.cos(th) * rr, y: is.y + Math.sin(th) * rr * SQ };
  }
  function headingTo(x, y) { return Math.atan2((y - ship.y) / SQ, x - ship.x); }
  function nearIsle() {
    var best = null, bd = 1e9;
    ISLES.forEach(function (is) {
      var th = relTh(is, ship.x, ship.y), d = distSq(is, ship.x, ship.y) - edge(is, th) - margin(th, is);
      if (d < G.near && d < bd) { bd = d; best = is; }
    });
    return best;
  }
  function nextIsle() {
    for (var i = 0; i < TOUR.length; i++) if (!visited[TOUR[i]]) return byId[TOUR[i]];
    return null;
  }
  function hitIsle(wx, wy) {
    for (var i = ISLES.length - 1; i >= 0; i--) {
      var is = ISLES[i], th = relTh(is, wx, wy);
      if (distSq(is, wx, wy) < edge(is, th) * 1.08) return is;
      if (Math.abs(wx - is.x) < is.r * 0.55 && wy < is.y && wy > is.y - is.r * SQ - is.h - is.tall * 0.9) return is;
    }
    return null;
  }

  /* -------------------------------------------------------------- resize */
  var lastScale = 0, labelW = {};
  function resize(force) {
    W = innerWidth; H = innerHeight;
    var base = Math.min(devicePixelRatio || 1, W < 700 ? 1.75 : 2);
    if (anime) base = Math.min(base, 1.5);   // the ink pass reads the whole frame every tick
    DPR = base > 1 ? Math.max(1, base * quality) : base;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    zoomBase = clamp(Math.min(W / 1300, H / 820), 0.52, 1.05) * (G && G.zoom || 1);   // the gym is seen from closer than the sea
    zoom = zoomBase * zoomMul;
    var s;
    if (pixel) { setupPixel(); s = zoomBase * DPR / PXD; }
    else s = Math.max(1, Math.min(2, DPR) * zoomBase * 1.05);
    // pixel sprites must match the buffer exactly; painted ones only need repainting on a big change
    if (force || !lastScale || (pixel ? Math.abs(s - lastScale) > 1e-6 : Math.abs(s - lastScale) / lastScale > 0.2)) { spriteScale = s; lastScale = s; paintAll(); }
  }

  /* ------------------------------------------------------------ crew & style */
  // Three looks for the same world: painted, pixel art and anime. P steps through them.
  function nextStyle() { return STYLES[(STYLES.indexOf(style) + 1) % STYLES.length]; }
  function setStyle(st, init) {
    if (STYLES.indexOf(st) < 0) st = 'painted';
    if (!init && st === style) return;
    style = st; pixel = st === 'pixel'; anime = st === 'anime';
    LWK = pixel ? 1.7 : anime ? 1.9 : 1;
    html.classList.toggle('pixel', pixel); html.classList.toggle('anime', anime);
    if (anime) setupInk();
    var nx = nextStyle();
    el.styleLabel.textContent = STYLE_NAME[nx];
    el.styleBtn.setAttribute('aria-label', 'Switch to ' + STYLE_NAME[nx].toLowerCase() + ' (P)');
    var r = doc.querySelector('input[name="style"][value="' + st + '"]'); if (r) r.checked = true;
    try { localStorage.setItem('uptime.style', st); } catch (e) { }
    if (doc.fonts && doc.fonts.load) {
      if (pixel) doc.fonts.load('600 18px "Pixelify Sans"').then(function () { labelW = {}; }, function () { });
      if (anime) doc.fonts.load('400 18px "Dela Gothic One"').then(function () { labelW = {}; }, function () { });
    }
    drawBadge();
    if (!init) { resize(true); drawPortraits(); toast(STYLE_NAME[st] + '. Press P for ' + STYLE_NAME[nx].toLowerCase() + '.'); }
  }
  function setCrew(id, init) {
    if (OLD_CREW.hasOwnProperty(id)) id = OLD_CREW[id];
    if (!CREW.hasOwnProperty(id)) id = 'barman';
    crewId = id;
    var r = doc.querySelector('input[name="crew"][value="' + id + '"]'); if (r) r.checked = true;
    try { localStorage.setItem('uptime.crew', id); } catch (e) { }
    drawBadge(); drawPortraits(); drawPreviews();
    if (!init) toast(G.text.crew(CREW[id]));
  }
  var portraits = [].slice.call(doc.querySelectorAll('canvas[data-crew]'));
  function drawPortrait(only, t) {
    portraits.forEach(function (cv) {
      var me = cv.getAttribute('data-crew');
      if (only && me !== only) return;
      paintSmall(cv, function (c) { drawCrew(c, me, cv.width / 2 - 2, cv.height - 6, cv.height / 45, t || 0, me === crewId ? 'wave' : 'idle', 1); }, 0, anime);
    });
  }
  function drawPortraits() { drawPortrait(null, T); }
  function drawBadge() {
    var cv = el.crewBadge; if (!cv) return;
    var s = cv.height / 25;
    paintSmall(cv, function (c) { drawCrew(c, crewId, cv.width / 2 - s, cv.height + 15 * s, s, 0, 'idle', 1); }, pixel ? 3 : 0, anime);
  }
  var demo = { h: 0.42, v: 230, heel: -0.05, brace: 0.38, wheel: 0 };
  function drawPreviews() {
    if (!G) return;
    [].forEach.call(doc.querySelectorAll('canvas[data-style]'), function (cv) {
      var ps = cv.getAttribute('data-style');
      paintSmall(cv, function (c) { G.preview(c, cv.width, cv.height, T); }, ps === 'pixel' ? 3 : 0, ps === 'anime');
    });
  }
  function seaPreview(c, w, h) {
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#46bdeb'); g.addColorStop(1, '#2a98d4');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.2 * LWK; c.lineCap = 'round';
    [[0.16, 0.3], [0.82, 0.22], [0.12, 0.84], [0.88, 0.7]].forEach(function (p) { var x = p[0] * w, y = p[1] * h; c.beginPath(); c.moveTo(x - 12, y + 2); c.quadraticCurveTo(x - 5, y - 4, x, y); c.quadraticCurveTo(x + 5, y - 4, x + 12, y + 2); c.stroke(); });
    var sc = h / 150;
    c.save(); c.translate(w * 0.47, h * 0.84); c.scale(sc, sc); drawShip(c, 1.2, demo, crewId, 'helm'); c.restore();
  }
  // A plain page, for the mode picker.
  function pagePreview(c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#eceff1'; c.fillRect(0, 0, w, h * 0.13);
    c.fillStyle = '#1d1f23'; c.fillRect(w * 0.08, h * 0.045, w * 0.18, h * 0.045);
    var y = h * 0.25;
    c.fillRect(w * 0.08, y, w * 0.62, h * 0.075); c.fillRect(w * 0.08, y + h * 0.1, w * 0.44, h * 0.075);
    c.fillStyle = '#c7ccd1';
    for (var i = 0; i < 4; i++) c.fillRect(w * 0.08, y + h * (0.24 + i * 0.075), w * (i === 3 ? 0.5 : 0.82), h * 0.03);
    c.fillStyle = '#1d1f23'; c.fillRect(w * 0.08, h * 0.84, w * 0.2, h * 0.08);
    c.strokeStyle = '#c7ccd1'; c.lineWidth = 2; c.strokeRect(w * 0.31, h * 0.84, w * 0.2, h * 0.08);
  }
  function drawModePics() {
    [].forEach.call(doc.querySelectorAll('canvas[data-mode-pic]'), function (cv) {
      var m = cv.getAttribute('data-mode-pic'), Wd = WORLDS[m], o = OUTFIT;
      paintSmall(cv, function (c) {
        if (!Wd) { pagePreview(c, cv.width, cv.height); return; }
        OUTFIT = Wd.outfit; Wd.preview(c, cv.width, cv.height, 1.1); OUTFIT = o;
      }, 0);
    });
  }
  // The 3D mode picker (assets/picker3d.js) loads only when the gate shows, and only where it
  // will run well. Everyone else, and anyone who turns motion off, keeps the flat pictures.
  var p3d = null, p3dState = q.get('p3d') === '0' ? 'off' : '';
  function want3D() {
    if (p3dState === 'off') return false;
    if (q.get('p3d') === '1') return true;
    var n = navigator;
    if (reduceMotion || (n.connection && n.connection.saveData)) return false;
    if ((n.hardwareConcurrency && n.hardwareConcurrency < 4) || (n.deviceMemory && n.deviceMemory < 3)) return false;
    return true;
  }
  function flatPics() { p3dState = 'off'; html.classList.remove('p3d'); drawModePics(); }
  function gatePics() {
    if (!want3D()) { html.classList.remove('p3d'); drawModePics(); return; }
    html.classList.add('p3d');
    [].forEach.call(doc.querySelectorAll('canvas[data-mode-pic]'), function (cv) { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); });
    if (p3d) { p3d.show(); return; }
    if (p3dState === 'loading') return;
    p3dState = 'loading';
    var s = doc.createElement('script');
    s.src = 'assets/picker3d.js'; s.async = true;
    s.onerror = flatPics;
    s.onload = function () {
      p3d = window.UptimePicker3D ? window.UptimePicker3D({
        host: doc.querySelector('.game'), gate: function () { return el.gate; }, force: q.get('p3d') === '1',
        slots: function () { return [].slice.call(doc.querySelectorAll('canvas[data-mode-pic]')); },
        open: function () { return mode === 'intro' && !el.intro.hidden && !el.gate.hidden; },
        style: function () { return style; }, fail: function () { p3d = null; flatPics(); }
      }) : null;
      if (!p3d) { flatPics(); return; }
      p3dState = 'ready';
      if (!el.gate.hidden) p3d.show();
    };
    doc.head.appendChild(s);
  }
  function openCrew() {
    if (mode === 'arrive') cancelArrival();
    if (mode === 'panel') closePanel();
    if (mode === 'shore') shore.off();
    if (mode === 'chart') closeChart(true);
    mode = 'intro'; keys = {}; auto = null;
    el.intro.classList.remove('leaving'); el.intro.hidden = false;
    el.gate.hidden = true; el.introCard.hidden = false; el.intro.setAttribute('aria-labelledby', 'intro-h');
    drawPortraits();
    setTimeout(function () { var r = doc.querySelector('input[name="crew"]:checked'); if (r) r.focus({ preventScroll: true }); }, 60);
  }
  // The mode picker: sea, gym, or the plain page. It sits in the intro dialog, in place of the intro card.
  function showGate() {
    if (mode === 'arrive') cancelArrival();
    if (mode === 'panel') closePanel();
    if (mode === 'shore') shore.off();
    if (mode === 'chart') closeChart(true);
    mode = 'intro'; keys = {}; auto = null;
    el.intro.classList.remove('leaving'); el.intro.hidden = false;
    el.gate.hidden = false; el.introCard.hidden = true;
    el.toast.classList.remove('on');
    el.intro.setAttribute('aria-labelledby', 'gate-h');
    el.intro.scrollTop = 0;
    gatePics();
    setTimeout(function () { var b = el.gate.querySelector('[data-mode="' + G.id + '"]'); if (b) b.focus({ preventScroll: true }); }, 60);
  }
  function pickMode(id) {
    try { localStorage.setItem('uptime.mode', id); } catch (e) { }
    setWorld(id);
    el.gate.hidden = true; el.introCard.hidden = false;
    el.intro.setAttribute('aria-labelledby', 'intro-h');
    el.intro.scrollTop = 0;
    drawPortraits();
    setTimeout(function () { el.setSail.focus({ preventScroll: true }); }, 60);
  }

  /* -------------------------------------------------------------- input */
  var KEYMAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (growth.isOpen()) { if (e.code === 'KeyK' && !e.repeat) growth.hide(); return; }   // Escape is the dialog's own
    var k = KEYMAP[e.code], inField = e.target && e.target.tagName === 'INPUT';
    if (e.code === 'KeyP' && !e.repeat) { setStyle(nextStyle()); e.preventDefault(); return; }
    if (mode === 'intro') {
      if (!el.gate.hidden) { if (e.code === 'Escape') { pickMode(G.id); e.preventDefault(); } return; }
      if (e.code === 'Escape') { startSailing(); e.preventDefault(); return; }
      if (k && !inField) startSailing();   // arrows on a radio button pick an option instead
      else return;
    }
    if (mode === 'arrive') {
      var onBtn = e.target && e.target.closest && e.target.closest('button, a'); if (onBtn === el.arriveGo) onBtn = null;
      if (e.code === 'Escape') { cancelArrival(); e.preventDefault(); return; }
      if (e.code === 'KeyE' || ((e.code === 'Enter' || e.code === 'Space') && !onBtn)) { finishArrival(); e.preventDefault(); return; }
      if (k) cancelArrival(); else return;   // steering away calls the visit off
    }
    if (e.code === 'KeyR' && !e.repeat && G.ashore && mode !== 'chart') { repair.call(); e.preventDefault(); return; }
    if (e.code === 'Escape' && mode !== 'shore') {
      if (mode === 'chart') { closeChart(); e.preventDefault(); }
      else if (mode === 'panel') { closePanel(); e.preventDefault(); }
      return;
    }
    if (e.code === 'KeyK' && !e.repeat) { growth.show(); e.preventDefault(); return; }
    if (e.code === 'KeyM') { mode === 'chart' ? closeChart() : openChart(); e.preventDefault(); return; }
    if (mode === 'panel' && k && e.code.indexOf('Key') === 0) closePanel();
    if (mode === 'shore') { if (shore.key(e, k)) e.preventDefault(); return; }
    if (mode !== 'sail') return;
    if (k) { keys[k] = 1; e.preventDefault(); return; }
    var onButton = e.target && e.target.closest && e.target.closest('button, a, input');
    if (e.code === 'Space' && G.jump && !onButton) { if (!e.repeat) G.jump(); dropHint(); e.preventDefault(); return; }
    if (e.code === 'KeyE' || ((e.code === 'Enter' || e.code === 'Space') && !onButton)) {
      var n = nearIsle(); if (n) { startArrival(n.id); e.preventDefault(); }
    }
  });
  addEventListener('keyup', function (e) { var k = KEYMAP[e.code]; if (k) keys[k] = 0; });
  addEventListener('blur', function () { keys = {}; });

  // On touch the jump button acts on the press, not the release. Keyboard presses arrive as a click.
  function tapJump() { if (mode === 'sail' && G.jump) { G.jump(); dropHint(); } }
  el.jump.addEventListener('pointerdown', function (e) { e.preventDefault(); tapJump(); });
  el.jump.addEventListener('click', function (e) { if (e.detail === 0) tapJump(); });
  // A chip clicked with the mouse gives focus back, so Space jumps instead of pressing it again.
  [].forEach.call(doc.querySelectorAll('.hud-btns button'), function (b) { b.addEventListener('click', function (e) { if (e.detail > 0) b.blur(); }); });

  var pressing = false;
  function toWorld(cx, cy) { return { x: (cx - W / 2) / zoom + cam.x, y: (cy - H / 2) / zoom + cam.y }; }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode === 'intro') return;
    if (mode === 'arrive') { finishArrival(); return; }
    if (mode === 'panel') { closePanel(); }
    var B = G.bounds, p = toWorld(e.clientX, e.clientY);
    if (mode === 'shore') { shore.tap(p.x, p.y); return; }
    if (mode !== 'sail') return;
    var is = hitIsle(p.x, p.y);
    if (is) { sailTo(is.id); pressing = false; return; }
    auto = { x: clamp(p.x, B.x0, B.x1), y: clamp(p.y, B.y0, B.y1), born: T };
    pressing = true; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    dropHint();
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = toWorld(e.clientX, e.clientY);
    if (pressing && auto && !auto.isle) { var B = G.bounds; auto.x = clamp(p.x, B.x0, B.x1); auto.y = clamp(p.y, B.y0, B.y1); return; }
    if (e.pointerType === 'mouse') canvas.style.cursor = (mode === 'sail' && hitIsle(p.x, p.y)) || mode === 'shore' ? 'pointer' : 'crosshair';
  });
  function release() { pressing = false; }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });

  /* ------------------------------------------------------------- actions */
  function dropHint() { if (hintShown) { hintShown = false; el.hint.classList.add('gone'); } }
  function sailTo(id) {
    var is = byId[id]; if (!is) return;
    if (mode === 'shore') { shore.leave(function () { sailTo(id); }); return; }
    var p = dockPoint(is, ship.x, ship.y), via = G.booth ? wayRound(is) : null;
    auto = { x: p.x, y: p.y, isle: id, fast: Math.hypot(p.x - ship.x, p.y - ship.y) > 700, born: T, via: via };
    dropHint();
  }
  // Stations are entered from the front. Coming from behind, walk round the nearer side first.
  function wayRound(is) {
    var dx = ship.x - is.x, side = is.r + 95;
    if (ship.y > is.y + edge(is, Math.PI / 2) * SQ || Math.abs(dx) > side) return null;
    return { x: is.x + (dx < 0 ? -side : side), y: is.y + 20 };
  }
  function startSailing() {
    if (mode !== 'intro') return;
    mode = 'sail';
    el.intro.classList.add('leaving');
    setTimeout(function () { if (mode !== 'intro') el.intro.hidden = true; el.intro.classList.remove('leaving'); }, 430);
    try { sessionStorage.setItem('uptime.sailing', '1'); } catch (e) { }
    canvas.focus && canvas.focus();
  }
  // Arriving: the camera zooms in. At sea one of the crew goes ashore to dig (assets/shore.js). In the gym the lifter does
  // the station's exercise while a card says how to do it, then the panel opens with the work.
  function sharpen(is) {
    if (pixel) { paintIsle(is); return; }   // pixel sprites must match the small buffer
    var s0 = spriteScale; spriteScale = Math.min(5, s0 * Math.max(zoomTo, 1.2)); paintIsle(is); spriteScale = s0;
  }
  function startArrival(id, docked) {
    var is = byId[id]; if (!is) return;
    if (G.booth && !docked && !reduceMotion && Math.sin(relTh(is, ship.x, ship.y)) < 0.35) { sailTo(id); return; }   // walk round to the front first
    if (reduceMotion) { if (G.booth) growth.train(id); openIsle(id); return; }   // no exercise to watch, but the visit still counts
    if (mode === 'chart') closeChart(true);
    if (G.ashore) { shore.land(is); lastNear = null; return; }
    var first = !visited[id], a = G.arrival(is, first);
    mode = 'arrive'; auto = null; keys = {};
    if (G.enter) G.enter(is);
    var lead = G.lead();   // the walk in comes before the first rep
    arrival = { id: id, t0: T, dur: lead + a.reps * a.per + 0.25, reps: a.reps, per: a.per, lead: lead, status: a.status };
    el.arriveKick.textContent = a.kick; el.arriveTitle.textContent = a.title;
    el.arriveLine.textContent = a.line || ''; el.arriveLine.hidden = !a.line;
    el.arriveCues.innerHTML = '';
    (a.cues || []).forEach(function (q) { var li = doc.createElement('li'); li.textContent = q; el.arriveCues.appendChild(li); });
    el.arriveCues.hidden = !(a.cues && a.cues.length);
    el.arriveBar.style.width = '0%';
    arriveTick();
    el.arrive.hidden = false; el.land.hidden = true; lastNear = null; html.classList.add('arriving');
    framePlace(is);
    sharpen(is);
    setTimeout(function () { if (mode === 'arrive') el.arriveGo.focus({ preventScroll: true }); }, 40);
  }
  // Fit the whole place between the top controls and the card (or, in the gym, beside the open panel).
  var shot = null;
  function framePlace(is) {
    var D = edge(is, Math.PI / 2) * SQ, up = D + is.back + 14, down = D + is.h + 14, wide = W > 760, half = is.r + 25;
    var x0 = 0, x1 = W, y0 = wide ? 76 : 60, y1 = H - 20, most = G.arriveZoom;
    if (mode === 'arrive') y1 = H - el.arrive.offsetHeight - 44;
    else if (wide) { x1 = W - el.panel.offsetWidth; y1 = H - 90; most = G.panelZoom; }
    else { y1 = Math.max(y0 + 80, H - el.panel.offsetHeight - 8); most = G.panelZoom; }
    zoomTo = clamp(Math.min((y1 - y0) / (up + down), (x1 - x0 - 24) / (half * 2)) / zoomBase, 0.4, most);
    shot = { x: is.x, y: is.y + (down - up) / 2, sx: W / 2 - (x0 + x1) / 2, sy: H / 2 - (y0 + y1) / 2 };
  }
  function arriveTick() {
    if (!arrival) return;
    var a = arrival, on = T - a.t0, p = clamp(on / a.dur, 0, 1), say;
    if (on < a.lead) say = 'Get set';
    else say = a.status.replace('{n}', Math.min(a.reps, 1 + Math.floor((on - a.lead) / a.per))).replace('{of}', a.reps);
    el.arriveBar.style.width = (p * 100).toFixed(1) + '%';
    el.arriveStatus.textContent = say;
  }
  function finishArrival() {
    if (mode !== 'arrive' || !arrival) return;
    var id = arrival.id; el.arrive.hidden = true; arrival = null; html.classList.remove('arriving');
    openIsle(id);
  }
  function cancelArrival() {
    if (mode !== 'arrive') return;
    if (G.leave) G.leave();
    el.arrive.hidden = true; arrival = null; zoomTo = 1; mode = 'sail'; html.classList.remove('arriving');
  }
  var lastFocus = null;
  function openIsle(id) {
    var is = byId[id]; if (!is) return;
    if (mode === 'chart') closeChart(true);
    if (mode === 'arrive') { el.arrive.hidden = true; arrival = null; html.classList.remove('arriving'); }
    if (G.enter) G.enter(is, true);   // opened straight from a link or the map: already in place
    if (mode === 'intro') { el.intro.hidden = true; }
    mode = 'panel'; openId = id; auto = null; keys = {};
    lastFocus = doc.activeElement;
    el.panelIsle.innerHTML = '';
    var b = doc.createElement('b'); b.textContent = is.name;
    var s = doc.createElement('small'); s.textContent = is.kicker;
    el.panelIsle.appendChild(b); el.panelIsle.appendChild(s);
    el.panelBody.innerHTML = '';
    var clone = is.sec.cloneNode(true);
    clone.removeAttribute('id'); clone.removeAttribute('aria-labelledby');
    clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    var hd = clone.querySelector('h2, h3'); if (hd) hd.id = 'panel-title';
    var lo = clone.querySelector('.lore'); if (lo && G.lore && G.lore[id]) lo.textContent = G.lore[id];
    el.panelBody.appendChild(growth.strip(id, !visited[id]));
    el.panelBody.appendChild(clone);
    el.panelBody.scrollTop = 0;
    var first = !visited[id];
    visited[id] = 1; saveVisited(); updateFound();
    var nx = nextIsle();
    el.panelNext.textContent = nx ? G.text.go + ' ' + nx.name : G.text.home;
    el.panel.hidden = false;
    shore.pause();
    if (G.booth) framePlace(is); else if (!shore.on()) zoomTo = W > 760 ? G.panelZoom : G.panelZoom * 0.9;
    if (!shore.on()) sharpen(is);
    el.land.hidden = true;
    setTimeout(function () { el.panelClose.focus({ preventScroll: true }); }, 30);
    try { history.replaceState(null, '', '#' + id); } catch (e) { }
    if (first) {
      var at = shore.on() ? shore.spotAt() : { x: is.x, y: is.y - is.h - 30 };
      burst(at.x, at.y);
      var n = Object.keys(visited).length;
      if (n === ISLES.length) toast(G.text.complete);
      else toast(G.text.found + ': ' + is.name + ' (' + n + ' of ' + ISLES.length + ')');
    }
  }
  function closePanel() {
    if (mode !== 'panel') return;
    if (G.leave) G.leave();
    el.panel.hidden = true; mode = 'sail'; openId = null; zoomTo = 1;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    if (shore.on()) { shore.resume(); return; }   // still on the island, next to the chest
    if (lastFocus && lastFocus.focus && lastFocus !== doc.body) lastFocus.focus({ preventScroll: true });
  }
  function updateFound() {
    var n = Object.keys(visited).length;
    el.foundN.textContent = n;
    el.foundBar.style.width = (n / ISLES.length * 100) + '%';
  }
  var toastTimer;
  function toast(msg) {
    el.toast.textContent = msg; el.toast.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, 2600);
  }
  function burst(x, y) {
    var cols = ['#ffcf3f', '#c8372d', '#4fe0ff', '#7ddc7a', '#fff'];
    for (var i = 0; i < 46; i++) {
      var a = Math.random() * 6.2832, sp = 120 + Math.random() * 220;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 260, life: 1.4 + Math.random() * 0.6, age: 0, c: cols[i % cols.length], r: Math.random() * 6.28 });
    }
  }

  el.setSail.addEventListener('click', startSailing);
  el.panelClose.addEventListener('click', closePanel);
  el.panelBack.addEventListener('click', closePanel);
  el.panelNext.addEventListener('click', function () {
    var nx = nextIsle() || byId.home; closePanel(); sailTo(nx.id);
  });
  el.land.addEventListener('click', function () { var n = nearIsle(); if (n) startArrival(n.id); });
  el.arriveGo.addEventListener('click', finishArrival);
  el.compass.addEventListener('click', function () {
    if (mode === 'intro') startSailing();
    if (mode === 'arrive') cancelArrival();
    if (mode === 'panel') closePanel();
    var nx = nextIsle() || byId.home; sailTo(nx.id);
  });
  el.chartOpen.addEventListener('click', function () { mode === 'chart' ? closeChart() : openChart(); });
  el.chartClose.addEventListener('click', function () { closeChart(); });
  el.chart.addEventListener('click', function (e) { if (e.target === el.chart) closeChart(); });
  el.crewBtn.addEventListener('click', openCrew);
  el.modeBtn.addEventListener('click', showGate);
  el.changeMode.addEventListener('click', showGate);
  // picking a mode dives into its diorama first, when the 3D picker is on
  [].forEach.call(doc.querySelectorAll('#gate a[data-mode]'), function (a) {
    a.addEventListener('click', function (e) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (p3d && p3d.dive(a.getAttribute('data-mode'), function () { location.href = a.href; })) e.preventDefault();
    });
  });
  [].forEach.call(doc.querySelectorAll('#gate button[data-mode]'), function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-mode'); if (p3d && p3d.dive(id, function () { pickMode(id); })) return; pickMode(id); }); });
  el.styleBtn.addEventListener('click', function () { setStyle(nextStyle()); });
  [].forEach.call(doc.querySelectorAll('input[name="crew"]'), function (r) { r.addEventListener('change', function () { if (r.checked) setCrew(r.value); }); });
  [].forEach.call(doc.querySelectorAll('input[name="style"]'), function (r) { r.addEventListener('change', function () { if (r.checked) setStyle(r.value); }); });

  /* --------------------------------------------------------------- chart */
  var chartSvg, chartShip, chartRoute, chartMarks = {};
  function buildChart() {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(NS, 'svg');
    var o = G.ocean || 0;
    svg.setAttribute('viewBox', [-o, -o, WORLD.w + o * 2, WORLD.h + o * 2].join(' '));
    svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', G.chart.label);
    var CH = G.chart, s = CH.decor() +
      '<polyline id="chart-route" fill="none" stroke="#c8372d" stroke-width="10" stroke-dasharray="24 22" stroke-linecap="round" stroke-linejoin="round" points=""/>';
    ISLES.forEach(function (is) {
      s += '<g class="isle-g" tabindex="0" role="button" data-id="' + is.id + '" aria-label="' + G.text.go + ' ' + is.name.replace(/"/g, '') + '">' +
        '<path d="' + svgPath(is.shape.pts, CH.outer, is.x, is.y) + '" fill="' + CH.fill[0] + '" stroke="#3b2612" stroke-width="7"/>' +
        '<path d="' + svgPath(is.shape.pts, CH.inner, is.x, is.y) + '" fill="' + (CH.innerFill ? CH.innerFill(is) : CH.fill[1]) + '" stroke="#3b2612" stroke-width="4"/>' +
        '<text x="' + is.x + '" y="' + Math.round(is.y + is.r * (is.a || 1) * SQ * 1.15 + 80) + '" text-anchor="middle" font-family="' + CH.font + '" font-size="' + (G.ocean ? 96 : 78) + '" fill="#2b2117">' + is.name.replace(/&/g, '&amp;') + '</text>' +
        '<g class="mark" transform="translate(' + is.x + ' ' + is.y + ')"></g></g>';
    });
    s += CH.icon + CH.over;
    svg.innerHTML = s;
    el.chartMap.appendChild(svg);
    chartSvg = svg; chartShip = svg.querySelector('#chart-ship'); chartRoute = svg.querySelector('#chart-route');
    svg.querySelectorAll('.isle-g').forEach(function (g) {
      chartMarks[g.getAttribute('data-id')] = g.querySelector('.mark');
      var go = function () { var id = g.getAttribute('data-id'); closeChart(); sailTo(id); };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    svg.addEventListener('click', function (e) {
      if (e.target.closest('.isle-g')) return;
      var p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), B = G.bounds;
      closeChart();
      auto = { x: clamp(p.x, B.x0, B.x1), y: clamp(p.y, B.y0, B.y1), fast: Math.hypot(p.x - ship.x, p.y - ship.y) > 700, born: T };
    });
    ISLES.forEach(function (is, i) {
      var li = doc.createElement('li'), b = doc.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span class="tick" aria-hidden="true">' + (i + 1) + '</span><span><b></b><small></small></span>';
      b.querySelector('b').textContent = is.name; b.querySelector('small').textContent = is.kicker;
      b.addEventListener('click', function () { closeChart(); sailTo(is.id); });
      li.appendChild(b); el.chartList.appendChild(li); is.li = li;
    });
  }
  function openChart() {
    if (mode === 'intro') startSailing();
    if (mode === 'arrive') cancelArrival();
    if (mode === 'panel') closePanel();
    if (mode === 'shore') shore.off();
    if (!chartSvg) buildChart();
    ISLES.forEach(function (is) {
      var seen = !!visited[is.id];
      chartMarks[is.id].innerHTML = seen ? '<path d="M-40-40L40 40M40-40L-40 40" stroke="#c8372d" stroke-width="22" stroke-linecap="round"/>' : '';
      is.li.classList.toggle('seen', seen);
      is.li.querySelector('.tick').textContent = seen ? '\u2713' : (TOUR.indexOf(is.id) + 1);
    });
    var deg = G.chart.rotate === false ? 0 : Math.atan2(Math.sin(ship.h) * SQ, Math.cos(ship.h)) * 180 / Math.PI;
    chartShip.setAttribute('transform', 'translate(' + Math.round(ship.x) + ' ' + Math.round(ship.y) + ') rotate(' + deg.toFixed(1) + ')');
    chartRoute.setAttribute('points', ship.route.map(function (p) { return Math.round(p[0]) + ',' + Math.round(p[1]); }).join(' ') + ' ' + Math.round(ship.x) + ',' + Math.round(ship.y));
    var fix = chartSvg.querySelector('#chart-fix'), bt = repair.boat();
    if (fix) fix.setAttribute('transform', 'translate(' + Math.round(bt.x) + ' ' + Math.round(bt.y) + ')');
    mode = 'chart'; keys = {};
    lastFocus = doc.activeElement;
    el.chart.hidden = false;
    setTimeout(function () { el.chartClose.focus({ preventScroll: true }); }, 30);
  }
  function closeChart(silent) {
    if (mode !== 'chart') return;
    el.chart.hidden = true; mode = 'sail';
    if (!silent && lastFocus && lastFocus.focus && lastFocus !== doc.body) lastFocus.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- update */
  // The heading that takes p by (dx, dy) while keeping off whatever is in between.
  function steerRound(p, dx, dy, goalId) {
    var d = Math.hypot(dx, dy) || 1, tx = dx / d, ty = dy / d;
    ISLES.forEach(function (is) {
      if (is.id === goalId) return;
      var th = relTh(is, p.x, p.y), gap = distSq(is, p.x, p.y) - edge(is, th) - margin(th, is);
      if (gap < 220) {
        var nx = Math.cos(th), ny = Math.sin(th), push = (220 - gap) / 220;
        var gx = -ny, gy = nx;
        if (tx * gx + ty * gy < 0) { gx = -gx; gy = -gy; }   // slide round on the side the target is on
        var into = -(tx * nx + ty * ny);
        if (into > 0) { tx += nx * into * push * 1.1 + gx * push * 0.7; ty += ny * into * push * 1.1 + gy * push * 0.7; }
      }
    });
    // and round the small things: rocks and the serpent at sea, kit and robots in the gym
    var clear = G.booth ? 60 : 130;
    G.obstacles().forEach(function (o) {
      var ox = p.x - o.x, oy = (p.y - o.y) / SQ, od = Math.hypot(ox, oy) || 1, gap = od - o.r;
      if (gap > clear || d < 60) return;
      ox /= od; oy /= od;
      var into = -(tx * ox + ty * oy), push = clamp((clear - gap) / clear, 0, 1), gx = -oy, gy = ox;
      if (into <= 0) return;
      if (tx * gx + ty * gy < 0) { gx = -gx; gy = -gy; }
      tx += ox * into * push + gx * push * 0.9; ty += oy * into * push + gy * push * 0.9;
    });
    return Math.atan2(ty / SQ, tx);
  }
  // The ship sails like a ship: it has a heading and a speed, turns at a limited rate (faster when moving),
  // gathers way slowly, coasts when left alone, heels into turns and with the wind, and makes less way into the wind.
  function update(dt) {
    zoomMul += (zoomTo - zoomMul) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 2.4));
    zoom = zoomBase * zoomMul;
    if (mode === 'arrive' && arrival && T - arrival.t0 > arrival.dur) { growth.train(arrival.id); finishArrival(); }   // skipping ahead opens the work but builds no muscle
    var ix = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), iy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    var steering = mode === 'sail', want = null, thr = 0, best = G.top ? G.top() : G.maxv, top = best, fast = false;
    if (steering && (ix || iy)) { want = Math.atan2(iy, ix); thr = 1; auto = null; dropHint(); }
    else if (steering && auto) {
      if (auto.via && Math.hypot(auto.via.x - ship.x, auto.via.y - ship.y) < 50) auto.via = null;
      var goal = auto.via || auto, dx = goal.x - ship.x, dy = goal.y - ship.y, d = Math.hypot(dx, dy) || 1;
      // held up by something for a while: use the place if it is in reach, otherwise give up
      if (auto.lx === undefined || Math.hypot(ship.x - auto.lx, ship.y - auto.ly) > 14) { auto.lx = ship.x; auto.ly = ship.y; auto.lt = T; }
      var held = T - auto.lt > 0.7;
      fast = !!auto.fast; top = best * (fast ? 1.7 : 1);
      var near = auto.isle && !auto.via && (d < (G.booth ? 26 : 160) || held) && nearIsle() === byId[auto.isle];
      if (T - auto.born > 30 || (held && (auto.tries || 0) > 5)) auto = null;
      else if ((!auto.isle && d < 36) || near) {
        var arrived = auto.isle; auto = null;
        if (arrived) startArrival(arrived, true);
      } else {
        want = steerRound(ship, dx, dy, auto.isle);
        // wedged in a corner: step off to one side for a moment, then the other
        if (held && !(auto.dodge > T)) { auto.tries = (auto.tries || 0) + 1; auto.dodge = T + 0.7 + auto.tries * 0.2; auto.side = auto.tries % 2 ? 1 : -1; auto.lt = T; }
        if (auto.dodge > T) want += 1.7 * auto.side;
        thr = auto.via ? 1 : Math.min(1, d / (G.booth ? 90 : 260));
        if (!G.booth && d < 300 && Math.abs(angDiff(want, ship.h)) > 1.2) thr *= 0.45;   // tight turn near the target: ease off rather than circle
      }
    }
    G.move(dt, want, thr, top, fast);

    // keep off the land
    var hit = false;
    ISLES.forEach(function (is) {
      // the bow sticks out ahead of the centre, so keep further off when pointing at the shore
      var th = relTh(is, ship.x, ship.y), bow = Math.max(0, -Math.cos(ship.h - th)) * G.bow;
      var lim = edge(is, th) + margin(th, is) + bow, d = distSq(is, ship.x, ship.y);
      if (d < lim) {
        if (G.bump) G.bump(th, true);
        ship.x = is.x + Math.cos(th) * lim; ship.y = is.y + Math.sin(th) * lim * SQ; hit = true;
      }
    });
    if (G.collide && G.collide(dt)) hit = true;
    if (hit) ship.v *= Math.exp(-dt * 2.5);
    var B = G.bounds, sx = clamp(ship.x, B.x0, B.x1), sy = clamp(ship.y, B.y0, B.y1);
    if (G.atEnd && (sx !== ship.x || sy !== ship.y)) G.atEnd();
    ship.x = sx; ship.y = sy;
    if (G.trail) G.trail(dt);
    var lr = ship.route[ship.route.length - 1];
    if (!lr || Math.hypot(ship.x - lr[0], ship.y - lr[1]) > 60) { ship.route.push([ship.x, ship.y]); if (ship.route.length > 600) ship.route.shift(); }

    // camera: lead the ship a little, and slide over when a panel covers part of the screen
    var ox = 0, oy = 0, fx = ship.x, fy = ship.y - G.camLift;
    if (shot && (mode === 'arrive' || (mode === 'panel' && G.booth))) { fx = shot.x; fy = shot.y; ox = shot.sx / zoom; oy = shot.sy / zoom; }
    else if (shore.on()) {
      var wk = shore.at(), is0 = shore.isle(), pan = mode === 'panel';
      fx = lerp(is0.x, wk.x, 0.65); fy = lerp(is0.y - is0.h, wk.y - 16, 0.65);
      if (!pan) oy = 62 / zoom; else if (W > 760) ox = Math.min(470, W) / 2 / zoom; else oy = H * 0.36 / zoom;
    }
    else if (mode === 'panel' && byId[openId]) {
      var oi = byId[openId]; fx = (oi.x + ship.x) / 2; fy = (oi.y - oi.h - 30 + ship.y) / 2;
      if (W > 760) ox = Math.min(470, W) / 2 / zoom; else oy = H * 0.36 / zoom;
    }
    var lead = reduceMotion ? 0 : 0.35;
    var cx = fx + ship.vx * lead + ox, cy = fy + ship.vy * lead + oy;
    var ck = 1 - Math.exp(-dt * 3);
    cam.x += (cx - cam.x) * ck; cam.y += (cy - cam.y) * ck;
    var hw = W / 2 / zoom, hh = H / 2 / zoom;
    var out = G.ocean || 0, bw = WORLD.w + out * 2, bh = WORLD.h + out * 2;
    cam.x = hw * 2 > bw ? WORLD.w / 2 : clamp(cam.x, hw - out - 120, WORLD.w + out - hw + 120 + ox);
    cam.y = hh * 2 > bh ? WORLD.h / 2 : clamp(cam.y, hh - out - 160, WORLD.h + out - hh + 120 + oy);

    ship.sail += ((shore.on() && !shore.leaving() ? 0.1 : 1) - ship.sail) * (1 - Math.exp(-dt * 2.6));   // furled while the captain is ashore
    shore.tick(dt);
    if (G.tick) G.tick(dt);
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.age += dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99; p.r += dt * 8;
      if (p.age > p.life) particles.splice(i, 1);
    }
  }

  /* ---------------------------------------------------------------- render */
  var WAVE_B = 6, crestCv = null;
  function crest() {
    if (crestCv) return crestCv;
    crestCv = doc.createElement('canvas'); crestCv.width = 144; crestCv.height = 32;
    var g = crestCv.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(6, 27); g.quadraticCurveTo(44, -10, 72, 18); g.quadraticCurveTo(100, -10, 138, 27); g.stroke();
    return crestCv;
  }
  // Where the sea ends: water pours over the edge into the dark.
  function drawEnd(t, x0, y0, x1, y1) {
    var X0 = -OCEAN, Y0 = -OCEAN, X1 = WORLD.w + OCEAN, Y1 = WORLD.h + OCEAN;
    if (x0 >= X0 && y0 >= Y0 && x1 <= X1 && y1 <= Y1) return;
    ctx.fillStyle = '#0b1a33';
    if (y0 < Y0) ctx.fillRect(x0, y0, x1 - x0, Y0 - y0);
    if (y1 > Y1) ctx.fillRect(x0, Y1, x1 - x0, y1 - Y1);
    if (x0 < X0) ctx.fillRect(x0, y0, X0 - x0, y1 - y0);
    if (x1 > X1) ctx.fillRect(X1, y0, x1 - X1, y1 - y0);
    var i, j, C = 46, tt = reduceMotion ? 0 : t, L = Math.max(x0, X0), Rr = Math.min(x1, X1), Tp = Math.max(y0, Y0), Bt = Math.min(y1, Y1);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (i = Math.floor(x0 / C); i <= x1 / C; i++) for (j = Math.floor(y0 / C); j <= y1 / C; j++) {
      var h = hash(i, j, 71), sx = (i + h) * C, sy = (j + hash(i, j, 72)) * C;
      if (h < 0.4 && (sx < X0 - 40 || sx > X1 + 40 || sy < Y0 - 30 || sy > Y1 + 90)) { var q0 = 1 + h * 4; ctx.fillRect(sx, sy, q0, q0); }
    }
    // the near side falls straight down, the other sides roll away
    if (y1 > Y1) for (i = Math.floor(L / 14); i * 14 < Rr; i++) {
      var a = hash(i, 1, 73), len = 50 + a * 60 + Math.sin(tt * 3 + i * 1.7) * 8;
      ctx.fillStyle = a < 0.35 ? '#bfeaf7' : a < 0.7 ? '#5fb9e2' : '#2f8ac4'; ctx.fillRect(i * 14, Y1 - 2, 14.5, len);
    }
    // foam boiling along the lip
    function lip(from, to, at, upright) {
      for (var n = Math.floor(from / 17); n * 17 < to; n++) {
        var b = hash(n, 2, 74), r = 9 + b * 8 + Math.sin(tt * 2.4 + b * 20) * 3, off = (hash(n, 3, 75) - 0.5) * 12, x = upright ? at + off : n * 17, y = upright ? n * 17 : at + off;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
      }
    }
    ctx.fillStyle = 'rgba(240,251,255,.95)'; ctx.beginPath();
    if (y1 > Y1) lip(L, Rr, Y1, false);
    if (y0 < Y0) lip(L, Rr, Y0, false);
    if (x0 < X0) lip(Tp, Bt, X0, true);
    if (x1 > X1) lip(Tp, Bt, X1, true);
    ctx.fill();
  }
  function drawWater(t, x0, y0, x1, y1) {
    var i, j, k, X0 = -OCEAN, Y0 = -OCEAN, X1 = WORLD.w + OCEAN, Y1 = WORLD.h + OCEAN;
    ctx.fillStyle = pixel ? '#2c9fd8' : '#38afe2'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);   // the light from above is a CSS layer over the canvas
    // off the chart the water fades to deep blue
    function deepen(ax, ay, bx, by, rx, ry, rw, rh) {
      var g = ctx.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(14,60,110,0)'); g.addColorStop(1, 'rgba(14,60,110,.6)');
      ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
    }
    if (x0 < 200) deepen(200, 0, X0, 0, x0, y0, 200 - x0, y1 - y0);
    if (x1 > WORLD.w - 200) deepen(WORLD.w - 200, 0, X1, 0, WORLD.w - 200, y0, x1 - WORLD.w + 200, y1 - y0);
    if (y0 < 200) deepen(0, 200, 0, Y0, x0, y0, x1 - x0, 200 - y0);
    if (y1 > WORLD.h - 200) deepen(0, WORLD.h - 200, 0, Y1, x0, WORLD.h - 200, x1 - x0, y1 - WORLD.h + 200);
    // soft light patches
    var C = 520;
    for (i = Math.floor(x0 / C) - 1; i <= Math.ceil(x1 / C); i++) for (j = Math.floor(y0 / C) - 1; j <= Math.ceil(y1 / C); j++) {
      var h1 = hash(i, j, 11), h2 = hash(i, j, 12);
      if (h1 > 0.55) continue;
      ctx.drawImage(blobLight, (i + h1) * C + Math.sin(t * 0.2 + h2 * 6) * 30 - 220, (j + h2) * C - 220, 440, 440);
    }
    // wave crests, batched into a few paths by brightness
    var CW = 130, tt = reduceMotion ? t * 0.3 : t, ia = Math.floor(x0 / CW), ib = Math.ceil(x1 / CW), ja = Math.floor(y0 / CW), jb = Math.ceil(y1 / CW);
    if (pixel) {
      var u = 1 / ZL, lo = [], hi = [];
      for (i = ia; i <= ib; i++) for (j = ja; j <= jb; j++) {
        var a = hash(i, j, 1), b = hash(i, j, 2), c = hash(i, j, 3), step = Math.floor(((tt / 3.4 + c) % 1) * 5);
        if (step === 0 || step === 4) continue;
        var px = Math.round((i + a) * CW / u) * u, py = Math.round((j + b) * CW / u) * u, w = (2 + Math.round(a * 2) + (step === 2 ? 1 : 0)) * u;
        (step === 2 ? hi : lo).push(px, py, w);
      }
      ctx.fillStyle = '#7fd6f2';
      for (k = 0; k < lo.length; k += 3) { ctx.fillRect(lo[k] - lo[k + 2], lo[k + 1], lo[k + 2] * 2, u); ctx.fillRect(lo[k] - u, lo[k + 1] - u, u * 2, u); }
      ctx.fillStyle = '#ffffff';
      for (k = 0; k < hi.length; k += 3) { ctx.fillRect(hi[k] - hi[k + 2], hi[k + 1], hi[k + 2] * 2, u); ctx.fillRect(hi[k] - u, hi[k + 1] - u, u * 2, u); }
      return;
    }
    var buckets = [], spk = [];
    for (k = 0; k < WAVE_B; k++) buckets.push([]);
    for (i = ia; i <= ib; i++) for (j = ja; j <= jb; j++) {
      var a2 = hash(i, j, 1), b2 = hash(i, j, 2), c2 = hash(i, j, 3);
      var wx = (i + a2) * CW, wy = (j + b2) * CW, ph = (tt / 3.4 + c2) % 1, al = Math.sin(ph * Math.PI);
      buckets[Math.min(WAVE_B - 1, al * WAVE_B | 0)].push(wx, wy, 10 + ph * 12 + a2 * 6, al);
      if (c2 > 0.72) {
        var spv = Math.max(0, Math.sin((tt * 0.9 + a2 * 7) * 2.2));
        if (spv > 0.05) spk.push(wx + 40, wy + 34, 2 + spv * 3.5);
      }
    }
    // one crest is painted once, then stamped: far cheaper than stroking every curve in every frame
    var cv = crest();
    for (k = 0; k < WAVE_B; k++) {
      var L = buckets[k]; if (!L.length) continue;
      ctx.globalAlpha = (k + 0.5) / WAVE_B * 0.6;
      for (var m = 0; m < L.length; m += 4) ctx.drawImage(cv, L[m] - L[m + 2] - 2, L[m + 1] - 1 - 4 * L[m + 3], L[m + 2] * 2 + 4, 5 + 4 * L[m + 3]);
    }
    ctx.globalAlpha = 1;
    if (spk.length) {
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath();
      for (k = 0; k < spk.length; k += 3) { var sx = spk[k], sy = spk[k + 1], s = spk[k + 2]; ctx.moveTo(sx, sy - s); ctx.lineTo(sx + s * 0.35, sy); ctx.lineTo(sx, sy + s); ctx.lineTo(sx - s * 0.35, sy); ctx.closePath(); }
      ctx.fill();
    }
  }
  function drawFoam(is, t) {
    ctx.save();
    var k = 1.13 + Math.sin(t * 1.4 + is.seed) * 0.015;
    ctx.beginPath(); trace(ctx, is.shape.pts, k * (is.rock ? 0.96 : 1), is.x, is.y);
    ctx.setLineDash([16, 12]); ctx.lineDashOffset = -t * 14;
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3.2 * LWK; ctx.stroke();
    var p = (t * 0.35 + is.seed * 0.1) % 1;
    ctx.setLineDash([]);
    ctx.beginPath(); trace(ctx, is.shape.pts, 1.16 + p * 0.22, is.x, is.y);
    ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - p) * 0.45).toFixed(3) + ')'; ctx.lineWidth = 2.2 * LWK; ctx.stroke();
    ctx.restore();
  }
  function drawIsle(is, t) {
    if (G.under) G.under(ctx, is, t);
    var b = is.spriteBox;
    ctx.drawImage(is.sprite, is.x + b.x, is.y + b.y, b.w, b.h);
    ctx.save(); ctx.translate(is.x, is.y - is.h);
    G.fx(ctx, is, reduceMotion ? t * 0.4 : t);
    if (visited[is.id]) G.mark(ctx, is, t);   // a flag (or a medal) on places you've been to
    ctx.restore();
  }
  function drawRock(r, t) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.scale(r.s, r.s);
    var p = (t * 0.4 + r.seed % 7 / 7) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - p) * 0.6).toFixed(3) + ')'; ctx.lineWidth = 2 * LWK;
    ctx.beginPath(); ctx.ellipse(0, 4, 34 + p * 22, (34 + p * 22) * SQ * 0.7, 0, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = 'rgba(200,250,240,.35)'; ctx.beginPath(); ctx.ellipse(0, 4, 40, 18, 0, 0, 6.2832); ctx.fill();
    var R = rng(r.seed);
    puffs(ctx, [[-10, -2, 14 + R() * 4], [10, 0, 11 + R() * 4], [0, -10, 10 + R() * 3]], '#a3acb1', 1.4);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-6, -14, 4, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  function drawSerpent(t) {
    ctx.save(); ctx.translate(SERPENT.x, SERPENT.y);
    for (var i = 0; i < 3; i++) {
      var x = -150 + i * 70, bob = Math.sin(t * 2 + i * 1.2) * 5;
      ctx.beginPath(); ctx.moveTo(x - 24, 4); ctx.quadraticCurveTo(x, -50 + bob, x + 24, 4); ctx.closePath(); fs(ctx, '#4fa36a', 2.2);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.2 * LWK; ctx.beginPath(); ctx.ellipse(x, 4, 30, 7, 0, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    var hb = Math.sin(t * 1.6) * 6;
    ctx.beginPath(); ctx.moveTo(60, 4); ctx.quadraticCurveTo(66, -70 + hb, 96, -76 + hb); ctx.quadraticCurveTo(122, -76 + hb, 118, -58 + hb); ctx.quadraticCurveTo(96, -56 + hb, 84, 4); ctx.closePath(); fs(ctx, '#4fa36a', 2.2);
    ctx.beginPath(); ctx.arc(102, -68 + hb, 3.2, 0, 6.2832); ctx.fillStyle = OL; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.2 * LWK; ctx.beginPath(); ctx.ellipse(72, 4, 22, 6, 0, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(43,33,23,.55)'; ctx.font = pixel ? '600 40px "Pixelify Sans", monospace' : '400 46px "Pirata One", Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Here be dragons', -20, 90);
    ctx.restore();
  }
  // A Kelvin wake: two arms spreading at about 20 degrees either side of the track, with churned water down the middle.
  function drawWake() {
    var wk = ship.wake, n = wk.length, i; if (n < 2) return;
    ctx.save(); ctx.lineCap = 'round';
    for (var side = -1; side <= 1; side += 2) {
      var prev = null;
      for (i = 0; i < n; i++) {
        var p = wk[i], age = (T - p.t) / WAKE_LIFE, spread = (9 + age * WAKE_LIFE * p.v * 0.36) * K;
        var x = p.x - Math.sin(p.h) * spread * side, y = p.y + Math.cos(p.h) * spread * side * SQ;
        if (prev) {
          ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - age) * 0.62).toFixed(2) + ')';
          ctx.lineWidth = (1.6 + (1 - age) * 2) * LWK;
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(x, y); ctx.stroke();
        }
        prev = [x, y];
      }
    }
    for (i = 0; i < n; i++) {
      var q = wk[i], a = (T - q.t) / WAKE_LIFE, j1 = hash(q.t * 100 | 0, 1, 5) - 0.5, j2 = hash(q.t * 100 | 0, 2, 5) - 0.5;
      var r = (5 + a * 15) * K * (0.7 + Math.abs(j1)), ox = -Math.sin(q.h) * j2 * 10 * K, oy = Math.cos(q.h) * j2 * 10 * K * SQ;
      ctx.fillStyle = 'rgba(255,255,255,' + ((1 - a) * 0.22).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(q.x + ox, q.y + oy, r, r * SQ * 0.7, q.h * SQ, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawSpray() {
    if (!spray.length) return;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath();
    for (var i = 0; i < spray.length; i++) { var p = spray[i], r = 0.9 + 1.4 * (1 - p.age / 0.8); ctx.moveTo(p.x + r, p.y - p.z); ctx.arc(p.x, p.y - p.z, r, 0, TAU); }
    ctx.fill();
  }
  function drawTarget(t) {
    if (!auto || auto.isle) return;
    var p = (t * 1.2) % 1;
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + (1 - p).toFixed(3) + ')'; ctx.lineWidth = 3 * LWK;
    ctx.beginPath(); ctx.ellipse(auto.x, auto.y, 10 + p * 26, (10 + p * 26) * 0.5, 0, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = '#c8372d'; ctx.lineWidth = 4 * LWK; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(auto.x - 8, auto.y - 5); ctx.lineTo(auto.x + 8, auto.y + 5); ctx.moveTo(auto.x + 8, auto.y - 5); ctx.lineTo(auto.x - 8, auto.y + 5); ctx.stroke();
    ctx.restore();
  }
  var GULLS = [];
  (function () { var R = rng(77); for (var i = 0; i < 6; i++) GULLS.push({ cx: R() * WORLD.w, cy: R() * WORLD.h, r: 200 + R() * 300, w: 0.12 + R() * 0.1, ph: R() * 6 }); })();
  function gullPos(g, t) { return { x: g.cx + Math.cos(t * g.w + g.ph) * g.r, y: g.cy + Math.sin(t * g.w + g.ph) * g.r * 0.6 }; }
  function drawGulls(t, shadow) {
    GULLS.forEach(function (g, i) {
      var p = gullPos(g, t), f = Math.sin(t * 7 + i) * 5, dir = -Math.sin(t * g.w + g.ph) >= 0 ? 1 : -1;
      ctx.save();
      if (shadow) { ctx.translate(p.x + 40, p.y + 120); ctx.globalAlpha = 0.18; }
      else ctx.translate(p.x, p.y);
      ctx.scale(dir, 1);
      ctx.strokeStyle = shadow ? '#0c3b5e' : '#fff'; ctx.lineWidth = (shadow ? 4 : 3.4) * LWK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-16, -2 - f); ctx.quadraticCurveTo(-8, -8 - f * 0.5, 0, 0); ctx.quadraticCurveTo(8, -8 - f * 0.5, 16, -2 - f); ctx.stroke();
      if (!shadow) { ctx.strokeStyle = 'rgba(43,33,23,.6)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.restore();
    });
  }
  function drawLabels(t) {
    var nx = nextIsle(), docked = mode === 'sail' ? lastNear : shore.on() ? shore.isle() : mode === 'panel' ? byId[openId] : mode === 'arrive' && arrival ? byId[arrival.id] : null;
    var size = W < 700 ? 17 : 21, font = pixel ? '600 ' + (size - 3) + 'px "Pixelify Sans", "Courier New", monospace' : anime ? '400 ' + (size - 5) + 'px "Dela Gothic One", "Arial Black", sans-serif' : G.labelFont(size);
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ISLES.forEach(function (is) {
      var sx = (is.x - cam.x) * zoom + W / 2, sy = (is.y + edge(is, Math.PI / 2) * SQ + 30 - cam.y) * zoom + H / 2;
      if (sx < -200 || sx > W + 200 || sy < -60 || sy > H + 60 || is === docked) return;
      var key = is.id + font, tw = labelW[key] || (labelW[key] = ctx.measureText(is.name).width);
      var seen = !!visited[is.id], w = tw + (seen ? 46 : 30), h = size + 12, x = sx - w / 2, y = sy - h / 2;
      var isNext = nx && nx.id === is.id, fill = isNext ? '#ffe39a' : '#fdf6e3';
      ctx.save();
      if (isNext && !reduceMotion) ctx.translate(0, pixel ? (Math.sin(t * 3) > 0 ? -2 : 0) : Math.sin(t * 3) * 2);
      if (pixel) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w);
        ctx.fillStyle = 'rgba(43,33,23,.55)'; ctx.fillRect(x + 1, y + 6, w + 4, h); ctx.fillRect(x + 4, y + 3, w - 2, h + 6);
        ctx.fillStyle = OL; ctx.fillRect(x - 3, y, w + 6, h); ctx.fillRect(x, y - 3, w, h + 6);
        ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
      } else if (anime) {
        ctx.fillStyle = '#141016'; rect(ctx, x + 4, y + 4, w, h, 4); ctx.fill();
        ctx.fillStyle = isNext ? '#ffe39a' : '#fff'; rect(ctx, x, y, w, h, 4); ctx.fill();
        ctx.lineWidth = 2.6; ctx.strokeStyle = '#141016'; ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(43,33,23,.9)'; rect(ctx, x, y + 3, w, h, 8); ctx.fill();
        ctx.fillStyle = fill; rect(ctx, x, y, w, h, 8); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.stroke();
      }
      ctx.fillStyle = OL; ctx.fillText(is.name, sx + (seen ? 8 : 0), sy + 1);
      if (seen) {
        ctx.fillStyle = '#2f8a4a';
        if (pixel) ctx.fillRect(Math.round(x + 8), Math.round(sy - 8), 16, 16); else { ctx.beginPath(); ctx.arc(x + 16, sy, 8, 0, 6.2832); ctx.fill(); }
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineCap = pixel ? 'butt' : 'round';
        ctx.beginPath(); ctx.moveTo(x + 12, sy); ctx.lineTo(x + 15, sy + 3); ctx.lineTo(x + 20, sy - 3); ctx.stroke();
      }
      ctx.restore();
    });
  }
  function drawClouds() {
    cloudSprites.forEach(function (cs, i) {
      var c = CLOUDS[i];
      var sx = (c.x - cam.x) * zoom * 1.15 + W / 2, sy = (c.y - cam.y) * zoom * 1.15 + H / 2, w = cs.w * zoom, h = cs.h * zoom;
      if (sx + w < -50 || sx - w > W + 50 || sy + h < -50 || sy - h > H + 50) return;
      var d = Math.hypot(sx - W / 2, sy - H / 2);
      ctx.globalAlpha = 0.25 + 0.65 * clamp((d - 120) / 380, 0, 1);
      ctx.drawImage(cs.cv, sx - w / 2, sy - h / 2, w, h);
    });
    ctx.globalAlpha = 1;
  }
  function drawCloudShadows() {
    ctx.fillStyle = 'rgba(12,70,120,.09)';
    CLOUDS.forEach(function (c) {
      ctx.beginPath(); ctx.ellipse(c.x + 60, c.y + 160, 40 * c.s, 14 * c.s, 0, 0, 6.2832); ctx.fill();
    });
  }
  function shipPose() {
    if (mode === 'panel' || mode === 'arrive' || (mode === 'sail' && lastNear && ship.v < 80)) return 'wave';
    return ship.v < 20 && !auto ? 'idle' : 'helm';
  }
  // One frame of the world, back to front: ground, things under, then everything that stands up sorted by y.
  function drawWorld(t, x0, y0, x1, y1) {
    G.ground(ctx, t, x0 - 10, y0 - 10, x1 + 10, y1 + 10);
    if (G.below) G.below(ctx, t);
    drawTarget(t);
    var items = [];
    ISLES.forEach(function (is) {
      var b = is.spriteBox;
      if (is.x + b.x + b.w < x0 - 200 || is.x + b.x > x1 + 200 || is.y + b.y + b.h < y0 - 200 || is.y + b.y > y1 + 260) return;
      items.push([is.y, function () { drawIsle(is, t); }]);
    });
    if (G.props) G.props(ctx, items, t, x0, y0, x1, y1);
    if (shore.on()) items.push([shore.isle().y + 0.5, function () { shore.draw(ctx, t); }]);
    var at = G.at ? G.at() : ship;   // the lifter can be up on a station while the ground position stays outside
    items.push([at.y, function () {
      ctx.save(); ctx.translate(at.x, at.y); G.drawAvatar(ctx, t, ship, shore.on() ? null : crewId, G.pose()); ctx.restore();
      if (G.afterAvatar) G.afterAvatar(ctx, t);
    }]);
    items.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < items.length; i++) items[i][1]();
    particles.forEach(function (p) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      if (p.s) ctx.scale(p.s, p.s);
      ctx.fillStyle = p.c; ctx.fillRect(-5, -3, 10, 6); ctx.strokeStyle = OL; ctx.lineWidth = LWK; ctx.strokeRect(-5, -3, 10, 6);
      ctx.restore();
    });
    if (G.above) G.above(ctx, t);
  }
  function render(t) {
    var sh = G.shake ? G.shake() : null;
    if (!sh) { paintFrame(t); return; }
    var cx = cam.x, cy = cam.y; cam.x += sh[0]; cam.y += sh[1]; paintFrame(t); cam.x = cx; cam.y = cy;
  }
  function paintFrame(t) {
    var hw = W / 2 / zoom, hh = H / 2 / zoom, x0 = cam.x - hw, y0 = cam.y - hh, x1 = cam.x + hw, y1 = cam.y + hh;
    if (pixel) {
      // draw small, snap to the palette, blow it up with hard edges
      ctx = lctx; ZL = zoom * DPR / PXD;
      ctx.setTransform(ZL, 0, 0, ZL, Math.round(LW / 2 - cam.x * ZL), Math.round(LH / 2 - cam.y * ZL));
      ctx.imageSmoothingEnabled = false;
      drawWorld(t, x0, y0, x1, y1);
      ctx.setTransform(DPR / PXD, 0, 0, DPR / PXD, 0, 0);
      if (G.overlay) G.overlay(t);
      quantize(lctx, LW, LH);
      ctx = mainCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lcv, 0, 0, LW * PXD, LH * PXD);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      drawLabels(t);
      return;
    }
    ctx = mainCtx; ZL = zoom * DPR;
    ctx.setTransform(ZL, 0, 0, ZL, DPR * W / 2 - cam.x * ZL, DPR * H / 2 - cam.y * ZL);
    drawWorld(t, x0, y0, x1, y1);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawLabels(t);
    if (G.overlay) G.overlay(t);
    if (anime) {
      drawSpeedLines(t);
      if (gl) inkPass();
      return;
    }
  }

  /* ------------------------------------------------------------------ HUD */
  var hudT = 0, lastNear = null;
  function hud() {
    var nx = nextIsle() || byId.home;
    var dx = nx.x - ship.x, dy = nx.y - ship.y, d = Math.hypot(dx, dy);
    el.needle.style.transform = 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI + 90).toFixed(1) + 'deg)';
    el.nextName.textContent = nx.name;
    el.nextDist.textContent = nextIsle() ? G.text.dist(d) : G.text.all;
    var near = mode === 'sail' ? nearIsle() : null;
    if (near !== lastNear) {
      lastNear = near;
      if (near) { el.landName.textContent = near.name; el.land.hidden = false; }
      else el.land.hidden = true;
    }
  }

  /* ----------------------------------------------------------------- loop */
  // Full rate while sailing; half rate behind the intro and panels; a trickle behind the chart.
  // If frames keep coming in slow while sailing, draw fewer pixels.
  var frameN = 0, slow = 0;
  function frame(now) {
    var raw = (now - last) / 1000, dt = Math.min(0.05, raw || 0.016); last = now; T += dt; frameN++;
    update(dt);
    var every = mode === 'sail' || mode === 'shore' ? 1 : mode === 'chart' ? 6 : 2;
    if (frameN % every === 0) render(T);
    if (T - hudT > 0.1) { hudT = T; hud(); arriveTick(); }
    if (mode === 'intro' && frameN % 3 === 0) drawPortrait(crewId, T);
    if ((mode === 'sail' || mode === 'shore') && !doc.hidden) {
      slow = raw > 0.028 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 120 && quality > 0.6) { quality -= 0.2; slow = 0; resize(); }
    }
    requestAnimationFrame(frame);
  }


  /* ----------------------------------------------------- the sea as a world */
  // Going ashore (assets/shore.js) and the ship's hull (assets/repair.js) get the parts of the engine they need.
  var E = {
    get mode() { return mode; }, set mode(m) { mode = m; },
    get auto() { return auto; }, set auto(a) { auto = a; },
    get keys() { return keys; }, set keys(o) { keys = o; },
    get ctx() { return ctx; }, get crew() { return crewId; }, get visited() { return visited; }, get particles() { return particles; },
    el: el, isle: function (id) { return byId[id]; }, sailTo: sailTo, openIsle: openIsle, toast: toast, burst: burst, sharpen: sharpen, paintIsle: paintIsle,
    get text() { return G.text; }, get gym() { return !!G.booth; }, get name() { return CREW[crewId]; },
    muscle: function (b) { BUFF = b; drawBadge(); drawPortraits(); }, go: function (id) { if (mode === 'panel') closePanel(); if (mode === 'arrive') cancelArrival(); sailTo(id); },
    edge: edge, margin: margin, relTh: relTh, distSq: distSq, steerRound: steerRound, isles: function () { return ISLES; },
    paintLand: function (c, is) { LAND[is.id].paint(c, is); }, chest: chest, drawShip: drawShip, hexRgb: hexRgb,
    zoomIn: function (across, down) { zoomTo = clamp(Math.min(W / across, (H - 230) / down) / zoomBase, 1.1, 2.4); }, zoomOut: function () { zoomTo = 1; }
  };
  // The ship sails like a ship: it has a heading and a speed, turns at a limited rate (faster when moving),
  // gathers way slowly, coasts when left alone, heels into turns and with the wind, and makes less way into the wind.
  function seaMove(dt, want, thr, top, fast) {
    var diff = want === null ? 0 : angDiff(want, ship.h);
    var maxTurn = (1.3 + 0.9 * Math.min(1, ship.v / (MAXV * 0.6))) * (fast ? 1.2 : 1);   // radians a second, quicker with way on
    var turnT = want === null ? 0 : clamp(diff * 2.4, -maxTurn, maxTurn);
    ship.turn += (turnT - ship.turn) * (1 - Math.exp(-dt * 4));
    ship.h = angDiff(ship.h + ship.turn * dt, 0);
    ship.wheel += ship.turn * dt * 3;
    var rel = angDiff(WIND, ship.h), ar = Math.abs(rel);
    var windK = 0.86 + 0.14 * Math.sin(ar) - 0.2 * clamp((ar - 2.3) / 0.6, 0, 1);   // slower when heading into the wind
    var vT = top * thr * windK * (0.3 + 0.7 * Math.max(0, Math.cos(diff)));
    ship.v += (vT - ship.v) * (1 - Math.exp(-dt * (vT > ship.v ? (fast ? 1.4 : 1) : 1.5)));
    ship.vx = Math.cos(ship.h) * ship.v; ship.vy = Math.sin(ship.h) * ship.v * SQ;
    ship.x += ship.vx * dt; ship.y += ship.vy * dt;
    ship.brace += (clamp(rel * 0.7, -0.75, 0.75) - ship.brace) * (1 - Math.exp(-dt * 1.6));
    var heelT = clamp(ship.turn * ship.v / MAXV * 0.16 - Math.sin(rel) * 0.07 * (0.3 + ship.v / MAXV), -0.22, 0.22);
    ship.heel += (heelT - ship.heel) * (1 - Math.exp(-dt * 2));
  }
  // The hull is long, so check it at the bow, amidships and at the stern, not only at its centre.
  var HULL_AT = [56 * K, 18 * K, -20 * K, -52 * K], HULL_R = 15 * K;
  var SEA_SOLID = ROCKS.map(function (r) { return { x: r.x, y: r.y, r: 36 * r.s }; }).concat(
    [-150, -80, -10, 78].map(function (x) { return { x: SERPENT.x + x, y: SERPENT.y + 2, r: 30 }; }));   // three humps and the neck
  function seaObstacles() { return SEA_SOLID; }
  function seaCollide() {
    var hit = false, ch = Math.cos(ship.h), sh = Math.sin(ship.h) * SQ;
    HULL_AT.forEach(function (o) {
      // push the ship so this part of the hull is lim away from the middle of whatever it touched
      function off(it, lim) {
        var x = ship.x + ch * o, y = ship.y + sh * o, th = relTh(it, x, y), by = lim(th) + HULL_R - distSq(it, x, y);
        if (by > 0) { repair.bump(th, false); ship.x += Math.cos(th) * by; ship.y += Math.sin(th) * by * SQ; hit = true; }
      }
      SEA_SOLID.forEach(function (r) { off(r, function () { return r.r; }); });
      ISLES.forEach(function (is) { off(is, function (th) { return edge(is, th); }); });
    });
    return hit;
  }
  function seaTrail(dt) {
    // wake from the stern, spray off the bow
    if (ship.v > 30 && (!ship.wake.length || T - ship.wake[ship.wake.length - 1].t > 0.06)) {
      ship.wake.push({ x: ship.x - Math.cos(ship.h) * 52 * K, y: ship.y - Math.sin(ship.h) * 52 * K * SQ, h: ship.h, v: ship.v, t: T });
    }
    while (ship.wake.length && T - ship.wake[0].t > WAKE_LIFE) ship.wake.shift();
    if (!reduceMotion && ship.v > MAXV * 0.5 && Math.random() < dt * 40 * (ship.v / MAXV - 0.45)) {
      var sd = Math.random() < 0.5 ? -1 : 1, out = 40 + Math.random() * 50;
      spray.push({ x: ship.x + Math.cos(ship.h) * 58 * K, y: ship.y + Math.sin(ship.h) * 58 * K * SQ, z: 2,
        vx: -Math.sin(ship.h) * sd * out + ship.vx * 0.5, vy: Math.cos(ship.h) * sd * out * SQ + ship.vy * 0.5, vz: 50 + Math.random() * 60, age: 0 });
    }
    for (var si = spray.length - 1; si >= 0; si--) {
      var sp = spray[si]; sp.age += dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vz -= 320 * dt; sp.z += sp.vz * dt;
      if (sp.z < 0 || sp.age > 0.8) spray.splice(si, 1);
    }
  }
  var seenEnd = false;
  var SEA = {
    id: 'sea', outfit: 'sea', places: SEA_PLACES, start: { x: 1420, y: 1580, h: -0.5 },
    near: 95, bow: 34, ocean: OCEAN, bounds: { x0: 95 - OCEAN, y0: 110 - OCEAN, x1: WORLD.w + OCEAN - 95, y1: WORLD.h + OCEAN - 40 },
    camLift: 40, maxv: MAXV, theme: '#2c9fd8',
    margin: function (th) { return 36 + 38 * Math.abs(Math.cos(th)) + 70 * Math.max(0, Math.sin(th)); },
    box: seaBox, paint: seaPaint,
    paintExtra: function () { paintClouds(); },
    fx: function (c, is, t) { if (LAND[is.id].fx) LAND[is.id].fx(c, is, t); shore.drawSpot(c, is, t); },
    mark: function (c, is, t) { flag(c, -is.r * is.g * 0.55, is.r * is.g * SQ * 0.45 - 46, 18, 12, t + is.seed, '#c8372d'); },
    under: function (c, is, t) { drawFoam(is, t); },
    ground: function (c, t, x0, y0, x1, y1) { drawWater(t, x0, y0, x1, y1); drawEnd(t, x0, y0, x1, y1); },
    below: function (c, t) { drawCloudShadows(); drawGulls(t, true); drawWake(); },
    props: function (c, items, t, x0, y0, x1, y1) {
      ROCKS.forEach(function (r) {
        if (r.x < x0 - 80 || r.x > x1 + 80 || r.y < y0 - 80 || r.y > y1 + 80) return;
        items.push([r.y, function () { drawRock(r, t); }]);
      });
      if (SERPENT.x > x0 - 300 && SERPENT.x < x1 + 300 && SERPENT.y > y0 - 200 && SERPENT.y < y1 + 200) items.push([SERPENT.y, function () { drawSerpent(t); }]);
      repair.props(c, items, t, x0, y0, x1, y1);
    },
    afterAvatar: function (c, t) { drawSpray(); repair.drawSmoke(c, t); },
    above: function (c, t) { drawGulls(t, false); repair.drawBird(c, t); },
    overlay: function () { drawClouds(); },
    drawAvatar: function (c, t, s, crew, pose) { drawShip(c, t, s, crew, pose); },
    pose: shipPose, move: seaMove, collide: seaCollide, obstacles: seaObstacles, trail: seaTrail,
    ashore: true, panelZoom: 1.45, top: function () { return repair.top(MAXV * growth.speed()); }, bump: function (th, soft) { repair.bump(th, soft); }, shake: function () { return repair.shake(); },
    atEnd: function () { if (!seenEnd) { seenEnd = true; toast('The end of the sea. Even the map stops here.'); } },
    tick: function (dt) { CLOUDS.forEach(function (c) { c.x += dt * 9; if (c.x > WORLD.w + 300) c.x = -300; }); repair.tick(dt); },
    reset: function () { shore.off(); repair.reset(); },
    labelFont: function (size) { return '400 ' + size + 'px "Pirata One", Georgia, serif'; },
    preview: seaPreview,
    chart: {
      label: 'Sea chart', outer: 1.15, inner: 0.85, fill: ['#f6e6bb', '#a9c98a'], font: 'Pirata One, serif',
      decor: function () { return '<defs><pattern id="grid" width="400" height="400" patternUnits="userSpaceOnUse"><path d="M400 0H0V400" fill="none" stroke="#b99a5f" stroke-width="3" stroke-dasharray="14 14" opacity=".5"/></pattern>' +
      '<radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="60%" stop-color="#e9d6a6" stop-opacity="0"/><stop offset="100%" stop-color="#a77d3e" stop-opacity=".45"/></radialGradient></defs>' +
      '<rect x="' + -OCEAN + '" y="' + -OCEAN + '" width="' + (WORLD.w + 2 * OCEAN) + '" height="' + (WORLD.h + 2 * OCEAN) + '" fill="#e2c98f"/><rect width="' + WORLD.w + '" height="' + WORLD.h + '" fill="#efdcae" stroke="#5a3f22" stroke-width="8"/><rect width="' + WORLD.w + '" height="' + WORLD.h + '" fill="url(#grid)"/>' +
      '<g font-family="Pirata One, serif" font-size="110" fill="#7a5a32" opacity=".75" text-anchor="middle"><text x="2000" y="-220">Open ocean</text><text x="2000" y="3090">The sea ends here</text></g>' +
      '<g transform="translate(3640 380)" fill="none" stroke="#5a3f22" stroke-width="6"><circle r="150"/><circle r="120" stroke-dasharray="10 12"/>' +
      '<path d="M0-190L22-22 0 0-22-22Z" fill="#c8372d"/><path d="M0 190L22 22 0 0-22 22Z" fill="#5a3f22"/><path d="M190 0L22 22 0 0 22-22Z" fill="#5a3f22"/><path d="M-190 0L-22 22 0 0-22-22Z" fill="#5a3f22"/>' +
      '<text y="-205" text-anchor="middle" font-family="Pirata One, serif" font-size="80" fill="#5a3f22" stroke="none">N</text></g>' +
      '<text x="3700" y="2700" text-anchor="middle" font-family="Pirata One, serif" font-size="90" fill="#7a5a32" opacity=".8">Here be dragons</text>' +
      '<g fill="#4fa36a" stroke="#3b2612" stroke-width="8"><path d="M3500 2560q40-90 80 0z"/><path d="M3610 2560q40-110 80 0z"/><path d="M3720 2560q40-90 80 0z"/><path d="M3830 2560q30-150 70-120 20 30-10 60z"/></g>'; },
      icon: '<g id="chart-fix" pointer-events="none"><circle r="40" fill="#2f8a4a" stroke="#2b2117" stroke-width="8"/><path d="M-20 0H20M0-20V20" stroke="#fff" stroke-width="13"/><text y="105" text-anchor="middle" font-family="Pirata One, serif" font-size="70" fill="#2b2117">Repair ship</text></g><g id="chart-ship" pointer-events="none"><circle r="46" fill="#fff" stroke="#2b2117" stroke-width="8"/><path d="M32 0Q12-17-22-13L-22 13Q12 17 32 0Z" fill="#2b2117"/></g>',
      over: '<rect x="' + -OCEAN + '" y="' + -OCEAN + '" width="' + (WORLD.w + 2 * OCEAN) + '" height="' + (WORLD.h + 2 * OCEAN) + '" fill="url(#vig)" pointer-events="none"/>'
    },
    text: {
      unit: 'islands', go: 'Sail to', home: 'Sail home', found: 'Island found',
      complete: 'Chart complete. Thanks for sailing with me.', all: 'All islands found',
      hintTouch: 'Tap the sea to sail. Tap an island to land.',
      dist: function (d) { return (d / 100).toFixed(1) + ' nm away'; },
      crew: function (n) { return n + ' takes the helm.'; }
    }
  };

  // What a world gets from the engine: the painting kit, the crew, and a read only view of the game state.
  var kit = {
    doc: doc, SQ: SQ, OL: OL, WORLD: WORLD, TOUR: TOUR, ship: ship,
    rng: rng, hash: hash, clamp: clamp, lerp: lerp, trace: trace, angDiff: angDiff,
    fs: fs, rect: rect, puffs: puffs, bush: bush, robot: robot, crate: crate, dot: dot, limb: limb, softBlob: softBlob,
    drawCrew: drawCrew, obstacles: function () { return G.obstacles(); }, spd: SPD, coarse: coarse, barY: function () { return BARY; }, still: reduceMotion,
    now: function () { return T; }, repaint: sharpen,
    lwk: function () { return LWK; },
    st: function () { return { mode: mode, near: lastNear, auto: auto, pixel: pixel, anime: anime, style: style, crew: crewId, visited: visited, at: arrival ? arrival.id : openId }; }
  };
  var growth = E.growth = window.UptimeGrowth(kit, E);
  var shore = window.UptimeShore(kit, E), repair = window.UptimeRepair(kit, E);
  var WORLDS = Object.create(null); WORLDS.sea = SEA;

  // Words on the page that change with the world live in data-gym attributes; the sea text is kept in data-sea.
  function applyTexts() {
    var gym = G.id === 'gym';
    [].forEach.call(doc.querySelectorAll('[data-gym]'), function (n) {
      if (!n.hasAttribute('data-sea')) n.setAttribute('data-sea', n.textContent);
      n.textContent = n.getAttribute(gym ? 'data-gym' : 'data-sea');
    });
    [].forEach.call(doc.querySelectorAll('[data-gym-label]'), function (n) {
      if (!n.hasAttribute('data-sea-label')) n.setAttribute('data-sea-label', n.getAttribute('aria-label') || '');
      n.setAttribute('aria-label', n.getAttribute(gym ? 'data-gym-label' : 'data-sea-label'));
    });
    [].forEach.call(doc.querySelectorAll('use[data-logo]'), function (u) { u.setAttribute('href', gym ? '#kbot' : '#roger'); });
    if (coarse) el.hint.textContent = G.text.hintTouch;
    var tc = doc.querySelector('meta[name="theme-color"]'); if (tc) tc.setAttribute('content', G.theme);
  }
  function restoreTrip() {
    var trip = null;
    try { trip = JSON.parse(sessionStorage.getItem('uptime.trip.' + G.id) || 'null'); } catch (e) { }
    if (!trip || !isFinite(trip.x) || !isFinite(trip.y)) return null;
    ship.x = trip.x; ship.y = trip.y; ship.h = isFinite(trip.h) ? trip.h : ship.h; ship.route = trip.route || [];
    return trip;
  }
  function setWorld(id, init) {
    var nw = WORLDS[id] || SEA;
    if (!init && nw === G) return;
    if (G && !init) saveTrip();
    if (G && G.reset) G.reset();
    shot = null;
    G = nw; OUTFIT = G.outfit;
    html.setAttribute('data-world', G.id);
    buildPlaces();
    applyTexts();
    var s0 = G.start;
    ship.x = s0.x; ship.y = s0.y; ship.h = s0.h; ship.v = ship.vx = ship.vy = ship.turn = ship.heel = ship.step = 0;
    ship.wake = []; ship.route = [];
    auto = null; particles = []; spray = []; lastNear = null; el.land.hidden = true;
    if (chartSvg) { chartSvg.parentNode.removeChild(chartSvg); el.chartList.innerHTML = ''; chartSvg = null; chartMarks = {}; }
    if (!init) {
      restoreTrip();
      cam.x = ship.x; cam.y = ship.y - G.camLift;
      updateFound(); resize(true); drawPortraits(); drawBadge(); drawPreviews();
      hudT = -1;
    }
  }

  /* ---------------------------------------------------------------- start */
  function start() {
    WORLDS.gym = window.UptimeGym ? window.UptimeGym(kit) : null;
    var qm = q.get('mode'), sm = stored('uptime.mode');
    setWorld(WORLDS[qm] ? qm : WORLDS[sm] ? sm : 'sea', true);
    setStyle(q.get('style') || stored('uptime.style') || 'painted', true);
    E.muscle(growth.strength());
    if (repair) repair.hud();
    setCrew(q.get('crew') || stored('uptime.crew') || 'barman', true);
    resize(true);
    addEventListener('resize', function () { clearTimeout(start.rt); start.rt = setTimeout(resize, 120); });
    updateFound();
    var trip = restoreTrip();
    var at = q.get('at');
    if (at && byId[at]) { var p0 = dockPoint(byId[at], byId[at].x + 60, byId[at].y + 400); ship.x = p0.x; ship.y = p0.y; ship.h = headingTo(byId[at].x, byId[at].y); }
    cam.x = ship.x; cam.y = ship.y - G.camLift;
    addEventListener('pagehide', saveTrip);
    addEventListener('beforeunload', saveTrip);

    var hashId = location.hash.slice(1);   // ids are plain words, and decoding a broken link would throw
    var sailing = false;
    try { sailing = sessionStorage.getItem('uptime.sailing') === '1'; } catch (e) { }
    if (q.get('intro') === '1') sailing = false;
    if (qm === 'choose') {
      showGate();
    } else if (byId[hashId]) {
      if (!trip && !at) { var p = dockPoint(byId[hashId], byId[hashId].x + 40, byId[hashId].y + 400); ship.x = p.x; ship.y = p.y; ship.h = headingTo(byId[hashId].x, byId[hashId].y); cam.x = ship.x; cam.y = ship.y; }
      mode = 'sail'; el.intro.hidden = true; openIsle(hashId);
      cam.x = ship.x + (W > 760 ? Math.min(470, W) / 2 / zoom : 0); cam.y = ship.y + (W > 760 ? 0 : H * 0.3 / zoom);
    } else if (sailing || at || q.get('intro') === '0') {
      mode = 'sail'; el.intro.hidden = true;
    } else {
      mode = 'intro'; el.intro.hidden = false;
      if (!sm && !qm) showGate();   // first visit: pick a mode
      else setTimeout(function () { el.setSail.focus({ preventScroll: true }); }, 60);
    }
    if (q.get('chart') === '1') openChart();
    if (q.get('debug') === '1') window.__uptime = { ship: ship, sailTo: sailTo, auto: function () { return auto; }, mode: function () { return mode; },
      isles: function () { return ISLES; }, rocks: ROCKS, serpent: SERPENT, shore: shore, repair: repair, growth: growth, bounds: function () { return G.bounds; }, obst: function () { return G.obstacles(); }, step: function (n, dt) { for (var i = 0; i < n; i++) { T += dt; update(dt); } } };
    requestAnimationFrame(function (n) { last = n; requestAnimationFrame(frame); });
  }

  var fontsReady = doc.fonts && doc.fonts.load ? Promise.all([
    doc.fonts.load('400 20px "Pirata One"'), doc.fonts.load('700 10px Archivo'), doc.fonts.load('400 20px "Bebas Neue"'), doc.fonts.load('400 20px "Dela Gothic One"')
  ]) : Promise.resolve();
  var started = false;
  var go = function () { if (!started) { started = true; start(); } };
  fontsReady.then(go, go);
  setTimeout(go, 1800);
})();
