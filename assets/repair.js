/* The hull and the repair ship. Hitting things shakes the ship and wears the hull down. A repair ship roams the whole sea:
   send the parrot and it comes over and fixes you. The ship never sinks, it only gets slower. */
window.UptimeRepair = function (k, E) {
  'use strict';
  var ship = k.ship, SQ = k.SQ, WORLD = k.WORLD, TAU = Math.PI * 2, box = k.doc.getElementById('hull');
  var ui = { bar: k.doc.getElementById('hull-bar'), n: k.doc.getElementById('hull-n'), call: k.doc.getElementById('call-parrot'), text: k.doc.getElementById('call-text') };
  var hp = 100, knock = [0, 0], quake = 0, lastHit = -9, told = false, job = 'roam', jobT = 0, bird = null, leg = 0;
  var ROAM = [[1150, 1080], [2350, 1080], [3080, 1330], [2560, 1880], [2060, 2520], [1230, 1850], [380, 2050], [350, 1050], [1330, 420]];
  var boat = { x: 2350, y: 1080, h: 0.6, v: 0, heel: 0, brace: 0.3, wheel: 0, paint: [E.hexRgb('#3d7f79'), E.hexRgb('#ffd98a')] };

  /* ------------------------------------------------------------ damage */
  // th points from the thing that was hit to the ship. soft: only the shallows round an island.
  function bump(th, soft) {
    var nx = Math.cos(th), ny = Math.sin(th), into = -(ship.vx * nx + ship.vy / SQ * ny), now = k.now();
    if (into < (soft ? 150 : 70) || now - lastHit < 0.7) return;
    if (E.mode !== 'sail' || (E.auto && E.auto.isle)) return;   // on a set course the crew know what they are doing
    lastHit = now;
    hp = Math.max(0, hp - Math.round(k.clamp((into - 40) / 280 * 26, 5, 26) * (soft ? 0.5 : 1) * E.growth.armour()));
    knock = [nx * into * 0.9, ny * into * 0.9 * SQ]; ship.v *= 0.25; quake = k.still ? 0 : k.clamp(into / 320, 0.3, 1) * (soft ? 5 : 11);
    var x = ship.x - nx * 34, y = ship.y - ny * 34 * SQ;
    for (var i = 0; i < (soft ? 12 : 26); i++) E.particles.push({ x: x, y: y - 6, vx: nx * 90 + (Math.random() - 0.5) * 260, vy: -70 - Math.random() * 190, life: 0.6 + Math.random() * 0.5, age: 0,
      c: soft || i % 2 ? (i % 3 ? '#ffffff' : '#bfeaf7') : (i % 4 ? '#9a6234' : '#d6a868'), r: Math.random() * 6, s: 0.8 });
    if (!told) { told = true; E.toast(k.coarse ? 'That hurt the hull. Tap the parrot to call for repairs.' : 'That hurt the hull. Press R to send the parrot for repairs.'); }
    else if (hp === 0) E.toast('The hull is in pieces. Send the parrot.');
    hud();
  }
  function hud() {
    ui.bar.style.width = hp + '%'; ui.n.textContent = Math.round(hp) + '%';
    box.setAttribute('data-state', hp > 60 ? 'good' : hp > 30 ? 'worn' : 'bad');
    ui.call.hidden = hp >= 100 && job === 'roam'; ui.call.disabled = job !== 'roam';
    ui.text.textContent = { roam: 'Send the parrot', call: 'Parrot on its way', come: 'Repair ship coming', fix: 'Fixing the hull' }[job];
  }

  /* ------------------------------------------------------------ the repair ship */
  function openWater(x, y) { return E.isles().every(function (is) { return E.distSq(is, x, y) > is.r * 1.5 + 80; }); }
  function to(j) { job = j; jobT = k.now(); hud(); }
  function call() {
    if (job !== 'roam') return;
    if (hp >= 100) { E.toast('The hull is fine. No repairs needed.'); return; }
    bird = { x: ship.x, y: ship.y }; to('call');
  }
  function sail(tx, ty, top, dt) {
    var want = E.steerRound(boat, tx - boat.x, ty - boat.y), d = k.angDiff(want, boat.h);
    boat.h = k.angDiff(boat.h + k.clamp(d * 2.6, -2, 2) * dt, 0);
    boat.v += (top * (0.35 + 0.65 * Math.max(0, Math.cos(d))) - boat.v) * (1 - Math.exp(-dt * 1.6));
  }
  function tick(dt) {
    ship.x += knock[0] * dt; ship.y += knock[1] * dt;
    var fade = Math.exp(-dt * 5); knock[0] *= fade; knock[1] *= fade; quake *= Math.exp(-dt * 6);
    var on = k.now() - jobT, gap = Math.hypot(boat.x - ship.x, (boat.y - ship.y) / SQ);
    if (job === 'roam') {
      var w = ROAM[leg];
      if (Math.hypot(w[0] - boat.x, w[1] - boat.y) < 110) leg = (leg + 1) % ROAM.length;
      sail(w[0], w[1], 85, dt);
    } else if (job === 'call') {
      sail(boat.x + Math.cos(boat.h) * 99, boat.y + Math.sin(boat.h) * 99, 30, dt);
      if (on > 1.7) {
        // it would take too long from the far side of the sea, so let it come in from just out of sight
        if (gap > 1100) {
          var a0 = Math.atan2(boat.y - ship.y, boat.x - ship.x), a, x, y, i = 0;
          do { a = a0 + (i % 2 ? 1 : -1) * i * 0.2; x = ship.x + Math.cos(a) * 1050; y = ship.y + Math.sin(a) * 850; } while (!openWater(x, y) && ++i < 32);
          boat.x = x; boat.y = y; boat.h = a + Math.PI;
        }
        to('come');
      }
    } else if (job === 'come') {
      sail(ship.x, ship.y, gap < 260 ? 150 : 460 * E.growth.help(), dt);
      if (gap < 150 || (gap < 330 && on > 7) || on > 12) to('fix');
    } else {
      boat.v *= Math.exp(-dt * 4);
      hp = Math.min(100, hp + dt * 36 * E.growth.help()); hud();
      if (!k.still && Math.random() < dt * 16) E.particles.push({ x: ship.x + (Math.random() - 0.5) * 60, y: ship.y - 14, vx: (Math.random() - 0.5) * 150, vy: -120 - Math.random() * 90, life: 0.45, age: 0, c: Math.random() < 0.5 ? '#ffcf3f' : '#fff', r: 0, s: 0.5 });
      if (hp >= 100) { bird = null; to('roam'); E.toast('Good as new. Sail safe.'); }
    }
    boat.x += Math.cos(boat.h) * boat.v * dt; boat.y += Math.sin(boat.h) * boat.v * SQ * dt;
    // it gives way: to the land, to rocks, and to you
    E.isles().forEach(function (is) { var th = E.relTh(is, boat.x, boat.y); push(is, E.edge(is, th) + E.margin(th, is) + 14); });
    k.obstacles().forEach(function (o) { push(o, o.r + 52); });
    push(ship, 126);
    boat.brace += (k.clamp(k.angDiff(0.95, boat.h) * 0.7, -0.75, 0.75) - boat.brace) * (1 - Math.exp(-dt * 1.6));
  }
  function push(o, lim) {
    var th = E.relTh(o, boat.x, boat.y);
    if (E.distSq(o, boat.x, boat.y) < lim) { boat.x = o.x + Math.cos(th) * lim; boat.y = o.y + Math.sin(th) * lim * SQ; }
  }

  /* ------------------------------------------------------------ drawing */
  function drawBoat(c, t) {
    c.save(); c.translate(boat.x, boat.y); c.scale(0.82, 0.82);
    E.drawShip(c, t + 2, boat, null, 'idle');
    k.robot(c, 0, -30, 1.15, t % 1 < 0.5);
    // a sign with a spanner on it
    c.translate(0, -122); c.beginPath(); c.arc(0, 0, 13, 0, TAU); k.fs(c, '#fff', 2);
    c.rotate(0.7); k.limb(c, [[0, -4], [0, 8]], '#2f8a4a', 3); c.beginPath(); c.arc(0, -6, 3.4, -0.6, Math.PI + 0.6); c.strokeStyle = '#2f8a4a'; c.lineWidth = 3; c.stroke();
    c.restore();
  }
  function props(c, items, t, x0, y0, x1, y1) {
    if (boat.x > x0 - 120 && boat.x < x1 + 120 && boat.y > y0 - 60 && boat.y < y1 + 160) items.push([boat.y, function () { drawBoat(c, t); }]);
  }
  function drawSmoke(c, t) {
    if (hp > 50) return;
    for (var i = 0; i < 5; i++) {
      var p = (t * 0.45 + i / 5) % 1;
      c.globalAlpha = (1 - p) * (0.75 - hp / 100); c.fillStyle = '#4a4f57';
      c.beginPath(); c.arc(ship.x + Math.sin(p * 5 + i) * 7 + p * 22, ship.y - 34 - p * 74, 5 + p * 13, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  // The parrot flies out to the repair ship, then rides back on its mast.
  function drawBird(c, t) {
    if (!bird) return;
    var p = k.clamp((k.now() - jobT) / 1.7, 0, 1), fly = job === 'call', x = boat.x, y = boat.y - 118, dir = Math.cos(boat.h) >= 0 ? 1 : -1;
    if (fly) {
      var dx = boat.x - bird.x, dy = boat.y - bird.y, d = Math.hypot(dx, dy) || 1, go = Math.min(d, 1100) * p * p * (1.6 - 0.6 * p);
      dir = dx >= 0 ? 1 : -1; x = bird.x + dx / d * go; y = bird.y + dy / d * go - 60 - Math.sin(p * Math.PI) * 70;
    }
    var flap = fly && !k.still ? Math.sin(t * 22) : 0.9;
    c.save(); c.translate(x, y); c.scale(dir * 1.5, 1.5); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-4, 1); c.lineTo(-15, 5); c.lineTo(-13, 0); c.closePath(); k.fs(c, '#3a73c4', 1.1);
    c.beginPath(); c.ellipse(0, 0, 7.5, 4.8, -0.15, 0, TAU); k.fs(c, '#d23c31', 1.2);
    c.beginPath(); c.arc(6.5, -4, 4, 0, TAU); k.fs(c, '#d23c31', 1.1); k.dot(c, 7.6, -4.6, 0.9);
    c.beginPath(); c.moveTo(9.8, -5.4); c.quadraticCurveTo(14, -4.6, 11.4, -0.8); c.lineTo(9.6, -2.4); c.closePath(); k.fs(c, '#ffcf3f', 1);
    c.beginPath(); c.moveTo(3, -2); c.quadraticCurveTo(-3, -4 - flap * 13, -9, -3 - flap * 12); c.quadraticCurveTo(-6, 0, -3, 1.5); c.closePath(); k.fs(c, '#ffcf3f', 1.1);
    c.restore();
  }
  ui.call.addEventListener('click', function () { ui.call.blur(); call(); });

  return {
    bump: bump, call: call, tick: tick, props: props, drawSmoke: drawSmoke, drawBird: drawBird, hud: hud,
    hp: function () { return hp; }, job: function () { return job; }, boat: function () { return boat; },
    top: function (v) { return hp > 30 ? v : v * 0.65; },
    shake: function () { return quake < 0.2 ? null : [Math.sin(k.now() * 71) * quake, Math.cos(k.now() * 57) * quake * 0.7]; },
    reset: function () { bird = null; knock = [0, 0]; quake = 0; job = 'roam'; hud(); }
  };
};
