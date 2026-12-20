// Turns Blender output into shipping assets: KTX2 textures, meshopt geometry, encoded lightmaps and skies.
// Usage: node tools/pack.mjs dhaba cafe props rat sky
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { encodeToKTX2 } from 'ktx2-encoder';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { toneMapSky } from './sky.mjs';

const WORK = '.art/work';
const CACHE = '.art/ktx-cache';
mkdirSync(CACHE, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const imageDecoder = async (buffer) => {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

/** kind: color | normal | data | light. UASTC where block artefacts would show, ETC1S elsewhere. */
async function ktx(bytes, kind, limit) {
  const meta = await sharp(bytes).metadata();
  const fit = (v) => Math.max(4, Math.round((v * Math.min(1, limit / Math.max(meta.width, meta.height))) / 4) * 4);
  const png = await sharp(bytes).resize(fit(meta.width), fit(meta.height), { kernel: 'lanczos3', fit: 'fill' }).png().toBuffer();
  const key = createHash('sha1').update(png).update(`${kind}-v3`).digest('hex');
  const file = `${CACHE}/${key}.ktx2`;
  if (existsSync(file)) return readFileSync(file);
  const uastc = kind === 'normal' || kind === 'light';
  const out = await encodeToKTX2(new Uint8Array(png), {
    isUASTC: uastc,
    generateMipmap: true,
    isPerceptual: kind === 'color',
    isSetKTX2SRGBTransferFunc: kind === 'color',
    isNormalMap: kind === 'normal',
    qualityLevel: kind === 'color' ? 200 : 170,
    compressionLevel: 2,
    needSupercompression: uastc,
    enableDebug: false,
    imageDecoder,
  });
  writeFileSync(file, out);
  return out;
}

const size = (p) => `${(statSync(p).size / 1048576).toFixed(1)} MB`;

async function model(name, out, limits) {
  const doc = await io.read(`${WORK}/${name}.glb`);
  // Printed-label materials look identical until the game paints them, so names must survive.
  await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepAttributes: true, keepLeaves: true }), weld());
  const kinds = new Map();
  for (const m of doc.getRoot().listMaterials()) {
    const slots = [
      [m.getBaseColorTexture(), 'color'], [m.getEmissiveTexture(), 'color'], [m.getNormalTexture(), 'normal'],
      [m.getMetallicRoughnessTexture(), 'data'], [m.getOcclusionTexture(), 'data'],
    ];
    for (const [t, k] of slots) if (t) kinds.set(t, k);
  }
  let n = 0;
  for (const [t, kind] of kinds) {
    const rule = limits.rules.find(([re]) => re.test(t.getName() || t.getURI()));
    const limit = rule?.[1] ?? (kind === 'data' ? limits.data : limits.max);
    t.setImage(new Uint8Array(await ktx(t.getImage(), kind, limit))).setMimeType('image/ktx2');
    n += 1;
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 13, quantizeNormal: 10, quantizeColor: 12 }));
  mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
  await io.write(out, doc);
  console.log(out, size(out), `${n} textures`);
}

const limits = (max, data, ...rules) => ({ max, data, rules });

for (const job of process.argv.slice(2)) {
  if (job === 'dhaba' || job === 'cafe') {
    await model(job, `public/${job}/venue.glb`, limits(1024, 512, [/tin\d|pay|clock/i, 512]));
    const out = `public/${job}/light.ktx2`;
    writeFileSync(out, await ktx(readFileSync(`${WORK}/${job}-lightmap.png`), 'light', 4096));
    console.log(out, size(out));
  } else if (job === 'props') {
    await model('props', 'public/shared/props.glb', limits(512, 512, [/rough_linen|wooden_cutting|metal_trash|test|notes|curd/i, 1024]));
  } else if (job === 'rat') {
    await model('rat', 'public/shared/rat.glb', limits(1024, 512));
  } else if (job === 'sky') {
    await toneMapSky();
  } else {
    throw new Error(`Unknown job ${job}`);
  }
}
