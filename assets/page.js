/* The plain page: a small ship on the contents list shows which section you are reading.
   The copy buttons are here too, because the game shows the same text in its panels. */
(function () {
  'use strict';
  var doc = document, list = doc.getElementById('course');

  // Copy buttons work in both views, including inside an island panel.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.copy');
    if (!b) return;
    var label = b.querySelector('span') || b, text = b.getAttribute('data-copy');
    var done = function () { label.textContent = 'Copied'; setTimeout(function () { label.textContent = 'Copy email'; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { label.textContent = text; });
    else label.textContent = text;
  });

  if (doc.documentElement.classList.contains('sea')) return;
  var ship = list.querySelector('.course-ship'), links = [].slice.call(list.querySelectorAll('a')), now = null, due = false;
  var parts = links.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
  function place() {
    due = false;
    var line = innerHeight * 0.35, at = 0;
    parts.forEach(function (s, i) { if (s.getBoundingClientRect().top <= line) at = i; });
    if (scrollY > 0 && scrollY + innerHeight >= doc.documentElement.scrollHeight - 4) at = parts.length - 1;   // the last ones may be too short to reach the line
    if (now) now.removeAttribute('aria-current');
    now = links[at]; now.setAttribute('aria-current', 'true');
    var a = now.getBoundingClientRect(), o = list.getBoundingClientRect(), across = getComputedStyle(list).display === 'flex';
    ship.style.transform = across ? 'translateX(' + (a.left - o.left) + 'px)' : 'translateY(' + (a.top - o.top + (a.height - 34) / 2) + 'px)';
    list.classList.add('on');
  }
  function ask() { if (!due) { due = true; requestAnimationFrame(place); } }
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  place();
})();
