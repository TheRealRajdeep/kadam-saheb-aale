// Bakes each venue's outdoor HDRI into a softly defocused LDR panorama.
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';

/** Radiance RGBE with new-style run-length scanlines. */
function readHDR(file) {
  const b = readFileSync(file);
  let p = b.indexOf('\n\n') + 2;
  const e = b.indexOf('\n', p);
  const [, hText, , wText] = b.toString('ascii', p, e).split(' ');
  const w = Number(wText);
  const h = Number(hText);
  p = e + 1;
  const out = new Float32Array(w * h * 3);
  const line = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    p += 4;
    for (let c = 0; c < 4; c++) {
      for (let x = 0; x < w;) {
        let n = b[p++];
        if (n > 128) {
          n -= 128;
          line.fill(b[p++], c * w + x, c * w + x + n);
        } else {
          line.set(b.subarray(p, p + n), c * w + x);
          p += n;
        }
        x += n;
      }
    }
    for (let x = 0; x < w; x++) {
      const f = 2 ** (line[3 * w + x] - 136);
      for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = line[c * w + x] * f;
    }
  }
  return { w, h, out };
}

const VENUES = {
  // Dusk: lower the exposure and push the shadows blue so the lit shop reads as evening.
  dhaba: { src: 'small_rural_road_02', exposure: 0.34, tint: [0.8, 0.86, 1.16], blur: 1.1 },
  cafe: { src: 'palermo_sidewalk', exposure: 0.95, tint: [0.98, 1.0, 1.05], blur: 1.3 },
};

export async function toneMapSky() {
  for (const [venue, v] of Object.entries(VENUES)) {
    const { w, h, out } = readHDR(`.art/ph_hdri/${v.src}.hdr`);
    const px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < out.length; i++) {
      const x = Math.max(0, out[i] * v.exposure * v.tint[i % 3]);
      const t = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
      px[i] = 255 * Math.min(1, t) ** (1 / 2.2) + 0.5;
    }
    mkdirSync(`public/${venue}`, { recursive: true });
    const file = `public/${venue}/sky.jpg`;
    await sharp(px, { raw: { width: w, height: h, channels: 3 } }).blur(v.blur).jpeg({ quality: 84, mozjpeg: true }).toFile(file);
    console.log(file, `${w}x${h}`, `${(statSync(file).size / 1048576).toFixed(1)} MB`);
  }
}
