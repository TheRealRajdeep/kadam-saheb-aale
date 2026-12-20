// Cuts dialogue portraits and the title image from the cast references.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
mkdirSync('public/ui', { recursive: true });
const sheet = 'assets/cast/cast-sheet.png';
const cut = (name, left, top, size, out = 384) =>
  sharp(sheet).extract({ left, top, width: size, height: size }).resize(out, out, { kernel: 'lanczos3' }).webp({ quality: 88 }).toFile(`public/ui/${name}.webp`);
await cut('vikram', 24, 10, 470);
await cut('dhaba-owner', 532, 40, 470);
await cut('cafe-owner', 1056, 40, 470);
await sharp('assets/cast/vikram-kadam.png').webp({ quality: 86 }).toFile('public/ui/vikram-full.webp');
// Pixel samples used to match the first-person shirt and skin.
const px = async (x, y) => [...(await sharp('assets/cast/vikram-kadam-turnaround.png').extract({ left: x, top: y, width: 14, height: 14 }).removeAlpha().resize(1, 1).raw().toBuffer())];
console.log('shirt', await px(290, 400), 'cuff', await px(170, 408), 'skin', await px(170, 470), 'skin2', await px(460, 470));
