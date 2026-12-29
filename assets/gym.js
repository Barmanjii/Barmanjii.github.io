/* The gym floor. Same portfolio as the sea, drawn as a gym you walk around: every station is one section.
   voyage.js runs the engine (camera, input, panels, chart, pixel mode). This file only says what the gym
   looks like and how the lifter moves. It registers itself as window.UptimeGym and voyage.js calls it with a kit. */
window.UptimeGym = function (k) {
  'use strict';
  var SQ = k.SQ, OL = k.OL, TAU = Math.PI * 2, WORLD = k.WORLD;
  var fs = k.fs, rect = k.rect, rng = k.rng, hash = k.hash, trace = k.trace;
  var lw = k.lwk;
  var ORANGE = '#f26b1d', SLATE = '#5d6673', DARK = '#22262b', STEEL = '#9aa3ad';
  var SCALE = 2;                          // the lifter is about 80 units tall
  var START = { x: 1350, y: 1530, h: -Math.PI / 2 };

  /* ------------------------------------------------------------ stations */
  // r is half the mat's width, a its depth as a share of the width.
  // back: how far the kit reaches above the mat's back edge on screen. You can't walk into that strip.
  var PLACES = {
    'home':        { x: 1350, y: 1320, r: 175, a: 0.62, h: 7, seed: 3,  tall: 160, back: 156, band: ORANGE },
    'two-regions': { x: 1950, y: 780,  r: 165, a: 0.6,  h: 7, seed: 8,  tall: 150, back: 115, band: '#3a73c4' },
    'offline':     { x: 2750, y: 560,  r: 150, a: 0.62, h: 7, seed: 21, tall: 140, back: 111, band: '#7d8790' },
    'gateway':     { x: 3420, y: 950,  r: 120, a: 0.75, h: 7, seed: 5,  tall: 215, back: 178, band: '#2f9fa8' },
    'licenses':    { x: 3480, y: 1690, r: 140, a: 0.55, h: 7, seed: 13, tall: 130, back: 102, band: '#3a73c4' },
    'discovery':   { x: 2850, y: 2200, r: 135, a: 0.7,  h: 7, seed: 34, tall: 90, back: 8,  band: '#7cc55a' },
    'backend':     { x: 2280, y: 1560, r: 165, a: 0.6,  h: 7, seed: 17, tall: 115, back: 38, band: ORANGE },
    'shipyard':    { x: 1640, y: 2160, r: 148, a: 0.62, h: 7, seed: 29, tall: 125, back: 82, band: '#ffcf3f', hazard: true },
    'skills':      { x: 900,  y: 2250, r: 140, a: 0.55, h: 7, seed: 41, tall: 140, back: 107, band: '#c8372d' },
    'life':        { x: 620,  y: 1560, r: 165, a: 0.72, h: 5, seed: 55, tall: 90, back: 6,  band: '#2f8a4a', mat: '#3d9a5b' },
    'ai':          { x: 900,  y: 760,  r: 140, a: 0.6,  h: 7, seed: 61, tall: 135, back: 97, band: '#2f9fa8' },
    'contact':     { x: 380,  y: 360,  r: 105, a: 0.7,  h: 7, seed: 77, tall: 110, back: 71, band: ORANGE }
  };
  for (var pid in PLACES) PLACES[pid].ek = 1.03;
  var NAMES = {
    'home': 'Front Desk', 'two-regions': 'Twin Racks', 'offline': 'Garage Corner', 'gateway': 'Cable Tower',
    'licenses': 'Locker Room', 'discovery': 'Roll Call', 'backend': 'Treadmill Row', 'shipyard': 'Assembly Bay',
    'skills': 'Dumbbell Rack', 'life': 'Badminton Court', 'ai': "Coach's Corner", 'contact': 'Water Cooler'
  };
  var LORE = {
    'home': 'Every session starts with a check in.',
    'two-regions': 'Two racks, two regions, one program.',
    'offline': 'No signal down here. The training runs anyway.',
    'gateway': "Every robot's line to the cloud.",
    'licenses': 'Locked tight. Quick to open.',
    'discovery': 'Call out once and every robot answers.',
    'backend': 'One engine, every screen.',
    'shipyard': 'New kit, still being bolted together.',
    'skills': 'What I lift every day.',
    'life': 'Where I go when training is done.',
    'ai': 'A strong lifter still follows a program.',
    'contact': 'Last stop. Grab some water and say hello.'
  };

  // What you do at each station, and how to do it well. pose is a crew pose in voyage.js.
  // at: where on the station you stand (x, and y as a share of the mat's half depth). reps, per: how many, and seconds for each,
  // so the count on the card is the count you see. kit: the bar you pick up; it leaves the station while you use it.
  // over: the kit in front of you is drawn again on top, so you stand inside the station and not on a picture of it.
  var EX = {
    'home':        { pose: 'circles', at: [86, 0.88], reps: 4, per: 1.05, word: 'Circle',  name: 'Arm circles',     cues: ['Stand tall, arms out to the sides.', 'Small circles first, then bigger ones.', 'Ten forward, ten back.'] },
    'two-regions': { pose: 'squat', at: [-70, 0.02], reps: 3, per: 1.43, over: true, kit: { half: 29, plate: 8.6, col: '#3a73c4' },    name: 'Back squat',      cues: ['Bar across your upper back, feet shoulder width apart.', 'Sit down and back, chest up.', 'Drive up through your whole foot.'] },
    'offline':     { pose: 'deadlift', at: [-2, 0.2], reps: 3, per: 1.57, kit: { half: 34, plate: 7.6, col: '#3a3f45' }, name: 'Deadlift',        cues: ['Bar over the middle of your feet.', 'Flat back, push the floor away.', 'Stand tall, then lower it the same way.'] },
    'gateway':     { pose: 'pulldown', at: [0, 0.56], reps: 3, per: 1.43, over: true, kit: { half: 16 }, name: 'Lat pulldown',    cues: ['Grip a little wider than your shoulders.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'] },
    'licenses':    { pose: 'reach', at: [-6, 0], reps: 2, per: 1.96, over: true, word: 'Side',    name: 'Side stretch',    cues: ['Reach both arms up.', 'Lean slowly to one side, then the other.', 'Breathe out as you lean.'] },
    'discovery':   { pose: 'jacks', at: [0, 0.5], reps: 5, per: 0.785,    name: 'Jumping jacks',   cues: ['Jump your feet out as your arms go up.', 'Jump back in as they come down.', 'Land softly.'] },
    'backend':     { pose: 'run', at: [0, 0.2], reps: 4, per: 1, status: '{n} of {of} seconds',      name: 'Treadmill run',   cues: ['Warm up with a brisk walk.', 'Short, quick steps, body upright.', 'Relax your shoulders and hands.'] },
    'shipyard':    { pose: 'press', at: [0, 0.16], reps: 3, per: 1.43, kit: { half: 28, plate: 7.6, col: '#f29b38' },    name: 'Overhead press',  cues: ['Bar at your collarbones, hands just outside your shoulders.', 'Press straight up, head through at the top.', 'Lower it with control.'] },
    'skills':      { pose: 'lift', at: [0, 0.8], reps: 3, per: 1.5,     name: 'Dumbbell curl',   cues: ['Elbows tucked in at your sides.', 'Curl up and squeeze at the top.', 'Lower slowly, no swinging.'] },
    'life':        { pose: 'swing', at: [-26, 0.72], reps: 3, per: 1.5, word: 'Smash',    name: 'Badminton smash', cues: ['Stand side on to the net.', 'Racket up and back early.', 'Hit the shuttle high and in front of you.'] },
    'ai':          { pose: 'punch', at: [-52, 0.62], reps: 8, per: 0.45, word: 'Punch',    name: 'Shadow boxing',   cues: ['Hands up, chin down.', 'Jab, cross, keep your feet moving.', 'Breathe out with every punch.'] },
    'contact':     { pose: 'drink', at: [4, 0.66], reps: 2, per: 2.1, word: 'Sip',    name: 'Cool down',       cues: ['Walk slowly for a minute.', 'Sip water, do not gulp it.', 'Let your breathing settle.'] }
  };

  // A mat is a rounded rectangle: a superellipse, so collisions and the chart can use the same shape.
  function shape(p) {
    var r = p.r, a = p.a, n = 5;
    var f = function (th) { var c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th)) / a; return r / Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n); };
    var pts = [], N = 96;
    for (var i = 0; i < N; i++) { var th = i / N * TAU, rr = f(th); pts.push([Math.cos(th) * rr, Math.sin(th) * rr * SQ]); }
    return { f: f, pts: pts };
  }
  function dpt(is) { return is.r * is.a * SQ; }       // half the mat's depth on screen
  function box(is) {
    var pad = 56, top = dpt(is) + is.h + is.tall + 50;
    return { x: -is.r - pad, y: -top, w: (is.r + pad) * 2, h: top + dpt(is) + 40 };
  }

  /* ------------------------------------------------------- drawing helpers */
  // In this three quarter view depth only moves things up the screen, so a box is a front face with its top above it.
  function cube(c, x, y, w, d, h, top, front, sw) {
    var dz = d * SQ;
    if (h > 0) { c.beginPath(); c.rect(x, y - h, w, h); fs(c, front, sw || 1.6); }
    c.beginPath(); c.rect(x, y - h - dz, w, dz); fs(c, top, sw || 1.6);
  }
  function post(c, x, y, h, w, col) { c.beginPath(); c.rect(x - w / 2, y - h, w, h); fs(c, col || STEEL, 1.3); }
  function bar(c, x0, x1, y) { c.beginPath(); c.rect(x0, y - 1.8, x1 - x0, 3.6); fs(c, '#c9c0ae', 1.1); }
  function plate(c, x, y, r, col, wd) { rect(c, x - (wd || 7) / 2, y - r, wd || 7, r * 2, 2.5); fs(c, col, 1.4); }
  function barbell(c, x, y, half, pr, col) {
    bar(c, x - half, x + half, y);
    plate(c, x - half + 13, y, pr, col); plate(c, x - half + 21, y, pr * 0.78, col);
    plate(c, x + half - 13, y, pr, col); plate(c, x + half - 21, y, pr * 0.78, col);
  }
  function dumbbell(c, x, y, s, col) {
    bar(c, x - 8 * s, x + 8 * s, y);
    rect(c, x - 10 * s, y - 5 * s, 5 * s, 10 * s, 1.5 * s); fs(c, col, 1.1);
    rect(c, x + 5 * s, y - 5 * s, 5 * s, 10 * s, 1.5 * s); fs(c, col, 1.1);
  }
  function txt(c, s, x, y, size, col) {
    c.font = k.st().pixel ? '600 ' + Math.round(size * 0.74) + 'px "Pixelify Sans", monospace' : '400 ' + size + 'px "Bebas Neue", Archivo, sans-serif';
    c.fillStyle = col || OL; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  function plant(c, x, y, s) {
    s = s || 1;
    c.beginPath(); c.moveTo(x - 10 * s, y - 18 * s); c.lineTo(x + 10 * s, y - 18 * s); c.lineTo(x + 7 * s, y); c.lineTo(x - 7 * s, y); c.closePath(); fs(c, '#e8574a', 1.4);
    k.bush(c, x, y - 22 * s, s * 1.05);
  }
  function line(c, x0, y0, x1, y1, col, w) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col || OL; c.lineWidth = (w || 2) * lw(); c.lineCap = 'round'; c.stroke(); }

  /* ---------------------------------------------------------- the stations */
  var ST = {
    'home': {
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.5;
        post(c, -104, yb, 150, 8, SLATE); post(c, 104, yb, 150, 8, SLATE);
        rect(c, -132, yb - 188, 264, 54, 6); fs(c, DARK, 2.2);
        rect(c, -124, yb - 181, 248, 40, 4); fs(c, ORANGE, 1.1);
        txt(c, 'THE UPTIME GYM', 0, yb - 160, 32, '#fff');
        k.robot(c, -14, -26, 3.5, true);                                        // the receptionist, head above the desk
        cube(c, -132, 32, 196, 30, 46, '#f1e3c0', '#2d3b45');
        c.beginPath(); c.rect(-132, 4, 196, 7); fs(c, ORANGE, 1);
        post(c, -70, -16, 10, 4, DARK);
        rect(c, -88, -48, 36, 26, 3); fs(c, DARK, 1.4);
        rect(c, -84, -44, 28, 18, 2); fs(c, '#4fe0ff', 0.8);
        plant(c, 34, -16, 0.7);
        post(c, 112, 44, 44, 9, STEEL); post(c, 158, 44, 44, 9, STEEL);   // the turnstile
        line(c, 116, 10, 154, 16, DARK, 3);
        plant(c, -158, 22, 1.25);
      },
      fx: function (c, is, t) {
        var D = dpt(is), on = Math.sin(t * 3) > -0.6;
        rect(c, -46, -D * 0.5 - 128, 92, 26, 4); fs(c, DARK, 1.4);
        txt(c, 'OPEN 24/7', 0, -D * 0.5 - 114, 19, on ? '#7ddc7a' : '#3f8a3c');
      }
    },
    'two-regions': {
      over: function (c, is) {      // the rack's front posts, in front of the lifter
        var yf = dpt(is) * 0.3, x = -70, half = 42, hh = 138;
        post(c, x - half, yf, hh, 8, STEEL); post(c, x + half, yf, hh, 8, STEEL);
        c.beginPath(); c.rect(x - half - 4, yf - hh - 6, half * 2 + 8, 7); fs(c, STEEL, 1.3);
        c.beginPath(); c.arc(x, yf - hh - 22, 11, 0, TAU); fs(c, '#3a73c4', 1.4);
        txt(c, '1', x, yf - hh - 21, 16, '#fff');
      },
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.5, yf = D * 0.3, ym = (yb + yf) / 2, hh = 138;
        [[-70, '#3a73c4'], [70, '#c8372d']].forEach(function (rk) {
          var x = rk[0], half = 42;
          post(c, x - half, yb, hh, 8, SLATE); post(c, x + half, yb, hh, 8, SLATE);
          c.beginPath(); c.rect(x - half - 4, yb - hh - 6, half * 2 + 8, 7); fs(c, SLATE, 1.3);
          line(c, x - half, yb - hh, x - half, yf - hh, OL, 4); line(c, x + half, yb - hh, x + half, yf - hh, OL, 4);
          if (rk[0] > 0 || !using(is)) barbell(c, x, ym - 92, 60, 18, rk[1]);
          post(c, x - half, yf, hh, 8, STEEL); post(c, x + half, yf, hh, 8, STEEL);
          c.beginPath(); c.rect(x - half - 4, yf - hh - 6, half * 2 + 8, 7); fs(c, STEEL, 1.3);
          c.beginPath(); c.arc(x, yf - hh - 22, 11, 0, TAU); fs(c, rk[1], 1.4);                 // a region badge on top
          txt(c, rk[0] < 0 ? '1' : '2', x, yf - hh - 21, 16, '#fff');
        });
        cube(c, -18, D * 0.62, 36, 26, 14, SLATE, DARK);                                     // plates between the racks
        plate(c, -6, D * 0.62 - 30, 16, DARK, 8); plate(c, 6, D * 0.62 - 28, 14, '#3a73c4', 8);
      }
    },
    'offline': {
      paint: function (c, is) {
        var D = dpt(is), y0 = -D * 0.55, i;
        post(c, -118, y0, 130, 10, SLATE); post(c, 118, y0, 130, 10, SLATE);
        c.beginPath(); c.rect(-112, y0 - 122, 224, 122); fs(c, '#d8d2c4', 2);
        c.strokeStyle = 'rgba(43,33,23,.3)'; c.lineWidth = 2 * lw();
        for (i = 1; i < 10; i++) { c.beginPath(); c.moveTo(-110, y0 - 122 + i * 12.2); c.lineTo(110, y0 - 122 + i * 12.2); c.stroke(); }
        c.beginPath(); c.rect(-124, y0 - 134, 248, 13); fs(c, SLATE, 1.4);
        if (!using(is)) { rect(c, -16, y0 - 14, 32, 7, 2); fs(c, DARK, 1); }                                       // door handle
        cube(c, -98, D * 0.55, 196, 74, 6, '#d6a868', '#9a6234');                            // wood platform
        var top = D * 0.55 - 6 - 74 * SQ;
        c.strokeStyle = 'rgba(122,75,40,.45)'; c.lineWidth = 1.5;
        for (i = 1; i < 5; i++) { c.beginPath(); c.moveTo(-98, top + i * 74 * SQ / 5); c.lineTo(98, top + i * 74 * SQ / 5); c.stroke(); }
        if (!using(is)) barbell(c, 0, top + 74 * SQ / 2 - 21, 84, 22, DARK);
        cube(c, 104, 34, 30, 20, 34, '#f4f6f7', STEEL);                                     // chalk bowl
        c.beginPath(); c.ellipse(119, 34 - 34 - 7, 12, 4, 0, 0, TAU); fs(c, '#fff', 1.2);
      },
      fx: function (c, is, t) {
        var D = dpt(is), x = 66, y = -D * 0.55 - 78, p = (t * 0.8) % 1;
        c.beginPath(); c.arc(x, y, 20, 0, TAU); fs(c, '#fff', 1.6);
        c.lineCap = 'round';
        for (var i = 0; i < 3; i++) {
          c.globalAlpha = p * 3 > i ? 1 : 0.25;
          c.beginPath(); c.arc(x, y + 8, 4 + i * 5, Math.PI * 1.22, Math.PI * 1.78); c.strokeStyle = SLATE; c.lineWidth = 2.6 * lw(); c.stroke();
        }
        c.globalAlpha = 1;
        line(c, x - 12, y + 12, x + 12, y - 12, '#c8372d', 3.4);
      }
    },
    'gateway': {
      over: function (c, is, at) {  // the cables run from the pulleys to the bar in your hands
        var yb = -dpt(is) * 0.3, y = at.y + k.barY() * SCALE;
        [-1, 1].forEach(function (s) { line(c, s * 40, yb - 163, at.x + s * 27, y, DARK, 1.6); });
      },
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.3, i;
        [-1, 1].forEach(function (s) {
          var x = s * 64;
          cube(c, x - 17, yb, 34, 26, 178, STEEL, SLATE);
          rect(c, x - 9, yb - 104, 18, 74, 2); fs(c, DARK, 1.2);
          c.fillStyle = '#7d8790';
          for (i = 0; i < 8; i++) c.fillRect(x - 7, yb - 101 + i * 9, 14, 6);
        });
        c.beginPath(); c.rect(-64, yb - 192, 128, 12); fs(c, '#7d8790', 1.4);
        [-1, 1].forEach(function (s) {
          var px = s * 40;
          c.beginPath(); c.arc(px, yb - 170, 7, 0, TAU); fs(c, DARK, 1.2);
          if (using(is)) return;
          line(c, px, yb - 163, s * 26, D * 0.25 - 58, DARK, 1.6);
          rect(c, s * 26 - 7, D * 0.25 - 60, 14, 6, 2); fs(c, ORANGE, 1);
        });
        cube(c, -26, D * 0.5, 52, 26, 9, '#3a3f45', DARK);
        rect(c, -12, yb - 216, 24, 26, 4); fs(c, '#f4f6f7', 1.6);                             // the beacon housing
      },
      fx: function (c, is, t) {
        var D = dpt(is), x = 0, y = -D * 0.3 - 203, a = Math.cos(t * 1.6);
        c.save(); c.globalAlpha = 0.35;
        c.fillStyle = '#c9f6ff';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + a * 150, y - 22); c.lineTo(x + a * 150, y + 18); c.closePath(); c.fill();
        c.restore();
        c.beginPath(); c.arc(x, y, 7, 0, TAU); fs(c, '#4fe0ff', 1.2);
      }
    },
    'licenses': {
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.25, i;
        for (i = 0; i < 5; i++) {
          var x = -100 + i * 40, open = i === 3, col = i % 2 ? '#3a73c4' : SLATE;
          if (open) {
            cube(c, x, yb, 40, 26, 118, STEEL, '#2b2f35');
            rect(c, x + 13, yb - 80, 14, 9, 2); fs(c, ORANGE, 1);                             // the key card on its hook
            line(c, x + 20, yb - 92, x + 20, yb - 80, DARK, 1.2);
            c.beginPath(); c.moveTo(x + 40, yb - 118); c.lineTo(x + 56, yb - 112); c.lineTo(x + 56, yb - 6); c.lineTo(x + 40, yb); c.closePath(); fs(c, col, 1.6);
          } else {
            cube(c, x, yb, 40, 26, 118, STEEL, col);
            c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2;
            for (var v = 0; v < 3; v++) { c.beginPath(); c.moveTo(x + 10, yb - 104 + v * 6); c.lineTo(x + 30, yb - 104 + v * 6); c.stroke(); }
            c.beginPath(); c.arc(x + 30, yb - 58, 4, Math.PI, 0); c.strokeStyle = OL; c.lineWidth = 1.6 * lw(); c.stroke();
            rect(c, x + 25, yb - 58, 10, 9, 2); fs(c, '#e0a326', 1.1);
          }
        }
        ST.licenses.over(c, is);
      },
      over: function (c, is) { cube(c, -92, dpt(is) * 0.62, 184, 22, 22, '#d6a868', '#9a6234'); },   // bench
      fx: function (c, is, t) {
        var D = dpt(is), p = (t * 0.6) % 1;
        if (p > 0.3) return;
        var x = -100 + 3 * 40 + 20, y = -D * 0.25 - 76, s = Math.sin(p / 0.3 * Math.PI) * 6;
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.3, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.3, y); c.closePath(); c.fill();
      }
    },
    'discovery': {
      spots: [[-98, -4, '#7ddc7a'], [-34, -30, '#ffcf3f'], [34, -30, '#ff8a7a'], [98, -4, '#86d8f2']],
      paint: function (c, is) {
        ST.discovery.spots.forEach(function (p) {
          c.beginPath(); c.rect(p[0] - 28, p[1] - 10, 56, 20); fs(c, p[2], 1.2);
          k.robot(c, p[0], p[1] + 4, 3.3, false);
        });
        if (using(is)) return;
        var D = dpt(is);
        post(c, 0, D * 0.55, 54, 6, SLATE);
        c.beginPath(); c.moveTo(-8, D * 0.55 - 56); c.lineTo(8, D * 0.55 - 56); c.lineTo(22, D * 0.55 - 80); c.lineTo(-22, D * 0.55 - 80); c.closePath(); fs(c, ORANGE, 1.6);
      },
      fx: function (c, is, t) {
        var D = dpt(is), n = Math.floor(t * 1.6) % 6, i;
        ST.discovery.spots.forEach(function (p, j) { if (j < n) k.robot(c, p[0], p[1] + 4, 3.3, true); });
        if (using(is)) return;
        var y = D * 0.55 - 82, ph = (t * 0.9) % 1;
        c.lineCap = 'round';
        for (i = 0; i < 2; i++) {
          var q = (ph + i * 0.5) % 1;
          c.globalAlpha = 1 - q;
          c.beginPath(); c.ellipse(0, y, 12 + q * 40, 5 + q * 14, 0, Math.PI * 1.15, Math.PI * 1.85); c.strokeStyle = '#fff'; c.lineWidth = 3 * lw(); c.stroke();
        }
        c.globalAlpha = 1;
      }
    },
    'backend': {
      xs: [-104, 0, 104],
      paint: function (c, is) {
        var D = dpt(is);
        ST.backend.xs.forEach(function (x) {
          post(c, x - 21, -28, 62, 5, STEEL); post(c, x + 21, -28, 62, 5, STEEL);
          c.beginPath(); c.rect(x - 25, -78, 50, 5); fs(c, STEEL, 1.1);
          rect(c, x - 27, -104, 54, 26, 4); fs(c, SLATE, 1.5);
          rect(c, x - 21, -99, 42, 16, 2); fs(c, DARK, 1.1);
          cube(c, x - 23, D * 0.58, 46, 90, 11, '#3a3f45', DARK);
        });
      },
      fx: function (c, is, t) {
        var D = dpt(is), top = D * 0.58 - 11 - 90 * SQ, bot = D * 0.58 - 11, i;
        ST.backend.xs.forEach(function (x, j) {
          c.save(); c.beginPath(); c.rect(x - 22, top + 1, 44, bot - top - 2); c.clip();
          c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2;
          var off = (t * (60 + j * 10)) % 14;
          for (var y = top + off; y < bot; y += 14) { c.beginPath(); c.moveTo(x - 20, y); c.lineTo(x + 20, y); c.stroke(); }
          c.restore();
          c.strokeStyle = '#4fe0ff'; c.lineWidth = 1.6 * lw(); c.lineJoin = 'round';
          c.beginPath();
          for (i = 0; i <= 8; i++) { var px = x - 18 + i * 4.5, py = -91 + Math.sin(t * 3 + i * 0.9 + j * 2) * 4; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
          c.stroke();
        });
      }
    },
    'shipyard': {
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.35;
        post(c, -44, yb, 112, 7, STEEL); post(c, 44, yb, 112, 7, STEEL);
        c.beginPath(); c.rect(-48, yb - 118, 96, 8); fs(c, '#7d8790', 1.3);
        post(c, -44, yb + 34, 64, 7, '#c9c0ae');                                              // one upright still waiting for its bolts
        line(c, -40, yb - 64, 30, yb - 64, DARK, 2);
        k.crate(c, 92, 24, 50, 42, 'NEW'); k.crate(c, 94, -18, 40, 32);
        cube(c, -122, 34, 46, 22, 22, '#e8574a', '#c8372d');                                  // toolbox
        line(c, -110, 34 - 22 - 22 * SQ - 6, -88, 34 - 22 - 22 * SQ - 6, DARK, 2.4);
        if (using(is)) return;
        post(c, -10, D * 0.6, 34, 4, SLATE); post(c, 34, D * 0.6, 34, 4, SLATE);
        rect(c, -24, D * 0.6 - 62, 72, 32, 3); fs(c, '#ffcf3f', 1.6);
        txt(c, 'COMING SOON', 12, D * 0.6 - 45, 15, DARK);
      },
      fx: function (c, is, t) {
        var D = dpt(is), p = (t * 1.3) % 2;
        if (p > 0.4) return;
        var x = 30, y = -D * 0.35 - 64;
        for (var i = 0; i < 7; i++) {
          var a = i / 7 * TAU + t, r = 4 + p * 40 * (0.6 + hash(i, 3, 9) * 0.6);
          line(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, x + Math.cos(a) * r, y + Math.sin(a) * r, i % 2 ? '#ffcf3f' : '#fff0a8', 1.6);
        }
      }
    },
    'skills': {
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.5, i;
        rect(c, -122, yb - 128, 244, 108, 3); fs(c, '#d7eef7', 2);
        c.beginPath(); c.rect(-128, yb - 20, 256, 8); fs(c, SLATE, 1.2);
        cube(c, -114, yb + 44, 228, 40, 34, SLATE, '#3a3f45');
        var cols = ['#c8372d', '#f29b38', '#ffcf3f', '#5aa947', '#3a73c4', DARK];
        for (i = 0; i < 6; i++) dumbbell(c, -94 + i * 37.6, yb + 44 - 34 - 16, 0.75 + i * 0.1, cols[i]);
        for (i = 0; i < 6; i++) dumbbell(c, -94 + i * 37.6, yb + 30, 0.7 + i * 0.1, cols[5 - i]);
        if (!using(is)) cube(c, -48, D * 0.66, 96, 26, 22, '#c8372d', '#8e2a24');                              // bench
      },
      fx: function (c, is, t) {
        var D = dpt(is), yb = -D * 0.5, p = ((t * 0.25) % 1) * 360 - 60;
        c.save(); c.beginPath(); c.rect(-120, yb - 126, 240, 104); c.clip();
        c.fillStyle = 'rgba(255,255,255,.55)';
        c.beginPath(); c.moveTo(-120 + p, yb - 126); c.lineTo(-96 + p, yb - 126); c.lineTo(-146 + p, yb - 22); c.lineTo(-170 + p, yb - 22); c.closePath(); c.fill();
        c.restore();
      }
    },
    'life': {
      paint: function (c, is) {
        var D = dpt(is), x0 = -112, x1 = 112, y0 = -D * 0.82, y1 = D * 0.82;
        c.strokeStyle = '#fff'; c.lineWidth = 3 * lw();
        c.strokeRect(x0, y0, x1 - x0, y1 - y0);
        c.strokeRect(x0 + 12, y0, x1 - x0 - 24, y1 - y0);
        c.beginPath(); c.moveTo(0, y0); c.lineTo(0, -D * 0.22); c.moveTo(0, D * 0.22); c.lineTo(0, y1);
        c.moveTo(x0, -D * 0.22); c.lineTo(x1, -D * 0.22); c.moveTo(x0, D * 0.22); c.lineTo(x1, D * 0.22); c.stroke();
        // a racket resting on the back half
        line(c, -70, -D * 0.5, -46, -D * 0.6, DARK, 2.2);
        c.beginPath(); c.ellipse(-36, -D * 0.64, 11, 7, -0.3, 0, TAU); fs(c, null, 1.6);
        post(c, -124, 0, 54, 6, '#f4f6f7'); post(c, 124, 0, 54, 6, '#f4f6f7');
        c.save(); c.beginPath(); c.rect(-121, -50, 242, 38); c.clip();
        c.strokeStyle = 'rgba(43,33,23,.55)'; c.lineWidth = 1;
        for (var x = -120; x < 122; x += 7) { c.beginPath(); c.moveTo(x, -50); c.lineTo(x, -12); c.stroke(); }
        for (var y = -50; y < -12; y += 7) { c.beginPath(); c.moveTo(-121, y); c.lineTo(121, y); c.stroke(); }
        c.restore();
        c.beginPath(); c.rect(-122, -53, 244, 5); fs(c, '#fff', 1.2);
        line(c, 60, D * 0.55, 84, D * 0.66, DARK, 2.2);
        c.beginPath(); c.ellipse(94, D * 0.7, 11, 7, 0.4, 0, TAU); fs(c, null, 1.6);
      },
      fx: function (c, is, t) {
        var D = dpt(is), p = (t * 0.55) % 2, dir = p < 1 ? 1 : -1, q = p % 1;
        var y = dir * lerp(D * 0.62, -D * 0.62, q), x = Math.sin(t * 0.7) * 40, z = 22 + Math.sin(q * Math.PI) * 92;
        if (using(is)) {
          // a rally with the robot across the net: the shuttle leaves your racket as the smash comes through
          var u = (k.spd.swing * clock() - Math.PI / 2) / TAU, w = ((u % 1) + 1) % 1;
          k.robot(c, 10, -D * 0.86, 3, true);
          dir = w < 0.45 ? -1 : 1; q = w < 0.45 ? w / 0.45 : (w - 0.45) / 0.55;
          var near = [spot(is).x + 40, spot(is).y, 70], far = [14, -D * 0.84, 26], from = dir < 0 ? near : far, to = dir < 0 ? far : near;
          x = lerp(from[0], to[0], q); y = lerp(from[1], to[1], q); z = lerp(from[2], to[2], q) + Math.sin(q * Math.PI) * (dir < 0 ? 8 : 60);
        }
        c.fillStyle = 'rgba(20,60,30,.25)'; c.beginPath(); c.ellipse(x, y, 6, 2.5, 0, 0, TAU); c.fill();
        c.save(); c.translate(x, y - z); c.rotate(dir * (q - 0.5) * 2.4);
        c.beginPath(); c.moveTo(0, -3); c.lineTo(9, -6); c.lineTo(9, 6); c.lineTo(0, 3); c.closePath(); fs(c, '#fff', 1.1);
        c.beginPath(); c.arc(-1, 0, 3, 0, TAU); fs(c, '#f29b38', 1);
        c.restore();
      }
    },
    'ai': {
      rows: ['RULES', 'PLAN', 'BUILD', 'CHECK', 'LEARN'],
      paint: function (c, is) {
        var D = dpt(is), yb = -D * 0.4;
        post(c, -110, yb + 4, 128, 5, SLATE); post(c, -10, yb + 4, 128, 5, SLATE);
        rect(c, -124, yb - 126, 128, 100, 3); fs(c, '#fff', 2);
        txt(c, 'THE PROGRAM', -60, yb - 114, 15, ORANGE);
        ST.ai.rows.forEach(function (r, i) {
          rect(c, -112, yb - 104 + i * 15, 9, 9, 1); fs(c, '#fff', 1);
          c.font = k.st().pixel ? '600 11px "Pixelify Sans", monospace' : '400 13px "Bebas Neue", Archivo, sans-serif';
          c.fillStyle = OL; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(r, -96, yb - 99 + i * 15);
        });
        cube(c, 18, 26, 108, 40, 40, '#d6a868', '#9a6234');                                   // desk
        var top = 26 - 40 - 40 * SQ;
        rect(c, 48, top - 16, 40, 26, 3); fs(c, DARK, 1.4);
        rect(c, 52, top - 12, 32, 18, 2); fs(c, '#2d3b45', 0.8);
        c.beginPath(); c.rect(44, top + 9, 48, 5); fs(c, STEEL, 1);
        rect(c, 100, top + 2, 14, 18, 2); fs(c, '#f4f6f7', 1.1);                             // clipboard
        cube(c, 44, 76, 30, 26, 22, ORANGE, '#c8552a');                                       // chair
      },
      fx: function (c, is, t) {
        var D = dpt(is), yb = -D * 0.4, n = Math.floor(t * 1.2) % 7, top = 26 - 40 - 40 * SQ;
        for (var i = 0; i < Math.min(n, 5); i++) {
          var y = yb - 99 + i * 15;
          c.beginPath(); c.moveTo(-110, y); c.lineTo(-107.5, y + 3); c.lineTo(-103, y - 3.5); c.strokeStyle = '#2f8a4a'; c.lineWidth = 2.2 * lw(); c.lineCap = 'round'; c.stroke();
        }
        if (Math.sin(t * 6) > 0) { c.fillStyle = '#4fe0ff'; c.fillRect(57, top - 6, 2, 8); }
        c.strokeStyle = 'rgba(79,224,255,.7)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(62, top - 2); c.lineTo(74, top - 2); c.moveTo(56, top + 2); c.lineTo(70, top + 2); c.stroke();
      }
    },
    'contact': {
      paint: function (c, is) {
        var D = dpt(is);
        plant(c, -64, -D * 0.4, 1.1);
        cube(c, -40, 2, 38, 26, 58, '#f4f6f7', '#e4dccb');                                    // the cooler
        var top = 2 - 58 - 26 * SQ;
        rect(c, -36, top - 42, 30, 44, 10); fs(c, 'rgba(134,216,242,.85)', 1.6);
        c.beginPath(); c.arc(-27, 2 - 40, 3, 0, TAU); fs(c, '#3a73c4', 1); c.beginPath(); c.arc(-15, 2 - 40, 3, 0, TAU); fs(c, '#c8372d', 1);
        post(c, 44, 26, 34, 5, SLATE);                                                        // a small round table
        c.beginPath(); c.ellipse(44, 26 - 36, 26, 10, 0, 0, TAU); fs(c, '#f1e3c0', 1.6);
        rect(c, 30, 26 - 50, 9, 12, 2); fs(c, '#fff', 1.1); rect(c, 48, 26 - 48, 9, 12, 2); fs(c, '#fff', 1.1);
      },
      fx: function (c, is, t) {
        var D = dpt(is), b = Math.sin(t * 2.4) * 3, x = 44, y = -62 + b;
        rect(c, x - 22, y - 16, 44, 24, 8); fs(c, '#fff', 1.6);
        c.beginPath(); c.moveTo(x - 6, y + 8); c.lineTo(x - 12, y + 16); c.lineTo(x + 2, y + 8); c.closePath(); fs(c, '#fff', 0);
        txt(c, 'HI!', x, y - 3, 17, ORANGE);
        var q = (t * 0.5) % 1, top = 2 - 58 - 26 * SQ;
        c.beginPath(); c.arc(-21 + Math.sin(t * 3) * 3, top - 4 - q * 32, 2.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,.85)'; c.fill();
      }
    }
  };
  function lerp(a, b, t) { return a + (b - a) * t; }

  function paint(c, is, R) {
    var pts = is.shape.pts, i, L = lw();
    c.beginPath(); trace(c, pts, 1.05, 5, 11); c.fillStyle = 'rgba(90,60,30,.18)'; c.fill();
    for (i = 0; i <= is.h; i++) { c.beginPath(); trace(c, pts, 1, 0, -i); c.fillStyle = i < 2 ? '#2b2f35' : '#3a3f45'; c.fill(); }
    c.translate(0, -is.h);
    c.beginPath(); trace(c, pts, 1, 0, 0); c.fillStyle = is.mat || SLATE; c.fill(); c.lineWidth = 2.4 * L; c.strokeStyle = OL; c.stroke();
    c.beginPath(); trace(c, pts, 0.92, 0, 0); c.strokeStyle = is.band; c.lineWidth = 5 * L; c.stroke();
    if (is.hazard) { c.setLineDash([12, 12]); c.strokeStyle = DARK; c.stroke(); c.setLineDash([]); }
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (i = 0; i < is.r / 2; i++) { var a = R() * TAU, d = Math.sqrt(R()) * 0.8, rr = is.shape.f(a) * d; c.fillRect(Math.cos(a) * rr, Math.sin(a) * rr * SQ, 2, 2); }
    ST[is.id].paint(c, is, R);
  }
  function fx(c, is, t) { var f = ST[is.id].fx; if (f) f(c, is, t); }
  // A medal on every station you have trained at.
  function mark(c, is, t) {
    var x = -is.r * 0.7, y = dpt(is) * 0.55;
    c.beginPath(); c.moveTo(x - 6, y - 30); c.lineTo(x - 2, y - 14); c.lineTo(x + 2, y - 14); c.lineTo(x + 6, y - 30); c.closePath(); fs(c, '#3a73c4', 1.2);
    c.beginPath(); c.arc(x, y - 8, 9, 0, TAU); fs(c, '#ffcf3f', 1.6);
    c.beginPath(); c.moveTo(x - 4, y - 8); c.lineTo(x - 1, y - 5); c.lineTo(x + 4.5, y - 11); c.strokeStyle = '#8e2a24'; c.lineWidth = 2 * lw(); c.lineCap = 'round'; c.stroke();
  }

  /* ---------------------------------------------------------------- floor */
  var TILE = { size: 400, cv: null };
  var blobWarm = k.softBlob('255,246,220', 0.5);
  function paintFloor(S, px) {
    var n = TILE.size, cv = k.doc.createElement('canvas');
    cv.width = cv.height = Math.ceil(n * S);
    var c = cv.getContext('2d', { willReadFrequently: px }), R = rng(1234), rowH = 40;
    c.scale(S, S);
    var PL = ['#e7c28c', '#edcb97', '#e2ba82', '#e9c590'];
    for (var j = 0; j < n / rowH; j++) {
      var y = j * rowH, ws = [], tot = 0, i;
      while (tot < n) { var w = 110 + R() * 150; ws.push(w); tot += w; }
      ws = ws.map(function (w) { return w * n / tot; });
      var xx = R() * n;
      for (i = 0; i < ws.length; i++) {
        var col = PL[(R() * PL.length) | 0];
        for (var cp = -1; cp <= 0; cp++) {
          var x0 = xx + cp * n;
          c.fillStyle = col; c.fillRect(x0, y, ws[i] + 0.5, rowH);
          c.fillStyle = 'rgba(150,100,50,.10)';
          for (var g = 0; g < 3; g++) c.fillRect(x0 + 8 + R() * (ws[i] - 40), y + 6 + g * 11 + R() * 4, 16 + R() * 30, 1.4);
          c.fillStyle = 'rgba(140,90,45,.45)'; c.fillRect(x0, y, 1.6, rowH);
        }
        xx += ws[i];
      }
      c.fillStyle = 'rgba(140,90,45,.4)'; c.fillRect(0, y, n, 1.6);
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, y + 2, n, 2);
    }
    TILE.cv = cv;
  }
  function ground(c, t, x0, y0, x1, y1) {
    var W = WORLD.w, H = WORLD.h, n = TILE.size, i, j;
    c.fillStyle = '#e3bb85'; c.fillRect(x0, y0, x1 - x0, y1 - y0);   // plank colour under the tiles, so no seam shows between them
    for (i = Math.max(0, Math.floor(x0 / n)); i * n < Math.min(W, x1); i++) {
      for (j = Math.max(0, Math.floor(y0 / n)); j * n < Math.min(H, y1); j++) c.drawImage(TILE.cv, i * n, j * n, n + 0.6, n + 0.6);
    }
    // the indoor track round the edge of the hall
    c.lineJoin = 'round';
    rect(c, 125, 125, W - 250, H - 250, 260); c.strokeStyle = '#d0603f'; c.lineWidth = 110; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3.5 * lw();
    rect(c, 70, 70, W - 140, H - 140, 315); c.stroke();
    rect(c, 180, 180, W - 360, H - 360, 205); c.stroke();
    c.setLineDash([26, 22]); rect(c, 125, 125, W - 250, H - 250, 260); c.stroke(); c.setLineDash([]);
    // light from the ceiling (not in pixel art or anime, where soft light turns into hard bands)
    var C = 640;
    if (!k.st().pixel && !k.st().anime) for (i = Math.floor(x0 / C) - 1; i <= Math.ceil(x1 / C); i++) for (j = Math.floor(y0 / C) - 1; j <= Math.ceil(y1 / C); j++) {
      if (i < 0 || j < 0 || i * C > W || j * C > H || hash(i, j, 21) > 0.62) continue;
      c.drawImage(blobWarm, (i + 0.5) * C - 280, (j + 0.5) * C - 170, 560, 340);
    }
    walls(c, x0, y0, x1, y1);
  }
  function walls(c, x0, y0, x1, y1) {
    var W = WORLD.w, H = WORLD.h, i;
    if (y0 < 0) {
      c.fillStyle = '#eef2f4'; c.fillRect(x0, y0, x1 - x0, -y0);
      for (i = Math.floor(x0 / 320); i * 320 < x1; i++) {
        var wx = i * 320 + 60; if (wx < 40 || wx > W - 240) continue;
        c.beginPath(); c.rect(wx, -140, 200, 100); fs(c, '#bfe3f5', 2.4);
        c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(wx + 30, -140); c.lineTo(wx + 70, -140); c.lineTo(wx + 30, -40); c.lineTo(wx - 10 < wx ? wx : wx, -40); c.closePath(); c.fill();
        c.fillStyle = STEEL; c.fillRect(wx + 97, -140, 6, 100);
      }
      if (x0 < 2420 && x1 > 1580) {
        rect(c, 1640, -152, 720, 66, 6); fs(c, ORANGE, 2.4);
        txt(c, 'THE UPTIME GYM  \u00b7  OPEN 24/7', 2000, -118, 42, '#fff');
      }
      c.fillStyle = SLATE; c.fillRect(x0, -18, x1 - x0, 18);
    }
    // side and front walls: painted block work, an orange stripe, and a dark skirting board at the floor
    var yt = Math.max(y0, -18);
    if (x0 < 0) { blocks(c, x0, yt, -x0, y1 - yt); c.fillStyle = ORANGE; c.fillRect(-46, yt, 12, y1 - yt); c.fillStyle = SLATE; c.fillRect(-18, yt, 18, y1 - yt); }
    if (x1 > W) { blocks(c, W, yt, x1 - W, y1 - yt); c.fillStyle = ORANGE; c.fillRect(W + 34, yt, 12, y1 - yt); c.fillStyle = SLATE; c.fillRect(W, yt, 18, y1 - yt); }
    if (y1 > H) { blocks(c, x0, H, x1 - x0, y1 - H); c.fillStyle = ORANGE; c.fillRect(x0, H + 34, x1 - x0, 12); c.fillStyle = SLATE; c.fillRect(x0, H, x1 - x0, 18); }
  }
  function blocks(c, x, y, w, h) {
    c.fillStyle = '#dfe4e8'; c.fillRect(x, y, w, h);
    var bw = 120, bh = 60, r, xx;
    c.strokeStyle = 'rgba(93,102,115,.28)'; c.lineWidth = 2; c.beginPath();
    for (r = Math.floor(y / bh); r * bh < y + h; r++) {
      var yy = r * bh, off = (r & 1) * bw / 2;
      c.moveTo(x, yy); c.lineTo(x + w, yy);
      for (xx = Math.floor((x - off) / bw) * bw + off; xx < x + w; xx += bw) { c.moveTo(xx, Math.max(yy, y)); c.lineTo(xx, Math.min(yy + bh, y + h)); }
    }
    c.stroke();
  }

  /* ---------------------------------------------------------------- props */
  // Kit lying around the floor. You bump into it, like the rocks at sea.
  var DECO = [];
  (function () {
    var R = rng(5150), tries = 0, types = ['kb', 'cone', 'ball', 'roller', 'plant', 'bottle', 'plates', 'kb', 'ball', 'cone', 'plant', 'roller'];
    while (DECO.length < 24 && tries++ < 1200) {
      var x = 280 + R() * (WORLD.w - 560), y = 300 + R() * (WORLD.h - 580), ok = true;
      for (var id in PLACES) { var p = PLACES[id]; if (Math.hypot((x - p.x) / (p.r + 150), (y - p.y) / (p.r * p.a * SQ + 160)) < 1 || (y < p.y && Math.abs(x - p.x) < p.r + 70 && p.y - y < p.r * p.a * SQ + p.back + 90)) { ok = false; break; } }
      for (var j = 0; j < DECO.length && ok; j++) if (Math.hypot(x - DECO[j].x, y - DECO[j].y) < 250) ok = false;
      if (Math.hypot(x - START.x, y - START.y) < 240) ok = false;
      if (ok) DECO.push({ x: x, y: y, type: types[DECO.length % types.length], s: 0.95 + R() * 0.35, k: R() });
    }
  })();
  function drawDeco(c, d) {
    var s = d.s;
    c.save(); c.translate(d.x, d.y); c.scale(s, s);
    c.fillStyle = 'rgba(60,40,20,.2)'; c.beginPath(); c.ellipse(2, 0, 17, 6, 0, 0, TAU); c.fill();
    switch (d.type) {
      case 'kb':
        c.beginPath(); c.arc(0, -16, 8, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = 4.5 * lw(); c.strokeStyle = OL; c.stroke();
        c.beginPath(); c.arc(0, -10, 11, 0, TAU); fs(c, d.k > 0.5 ? DARK : ORANGE, 1.6);
        c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(-4, -14, 3, 0, TAU); c.fill();
        break;
      case 'cone':
        c.beginPath(); c.moveTo(-12, 0); c.lineTo(12, 0); c.lineTo(3, -26); c.lineTo(-3, -26); c.closePath(); fs(c, ORANGE, 1.6);
        c.beginPath(); c.rect(-8, -14, 16, 5); c.fillStyle = '#fff'; c.fill();
        break;
      case 'ball':
        c.beginPath(); c.arc(0, -12, 12, 0, TAU); fs(c, d.k > 0.5 ? '#8e2a24' : '#3a73c4', 1.6);
        c.beginPath(); c.ellipse(0, -12, 12, 4, 0, 0, Math.PI); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5; c.stroke();
        break;
      case 'roller':
        rect(c, -18, -14, 36, 13, 6); fs(c, d.k > 0.5 ? '#3a73c4' : '#7ddc7a', 1.6);
        c.beginPath(); c.ellipse(15, -7.5, 3, 6, 0, 0, TAU); fs(c, '#2d3b45', 1);
        break;
      case 'plant': plant(c, 0, 0, 1.1); break;
      case 'bottle':
        rect(c, -5, -24, 10, 24, 3); fs(c, '#4fe0ff', 1.4);
        rect(c, -3.5, -29, 7, 6, 2); fs(c, DARK, 1.1);
        break;
      default:
        for (var i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, -4 - i * 5, 15 - i * 2, 6 - i, 0, 0, TAU); fs(c, DARK, 1.4); }
        c.beginPath(); c.ellipse(0, -14, 3, 1.2, 0, 0, TAU); c.fillStyle = STEEL; c.fill();
    }
    c.restore();
  }
  // Little floor cleaning robots doing laps of the open floor.
  var BOTS = [{ cx: 2560, cy: 1120, rx: 210, ry: 120, w: 0.32, ph: 0 }, { cx: 1250, cy: 1840, rx: 200, ry: 110, w: -0.27, ph: 2 }, { cx: 3250, cy: 2440, rx: 170, ry: 70, w: 0.35, ph: 4 }];
  BOTS.forEach(function (b) { b.a = b.ph; });
  function botPos(b) { return { x: b.cx + Math.cos(b.a) * b.rx, y: b.cy + Math.sin(b.a) * b.ry, a: b.a }; }
  // They stop and wait when you are in the way, and carry on once you move (or jump).
  function moveBots(dt) {
    var s = k.ship;
    BOTS.forEach(function (b) {
      var p = botPos(b), a = b.a + b.w * dt, nx = b.cx + Math.cos(a) * b.rx, ny = b.cy + Math.sin(a) * b.ry;
      var now = Math.hypot(p.x - s.x, (p.y - s.y) / SQ), next = Math.hypot(nx - s.x, (ny - s.y) / SQ);
      b.wait = !V && s.z < 14 && next < 50 && next < now;
      if (!b.wait) b.a = a;
    });
  }
  function drawBot(c, b, t) {
    var p = botPos(b);
    c.save(); c.translate(p.x, p.y);
    c.fillStyle = 'rgba(60,40,20,.2)'; c.beginPath(); c.ellipse(2, 1, 19, 7, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0, -2, 17, 17 * SQ * 0.75, 0, 0, Math.PI); c.lineTo(-17, -9); c.ellipse(0, -9, 17, 17 * SQ * 0.75, 0, Math.PI, 0, true); c.closePath(); fs(c, '#9aa3ad', 1.4);
    c.beginPath(); c.ellipse(0, -9, 17, 17 * SQ * 0.75, 0, 0, TAU); fs(c, '#f4f6f7', 1.4);
    var dx = -Math.sin(p.a) * (b.w > 0 ? 1 : -1);
    c.beginPath(); c.arc(dx * 8, -10, 2.6, 0, TAU); c.fillStyle = b.wait ? '#ffcf3f' : Math.sin(t * 5 + b.ph) > 0 ? '#4fe0ff' : '#2f9fa8'; c.fill();
    c.restore();
  }
  function props(c, items, t, x0, y0, x1, y1) {
    DECO.forEach(function (d) {
      if (d.x < x0 - 60 || d.x > x1 + 60 || d.y < y0 - 60 || d.y > y1 + 80) return;
      items.push([d.y, function () { drawDeco(c, d); }]);
    });
    BOTS.forEach(function (b) {
      var p = botPos(b);
      if (p.x < x0 - 60 || p.x > x1 + 60 || p.y < y0 - 60 || p.y > y1 + 60) return;
      items.push([p.y, function () { drawBot(c, b, t); }]);
    });
  }
  // Everything loose on the floor is solid. ht is how high you must be to clear it in a jump.
  var HT = { kb: 28, cone: 26, ball: 24, roller: 14, plant: 48, bottle: 29, plates: 18 };
  var SOLID = DECO.map(function (d) { return { x: d.x, y: d.y, r: 20 * d.s + 16, ht: HT[d.type] * d.s * 0.6 }; });
  var BOT_SOLID = BOTS.map(function () { return { x: 0, y: 0, r: 33, ht: 12 }; });
  function obstacles() {
    BOTS.forEach(function (b, i) { var p = botPos(b); BOT_SOLID[i].x = p.x; BOT_SOLID[i].y = p.y; });
    return SOLID.concat(BOT_SOLID);
  }
  function collide(dt) {
    var s = k.ship, hit = false, most = 700 * dt;   // slide out if you land on something, never snap
    if (V) return false;
    obstacles().forEach(function (d) {
      if (s.z > d.ht) return;
      var dx = s.x - d.x, dy = (s.y - d.y) / SQ, dd = Math.hypot(dx, dy);
      if (dd >= d.r) return;
      if (dd < 0.01) { dx = 0; dy = 1; dd = 1; }
      var by = Math.min(d.r - dd, most);
      s.x += dx / dd * by; s.y += dy / dd * by * SQ; hit = true;
    });
    return hit;
  }

  /* ---------------------------------------------------------------- the lifter */
  // Walking is quick to start and stop and turns at once, unlike the ship.
  function move(dt, want, thr, top) {
    var s = k.ship;
    if (want !== null) s.h += k.angDiff(want, s.h) * (1 - Math.exp(-dt * 12));
    var vT = want === null ? 0 : top * thr;
    s.v += (vT - s.v) * (1 - Math.exp(-dt * (vT > s.v ? 5 : 10)));
    s.vx = Math.cos(s.h) * s.v; s.vy = Math.sin(s.h) * s.v * SQ;
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.step += s.v * dt / 10;
    var cx = Math.cos(s.h);
    if (s.v > 8 && Math.abs(cx) > 0.25) s.dir = cx > 0 ? 1 : -1;
    s.turn = 0; s.heel = 0;
  }
  // Jump: a hop with real gravity, about a head high. Pressing just before you land counts too.
  var UP = 460, GRAV = 1500, asked = -9, landed = -9, DUST = null;
  function jump() { if (!V) asked = k.now(); }
  function tick(dt) {
    var s = k.ship, now = k.now();
    s.z = s.z || 0; s.vz = s.vz || 0;
    if (!s.z && !s.vz && now - asked < 0.13 && !V) { s.vz = UP; asked = -9; DUST = { x: s.x, y: s.y, t: now, r: 14 }; }
    if (s.z || s.vz) {
      s.z += s.vz * dt - GRAV * dt * dt / 2; s.vz -= GRAV * dt;
      if (s.z <= 0) { s.z = s.vz = 0; landed = now; DUST = { x: s.x, y: s.y, t: now, r: 22 }; }
    }
    if (V && V.out && now - V.out >= OUT) V = null;
    moveBots(dt);
  }
  function drawDust(c) {
    var p = DUST ? (k.now() - DUST.t) / 0.35 : 1;
    if (p >= 1 || k.still) return;
    c.save(); c.globalAlpha = (1 - p) * 0.7; c.fillStyle = '#fff6e0';
    for (var i = 0; i < 6; i++) { var a = i / 6 * TAU + 0.5, r = 10 + p * DUST.r; c.beginPath(); c.arc(DUST.x + Math.cos(a) * r, DUST.y + Math.sin(a) * r * 0.4, 4.5 * (1 - p * 0.6), 0, TAU); c.fill(); }
    c.restore();
  }

  // V is a visit to a station: you walk up onto the mat, train on the kit itself, and walk back out.
  // The position on the floor (k.ship) stays outside all the while, so nothing can get stuck inside a station.
  var V = null, OUT = 0.4;
  function using(is) { return !!V && !V.out && V.is.id === is.id; }
  function spot(is) { var at = EX[is.id].at; return { x: at[0], y: at[1] * dpt(is) }; }
  function clock() { return V ? Math.max(0, k.now() - V.t0 - V.dur) : 0; }   // seconds since the first rep began
  function enter(is, now) {
    if (V && !V.out && V.is.id === is.id) return;
    var s = k.ship, p = spot(is);
    V = { is: is, x: s.x, y: s.y, t0: k.now(), dur: now ? 0 : Math.min(0.85, Math.max(0.4, Math.hypot(is.x + p.x - s.x, is.y + p.y - s.y) / 200)), out: 0 };
    s.v = s.vx = s.vy = 0;
  }
  function leave() { if (V && !V.out) { var is = V.is; if (k.still) V = null; else V.out = k.now(); k.repaint(is); } }
  function at() {
    var s = k.ship;
    if (!V) return s;
    var is = V.is, p = spot(is), q = V.out ? 1 - Math.min(1, (k.now() - V.out) / OUT) : Math.min(1, (k.now() - V.t0) / Math.max(0.001, V.dur));
    var e = q * q * (3 - 2 * q), fx = V.out ? s.x : V.x, fy = V.out ? s.y : V.y, up = Math.min(1, e * 2.2) * is.h;
    var x = fx + (is.x + p.x - fx) * e, y = fy + (is.y + p.y - fy) * e;
    return { x: x, y: Math.max(y, is.y + 0.5), lift: up + Math.max(y, is.y + 0.5) - y, in: q >= 1, gx: x - is.x, gy: y - is.y };
  }
  function pose() {
    var s = k.ship;
    if (V) return !V.out && k.now() - V.t0 >= V.dur ? EX[V.is.id].pose : 'walk';
    if (s.z > 0) return 'jump';
    return s.v > 15 ? 'walk' : 'idle';
  }
  function drawAvatar(c, t, s, crew, p) {
    if (V) {
      var a = at(), x = EX[V.is.id], sp = k.spd[x.pose], to = V.is.x + spot(V.is).x - V.x;
      c.save(); c.translate(0, -a.lift);
      c.fillStyle = 'rgba(20,20,25,.28)'; c.beginPath(); c.ellipse(0, 0, 18, 6.5, 0, 0, TAU); c.fill();
      if (p === 'walk') k.drawCrew(c, crew, 0, 0, SCALE, t, p, Math.abs(to) < 12 ? s.dir || 1 : (to > 0) === !V.out ? 1 : -1, (t - V.t0) * 14, 'gym');
      // start every rep from the resting position, so the count and the movement agree
      else k.drawCrew(c, crew, 0, 0, SCALE, clock() + (sp ? (16 - 0.5) * Math.PI / sp : 0), p, 1, 0, 'gym', x.kit);
      c.restore();
      if (x.over && (a.in || a.gy < dpt(V.is) * 0.25)) {
        c.save(); c.translate(-a.x + V.is.x, -a.y + V.is.y - V.is.h);
        if (V.is.id !== 'gateway' || p !== 'walk') ST[V.is.id].over(c, V.is, { x: a.gx, y: a.gy });
        c.restore();
      }
      return;
    }
    var z = s.z || 0, f = 1 - Math.min(0.45, z / 160), sq = k.still ? 0 : Math.max(0, 1 - (k.now() - landed) / 0.16);
    c.fillStyle = 'rgba(60,40,20,.24)'; c.beginPath(); c.ellipse(0, 0, 18 * f, 6.5 * f, 0, 0, TAU); c.fill();
    c.save(); c.translate(0, -z); c.scale(1 + sq * 0.1, 1 - sq * 0.12);
    k.drawCrew(c, crew, 0, 0, SCALE, t, p, s.dir || 1, s.step, 'gym');
    c.restore();
  }
  function preview(c, w, h, t) {
    var g = c.createLinearGradient(0, 0, 0, h), y;
    g.addColorStop(0, '#efcf9d'); g.addColorStop(1, '#e2ba82'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(140,90,45,.35)';
    for (y = h * 0.12; y < h; y += h * 0.15) { c.fillRect(0, y, w, 1.5); c.fillRect((y * 7.3) % w, y, 1.5, h * 0.15); c.fillRect((y * 13.1 + w / 2) % w, y, 1.5, h * 0.15); }
    var sc = h / 118;
    c.save(); c.translate(w * 0.5, h * 0.84); c.scale(sc, sc);
    rect(c, -70, -22, 140, 34, 8); fs(c, SLATE, 1.6);
    rect(c, -62, -17, 124, 24, 5); c.strokeStyle = ORANGE; c.lineWidth = 3 * lw(); c.stroke();
    dumbbell(c, 50, -10, 0.8, '#c8372d');
    c.fillStyle = 'rgba(40,30,20,.24)'; c.beginPath(); c.ellipse(0, -4, 18, 6, 0, 0, TAU); c.fill();
    k.drawCrew(c, k.st().crew, 0, -4, 2.05, t || 1.1, 'lift', 1, 0, 'gym');
    c.restore();
  }

  return {
    id: 'gym', outfit: 'gym', places: PLACES, names: NAMES, lore: LORE, shape: shape,
    start: START, near: 70, bow: 6, camLift: 30, maxv: 280, zoom: 1.3, theme: ORANGE, vignette: '70,50,30',
    margin: function (th) { return 22 + 12 * Math.abs(Math.cos(th)) + 26 * Math.max(0, Math.sin(th)) + 24 * Math.max(0, -Math.sin(th)); },
    // dock at the front of a station, which is the way in
    dockTh: function (th) { return Math.PI / 2 + Math.max(-0.6, Math.min(0.6, k.angDiff(th, Math.PI / 2) * 0.45)); },
    box: box, paint: paint, fx: fx, mark: mark,
    paintExtra: function (S, px) { paintFloor(S, px); },
    ground: ground, below: drawDust, props: props, collide: collide, obstacles: obstacles,
    booth: true, enter: enter, leave: leave, at: at, lead: function () { return V ? V.dur : 0; }, jump: jump, tick: tick,
    reset: function () { var s = k.ship; V = null; DUST = null; asked = landed = -9; s.z = s.vz = 0; },
    drawAvatar: drawAvatar, pose: pose, move: move, preview: preview,
    arriveDur: [4.4, 2.4], arriveZoom: 1.6, panelZoom: 1.3,
    arrival: function (is, first) { var x = EX[is.id]; return { kick: is.name, title: x.name, cues: x.cues, reps: first ? x.reps : Math.ceil(x.reps / 2), per: x.per, status: x.status || (x.word || 'Rep') + ' {n} of {of}' }; },
    labelFont: function (size) { return '400 ' + (size + 4) + 'px "Bebas Neue", Archivo, sans-serif'; },
    chart: {
      label: 'Gym map', outer: 1.08, inner: 0.88, fill: ['#e9edf0', SLATE], font: 'Bebas Neue, Archivo, sans-serif', rotate: false,
      innerFill: function (is) { return is.mat || SLATE; },
      decor: function () {
        return '<defs><pattern id="grid" width="200" height="200" patternUnits="userSpaceOnUse"><path d="M200 0H0V200" fill="none" stroke="#c5d0d8" stroke-width="3"/></pattern></defs>' +
          '<rect width="4000" height="2800" fill="#f7f9fa"/><rect width="4000" height="2800" fill="url(#grid)"/>' +
          '<rect x="125" y="125" width="3750" height="2550" rx="260" fill="none" stroke="#d0603f" stroke-width="110" opacity=".8"/>' +
          '<rect x="125" y="125" width="3750" height="2550" rx="260" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="30 26"/>' +
          '<text x="2000" y="2470" text-anchor="middle" font-family="Bebas Neue, Archivo, sans-serif" font-size="120" fill="#9aa3ad">THE UPTIME GYM</text>';
      },
      icon: '<g id="chart-ship"><circle r="46" fill="#fff" stroke="#2b2117" stroke-width="8"/><circle r="22" fill="#f26b1d" stroke="#2b2117" stroke-width="6"/></g>',
      over: ''
    },
    text: {
      unit: 'stations', go: 'Walk to', home: 'Back to the front desk', found: 'Station done',
      complete: 'Full workout done. Thanks for training with me.', all: 'All stations done',
      hintTouch: 'Tap the floor to walk. Tap a station to train there.',
      dist: function (d) { return Math.max(1, Math.round(d / 30)) + ' m away'; },
      crew: function (n) { return n + ' steps in.'; }
    }
  };
};
