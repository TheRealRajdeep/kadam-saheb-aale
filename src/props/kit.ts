import * as THREE from 'three';
import { propMaterial } from '../world/materials';

export interface PropInstance {
  root: THREE.Group;
  /** Named sub-node that animates on its own, such as "fridge_door". */
  part(name: string): THREE.Object3D;
  /** Every mesh using the material with this source name. */
  meshes(material: string): THREE.Mesh[];
}

const sourceName = (o: THREE.Object3D): string => (o.userData.name as string | undefined) ?? o.name;

/** Hands out lit copies of the authored prop groups. Geometry and textures stay shared. */
export class PropKit {
  private readonly groups = new Map<string, THREE.Object3D>();
  private readonly materials: THREE.Material[] = [];

  constructor(source: THREE.Group) {
    // Blender adds .001 when a group shares its name with a mesh.
    for (const o of source.children) this.groups.set(sourceName(o).replace(/\.\d{3}$/, ''), o);
  }

  make(name: string, probe: THREE.Texture): PropInstance {
    const source = this.groups.get(name);
    if (!source) throw new Error(`Missing prop group ${name}`);
    const root = new THREE.Group();
    root.name = name;
    root.add(source.clone(true));
    const cache = new Map<THREE.Material, THREE.Material>();
    const parts = new Map<string, THREE.Object3D>();
    const byMaterial = new Map<string, THREE.Mesh[]>();
    root.traverse((o) => {
      const tag = sourceName(o);
      if (tag.startsWith(`${name}:`) && !tag.includes('|')) parts.set(tag.slice(name.length + 1), o);
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const original = mesh.material as THREE.Material;
      let lit = cache.get(original);
      if (!lit) {
        lit = propMaterial(original, probe);
        cache.set(original, lit);
        this.materials.push(lit);
      }
      mesh.material = lit;
      if (original.name === 'Contact shadow') mesh.renderOrder = 1;
      else if (lit.transparent) mesh.renderOrder = 3;
      byMaterial.set(original.name, [...(byMaterial.get(original.name) ?? []), mesh]);
    });
    return {
      root,
      part: (p) => {
        const found = parts.get(p);
        if (!found) throw new Error(`Missing part ${name}:${p}`);
        return found;
      },
      meshes: (m) => byMaterial.get(m) ?? [],
    };
  }

  /** Materials are per venue because each one holds that venue's light probe. */
  releaseMaterials(): void {
    for (const m of this.materials) m.dispose();
    this.materials.length = 0;
  }
}
