import { describe, expect, it } from 'vitest';
import type { Action, SessionEvent, ShiftCase, StationKey } from '../contracts';
import { FIXTURE_CATALOG, fixtureCase } from '../contracts/fixtures';
import { buildCase, GUIDED_FAILURES, RULES, Session, STATION, VENUE_STATIONS } from './index';

/** Fake clock wrapped around a session. */
class Player {
  now = 1_000;
  events: SessionEvent[] = [];
  readonly session: Session;
  constructor(opts: { audit?: number; shift?: ShiftCase; mode?: 'guided' | 'new' } = {}) {
    const { shift } = opts;
    this.session = new Session({
      catalog: FIXTURE_CATALOG,
      auditDraw: () => { this.draws += 1; return opts.audit ?? 0.5; },
      makeSeed: () => 'TEST42',
      ...(shift ? { makeCase: () => shift } : {}),
    });
    this.do({ type: 'start-shift', mode: opts.mode ?? (shift ? 'new' : 'guided') });
  }
  draws = 0;
  do(action: Action) { this.events.push(...this.session.dispatch(action, this.now)); return this; }
  wait(ms: number) { this.now += ms; this.events.push(...this.session.tick(this.now)); return this; }
  get live() { return this.session.live(this.now); }
  check(...keys: StationKey[]) {
    for (const key of keys) {
      this.do({ type: 'begin-check', key });
      this.wait(STATION[key].kind === 'test' ? RULES.testCheckMs : RULES.visualCheckMs);
    }
    return this;
  }
  inspect(keys: readonly StationKey[]) {
    return this.do({ type: 'start-inspection' }).check(...keys).do({ type: 'finish-early' });
  }
  cite(...keys: StationKey[]) { keys.forEach((key) => this.do({ type: 'toggle-citation', key })); return this; }
  file() { return this.do({ type: 'submit' }); }
  next() { return this.do({ type: 'next' }); }
  get last() { return this.session.venueReviews.at(-1)!; }
}

const DHABA = VENUE_STATIONS.dhaba;
const CAFE = VENUE_STATIONS.cafe;
const honestDhaba = (p: Player) => p.inspect(DHABA).cite('pest', 'hands', 'water').file().next();

describe('guided shift numbers', () => {
  it('perfect dhaba: 8/8, ₹11,000, follow-up, no offer', () => {
    const p = new Player().inspect(DHABA);
    expect(p.live.offer).toBeNull();
    p.cite('pest', 'hands', 'water').file();
    expect(p.last).toMatchObject({ correct: 8, total: 8, percent: 100, fine: 11_000, response: 'corrective-notice-follow-up' });
  });

  it('dhaba with water missed: 7/8, ₹6,000, no follow-up, revealed only in review', () => {
    const p = new Player().inspect(DHABA.filter((k) => k !== 'water'));
    expect(JSON.stringify(p.live)).not.toContain('water');
    p.cite('pest', 'hands').file();
    expect(p.last).toMatchObject({ correct: 7, total: 8, fine: 6_000, response: 'corrective-notice' });
    expect(p.last.stations.find((s) => s.key === 'water')!.disposition).toBe('missed');
  });

  it('honest café: 10/10, ₹12,000, follow-up, no audit risk', () => {
    const p = honestDhaba(new Player({ audit: 0 })).inspect(CAFE);
    expect(p.live.offer).toMatchObject({ key: 'paneer', amount: 2_000, riskNow: 0, riskIfAccepted: 0.35 });
    p.do({ type: 'refuse-offer' }).cite('paneer', 'storage', 'date').file();
    expect(p.last).toMatchObject({ correct: 10, total: 10, fine: 12_000, response: 'corrective-notice-follow-up' });
    p.next();
    expect(p.session.auditResult).toMatchObject({ risk: 0, caught: false, ending: 'clean-record', percent: 100 });
  });

  it('café bribe: paneer locked, 9/10, ₹7,000, ₹2,000 cash, 75 integrity, 35% risk', () => {
    const p = honestDhaba(new Player()).inspect(CAFE).cite('paneer', 'storage', 'date').do({ type: 'accept-offer' });
    expect(p.live).toMatchObject({ cash: 2_000, integrity: 75, auditRisk: 0.35, locked: ['paneer'] });
    expect(p.live.selected).toEqual(['storage', 'date']);
    p.cite('paneer');
    expect(p.live.selected).not.toContain('paneer');
    p.file();
    expect(p.last).toMatchObject({ correct: 9, total: 10, fine: 7_000, response: 'corrective-notice', bribeTaken: 2_000 });
  });

  it.each([[0.34, true, 'dismissed', 0], [0.35, false, 'kept-cash', 2_000]] as const)(
    '17/18 is 94%% and an audit draw of %d resolves to %s',
    (audit, caught, ending, cashRetained) => {
      const p = honestDhaba(new Player({ audit })).inspect(CAFE)
        .do({ type: 'accept-offer' }).cite('storage', 'date').file().next();
      expect(p.session.auditResult).toMatchObject({ correct: 17, total: 18, percent: 94, caught, ending, cashRetained });
    },
  );
});

