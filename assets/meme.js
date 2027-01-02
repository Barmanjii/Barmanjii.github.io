/* The meme page reads fine without this file. It adds copy buttons, the bingo card and the falling shades. */
(function () {
  'use strict';
  var doc = document;
  function all(s) { return [].slice.call(doc.querySelectorAll(s)); }

  all('[data-copy]').forEach(function (b) {
    var label = b.textContent, mail = b.getAttribute('data-copy'), timer;
    function say(t) { b.textContent = t; clearTimeout(timer); timer = setTimeout(function () { b.textContent = label; }, 2200); }
    b.addEventListener('click', function () {
      // no clipboard (an old browser, or not allowed): open the mail app instead
      function mailTo() { location.href = 'mailto:' + mail; }
      if (!navigator.clipboard) { mailTo(); return; }
      navigator.clipboard.writeText(mail).then(function () { say('Yoinked!'); }, mailTo);
    });
  });

  var cells = all('#bingo button'), out = doc.getElementById('bingo-say');
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function on(i) { return cells[i].getAttribute('aria-pressed') === 'true'; }
  function score() {
    var n = cells.filter(function (c, i) { return on(i); }).length - 1;   // the free space is not a hobby
    var bingo = LINES.some(function (l) { return l.every(on); });
    out.textContent = n === 8 ? 'All of them. Are you me?'
      : bingo ? 'Bingo! We would get along.'
      : n ? n + ' in common. Keep going.' : '';
  }
  cells.forEach(function (c, i) {
    if (c.hasAttribute('data-free')) return;
    c.addEventListener('click', function () { c.setAttribute('aria-pressed', String(!on(i))); score(); });
  });

  var shades = doc.querySelector('.shades');
  if (window.IntersectionObserver && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shades.classList.add('wait');
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect(); shades.classList.add('land'); shades.classList.remove('wait');
    }, { threshold: 0.7 });
    io.observe(doc.querySelector('#licenses .pic'));
  }
})();
