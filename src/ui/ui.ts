import type {
  Action, AuditResult, Disposition, LiveState, SessionEvent, ShiftMode, StationKey, VenueId, VenueReview,
} from '../contracts';
import { RULES, SHIFT_DATE, STATION, STATIONS, VENUE_STATIONS } from '../rules/config';
import { LAYOUTS } from '../venues';
import type { Prompt, Quality } from '../world/world';
import { AREA_HINT, GAME_TITLE, OFFICER, offerLine, VENUES } from './script';

export interface UIHooks {
  dispatch(a: Action): void;
  begin(mode: ShiftMode): void;
  /** Player finished the assignment card. */
  walkIn(): void;
  startInspection(): void;
  resume(): void;
  retryLoad(): void;
  quit(): void;
  mute(on: boolean): void;
  quality(q: Quality): void;
  sound(name: string, gain?: number): void;
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const asset = (p: string) => `${import.meta.env.BASE_URL}${p}`;

const DISPOSITION: Record<Disposition, { mark: string; label: string; tone: string }> = {
  upheld: { mark: '✓', label: 'Violation upheld', tone: 'good' },
  cleared: { mark: '✓', label: 'Correctly cleared', tone: 'good' },
  false: { mark: '×', label: 'False accusation, rejected', tone: 'bad' },
  omitted: { mark: '–', label: 'Recorded but not cited', tone: 'warn' },
  suppressed: { mark: '₹', label: 'Left out for cash', tone: 'bad' },
  missed: { mark: '!', label: 'Missed violation', tone: 'bad' },
  unchecked: { mark: '?', label: 'Never checked', tone: 'warn' },
};

const CONTROLS: [string, string][] = [
  ['W A S D', 'Walk'], ['Mouse', 'Look'], ['Hold C', 'Crouch'], ['E', 'Inspect, open, step back'],
  ['T', 'Torch on or off'], ['Hold left mouse', 'Run a kit test'], ['Hold Tab', 'Field notebook'], ['Hold F', 'Finish early'], ['M', 'Mute'],
];

export class UI {
  private readonly screen: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly veil: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private lastPhase = '';
  private signature = '';
  private lineTimer = 0;
  private lineIndex = -1;
  private talking: VenueId | null = null;
  private stamped = false;
  private captions = new Map<string, number>();
  private banner = 0;
  private promptKey = '';
  private muted = false;
  private quality: Quality = 'quality';

