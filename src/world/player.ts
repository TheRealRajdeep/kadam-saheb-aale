import type { VenueLayout } from '../contracts';
import { resolveWalk } from './geometry';

const STAND = 1.62;
const CROUCH = 0.92;
const WALK = 2.15;
const CREEP = 1.05;

/** Keyboard and mouse state. Cleared on every transition so nothing sticks. */
export class Input {
  readonly keys = new Set<string>();
  lookX = 0;
  lookY = 0;
  clear(): void {
    this.keys.clear();
    this.lookX = this.lookY = 0;
  }
}

/** Grounded first-person body with collision and no head bob. */
export class Player {
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  eye = STAND;
  /** Metres walked since the last footstep. */
  stride = 0;
  private vx = 0;
  private vz = 0;

  constructor(private layout: VenueLayout) { this.reset(layout); }

  reset(layout: VenueLayout): void {
    this.layout = layout;
    this.x = layout.spawn.position[0];
    this.z = layout.spawn.position[2];
    this.yaw = layout.spawn.yaw;
    this.pitch = -0.03;
    this.eye = STAND;
    this.vx = this.vz = this.stride = 0;
  }

  look(input: Input, scale: number): void {
    this.yaw -= input.lookX * 0.0021 * scale;
    this.pitch = Math.max(-1.45, Math.min(1.35, this.pitch - input.lookY * 0.0021 * scale));
    input.lookX = input.lookY = 0;
  }

  /** Returns true when a footstep should sound. */
  walk(input: Input, dt: number): boolean {
    const k = input.keys;
    const crouch = k.has('KeyC');
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const len = Math.hypot(f, r) || 1;
    const speed = crouch ? CREEP : WALK;
    f = (f / len) * speed;
    r = (r / len) * speed;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const blend = 1 - Math.exp(-dt * 13);
    this.vx += (-s * f + c * r - this.vx) * blend;
    this.vz += (-c * f - s * r - this.vz) * blend;
    const [nx, nz] = resolveWalk(this.x + this.vx * dt, this.z + this.vz * dt, this.layout.colliders, this.layout.bounds);
    this.stride += Math.hypot(nx - this.x, nz - this.z);
    this.x = nx;
    this.z = nz;
    this.eye += ((crouch ? CROUCH : STAND) - this.eye) * (1 - Math.exp(-dt * 11));
    if (this.stride < (crouch ? 0.6 : 0.78)) return false;
    this.stride = 0;
    return true;
  }
}
