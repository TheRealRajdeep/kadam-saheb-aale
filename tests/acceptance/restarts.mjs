// Three full restarts must not accumulate GPU resources or sounds. node tests/acceptance/restarts.mjs [url]
import { enter, open } from './browser.mjs';
const { browser, page, problems } = await open(process.argv[2] ? { url: process.argv[2] } : {});
const rows = [];
try {
  for (let i = 0; i < 4; i++) {
    await enter(page);
    await page.waitForTimeout(500);
    const inside = await page.evaluate(() => ({ ...window.__game.world.stats, loops: window.__game.world.audio.loops.size }));
    await page.evaluate(() => window.__game.dispatch({ type: 'reset' }));
    await page.waitForTimeout(300);
    const idle = await page.evaluate(() => { const s = window.__game.world.stats; return { textures: s.textures, geometries: s.geometries, loops: window.__game.world.audio.loops.size }; });
    rows.push({ inside, idle });
    console.log(i, JSON.stringify({ textures: inside.textures, geometries: inside.geometries, programs: inside.programs, loops: inside.loops }), 'after exit', JSON.stringify(idle));
  }
  const [a, b] = [rows[1], rows[3]];
  const ok = b.inside.textures <= a.inside.textures && b.inside.geometries <= a.inside.geometries && b.inside.loops === a.inside.loops && b.idle.textures <= a.idle.textures && b.idle.loops === 0;
  console.log(ok ? 'PASS' : 'FAIL', 'no growth between restart 1 and restart 3');
} finally { console.log([...new Set(problems)].slice(0, 6).join('\n') || 'no console problems'); await browser.close(); }
