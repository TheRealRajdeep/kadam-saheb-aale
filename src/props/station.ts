import * as THREE from 'three';
import type { StationAnchor, StationAssignment, StationKey, VenueId } from '../contracts';
import { boardLog, CartridgeScreen, dateLabel, shiftCard } from './canvases';
import type { PropInstance, PropKit } from './kit';
import { Rat } from './rat';

/** Live status the rules engine reports for this station each frame. */
export interface StationStatus {
  /** 0–1 while a check is running here, otherwise null. */
  progress: number | null;
  recorded: boolean;
  /** Seconds since evidence was recorded. */
  since: number;
  /** The player is looking through the inspection camera. */
  focused: boolean;
  /** False before the inspection starts and after it ends. */
  live: boolean;
}

export interface StationEnv {
  venue: VenueId;
  probe: THREE.Texture;
  random: () => number;
  /** One-shot sound at a local position. */
  cue(name: string, at?: THREE.Vector3, gain?: number): void;
  /** Continuous sound that follows a condition. */
  loop(id: string, name: string, on: boolean, at?: THREE.Vector3, gain?: number): void;
  caption(id: string, text: string): void;
}

type Behaviour = (dt: number, s: StationStatus) => void;

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const DOOR_OPEN = 1.5;

export class Station {
  readonly group = new THREE.Group();
  readonly key: StationKey;
  readonly hasDoor: boolean;
  doorOpen = false;
  private door: THREE.Object3D | null = null;
  private doorAngle = 0;
  private readonly behaviours: Behaviour[] = [];
  private readonly owned: { dispose(): void }[] = [];

  constructor(readonly anchor: StationAnchor, readonly assignment: StationAssignment, private readonly kit: PropKit, rat: THREE.Group, private readonly env: StationEnv) {
    this.key = anchor.key;
    this.hasDoor = anchor.key === 'storage';
    this.group.position.set(...(anchor.position as [number, number, number]));
    this.group.rotation.y = anchor.yaw;
    this.build(rat);
    this.group.updateMatrixWorld(true);
  }

  update(dt: number, status: StationStatus): void {
    for (const b of this.behaviours) b(dt, status);
  }

  /** World position of the open door's outer half, the target for closing it. */
  doorTarget(): THREE.Vector3 {
    const p = V(-0.5, this.env.venue === 'dhaba' ? 1.05 : 0.5, 0);
    return this.door ? this.door.localToWorld(p) : this.group.localToWorld(p);
  }

  toggleDoor(): void {
    this.doorOpen = !this.doorOpen;
    this.env.cue(this.doorOpen ? 'fridge-open' : 'fridge-close', V(0, 0.9, 0.3));
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }

  /* ---------- construction ---------- */

  private add(name: string): PropInstance {
    const p = this.kit.make(name, this.env.probe);
    this.group.add(p.root);
    return p;
  }

  private paint(p: PropInstance, material: string, texture: THREE.Texture): void {
    this.owned.push(texture);
    for (const mesh of p.meshes(`Canvas - ${material}`)) {
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.map = texture;
      m.color.set(0xffffff);
      m.needsUpdate = true;
    }
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    this.owned.push(geometry, material);
    const m = new THREE.Mesh(geometry, material);
    this.group.add(m);
    return m;
  }

