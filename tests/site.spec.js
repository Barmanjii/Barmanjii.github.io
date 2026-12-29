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

test('first visit offers the three modes', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#gate')).toBeVisible();
  await expect(page.locator('#gate [data-mode]')).toHaveCount(3);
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
        while (u.mode() !== 'panel' && n++ < 4000) { u.step(1, 1 / 60); if (u.mode() === 'sail') check(is.id); }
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

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the plain page still reads', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('#home-h')).toBeVisible();
  });
});

test('every local link, file and in-page anchor exists', async ({ page, request }) => {
  await page.goto('/index.html?mode=page');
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
