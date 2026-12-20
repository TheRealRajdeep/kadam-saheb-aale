import * as THREE from 'three';
import type { Action, LiveState, SessionEvent, StationKey, Vec3, VenueCase } from '../contracts';
import { Station } from '../props/station';
import type { StationStatus } from '../props/station';
import { PropKit } from '../props/kit';
import { RULES, STATION } from '../rules/config';
import { LAYOUTS } from '../venues';
import type { FullLayout } from '../venues';
import { Assets } from './assets';
import type { Progress, VenueAssets } from './assets';
import { Audio } from './audio';
import { aimAt, occluders, toWorld } from './geometry';
import { Input, Player } from './player';

export interface Prompt { key: string; text: string; detail?: string; recorded?: boolean }

export interface WorldHooks {
  dispatch(a: Action): void;
  prompt(p: Prompt | null): void;
  caption(id: string, text: string): void;
  torch(on: boolean): void;
  finishHold(share: number): void;
  /** The inspection camera is up, so keep the middle of the view clear. */
  focused(on: boolean): void;
  notebook(open: boolean): void;
  captured(): void;
  captureFailed(): void;
  /** Mouse capture ended without the game asking for it. */
  interrupted(): void;
}

export type Quality = 'quality' | 'adaptive' | 'steady30';

const PIXELS = 1280 * 720;
const FOV = 62;
const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);
const arr = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];
const ease = (x: number) => x * x * (3 - 2 * x);

interface Focus { station: Station; t: number; leaving: boolean; swayX: number; swayY: number }
interface Candidate { station: Station; door: boolean; miss: number }

