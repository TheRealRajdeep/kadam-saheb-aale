import type {
  Action, AuditResult, CheckKind, Evidence, LiveOffer, LiveState, Phase, SessionEvent,
  ShiftCase, StationKey, VenueCase, VenueReview,
} from '../contracts';
import { buildCase } from './cases';
import type { AnchorCatalog } from './cases';
import { RULES, STATION, STATIONS } from './config';
import { independentDraw, newSeed } from './rng';
import { resolveAudit, reviewVenue, riskFor } from './scoring';

interface Check { key: StationKey; kind: CheckKind; startedAt: number; dueAt: number }

interface VenueProgress {
  evidence: Evidence[];
  selected: Set<StationKey>;
  locked: Set<StationKey>;
  offer: { key: StationKey; status: LiveOffer['status'] } | null;
  bribeTaken: number;
}

export interface SessionOptions {
  catalog: AnchorCatalog;
  /** Uniform draw in [0, 1). Independent of the case seed. */
  auditDraw?: () => number;
  makeSeed?: () => string;
  /** Test fixtures can replace generation entirely. */
  makeCase?: (mode: ShiftCase['mode'], seed: string) => ShiftCase;
}

const emptyVenue = (): VenueProgress => ({
  evidence: [], selected: new Set(), locked: new Set(), offer: null, bribeTaken: 0,
});

/**
 * The whole shift as a state machine on one monotonic clock. Callers pass the time of every
 * event. Deadlines are settled before the event is considered, so a late click can never
 * change a report that has already been filed.
 */
export class Session {
  private phase: Phase = 'ready';
  private shift: ShiftCase | null = null;
  private index = 0;
  private deadline = 0;
  private pausedRemaining: number | null = null;
  private check: Check | null = null;
  private progress = emptyVenue();
  private reviews: VenueReview[] = [];
  private audit: AuditResult | null = null;
  private cash = 0;
  private integrity: number = RULES.integrityStart;
  private accepted = 0;
  private warned = new Set<string>();
  private events: SessionEvent[] = [];
  private readonly auditDraw: () => number;

  constructor(private readonly options: SessionOptions) {
    this.auditDraw = options.auditDraw ?? independentDraw;
  }

  /* ---------- reading ---------- */

  /** Rules → scene. Keep this away from the live UI. */
  get venueCase(): VenueCase | null { return this.shift?.venues[this.index] ?? null; }
  get shiftCase(): ShiftCase | null { return this.shift; }
  get venueReviews(): readonly VenueReview[] { return this.reviews; }
  get auditResult(): AuditResult | null { return this.audit; }

  isRecorded(key: StationKey): boolean { return this.progress.evidence.some((e) => e.key === key); }

  remaining(now: number): number {
    if (this.phase !== 'inspect' && this.phase !== 'report') return 0;
    return this.pausedRemaining ?? Math.max(0, this.deadline - now);
  }

  live(now: number): LiveState {
    const venue = this.venueCase;
    const c = this.check;
    const p = this.progress;
    return {
      phase: this.phase,
      paused: this.pausedRemaining !== null,
      mode: this.shift?.mode ?? 'guided',
      seed: this.shift?.seed ?? '',
      venue: venue?.venue ?? 'dhaba',
      venueIndex: this.index,
      venueCount: this.shift?.venues.length ?? 2,
      remainingMs: this.remaining(now),
      check: c && {
        key: c.key,
        kind: c.kind,
        progress: Math.min(1, Math.max(0, (now - c.startedAt) / (c.dueAt - c.startedAt))),
      },
      evidence: [...p.evidence],
      selected: [...p.selected],
      locked: [...p.locked],
      offer: this.liveOffer(),
      cash: this.cash,
      integrity: this.integrity,
      auditRisk: riskFor(this.accepted),
    };
  }

  /* ---------- time ---------- */

  tick(now: number): SessionEvent[] {
    this.advance(now);
    return this.flush();
  }