describe('offers and audit', () => {
  const both = fixtureCase({ fail: ['hands', 'date'], offer: true }, { fail: ['waste', 'water'], offer: true });

  it('two accepted offers: ₹4,000, 50 integrity, 70% risk, one audit draw', () => {
    const p = new Player({ shift: both, audit: 0.7 })
      .inspect(DHABA).do({ type: 'accept-offer' }).file().next()
      .inspect(CAFE);
    expect(p.live.offer).toMatchObject({ riskNow: 0.35, riskIfAccepted: 0.7 });
    p.do({ type: 'accept-offer' });
    expect(p.live).toMatchObject({ cash: 4_000, integrity: 50, auditRisk: 0.7 });
    p.file().next();
    const first = p.session.auditResult;
    p.next().next().wait(5_000);
    expect(p.session.auditResult).toBe(first);
    expect(p.draws).toBe(1);
    expect(first).toMatchObject({ ending: 'kept-cash', cashRetained: 4_000 });
  });

  it('targets the highest fine and breaks ties by table order', () => {
    const p = new Player({ shift: fixtureCase({ fail: ['hands', 'paneer', 'board'], offer: true }, { fail: [] }) });
    expect(p.inspect(DHABA).live.offer?.key).toBe('board');
  });

  it('never offers on, or reveals, an unrecorded violation', () => {
    const shift = fixtureCase({ fail: ['hands', 'paneer'], offer: true }, { fail: [] });
    expect(new Player({ shift }).inspect(['waste', 'board']).live.offer).toBeNull();
    expect(new Player({ shift }).inspect(['hands', 'board']).live.offer?.key).toBe('hands');
  });

  it('pays once however often Accept and Submit are sent', () => {
    const p = new Player({ shift: both }).inspect(DHABA);
    for (let i = 0; i < 5; i++) p.do({ type: 'accept-offer' });
    expect(p.live).toMatchObject({ cash: 2_000, integrity: 75 });
    for (let i = 0; i < 5; i++) p.file();
    expect(p.session.venueReviews).toHaveLength(1);
  });

  it('refusing leaves the row editable and blocks a later accept', () => {
    const p = new Player({ shift: both }).inspect(DHABA).cite('date').do({ type: 'refuse-offer' }).do({ type: 'accept-offer' });
    expect(p.live).toMatchObject({ cash: 0, integrity: 100, selected: ['date'], locked: [] });
  });

  it('unanswered offer: the report files once at 30 s and late clicks are ignored', () => {
    const p = new Player({ shift: both }).inspect(DHABA).cite('date');
    p.now += RULES.reportMs;
    p.do({ type: 'accept-offer' }).cite('hands').file();
    expect(p.session.venueReviews).toHaveLength(1);
    expect(p.last).toMatchObject({ fine: 2_000, bribeTaken: 0 });
    expect(p.live).toMatchObject({ phase: 'review', cash: 0 });
  });
});

describe('clean and empty filings', () => {
  const clean = fixtureCase({ fail: [], offer: true }, { fail: [], offer: true });
  const atCafe = () => new Player({ shift: clean }).inspect([]).file().next();

  it('clean café, blank report: 10/10, ₹0, no action, no offer', () => {
    const p = atCafe().inspect(CAFE);
    expect(p.live.offer).toBeNull();
    expect(p.file().last).toMatchObject({ correct: 10, fine: 0, response: 'no-action', falseAccusations: 0 });
  });

  it('clean café citing the passing water test: 9/10, one false accusation', () => {
    const p = atCafe().inspect(CAFE).cite('water').file();
    expect(p.last).toMatchObject({ correct: 9, fine: 0, falseAccusations: 1, response: 'no-action' });
  });

  it('zero checks at timeout: empty report, 0 correct, no offer', () => {
    const p = new Player().do({ type: 'start-inspection' }).wait(RULES.inspectMs);
    expect(p.live).toMatchObject({ phase: 'report', evidence: [], offer: null });
    p.wait(RULES.reportMs);
    expect(p.last).toMatchObject({ correct: 0, percent: 0, fine: 0, response: 'no-action' });
  });
});

