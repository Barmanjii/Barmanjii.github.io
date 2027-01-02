/* Going ashore. The captain leaves the ship, walks the island, digs at the X and opens the chest that holds the work.
   Where you can walk and where the X goes are worked out from the painted landmarks, so a new island needs no extra data. */
window.UptimeShore = function (k, E) {
  'use strict';
  var SQ = k.SQ, OL = k.OL, ship = k.ship, el = k.doc.getElementById('ashore'), TAU = Math.PI * 2;
  var CELL = 4, RUN = 215, WALK = 105, maps = {};
  function digTime() { return 1.9 * (1 - 0.45 * E.growth.strength()); }   // the gym pays off here
  var $ = function (id) { return k.doc.getElementById(id); };
  var ui = { kick: $('ashore-kick'), title: $('ashore-title'), line: $('ashore-line'), dig: $('ashore-dig'), digText: $('ashore-dig-text'), skip: $('ashore-skip'), leave: $('ashore-leave') };

  /* ------------------------------------------------------------ the ground */
  // A grid over the island's raised top, in units from its centre. A cell is free when no landmark is painted over it,
  // so nobody walks through a house or up a tree.
  function mapOf(is) {
    if (maps[is.id]) return maps[is.id];
    var rx = is.r * 1.3, ry = rx * SQ, w = Math.ceil(rx * 2 / CELL), h = Math.ceil(ry * 2 / CELL), n = w * h, i, x, y;
    var cv = k.doc.createElement('canvas'); cv.width = w; cv.height = h;
    var c = cv.getContext('2d', { willReadFrequently: true });
    c.scale(1 / CELL, 1 / CELL); c.translate(rx, ry); E.paintLand(c, is);
    var px = c.getImageData(0, 0, w, h).data, free = new Uint8Array(n), room = new Uint8Array(n), seen = new Uint8Array(n);
    var m = { w: w, h: h, px: function (i) { return [(i % w + 0.5) * CELL - rx, ((i / w | 0) + 0.5) * CELL - ry]; },
      cell: function (lx, ly) { var a = Math.floor((lx + rx) / CELL), b = Math.floor((ly + ry) / CELL); return a < 0 || b < 0 || a >= w || b >= h ? -1 : b * w + a; }, free: seen };
    function solid(i) { return px[i * 4 + 3] > 80; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; var p = m.px(i), th = Math.atan2(p[1] / SQ, p[0]);
      if (Math.hypot(p[0], p[1] / SQ) < is.shape.f(th) * is.g * 0.93 && !solid(i) && !solid(i - 1) && !solid(i + 1)) free[i] = 1;
    }
    // the X goes where there is the most room around it, nearer the front when it is a tie
    var best = -1, bs = -1;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; if (free[i]) room[i] = 1 + Math.min(room[i - 1], room[i - w], room[i - w - 1], room[i - w + 1]); }
    for (y = h - 2; y > 0; y--) for (x = w - 2; x > 0; x--) {
      i = y * w + x; if (!free[i]) continue;
      room[i] = Math.min(room[i], 1 + Math.min(room[i + 1], room[i + w], room[i + w + 1], room[i + w - 1]));
      var score = Math.min(room[i], 9) + y / h; if (score > bs) { bs = score; best = i; }
    }
    // only ground that joins up with the X counts
    var q = [best]; seen[best] = 1;
    while (q.length) { i = q.pop(); [i - 1, i + 1, i - w, i + w].forEach(function (j) { if (free[j] && !seen[j]) { seen[j] = 1; q.push(j); } }); }
    m.room = room[best]; m.x = m.px(best); m.stand = near(m, m.x[0] - 19, m.x[1] + 2);
    return (maps[is.id] = m);
  }
  // The free cell closest to a point.
  function near(m, lx, ly) {
    var b = 1e9, at = -1;
    for (var i = 0; i < m.free.length; i++) if (m.free[i]) { var p = m.px(i), d = Math.hypot(p[0] - lx, (p[1] - ly) / SQ); if (d < b) { b = d; at = i; } }
    return at;
  }
  function clearLine(m, a, b) {
    var n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
    for (var i = 0; i <= n; i++) { var c = m.cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (c < 0 || !m.free[c]) return false; }
    return true;
  }
  // Shortest way over free ground, with the needless corners taken out.
  function route(m, from, to) {
    var prev = new Int32Array(m.w * m.h).fill(-1), q = [from], h = 0, w = m.w, i, out = [], pts = [];
    prev[from] = from;
    while (h < q.length && prev[to] < 0) { i = q[h++]; [i - 1, i + 1, i - w, i + w].forEach(function (j) { if (m.free[j] && prev[j] < 0) { prev[j] = i; q.push(j); } }); }
    if (prev[to] < 0) return [];
    for (i = to; i !== from; i = prev[i]) pts.unshift(m.px(i));
    var at = m.px(from);
    while (pts.length) {
      var j = pts.length - 1;
      while (j > 0 && !clearLine(m, at, pts[j])) j = j > 8 ? j - 4 : j - 1;
      at = pts[j]; out.push(at); pts = pts.slice(j + 1);
    }
    return out;
  }

  /* ------------------------------------------------------------ the captain */
  var is = null, M = null, phase = '', W = null, path = [], pace = WALK, then = null, t0 = 0, strokes = 0;
  function world(p) { return [is.x + p[0], is.y - is.h + p[1]]; }
  function here() { return near(M, W.x - is.x, W.y - is.y + is.h); }
  // From the ship along the beach to the easiest way up, as points in the world.
  function wayUp() {
    var th = E.relTh(is, ship.x, ship.y), best = null, bs = 1e9, i, a, out = [[ship.x, ship.y]];
    function beach(a) { var r = is.shape.f(a) * (is.rock ? 1 : 1.03); return [is.x + Math.cos(a) * r, is.y + Math.sin(a) * r * SQ]; }
    for (i = -24; i < 24; i++) {
      a = th + i / 24 * Math.PI; var b = beach(a), c = near(M, b[0] - is.x, b[1] - is.y + is.h), p = world(M.px(c));
      var cost = Math.hypot(p[0] - b[0], (p[1] - b[1]) / SQ) * 2.2 + Math.abs(i / 24 * Math.PI) * is.r;
      if (cost < bs) { bs = cost; best = { i: i, c: c }; }
    }
    for (i = 0; ; i += best.i < 0 ? -1 : 1) { out.push(beach(th + i / 24 * Math.PI)); if (i === best.i) break; }
    return { pts: out, cell: best.c };
  }
  function length(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
  function follow(pts, speed, fn) { path = pts; pace = speed; then = fn || null; }
  function hurry(pts, most) { return Math.max(RUN, length(pts) / most); }

  function land(place) {
    is = place; M = mapOf(is); phase = 'in'; E.mode = 'shore'; E.auto = null; E.keys = {};
    var up = wayUp(), pts = up.pts.concat([world(M.px(up.cell))]);
    W = { x: ship.x, y: ship.y, dir: 1, step: 0, moving: false };
    follow(pts, hurry(pts, 1.7), function () { phase = 'free'; card(); });
    card(); el.hidden = false; k.doc.documentElement.classList.add('arriving'); E.el.land.hidden = true;
    E.zoomIn(is.r * 1.9, is.r * 1.75); E.sharpen(is);
  }
  function card() {
    var lore = is.sec.querySelector('.lore'), been = !!E.visited[is.id];
    ui.kick.textContent = is.kicker; ui.title.textContent = is.name; ui.line.textContent = lore ? lore.textContent : '';
    ui.digText.textContent = phase === 'dig' ? 'Digging' : been ? 'Open the chest' : 'Dig at the X';
    ui.dig.disabled = phase === 'dig' || phase === 'out'; ui.skip.hidden = been; ui.leave.disabled = phase === 'out';
  }
  // Run to the X and dig, or just open the chest when it is already out of the ground.
  function act() {
    if (phase === 'dig') { open(); return; }
    if (phase === 'in') { var p = path[path.length - 1]; W.x = p[0]; W.y = p[1]; phase = 'free'; }
    if (phase !== 'free') return;
    var pts = route(M, here(), M.stand).map(world); pts.push(world(M.px(M.stand)));
    follow(pts, hurry(pts, 1.2), function () {
      W.dir = 1;
      if (E.visited[is.id]) { open(); return; }
      phase = 'dig'; t0 = k.now(); strokes = 0; card();
    });
  }
  function open() { phase = 'free'; path = []; then = null; W.moving = false; E.openIsle(is.id); }

  // Back down to the ship, up the side, sails down and away.
  function leave(next) {
    if (!is || phase === 'out') return;
    var up = wayUp(), pts = route(M, here(), up.cell).map(world).concat([world(M.px(up.cell))], up.pts.reverse());
    phase = 'out'; W.next = next; card();
    follow(pts, hurry(pts, 1.8), castOff);
  }
  function castOff() {
    var th = E.relTh(is, ship.x, ship.y), next = W.next, a = th + (k.angDiff(ship.h, th) > 0 ? 0.5 : -0.5), r = E.distSq(is, ship.x, ship.y) + 210;
    for (var i = 0; i < 14; i++) E.particles.push({ x: ship.x, y: ship.y, vx: (Math.random() - 0.5) * 190, vy: -60 - Math.random() * 130, life: 0.8, age: 0, c: i % 3 ? '#ffffff' : '#7fd6f2', r: Math.random() * 6 });
    var go = { x: is.x + Math.cos(a) * r, y: is.y + Math.sin(a) * r * SQ, born: k.now() };
    off();
    if (next) next(); else E.auto = go;
  }
  // Straight back on board, with no walk: the chart, the crew picker and a change of world use this.
  function off() {
    if (!is) return;
    var was = is; is = null; M = null; W = null; phase = ''; path = []; then = null;
    el.hidden = true; k.doc.documentElement.classList.remove('arriving');
    if (E.mode === 'shore') E.mode = 'sail';
    E.zoomOut(); E.paintIsle(was);   // drop the large close up painting
  }

  function tick(dt) {
    if (!is) return;
    W.moving = false;
    if (phase === 'dig') {
      var on = k.now() - t0, n = Math.floor(on * k.spd.dig / TAU + 0.25);
      if (n > strokes) {
        strokes = n; var s = world(M.x);
        for (var i = 0; i < 9; i++) E.particles.push({ x: s[0], y: s[1], vx: -20 + Math.random() * 110, vy: -110 - Math.random() * 90, life: 0.55, age: 0, c: i % 2 ? '#8d5d31' : '#c99d57', r: Math.random() * 6, s: 0.55 });
      }
      if (on > digTime() + 0.45) open();
      return;
    }
    if (E.mode !== 'shore') return;
    var K = E.keys, ix = (K.r ? 1 : 0) - (K.l ? 1 : 0), iy = (K.d ? 1 : 0) - (K.u ? 1 : 0);
    if (phase === 'free' && (ix || iy)) {
      path = []; then = null;
      var q = Math.hypot(ix, iy), vx = ix / q * WALK * dt, vy = iy / q * WALK * SQ * dt, ok = function (x, y) { var c = M.cell(x - is.x, y - is.y + is.h); return c >= 0 && M.free[c]; };
      if (!ok(W.x, W.y)) { var p0 = world(M.px(here())); W.x = p0[0]; W.y = p0[1]; }
      // slide along whatever is in the way
      if (ok(W.x + vx, W.y + vy)) { W.x += vx; W.y += vy; } else if (vx && ok(W.x + vx, W.y)) W.x += vx; else if (vy && ok(W.x, W.y + vy)) W.y += vy;
      if (ix) W.dir = ix;
      W.moving = true; W.step += dt * 13;
      return;
    }
    var left = pace * dt;
    while (path.length && left > 0) {
      var t = path[0], dx = t[0] - W.x, dy = t[1] - W.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1) W.dir = dx > 0 ? 1 : -1;
      W.moving = true;
      if (d <= left) { W.x = t[0]; W.y = t[1]; left -= d; path.shift(); } else { W.x += dx / d * left; W.y += dy / d * left; left = 0; }
    }
    if (W.moving) W.step += pace * dt * 0.12;
    if (!path.length && then) { var f = then; then = null; f(); }
  }

  /* ------------------------------------------------------------ drawing */
  // The X, the hole and the chest, in the island's own space. Drawn on every island, so opened chests show from the sea.
  function drawSpot(c, place, t) {
    var x = mapOf(place).x, been = !!E.visited[place.id], dig = is === place && phase === 'dig' ? k.clamp((k.now() - t0) / digTime(), 0, 1) : been ? 1 : 0;
    c.save(); c.translate(x[0], x[1]);
    if (dig < 1) {
      c.lineCap = 'round'; c.globalAlpha = 1 - dig;
      c.beginPath(); c.moveTo(-10, -6.5); c.lineTo(10, 6.5); c.moveTo(10, -6.5); c.lineTo(-10, 6.5);
      c.strokeStyle = OL; c.lineWidth = 7.5; c.stroke(); c.strokeStyle = '#d23c31'; c.lineWidth = 4.5; c.stroke();
      c.globalAlpha = 1;
      if (is === place && phase !== 'dig' && !k.still) { var p = (t * 0.8) % 1; c.strokeStyle = 'rgba(210,60,49,' + (1 - p).toFixed(2) + ')'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 13 + p * 13, (13 + p * 13) * SQ, 0, 0, TAU); c.stroke(); }
    }
    if (dig > 0) {
      c.beginPath(); c.ellipse(19 * dig, 5, 10 * dig, 5.5 * dig, 0, 0, TAU); k.fs(c, '#a8743f', 1.3);   // the heap
      c.beginPath(); c.ellipse(0, 0, 17 * dig, 9.5 * dig, 0, 0, TAU); k.fs(c, '#5b3a1e', 1.4);
      var up = k.clamp((dig - 0.45) / 0.55, 0, 1);
      if (up > 0) {
        c.save(); c.beginPath(); c.rect(-40, -60, 80, 65); c.clip();
        c.translate(0, 4 + (1 - up) * 17); c.scale(0.68, 0.68); E.chest(c, 0, 0, been); c.restore();
      }
      if (been) for (var i = 0; i < 3; i++) {
        var q = (t * 0.7 + i / 3) % 1, sx = (i - 1) * 9, sy = -14 - q * 20, s = Math.sin(q * Math.PI) * 3.4;
        c.fillStyle = '#fff6c0'; c.beginPath(); c.moveTo(sx, sy - s); c.lineTo(sx + s * 0.4, sy); c.lineTo(sx, sy + s); c.lineTo(sx - s * 0.4, sy); c.closePath(); c.fill();
      }
    }
    c.restore();
  }
  function draw(c, t) {
    var pose = phase === 'dig' ? 'dig' : W.moving ? 'walk' : E.mode === 'panel' ? 'wave' : 'idle';
    c.fillStyle = 'rgba(30,40,20,.22)'; c.beginPath(); c.ellipse(W.x, W.y, 8, 3, 0, 0, TAU); c.fill();
    k.drawCrew(c, E.crew, W.x, W.y, 0.72, pose === 'dig' ? k.now() - t0 : t, pose, W.dir, W.step);
    var s = world(M.x);
    if (E.visited[is.id] && W.y < s[1] && Math.abs(W.x - s[0]) < 24) { c.save(); c.translate(is.x, is.y - is.h); drawSpot(c, is, t); c.restore(); }   // standing behind the chest
  }

  /* ------------------------------------------------------------ input */
  function key(e, dir) {
    if (dir) { if (phase === 'out') castOff(); else E.keys[dir] = 1; return true; }
    var onButton = e.target && e.target.closest && e.target.closest('button, a, input');
    if (e.code === 'Escape') { if (phase === 'out') castOff(); else leave(); return true; }
    if (e.code === 'KeyE' || ((e.code === 'Enter' || e.code === 'Space') && !onButton)) { if (!e.repeat) { if (phase === 'out') castOff(); else act(); } return true; }
    return false;
  }
  function tap(x, y) {
    var s = world(M.x), th = E.relTh(is, x, y);
    if (phase === 'out') { castOff(); return; }
    if (phase === 'dig' || Math.hypot(x - s[0], y - s[1]) < 26) { act(); return; }
    if (E.distSq(is, x, y) > E.edge(is, th) * 1.05) { if (E.distSq(is, x, y) > E.edge(is, th) + 25) leave(); return; }
    if (phase !== 'free') return;
    follow(route(M, here(), near(M, x - is.x, y - is.y + is.h)).map(world), WALK * 1.25);
  }
  ui.dig.addEventListener('click', act);
  ui.skip.addEventListener('click', function () { if (phase !== 'out') open(); });
  ui.leave.addEventListener('click', function () { leave(); });

  return {
    land: land, leave: leave, off: off, tick: tick, draw: draw, drawSpot: drawSpot, key: key, tap: tap, act: act, map: mapOf,
    on: function () { return !!is; }, isle: function () { return is; }, at: function () { return W; }, phase: function () { return phase; }, leaving: function () { return phase === 'out'; },
    spotAt: function () { var s = world(M.x); return { x: s[0], y: s[1] - 14 }; },
    pause: function () { el.hidden = true; k.doc.documentElement.classList.remove('arriving'); },
    resume: function () { E.mode = 'shore'; phase = 'free'; card(); el.hidden = false; k.doc.documentElement.classList.add('arriving'); E.zoomIn(is.r * 1.9, is.r * 1.75); }
  };
};
