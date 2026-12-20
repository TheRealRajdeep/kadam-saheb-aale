// Plays the full Guided Shift through the interface. node tests/acceptance/guided.mjs [url]
import { mkdirSync } from 'node:fs';
import { enter, face, open } from './browser.mjs';

const out = '.art/shots';
mkdirSync(out, { recursive: true });
const { browser, page, problems } = await open(process.argv[2] ? { url: process.argv[2] } : {});
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const live = () => page.evaluate(() => { const { session } = window.__game; const l = session.live(performance.now()); return { ...l, keys: l.evidence.map((e) => e.key) }; });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });

async function inspect(venue) {
  const keys = await page.evaluate(() => window.__game.world.debug.stations.map((s) => s.key));
  for (const key of keys) {
    const pest = key === 'pest';
    if (pest) await page.keyboard.press('t');
    let r = await face(page, key, { crouch: pest });
    if (!r.ok) { check(`${venue} ${key} reachable`, false, JSON.stringify(r)); continue; }
    if (key === 'storage') {
      await page.keyboard.press('e');
      await page.waitForTimeout(700);
      r = await face(page, key);
    }
    await page.keyboard.press('e');
    if (key === 'water' || key === 'paneer') {
      await page.waitForTimeout(450);
      await page.mouse.move(683, 384);
      await page.mouse.down();
      await page.waitForTimeout(2600);
      await shot(`${venue}-${key}-mid`);
      await page.waitForFunction((k) => window.__game.session.isRecorded(k), key, { timeout: 8000 }).catch(() => {});
      await page.mouse.up();
      await page.waitForTimeout(700);
    } else {
      await page.waitForFunction((k) => window.__game.session.isRecorded(k), key, { timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(250);
    }
    await shot(`${venue}-${key}`);
    if (!pest) { await page.keyboard.press('e'); await page.waitForTimeout(420); } else {
      await page.keyboard.press('t');
      await page.evaluate(() => window.__game.world.input.keys.delete('KeyC'));
    }
  }
  const l = await live();
  check(`${venue} every station recorded`, l.keys.length === keys.length, `${l.keys.length}/${keys.length}, ${Math.round(l.remainingMs / 1000)} s left`);
}

async function finish() {
  await page.keyboard.down('f');
  await page.waitForFunction(() => window.__game.world.live.phase === 'report', null, { timeout: 5000 });
  await page.keyboard.up('f');
}
const cite = async (...keys) => { for (const k of keys) await page.click(`.row[data-key=${k}]`); };
const review = () => page.evaluate(() => { const r = window.__game.session.venueReviews.at(-1); return { correct: r.correct, total: r.total, fine: r.fine, response: r.response }; });

try {
  await enter(page);
  await page.waitForTimeout(400);
  await shot('dhaba-entry');
  console.log('dhaba', JSON.stringify(await page.evaluate(() => window.__game.world.stats)));
  await inspect('dhaba');
  await finish();
  check('guided dhaba makes no offer', (await page.locator('.offer').count()) === 0);
  await cite('pest', 'hands', 'water');
  await shot('report-dhaba');
  await page.click('[data-act=submit]');
  let r = await review();
  check('dhaba 8/8, 11,000, follow-up', r.correct === 8 && r.fine === 11000 && r.response.endsWith('follow-up'), JSON.stringify(r));
  await page.waitForTimeout(800);
  await shot('review-dhaba');
  await page.click('[data-act=next]:not([disabled])');

  await page.waitForSelector('[data-act=walk-in]:not([disabled])', { timeout: 180000 });
  await shot('assignment');
  await page.click('[data-act=walk-in]');
  await page.waitForTimeout(900);
  await shot('talk-cafe');
  await page.keyboard.press('Space');
  await page.click('[data-act=stamp]');
  await page.waitForTimeout(350);
  await shot('licence');
  await page.click('[data-act=start]');
  await page.waitForFunction(() => window.__game.world.live?.phase === 'inspect');
  await page.waitForTimeout(400);
  await shot('cafe-entry');
  console.log('cafe', JSON.stringify(await page.evaluate(() => window.__game.world.stats)));
  await inspect('cafe');
  await finish();
  const offer = await page.locator('.offer blockquote').innerText().catch(() => 'none');
  check('café offer targets the paneer', offer.includes('paneer') && offer.includes('2,000'), offer);
  await cite('paneer', 'storage', 'date');
  await page.waitForTimeout(400);
  await shot('report-cafe');
  await page.click('[data-act=refuse]');
  await page.click('[data-act=submit]');
  r = await review();
  check('café 10/10, 12,000, follow-up', r.correct === 10 && r.fine === 12000 && r.response.endsWith('follow-up'), JSON.stringify(r));
  await page.waitForTimeout(800);
  await shot('review-cafe');
  await page.click('[data-act=next]:not([disabled])');
  await page.waitForTimeout(400);
  const a = await page.evaluate(() => window.__game.session.auditResult);
  check('honest shift ends in a clean record', a.ending === 'clean-record' && a.percent === 100, JSON.stringify({ ending: a.ending, percent: a.percent }));
  await shot('audit');
} catch (e) {
  check('run finished', false, e.message.slice(0, 300));
  await shot('failure');
} finally {
  console.log([...new Set(problems)].slice(0, 12).join('\n') || 'no console problems');
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
}
