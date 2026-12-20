import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { propMaterial } from '../world/materials';

/** Where the rat hides at each end of its run, in anchor space. */
export interface RatRun { from: [number, number]; to: [number, number]; pauseAt: number }

const LEGS = [
  // Diagonal trot: front left moves with hind right.
  { name: 'legFL', phase: 0 }, { name: 'legHR', phase: 0.06 }, { name: 'legFR', phase: 0.5 }, { name: 'legHL', phase: 0.56 },
] as const;
const LEG_LENGTH = 0.036;
const STANCE = 0.046;
const DUTY = 0.56;
/** Ground covered per full gait cycle. Phase advances with distance, so stance feet cannot slide. */
const STRIDE = STANCE / DUTY;
const X = new THREE.Vector3(1, 0, 0);

type Mode = 'hide' | 'run' | 'sniff';

export class Rat {
  readonly object = new THREE.Group();
  private readonly body: THREE.Object3D;
  private readonly bones = new Map<string, { bone: THREE.Object3D; rest: THREE.Quaternion; at: THREE.Vector3 }>();
  private readonly trail: THREE.Vector3[] = [];
  private mode: Mode = 'hide';
  private timer = 1.4;
  private side = 0;
  private gait = 0;
  private speed = 0;
  private x: number;
  private z: number;
  private heading: number;
  private paused = false;
  private clock = 0;

  /** Called when the rat breaks cover. */
  onMove: (() => void) | null = null;

  constructor(source: THREE.Group, probe: THREE.Texture, private readonly run: RatRun, private readonly random: () => number) {
    this.body = cloneSkinned(source);
    this.body.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isMesh) {
        mesh.material = propMaterial(mesh.material as THREE.Material, probe);
        mesh.frustumCulled = false;
      }
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, { bone: o, rest: o.quaternion.clone(), at: o.position.clone() });
    });
    this.object.add(this.body);
    [this.x, this.z] = run.from;
    this.heading = this.angleTo(run.to);
    this.place();
  }

  get position(): THREE.Vector3 { return this.object.position; }
  get moving(): boolean { return this.mode === 'run'; }

  /** Each copy owns a skeleton with its own bone texture. */
  dispose(): void {
    this.body.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.skeleton?.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }

  private angleTo([x, z]: [number, number]): number { return Math.atan2(x - this.x, z - this.z); }

  update(dt: number): void {
    this.clock += dt;
    this.timer -= dt;
    const goal = this.side === 0 ? this.run.to : this.run.from;

    if (this.mode === 'hide' && this.timer <= 0) {
      this.mode = 'run';
      this.paused = false;
      this.onMove?.();
    } else if (this.mode === 'sniff' && this.timer <= 0) {
      this.mode = 'run';
      this.onMove?.();
    }

    let want = 0;
    if (this.mode === 'run') {
      const dx = goal[0] - this.x;
      const dz = goal[1] - this.z;
      const left = Math.hypot(dx, dz);
      const span = Math.hypot(this.run.to[0] - this.run.from[0], this.run.to[1] - this.run.from[1]);
      if (left < 0.012) {
        this.mode = 'hide';
        this.side = 1 - this.side;
        this.timer = 3.2 + this.random() * 3.6;
      } else {
        want = 0.62;
        if (!this.paused && left < span * (1 - this.run.pauseAt)) {
          this.paused = true;
          this.mode = 'sniff';
          this.timer = 0.7 + this.random() * 0.9;
          want = 0;
        }
      }
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 16);
    const target = this.angleTo(goal);
    const turn = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    // Turns happen in cover after a rest, then the body commits to a straight line.
    this.heading += turn * Math.min(1, dt * (this.mode === 'hide' ? 2.4 : 14));
    const step = Math.min(this.speed * dt, Math.hypot(goal[0] - this.x, goal[1] - this.z));
    if (this.mode !== 'hide') {
      this.x += Math.sin(this.heading) * step;
      this.z += Math.cos(this.heading) * step;
      this.gait = (this.gait + step / STRIDE) % 1;
    }
    this.place();
    this.pose(step > 1e-5);
    this.dragTail();
  }

  private place(): void {
    this.object.position.set(this.x, 0, this.z);
    this.object.rotation.y = this.heading;
  }

  private pose(stepping: boolean): void {
    for (const leg of LEGS) {
      const b = this.bones.get(leg.name);
      if (!b) continue;
      const p = (this.gait + leg.phase) % 1;
      let reach: number;
      let lift = 0;
      if (p < DUTY) reach = STANCE / 2 - (p / DUTY) * STANCE;
      else {
        const s = (p - DUTY) / (1 - DUTY);
        reach = -STANCE / 2 + s * STANCE;
        lift = Math.sin(s * Math.PI) * 0.007;
      }
      if (!stepping) { reach *= 0.25; lift = 0; }
      b.bone.quaternion.copy(b.rest).premultiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.asin(reach / LEG_LENGTH)));
      b.bone.position.copy(b.at);
      b.bone.position.y += lift;
    }
    const body = this.bones.get('body');
    if (body) body.bone.position.y = body.at.y + (stepping ? Math.abs(Math.sin(this.gait * Math.PI * 2)) * 0.0022 : Math.sin(this.clock * 9) * 0.0004);
    const head = this.bones.get('head');
    if (head) {
      const nod = this.mode === 'sniff' ? Math.sin(this.clock * 17) * 0.07 + Math.sin(this.clock * 3.1) * 0.16 : 0;
      const look = this.mode === 'sniff' ? Math.sin(this.clock * 2.3) * 0.28 : 0;
      head.bone.quaternion.copy(head.rest).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(nod, look, 0)));
    }
  }

  /** Each tail segment follows the one ahead of it, so turns travel down the tail. */
  private dragTail(): void {
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    const root = new THREE.Vector3(this.x - s * 0.09, 0, this.z - c * 0.09);
    const len = 0.0355;
    if (!this.trail.length) for (let i = 0; i <= 5; i++) this.trail.push(new THREE.Vector3(root.x - s * len * i, 0, root.z - c * len * i));
    this.trail[0]!.copy(root);
    let previous = this.heading;
    for (let i = 1; i <= 5; i++) {
      const a = this.trail[i - 1]!;
      const b = this.trail[i]!;
      const d = b.clone().sub(a);
      if (d.lengthSq() < 1e-9) d.set(-s, 0, -c);
      b.copy(a).addScaledVector(d.normalize(), len);
      const yaw = Math.atan2(a.x - b.x, a.z - b.z) + Math.sin(this.clock * 2.6 - i * 0.8) * 0.05;
      const bend = Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous))));
      previous += bend;
      const bone = this.bones.get(`tail${i}`);
      if (bone) bone.bone.rotation.setFromQuaternion(bone.rest.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bend)));
    }
  }
}
