// Every authored evidence position, in both states, must be reachable and readable. node tests/acceptance/sweep.mjs [dhaba|cafe|all] [station key]
import { mkdirSync } from 'node:fs';
import { face, open } from './browser.mjs';
mkdirSync('.art/shots/sweep', { recursive: true });
const { browser, page, problems } = await open();
let bad = 0;
let total = 0;
try {
  await page.click('[data-act=guided]');
  await page.waitForSelector('[data-act=walk-in]:not([disabled])', { timeout: 180000 });
  await page.evaluate(() => { document.querySelector('#ui').style.display = 'none'; });
  for (const venue of process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : ['dhaba', 'cafe']) {
    for (const [pick, state] of [[0, 'violation'], [1, 'violation'], [1, 'clear']]) {
      const keys = await page.evaluate(async ([venue, pick, state]) => {
        const { world } = window.__game;
        const anchors = (await import('/src/venues/index.ts')).LAYOUTS[venue].anchors;
        const byKey = Map.groupBy(anchors, (a) => a.key);
        const stations = [...byKey].map(([key, list]) => ({ key, anchorId: (list[pick] ?? list[0]).id, state }));
        await world.load({ venue, stations, offerEligible: false }, () => {});
        return stations;
      }, [venue, pick, state]);
      for (const { key, anchorId } of keys) {
        if (process.argv[3] && key !== process.argv[3]) continue;
        total += 1;
        if (key === 'storage') await page.evaluate(() => { const s = window.__game.world.debug.stations.find((q) => q.key === 'storage'); if (!s.doorOpen) s.toggleDoor(); });
        const r = await face(page, key, { crouch: key === 'pest' });
        if (!r.ok) { bad += 1; console.log('UNREACHABLE', anchorId, state); }
        await page.evaluate(([key]) => {
          const { world } = window.__game;
          world.debug.setTorch(key === 'pest');
          world.focus = key === 'pest' ? null : { station: world.stations.find((q) => q.key === key), t: 1, leaving: false, swayX: 0, swayY: 0 };
        }, [key]);
        await page.waitForTimeout(key === 'storage' ? 700 : 220);
        await page.screenshot({ path: `.art/shots/sweep/${anchorId}-${state}.png` });
        await page.evaluate(() => { window.__game.world.focus = null; window.__game.world.debug.setTorch(false); });
      }
    }
  }
} catch (e) { bad += 1; console.log('ERROR', e.message.slice(0, 300)); } finally {
  console.log(`${total - bad}/${total} positions reachable`);
  console.log([...new Set(problems)].slice(0, 8).join('\n') || 'no console problems');
  await browser.close();
}