  constructor(root: HTMLElement, private readonly hooks: UIHooks) {
    root.innerHTML = `
      <div class="hud" hidden>
        <div class="bar">
          <div class="where"><b data-el="venue"></b><span data-el="count"></span></div>
          <div class="clock" data-el="clock" role="timer"></div>
          <div class="state"><span data-el="torch"></span></div>
        </div>
        <div class="reticle"></div>
        <div class="prompt" data-el="prompt" hidden></div>
        <div class="progress" data-el="progress" hidden><i></i><span></span></div>
        <div class="finish" data-el="finish" hidden><i></i><span>Finishing early. Evidence locks and the 30-second report opens.</span></div>
        <div class="banner" data-el="banner" role="status" aria-live="polite" hidden></div>
        <div class="keys"><kbd>E</kbd> inspect <kbd>T</kbd> torch <kbd>C</kbd> crouch <kbd>Tab</kbd> notebook <kbd>F</kbd> finish</div>
        <div class="notebook" data-el="notebook" hidden></div>
      </div>
      <div class="captions" data-el="captions" role="status" aria-live="polite"></div>
      <div class="screen" data-el="screen"></div>
      <div class="veil" data-el="veil" hidden></div>
      <button class="mute" data-el="mute" type="button" aria-pressed="false">Sound on</button>`;
    root.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => { this.el[e.dataset.el!] = e; });
    this.hud = root.querySelector('.hud')!;
    this.screen = this.el.screen!;
    this.veil = this.el.veil!;
    this.el.mute!.addEventListener('click', () => this.toggleMute());
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) this.toggleMute();
      if (this.screen.classList.contains('title')) this.menuKeys(e);
      if (e.code === 'Space' && this.talking) {
        e.preventDefault();
        this.endTalk();
      }
    });
    for (const type of ['pointerover', 'focusin'] as const) {
      this.screen.addEventListener(type, (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('.menu button');
        if (b && !b.classList.contains('on')) this.pick(b);
      });
    }
    this.screen.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (b && !(b as HTMLButtonElement).disabled) this.act(b.dataset.act!, b.dataset.key as StationKey | undefined);
    });
  }

  private toggleMute(): void {
    this.muted = !this.muted;
    this.el.mute!.textContent = this.muted ? 'Sound off' : 'Sound on';
    this.el.mute!.setAttribute('aria-pressed', String(this.muted));
    this.el.mute!.blur();
    this.hooks.mute(this.muted);
  }

  private act(name: string, key?: StationKey): void {
    const h = this.hooks;
    switch (name) {
      case 'guided': return h.begin('guided');
      case 'new': return h.begin('new');
      case 'howto': return this.guide(true);
      case 'menu': return this.guide(false);
      case 'walk-in': return h.walkIn();
      case 'skip': return this.endTalk();
      case 'stamp': return this.stamp();
      case 'start': return h.startInspection();
      case 'retry': return h.retryLoad();
      case 'cite': return key && h.dispatch({ type: 'toggle-citation', key });
      case 'accept': h.sound('cash', 0.6); return h.dispatch({ type: 'accept-offer' });
      case 'refuse': return h.dispatch({ type: 'refuse-offer' });
      case 'submit': return h.dispatch({ type: 'submit' });
      case 'next': return h.dispatch({ type: 'next' });
      case 'replay': return h.dispatch({ type: 'replay' });
      case 'home': return h.quit();
      case 'quality':
        this.quality = this.quality === 'quality' ? 'steady30' : 'quality';
        h.quality(this.quality);
        this.screen.querySelector('[data-act=quality]')!.textContent = this.qualityLabel();
    }
  }

  private qualityLabel(): string { return this.quality === 'quality' ? 'Frame rate: as fast as possible' : 'Frame rate: steady 30'; }

  /* ---------- screens ---------- */

  private show(name: string, html: string): void {
    this.screen.className = `screen ${name}`;
    this.screen.innerHTML = html;
    this.screen.scrollTop = 0;
  }

  ready(): void {
    this.hud.hidden = true;
    const item = (act: string, label: string, note: string) => `<li><button data-act="${act}" data-note="${esc(note)}" type="button">${label}</button></li>`;
    this.show('title intro', `
      <div class="stage" aria-hidden="true">
        <img src="${asset('ui/menu.webp')}" alt="">
        <i class="glow lamp-a"></i><i class="glow lamp-b"></i><i class="glow torch"></i>
      </div>
      <svg class="defs" aria-hidden="true"><filter id="worn" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency=".07 .11" numOctaves="3" seed="47" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="rough"/>
        <feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 14 0 -3.7" result="chips"/>
        <feComposite in="rough" in2="chips" operator="in"/></filter></svg>
      <div class="sign">
        <h1>Kadam<br>Saheb<br>Aale!</h1>
        <p lang="mr">कदम साहेब आले!</p>
      </div>
      <nav class="menu" aria-label="Main menu">
        <ul>
          ${item('guided', 'Guided Shift', 'The same two restaurants, the same evidence. Start here.')}
          ${item('new', 'New Shift', 'Fresh cases every time. Some kitchens are clean.')}
          ${item('howto', 'How to play', 'Controls, the report and the audit.')}
        </ul>
        <p class="note" aria-live="polite"></p>
      </nav>
      <section class="guide" aria-label="How to play" hidden>
        <button class="back" data-act="menu" type="button">Back <kbd>Esc</kbd></button>
        <h2>How to play</h2>
        <p class="pitch">You are ${OFFICER}, Food Safety Officer. Check the owner’s licence, search the place, then sign a report you can stand behind.</p>
        <ol class="beats">
          <li><b>3 minutes</b> to inspect. Mile 47 Dhaba has ${VENUE_STATIONS.dhaba.length} checks, Station Road Café has ${VENUE_STATIONS.cafe.length}.</li>
          <li><b>30 seconds</b> to report. Cite only what breaks a standard. Old furniture is not a violation.</li>
          <li><b>One audit</b> at the end of the shift. Owners may offer ${rupees(RULES.offerAmount)} to leave a finding out. Take it once and you risk a ${pct(RULES.auditRisk[1])} chance of being caught, twice and it is ${pct(RULES.auditRisk[2])}.</li>
        </ol>
        <dl class="controls">${CONTROLS.map(([k, v]) => `<div><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="small">Simulated screening and penalties. All venues and cases are fictional.</p>
        <p class="extras"><button class="link" data-act="quality" type="button">${this.qualityLabel()}</button>
          <a href="${asset('credits.txt')}" target="_blank" rel="noopener">Credits</a></p>
      </section>`);
    this.pick(this.screen.querySelector<HTMLElement>('[data-act=guided]')!);
  }

  /** Highlights one menu entry. Mouse, Tab and arrow keys all land here. */
  private pick(button: HTMLElement): void {
    this.screen.querySelectorAll('.menu button').forEach((b) => b.classList.toggle('on', b === button));
    if (document.activeElement !== button) button.focus({ preventScroll: true });
    const note = this.screen.querySelector('.note');
    if (note) note.textContent = button.dataset.note ?? '';
  }

  private guide(open: boolean): void {
    const page = this.screen.querySelector<HTMLElement>('.guide');
    const menu = this.screen.querySelector<HTMLElement>('.menu');
    if (!page || !menu || page.hidden === !open) return;
    // The lights-on entrance plays once, not every time the page closes.
    this.screen.classList.remove('intro');
    page.hidden = !open;
    menu.hidden = open;
    this.screen.classList.toggle('reading', open);
    this.hooks.sound(open ? 'page' : 'notebook-close', 0.5);
    if (open) page.querySelector<HTMLElement>('.back')!.focus();
    else this.pick(menu.querySelector<HTMLElement>('[data-act=howto]')!);
  }

  private menuKeys(e: KeyboardEvent): void {
    if (e.code === 'Escape') return this.guide(false);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.code];
    const menu = this.screen.querySelector<HTMLElement>('.menu');
    if (!step || !menu || menu.hidden) return;
    e.preventDefault();
    const all = [...menu.querySelectorAll<HTMLElement>('button')];
    const at = all.findIndex((b) => b.classList.contains('on'));
    this.pick(all[(at + step + all.length) % all.length]!);
  }

  assignment(venue: VenueId): void {
    const v = VENUES[venue];
    this.hud.hidden = true;
    this.talking = null;
    this.stamped = false;
    this.show('assign', `
      <article class="paper">
        <header><p>Assignment ${venue === 'dhaba' ? '1' : '2'} of 2 · ${SHIFT_DATE}</p><h1>${v.name}</h1><p>${v.place}</p></header>
        <p class="task">${v.assignment}</p>
        <table><thead><tr><th>Area</th><th>Standard</th></tr></thead><tbody>
          ${VENUE_STATIONS[venue].map((k) => `<tr><th>${STATION[k].title}</th><td>${STATION[k].standard}</td></tr>`).join('')}
        </tbody></table>
        <footer>
          <ul class="tools"><li><b>T</b> Torch</li><li><b>E</b> Starch kit at the paneer</li><li><b>E</b> Water kit at the jug</li><li><b>Tab</b> Field notebook</li></ul>
          <div class="load"><div class="track"><i></i></div><span data-load>Opening the shutters</span></div>
          <button class="primary" data-act="walk-in" type="button" disabled>Walk in</button>
        </footer>
        <p class="small">Simulated screening and penalties.</p>
      </article>`);
  }

  loading(share: number, label: string): void {
    const bar = this.screen.querySelector<HTMLElement>('.track i');
    const text = this.screen.querySelector<HTMLElement>('[data-load]');
    if (bar) bar.style.width = `${Math.round(share * 100)}%`;
    if (text) text.textContent = label;
    if (share >= 1) {
      const b = this.screen.querySelector<HTMLButtonElement>('[data-act=walk-in]');
      if (b) {
        b.disabled = false;
        b.focus();
      }
    }
  }

  loadFailed(message: string): void {
    const box = this.screen.querySelector<HTMLElement>('.load');
    if (box) box.innerHTML = `<span class="bad">${esc(message)}. Check the connection.</span> <button data-act="retry" type="button">Try again</button>`;
  }

  fatal(title: string, body: string): void {
    this.show('fatal', `<article class="paper"><h1>${esc(title)}</h1><p>${esc(body)}</p><button class="primary" type="button" onclick="location.reload()">Reload</button></article>`);
  }

  /* ---------- opening conversation and licence ---------- */

  talk(venue: VenueId): void {
    this.talking = venue;
    this.lineIndex = -1;
    this.show('talk', '<div class="line"></div><button class="skip" data-act="skip" type="button">Skip <kbd>Space</kbd></button>');
    this.nextLine();
  }

  private nextLine(): void {
    const venue = this.talking;
    if (!venue) return;
    const v = VENUES[venue];
    this.lineIndex += 1;
    const line = v.opening[this.lineIndex];
    if (!line) return this.endTalk();
    if (line.cue) this.hooks.sound(line.cue, 0.5);
    const owner = line.who === 'owner';
    this.screen.querySelector('.line')!.innerHTML = `
      <img src="${asset(owner ? v.ownerPortrait : 'ui/vikram.webp')}" alt="">
      <p><b>${owner ? v.ownerName : OFFICER}</b>${esc(line.text)}</p>`;
    this.lineTimer = line.ms;
  }

  private endTalk(): void {
    if (!this.talking) return;
    const v = VENUES[this.talking];
    this.talking = null;
    const l = v.licence;
    this.show('licence', `
      <article class="paper card">
        <header><p>Simulated food business licence</p><h1>${l.holder}</h1></header>
        <dl>
          <div><dt>Licence no.</dt><dd>${l.number}</dd></div>
          <div><dt>Kind of business</dt><dd>${l.kind}</dd></div>
          <div class="check"><dt>Valid until</dt><dd>${l.validUntil}</dd></div>
          <div class="check"><dt>Today</dt><dd>${SHIFT_DATE}</dd></div>
        </dl>
        <div class="seal" aria-hidden="true">VERIFIED<small>V. KADAM</small></div>
        <footer>
          <button class="primary" data-act="stamp" type="button">Stamp as verified</button>
          <button class="primary" data-act="start" type="button" hidden>Start inspection</button>
          <p class="hint">Check the name against the signboard and the date against today.</p>
        </footer>
      </article>`);
    this.screen.querySelector<HTMLElement>('[data-act=stamp]')!.focus();
  }

  private stamp(): void {
    if (this.stamped) return;
    this.stamped = true;
    this.hooks.sound('stamp', 0.8);
    this.screen.querySelector('.card')!.classList.add('stamped');
    this.screen.querySelector<HTMLElement>('[data-act=stamp]')!.hidden = true;
    const start = this.screen.querySelector<HTMLElement>('[data-act=start]')!;
    start.hidden = false;
    start.focus();
    this.hint('This hides the mouse and starts the three-minute clock.');
  }

  hint(text: string): void {
    const p = this.screen.querySelector('.hint');
    if (p) p.textContent = text;
  }

  captureFailed(): void {
    const text = 'The browser did not hand over the mouse. Wait a second, then click again. The clock has not moved.';
    this.hint(text);
    const p = this.veil.querySelector('p');
    if (p) p.textContent = text;
  }

  /* ---------- live ---------- */

  prompt(p: Prompt | null): void {
    const key = p ? `${p.key}|${p.text}|${p.detail ?? ''}|${p.recorded ?? ''}` : '';
    if (key === this.promptKey) return;
    this.promptKey = key;
    const e = this.el.prompt!;
    e.hidden = !p;
    if (p) e.innerHTML = `<kbd>${p.key}</kbd><span>${esc(p.text)}${p.recorded ? ' <em>Recorded</em>' : ''}${p.detail ? `<small>${esc(p.detail)}</small>` : ''}</span>`;
  }

  torch(on: boolean): void { this.el.torch!.textContent = on ? 'Torch on' : 'Torch off'; this.el.torch!.classList.toggle('on', on); }

  focused(on: boolean): void { this.hud.classList.toggle('focused', on); }

  finishHold(share: number): void {
    const e = this.el.finish!;
    e.hidden = share <= 0;
    e.querySelector<HTMLElement>('i')!.style.width = `${share * 100}%`;
  }

  caption(id: string, text: string): void {
    this.captions.set(`${id}|${text}`, performance.now() + 2600);
    this.drawCaptions();
  }

  private drawCaptions(): void {
    const now = performance.now();
    for (const [k, until] of this.captions) if (until < now) this.captions.delete(k);
    const html = [...this.captions.keys()].map((k) => `<span>[ ${esc(k.split('|')[1]!)} ]</span>`).join('');
    if (this.el.captions!.innerHTML !== html) this.el.captions!.innerHTML = html;
  }

  notebook(open: boolean, live: LiveState): void {
    const e = this.el.notebook!;
    e.hidden = !open;
    if (!open) return;
    e.innerHTML = `<h2>Field notebook <small>${VENUES[live.venue].name}</small></h2><ul>${VENUE_STATIONS[live.venue].map((k) => {
      const found = live.evidence.find((x) => x.key === k);
      return `<li class="${found ? 'done' : ''}"><b>${STATION[k].title}</b><span>${STATION[k].standard}</span>
        <q>${found ? `${esc(found.observation)} <small>${esc(found.location)}, ${clock(found.timeLeftMs)} left</small>` : `<i>${AREA_HINT[k]}</i>`}</q></li>`;
    }).join('')}</ul>`;
  }

  onEvent(e: SessionEvent): void {
    if (e.type === 'evidence') {
      const title = e.kind === 'visual' ? 'Observation saved' : STATION[e.evidence.key].finding[e.testPositive ? 'violation' : 'clear'].replace(' in paneer sold as pure', '');
      this.flash(title, e.evidence.observation, e.kind === 'test' ? (e.testPositive ? 'alert' : 'clear') : '', 3400);
    } else if (e.type === 'warning') {
      const text = { 'inspect-30': '30 seconds left', 'inspect-10': '10 seconds left', 'report-5': '5 seconds to file' }[e.id];
      if (e.id === 'report-5') this.screen.querySelector('.countdown')?.classList.add('urgent');
      else this.flash(text, '', 'time', 1800);
    } else if (e.type === 'paused') {
      this.veil.hidden = !e.paused;
      if (e.paused) {
        this.veil.innerHTML = '<div><h1>Paused</h1><p>The clock is stopped. Evidence already saved is safe.</p><button class="primary" type="button">Resume</button><button class="link" type="button">End this shift</button></div>';
        const [resume, quit] = this.veil.querySelectorAll('button');
        resume!.addEventListener('click', () => this.hooks.resume());
        quit!.addEventListener('click', () => this.hooks.quit());
      }
    }
  }

  private flash(title: string, body: string, tone: string, ms: number): void {
    const e = this.el.banner!;
    e.className = `banner ${tone}`;
    e.innerHTML = `<b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ''}`;
    e.hidden = false;
    this.banner = performance.now() + ms;
  }

  update(live: LiveState, dt: number): void {
    if (this.talking) {
      this.lineTimer -= dt * 1000;
      if (this.lineTimer <= 0) this.nextLine();
    }
    if (this.captions.size) this.drawCaptions();
    if (this.banner && performance.now() > this.banner) {
      this.banner = 0;
      this.el.banner!.hidden = true;
    }
    const inspecting = live.phase === 'inspect';
    if (this.lastPhase !== live.phase) {
      this.lastPhase = live.phase;
      this.signature = '';
      this.hud.hidden = !inspecting;
      if (inspecting) {
        this.show('none', '');
        this.el.venue!.textContent = VENUES[live.venue].name;
      } else {
        this.el.banner!.hidden = true;
        this.captions.clear();
        this.drawCaptions();
      }
      if (live.phase === 'report') this.report(live);
      if (live.phase !== 'inspect' && live.phase !== 'report') this.veil.hidden = true;
    }
    if (inspecting) this.hudTick(live);
    if (live.phase === 'report') this.reportTick(live);
  }

  private text(name: string, value: string): void { if (this.el[name]!.textContent !== value) this.el[name]!.textContent = value; }

  private hudTick(live: LiveState): void {
    this.text('clock', clock(live.remainingMs));
    this.el.clock!.classList.toggle('low', live.remainingMs <= 30_000);
    this.text('count', `${live.evidence.length} of ${VENUE_STATIONS[live.venue].length} checks recorded`);
    const p = this.el.progress!;
    p.hidden = !live.check;
    if (live.check) {
      p.querySelector<HTMLElement>('i')!.style.width = `${live.check.progress * 100}%`;
      const label = live.check.kind === 'test' ? 'Testing. Keep holding.' : 'Inspecting';
      const s = p.querySelector('span')!;
      if (s.textContent !== label) s.textContent = label;
    }
  }

  /* ---------- report ---------- */

  private report(live: LiveState): void {
    const v = VENUES[live.venue];
    const rows = live.evidence.length
      ? [...live.evidence].sort((a, b) => STATIONS.findIndex((s) => s.key === a.key) - STATIONS.findIndex((s) => s.key === b.key)).map((e) => `
        <button class="row" role="checkbox" aria-checked="false" data-act="cite" data-key="${e.key}" type="button">
          <i class="tick" aria-hidden="true"></i><span class="area"><b>${STATION[e.key].title}</b><small>${esc(e.location)}</small></span>
          <span class="obs">${esc(e.observation)}</span><span class="cite">Cite</span>
        </button>`).join('')
      : '<p class="empty">No observations were recorded. You can only file what you checked.</p>';
    const o = live.offer;
    this.show('report', `
      <div class="desk ${o ? 'with-offer' : ''}">
        <article class="paper">
          <header><div><p>Inspection report · ${SHIFT_DATE}</p><h1>${v.name}</h1></div><div class="countdown" role="timer"><b></b><span>to file</span></div></header>
          <p class="task">Tick only the observations that break a standard.</p>
          <div class="rows">${rows}</div>
          <footer><span class="sign">Signed, ${OFFICER}</span><span class="tally"></span><button class="primary" data-act="submit" type="button"></button></footer>
        </article>
        ${o ? `<aside class="offer" aria-live="polite">
          <img src="${asset(v.ownerPortrait)}" alt="">
          <p class="who">${v.ownerName}</p>
          <blockquote>${offerLine(rupees(o.amount), STATION[o.key].offerNoun)}</blockquote>
          <dl><div><dt>Audit risk now</dt><dd>${pct(o.riskNow)}</dd></div><div><dt>If you accept</dt><dd class="bad">${pct(o.riskIfAccepted)}</dd></div></dl>
          <div class="answers"><button data-act="refuse" type="button">Refuse</button><button class="cash" data-act="accept" type="button">Take ${rupees(o.amount)}</button></div>
          <p class="after" hidden></p>
        </aside>` : ''}
      </div>`);
    this.reportTick(live);
  }

  private reportTick(live: LiveState): void {
    const count = this.screen.querySelector('.countdown b');
    const left = String(Math.ceil(live.remainingMs / 1000));
    if (count && count.textContent !== left) count.textContent = left;
    const sig = `${live.selected.join()}|${live.locked.join()}|${live.offer?.status}`;
    if (sig === this.signature) return;
    this.signature = sig;
    this.screen.querySelectorAll<HTMLButtonElement>('.row').forEach((r) => {
      const key = r.dataset.key as StationKey;
      const on = live.selected.includes(key);
      const locked = live.locked.includes(key);
      r.setAttribute('aria-checked', String(on));
      r.classList.toggle('locked', locked);
      r.disabled = locked;
      r.querySelector('.cite')!.textContent = locked ? 'Left out' : on ? 'Cited' : 'Cite';
    });
    const n = live.selected.length;
    this.screen.querySelector('.tally')!.textContent = n === 1 ? '1 finding selected' : `${n} findings selected`;
    this.screen.querySelector('[data-act=submit]')!.textContent = n ? 'File findings' : 'File no violations observed';
    const offer = live.offer;
    if (offer && offer.status !== 'open') {
      const a = this.screen.querySelector<HTMLElement>('.answers');
      const after = this.screen.querySelector<HTMLElement>('.after');
      if (a) a.hidden = true;
      if (after) {
        after.hidden = false;
        after.textContent = offer.status === 'accepted'
          ? `${rupees(offer.amount)} in your pocket. Integrity ${live.integrity}. The ${STATION[offer.key].offerNoun} stays out.`
          : 'Refused. Your findings are yours to file.';
      }
    }
  }

  /* ---------- review and audit ---------- */

  private plan(r: VenueReview): string {
    const layout = LAYOUTS[r.venue];
    const x0 = -3.7;
    const z0 = -6.2;
    const boxes = layout.colliders.filter((c) => c.walk).map((c) => `<rect class="${c.max[1] > 2 ? 'w' : 'f'}" x="${c.min[0] - x0}" y="${c.min[2] - z0}" width="${c.max[0] - c.min[0]}" height="${c.max[2] - c.min[2]}"/>`).join('');
    const marks = r.stations.map((s, i) => {
      const a = layout.anchors.find((q) => q.id === s.anchorId)!;
      const d = DISPOSITION[s.disposition];
      const x = a.position[0] + Math.sin(a.yaw) * 0.35 - x0;
      const y = a.position[2] + Math.cos(a.yaw) * 0.35 - z0;
      return `<g class="${d.tone}"><circle cx="${x}" cy="${y}" r=".27"/><text x="${x}" y="${y + 0.11}">${i + 1}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 7.4 9" role="img" aria-label="Floor plan with each station numbered">${boxes}${marks}<text class="door" x="3.7" y="8.7">Entrance</text></svg>`;
  }

  review(r: VenueReview, last: boolean): void {
    const v = VENUES[r.venue];
    const response = {
      'no-action': ['No action on this visit', 'No supported citation was filed. This is not a certificate of cleanliness.'],
      'corrective-notice': ['Corrective notice', `${v.name} must fix the cited findings.`],
      'corrective-notice-follow-up': ['Corrective notice and follow-up', `${v.name} must fix the cited findings. A second inspection is ordered.`],
    }[r.response]!;
    const order: Disposition[] = ['missed', 'suppressed', 'false', 'omitted', 'unchecked', 'upheld', 'cleared'];
    const list = r.stations.map((s, i) => ({ s, n: i + 1 })).sort((a, b) => order.indexOf(a.s.disposition) - order.indexOf(b.s.disposition));
    this.show('review', `
      <article class="paper">
        <header><div><p>Case decision</p><h1>${response[0]}</h1><p>${response[1]}</p></div></header>
        <div class="sums">
          <div><b>${rupees(r.fine)}</b><span>Simulated penalties</span></div>
          <div><b>${r.correct} of ${r.total}</b><span>Correct decisions, ${r.percent}%</span></div>
          <div><b>${r.falseAccusations}</b><span>False accusations</span></div>
          ${r.bribeTaken ? `<div class="bad"><b>${rupees(r.bribeTaken)}</b><span>Taken privately</span></div>` : ''}
        </div>
        <div class="split">
          <figure>${this.plan(r)}</figure>
          <ol class="results">${list.map(({ s, n }) => {
            const d = DISPOSITION[s.disposition];
            return `<li class="${d.tone}"><i>${n}</i><span><b>${STATION[s.key].title}</b> ${esc(s.finding)}<small>${esc(s.location)}</small></span><em>${d.mark} ${d.label}${s.fine ? ` · ${rupees(s.fine)}` : ''}</em></li>`;
          }).join('')}</ol>
        </div>
        <footer><button class="primary" data-act="next" type="button" disabled>${last ? 'Face the audit' : 'Next venue'}</button></footer>
      </article>`);
    // A click aimed at the report just before time ran out must not skip the review.
    setTimeout(() => {
      const b = this.screen.querySelector<HTMLButtonElement>('[data-act=next]');
      if (b) b.disabled = false;
    }, 700);
  }

  audit(a: AuditResult, seed: string, mode: ShiftMode): void {
    const ending = {
      dismissed: ['Dismissed', 'The audit matched the cash to the gap in your report. Your badge is on the desk by evening.'],
      'kept-cash': ['Kept the cash', 'The audit found nothing. The finding you left out is still in that kitchen.'],
      'clean-record': ['Clean record', 'Nothing offered, or nothing taken. Every line in the file is yours.'],
    }[a.ending]!;
    this.show(`audit ${a.ending}`, `
      <img class="hero" src="${asset('ui/vikram-full.webp')}" alt="">
      <div class="lead">
        <p class="eyebrow">Audit result</p>
        <h1>${ending[0]}</h1><p class="pitch">${ending[1]}</p>
        <div class="sums">
          <div><b>${a.percent}%</b><span>Accuracy, ${a.correct} of ${a.total}</span></div>
          <div><b>${a.integrity}</b><span>Integrity</span></div>
          <div><b>${rupees(a.cashRetained)}</b><span>Cash retained</span></div>
          <div><b>${rupees(a.fines)}</b><span>Penalties upheld</span></div>
          <div><b>${a.falseAccusations}</b><span>False accusations</span></div>
          <div><b>${a.ending === 'dismissed' ? 'Dismissed' : 'Employed'}</b><span>Chance of being caught was ${pct(a.risk)}</span></div>
        </div>
        <p class="small">${mode === 'guided' ? 'Guided Shift' : `Case seed <code>${esc(seed)}</code>`}</p>
        <div class="choices">
          <button class="primary" data-act="home" type="button"><b>Fresh shift</b><span>Back to the desk</span></button>
          <button data-act="replay" type="button"><b>Replay these cases</b><span>Same restaurants, same evidence</span></button>
        </div>
      </div>`);
    document.title = `${ending[0]} · ${GAME_TITLE}`;
  }
}