export class World {
  readonly audio = new Audio();
  readonly input = new Input();
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.03, 90);
  private readonly assets: Assets;
  private readonly torch = new THREE.SpotLight(0xfff1d6, 0, 9, 0.46, 0.75, 1.6);
  private readonly torchRig = new THREE.Group();
  private kit: PropKit | null = null;
  private venue: VenueAssets | null = null;
  private layout: FullLayout = LAYOUTS.dhaba;
  private player = new Player(LAYOUTS.dhaba);
  private stations: Station[] = [];
  private extras: { dispose(): void }[] = [];
  private fan: THREE.Object3D | null = null;
  private focus: Focus | null = null;
  private torchOn = false;
  private torchRaise = 0;
  private finish = 0;
  private notebook = false;
  private lockWanted = false;
  private recordedAt = new Map<StationKey, number>();
  private time = 0;
  private scale = 1;
  quality: Quality = 'quality';
  live: LiveState | null = null;
  roomLevel = 0;

  constructor(readonly canvas: HTMLCanvasElement, private readonly hooks: WorldHooks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setPixelRatio(1);
    this.assets = new Assets(this.renderer);
    this.scene.background = new THREE.Color(0x0a0d10);
    // Riding beside the eye means the beam can only touch what the player can already see.
    this.torch.position.set(0.07, -0.06, 0);
    this.torch.target.position.set(0, 0, -3);
    this.camera.add(this.torch, this.torch.target, this.torchRig);
    this.scene.add(this.camera);
    this.resize();
    this.listen();
  }

  /* ---------- venue lifecycle ---------- */

  async load(venue: VenueCase, onProgress: Progress): Promise<void> {
    this.unload();
    this.layout = LAYOUTS[venue.venue];
    const [assets, shared] = await Promise.all([this.assets.loadVenue(venue.venue, onProgress), this.assets.loadShared()]);
    this.venue = assets;
    this.scene.add(assets.root);
    this.renderer.toneMappingExposure = venue.venue === 'dhaba' ? 1.5 : 1.25;
    onProgress(0.93, 'Switching the lights on');

    const foh = this.probe([0, 1.7, -0.9], 128);
    const boh = this.probe([(this.layout.boh.x[0] + this.layout.boh.x[1]) / 2, 1.6, -4.2], 128);
    assets.setProbe('FOH', foh);
    assets.setProbe('BOH', boh);

    this.kit = new PropKit(shared.props);
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.stations = venue.stations.map((s) => {
      const anchor = this.layout.anchors.find((a) => a.id === s.anchorId)!;
      const at = toWorld(anchor, [0, anchor.position[1] > 0.5 ? 0.3 : 0.75, 0.3]);
      const place = (p?: THREE.Vector3) => (p ? toWorld(anchor, arr(p)) : anchor.position);
      const station = new Station(anchor, s, this.kit!, shared.rat, {
        venue: venue.venue,
        probe: this.probe(at, 64),
        random,
        cue: (name, p, gain = 0.7) => this.audio.playAt(name, place(p), gain),
        loop: (id, name, on, p, gain = 0.5) => this.audio.loop(id, name, on, place(p), gain),
        caption: (id, text) => {
          const p = this.player;
          const far = Math.hypot(anchor.position[0] - p.x, anchor.position[2] - p.z);
          const wall = occluders([p.x, p.eye, p.z], place(new THREE.Vector3(0, 0.3, 0.4)), this.layout.colliders).some((b) => b.max[1] > 2);
          if (far < (wall ? 2 : 4.2)) this.hooks.caption(id, text);
        },
      });
      this.scene.add(station.group);
      return station;
    });
    this.dressUnusedStores(venue, foh, boh);

    const torch = this.kit.make('fp/torch', foh).root;
    const hand = this.kit.make('fp/hand', foh).root;
    torch.position.y = -0.052;
    const grip = new THREE.Group();
    grip.add(torch, hand);
    grip.rotation.set(-Math.PI / 2, 0, 0);
    const roll = new THREE.Group();
    roll.add(grip);
    roll.rotation.z = Math.PI;
    this.torchRig.clear();
    this.torchRig.add(roll);

    this.reset();
    onProgress(0.97, 'Warming up');
    await this.renderer.compileAsync(this.scene, this.camera);
    this.warm();
    onProgress(1, 'Ready');
  }

  /** Every store keeps its sacks, whether or not this case inspects it. */
  private dressUnusedStores(venue: VenueCase, foh: THREE.Texture, boh: THREE.Texture): void {
    const used = new Set(venue.stations.map((s) => s.anchorId));
    for (const a of this.layout.anchors) {
      if (a.key !== 'pest' || used.has(a.id)) continue;
      const p = this.kit!.make(venue.venue === 'cafe' ? 'pestRack/clear' : 'pest/clear', boh);
      p.root.position.copy(v3(a.position));
      p.root.rotation.y = a.yaw;
      this.scene.add(p.root);
      this.extras.push({ dispose: () => p.root.removeFromParent() });
    }
    if (venue.venue === 'cafe') {
      const fan = this.kit!.make('fan', foh);
      fan.root.position.set(0, 3.2, -0.92);
      this.fan = fan.part('fan_blades');
      this.scene.add(fan.root);
      this.extras.push({ dispose: () => fan.root.removeFromParent() });
    }
  }

  private probe(position: Vec3, size: number): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.camera.visible = false;
    const target = pmrem.fromScene(this.scene, 0, 0.05, 60, { size, position: v3(position) });
    this.camera.visible = true;
    pmrem.dispose();
    this.extras.push(target);
    return target.texture;
  }

  /** Draw the room from a few angles so textures upload before the clock starts. */
  private warm(): void {
    const views: [Vec3, Vec3][] = [[[0, 1.6, 3.6], [0, 1.2, -2]], [[this.layout.boh.x[0] + 2, 1.6, -3.2], [this.layout.boh.x[0] + 2, 0.8, -6]], [[0, 1.6, -4.4], [-3, 0.5, -4.4]], [[0, 1.6, -4.4], [3, 0.5, -4.4]]];
    this.torch.intensity = 1;
    for (const s of this.stations) s.group.traverse((o) => { o.frustumCulled = false; });
    for (const [p, q] of views) {
      this.camera.position.set(...(p as [number, number, number]));
      this.camera.lookAt(v3(q));
      this.renderer.render(this.scene, this.camera);
    }
    for (const s of this.stations) s.group.traverse((o) => { if (!(o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = true; });
    this.torch.intensity = 0;
  }

  reset(): void {
    this.player.reset(this.layout);
    this.focus = null;
    this.hooks.focused(false);
    this.setTorch(false, true);
    this.finish = 0;
    this.notebook = false;
    this.recordedAt.clear();
    this.input.clear();
  }

  unload(): void {
    this.audio.stopVenue();
    for (const s of this.stations) s.dispose();
    this.stations = [];
    for (const e of this.extras) e.dispose();
    this.extras = [];
    this.kit?.releaseMaterials();
    this.kit = null;
    this.fan = null;
    this.torchRig.clear();
    this.venue?.dispose();
    this.venue = null;
    this.renderer.renderLists.dispose();
  }

  startSound(): void { this.audio.startVenue(this.layout.emitters, this.layout.colliders); }

  /* ---------- input ---------- */

  /** Automated browsers cannot always grant pointer lock. Only the ?debug build sets this. */
  simulateLock = false;
  get locked(): boolean { return this.simulateLock ? this.lockWanted : document.pointerLockElement === this.canvas; }

  async capture(): Promise<void> {
    if (this.simulateLock) {
      this.lockWanted = true;
      return this.hooks.captured();
    }
    this.lockWanted = true;
    try {
      await this.canvas.requestPointerLock();
    } catch {
      this.lockWanted = false;
      this.hooks.captureFailed();
    }
  }

  release(): void {
    this.lockWanted = false;
    this.input.clear();
    if (this.locked) document.exitPointerLock();
  }

  private get playing(): boolean { return this.live?.phase === 'inspect' && !this.live.paused && this.locked; }

  private listen(): void {
    addEventListener('resize', () => this.resize());
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) return this.hooks.captured();
      this.input.clear();
      if (this.lockWanted) {
        this.lockWanted = false;
        this.hooks.interrupted();
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Some drivers report a single huge jump right after capture.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.input.lookX += e.movementX;
      this.input.lookY += e.movementY;
    });
    addEventListener('keydown', (e) => {
      if (!this.playing) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.input.keys.add(e.code);
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyT') this.setTorch(!this.torchOn);
      if (e.code === 'Tab') this.setNotebook(true);
    });
    addEventListener('keyup', (e) => {
      this.input.keys.delete(e.code);
      if (e.code === 'Tab') this.setNotebook(false);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || !this.playing) return;
      this.input.keys.add('Mouse');
      const f = this.focus;
      if (f && !f.leaving && STATION[f.station.key].kind === 'test') this.hooks.dispatch({ type: 'begin-check', key: f.station.key });
    });
    addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      this.input.keys.delete('Mouse');
      if (this.live?.check?.kind === 'test') this.hooks.dispatch({ type: 'cancel-check' });
    });
  }

  private setNotebook(open: boolean): void {
    if (open === this.notebook) return;
    this.notebook = open;
    this.audio.play(open ? 'page' : 'notebook-close', 0.5);
    this.hooks.notebook(open);
  }

  private setTorch(on: boolean, silent = false): void {
    if (on !== this.torchOn && !silent) this.audio.play('torch-click', 0.5);
    this.torchOn = on;
    this.hooks.torch(on);
  }

  /* ---------- interaction ---------- */

  private eye(): Vec3 { return [this.player.x, this.player.eye, this.player.z]; }
  private forward(): Vec3 {
    const c = Math.cos(this.player.pitch);
    return [-Math.sin(this.player.yaw) * c, Math.sin(this.player.pitch), -Math.cos(this.player.yaw) * c];
  }

  private look(): Candidate | null {
    const eye = this.eye();
    const dir = this.forward();
    let best: Candidate | null = null;
    const consider = (station: Station, door: boolean, target: Vec3, radius: number) => {
      const hit = aimAt(eye, dir, target, radius, RULES.reachM);
      if (!hit || (best && hit.miss >= best.miss)) return;
      if (occluders(eye, target, this.layout.colliders).length) return;
      best = { station, door, miss: hit.miss };
    };
    for (const s of this.stations) {
      consider(s, false, toWorld(s.anchor, s.anchor.target), s.anchor.targetRadius);
      if (s.hasDoor && s.doorOpen) consider(s, true, arr(s.doorTarget()), 0.32);
    }
    return best;
  }

  private recorded(key: StationKey): boolean { return !!this.live?.evidence.some((e) => e.key === key); }

  private interact(): void {
    if (this.focus) {
      if (!this.focus.leaving) this.leave();
      return;
    }
    const c = this.look();
    if (!c) return;
    const { station } = c;
    if (station.hasDoor && (!station.doorOpen || c.door)) return station.toggleDoor();
    if (station.key === 'pest') {
      if (this.torchOn) this.hooks.dispatch({ type: 'begin-check', key: 'pest' });
      return;
    }
    this.focus = { station, t: 0, leaving: false, swayX: 0, swayY: 0 };
    this.hooks.focused(true);
    if (STATION[station.key].kind === 'visual') this.hooks.dispatch({ type: 'begin-check', key: station.key });
  }

  private leave(): void {
    if (!this.focus) return;
    this.focus.leaving = true;
    this.hooks.focused(false);
    if (this.live?.check) this.hooks.dispatch({ type: 'cancel-check' });
  }

  onEvent(e: SessionEvent): void {
    if (e.type === 'evidence') {
      this.recordedAt.set(e.evidence.key, this.time);
      this.audio.duck(0.9);
      if (e.kind === 'visual') this.audio.play('pencil-tick', 0.55);
      else this.audio.play(e.testPositive ? 'detect' : 'clear', 0.5);
    } else if (e.type === 'warning') {
      this.audio.duck(0.7);
      this.audio.play('pulse', 0.5);
    } else if (e.type === 'paused') {
      this.input.clear();
      this.setNotebook(false);
      this.audio.suspend(e.paused);
    } else if (e.type === 'phase' && e.phase === 'report') {
      this.setNotebook(false);
      this.setTorch(false, true);
      this.focus = null;
      this.release();
    }
  }

  /* ---------- frame ---------- */

  frame(dt: number): void {
    if (!this.venue) return;
    this.time += dt;
    const live = this.live;
    const running = live?.phase === 'inspect' && !live.paused;
    if (running) this.play(dt);
    else {
      this.input.lookX = this.input.lookY = 0;
      if (live?.phase === 'inspect') this.hooks.prompt(null);
    }

    const frozen = live?.paused || live?.phase === 'report' || live?.phase === 'review' || live?.phase === 'audit';
    if (!frozen) {
      for (const s of this.stations) {
        const status: StationStatus = {
          progress: live?.check?.key === s.key ? live.check.progress : null,
          recorded: this.recorded(s.key),
          since: this.time - (this.recordedAt.get(s.key) ?? -99),
          focused: this.focus?.station === s && !this.focus.leaving,
          live: !!running,
        };
        s.update(dt, status);
      }
      if (this.fan) this.fan.rotation.y -= dt * 7;
    }
    this.aimCamera(dt);
    this.zones();
    this.renderer.render(this.scene, this.camera);
    this.audio.update(dt, this.eye(), this.forward(), this.roomLevel);
  }

  private play(dt: number): void {
    const { input, player } = this;
    const f = this.focus;
    if (f) {
      f.swayX = Math.max(-0.1, Math.min(0.1, f.swayX - input.lookX * 0.0005));
      f.swayY = Math.max(-0.08, Math.min(0.08, f.swayY - input.lookY * 0.0005));
      input.lookX = input.lookY = 0;
      const walking = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((k) => input.keys.has(k));
      if (walking && !f.leaving && f.t > 0.4 && !this.live?.check) this.leave();
      f.t = Math.max(0, Math.min(1, f.t + (f.leaving ? -dt : dt) / 0.32));
      if (f.leaving && f.t === 0) this.focus = null;
    } else {
      player.look(input, 1);
      if (!this.notebook && player.walk(input, dt)) this.audio.play('footstep', 0.1);
    }
    this.checkTorchlight();
    this.holdFinish(dt);
    this.showPrompt();
  }

  /** The pest check needs light, aim and a clear line for its full second. */
  private checkTorchlight(): void {
    if (this.live?.check?.key !== 'pest') return;
    const c = this.look();
    if (!this.torchOn || c?.station.key !== 'pest') this.hooks.dispatch({ type: 'cancel-check' });
  }

  private holdFinish(dt: number): void {
    const held = this.input.keys.has('KeyF') && !this.focus;
    const before = this.finish;
    this.finish = held ? this.finish + dt * 1000 : 0;
    if (this.finish !== before) this.hooks.finishHold(Math.min(1, this.finish / RULES.finishHoldMs));
    if (this.finish >= RULES.finishHoldMs) {
      this.finish = 0;
      this.hooks.finishHold(0);
      this.hooks.dispatch({ type: 'finish-early' });
    }
  }

  private showPrompt(): void {
    const f = this.focus;
    if (f) {
      if (f.leaving) return this.hooks.prompt(null);
      const done = this.recorded(f.station.key);
      if (done) return this.hooks.prompt({ key: 'E', text: 'Step back', recorded: true });
      if (STATION[f.station.key].kind === 'test') {
        return this.hooks.prompt({ key: 'Hold left mouse', text: 'Run the test', detail: 'Let go and the sample is spoiled. E to step back.' });
      }
      return this.hooks.prompt(null);
    }
    const c = this.look();
    if (!c) return this.hooks.prompt(null);
    const { station } = c;
    const recorded = this.recorded(station.key);
    if (station.hasDoor) {
      if (c.door) return this.hooks.prompt({ key: 'E', text: 'Close the fridge' });
      if (!station.doorOpen) return this.hooks.prompt({ key: 'E', text: 'Open the fridge', recorded });
    }
    if (station.key === 'pest' && !this.torchOn) return this.hooks.prompt({ key: 'T', text: 'Illuminate the gap', recorded });
    this.hooks.prompt({ key: 'E', text: recorded ? 'Look again' : STATION[station.key].prompt, recorded });
  }

  private aimCamera(dt: number): void {
    const { camera, player } = this;
    camera.position.set(player.x, player.eye, player.z);
    camera.quaternion.setFromEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    let fov = FOV;
    const f = this.focus;
    const k = f ? ease(f.t) : 0;
    if (f) {
      const { anchor } = f.station;
      const eye = v3(toWorld(anchor, anchor.camera.position));
      const at = v3(toWorld(anchor, anchor.camera.lookAt));
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)));
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f.swayY, f.swayX, 0, 'YXZ')));
      camera.position.lerp(eye, k);
      camera.quaternion.slerp(q, k);
      fov += ((anchor.camera.fov ?? 50) - FOV) * k;
    }
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    this.torchRaise += ((this.torchOn && !f ? 1 : 0) - this.torchRaise) * (1 - Math.exp(-dt * 12));
    this.torchRig.visible = this.torchRaise > 0.02;
    this.torchRig.position.set(0.17, -0.17 - (1 - this.torchRaise) * 0.22, -0.36);
    this.torchRig.rotation.set(0.1 - (1 - this.torchRaise) * 0.6, 0.12, 0);
    this.torch.intensity = this.torchOn ? 8 : 0;
  }

  /** Skip the kitchen when the doorway cannot show it, and the street side when deep in the kitchen. */
  private zones(): void {
    if (!this.venue) return;
    const { FOH, BOH } = this.venue.zones;
    const z = this.camera.position.z;
    if (z > -2.4) {
      const d = this.camera.getWorldDirection(new THREE.Vector3());
      BOH.visible = d.z < 0.35;
      FOH.visible = true;
    } else {
      BOH.visible = true;
      FOH.visible = this.camera.getWorldDirection(new THREE.Vector3()).z > -0.62 || z > -3.2;
    }
    for (const s of this.stations) s.group.visible = s.anchor.position[2] < -2.6 ? BOH.visible : FOH.visible;
  }

  resize(): void {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    // The pixel budget is fixed, whatever the display density. The HTML overlay stays at native resolution.
    const k = Math.min(1.5, Math.sqrt((PIXELS * this.scale) / (w * h)));
    this.renderer.setSize(Math.round(w * k), Math.round(h * k), false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.resize();
  }

  get stats(): { calls: number; triangles: number; textures: number; geometries: number; programs: number } {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length ?? 0 };
  }

  /** Development and acceptance-test access. */
  get debug() {
    return { player: this.player, stations: this.stations, layout: this.layout, interact: () => this.interact(), look: () => this.look(), setTorch: (on: boolean) => this.setTorch(on), world: this };
  }
}
