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
  var SQ = 0.74;            // islands are squashed vertically for a three quarter view
  var OL = '#2b2117';       // outline ink
  var TOUR = ['home', 'two-regions', 'offline', 'gateway', 'licenses', 'discovery', 'backend', 'shipyard', 'skills', 'life', 'ai', 'contact'];
  var PLACES = {
    'home':        { x: 1350, y: 1350, r: 175, h: 16, seed: 3,  tall: 140 },
    'two-regions': { x: 1950, y: 780,  r: 165, h: 18, seed: 8,  tall: 150 },
    'offline':     { x: 2750, y: 560,  r: 155, h: 14, seed: 21, tall: 105 },
    'gateway':     { x: 3420, y: 950,  r: 118, h: 26, seed: 5,  tall: 165, rock: true },
    'licenses':    { x: 3480, y: 1690, r: 138, h: 20, seed: 13, tall: 115 },
    'discovery':   { x: 2850, y: 2200, r: 128, h: 8,  seed: 34, tall: 115, grass: 0.66 },
    'backend':     { x: 2280, y: 1560, r: 165, h: 16, seed: 17, tall: 150 },
    'shipyard':    { x: 1640, y: 2160, r: 148, h: 12, seed: 29, tall: 140 },
    'skills':      { x: 900,  y: 2250, r: 138, h: 18, seed: 41, tall: 100 },
    'life':        { x: 620,  y: 1560, r: 158, h: 10, seed: 55, tall: 165, grass: 0.7 },
    'ai':          { x: 900,  y: 760,  r: 138, h: 16, seed: 61, tall: 115 },
    'contact':     { x: 380,  y: 340,  r: 100, h: 6,  seed: 77, tall: 85,  grass: 0.58 }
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

  var ISLES = TOUR.map(function (id) {
    var sec = doc.getElementById(id), p = PLACES[id], o = {};
    for (var k in p) o[k] = p[k];
    o.id = id; o.sec = sec; o.name = sec.getAttribute('data-name'); o.kicker = sec.getAttribute('data-kicker');
    o.shape = makeShape(p.seed, p.r);
    o.g = p.grass || (p.rock ? 0.86 : 0.9);
    return o;
  });
  var byId = {};
  ISLES.forEach(function (is) { byId[is.id] = is; });

  // Small rocks to give the open water some texture. Seeded, kept clear of islands and the start.
  var ROCKS = [];
  (function () {
    var R = rng(909), tries = 0;
    while (ROCKS.length < 18 && tries++ < 600) {
      var x = 160 + R() * (WORLD.w - 320), y = 160 + R() * (WORLD.h - 320), ok = true;
      for (var i = 0; i < ISLES.length && ok; i++) if (Math.hypot(x - ISLES[i].x, (y - ISLES[i].y) / SQ) < ISLES[i].r * 1.9 + 120) ok = false;
      for (var j = 0; j < ROCKS.length && ok; j++) if (Math.hypot(x - ROCKS[j].x, y - ROCKS[j].y) < 260) ok = false;
      if (x > 3450 && y > 2350) ok = false; // the serpent's corner
      if (ok) ROCKS.push({ x: x, y: y, s: 0.7 + R() * 0.7, seed: (R() * 1e6) | 0 });
    }
  })();
  var SERPENT = { x: 3700, y: 2560 };

  /* ------------------------------------------------------------- painting kit */
  function fs(ctx, fill, w) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (w !== 0) { ctx.lineWidth = w || 2; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  }
  function rect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  // Circles merged under one outline: stroke all, then fill all.
  function puffs(ctx, list, fill, w, line) {
    var i;
    ctx.lineWidth = (w || 2) * 2; ctx.strokeStyle = line || OL;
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
    if (emblem && rogerReady) ctx.drawImage(rogerImg, x + w * 0.5 - h * 0.45, y + 0.1 * h + Math.sin(t * 5 - 2) * 1.3, h * 0.9, h * 0.9);
  }
  function cloud(ctx, x, y, s, dark, alpha) {
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    var list = [[x - 22 * s, y, 13 * s], [x - 6 * s, y - 9 * s, 16 * s], [x + 13 * s, y - 4 * s, 14 * s], [x + 26 * s, y + 2 * s, 10 * s], [x + 2 * s, y + 4 * s, 13 * s]];
    puffs(ctx, list, dark ? '#5d6673' : '#ffffff', 1.2, dark ? 'rgba(30,30,40,.6)' : 'rgba(70,120,160,.35)');
    ctx.fillStyle = dark ? 'rgba(20,24,30,.35)' : 'rgba(150,190,220,.35)';
    ctx.beginPath(); ctx.ellipse(x + 2 * s, y + 8 * s, 30 * s, 6 * s, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  var rogerImg = new Image(), rogerReady = false;
  rogerImg.onload = function () { rogerReady = true; };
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
        flag(ctx, -58, -136, 20, 13, t, '#f29b38'); label(ctx, 'IN', -48, -129.5, 8, '#2b2117');
        flag(ctx, 62, -114, 20, 13, t + 1, '#3a73c4'); label(ctx, 'US', 72, -107.5, 8, '#fff');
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
          var g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 70);
          g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(fx, fy, 90, 40, 0, 0, 6.2832); ctx.fill();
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
        label(ctx, 'FLEET COPILOT', -95, 34, 9);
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
        ctx.save(); ctx.translate(-6, 36);
        ctx.lineCap = 'round';
        ctx.strokeStyle = OL; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-18, -12); ctx.lineTo(18, 12); ctx.moveTo(18, -12); ctx.lineTo(-18, 12); ctx.stroke();
        ctx.strokeStyle = '#d23c31'; ctx.lineWidth = 6.5; ctx.stroke();
        ctx.restore();
        chest(ctx, 36, 14, true);
        // message in a bottle
        ctx.save(); ctx.translate(-58, 58); ctx.rotate(-0.3);
        rect(ctx, -10, -5, 18, 10, 5); fs(ctx, 'rgba(120,200,160,.9)', 1.6);
        rect(ctx, 8, -2.5, 7, 5, 1.5); fs(ctx, '#5f8f70', 1.4); rect(ctx, 14, -2, 3, 4, 1); fs(ctx, '#b07a43', 1);
        rect(ctx, -6, -2.5, 10, 5, 1); fs(ctx, '#fff3d6', 0);
        ctx.restore();
      },
      fx: function (ctx, is, t) {
        var g = 0.35 + Math.sin(t * 2.4) * 0.15, gl = ctx.createRadialGradient(36, -4, 2, 36, -4, 40);
        gl.addColorStop(0, 'rgba(255,220,90,' + g + ')'); gl.addColorStop(1, 'rgba(255,220,90,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(36, -4, 40, 0, 6.2832); ctx.fill();
        for (var i = 0; i < 3; i++) {
          var p = (t * 0.7 + i / 3) % 1, x = 36 + (hash(i, 4, 4) - 0.5) * 30, y = -6 - p * 30, s = Math.sin(p * Math.PI) * 4.5;
          ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.4, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.4, y); ctx.closePath(); ctx.fill();
        }
      }
    }
  };

  /* ------------------------------------------------------ island sprites */
  var spriteScale = 1;
  function islandColors(is) {
    if (is.rock) return { top0: '#a8b6a6', top1: '#86968a', cliff: '#7d7a72', cliffDark: '#5f5c56', tuft: '#6f8270' };
    return { top0: '#98d872', top1: '#64b24c', cliff: '#b98247', cliffDark: '#8d5d31', tuft: '#4d9a3c' };
  }
  function paintIsle(is) {
    var r = is.r, padX = r * 1.75, top = r * SQ + is.h + is.tall, bottom = r * 1.75 * SQ + 8;
    var w = padX * 2, h = top + bottom, S = spriteScale;
    var cv = doc.createElement('canvas');
    cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
    var ctx = cv.getContext('2d'), R = rng(is.seed * 31 + 7), pts = is.shape.pts, C = islandColors(is), i;
    ctx.scale(S, S); ctx.translate(padX, top);

    // shallow water glow
    for (i = 0; i < 8; i++) { ctx.beginPath(); trace(ctx, pts, 1.62 - i * 0.06, 0, 0); ctx.fillStyle = 'rgba(160,242,232,.11)'; ctx.fill(); }
    ctx.beginPath(); trace(ctx, pts, 1.2, 0, 0); ctx.fillStyle = 'rgba(200,250,240,.35)'; ctx.fill();
    if (LAND[is.id].under) LAND[is.id].under(ctx, is, R);
    // beach
    ctx.beginPath(); trace(ctx, pts, is.rock ? 1.04 : 1.1, 0, 0); ctx.fillStyle = '#f5dc9c'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#c99d57'; ctx.stroke();
    ctx.beginPath(); trace(ctx, pts, is.rock ? 1.0 : 1.03, 0, 4); ctx.strokeStyle = 'rgba(201,157,87,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (LAND[is.id].onBeach) LAND[is.id].onBeach(ctx, is, R);
    // raised top: stack the shape to make a cliff, then cap it with grass
    var g = is.g;
    for (i = 0; i <= is.h; i++) { ctx.beginPath(); trace(ctx, pts, g, 0, -i); ctx.fillStyle = i < 3 ? C.cliffDark : C.cliff; ctx.fill(); }
    ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.lineWidth = 2.4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.strokeStyle = 'rgba(43,33,23,.3)'; ctx.lineWidth = 1.4;
    for (i = 0; i < 26; i++) {
      var th = 0.12 * Math.PI + (i / 25) * 0.76 * Math.PI, rr = is.shape.f(th) * g, x = Math.cos(th) * rr, y = Math.sin(th) * rr * SQ;
      ctx.beginPath(); ctx.moveTo(x, y - is.h * 0.2); ctx.lineTo(x + 1, y - is.h * (0.55 + hash(i, is.seed, 1) * 0.3)); ctx.stroke();
    }
    ctx.translate(0, -is.h);
    var grad = ctx.createLinearGradient(0, -r * SQ, 0, r * SQ);
    grad.addColorStop(0, C.top0); grad.addColorStop(1, C.top1);
    ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.fillStyle = grad; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.save(); ctx.beginPath(); trace(ctx, pts, g, 0, 0); ctx.clip();
    ctx.beginPath(); trace(ctx, pts, g * 0.92, 0, -4); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.stroke();
    ctx.strokeStyle = C.tuft; ctx.lineWidth = 1.4;
    for (i = 0; i < r / 5; i++) {
      var a = R() * 6.2832, d = Math.sqrt(R()) * 0.85, tx = Math.cos(a) * is.shape.f(a) * g * d, ty = Math.sin(a) * is.shape.f(a) * g * d * SQ;
      ctx.beginPath(); ctx.moveTo(tx - 3, ty - 3); ctx.lineTo(tx, ty + 1); ctx.lineTo(tx + 3, ty - 3); ctx.stroke();
    }
    ctx.restore();
    LAND[is.id].paint(ctx, is, R);
    is.sprite = cv; is.spriteBox = { x: -padX, y: -top, w: w, h: h };
  }

  var cloudSprites = [];
  var CLOUDS = [];
  (function () {
    var R = rng(4242);
    for (var i = 0; i < 7; i++) CLOUDS.push({ x: R() * WORLD.w, y: R() * WORLD.h, s: 2.2 + R() * 1.6, seed: i });
  })();
  function paintClouds() {
    cloudSprites = CLOUDS.map(function (c) {
      var S = spriteScale, w = 90 * c.s, h = 50 * c.s, cv = doc.createElement('canvas');
      cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
      var ctx = cv.getContext('2d'); ctx.scale(S, S);
      cloud(ctx, w / 2 - 2 * c.s, h / 2 + 2 * c.s, c.s, false, 1);
      return { cv: cv, w: w, h: h };
    });
  }
  function paintAll() { ISLES.forEach(paintIsle); paintClouds(); }

  /* --------------------------------------------------------------- the ship */
  function drawShip(ctx, t, face, speed) {
    var bob = Math.sin(t * 2.1) * 2.2, roll = Math.sin(t * 1.7) * 0.03;
    // shadow and bow wave on the water
    ctx.save();
    ctx.fillStyle = 'rgba(10,60,100,.25)'; ctx.beginPath(); ctx.ellipse(0, 6, 64, 11, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    var sp = clamp(speed / 300, 0, 1);
    ctx.beginPath(); ctx.ellipse(0, 4, 60 + sp * 8, 8, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(0, bob); ctx.rotate(roll); ctx.scale(face, 1);
    // hull
    var hull = function () {
      ctx.beginPath(); ctx.moveTo(-58, -32); ctx.lineTo(-40, -32); ctx.lineTo(-36, -22); ctx.lineTo(40, -22); ctx.lineTo(56, -30); ctx.lineTo(66, -32);
      ctx.quadraticCurveTo(54, 4, 22, 8); ctx.lineTo(-36, 8); ctx.quadraticCurveTo(-58, 6, -58, -32); ctx.closePath();
    };
    // masts and rigging go behind the sails
    ctx.strokeStyle = '#5a3419'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, -116); ctx.moveTo(34, -22); ctx.lineTo(34, -84); ctx.moveTo(-40, -32); ctx.lineTo(-40, -62); ctx.stroke();
    ctx.strokeStyle = 'rgba(43,33,23,.6)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(0, -116); ctx.lineTo(-56, -32); ctx.moveTo(0, -116); ctx.lineTo(34, -84); ctx.moveTo(34, -84); ctx.lineTo(86, -44); ctx.stroke();
    hull(); var hg = ctx.createLinearGradient(0, -32, 0, 8); hg.addColorStop(0, '#9a6234'); hg.addColorStop(1, '#5e3518'); ctx.fillStyle = hg; ctx.fill();
    ctx.save(); hull(); ctx.clip();
    ctx.fillStyle = '#d8a45c'; ctx.fillRect(-70, -16, 150, 6);
    ctx.fillStyle = '#2b2117'; ctx.fillRect(-70, -1, 150, 3);
    ctx.restore();
    hull(); fs(ctx, null, 2.6);
    [-24, -6, 12, 30].forEach(function (x) { ctx.beginPath(); ctx.arc(x, -6, 3.6, 0, 6.2832); fs(ctx, '#2b2117', 0); ctx.lineWidth = 1.4; ctx.strokeStyle = '#e0a326'; ctx.stroke(); });
    // railings and stern lantern
    ctx.strokeStyle = OL; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-36, -28); ctx.lineTo(42, -28); ctx.stroke();
    for (var x = -32; x < 42; x += 9) { ctx.beginPath(); ctx.moveTo(x, -28); ctx.lineTo(x, -22); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(-60, -38, 4, 0, 6.2832); fs(ctx, '#ffd54a', 1.4);
    // bowsprit and jib
    ctx.beginPath(); ctx.moveTo(60, -31); ctx.lineTo(90, -44); fs(ctx, null, 4);
    ctx.beginPath(); ctx.moveTo(36, -82); ctx.quadraticCurveTo(64 + sp * 6, -60, 86, -44); ctx.lineTo(42, -34); ctx.closePath(); fs(ctx, '#fff3d6', 1.8);
    // sails billow with speed
    var b = 6 + sp * 8 + Math.sin(t * 3) * 1.2;
    var sail = function (x0, x1, y0, y1) {
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, y0 - 4, x1, y0);
      ctx.quadraticCurveTo(x1 + b, (y0 + y1) / 2, x1 + 2, y1);
      ctx.quadraticCurveTo((x0 + x1) / 2, y1 + 6, x0 - 2, y1);
      ctx.quadraticCurveTo(x0 + b * 0.6, (y0 + y1) / 2, x0, y0); ctx.closePath();
      fs(ctx, '#fff8e6', 2.2);
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(200,170,120,.28)'; ctx.fillRect(x0 - 10, y1 - 8, x1 - x0 + 20, 12); ctx.restore();
    };
    sail(-30, 30, -104, -42);
    if (rogerReady) ctx.drawImage(rogerImg, -20 + b * 0.4, -95, 42, 42);
    sail(20, 48, -78, -44);
    ctx.strokeStyle = '#5a3419'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-34, -105); ctx.lineTo(34, -105); ctx.moveTo(17, -79); ctx.lineTo(51, -79); ctx.stroke();
    // crow's nest and the flag
    rect(ctx, -7, -116, 14, 7, 2); fs(ctx, '#7a4b28', 1.6);
    var n = 7, pts = [];
    for (var i = 0; i <= n; i++) { var u = i / n; pts.push([-u * 30, -126 + Math.sin(t * 7 - u * 5) * 2.6 * u]); }
    ctx.beginPath(); ctx.moveTo(0, -118); ctx.lineTo(0, -128); fs(ctx, null, 2.4);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i <= n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    for (i = n; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 13);
    ctx.closePath(); fs(ctx, '#1b1410', 1.4);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-12, -120 + Math.sin(t * 7 - 2) * 1.2, 3.2, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* ---------------------------------------------------------------- state */
  var canvas = doc.getElementById('sea'), ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, zoom = 1;
  var ship = { x: 1420, y: 1580, vx: 0, vy: 0, face: 1, faceT: 1, wake: [], route: [] };
  var cam = { x: ship.x, y: ship.y };
  var auto = null;                  // autopilot target {x, y, isle, fast}
  var keys = {};
  var mode = 'intro';               // intro | sail | panel | chart
  var openId = null;
  var T = 0, last = 0;
  var particles = [];
  var hintShown = true;
  var visited = {};
  try { (JSON.parse(localStorage.getItem('uptime.visited') || '[]') || []).forEach(function (id) { if (byId[id]) visited[id] = 1; }); } catch (e) { }
  function saveVisited() { try { localStorage.setItem('uptime.visited', JSON.stringify(Object.keys(visited))); } catch (e) { } }
  function saveTrip() {
    try { sessionStorage.setItem('uptime.trip', JSON.stringify({ x: ship.x, y: ship.y, face: ship.faceT, route: ship.route.slice(-300) })); } catch (e) { }
  }

  var el = {
    intro: doc.getElementById('intro'), setSail: doc.getElementById('set-sail'),
    panel: doc.getElementById('panel'), panelIsle: doc.getElementById('panel-isle'), panelBody: doc.getElementById('panel-body'),
    panelClose: doc.getElementById('panel-close'), panelNext: doc.getElementById('panel-next'), panelBack: doc.getElementById('panel-back'),
    chart: doc.getElementById('chart'), chartMap: doc.getElementById('chart-map'), chartList: doc.getElementById('chart-list'),
    chartOpen: doc.getElementById('open-chart'), chartClose: doc.getElementById('chart-close'),
    land: doc.getElementById('land'), landName: doc.getElementById('land-name'),
    compass: doc.getElementById('compass'), needle: doc.getElementById('needle'), nextName: doc.getElementById('next-name'), nextDist: doc.getElementById('next-dist'),
    foundN: doc.getElementById('found-n'), foundOf: doc.getElementById('found-of'), foundBar: doc.getElementById('found-bar'),
    hint: doc.getElementById('hint'), toast: doc.getElementById('toast')
  };
  el.foundOf.textContent = ISLES.length;
  if (coarse) el.hint.innerHTML = 'Tap the sea to sail. Tap an island to land.';

  /* ------------------------------------------------------------- geometry */
  function margin(th) { return 30 + 38 * Math.abs(Math.cos(th)) + 70 * Math.max(0, Math.sin(th)); }
  function edge(is, th) { return is.shape.f(th) * (is.rock ? 1.04 : 1.1); }
  function relTh(is, x, y) { return Math.atan2((y - is.y) / SQ, x - is.x); }
  function distSq(is, x, y) { return Math.hypot(x - is.x, (y - is.y) / SQ); }
  function dockPoint(is, fromX, fromY) {
    var th = relTh(is, fromX, fromY), rr = edge(is, th) + margin(th) + 26;
    return { x: is.x + Math.cos(th) * rr, y: is.y + Math.sin(th) * rr * SQ };
  }
  function nearIsle() {
    var best = null, bd = 1e9;
    ISLES.forEach(function (is) {
      var th = relTh(is, ship.x, ship.y), d = distSq(is, ship.x, ship.y) - edge(is, th) - margin(th);
      if (d < 95 && d < bd) { bd = d; best = is; }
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
  var lastScale = 0;
  function resize() {
    W = innerWidth; H = innerHeight;
    DPR = Math.min(devicePixelRatio || 1, W < 700 ? 1.75 : 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    zoom = clamp(Math.min(W / 1300, H / 820), 0.52, 1.05);
    var s = Math.max(1, Math.min(2, DPR) * zoom * 1.05);
    if (!lastScale || Math.abs(s - lastScale) / lastScale > 0.2) { spriteScale = s; lastScale = s; paintAll(); }
  }

  /* -------------------------------------------------------------- input */
  var KEYMAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = KEYMAP[e.code];
    if (mode === 'intro') {
      if (k) { startSailing(); }
      else return;
    }
    if (e.code === 'Escape') {
      if (mode === 'chart') { closeChart(); e.preventDefault(); }
      else if (mode === 'panel') { closePanel(); e.preventDefault(); }
      return;
    }
    if (e.code === 'KeyM') { mode === 'chart' ? closeChart() : openChart(); e.preventDefault(); return; }
    if (mode === 'panel' && k && e.code.indexOf('Key') === 0) closePanel();
    if (mode !== 'sail') return;
    if (k) { keys[k] = 1; e.preventDefault(); return; }
    var onButton = e.target && e.target.closest && e.target.closest('button, a, input');
    if (e.code === 'KeyE' || ((e.code === 'Enter' || e.code === 'Space') && !onButton)) {
      var n = nearIsle(); if (n) { openIsle(n.id); e.preventDefault(); }
    }
  });
  addEventListener('keyup', function (e) { var k = KEYMAP[e.code]; if (k) keys[k] = 0; });
  addEventListener('blur', function () { keys = {}; });

  var pressing = false;
  function toWorld(cx, cy) { return { x: (cx - W / 2) / zoom + cam.x, y: (cy - H / 2) / zoom + cam.y }; }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode === 'intro') return;
    if (mode === 'panel') { closePanel(); }
    if (mode !== 'sail') return;
    var p = toWorld(e.clientX, e.clientY), is = hitIsle(p.x, p.y);
    if (is) { sailTo(is.id); pressing = false; return; }
    auto = { x: p.x, y: p.y, born: T };
    pressing = true; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    dropHint();
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = toWorld(e.clientX, e.clientY);
    if (pressing && auto && !auto.isle) { auto.x = p.x; auto.y = p.y; return; }
    if (e.pointerType === 'mouse') canvas.style.cursor = mode === 'sail' && hitIsle(p.x, p.y) ? 'pointer' : 'crosshair';
  });
  function release() { pressing = false; }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });

  /* ------------------------------------------------------------- actions */
  function dropHint() { if (hintShown) { hintShown = false; el.hint.classList.add('gone'); } }
  function sailTo(id) {
    var is = byId[id]; if (!is) return;
    var p = dockPoint(is, ship.x, ship.y);
    auto = { x: p.x, y: p.y, isle: id, fast: Math.hypot(p.x - ship.x, p.y - ship.y) > 700, born: T };
    dropHint();
  }
  function startSailing() {
    if (mode !== 'intro') return;
    mode = 'sail';
    el.intro.classList.add('leaving');
    setTimeout(function () { el.intro.hidden = true; el.intro.classList.remove('leaving'); }, 430);
    try { sessionStorage.setItem('uptime.sailing', '1'); } catch (e) { }
    canvas.focus && canvas.focus();
  }
  var lastFocus = null;
  function openIsle(id) {
    var is = byId[id]; if (!is) return;
    if (mode === 'chart') closeChart(true);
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
    el.panelBody.appendChild(clone);
    el.panelBody.scrollTop = 0;
    var first = !visited[id];
    visited[id] = 1; saveVisited(); updateFound();
    var nx = nextIsle();
    el.panelNext.textContent = nx ? 'Sail to ' + nx.name : 'Sail home';
    el.panel.hidden = false;
    el.land.hidden = true;
    setTimeout(function () { el.panelClose.focus({ preventScroll: true }); }, 30);
    try { history.replaceState(null, '', '#' + id); } catch (e) { }
    if (first) {
      burst(is);
      var n = Object.keys(visited).length;
      if (n === ISLES.length) toast('Chart complete. Thanks for sailing with me.');
      else toast('Island found: ' + is.name + ' (' + n + ' of ' + ISLES.length + ')');
    }
  }
  function closePanel() {
    if (mode !== 'panel') return;
    el.panel.hidden = true; mode = 'sail'; openId = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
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
  function burst(is) {
    var cols = ['#ffcf3f', '#c8372d', '#4fe0ff', '#7ddc7a', '#fff'];
    for (var i = 0; i < 46; i++) {
      var a = Math.random() * 6.2832, sp = 120 + Math.random() * 220;
      particles.push({ x: is.x, y: is.y - is.h - 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 260, life: 1.4 + Math.random() * 0.6, age: 0, c: cols[i % cols.length], r: Math.random() * 6.28 });
    }
  }

  el.setSail.addEventListener('click', startSailing);
  el.panelClose.addEventListener('click', closePanel);
  el.panelBack.addEventListener('click', closePanel);
  el.panelNext.addEventListener('click', function () {
    var nx = nextIsle() || byId.home; closePanel(); sailTo(nx.id);
  });
  el.land.addEventListener('click', function () { var n = nearIsle(); if (n) openIsle(n.id); });
  el.compass.addEventListener('click', function () {
    if (mode === 'intro') startSailing();
    if (mode === 'panel') closePanel();
    var nx = nextIsle() || byId.home; sailTo(nx.id);
  });
  el.chartOpen.addEventListener('click', function () { mode === 'chart' ? closeChart() : openChart(); });
  el.chartClose.addEventListener('click', function () { closeChart(); });
  el.chart.addEventListener('click', function (e) { if (e.target === el.chart) closeChart(); });

  /* --------------------------------------------------------------- chart */
  var chartSvg, chartShip, chartRoute, chartMarks = {};
  function buildChart() {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + WORLD.w + ' ' + WORLD.h);
    svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', 'Sea chart');
    var s = '<defs><pattern id="grid" width="400" height="400" patternUnits="userSpaceOnUse"><path d="M400 0H0V400" fill="none" stroke="#b99a5f" stroke-width="3" stroke-dasharray="14 14" opacity=".5"/></pattern>' +
      '<radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="60%" stop-color="#e9d6a6" stop-opacity="0"/><stop offset="100%" stop-color="#a77d3e" stop-opacity=".45"/></radialGradient></defs>' +
      '<rect width="' + WORLD.w + '" height="' + WORLD.h + '" fill="#efdcae"/><rect width="' + WORLD.w + '" height="' + WORLD.h + '" fill="url(#grid)"/>' +
      '<g transform="translate(3640 380)" fill="none" stroke="#5a3f22" stroke-width="6"><circle r="150"/><circle r="120" stroke-dasharray="10 12"/>' +
      '<path d="M0-190L22-22 0 0-22-22Z" fill="#c8372d"/><path d="M0 190L22 22 0 0-22 22Z" fill="#5a3f22"/><path d="M190 0L22 22 0 0 22-22Z" fill="#5a3f22"/><path d="M-190 0L-22 22 0 0-22-22Z" fill="#5a3f22"/>' +
      '<text y="-205" text-anchor="middle" font-family="Pirata One, serif" font-size="80" fill="#5a3f22" stroke="none">N</text></g>' +
      '<text x="3700" y="2700" text-anchor="middle" font-family="Pirata One, serif" font-size="90" fill="#7a5a32" opacity=".8">Here be dragons</text>' +
      '<g fill="#4fa36a" stroke="#3b2612" stroke-width="8"><path d="M3500 2560q40-90 80 0z"/><path d="M3610 2560q40-110 80 0z"/><path d="M3720 2560q40-90 80 0z"/><path d="M3830 2560q30-150 70-120 20 30-10 60z"/></g>' +
      '<polyline id="chart-route" fill="none" stroke="#c8372d" stroke-width="10" stroke-dasharray="24 22" stroke-linecap="round" stroke-linejoin="round" points=""/>';
    ISLES.forEach(function (is) {
      s += '<g class="isle-g" tabindex="0" role="button" data-id="' + is.id + '" aria-label="Sail to ' + is.name.replace(/"/g, '') + '">' +
        '<path d="' + svgPath(is.shape.pts, 1.15, is.x, is.y) + '" fill="#f6e6bb" stroke="#3b2612" stroke-width="7"/>' +
        '<path d="' + svgPath(is.shape.pts, 0.85, is.x, is.y) + '" fill="#a9c98a" stroke="#3b2612" stroke-width="4"/>' +
        '<text x="' + is.x + '" y="' + Math.round(is.y + is.r * SQ * 1.15 + 80) + '" text-anchor="middle" font-family="Pirata One, serif" font-size="78" fill="#2b2117">' + is.name.replace(/&/g, '&amp;') + '</text>' +
        '<g class="mark" transform="translate(' + is.x + ' ' + is.y + ')"></g></g>';
    });
    s += '<g id="chart-ship"><circle r="46" fill="#fff" stroke="#2b2117" stroke-width="8"/><path d="M-24 6h48l-10 16h-28z M0 6v-38l20 26z" fill="#2b2117"/></g>' +
      '<rect width="' + WORLD.w + '" height="' + WORLD.h + '" fill="url(#vig)" pointer-events="none"/>';
    svg.innerHTML = s;
    el.chartMap.appendChild(svg);
    chartSvg = svg; chartShip = svg.querySelector('#chart-ship'); chartRoute = svg.querySelector('#chart-route');
    svg.querySelectorAll('.isle-g').forEach(function (g) {
      chartMarks[g.getAttribute('data-id')] = g.querySelector('.mark');
      var go = function () { var id = g.getAttribute('data-id'); closeChart(); sailTo(id); };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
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
    if (mode === 'panel') closePanel();
    if (!chartSvg) buildChart();
    ISLES.forEach(function (is) {
      var seen = !!visited[is.id];
      chartMarks[is.id].innerHTML = seen ? '<path d="M-40-40L40 40M40-40L-40 40" stroke="#c8372d" stroke-width="22" stroke-linecap="round"/>' : '';
      is.li.classList.toggle('seen', seen);
      is.li.querySelector('.tick').textContent = seen ? '\u2713' : (TOUR.indexOf(is.id) + 1);
    });
    chartShip.setAttribute('transform', 'translate(' + Math.round(ship.x) + ' ' + Math.round(ship.y) + ')');
    chartRoute.setAttribute('points', ship.route.map(function (p) { return Math.round(p[0]) + ',' + Math.round(p[1]); }).join(' ') + ' ' + Math.round(ship.x) + ',' + Math.round(ship.y));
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
  var MAX = 300;
  function update(dt) {
    var ix = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), iy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), tx = 0, ty = 0;
    var steering = mode === 'sail';
    if (steering && (ix || iy)) {
      var l = Math.hypot(ix, iy); tx = ix / l * MAX; ty = iy / l * MAX; auto = null; dropHint();
    } else if (steering && auto) {
      var dx = auto.x - ship.x, dy = auto.y - ship.y, d = Math.hypot(dx, dy);
      var top = MAX * (auto.fast ? 1.7 : 1);
      var near = auto.isle && d < 150 && nearIsle() === byId[auto.isle];
      if (T - auto.born > 25) { auto = null; }
      else if (d < 16 || near) {
        var arrived = auto.isle; auto = null;
        if (arrived) openIsle(arrived);
      } else {
        var sp = top * Math.min(1, d / 220);
        tx = dx / d * sp; ty = dy / d * sp;
        // steer round islands that are in the way
        ISLES.forEach(function (is) {
          if (is.id === auto.isle) return;
          var th = relTh(is, ship.x, ship.y), gap = distSq(is, ship.x, ship.y) - edge(is, th) - margin(th);
          if (gap < 170) {
            var nx = Math.cos(th), ny = Math.sin(th), push = (170 - gap) / 170;
            var gx = -ny, gy = nx;
            if (tx * gx + ty * gy < 0) { gx = -gx; gy = -gy; }   // slide round on the side the target is on
            var into = -(tx * nx + ty * ny);
            if (into > 0) { tx += nx * into * push * 1.1 + gx * top * push * 0.7; ty += ny * into * push * 1.1 + gy * top * push * 0.7; }
          }
        });
      }
    }
    var k = 1 - Math.exp(-dt * (auto && auto.fast ? 3 : 2.4));
    ship.vx += (tx - ship.vx) * k; ship.vy += (ty - ship.vy) * k;
    ship.x += ship.vx * dt; ship.y += ship.vy * dt;

    // keep off the land
    ISLES.forEach(function (is) {
      var th = relTh(is, ship.x, ship.y), lim = edge(is, th) + margin(th), d = distSq(is, ship.x, ship.y);
      if (d < lim) {
        ship.x = is.x + Math.cos(th) * lim; ship.y = is.y + Math.sin(th) * lim * SQ;
        var nx = Math.cos(th), ny = Math.sin(th) * SQ, nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
        var dot = ship.vx * nx + ship.vy * ny;
        if (dot < 0) { ship.vx -= dot * nx; ship.vy -= dot * ny; }
      }
    });
    ROCKS.forEach(function (r) {
      var dx = ship.x - r.x, dy = ship.y - r.y, d = Math.hypot(dx, dy), lim = 46 * r.s + 30;
      if (d < lim && d > 0.01) { ship.x = r.x + dx / d * lim; ship.y = r.y + dy / d * lim; }
    });
    ship.x = clamp(ship.x, 80, WORLD.w - 80); ship.y = clamp(ship.y, 140, WORLD.h - 60);

    var speed = Math.hypot(ship.vx, ship.vy);
    if (Math.abs(ship.vx) > 18) ship.faceT = ship.vx > 0 ? 1 : -1;
    ship.face += (ship.faceT - ship.face) * Math.min(1, dt * 5);

    if (speed > 25 && (!ship.wake.length || T - ship.wake[ship.wake.length - 1].t > 0.05)) ship.wake.push({ x: ship.x, y: ship.y, t: T });
    while (ship.wake.length && T - ship.wake[0].t > 1.2) ship.wake.shift();
    var lr = ship.route[ship.route.length - 1];
    if (!lr || Math.hypot(ship.x - lr[0], ship.y - lr[1]) > 60) { ship.route.push([ship.x, ship.y]); if (ship.route.length > 600) ship.route.shift(); }

    // camera: lead the ship a little, and slide over when a panel covers part of the screen
    var ox = 0, oy = 0, fx = ship.x, fy = ship.y - 40;
    if (mode === 'panel' && byId[openId]) {
      var oi = byId[openId]; fx = (oi.x + ship.x) / 2; fy = (oi.y - oi.h - 30 + ship.y) / 2;
      if (W > 760) ox = Math.min(470, W) / 2 / zoom; else oy = H * 0.36 / zoom;
    }
    var lead = reduceMotion ? 0 : 0.3;
    var cx = fx + ship.vx * lead + ox, cy = fy + ship.vy * lead + oy;
    var ck = 1 - Math.exp(-dt * 3);
    cam.x += (cx - cam.x) * ck; cam.y += (cy - cam.y) * ck;
    var hw = W / 2 / zoom, hh = H / 2 / zoom;
    cam.x = hw * 2 > WORLD.w ? WORLD.w / 2 : clamp(cam.x, hw - 120, WORLD.w - hw + 120 + ox);
    cam.y = hh * 2 > WORLD.h ? WORLD.h / 2 : clamp(cam.y, hh - 160, WORLD.h - hh + 120 + oy);

    CLOUDS.forEach(function (c) { c.x += dt * 9; if (c.x > WORLD.w + 300) c.x = -300; });
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.age += dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99; p.r += dt * 8;
      if (p.age > p.life) particles.splice(i, 1);
    }
  }

  /* ---------------------------------------------------------------- render */
  function drawWater(t, x0, y0, x1, y1) {
    // sun-lit base
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#46bdeb'); g.addColorStop(1, '#2a98d4');
    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // towards the edge of the chart the water fades to deep blue
    var E = 420, deep = 'rgba(14,60,110,.5)', clear = 'rgba(14,60,110,0)', eg;
    if (x0 < E) { eg = ctx.createLinearGradient(E, 0, -60, 0); eg.addColorStop(0, clear); eg.addColorStop(1, deep); ctx.fillStyle = eg; ctx.fillRect(x0, y0, E - x0, y1 - y0); }
    if (x1 > WORLD.w - E) { eg = ctx.createLinearGradient(WORLD.w - E, 0, WORLD.w + 60, 0); eg.addColorStop(0, clear); eg.addColorStop(1, deep); ctx.fillStyle = eg; ctx.fillRect(WORLD.w - E, y0, x1 - WORLD.w + E, y1 - y0); }
    if (y0 < E) { eg = ctx.createLinearGradient(0, E, 0, -60); eg.addColorStop(0, clear); eg.addColorStop(1, deep); ctx.fillStyle = eg; ctx.fillRect(x0, y0, x1 - x0, E - y0); }
    if (y1 > WORLD.h - E) { eg = ctx.createLinearGradient(0, WORLD.h - E, 0, WORLD.h + 60); eg.addColorStop(0, clear); eg.addColorStop(1, deep); ctx.fillStyle = eg; ctx.fillRect(x0, WORLD.h - E, x1 - x0, y1 - WORLD.h + E); }
    // soft light patches
    var C = 520, i, j;
    for (i = Math.floor(x0 / C) - 1; i <= Math.ceil(x1 / C); i++) for (j = Math.floor(y0 / C) - 1; j <= Math.ceil(y1 / C); j++) {
      var h1 = hash(i, j, 11), h2 = hash(i, j, 12);
      if (h1 > 0.55) continue;
      var px = (i + h1) * C + Math.sin(t * 0.2 + h2 * 6) * 30, py = (j + h2) * C;
      var rg = ctx.createRadialGradient(px, py, 10, px, py, 220);
      rg.addColorStop(0, 'rgba(130,225,250,.22)'); rg.addColorStop(1, 'rgba(130,225,250,0)');
      ctx.fillStyle = rg; ctx.fillRect(px - 220, py - 220, 440, 440);
    }
    // wave crests
    var CW = 130, tt = reduceMotion ? t * 0.3 : t;
    ctx.lineCap = 'round';
    for (i = Math.floor(x0 / CW); i <= Math.ceil(x1 / CW); i++) for (j = Math.floor(y0 / CW); j <= Math.ceil(y1 / CW); j++) {
      var a = hash(i, j, 1), b = hash(i, j, 2), c = hash(i, j, 3);
      var wx = (i + a) * CW, wy = (j + b) * CW, ph = (tt / 3.4 + c) % 1, al = Math.sin(ph * Math.PI);
      var w = 10 + ph * 12 + a * 6;
      ctx.strokeStyle = 'rgba(255,255,255,' + (al * 0.6).toFixed(3) + ')'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(wx - w, wy + 2); ctx.quadraticCurveTo(wx - w * 0.4, wy - 5 * al, wx, wy); ctx.quadraticCurveTo(wx + w * 0.4, wy - 5 * al, wx + w, wy + 2); ctx.stroke();
      if (c > 0.72) {
        var sp = Math.max(0, Math.sin((tt * 0.9 + a * 7) * 2.2)), sx = wx + 40, sy = wy + 34, s = 2 + sp * 3.5;
        if (sp > 0.05) { ctx.fillStyle = 'rgba(255,255,255,' + (sp * 0.85).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(sx, sy - s); ctx.lineTo(sx + s * 0.35, sy); ctx.lineTo(sx, sy + s); ctx.lineTo(sx - s * 0.35, sy); ctx.closePath(); ctx.fill(); }
      }
    }
  }
  function drawFoam(is, t) {
    ctx.save();
    var k = 1.13 + Math.sin(t * 1.4 + is.seed) * 0.015;
    ctx.beginPath(); trace(ctx, is.shape.pts, k * (is.rock ? 0.96 : 1), is.x, is.y);
    ctx.setLineDash([16, 12]); ctx.lineDashOffset = -t * 14;
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3.2; ctx.stroke();
    var p = (t * 0.35 + is.seed * 0.1) % 1;
    ctx.setLineDash([]);
    ctx.beginPath(); trace(ctx, is.shape.pts, 1.16 + p * 0.22, is.x, is.y);
    ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - p) * 0.45).toFixed(3) + ')'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
  }
  function drawIsle(is, t) {
    drawFoam(is, t);
    var b = is.spriteBox;
    ctx.drawImage(is.sprite, is.x + b.x, is.y + b.y, b.w, b.h);
    ctx.save(); ctx.translate(is.x, is.y - is.h);
    LAND[is.id].fx(ctx, is, reduceMotion ? t * 0.4 : t);
    if (visited[is.id]) {
      // a little flag planted on islands you've been to
      var fx = -is.r * is.g * 0.55, fy = is.r * is.g * SQ * 0.45;
      flag(ctx, fx, fy - 46, 18, 12, t + is.seed, '#c8372d');
    }
    ctx.restore();
  }
  function drawRock(r, t) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.scale(r.s, r.s);
    var p = (t * 0.4 + r.seed % 7 / 7) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - p) * 0.6).toFixed(3) + ')'; ctx.lineWidth = 2;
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
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(x, 4, 30, 7, 0, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    var hb = Math.sin(t * 1.6) * 6;
    ctx.beginPath(); ctx.moveTo(60, 4); ctx.quadraticCurveTo(66, -70 + hb, 96, -76 + hb); ctx.quadraticCurveTo(122, -76 + hb, 118, -58 + hb); ctx.quadraticCurveTo(96, -56 + hb, 84, 4); ctx.closePath(); fs(ctx, '#4fa36a', 2.2);
    ctx.beginPath(); ctx.arc(102, -68 + hb, 3.2, 0, 6.2832); ctx.fillStyle = OL; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(72, 4, 22, 6, 0, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(43,33,23,.55)'; ctx.font = '400 46px "Pirata One", Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Here be dragons', -20, 90);
    ctx.restore();
  }
  function drawWake(t) {
    var wk = ship.wake; if (wk.length < 2) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      for (var i = 0; i < wk.length; i++) {
        var p = wk[i], q = wk[Math.min(i + 1, wk.length - 1)], o = wk[Math.max(i - 1, 0)];
        var dx = q.x - o.x, dy = q.y - o.y, l = Math.hypot(dx, dy) || 1, age = (T - p.t) / 1.2, spread = 10 + age * 34;
        var x = p.x + (-dy / l) * spread * side, y = p.y + 4 + (dx / l) * spread * side * 0.6;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.stroke();
    }
    for (var j = 0; j < wk.length; j += 2) {
      var a = (T - wk[j].t) / 1.2;
      ctx.fillStyle = 'rgba(255,255,255,' + ((1 - a) * 0.4).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(wk[j].x, wk[j].y + 4, 6 + a * 14, 3 + a * 6, 0, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function drawTarget(t) {
    if (!auto || auto.isle) return;
    var p = (t * 1.2) % 1;
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + (1 - p).toFixed(3) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(auto.x, auto.y, 10 + p * 26, (10 + p * 26) * 0.5, 0, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = '#c8372d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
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
      ctx.strokeStyle = shadow ? '#0c3b5e' : '#fff'; ctx.lineWidth = shadow ? 4 : 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-16, -2 - f); ctx.quadraticCurveTo(-8, -8 - f * 0.5, 0, 0); ctx.quadraticCurveTo(8, -8 - f * 0.5, 16, -2 - f); ctx.stroke();
      if (!shadow) { ctx.strokeStyle = 'rgba(43,33,23,.6)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.restore();
    });
  }
  function drawLabels(t) {
    var nx = nextIsle(), docked = mode === 'sail' ? lastNear : (mode === 'panel' ? byId[openId] : null);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ISLES.forEach(function (is) {
      var sx = (is.x - cam.x) * zoom + W / 2, sy = (is.y + edge(is, Math.PI / 2) * SQ + 30 - cam.y) * zoom + H / 2;
      if (sx < -200 || sx > W + 200 || sy < -60 || sy > H + 60 || is === docked) return;
      var size = W < 700 ? 17 : 21;
      ctx.font = '400 ' + size + 'px "Pirata One", Georgia, serif';
      var tw = ctx.measureText(is.name).width, seen = !!visited[is.id], w = tw + (seen ? 46 : 30), h = size + 12, x = sx - w / 2, y = sy - h / 2;
      var isNext = nx && nx.id === is.id;
      ctx.save();
      if (isNext && !reduceMotion) { ctx.translate(0, Math.sin(t * 3) * 2); }
      ctx.fillStyle = 'rgba(43,33,23,.9)'; rect(ctx, x, y + 3, w, h, 8); ctx.fill();
      ctx.fillStyle = isNext ? '#ffe39a' : '#fdf6e3'; rect(ctx, x, y, w, h, 8); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = OL; ctx.fillText(is.name, sx + (seen ? 8 : 0), sy + 1);
      if (seen) {
        ctx.beginPath(); ctx.arc(x + 16, sy, 8, 0, 6.2832); ctx.fillStyle = '#2f8a4a'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x + 12, sy); ctx.lineTo(x + 15, sy + 3); ctx.lineTo(x + 20, sy - 3); ctx.stroke();
      }
      ctx.restore();
    });
  }
  function drawClouds(t) {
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

  function render(t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var hw = W / 2 / zoom, hh = H / 2 / zoom, x0 = cam.x - hw, y0 = cam.y - hh, x1 = cam.x + hw, y1 = cam.y + hh;
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-cam.x, -cam.y);
    drawWater(t, x0 - 10, y0 - 10, x1 + 10, y1 + 10);
    drawCloudShadows();
    drawGulls(t, true);
    drawWake(t);
    drawTarget(t);

    var items = [];
    ISLES.forEach(function (is) {
      var b = is.spriteBox;
      if (is.x + b.x + b.w < x0 - 200 || is.x + b.x > x1 + 200 || is.y + b.y + b.h < y0 - 200 || is.y + b.y > y1 + 260) return;
      items.push([is.y, function () { drawIsle(is, t); }]);
    });
    ROCKS.forEach(function (r) {
      if (r.x < x0 - 80 || r.x > x1 + 80 || r.y < y0 - 80 || r.y > y1 + 80) return;
      items.push([r.y, function () { drawRock(r, t); }]);
    });
    if (SERPENT.x > x0 - 300 && SERPENT.x < x1 + 300 && SERPENT.y > y0 - 200 && SERPENT.y < y1 + 200) items.push([SERPENT.y, function () { drawSerpent(t); }]);
    items.push([ship.y, function () {
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.scale(0.86, 0.86); drawShip(ctx, t, ship.face, Math.hypot(ship.vx, ship.vy)); ctx.restore();
    }]);
    items.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < items.length; i++) items[i][1]();

    particles.forEach(function (p) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.fillStyle = p.c; ctx.fillRect(-5, -3, 10, 6); ctx.strokeStyle = OL; ctx.lineWidth = 1; ctx.strokeRect(-5, -3, 10, 6);
      ctx.restore();
    });
    drawGulls(t, false);
    ctx.restore();

    drawLabels(t);
    drawClouds(t);
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(10,50,90,0)'); vg.addColorStop(1, 'rgba(10,50,90,.28)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  /* ------------------------------------------------------------------ HUD */
  var hudT = 0, lastNear = null;
  function hud() {
    var nx = nextIsle() || byId.home;
    var dx = nx.x - ship.x, dy = nx.y - ship.y, d = Math.hypot(dx, dy);
    el.needle.style.transform = 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI + 90).toFixed(1) + 'deg)';
    el.nextName.textContent = nx.name;
    el.nextDist.textContent = nextIsle() ? (d / 100).toFixed(1) + ' nm away' : 'All islands found';
    var near = mode === 'sail' ? nearIsle() : null;
    if (near !== lastNear) {
      lastNear = near;
      if (near) { el.landName.textContent = near.name; el.land.hidden = false; }
      else el.land.hidden = true;
    }
  }

  /* ----------------------------------------------------------------- loop */
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; T += dt;
    update(dt);
    render(T);
    if (T - hudT > 0.1) { hudT = T; hud(); }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- start */
  function start() {
    resize();
    addEventListener('resize', function () { clearTimeout(start.rt); start.rt = setTimeout(resize, 120); });
    updateFound();
    var trip = null;
    try { trip = JSON.parse(sessionStorage.getItem('uptime.trip') || 'null'); } catch (e) { }
    if (trip && isFinite(trip.x) && isFinite(trip.y)) {
      ship.x = trip.x; ship.y = trip.y; ship.face = ship.faceT = trip.face || 1; ship.route = trip.route || [];
    }
    var at = q.get('at');
    if (at && byId[at]) { var p0 = dockPoint(byId[at], byId[at].x + 60, byId[at].y + 400); ship.x = p0.x; ship.y = p0.y; }
    cam.x = ship.x; cam.y = ship.y - 40;
    addEventListener('pagehide', saveTrip);
    addEventListener('beforeunload', saveTrip);

    var hashId = decodeURIComponent(location.hash.slice(1));
    var sailing = false;
    try { sailing = sessionStorage.getItem('uptime.sailing') === '1'; } catch (e) { }
    if (q.get('intro') === '1') sailing = false;
    if (byId[hashId]) {
      if (!trip && !at) { var p = dockPoint(byId[hashId], byId[hashId].x + 40, byId[hashId].y + 400); ship.x = p.x; ship.y = p.y; cam.x = ship.x; cam.y = ship.y; }
      mode = 'sail'; el.intro.hidden = true; openIsle(hashId);
      cam.x = ship.x + (W > 760 ? Math.min(470, W) / 2 / zoom : 0); cam.y = ship.y + (W > 760 ? 0 : H * 0.3 / zoom);
    } else if (sailing || at || q.get('intro') === '0') {
      mode = 'sail'; el.intro.hidden = true;
    } else {
      mode = 'intro'; el.intro.hidden = false;
      setTimeout(function () { el.setSail.focus({ preventScroll: true }); }, 60);
    }
    if (q.get('chart') === '1') openChart();
    requestAnimationFrame(function (n) { last = n; requestAnimationFrame(frame); });
  }

  var fontsReady = doc.fonts && doc.fonts.load ? Promise.all([
    doc.fonts.load('400 20px "Pirata One"'), doc.fonts.load('700 10px Archivo')
  ]) : Promise.resolve();
  var started = false;
  var go = function () { if (!started) { started = true; start(); } };
  fontsReady.then(go, go);
  setTimeout(go, 1800);
})();
