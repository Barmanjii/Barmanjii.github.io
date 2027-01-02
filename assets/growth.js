/* Growing as you go. Every place opened adds its real skills to the skill map and one upgrade to the ship.
   Every exercise finished in the gym adds muscle, which makes digging quicker.
   The skills are read from the page itself, so the map never says anything the plain page does not. */
window.UptimeGrowth = function (k, E) {
  'use strict';
  var doc = k.doc, TOUR = k.TOUR, $ = function (id) { return doc.getElementById(id); };
  var ui = { box: $('growth'), open: $('open-growth'), close: $('growth-close'), n: $('growth-n'), stats: $('growth-stats'), list: $('growth-list'), card: $('growth-card') };
  var STATS = { speed: 'Speed', hull: 'Hull', help: 'Repairs' };
  // What each place does for the ship: which stat goes up, and what you see it called.
  var GIFT = {
    'home': ['speed', 'Fresh sails'], 'two-regions': ['speed', 'A second set of rigging'], 'offline': ['hull', 'Runs without a signal'],
    'gateway': ['help', 'A light the repair ship can follow'], 'licenses': ['hull', 'A storm-proof hull'], 'discovery': ['help', 'A call that carries'],
    'backend': ['speed', 'One crew, every rope'], 'shipyard': ['hull', 'New planks'], 'skills': ['speed', 'A full armory'],
    'life': ['help', 'A rested parrot'], 'ai': ['speed', 'A quicker navigator']
  };
  var EFFECT = { speed: 'the ship sails faster', hull: 'crashes hurt less', help: 'repairs come sooner' };
  var FIXED = { 'shipyard': ['Building from scratch', 'Open source'], 'contact': ['Saying hello'] };

  function texts(root, sel) { return [].map.call(root.querySelectorAll(sel), function (n) { return n.firstChild.textContent.trim(); }); }
  var skills = {};
  TOUR.forEach(function (id) { skills[id] = FIXED[id] || texts($(id), '.chips li, .steps b, .route b, .tags li'); });
  // The Armory holds whatever the other islands have not already taught.
  skills.skills = [].reduce.call($('skills').querySelectorAll('.skills p'), function (all, p) { return all.concat(p.textContent.split(/,\s*(?![^(]*\))/)); }, [])
    .filter(function (s) { var name = s.split(' (')[0]; return !TOUR.some(function (id) { return id !== 'skills' && skills[id].indexOf(name) >= 0; }); });

  var trained = {};
  try { (JSON.parse(localStorage.getItem('uptime.trained') || '[]') || []).forEach(function (id) { if (TOUR.indexOf(id) >= 0) trained[id] = 1; }); } catch (e) { }
  function reps() { return Object.keys(trained).length; }
  function strength() { return reps() / TOUR.length; }
  function train(id) {
    if (trained[id]) return;
    trained[id] = 1; E.muscle(strength());
    try { localStorage.setItem('uptime.trained', JSON.stringify(Object.keys(trained))); } catch (e) { }
  }

  function has(id) { return !!E.visited[id]; }
  function places(stat) { return TOUR.filter(function (id) { return GIFT[id] && GIFT[id][0] === stat; }); }
  function level(stat) { return places(stat).filter(has).length; }

  function make(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function chips(id) { var ul = make('ul', 'chips'); skills[id].forEach(function (s) { ul.appendChild(make('li', '', s)); }); return ul; }

  // The strip at the top of an open panel: what this place just gave you.
  function strip(id, first) {
    var box = make('div', 'gain' + (first ? ' new' : '')), g = GIFT[id], more = make('button', 'skip', 'See the skill map');
    box.appendChild(make('b', '', first ? 'Unlocked' : 'You have'));
    box.appendChild(chips(id));
    if (g) box.appendChild(make('p', '', g[1] + ': ' + EFFECT[g[0]] + '.'));
    if (E.gym) box.appendChild(make('p', '', trained[id] ? E.name + ' is stronger: ' + reps() + ' of ' + TOUR.length + '. Digging takes less time.' : 'Finish the exercise here to build muscle.'));
    more.type = 'button'; more.addEventListener('click', show); box.appendChild(more);
    return box;
  }

  function entry(id) {
    var li = make('li', has(id) ? 'got' : ''), is = E.isle(id), sec = $(id), body = make('div');
    body.appendChild(make('b', 'growth-place', is.name));
    if (has(id)) {
      var learned = sec.querySelector('.learned');
      body.appendChild(make('p', 'growth-work', sec.querySelector('h2, h3').textContent));
      if (learned) body.appendChild(make('p', 'growth-learned', learned.textContent));
      body.appendChild(chips(id));
    } else {
      var n = skills[id].length, go = make('button', 'skip', E.text.go + ' ' + is.name);
      body.appendChild(make('p', 'growth-learned', n + (n === 1 ? ' thing' : ' things') + ' to unlock here'));
      go.type = 'button'; go.addEventListener('click', function () { hide(); E.go(id); });
      body.appendChild(go);
    }
    li.appendChild(body);
    return li;
  }
  function stat(name, at, of) {
    var row = make('div'), pips = make('span', 'pips');
    for (var i = 0; i < of; i++) pips.appendChild(make('i', i < at ? 'on' : ''));
    pips.setAttribute('role', 'img'); pips.setAttribute('aria-label', at + ' of ' + of);
    row.appendChild(make('span', '', name)); row.appendChild(pips);
    return row;
  }
  function draw() {
    var got = TOUR.filter(has), left = TOUR.length - got.length, known = {};
    got.forEach(function (id) { skills[id].forEach(function (s) { known[s] = 1; }); });
    var n = Object.keys(known).length;
    ui.n.textContent = got.length + ' of ' + TOUR.length + ' places opened' + (n ? ', ' + n + (n === 1 ? ' thing' : ' things') + ' unlocked' : '');
    ui.stats.textContent = ''; ui.list.textContent = ''; ui.card.textContent = '';
    for (var s in STATS) ui.stats.appendChild(stat(STATS[s], level(s), places(s).length));
    ui.stats.appendChild(stat('Strength', reps(), TOUR.length));
    TOUR.forEach(function (id) { ui.list.appendChild(entry(id)); });
    ui.card.className = 'growth-card' + (left ? '' : ' got');
    ui.card.appendChild(make('b', '', 'Full-stack captain'));
    ui.card.appendChild(make('p', '', left ? (left === 1 ? 'One more place' : left + ' more places') + ' to open and this title is yours.' : 'Robot, site, cloud and apps. The whole voyage, start to finish.'));
    if (!left) ui.card.appendChild($('contact').querySelector('.links').cloneNode(true));
  }
  function show() { E.keys = {}; draw(); if (!ui.box.open) ui.box.showModal(); ui.box.scrollTop = 0; }
  function hide() { ui.box.close(); }
  ui.open.addEventListener('click', show);
  ui.close.addEventListener('click', hide);
  ui.box.addEventListener('click', function (e) { if (e.target === ui.box) hide(); });

  return {
    train: train, strength: strength, strip: strip, show: show, hide: hide, isOpen: function () { return ui.box.open; }, skills: skills, level: level,
    speed: function () { return 1 + level('speed') * 0.05; },
    armour: function () { return Math.pow(0.8, level('hull')); },
    help: function () { return 1 + level('help') * 0.3; }
  };
};
