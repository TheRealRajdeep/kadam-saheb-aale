// Shared helpers: real Edge with the GPU, driving the game through its own input handlers.
import { chromium } from 'playwright-core';

export async function open({ url = 'http://localhost:5173/', headless = true, width = 1366, height = 768, query = 'debug' } = {}) {
  const browser = await chromium.launch({
    channel: 'msedge', headless,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 400)}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${url}?${query}`, { timeout: 90_000 });
  await page.waitForFunction(() => window.__game, null, { timeout: 90_000 });
  await page.evaluate(() => { window.__game.world.simulateLock = true; });
  return { browser, page, problems };
}

/** From the title or a review to a running clock. */
export async function enter(page, mode = 'guided') {
  if (mode) await page.click(`[data-act=${mode}]`);
  await page.waitForSelector('[data-act=walk-in]:not([disabled])', { timeout: 180_000 });
  await page.click('[data-act=walk-in]');
  await page.click('[data-act=skip]');
  await page.click('[data-act=stamp]');
  await page.click('[data-act=start]');
  await page.waitForFunction(() => window.__game.world.live?.phase === 'inspect');
}

/** Stand in front of a station and look at its target, using only positions the player could walk to. */
export async function face(page, key, { crouch = false, distance } = {}) {
  return page.evaluate(async ([key, crouch, distance]) => {
    const { world } = window.__game;
    const { player, stations } = world.debug;
    const s = stations.find((q) => q.key === key);
    const a = s.anchor;
    const w = (l) => [a.position[0] + l[0] * Math.cos(a.yaw) + l[2] * Math.sin(a.yaw), a.position[1] + l[1], a.position[2] - l[0] * Math.sin(a.yaw) + l[2] * Math.cos(a.yaw)];
    const t = w(a.target);
    world.input.keys.delete('KeyC');
    if (crouch) world.input.keys.add('KeyC');
    const eye = crouch ? 0.92 : 1.62;
    const tries = distance ? [distance] : [0.75, 0.9, 1.05, 1.2, 1.35];
    for (const d of tries) {
      for (const side of [0, 0.35, -0.35, 0.7, -0.7]) {
        const p = w([a.target[0] + side, 0, a.target[2] + d]);
        player.x = p[0]; player.z = p[2]; player.eye = eye;
        await new Promise((r) => setTimeout(r, 60));
        const dx = t[0] - player.x; const dy = t[1] - player.eye; const dz = t[2] - player.z;
        player.yaw = Math.atan2(-dx, -dz);
        player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        await new Promise((r) => setTimeout(r, 90));
        const hit = world.debug.look();
        if (hit && hit.station.key === key) return { ok: true, d, side, at: [player.x, player.z].map((v) => +v.toFixed(2)) };
      }
    }
    return { ok: false, key, at: [player.x, player.z] };
  }, [key, crouch, distance]);
}
