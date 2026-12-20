// Real mouse capture and a real walk: entrance → behind the counter → kitchen, on the keyboard, with collision. Opens a window.
import { open } from './browser.mjs';
const { browser, page, problems } = await open({ url: process.argv[2] || 'http://localhost:5173/', headless: false });
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const locked = () => page.evaluate(() => document.pointerLockElement?.id === 'view');
const ROUTES = {
  dhaba: [[0.2, 2.4], [-0.3, 0.65], [-2.55, 0.5], [-2.5, -1.6], [-2.47, -3.4], [-1.2, -4.4], [-2.47, -3.2], [-2.5, -1.35], [1.1, -1.35], [1.1, 0.5]],
  cafe: [[0, 2.4], [0.2, 0.65], [2.35, 0.55], [2.4, -1.4], [2.42, -3.2], [0.6, -4.3], [2.42, -3.2], [2.3, -1.15], [-0.4, -1.15]],
};
async function begin(mode) {
  if (mode) await page.click(`[data-act=${mode}]`);
  await page.waitForSelector('[data-act=walk-in]:not([disabled])', { timeout: 180000 });
  await page.click('[data-act=walk-in]');
  await page.click('[data-act=skip]');
  await page.click('[data-act=stamp]');
  await page.click('[data-act=start]');
  await page.waitForFunction(() => window.__game.world.live?.phase === 'inspect', null, { timeout: 8000 });
}
async function walk(venue) {
  await page.keyboard.down('w');
  let stuck = null;
  for (const [x, z] of ROUTES[venue]) {
    const ok = await page.evaluate(([x, z]) => new Promise((done) => {
      const p = window.__game.world.debug.player;
      const t0 = performance.now();
      const step = () => {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 0.18) return done(true);
        if (performance.now() - t0 > 7000) return done(false);
        p.yaw = Math.atan2(-(x - p.x), -(z - p.z));
        requestAnimationFrame(step);
      };
      step();
    }), [x, z]);
    if (!ok) { stuck = [x, z, await page.evaluate(() => { const p = window.__game.world.debug.player; return [p.x, p.z].map((v) => +v.toFixed(2)); })]; break; }
  }
  await page.keyboard.up('w');
  check(`${venue}: walk the full route on the keyboard`, !stuck, stuck ? `stuck before ${JSON.stringify(stuck)}` : '');
}
try {
  await page.evaluate(() => { window.__game.world.simulateLock = false; });
  await page.bringToFront();
  await begin('guided');
  check('Start inspection captures the real mouse', await locked());
  const yaw = () => page.evaluate(() => window.__game.world.debug.player.yaw);
  const a = await yaw();
  await page.mouse.move(700, 400);
  await page.mouse.move(820, 400, { steps: 6 });
  await page.waitForTimeout(120);
  check('mouse turns the view', Math.abs((await yaw()) - a) > 0.02, `${a.toFixed(2)} → ${(await yaw()).toFixed(2)}`);
  await walk('dhaba');
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForFunction(() => window.__game.world.live.paused, null, { timeout: 3000 }).catch(() => {});
  check('losing the mouse pauses', await page.evaluate(() => window.__game.world.live.paused));
  await page.waitForTimeout(1400); // Chromium refuses to recapture for about a second after an exit.
  await page.click('.veil .primary');
  await page.waitForFunction(() => !window.__game.world.live.paused, null, { timeout: 4000 }).catch(() => {});
  check('Resume recaptures the mouse', (await locked()) && !(await page.evaluate(() => window.__game.world.live.paused)));
  await page.keyboard.down('f');
  await page.waitForFunction(() => window.__game.world.live.phase === 'report', null, { timeout: 5000 });
  await page.keyboard.up('f');
  await page.waitForTimeout(200);
  check('report frees the mouse without pausing', !(await locked()) && !(await page.evaluate(() => window.__game.world.live.paused)));
  await page.click('[data-act=submit]');
  await page.click('[data-act=next]:not([disabled])');
  await begin(null);
  check('second venue captures the mouse', await locked());
  await walk('cafe');
} catch (e) { check('run finished', false, e.message.slice(0, 300)); } finally {
  console.log([...new Set(problems)].slice(0, 8).join('\n') || 'no console problems');
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
}
