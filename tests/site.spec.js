// Checks the site the way a visitor meets it. The game tests drive ?debug=1, which exposes window.__uptime.
const { test: base, expect } = require('@playwright/test');

// Every test fails on an uncaught script error or a missing local file. Fonts and other outside hosts are blocked,
// so a slow third party can never fail a run.
const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const problems = [];
    await page.route((url) => url.origin !== baseURL, (route) => route.abort());
    page.on('pageerror', (e) => problems.push('script error: ' + e.message));
    page.on('response', (r) => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
    await use(page);
    expect(problems).toEqual([]);
  },
});

const WORLDS = ['sea', 'gym'];
const openGame = async (page, world, extra = '') => {
  await page.goto(`/index.html?mode=${world}&intro=0&debug=1${extra}`);
  await page.waitForFunction(() => window.__uptime);
};

test('first visit offers the four modes', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#gate')).toBeVisible();
  await expect(page.locator('#gate [data-mode]')).toHaveCount(4);
});

for (const world of WORLDS) {
  test(`choosing the ${world} starts it`, async ({ page }) => {
    await page.goto('/index.html?mode=choose&debug=1');
    await page.locator(`#gate button[data-mode="${world}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-world', world);
    await page.locator('#set-sail').click();
    await expect(page.locator('#intro')).toBeHidden();
    expect(await page.evaluate(() => window.__uptime.mode())).toBe('sail');
  });

  test(`${world}: autopilot reaches every place and nothing overlaps`, async ({ page }) => {
    await openGame(page, world);
    const result = await page.evaluate(() => {
      const u = window.__uptime, SQ = 0.74, bad = [];
      const gap = (o, r) => Math.hypot(u.ship.x - o.x, (u.ship.y - o.y) / SQ) - r;
      const check = (going) => {
        for (const is of u.isles()) {
          const th = Math.atan2((u.ship.y - is.y) / SQ, u.ship.x - is.x);
          if (gap(is, is.shape.f(th) * (is.ek || (is.rock ? 1.04 : 1.1))) < 0) bad.push(`inside ${is.id} on the way to ${going}`);
        }
        // 8 is slack for a robot rolling up between two steps
        for (const o of u.obst()) if (gap(o, o.r) < -8) bad.push(`inside something at ${o.x | 0},${o.y | 0} on the way to ${going}`);
      };
      const missed = [];
      for (const is of u.isles()) {
        u.sailTo(is.id);
        let n = 0;
        while (u.mode() !== 'panel' && n++ < 4000) { u.step(1, 1 / 60); if (u.mode() === 'sail') check(is.id); if (u.shore.phase() === 'free') u.shore.act(); }
        if (u.mode() !== 'panel') missed.push(is.id);
        else document.getElementById('panel-close').click();
      }
      return { places: u.isles().length, missed, bad: [...new Set(bad)].slice(0, 10) };
    });
    expect(result).toEqual({ places: 12, missed: [], bad: [] });
  });

  test(`${world}: steering straight at things never goes through them`, async ({ page }) => {
    await openGame(page, world);
    const through = await page.evaluate(() => {
      const u = window.__uptime, SQ = 0.74, bad = [];
      const key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
      const things = [...u.isles().map((i) => ({ x: i.x, y: i.y, r: i.r, it: i })), ...u.obst().map((o) => ({ x: o.x, y: o.y, r: o.r, it: o }))];
      for (const o of things) {
        Object.assign(u.ship, { x: o.x + o.r + 150, y: o.y, h: Math.PI, v: 0, vx: 0, vy: 0 });
        key('keydown');
        for (let i = 0; i < 150; i++) {
          u.step(1, 1 / 60);
          const depth = o.r - Math.hypot(u.ship.x - o.it.x, (u.ship.y - o.it.y) / SQ);
          if (depth > o.r * 0.5) { bad.push(`${o.it.id || 'solid'} at ${o.x | 0},${o.y | 0}`); break; }
        }
        key('keyup');
      }
      return bad;
    });
    expect(through).toEqual([]);
  });

  test(`${world}: a direct link opens its panel`, async ({ page }) => {
    await page.goto(`/index.html?mode=${world}#gateway`);
    await expect(page.locator('#panel')).toBeVisible();
    await expect(page.locator('#panel-title')).toHaveText('Robot to cloud, over bad WiFi');
  });

  for (const style of ['pixel', 'anime']) {
    test(`${world}: ${style} style draws`, async ({ page }) => {
      await openGame(page, world, '&style=' + style);
      await expect(page.locator('html')).toHaveClass(new RegExp(style));
      await page.waitForTimeout(500);   // let a few frames render, so a drawing error would show
    });
  }
}

test.describe('3D mode picker', () => {
  const open3D = async (page) => {
    await page.goto('/index.html?mode=choose&debug=1&p3d=1');
    await expect(page.locator('#p3d.on')).toBeAttached({ timeout: 20_000 });
  };

  test('draws, then dives into the chosen mode', async ({ page }) => {
    await open3D(page);
    await page.locator('#gate button[data-mode="gym"]').click();
    await expect(page.locator('#gate')).toBeHidden({ timeout: 20_000 });
    await expect(page.locator('html')).toHaveAttribute('data-world', 'gym');
  });

  test('losing the graphics mid dive still opens the chosen mode', async ({ page }) => {
    await open3D(page);
    await page.evaluate(() => {
      document.querySelector('#gate button[data-mode="gym"]').click();
      document.getElementById('p3d').dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    await expect(page.locator('#gate')).toBeHidden();
    await expect(page.locator('#gate')).not.toHaveClass(/diving/);
    await expect(page.locator('html')).toHaveAttribute('data-world', 'gym');
  });

  test('?p3d=0 keeps the flat pictures', async ({ page }) => {
    await page.goto('/index.html?mode=choose&p3d=0');
    await expect(page.locator('#gate')).toBeVisible();
    await expect(page.locator('#p3d')).toHaveCount(0);
  });
});

const landOn = (id) => {
  const u = window.__uptime;
  u.sailTo(id);
  for (let i = 0; i < 4000 && u.shore.phase() !== 'free'; i++) u.step(1, 1 / 60);
};

test('sea: every island has room to walk and an X you can reach', async ({ page }) => {
  await openGame(page, 'sea');
  const maps = await page.evaluate(() => window.__uptime.isles().map((is) => { const m = window.__uptime.shore.map(is); return { id: is.id, room: m.room, cells: m.free.reduce((a, b) => a + b, 0) }; }));
  expect(maps.filter((m) => m.room < 4 || m.cells < 120)).toEqual([]);
});

test('sea: land, walk, dig up the chest, then sail away', async ({ page }) => {
  await openGame(page, 'sea');
  await page.evaluate(landOn, 'home');
  await expect(page.locator('#ashore')).toBeVisible();
  const walked = await page.evaluate(() => {
    const u = window.__uptime, off = [], m = u.shore.map(u.shore.isle()), from = { ...u.shore.at() };
    let far = 0;
    for (const code of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      dispatchEvent(new KeyboardEvent('keydown', { code }));
      for (let i = 0; i < 120; i++) {
        u.step(1, 1 / 60);
        const w = u.shore.at(), is = u.shore.isle();
        far = Math.max(far, Math.hypot(w.x - from.x, w.y - from.y));
        if (!m.free[m.cell(w.x - is.x, w.y - is.y + is.h)]) off.push([w.x | 0, w.y | 0]);
      }
      dispatchEvent(new KeyboardEvent('keyup', { code }));
    }
    return { far, off: off.slice(0, 5) };
  });
  expect(walked.off).toEqual([]);
  expect(walked.far).toBeGreaterThan(30);

  await page.locator('#ashore-dig').click();
  expect(await page.evaluate(() => { const u = window.__uptime; let dug = false; for (let i = 0; i < 600 && u.mode() !== 'panel'; i++) { u.step(1, 1 / 60); dug = dug || u.shore.phase() === 'dig'; } return dug; })).toBe(true);
  await expect(page.locator('#panel-title')).toContainText('I build whole products');
  await page.locator('#panel-close').click();
  await expect(page.locator('#ashore-dig')).toContainText('Open the chest');

  await page.locator('#ashore-leave').click();
  const away = await page.evaluate(() => {
    const u = window.__uptime, from = { x: u.ship.x, y: u.ship.y }; let frames = 0;
    while (u.mode() !== 'sail' && frames++ < 600) u.step(1, 1 / 60);
    u.step(120, 1 / 60);
    return { frames, moved: Math.hypot(u.ship.x - from.x, u.ship.y - from.y) };
  });
  expect(away.frames).toBeGreaterThan(20);
  expect(away.frames).toBeLessThan(600);
  expect(away.moved).toBeGreaterThan(60);
});

test('sea: the digging can be skipped', async ({ page }) => {
  await openGame(page, 'sea');
  await page.evaluate(landOn, 'home');
  await page.locator('#ashore-skip').click();
  await expect(page.locator('#panel')).toBeVisible();
});

test('sea: a crash hurts the hull and the parrot brings the repair ship', async ({ page }) => {
  await openGame(page, 'sea');
  await expect(page.locator('#call-parrot')).toBeHidden();
  const crash = await page.evaluate(() => {
    const u = window.__uptime, r = u.rocks[2], key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
    Object.assign(u.ship, { x: r.x + 200, y: r.y, h: Math.PI, v: 300 });
    key('keydown'); for (let i = 0; i < 90; i++) u.step(1, 1 / 60); key('keyup');
    return u.repair.hp();
  });
  expect(crash).toBeLessThan(95);
  expect(crash).toBeGreaterThan(0);
  await page.locator('#call-parrot').click();
  const fixed = await page.evaluate(() => { const u = window.__uptime; let n = 0; while (u.repair.job() !== 'roam' && n++ < 1500) u.step(1, 1 / 60); return u.repair.hp(); });
  expect(fixed).toBe(100);
  await expect(page.locator('#call-parrot')).toBeHidden();
});

test('sea: a click on the chart sails to the end of the ocean and no further', async ({ page }) => {
  await openGame(page, 'sea');
  await page.locator('#open-chart').click();
  const at = await page.locator('#chart-map svg').boundingBox();
  await page.locator('#chart-map svg').click({ position: { x: at.width - 3, y: 3 } });
  const r = await page.evaluate(() => { const u = window.__uptime, b = u.bounds(); u.step(1500, 1 / 60); return { dx: b.x1 - u.ship.x, dy: u.ship.y - b.y0 }; });
  expect(r.dx).toBeGreaterThanOrEqual(0); expect(r.dx).toBeLessThan(120);
  expect(r.dy).toBeGreaterThanOrEqual(0); expect(r.dy).toBeLessThan(120);
});

const visit = (page, ids) => page.addInitScript((v) => localStorage.setItem('uptime.visited', JSON.stringify(v)), ids);
const PLACES = ['home', 'two-regions', 'offline', 'gateway', 'licenses', 'discovery', 'backend', 'shipyard', 'skills', 'life', 'ai', 'contact'];

test('skills: opening a place unlocks its real skills and upgrades the ship', async ({ page }) => {
  await openGame(page, 'sea');
  const speed = () => page.evaluate(() => window.__uptime.growth.speed());
  expect(await speed()).toBe(1);
  await page.evaluate(landOn, 'two-regions');
  await page.locator('#ashore-skip').click();
  await expect(page.locator('.gain.new .chips li')).toHaveText(['AWS', 'Terraform', 'Serverless']);
  expect(await speed()).toBeGreaterThan(1);
  await page.locator('.gain button').click();
  await expect(page.locator('#growth')).toBeVisible();
  await expect(page.locator('#growth-list > .got')).toHaveCount(1);
  await expect(page.locator('#growth-list > .got .growth-learned')).toContainText('Plan the move before the first copy');
  await page.keyboard.press('Escape');
  await expect(page.locator('#growth')).toBeHidden();
  await expect(page.locator('#panel')).toBeVisible();   // Escape closes the map only
});

test('skills: the map opens with K, sails to a locked place, and every skill is on the plain page', async ({ page }) => {
  await openGame(page, 'sea');
  await page.keyboard.press('k');
  await expect(page.locator('#growth-list > li')).toHaveCount(12);
  await expect(page.locator('#growth-card .links')).toHaveCount(0);
  await page.locator('#growth-list button', { hasText: 'Lighthouse Rock' }).click();
  await expect(page.locator('#growth')).toBeHidden();
  expect(await page.evaluate(() => window.__uptime.auto().isle)).toBe('gateway');
  const missing = await page.evaluate(() => {
    const u = window.__uptime.growth.skills, text = document.getElementById('log').textContent;
    return Object.keys(u).filter((id) => !['shipyard', 'contact'].includes(id)).flatMap((id) => (u[id].length ? u[id] : ['nothing at ' + id])).filter((s) => !text.includes(s));
  });
  expect(missing).toEqual([]);
});

test('skills: opening everything earns the captain card', async ({ page }) => {
  await visit(page, PLACES);
  await openGame(page, 'sea');
  await page.locator('#open-growth').click();
  await expect(page.locator('#growth-card.got')).toContainText('Full-stack captain');
  await expect(page.locator('#growth-card a')).toHaveCount(2);
  expect(await page.evaluate(() => document.getElementById('growth').scrollWidth <= document.getElementById('growth').clientWidth)).toBe(true);
});

test('gym: a finished exercise builds strength, a skipped one does not', async ({ page }) => {
  await openGame(page, 'gym');
  const arrive = (id) => page.evaluate((id) => { const u = window.__uptime; u.sailTo(id); for (let i = 0; i < 4000 && u.mode() !== 'arrive'; i++) u.step(1, 1 / 60); }, id);
  const strength = () => page.evaluate(() => Math.round(window.__uptime.growth.strength() * 12));
  await arrive('home');
  await page.locator('#arrive-go').click();
  await expect(page.locator('.gain')).toContainText('Finish the exercise');
  expect(await strength()).toBe(0);
  await page.locator('#panel-close').click();
  await arrive('two-regions');
  await page.evaluate(() => { const u = window.__uptime; for (let i = 0; i < 1200 && u.mode() !== 'panel'; i++) u.step(1, 1 / 60); });
  await expect(page.locator('.gain')).toContainText('1 of 12');
  expect(await strength()).toBe(1);
  await page.goto('/index.html?mode=sea&intro=0&debug=1');
  await page.waitForFunction(() => window.__uptime);
  expect(await strength()).toBe(1);   // kept for the next visit, and carried to the sea
});

test('strength makes digging quicker', async ({ page }) => {
  const dig = () => page.evaluate(() => { const u = window.__uptime; u.shore.act(); let n = 0; for (let i = 0; i < 900 && u.mode() !== 'panel'; i++) { u.step(1, 1 / 60); if (u.shore.phase() === 'dig') n++; } return n; });
  await openGame(page, 'sea');
  await page.evaluate(landOn, 'home');
  const weak = await dig();
  await page.evaluate((ids) => { localStorage.setItem('uptime.visited', '[]'); localStorage.setItem('uptime.trained', JSON.stringify(ids)); }, PLACES);
  await openGame(page, 'sea');
  await page.evaluate(landOn, 'home');
  const strong = await dig();
  expect(strong).toBeGreaterThan(20);
  expect(strong).toBeLessThan(weak * 0.75);
});

test('crew names saved by an earlier visit still work', async ({ page }) => {
  await openGame(page, 'sea', '&crew=mira');
  await expect(page.locator('input[name="crew"]:checked')).toHaveValue('boa');
  await expect(page.locator('input[name="crew"]')).toHaveCount(2);
});

test('gym: jump leaves the ground and lands again', async ({ page }) => {
  await openGame(page, 'gym');
  await page.keyboard.press('Space');
  const jump = await page.evaluate(() => {
    const u = window.__uptime; let top = 0;
    for (let i = 0; i < 90; i++) { u.step(1, 1 / 60); top = Math.max(top, u.ship.z || 0); }
    return { top, end: u.ship.z || 0 };
  });
  expect(jump.top).toBeGreaterThan(30);
  expect(jump.end).toBe(0);
});

test('a malformed link still starts the game', async ({ page }) => {
  await page.goto('/index.html?mode=constructor&intro=0&debug=1#%');
  await page.waitForFunction(() => window.__uptime && window.__uptime.mode() === 'sail');
});

test('plain page shows the work without the game', async ({ page }) => {
  await page.goto('/index.html?mode=page');
  await expect(page.locator('#game')).toBeHidden();
  await expect(page.locator('#log section.work')).toHaveCount(6);
});

test('plain page does not download the game, and its copy button still works', async ({ page }) => {
  const scripts = [];
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname); });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.copied = t; return Promise.resolve(); } } }));
  await page.goto('/index.html?mode=page');
  await page.locator('#contact .copy').click();
  await expect(page.locator('#contact .copy')).toHaveText('Copied');
  expect(await page.evaluate(() => window.copied)).toContain('@');
  expect(scripts).toEqual(['/assets/page.js']);
});

