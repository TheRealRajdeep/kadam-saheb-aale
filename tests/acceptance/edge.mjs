// Behaviour around the edges: unlit checks, early release, pausing, the bribe, timeout and late clicks.
import { enter, face, open } from './browser.mjs';
const { browser, page, problems } = await open(process.argv[2] ? { url: process.argv[2] } : {});
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const live = () => page.evaluate(() => { const l = window.__game.session.live(performance.now()); return { ...l, keys: l.evidence.map((e) => e.key) }; });
const shift = (ms) => page.evaluate((ms) => { window.__game.session.deadline -= ms; }, ms);
try {
  await enter(page);
  await face(page, 'pest', { crouch: true });
  await page.waitForTimeout(120);
  check('dark gap asks for the torch', (await page.locator('.prompt').innerText()).includes('Illuminate the gap'));
  await page.keyboard.press('e');
  await page.waitForTimeout(1200);
  check('unlit check records nothing', !(await live()).keys.length);
  await page.keyboard.press('t');
  await page.keyboard.press('e');
  await page.waitForTimeout(400);
  await page.keyboard.press('t');
  await page.waitForTimeout(900);
  check('losing the light cancels the check', !(await live()).keys.length);
  await page.keyboard.press('t');
  await page.keyboard.press('e');
  await page.waitForTimeout(1300);
  check('lit check records', (await live()).keys.includes('pest'));
  await page.keyboard.press('t');
  await page.evaluate(() => window.__game.world.input.keys.delete('KeyC'));

  await face(page, 'water');
  await page.keyboard.press('e');
  await page.waitForTimeout(450);
  await page.mouse.move(683, 384);
  await page.mouse.down();
  await page.waitForTimeout(3900);
  await page.mouse.up();
  await page.waitForTimeout(1500);
  check('release at four seconds leaves no evidence', !(await live()).keys.includes('water'));
  await page.keyboard.press('e');

  const before = (await live()).remainingMs;
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(1500);
  const paused = await live();
  check('losing focus pauses and freezes the clock', paused.paused && before - paused.remainingMs < 400, `${Math.round(before - paused.remainingMs)} ms`);
  await page.click('.veil .primary');
  await page.waitForTimeout(200);
  check('resume carries on', !(await live()).paused);

  await page.evaluate(() => { window.__game.dispatch({ type: 'finish-early' }); window.__game.dispatch({ type: 'submit' }); });
  await page.click('[data-act=next]:not([disabled])');
  await enter(page, null);
  // Record everything through the rules, then take the money through the interface.
  await page.evaluate(async () => {
    const { session } = window.__game;
    for (const s of session.venueCase.stations) {
      const t = performance.now();
      session.dispatch({ type: 'begin-check', key: s.key }, t);
      session.deadline += 5000;
      session.check.dueAt = t;
      session.tick(t);
    }
    window.__game.dispatch({ type: 'finish-early' });
  });
  await page.waitForSelector('.offer');
  for (const k of ['paneer', 'storage', 'date']) await page.click(`.row[data-key=${k}]`);
  await page.click('[data-act=accept]');
  await page.waitForTimeout(150);
  const bribed = await live();
  check('bribe: 2,000 cash, 75 integrity, 35% risk', bribed.cash === 2000 && bribed.integrity === 75 && bribed.auditRisk === 0.35);
  check('suppressed row is locked and unticked', await page.locator('.row[data-key=paneer]').isDisabled() && !bribed.selected.includes('paneer'));
  await page.screenshot({ path: '.art/shots/bribed.png' });
  await shift(60_000);
  await page.waitForFunction(() => window.__game.world.live.phase === 'review');
  const r = await page.evaluate(() => { const v = window.__game.session.venueReviews; return { n: v.length, ...v.at(-1) }; });
  check('timeout files once: 9/10, 7,000', r.n === 2 && r.correct === 9 && r.fine === 7000, `${r.correct}/${r.total} ${r.fine}`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.art/shots/review-bribe.png' });
  await page.click('[data-act=next]:not([disabled])');
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.art/shots/audit-bribe.png' });
  const a = await page.evaluate(() => window.__game.session.auditResult);
  check('audit resolves to a matching ending', a.risk === 0.35 && (a.caught ? a.ending === 'dismissed' && a.cashRetained === 0 : a.ending === 'kept-cash'), a.ending);
  await page.click('[data-act=home]');
  await page.click('[data-act=new]');
  const fresh = await live();
  check('New Shift starts clean with its own seed', fresh.phase === 'briefing' && fresh.cash === 0 && fresh.seed.length === 6, fresh.seed);
} catch (e) { check('run finished', false, e.message.slice(0, 300)); } finally {
  console.log([...new Set(problems)].slice(0, 8).join('\n') || 'no console problems');
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
}
