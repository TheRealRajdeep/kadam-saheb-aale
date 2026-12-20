import type { BoxCollider, SoundEmitter, Vec3 } from '../contracts';
import { occluders } from './geometry';

const NAMES = [
  'fridge-hum', 'fridge-fan', 'road', 'truck-pass', 'street', 'burner', 'lid-rattle', 'steel-clink', 'teaspoon', 'bottle-clink', 'clock-tick', 'fly-buzz',
  'fridge-open', 'fridge-close', 'torch-click', 'page', 'notebook-close', 'case-latch', 'spoon-tap', 'dropper-plip', 'water-pour', 'tap-run', 'soap-pump',
  'soap-air', 'rat-scurry', 'pencil-tick', 'detect', 'clear', 'pulse', 'stamp', 'cash', 'footstep', 'arrive-dhaba', 'arrive-cafe', 'paper',
] as const;

interface Spatial { panner: PannerNode; filter: BiquadFilterNode; gain: GainNode; at: Vec3; level: number }
interface Loop extends Spatial { source: AudioBufferSourceNode }

/**
 * Room sounds sit at their props, fall off with distance and dull behind walls.
 * Tool and result sounds stay centred. The graph starts on the first user gesture.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private room!: GainNode;
  private front!: GainNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private readonly loops = new Map<string, Loop>();
  private readonly shots = new Set<Spatial>();
  private timed: { e: SoundEmitter; next: number }[] = [];
  private walls: readonly BoxCollider[] = [];
  private ear: Vec3 = [0, 1.6, 0];
  private clock = 0;
  muted = false;

  /** Call from a click or key press. */
  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.room = ctx.createGain();
      this.front = ctx.createGain();
      this.room.gain.value = 0;
      this.master.gain.value = this.muted ? 0 : 1;
      this.room.connect(this.master);
      this.front.connect(this.master);
      this.master.connect(ctx.destination);
      this.loading = Promise.all(NAMES.map(async (n) => {
        try {
          const r = await fetch(`${import.meta.env.BASE_URL}audio/${n}.webm`);
          this.buffers.set(n, await ctx.decodeAudioData(await r.arrayBuffer()));
        } catch { /* Sound is optional. Captions and visuals carry the same information. */ }
      })).then(() => undefined);
    }
    void this.ctx.resume();
  }

  get ready(): Promise<void> { return this.loading ?? Promise.resolve(); }

  setMuted(on: boolean): void {
    this.muted = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  suspend(on: boolean): void {
    if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  /** Room level: full during inspection, lower under dialogue, silent while reporting. */
  fadeRoom(level: number, seconds: number): void {
    if (!this.ctx) return;
    this.room.gain.cancelScheduledValues(this.ctx.currentTime);
    this.room.gain.setTargetAtTime(level, this.ctx.currentTime, seconds / 3);
  }

  private duckUntil = 0;
  private duckLevel = 1;
  /** Briefly lower the room so a result or warning is easy to hear. */
  duck(seconds: number): void {
    if (!this.ctx) return;
    this.duckUntil = this.ctx.currentTime + seconds;
  }

  startVenue(emitters: readonly SoundEmitter[], walls: readonly BoxCollider[]): void {
    this.stopVenue();
    this.walls = walls;
    this.timed = emitters.filter((e) => e.every).map((e) => ({ e, next: 2 + Math.random() * e.every![1] }));
    for (const e of emitters) if (e.loop) this.loop(e.id, e.sound, true, e.position, e.gain, e.refDistance);
  }

  stopVenue(): void {
    for (const id of [...this.loops.keys()]) this.loop(id, '', false);
    for (const s of this.shots) s.gain.disconnect();
    this.shots.clear();
    this.timed = [];
  }

  private spatial(at: Vec3, gain: number, ref: number): Spatial {
    const ctx = this.ctx!;
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = ref;
    panner.rolloffFactor = 1.5;
    panner.positionX.value = at[0];
    panner.positionY.value = at[1];
    panner.positionZ.value = at[2];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const g = ctx.createGain();
    filter.connect(g).connect(panner).connect(this.room);
    const s: Spatial = { panner, filter, gain: g, at, level: gain };
    this.muffle(s, true);
    return s;
  }

  private muffle(s: Spatial, now: boolean): void {
    const solid = occluders(this.ear, s.at, this.walls).filter((b) => b.max[1] > 2).length;
    const cutoff = solid ? 620 / solid : 18_000;
    const gain = s.level * (solid ? 0.5 : 1);
    const t = this.ctx!.currentTime;
    if (now) {
      s.filter.frequency.value = cutoff;
      s.gain.gain.value = gain;
    } else {
      s.filter.frequency.setTargetAtTime(cutoff, t, 0.12);
      s.gain.gain.setTargetAtTime(gain, t, 0.12);
    }
  }

  /** Starts or stops a named loop. Calling it every frame with the same value is free. */
  loop(id: string, name: string, on: boolean, at: Vec3 = this.ear, gain = 0.5, ref = 0.9): void {
    const existing = this.loops.get(id);
    if (!on) {
      if (!existing || !this.ctx) return;
      this.loops.delete(id);
      existing.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      existing.source.stop(this.ctx.currentTime + 0.2);
      return;
    }
    const buffer = this.buffers.get(name);
    if (existing || !this.ctx || !buffer) return;
    const s = this.spatial(at, gain, ref);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(s.filter);
    source.start(0, Math.random() * buffer.duration);
    this.loops.set(id, { ...s, source });
  }

  /** Centred tool or interface sound. */
  play(name: string, gain = 0.6): void {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !buffer) return;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(g).connect(this.front);
    source.start();
  }

  playAt(name: string, at: Vec3, gain = 0.6, ref = 1): void {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !buffer) return;
    const s = this.spatial(at, gain, ref);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    source.connect(s.filter);
    source.onended = () => {
      s.panner.disconnect();
      this.shots.delete(s);
    };
    source.start();
    this.shots.add(s);
  }

  update(dt: number, ear: Vec3, forward: Vec3, roomLevel: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.ear = ear;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = ear[0];
      l.positionY.value = ear[1];
      l.positionZ.value = ear[2];
      l.forwardX.value = forward[0];
      l.forwardY.value = forward[1];
      l.forwardZ.value = forward[2];
    }
    const level = roomLevel * (this.ctx.currentTime < this.duckUntil ? 0.35 : 1);
    if (level !== this.duckLevel) {
      this.duckLevel = level;
      this.fadeRoom(level, 0.45);
    }
    this.clock += dt;
    if (this.clock > 0.15) {
      this.clock = 0;
      for (const s of this.loops.values()) this.muffle(s, false);
      for (const s of this.shots) this.muffle(s, false);
    }
    for (const t of this.timed) {
      t.next -= dt;
      if (t.next > 0) continue;
      t.next = t.e.every![0] + Math.random() * (t.e.every![1] - t.e.every![0]);
      this.playAt(t.e.sound, t.e.position, t.e.gain, t.e.refDistance);
    }
  }
}