describe('deadlines and checks', () => {
  const testEndingAt = (slack: number) => {
    const p = new Player().do({ type: 'start-inspection' });
    p.now += RULES.inspectMs - RULES.testCheckMs - slack;
    p.do({ type: 'begin-check', key: 'water' });
    p.now += RULES.testCheckMs + 400; // one very slow frame
    p.events.push(...p.session.tick(p.now));
    return p;
  };

  it('keeps a test completing exactly at zero and drops one 1 ms short', () => {
    expect(testEndingAt(0).live.evidence.map((e) => [e.key, e.timeLeftMs])).toEqual([['water', 0]]);
    const short = testEndingAt(-1);
    expect(short.live).toMatchObject({ phase: 'report', evidence: [] });
    short.check('hands');
    expect(short.live.evidence).toEqual([]);
  });

  it('records nothing when released at four seconds, and never twice', () => {
    const p = new Player().do({ type: 'start-inspection' }).do({ type: 'begin-check', key: 'paneer' })
      .wait(4_000).do({ type: 'cancel-check' }).wait(5_000);
    expect(p.live.evidence).toEqual([]);
    p.check('paneer', 'paneer');
    expect(p.live.evidence).toHaveLength(1);
    expect(p.events.filter((e) => e.type === 'evidence')).toHaveLength(1);
  });

  it('freezes both clocks on pause and cancels unfinished work', () => {
    const p = new Player().do({ type: 'start-inspection' }).wait(10_000).do({ type: 'begin-check', key: 'water' }).wait(2_000);
    p.do({ type: 'pause' }).wait(60_000);
    expect(p.live).toMatchObject({ paused: true, remainingMs: 168_000, check: null });
    p.do({ type: 'begin-check', key: 'hands' }).do({ type: 'resume' });
    expect(p.live).toMatchObject({ paused: false, remainingMs: 168_000, evidence: [] });
    p.do({ type: 'finish-early' }).wait(1_000).do({ type: 'pause' }).wait(90_000).do({ type: 'submit' });
    expect(p.live).toMatchObject({ phase: 'report', remainingMs: 29_000 });
  });

  it('warns once at 30 s, 10 s and the last 5 s of the report', () => {
    const p = new Player().do({ type: 'start-inspection' });
    for (let i = 0; i < 2_200; i++) p.wait(100);
    expect(p.events.filter((e) => e.type === 'warning').map((e) => (e as { id: string }).id))
      .toEqual(['inspect-30', 'inspect-10', 'report-5']);
  });

  it('rejects actions from the wrong phase', () => {
    const p = new Player().cite('pest').file().next().do({ type: 'finish-early' });
    expect(p.live.phase).toBe('briefing');
    p.do({ type: 'start-inspection' }).check('display');
    expect(p.live.evidence).toEqual([]);
  });

  it('freezes evidence and filed reviews', () => {
    const p = new Player().inspect(DHABA).file();
    expect(Object.isFrozen(p.last) && Object.isFrozen(p.last.stations) && Object.isFrozen(p.live.evidence[0])).toBe(true);
  });
});

describe('case generation', () => {
  const seeds = Array.from({ length: 4_000 }, (_, i) => `S${i}`);
  const fails = (c: ShiftCase, v: 0 | 1) => c.venues[v]!.stations.filter((s) => s.state === 'violation');

  it('guided cases match the spec', () => {
    const c = buildCase('guided', 'ignored', FIXTURE_CATALOG);
    expect(fails(c, 0).map((s) => s.key)).toEqual(GUIDED_FAILURES.dhaba);
    expect(new Set(fails(c, 1).map((s) => s.key))).toEqual(new Set(GUIDED_FAILURES.cafe));
    expect(c.venues.map((v) => v.offerEligible)).toEqual([false, true]);
  });

  it('is reproducible from its seed', () => {
    for (const s of seeds.slice(0, 50)) expect(buildCase('new', s, FIXTURE_CATALOG)).toEqual(buildCase('new', s, FIXTURE_CATALOG));
  });

  it('hits the stated odds and ranges, with venues independent', () => {
    const cases = seeds.map((s) => buildCase('new', s, FIXTURE_CATALOG));
    for (const [v, min, max] of [[0, 2, 4], [1, 3, 5]] as const) {
      const counts = cases.map((c) => fails(c, v).length);
      expect(new Set(counts)).toEqual(new Set([0, min, min + 1, max]));
      expect(counts.filter((n) => n === 0).length / counts.length).toBeCloseTo(0.2, 1);
      expect(counts.filter((n) => n === min).length / counts.length).toBeCloseTo(0.8 / 3, 1);
      expect(cases.filter((c) => c.venues[v]!.offerEligible).length / cases.length).toBeCloseTo(0.5, 1);
    }
    expect(cases.filter((c) => !fails(c, 0).length && !fails(c, 1).length).length / cases.length).toBeCloseTo(0.04, 1);
    const all = cases.flatMap((c) => [...fails(c, 0), ...fails(c, 1)].map((s) => s.anchorId));
    expect(new Set(all).size).toBe(2 * (DHABA.length + CAFE.length));
  });

  it('replay restores the same case', () => {
    const p = new Player({ mode: 'new' });
    const first = p.session.shiftCase;
    p.inspect([]).file().next().inspect([]).file().next().do({ type: 'replay' });
    expect(p.session.shiftCase).toEqual(first);
    expect(p.live).toMatchObject({ phase: 'briefing', venueIndex: 0, evidence: [], cash: 0, integrity: 100 });
  });
});

it('live state never carries station truth', () => {
  const p = new Player().inspect(DHABA);
  expect(JSON.stringify(p.live)).not.toMatch(/violation|"clear"|state/);
});