  private liquid(color: number, opacity: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.05, transparent: true, opacity, envMap: this.env.probe, envMapIntensity: 1.5, depthWrite: false });
  }

  private build(rat: THREE.Group): void {
    const { state } = this.assignment;
    switch (this.key) {
      case 'pest': return this.pest(rat, state === 'violation');
      case 'hands': return this.hands(state === 'violation');
      case 'waste': this.add(`waste/${state}`); return;
      case 'board': return this.paint(this.add(`board/${state}`), 'board_log', boardLog(state));
      case 'storage': return this.storage(state === 'violation');
      case 'date': {
        const p = this.add('date/base');
        this.paint(p, 'date_label', dateLabel(state, this.env.venue));
        this.paint(p, 'date_shift', shiftCard());
        return;
      }
      case 'water': return this.water();
      case 'paneer': return this.paneer();
      case 'chemicals': return this.chemicals(state === 'violation');
      case 'display': return this.display(state === 'violation');
    }
  }

  private pest(source: THREE.Group, infested: boolean): void {
    const rack = this.env.venue === 'cafe';
    this.add(`${rack ? 'pestRack' : 'pest'}/${this.assignment.state}`);
    if (!infested) return;
    const z = rack ? -0.17 : -0.2;
    const rat = new Rat(source, this.env.probe, { from: [-0.4, z], to: [0.44, z], pauseAt: 0.46 }, this.env.random);
    this.group.add(rat.object);
    this.owned.push(rat);
    rat.onMove = () => {
      this.env.cue('rat-scurry', rat.position.clone(), 0.9);
      this.env.caption('scratch', 'Scratching nearby');
    };
    this.behaviours.push((dt, s) => { if (s.live) rat.update(dt); });
  }

  private hands(empty: boolean): void {
    const p = this.add(`hands/${this.assignment.state}`);
    const lever = p.part('soap_lever');
    const stream = this.mesh(new THREE.CylinderGeometry(0.0052, 0.0038, 1, 14, 1, true), this.liquid(0xdfeef2, 0.5));
    const top = 1.072;
    const bottom = 0.74;
    stream.position.set(-0.34, (top + bottom) / 2, -0.028);
    const soap = this.mesh(new THREE.SphereGeometry(0.0065, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2f9a63, roughness: 0.12, envMap: this.env.probe }));
    soap.visible = false;
    let run = 0;
    let pumped = false;
    let fall = -1;
    this.behaviours.push((dt, s) => {
      const on = s.progress !== null || (s.focused && s.recorded && s.since < 1.4);
      run += ((on ? 1 : 0) - run) * Math.min(1, dt * 12);
      stream.visible = run > 0.03;
      stream.scale.set(run * (1 + Math.sin(performance.now() * 0.03) * 0.06), (top - bottom) * run, run);
      stream.position.y = top - ((top - bottom) * run) / 2;
      this.env.loop(`tap-${this.anchor.id}`, 'tap-run', on, V(-0.34, 0.8, 0), 0.6);
      const t = s.progress ?? 0;
      const press = t > 0.35 && t < 0.75 ? Math.sin(((t - 0.35) / 0.4) * Math.PI) : 0;
      lever.rotation.x = -press * 0.32;
      if (t > 0.45 && !pumped) {
        pumped = true;
        this.env.cue(empty ? 'soap-air' : 'soap-pump', V(-0.16, 1.1, -0.2));
        if (!empty) fall = 0;
      }
      if (s.progress === null) pumped = false;
      if (fall >= 0) {
        fall += dt;
        soap.visible = fall < 0.3;
        soap.position.set(-0.16, 1.028 - 4.9 * fall * fall * 0.7, -0.18);
        if (fall > 0.3) fall = -1;
      }
    });
  }

  private storage(dripping: boolean): void {
    const name = this.env.venue === 'dhaba' ? 'storage' : 'storageLow';
    const shelf = this.add(`${name}/${this.assignment.state}`);
    this.door = this.add(`${name}/door`).part('fridge_door');
    this.behaviours.push((dt) => {
      const goal = this.doorOpen ? 1 : 0;
      this.doorAngle += Math.sign(goal - this.doorAngle) * Math.min(Math.abs(goal - this.doorAngle), dt * 1.9);
      this.door!.rotation.y = ease(this.doorAngle) * DOOR_OPEN;
      shelf.root.visible = this.doorAngle > 0.01;
    });
    if (dripping) {
      const from = name === 'storage' ? 0.82 : 0.49;
      const to = name === 'storage' ? 0.58 : 0.38;
      this.drip(0x9c3226, V(0.02, from, 0.162), to, 1.7, () => this.doorOpen);
    }
  }

  private chemicals(leaking: boolean): void {
    const p = this.add(`chemicals/${this.assignment.state}`);
    if (!leaking) return;
    const source = p.root.children[0]!;
    const x = (source.userData.drip_x as number | undefined) ?? -0.03;
    this.drip(0x3f7fae, V(x, 1.31, -0.024), 0.89, 1.35, () => true);
  }

  /** A drop swells, falls and lands on the food below. */
  private drip(color: number, from: THREE.Vector3, floor: number, period: number, active: () => boolean): void {
    const drop = this.mesh(new THREE.SphereGeometry(0.0042, 12, 10), this.liquid(color, 0.85));
    let t = this.env.random() * period;
    this.behaviours.push((dt) => {
      t = (t + dt) % period;
      drop.visible = active();
      const hang = period * 0.6;
      if (t < hang) {
        drop.position.copy(from);
        drop.scale.setScalar(0.35 + 0.65 * (t / hang));
      } else {
        const y = from.y - 4.9 * (t - hang) ** 2;
        drop.visible &&= y > floor;
        drop.position.set(from.x, y, from.z);
        drop.scale.set(0.85, 1.25, 0.85);
      }
    });
  }

  private hand(parent: THREE.Object3D, y: number): THREE.Object3D {
    const h = this.kit.make('fp/handLeft', this.env.probe).root;
    h.position.y = y;
    parent.add(h);
    return h;
  }

  /** Opens the sample case beside the sample the first time the player brings up the kit. */
  private reveal(kit: PropInstance): Behaviour {
    kit.root.visible = false;
    return (_dt, s) => {
      if (s.focused && !kit.root.visible) {
        kit.root.visible = true;
        this.env.cue('case-latch', V(-0.36, 0.05, 0));
      }
    };
  }

  private water(): void {
    const kit = this.add('kit/water');
    const screen = new CartridgeScreen();
    this.paint(kit, 'cartridge_screen', screen.texture);
    for (const mesh of kit.meshes('Canvas - cartridge_screen')) {
      // A lit display: bright enough to read in the darkest corner, matte enough not to glare.
      mesh.material = new THREE.MeshBasicMaterial({ map: screen.texture, color: 0xd8d8d8 });
      this.owned.push(mesh.material);
    }
    const water = kit.part('vial_water');
    const cup = kit.part('pour_cup');
    this.hand(cup, 0.046);
    const stream = this.mesh(new THREE.CylinderGeometry(0.0021, 0.0015, 1, 10, 1, true), this.liquid(0xe4f2f6, 0.6));
    const rest = V(-0.045, 0.15, 0.2);
    // The pouring arm comes in from the right so it never covers the vial.
    const swing = 0.75;
    cup.rotation.order = 'YZX';
    const pour = V(-0.205 + 0.081 * Math.cos(swing), 0.186, 0.085 - 0.081 * Math.sin(swing));
    let tilt = 0;
    let level = 0;
    this.behaviours.push(this.reveal(kit), (dt, s) => {
      const testing = s.progress !== null;
      const p = s.recorded ? 1 : (s.progress ?? 0);
      const pouring = testing && p > 0.06 && p < 0.72;
      tilt += ((testing && p < 0.74 ? 1 : 0) - tilt) * Math.min(1, dt * 9);
      level += ((s.recorded ? 1 : clamp01((p - 0.08) / 0.62)) - level) * Math.min(1, dt * 14);
      water.scale.y = Math.max(0.001, level);
      water.visible = level > 0.01;
      cup.visible = s.focused && !s.recorded;
      cup.position.lerpVectors(rest, pour, ease(tilt));
      cup.rotation.set(0, swing, ease(tilt) * 1.75);
      const lip = 0.136;
      const surface = 0.0155 + 0.066 * level;
      stream.visible = pouring && tilt > 0.85;
      stream.scale.y = lip - surface;
      stream.position.set(-0.205, (lip + surface) / 2, 0.085);
      this.env.loop(`pour-${this.anchor.id}`, 'water-pour', stream.visible, V(-0.2, 0.1, 0.09), 0.7);
      screen.show(s.recorded ? this.assignment.state : testing ? 'running' : 'idle', p);
    });
  }

  private paneer(): void {
    this.add('paneer/base');
    const kit = this.add('kit/paneer');
    const dropper = kit.part('dropper');
    this.hand(dropper, 0.104);
    const tint = (part: string) => {
      let found: THREE.MeshStandardMaterial | null = null;
      kit.part(part).traverse((o) => { if ((o as THREE.Mesh).isMesh) found = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; });
      return found!;
    };
    const sample = tint('paneer_sample');
    // The dropper shares the iodine material, so the pool needs its own copy before it changes colour.
    const poolPart = kit.part('iodine_pool');
    const pool = tint('iodine_pool').clone();
    this.owned.push(pool);
    poolPart.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = pool; });
    const plain = sample.color.clone();
    const amber = new THREE.Color(0.66, 0.34, 0.07);
    const iodine = pool.color.clone();
    const blue = new THREE.Color(0.02, 0.05, 0.34);
    const drop = this.mesh(new THREE.SphereGeometry(0.0026, 10, 8), this.liquid(0x9a4a08, 0.95));
    const starch = this.assignment.state === 'violation';
    let drops = 0;
    let fall = -1;
    let tapped = false;
    this.behaviours.push(this.reveal(kit), (dt, s) => {
      const p = s.recorded ? 1 : (s.progress ?? 0);
      dropper.visible = s.focused && !s.recorded;
      const press = s.progress !== null ? 1 : 0;
      dropper.position.set(-0.171, 0.047 - press * 0.006, 0.095);
      dropper.rotation.set(0, 0.45, -1.15, 'YZX');
      if (s.progress !== null) {
        if (!tapped) { tapped = true; this.env.cue('spoon-tap', V(0, 0.05, 0)); }
        const due = Math.floor(p * 6.2);
        if (due > drops && due <= 6) { drops = due; fall = 0; this.env.cue('dropper-plip', V(-0.175, 0.02, 0.095), 0.8); }
      } else {
        drops = 0;
        tapped = false;
      }
      if (fall >= 0) {
        fall += dt;
        drop.position.set(-0.175, 0.044 - 4.9 * fall * fall, 0.095);
        if (drop.position.y < 0.024) fall = -1;
      }
      drop.visible = fall >= 0;
      // Until the result lands both outcomes look exactly alike.
      const turn = s.recorded && starch ? ease(clamp01(s.since / 0.45)) : 0;
      sample.color.copy(plain).lerp(amber, ease(p) * 0.85).lerp(blue, turn);
      pool.color.copy(iodine).lerp(blue, turn);
      poolPart.scale.setScalar(Math.max(0.001, ease(clamp01(p * 1.5))));
    });
  }

  private display(exposed: boolean): void {
    this.add(`display/${this.assignment.state}`);
    if (!exposed) return;
    const centre = V(0.9, 1.0, 0.05);
    const flies = Array.from({ length: 6 }, (_, i) => {
      const fly = this.kit.make('fly', this.env.probe).root;
      this.group.add(fly);
      const perch = V(centre.x + (this.env.random() - 0.5) * 0.26, 0.986, centre.z + (this.env.random() - 0.5) * 0.17);
      return { fly, perch, phase: this.env.random() * 9, wait: i < 3 ? 1 + i : 0, air: 0, seed: 1 + this.env.random() * 2 };
    });
    let buzz = 0;
    this.behaviours.push((dt, s) => {
      for (const f of flies) {
        if (f.wait > 0) {
          // Grounded: tiny turns while it feeds.
          f.wait -= dt;
          f.fly.position.copy(f.perch);
          f.fly.rotation.set(0, f.phase + Math.round(f.wait * 2) * 0.5, 0);
          if (f.wait <= 0) f.air = 1.6 + this.env.random() * 2.2;
          continue;
        }
        f.air -= dt;
        f.phase += dt * (2.4 + f.seed);
        const land = clamp01(f.air / 0.5);
        const around = V(
          centre.x + Math.sin(f.phase * 1.3) * 0.2 + Math.sin(f.phase * 3.7) * 0.05,
          centre.y + 0.13 + Math.sin(f.phase * 2.1 + f.seed) * 0.07,
          centre.z + Math.cos(f.phase * 1.1 + f.seed) * 0.15,
        );
        const before = f.fly.position.clone();
        f.fly.position.lerpVectors(f.perch, around, ease(land));
        const d = f.fly.position.clone().sub(before);
        if (d.lengthSq() > 1e-9) f.fly.rotation.set(0, Math.atan2(d.x, d.z), 0);
        if (f.air <= 0) {
          f.wait = 0.8 + this.env.random() * 2.6;
          f.perch.set(centre.x + (this.env.random() - 0.5) * 0.28, 0.986, centre.z + (this.env.random() - 0.5) * 0.18);
        }
      }
      this.env.loop(`buzz-${this.anchor.id}`, 'fly-buzz', s.live, centre, 0.4);
      buzz -= dt;
      if (s.live && buzz <= 0) {
        buzz = 6;
        this.env.caption('buzz', 'Buzzing nearby');
      }
    });
  }
}