test('plain page: the contents list follows the reading', async ({ page }) => {
  await page.goto('/index.html?mode=page');
  const now = page.locator('#course [aria-current]');
  await expect(now).toHaveAttribute('href', '#home');
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('ai').scrollIntoView(); });
  await expect(now).toHaveAttribute('href', '#ai');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(now).toHaveAttribute('href', '#contact');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('memes: the picker, the plain page and ?mode=meme all lead there', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#gate [data-mode="meme"]').click();
  await expect(page).toHaveURL(/meme\.html$/);
  await page.goto('/index.html?mode=meme');
  await expect(page).toHaveURL(/meme\.html$/);
  await page.getByRole('link', { name: 'Serious version' }).click();
  await page.getByRole('link', { name: 'See the meme version' }).click();
  await expect(page.locator('#home-h')).toBeVisible();
});

test('memes: every piece of work on the plain page has one, with a translation', async ({ page }) => {
  await page.goto('/index.html?mode=page');
  const work = await page.locator('#log section.work').evaluateAll((l) => l.map((s) => s.id));
  await page.goto('/meme.html');
  for (const id of work) {
    await expect(page.locator(`#${id} .pic`)).toBeVisible();
    await page.locator(`#${id} summary`).click();
    await expect(page.locator(`#${id} details p`)).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('memes: the sunglasses land and a full line is a bingo', async ({ page }) => {
  await page.goto('/meme.html');
  await expect(page.locator('.shades')).toHaveClass(/wait/);
  await page.locator('#licenses .pic').evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(page.locator('.shades')).not.toHaveClass(/wait/);
  await page.getByRole('button', { name: /^Hiking/ }).click();
  await expect(page.locator('#bingo-say')).toHaveText('1 in common. Keep going.');
  await page.getByRole('button', { name: /^Guitar/ }).click();
  await expect(page.locator('#bingo-say')).toHaveText('Bingo! We would get along.');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the plain page still reads', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('#home-h')).toBeVisible();
  });
});

for (const path of ['/index.html?mode=page', '/meme.html']) test(`every local link, file and in-page anchor exists: ${path}`, async ({ page, request }) => {
  await page.goto(path);
  const { files, anchors } = await page.evaluate(() => {
    const files = new Set(), anchors = [];
    document.querySelectorAll('[href], [src]').forEach((n) => {
      const raw = n.getAttribute('href') || n.getAttribute('src');
      if (raw.startsWith('#')) { if (!document.getElementById(raw.slice(1))) anchors.push(raw); return; }
      const url = new URL(raw, location.href);
      if (url.origin === location.origin) files.add(url.pathname);
    });
    const card = new URL(document.querySelector('meta[property="og:image"]').content);
    files.add(card.pathname);
    return { files: [...files], anchors };
  });
  expect(anchors).toEqual([]);
  for (const f of files) expect((await request.get(f)).status(), f).toBe(200);
});