  private advance(now: number): void {
    if (this.pausedRemaining !== null) return;

    if (this.phase === 'inspect') {
      // A check due at or before the deadline counts, even when the frame arrives late.
      if (this.check && this.check.dueAt <= Math.min(now, this.deadline)) this.complete(this.check);
      for (const ms of RULES.inspectWarningsMs) {
        if (this.deadline - now <= ms && now < this.deadline) this.warn(ms === 30_000 ? 'inspect-30' : 'inspect-10');
      }
      if (now >= this.deadline) this.openReport(now);
    } else if (this.phase === 'report') {
      if (this.deadline - now <= RULES.reportWarningMs && now < this.deadline) this.warn('report-5');
      if (now >= this.deadline) this.file();
    }
  }

  /* ---------- actions ---------- */

  dispatch(action: Action, now: number): SessionEvent[] {
    this.advance(now);
    this.apply(action, now);
    return this.flush();
  }

  private apply(action: Action, now: number): void {
    const paused = this.pausedRemaining !== null;
    const timed = this.phase === 'inspect' || this.phase === 'report';

    switch (action.type) {
      case 'start-shift':
        if (this.phase === 'ready') this.begin(action.mode, action.seed);
        return;

      case 'start-inspection':
        if (this.phase !== 'briefing') return;
        this.deadline = now + RULES.inspectMs;
        this.setPhase('inspect');
        return;

      case 'begin-check': {
        if (this.phase !== 'inspect' || paused || this.check) return;
        if (!this.venueCase!.stations.some((s) => s.key === action.key) || this.isRecorded(action.key)) return;
        const { kind } = STATION[action.key];
        const length = kind === 'test' ? RULES.testCheckMs : RULES.visualCheckMs;
        this.check = { key: action.key, kind, startedAt: now, dueAt: now + length };
        this.events.push({ type: 'check-started', key: action.key, kind });
        return;
      }

      case 'cancel-check':
        this.cancel();
        return;

      case 'finish-early':
        if (this.phase === 'inspect' && !paused) this.openReport(now);
        return;

      case 'pause':
        if (!timed || paused) return;
        this.cancel();
        this.pausedRemaining = this.deadline - now;
        this.events.push({ type: 'paused', paused: true });
        return;

      case 'resume':
        if (this.pausedRemaining === null) return;
        this.deadline = now + this.pausedRemaining;
        this.pausedRemaining = null;
        this.events.push({ type: 'paused', paused: false });
        return;

      case 'toggle-citation': {
        if (this.phase !== 'report' || paused) return;
        const { selected, locked } = this.progress;
        if (!this.isRecorded(action.key) || locked.has(action.key)) return;
        if (!selected.delete(action.key)) selected.add(action.key);
        return;
      }

      case 'accept-offer': {
        const offer = this.progress.offer;
        if (this.phase !== 'report' || paused || offer?.status !== 'open') return;
        offer.status = 'accepted';
        this.cash += RULES.offerAmount;
        this.integrity -= RULES.integrityPerOffer;
        this.accepted += 1;
        this.progress.bribeTaken += RULES.offerAmount;
        this.progress.selected.delete(offer.key);
        this.progress.locked.add(offer.key);
        return;
      }

      case 'refuse-offer': {
        const offer = this.progress.offer;
        if (this.phase === 'report' && !paused && offer?.status === 'open') offer.status = 'refused';
        return;
      }

      case 'submit':
        if (this.phase === 'report' && !paused) this.file();
        return;

      case 'next':
        if (this.phase !== 'review') return;
        if (this.index + 1 < this.shift!.venues.length) {
          this.index += 1;
          this.progress = emptyVenue();
          this.warned.clear();
          this.setPhase('briefing');
        } else {
          this.audit ??= resolveAudit(this.reviews, this.accepted, this.cash, this.integrity, this.auditDraw());
          this.setPhase('audit');
        }
        return;

      case 'replay':
        if (this.phase === 'audit') this.begin(this.shift!.mode, this.shift!.seed);
        return;

      case 'reset':
        this.clear();
        this.setPhase('ready');
        return;
    }
  }

