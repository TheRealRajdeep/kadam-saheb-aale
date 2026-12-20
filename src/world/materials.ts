import * as THREE from 'three';

/** Must match RANGE in tools/art/bake.py. Light is stored as sqrt(value / RANGE). */
const BAKE_RANGE = 8;

export type BakeSource = { kind: 'map'; texture: THREE.Texture } | { kind: 'vertex' };

const DECODE = /* glsl */ `
#if defined( RE_IndirectDiffuse )
	#ifdef BAKED_MAP
		vec3 bakedLight = texture2D( bakedMap, vBakedUv ).rgb;
	#else
		vec3 bakedLight = vBaked;
	#endif
	bakedLight *= bakedLight * ${BAKE_RANGE.toFixed(1)};
	irradiance += bakedLight * PI;
	#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
		// Reflections fade where the bake says little light arrives, so metal under a shelf stays dark.
		float bakedOcclusion = clamp( dot( bakedLight, vec3( 0.2126, 0.7152, 0.0722 ) ) * 3.2 + 0.05, 0.0, 1.0 );
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * bakedOcclusion;
	#endif
#endif
`;

/** Standard material whose diffuse light comes from the offline bake instead of the environment map. */
export function bakedMaterial(source: THREE.MeshStandardMaterial, bake: BakeSource, probe: THREE.Texture | null): THREE.MeshStandardMaterial {
  const m = source.clone();
  m.vertexColors = false;
  m.envMap = probe;
  const map = bake.kind === 'map';
  m.onBeforeCompile = (shader) => {
    if (map) shader.uniforms.bakedMap = { value: bake.texture };
    const decl = map
      ? { v: 'attribute vec2 uv1;\nvarying vec2 vBakedUv;', s: 'vBakedUv = uv1;', f: '#define BAKED_MAP\nuniform sampler2D bakedMap;\nvarying vec2 vBakedUv;' }
      : { v: 'attribute vec3 aBaked;\nvarying vec3 vBaked;', s: 'vBaked = aBaked;', f: 'varying vec3 vBaked;' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${decl.v}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${decl.s}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${decl.f}`)
      .replace('#include <lights_fragment_maps>', DECODE);
  };
  m.customProgramCacheKey = () => (map ? 'baked-map' : 'baked-vertex');
  return m;
}

/** Lamps and tubes: unlit, brighter than white so they register in reflections. */
export function glowMaterial(source: THREE.MeshStandardMaterial): THREE.MeshBasicMaterial {
  const strength = Math.min(14, Math.max(2.5, source.emissiveIntensity * Math.max(source.emissive.r, source.emissive.g, source.emissive.b)));
  const hue = source.emissive.getHex() ? source.emissive.clone() : source.color.clone();
  hue.multiplyScalar(strength / Math.max(hue.r, hue.g, hue.b, 0.001));
  return new THREE.MeshBasicMaterial({ color: hue, name: source.name });
}

export function glassMaterial(source: THREE.MeshStandardMaterial, probe: THREE.Texture | null): THREE.MeshStandardMaterial {
  const m = source.clone();
  m.envMap = probe;
  m.transparent = true;
  m.depthWrite = false;
  m.vertexColors = false;
  const water = source.name.startsWith('Water');
  m.roughness = water ? 0.04 : Math.max(0.05, source.roughness * 0.5);
  m.opacity = water ? Math.max(0.55, source.opacity) : Math.min(0.22, source.opacity);
  m.envMapIntensity = water ? 1 : 1.5;
  return m;
}

/** Probes sit in open air and miss light bounced up from the counter right below a prop. */
const PROP_LIGHT = 1.65;

const TRANSPARENT = new Set(['Clear plastic', 'Fly wing', 'Glass', 'Water', 'Droplet', 'Cleaner drop']);

/** Evidence and tools: lit entirely by a light probe captured at their own anchor. */
export function propMaterial(source: THREE.Material, probe: THREE.Texture): THREE.Material {
  const std = source as THREE.MeshStandardMaterial;
  if (std.name === 'Contact shadow') {
    return new THREE.MeshBasicMaterial({
      name: std.name, map: std.map, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
  }
  const m = std.clone();
  m.envMap = probe;
  m.envMapIntensity = PROP_LIGHT;
  m.vertexColors = false;
  if (TRANSPARENT.has(std.name)) {
    m.transparent = true;
    m.depthWrite = false;
    m.roughness = Math.min(m.roughness, 0.12);
    if (std.name === 'Clear plastic' || std.name === 'Glass') m.opacity = 0.16;
    m.envMapIntensity = 1.8;
  } else if (std.transparent) {
    // Painted decals: stains, spills and leaks.
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -3;
    m.polygonOffsetUnits = -3;
  }
  return m;
}
