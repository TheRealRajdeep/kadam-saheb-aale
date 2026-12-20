/**
 * Public contract between rules, world, venues and UI (checklist "Minimum handoff contract").
 * Nothing in LiveState may reveal the true state of a station before filing.
 */

export const STATION_KEYS = [
  'pest', 'hands', 'waste', 'board', 'storage',
  'date', 'water', 'paneer', 'chemicals', 'display',
] as const;
export type StationKey = (typeof STATION_KEYS)[number];

export const VENUE_IDS = ['dhaba', 'cafe'] as const;
export type VenueId = (typeof VENUE_IDS)[number];

export type StationState = 'clear' | 'violation';
export type CheckKind = 'visual' | 'test';
export type ShiftMode = 'guided' | 'new';

/** Rules → scene. One anchor and one state per station. Never handed to the live UI. */
export interface StationAssignment {
  key: StationKey;
  anchorId: string;
  state: StationState;
}

export interface VenueCase {
  venue: VenueId;
  stations: StationAssignment[];
  offerEligible: boolean;
  /** Station targeted first when recorded, overriding the fine order. */
  offerPriority?: StationKey;
}

export interface ShiftCase {
  mode: ShiftMode;
  seed: string;
  venues: VenueCase[];
}

/** Immutable once created. Deliberately carries no pass/fail flag. */
export interface Evidence {
  readonly id: string;
  readonly venue: VenueId;
  readonly key: StationKey;
  readonly location: string;
  readonly observation: string;
  readonly timeLeftMs: number;
}

export type Phase = 'ready' | 'briefing' | 'inspect' | 'report' | 'review' | 'audit';

export interface ActiveCheck {
  key: StationKey;
  kind: CheckKind;
  /** 0–1 */
  progress: number;
}

export interface LiveOffer {
  key: StationKey;
  amount: number;
  status: 'open' | 'accepted' | 'refused';
  riskNow: number;
  riskIfAccepted: number;
}

/** Rules → UI while a shift is running. Safe to render verbatim. */
export interface LiveState {
  phase: Phase;
  paused: boolean;
  mode: ShiftMode;
  seed: string;
  venue: VenueId;
  venueIndex: number;
  venueCount: number;
  remainingMs: number;
  check: ActiveCheck | null;
  evidence: readonly Evidence[];
  selected: readonly StationKey[];
  locked: readonly StationKey[];
  offer: LiveOffer | null;
  cash: number;
  integrity: number;
  auditRisk: number;
}

export type Disposition =
  | 'upheld'        // violation recorded and cited
  | 'cleared'       // compliant, recorded and left uncited
  | 'false'         // compliant but cited, rejected on review
  | 'omitted'       // violation recorded, not cited
  | 'suppressed'    // violation dropped for cash
  | 'missed'        // violation never recorded
  | 'unchecked';    // compliant, never recorded

export interface StationReview {
  key: StationKey;
  anchorId: string;
  location: string;
  state: StationState;
  disposition: Disposition;
  finding: string;
  fine: number;
}

export interface VenueReview {
  venue: VenueId;
  stations: readonly StationReview[];
  correct: number;
  total: number;
  percent: number;
  fine: number;
  falseAccusations: number;
  response: 'no-action' | 'corrective-notice' | 'corrective-notice-follow-up';
  bribeTaken: number;
}

export type Ending = 'dismissed' | 'kept-cash' | 'clean-record';

export interface AuditResult {
  accepted: number;
  risk: number;
  draw: number;
  caught: boolean;
  ending: Ending;
  cashRetained: number;
  integrity: number;
  correct: number;
  total: number;
  percent: number;
  falseAccusations: number;
  fines: number;
}

/** UI and world → rules. Every action carries a monotonic timestamp in ms. */
export type Action =
  | { type: 'start-shift'; mode: ShiftMode; seed?: string }
  | { type: 'start-inspection' }
  | { type: 'begin-check'; key: StationKey }
  | { type: 'cancel-check' }
  | { type: 'finish-early' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'toggle-citation'; key: StationKey }
  | { type: 'accept-offer' }
  | { type: 'refuse-offer' }
  | { type: 'submit' }
  | { type: 'next' }
  | { type: 'replay' }
  | { type: 'reset' };

export type SessionEvent =
  | { type: 'phase'; phase: Phase }
  | { type: 'check-started'; key: StationKey; kind: CheckKind }
  | { type: 'check-cancelled'; key: StationKey; kind: CheckKind }
  | { type: 'evidence'; evidence: Evidence; kind: CheckKind; testPositive: boolean | null }
  | { type: 'offer'; offer: LiveOffer }
  | { type: 'warning'; id: 'inspect-30' | 'inspect-10' | 'report-5' }
  | { type: 'paused'; paused: boolean };

/* ---------- Venue → world ---------- */

export type Vec3 = readonly [number, number, number];

export interface StationAnchor {
  id: string;
  key: StationKey;
  /** Human-readable area for notes, report and debrief. */
  location: string;
  position: Vec3;
  /** Rotation about +Y in radians. At 0 the prop faces +Z. */
  yaw: number;
  /** Point the reticle must hit, in anchor-local space. */
  target: Vec3;
  targetRadius: number;
  /** Inspection camera in anchor-local space. */
  camera: { position: Vec3; lookAt: Vec3; fov?: number };
}

export interface BoxCollider {
  name: string;
  min: Vec3;
  max: Vec3;
  /** Solid to walking. */
  walk?: boolean;
  /** Blocks the reticle and sound. */
  occlude?: boolean;
}

export interface SoundEmitter {
  id: string;
  sound: string;
  position: Vec3;
  gain: number;
  refDistance: number;
  /** Continuous loop, otherwise fired at random intervals in seconds. */
  loop?: boolean;
  every?: readonly [number, number];
}

export interface VenueLayout {
  id: VenueId;
  name: string;
  spawn: { position: Vec3; yaw: number };
  bounds: { min: Vec3; max: Vec3 };
  colliders: BoxCollider[];
  anchors: StationAnchor[];
  emitters: SoundEmitter[];
}
