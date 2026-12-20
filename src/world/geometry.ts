import type { BoxCollider, StationAnchor, Vec3 } from '../contracts';

/** Pure geometry queries. Kept free of Three.js so they can be unit tested. */

export const PLAYER_RADIUS = 0.23;

/** Slides a circle out of every solid box on the XZ plane. */
export function resolveWalk(x: number, z: number, boxes: readonly BoxCollider[], bounds: { min: Vec3; max: Vec3 }): [number, number] {
  const r = PLAYER_RADIUS;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of boxes) {
      if (!b.walk) continue;
      const cx = Math.max(b.min[0], Math.min(x, b.max[0]));
      const cz = Math.max(b.min[2], Math.min(z, b.max[2]));
      const dx = x - cx;
      const dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      moved = true;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        x = cx + (dx / d) * r;
        z = cz + (dz / d) * r;
      } else {
        // Centre is inside: leave through the nearest face.
        const exits = [x - b.min[0], b.max[0] - x, z - b.min[2], b.max[2] - z];
        const i = exits.indexOf(Math.min(...exits));
        if (i === 0) x = b.min[0] - r;
        else if (i === 1) x = b.max[0] + r;
        else if (i === 2) z = b.min[2] - r;
        else z = b.max[2] + r;
      }
    }
    if (!moved) break;
  }
  return [
    Math.max(bounds.min[0] + r, Math.min(bounds.max[0] - r, x)),
    Math.max(bounds.min[2] + r, Math.min(bounds.max[2] - r, z)),
  ];
}

/** Does segment a→b pass through the box? */
export function segmentHitsBox(a: Vec3, b: Vec3, box: BoxCollider): boolean {
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 3; i++) {
    const s = a[i]!;
    const d = b[i]! - s;
    const lo = box.min[i]!;
    const hi = box.max[i]!;
    if (Math.abs(d) < 1e-9) {
      if (s < lo || s > hi) return false;
      continue;
    }
    let n = (lo - s) / d;
    let f = (hi - s) / d;
    if (n > f) [n, f] = [f, n];
    t0 = Math.max(t0, n);
    t1 = Math.min(t1, f);
    if (t0 > t1) return false;
  }
  return true;
}

const contains = (box: BoxCollider, p: Vec3, pad: number) =>
  p.every((v, i) => v >= box.min[i]! - pad && v <= box.max[i]! + pad);

/** Solid surfaces between two points. Furniture holding the target itself never hides it. */
export function occluders(from: Vec3, to: Vec3, boxes: readonly BoxCollider[]): BoxCollider[] {
  return boxes.filter((b) => b.occlude && !contains(b, to, 0.03) && !contains(b, from, 0) && segmentHitsBox(from, to, b));
}

export function toWorld(anchor: Pick<StationAnchor, 'position' | 'yaw'>, local: Vec3): Vec3 {
  const s = Math.sin(anchor.yaw);
  const c = Math.cos(anchor.yaw);
  return [
    anchor.position[0] + local[0] * c + local[2] * s,
    anchor.position[1] + local[1],
    anchor.position[2] - local[0] * s + local[2] * c,
  ];
}

export interface RayHit {
  distance: number;
  /** Closest approach of the reticle ray to the target, as a share of its radius. 0 is dead centre. */
  miss: number;
}

/** Reticle test against a spherical target. Returns null when out of reach or off aim. */
export function aimAt(eye: Vec3, dir: Vec3, target: Vec3, radius: number, reach: number): RayHit | null {
  const v: Vec3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const distance = Math.hypot(...v);
  if (distance > reach) return null;
  const along = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
  if (along <= 0) return null;
  const off = Math.sqrt(Math.max(0, distance * distance - along * along));
  return off <= radius ? { distance, miss: off / radius } : null;
}
