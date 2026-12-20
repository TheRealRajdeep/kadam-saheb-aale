// Frame timing on a fixed route. node tests/acceptance/perf.mjs [url] [seconds per view]
import { enter, open } from './browser.mjs';
const { browser, page } = await open({ url: process.argv[2] || 'http://localhost:5173/', headless: false });
const per = Number(process.argv[3] ?? 4);
const VIEWS = {
  dhaba: [['entry', 0.3, 3.4, 0, 0], ['service', 0.9, 0.6, 0.4, -0.1], ['kitchen', -2.3, -3.2, -0.5, -0.1], ['torch', -1.9, -4.5, 1.5, -0.7, true], ['look out', -0.5, -1.4, Math.PI, 0]],
  cafe: [['entry', 0, 3.4, 0, 0], ['counter', 2.2, -0.6, 0.6, -0.1], ['prep', 2.4, -3.2, 0.5, -0.15], ['torch', 0.1, -4.1, 1.57, -0.6, true], ['look out', 2.3, -1.6, 2.8, 0]],
};
async function measure(venue) {
  console.log(venue, JSON.stringify(await page.evaluate(() => { const c = window.__game.world.canvas; return { buffer: `${c.width}x${c.height}` }; })));
  for (const [name, x, z, yaw, pitch, torch] of VIEWS[venue]) {
    const r = await page.evaluate(async ([x, z, yaw, pitch, torch, per]) => {
      const { world } = window.__game;
      const p = world.debug.player;
      world.debug.setTorch(!!torch);
      const times = [];
      await new Promise((done) => {
        let last = performance.now();
        const t0 = last;
        const step = (now) => {
          p.x = x + Math.sin(now / 900) * 0.15; p.z = z; p.yaw = yaw + Math.sin(now / 700) * 0.35; p.pitch = pitch;
          if (now - t0 > 700) times.push(now - last);
          last = now;
          if (now - t0 < per * 1000) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      times.sort((a, b) => a - b);
      return { fps: +(1000 / times[times.length >> 1]).toFixed(1), p95: +times[Math.floor(times.length * 0.95)].toFixed(1), stalls: times.filter((t) => t > 50).length, calls: world.stats.calls, tris: world.stats.triangles };
    }, [x, z, yaw, pitch, torch, per]);
    console.log(`  ${name.padEnd(9)} median ${r.fps} fps, p95 ${r.p95} ms, stalls>50ms ${r.stalls}, calls ${r.calls}, tris ${r.tris}`);
  }
}
try {
  await enter(page);
  await measure('dhaba');
  await page.evaluate(() => { window.__game.dispatch({ type: 'finish-early' }); window.__game.dispatch({ type: 'submit' }); });
  await page.click('[data-act=next]:not([disabled])');
  await enter(page, null);
  await measure('cafe');
} finally { await browser.close(); }