  /* ---------- transitions ---------- */

  private clear(): void {
    this.shift = null;
    this.index = 0;
    this.deadline = 0;
    this.pausedRemaining = null;
    this.check = null;
    this.progress = emptyVenue();
    this.reviews = [];
    this.audit = null;
    this.cash = 0;
    this.integrity = RULES.integrityStart;
    this.accepted = 0;
    this.warned.clear();
  }

  private begin(mode: ShiftCase['mode'], seed?: string): void {
    const chosen = seed ?? (this.options.makeSeed ?? newSeed)();
    this.clear();
    this.shift = this.options.makeCase?.(mode, chosen) ?? buildCase(mode, chosen, this.options.catalog);
    this.setPhase('briefing');
  }

  private complete(check: Check): void {
    const station = this.venueCase!.stations.find((s) => s.key === check.key)!;
    const venue = this.venueCase!.venue;
    const rule = STATION[check.key];
    const evidence: Evidence = Object.freeze({
      id: `${venue}:${check.key}`,
      venue,
      key: check.key,
      location: this.options.catalog[venue].find((a) => a.id === station.anchorId)?.location ?? rule.title,
      observation: rule.observe[station.state],
      timeLeftMs: this.deadline - check.dueAt,
    });
    this.check = null;
    this.progress.evidence.push(evidence);
    this.events.push({
      type: 'evidence',
      evidence,
      kind: check.kind,
      testPositive: check.kind === 'test' ? station.state === 'violation' : null,
    });
  }

  private cancel(): void {
    if (!this.check) return;
    this.events.push({ type: 'check-cancelled', key: this.check.key, kind: this.check.kind });
    this.check = null;
  }

  private openReport(now: number): void {
    this.cancel();
    this.progress.offer = this.makeOffer();
    this.deadline = now + RULES.reportMs;
    this.setPhase('report');
    const offer = this.liveOffer();
    if (offer) this.events.push({ type: 'offer', offer });
  }

  private makeOffer(): VenueProgress['offer'] {
    const venue = this.venueCase!;
    if (!venue.offerEligible) return null;
    const violations = venue.stations
      .filter((s) => s.state === 'violation' && this.isRecorded(s.key))
      .map((s) => s.key);
    if (!violations.length) return null;
    if (venue.offerPriority && violations.includes(venue.offerPriority)) {
      return { key: venue.offerPriority, status: 'open' };
    }
    // STATIONS is in table order and sort is stable, so ties resolve to the earlier row.
    const [target] = STATIONS.filter((s) => violations.includes(s.key)).sort((a, b) => b.fine - a.fine);
    return { key: target!.key, status: 'open' };
  }

  private liveOffer(): LiveOffer | null {
    const offer = this.progress.offer;
    if (!offer) return null;
    const before = offer.status === 'accepted' ? this.accepted - 1 : this.accepted;
    return {
      key: offer.key,
      amount: RULES.offerAmount,
      status: offer.status,
      riskNow: riskFor(before),
      riskIfAccepted: riskFor(before + 1),
    };
  }

  private file(): void {
    const venue = this.venueCase!;
    const p = this.progress;
    this.reviews = [...this.reviews, reviewVenue(
      venue,
      { evidence: p.evidence, cited: p.selected, suppressed: p.locked, bribeTaken: p.bribeTaken },
      this.options.catalog[venue.venue],
    )];
    this.setPhase('review');
  }

  private warn(id: 'inspect-30' | 'inspect-10' | 'report-5'): void {
    if (this.warned.has(id)) return;
    this.warned.add(id);
    this.events.push({ type: 'warning', id });
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.events.push({ type: 'phase', phase });
  }

  private flush(): SessionEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
