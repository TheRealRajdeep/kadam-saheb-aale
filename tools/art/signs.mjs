// Original fictional signage. Edge shapes the Devanagari correctly; fonts are OFL. Writes .art/work/signs/*.png
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const out = new URL('../../.art/work/signs/', import.meta.url);
mkdirSync(out, { recursive: true });
const face = (name, file) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${readFileSync(new URL(`../../.art/fonts/${file}`, import.meta.url)).toString('base64')})}`;
const css = face('Eczar', 'eczar-Eczar-wght.ttf') + face('Mukta', 'mukta-Mukta-Bold.ttf');

const SIGNS = {
  handwash: [768, 384, '#14564c', '#f3ead2', ['हात धुवा', 128], ['HANDWASH', 88]],
  kitchen: [768, 256, '#7d2a22', '#f5e6c4', ['स्वयंपाकघर', 88], ['KITCHEN', 60]],
  drystore: [768, 384, '#e8dcc0', '#3a2a1c', ['कोरडा साठा', 112], ['DRY STORE', 82]],
  exit: [640, 256, '#1c6b3f', '#f4f2e6', ['बाहेर', 92], ['EXIT', 66]],
  cleaning: [768, 384, '#1f4f86', '#f6f3e8', ['फक्त स्वच्छता साहित्य', 76], ['CLEANING ONLY', 82]],
  purepaneer: [640, 320, '#f1e6c8', '#7d2a22', ['शुद्ध पनीर', 104], ['PURE PANEER', 72]],
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
for (const [name, [w, h, bg, fg, mr, en]] of Object.entries(SIGNS)) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>${css}
    body{margin:0;width:${w}px;height:${h}px;background:${bg};color:${fg};display:grid;place-content:center;text-align:center;position:relative;overflow:hidden}
    i{position:absolute;inset:14px;border:5px solid ${fg};border-radius:10px;opacity:.85}
    .m{font:${mr[1]}px/1.25 Mukta}.e{font:600 ${en[1]}px/1 Eczar;letter-spacing:.03em}
    svg{position:absolute;inset:0;mix-blend-mode:multiply;opacity:.5}</style>
    <i></i><div class="m" lang="mr">${mr[0]}</div><div class="e">${en[0]}</div>
    <svg width="100%" height="100%"><filter id="n"><feTurbulence baseFrequency=".008 .02" numOctaves="5" seed="${name.length}"/>
    <feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 2.2 -.95"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(`${name}.png`, out).pathname.slice(1) });
}
await browser.close();
console.log('signs ok');
