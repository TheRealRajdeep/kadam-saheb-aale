// Main menu: keyboard, mouse, the How to play page, and layout at common window sizes.
import { mkdirSync } from 'node:fs';
import { open } from './browser.mjs';
mkdirSync('.art/shots', { recursive: true });
const { browser, page, problems } = await open(process.argv[2] ? { url: process.argv[2] } : {});
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const settled = () => page.waitForFunction(() => ['.sign', '.menu'].every((s) => getComputedStyle(document.querySelector(s)).opacity === '1'), null, { timeout: 6000 });
const on = () => page.evaluate(() => document.querySelector('.menu .on').textContent);
try {
  await settled();
  await page.waitForFunction(() => document.querySelector('.stage img').complete);
  await page.screenshot({ path: '.art/shots/menu.png' });
  check('Guided Shift is selected first', (await on()) === 'Guided Shift');
  await page.keyboard.press('ArrowDown');
  check('arrow keys move the selection', (await on()) === 'New Shift');
  await page.hover('[data-act=howto]');
  check('the mouse moves the same selection', (await on()) === 'How to play');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.art/shots/menu-help.png' });
  check('How to play opens', await page.locator('.guide').isVisible());
  await page.keyboard.press('Escape');
  const seen = await page.evaluate(() => [getComputedStyle(document.querySelector('.menu')).opacity, document.querySelector('.guide').hidden]);
  check('Escape returns to a visible menu at once', seen[0] === '1' && seen[1], seen.join());
  for (const [w, h] of [[1920, 1080], [1366, 768], [1440, 900], [1280, 720], [1024, 768], [2560, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await settled();
    const r = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const sign = box('.sign'); const menu = box('.menu');
      return { gap: Math.round(menu.top - sign.bottom), inside: sign.top >= 0 && sign.left >= 0 && menu.bottom <= innerHeight && sign.right <= innerWidth };
    });
    check(`${w}x${h}: on screen, sign clear of the menu`, r.inside && r.gap >= 8, `${r.gap}px gap`);
    await page.screenshot({ path: `.art/shots/menu-${w}.png` });
  }
} catch (e) { check('run finished', false, e.message.slice(0, 300)); } finally {
  console.log([...new Set(problems)].slice(0, 8).join('\n') || 'no console problems');
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
}
