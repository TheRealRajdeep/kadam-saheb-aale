import type { Action, SessionEvent, ShiftMode } from '../contracts';
import { Session } from '../rules';
import { UI } from '../ui/ui';
import { GAME_TITLE } from '../ui/script';
import { CATALOG } from '../venues';
import { World } from '../world/world';
import type { Quality } from '../world/world';
import '../ui/style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const params = new URLSearchParams(location.search);
const session = new Session({ catalog: CATALOG });

let world: World | null = null;
let pace: Quality = 'quality';
let loadTicket = 0;

const ui = new UI(document.querySelector<HTMLElement>('#ui')!, {
  dispatch,
  begin,
  walkIn: () => {
    if (!world) return;
    world.audio.unlock();
    world.roomLevel = 0.3;
    world.startSound();
    ui.talk(session.live(performance.now()).venue);
  },
  startInspection: () => void world?.capture(),
  resume: () => {
    const live = session.live(performance.now());
    if (live.phase === 'inspect') void world?.capture();
    else dispatch({ type: 'resume' });
  },
  retryLoad: () => void loadVenue(),
  quit: () => {
    world?.release();
    dispatch({ type: 'reset' });
  },
  mute: (on) => world?.audio.setMuted(on),
  quality: (q) => { pace = q; },
  sound: (name, gain) => world?.audio.play(name, gain),
});

function begin(mode: ShiftMode): void {
  world?.audio.unlock();
  const seed = params.get('seed');
  dispatch(seed && mode === 'new' ? { type: 'start-shift', mode, seed: seed.toUpperCase() } : { type: 'start-shift', mode });
}

function dispatch(action: Action): void {
  handle(session.dispatch(action, performance.now()));
}

function handle(events: SessionEvent[]): void {
  for (const e of events) {
    const live = session.live(performance.now());
    if (world) world.live = live;
    world?.onEvent(e);
    ui.onEvent(e);
    if (e.type !== 'phase') continue;
    if (world) world.roomLevel = e.phase === 'inspect' ? 1 : e.phase === 'briefing' ? 0.3 : 0;
    if (e.phase === 'ready') {
      document.title = GAME_TITLE;
      loadTicket += 1;
      world?.unload();
      ui.ready();
    } else if (e.phase === 'briefing') {
      document.title = GAME_TITLE;
      void loadVenue();
    } else if (e.phase === 'review') {
      world?.release();
      ui.review(session.venueReviews.at(-1)!, live.venueIndex === live.venueCount - 1);
    } else if (e.phase === 'audit') {
      world?.unload();
      ui.audit(session.auditResult!, live.seed, live.mode);
    }
  }
}

async function loadVenue(): Promise<void> {
  const venue = session.venueCase;
  if (!venue || !world) return;
  const ticket = ++loadTicket;
  ui.assignment(venue.venue);
  try {
    await world.load(venue, (share, label) => { if (ticket === loadTicket) ui.loading(share, label); });
    await world.audio.ready;
  } catch (e) {
    console.error(e);
    if (ticket === loadTicket) ui.loadFailed(e instanceof Error ? e.message : 'Loading failed');
  }
}

/** Freeze both clocks whenever the player cannot see the game. */
function interrupt(): void {
  const live = session.live(performance.now());
  if ((live.phase === 'inspect' || live.phase === 'report') && !live.paused) {
    dispatch({ type: 'pause' });
    world?.release();
  }
}

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (pace === 'steady30' && now - last < 31) return;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  handle(session.tick(performance.now()));
  const live = session.live(performance.now());
  if (world) {
    world.live = live;
    world.frame(dt);
  }
  ui.update(live, dt);
}

async function boot(): Promise<void> {
  await Promise.allSettled(['700 40px Mukta', '500 40px Mukta', '400 40px Mukta', '700 40px "Courier Prime"', '600 40px Eczar'].map((f) => document.fonts.load(f, 'Aआ')));
  ui.ready();
  if (!document.createElement('canvas').getContext('webgl2')) {
    ui.fatal('This browser cannot draw the game', `${GAME_TITLE} needs WebGL 2. Turn on hardware acceleration, or open it in a current desktop Chrome or Edge.`);
    return;
  }
  try {
    world = new World(canvas, {
      dispatch,
      prompt: (p) => ui.prompt(p),
      caption: (id, text) => ui.caption(id, text),
      torch: (on) => ui.torch(on),
      finishHold: (s) => ui.finishHold(s),
      focused: (on) => ui.focused(on),
      notebook: (open) => ui.notebook(open, session.live(performance.now())),
      captured: () => {
        const live = session.live(performance.now());
        if (live.phase === 'briefing') dispatch({ type: 'start-inspection' });
        else if (live.paused) dispatch({ type: 'resume' });
        else if (live.phase !== 'inspect') world?.release();
      },
      captureFailed: () => ui.captureFailed(),
      interrupted: interrupt,
    });
  } catch (e) {
    console.error(e);
    ui.fatal('The 3D view did not start', 'Close other heavy tabs, check that hardware acceleration is on, then reload.');
    return;
  }
  addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    interrupt();
    ui.fatal('The graphics driver reset', 'The 3D view was lost. Reload to start the shift again.');
  });
  requestAnimationFrame(frame);
  if (params.has('debug')) Object.assign(window, { __game: { session, world, ui, dispatch } });
}

void boot();
