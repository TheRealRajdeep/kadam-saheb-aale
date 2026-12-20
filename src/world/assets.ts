import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { VenueId } from '../contracts';
import { bakedMaterial, glassMaterial, glowMaterial } from './materials';

const url = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export type Progress = (share: number, label: string) => void;

export interface VenueAssets {
  root: THREE.Group;
  zones: { FOH: THREE.Group; BOH: THREE.Group };
  /** Assigns a reflection probe to every static material in a zone. */
  setProbe(zone: 'FOH' | 'BOH', probe: THREE.Texture): void;
  dispose(): void;
}

/** One loader set for the page. Only the active venue's resources stay resident. */
export class Assets {
  private readonly ktx: KTX2Loader;
  private readonly gltf: GLTFLoader;
  private readonly anisotropy: number;
  private shared: Promise<{ props: THREE.Group; rat: THREE.Group }> | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.ktx = new KTX2Loader().setTranscoderPath(url('basis/')).detectSupport(renderer).setWorkerLimit(2);
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
    this.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  }

  private model(path: string, onBytes?: (share: number) => void): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.gltf.load(
        url(path),
        (g) => {
          this.sharpen(g.scene);
          resolve(g.scene);
        },
        (e) => onBytes?.(e.total ? e.loaded / e.total : 0.5),
        () => reject(new Error(`Could not load ${path}`)),
      );
    });
  }

  private sharpen(root: THREE.Object3D): void {
    eachMaterial(root, (m) => {
      for (const t of texturesOf(m)) t.anisotropy = this.anisotropy;
    });
  }

  loadShared(onBytes?: (share: number) => void): Promise<{ props: THREE.Group; rat: THREE.Group }> {
    this.shared ??= Promise.all([this.model('shared/props.glb', onBytes), this.model('shared/rat.glb')])
      .then(([props, rat]) => ({ props, rat }))
      .catch((e: unknown) => {
        this.shared = null; // allow a retry
        throw e;
      });
    return this.shared;
  }

  async loadVenue(id: VenueId, onProgress: Progress): Promise<VenueAssets> {
    let room = 0;
    let props = 0;
    const report = () => onProgress(0.06 + room * 0.6 + props * 0.26, 'Opening the shutters');
    const [scene, light, sky] = await Promise.all([
      this.model(`${id}/venue.glb`, (s) => { room = s; report(); }),
      this.ktx.loadAsync(url(`${id}/light.ktx2`)).catch(() => { throw new Error(`Could not load ${id}/light.ktx2`); }),
      new THREE.TextureLoader().loadAsync(url(`${id}/sky.jpg`)).catch(() => { throw new Error(`Could not load ${id}/sky.jpg`); }),
      this.loadShared((s) => { props = s; report(); }),
    ]);

    light.colorSpace = THREE.NoColorSpace;
    light.channel = 1;
    light.anisotropy = 1;

    const root = new THREE.Group();
    const zones = { FOH: new THREE.Group(), BOH: new THREE.Group() };
    root.add(zones.FOH, zones.BOH);
    const owned: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[] = [light, sky];
    const reflective: Record<'FOH' | 'BOH', THREE.MeshStandardMaterial[]> = { FOH: [], BOH: [] };

    const meshes: THREE.Mesh[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    for (const mesh of meshes) {
      // Multi-material meshes arrive as primitives under a group named "<zone>_<kind>".
      const tag = /^(FOH|BOH)_(LM|VC|GLOW|GLASS)/.exec(mesh.name) ?? /^(FOH|BOH)_(LM|VC|GLOW|GLASS)/.exec(mesh.parent?.name ?? '');
      if (!tag) continue;
      const zone = tag[1] as 'FOH' | 'BOH';
      const source = mesh.material as THREE.MeshStandardMaterial;
      const geometry = mesh.geometry;
      for (const t of texturesOf(source)) owned.push(t);
      if (tag[2] === 'GLOW') {
        mesh.material = glowMaterial(source);
      } else if (tag[2] === 'GLASS') {
        const m = glassMaterial(source, null);
        reflective[zone].push(m);
        mesh.material = m;
        mesh.renderOrder = 2;
      } else {
        if (tag[2] === 'VC') {
          geometry.setAttribute('aBaked', geometry.getAttribute('color'));
        }
        geometry.deleteAttribute('color');
        const m = bakedMaterial(source, tag[2] === 'LM' ? { kind: 'map', texture: light } : { kind: 'vertex' }, null);
        reflective[zone].push(m);
        mesh.material = m;
      }
      owned.push(source, mesh.material as THREE.Material, geometry);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(mesh.matrixWorld);
      zones[zone].add(mesh);
    }
    root.add(this.backdrop(sky, id, owned));

    return {
      root,
      zones,
      setProbe: (zone, probe) => {
        for (const m of reflective[zone]) {
          m.envMap = probe;
          m.needsUpdate = true;
        }
      },
      dispose: () => {
        for (const r of new Set(owned)) r.dispose();
        root.removeFromParent();
        root.clear();
      },
    };
  }

  /** Projects the panorama's lower half onto the street so the ground meets the shop floor. */
  private backdrop(sky: THREE.Texture, id: VenueId, owned: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[]): THREE.Object3D {
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.minFilter = THREE.LinearMipmapLinearFilter;
    sky.generateMipmaps = true;
    sky.anisotropy = this.anisotropy;
    const height = 1.7;
    const radius = 42;
    const geometry = new THREE.SphereGeometry(radius, 96, 64);
    const pos = geometry.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (v.y < 0) {
        // Flatten the lower hemisphere onto a plane at -height, blending out at the horizon.
        const plane = (-height / v.y) * radius;
        const f = Math.min(1, plane / radius);
        const s = Math.max(height / Math.max(1e-3, -v.y), 0) < 1 ? height / -v.y : 1;
        v.multiplyScalar(Math.min(f, s));
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geometry.scale(-1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ map: sky, depthWrite: false, toneMapped: false, fog: false });
    owned.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, height - 0.03, 4);
    mesh.rotation.y = id === 'dhaba' ? 0.4 : 0.6;
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }

  dispose(): void {
    this.ktx.dispose();
  }
}

export function eachMaterial(root: THREE.Object3D, fn: (m: THREE.Material) => void): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) fn(m);
  });
}

export function texturesOf(m: THREE.Material): THREE.Texture[] {
  const s = m as THREE.MeshStandardMaterial;
  return [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap, s.emissiveMap].filter((t): t is THREE.Texture => !!t);
}
