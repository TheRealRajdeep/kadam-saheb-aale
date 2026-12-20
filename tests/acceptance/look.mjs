// First visual pass: node tests/acceptance/look.mjs dhaba|cafe
import { mkdirSync } from 'node:fs';
import { enter, face, open } from './browser.mjs';
const venue = process.argv[2] ?? 'dhaba';
const out = '.art/shots';
mkdirSync(out, { recursive: true });
const { browser, page, problems } = await open();
try {
  console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  await page.screenshot({ path: `${out}/title.png` });
  if (venue === 'cafe') {
    await enter(page);
    await page.evaluate(() => { window.__game.dispatch({ type: 'finish-early' }); window.__game.dispatch({ type: 'submit' }); });
    await page.click('[data-act=next]:not([disabled])');
    await enter(page, null);
  } else await enter(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${venue}-entry.png` });
  console.log(JSON.stringify(await page.evaluate(() => window.__game.world.stats)));
  for (const key of await page.evaluate(() => window.__game.world.debug.stations.map((s) => s.key))) {
    const pest = key === 'pest';
    if (pest) await page.evaluate(() => window.__game.world.debug.setTorch(true));
    const r = await face(page, key, { crouch: pest });
    console.log(key, JSON.stringify(r));
    if (key === 'storage') { await page.keyboard.press('e'); await page.waitForTimeout(1000); await face(page, key); }
    if (!pest) { await page.keyboard.press('e'); await page.waitForTimeout(700); }
    await page.screenshot({ path: `${out}/${venue}-${key}.png` });
    if (pest) await page.evaluate(() => { window.__game.world.debug.setTorch(false); window.__game.world.input.keys.delete('KeyC'); });
    else { await page.waitForTimeout(500); await page.keyboard.press('e'); await page.waitForTimeout(450); }
  }
} finally {
  console.log([...new Set(problems)].slice(0, 14).join('\n') || 'no console problems');
  await browser.close();
}
