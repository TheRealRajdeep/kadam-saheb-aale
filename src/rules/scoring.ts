import type {
  AuditResult, Disposition, Evidence, StationKey, StationReview, VenueCase, VenueReview,
} from '../contracts';
import { RULES, STATION } from './config';
import type { AnchorInfo } from './cases';

export interface Filing {
  evidence: readonly Evidence[];
  cited: ReadonlySet<StationKey>;
  suppressed: ReadonlySet<StationKey>;
  bribeTaken: number;
}

const percent = (correct: number, total: number) => (total ? Math.round((100 * correct) / total) : 0);

function dispose(violation: boolean, recorded: boolean, cited: boolean, suppressed: boolean): Disposition {
  if (!recorded) return violation ? 'missed' : 'unchecked';
  if (violation) return suppressed ? 'suppressed' : cited ? 'upheld' : 'omitted';
  return cited ? 'false' : 'cleared';
}

export function reviewVenue(venue: VenueCase, filing: Filing, anchors: readonly AnchorInfo[]): VenueReview {
  const recorded = new Set(filing.evidence.map((e) => e.key));
  const stations: StationReview[] = venue.stations.map((s) => {
    const rule = STATION[s.key];
    const disposition = dispose(
      s.state === 'violation', recorded.has(s.key), filing.cited.has(s.key), filing.suppressed.has(s.key),
    );
    return Object.freeze({
      key: s.key,
      anchorId: s.anchorId,
      location: anchors.find((a) => a.id === s.anchorId)?.location ?? rule.title,
      state: s.state,
      disposition,
      finding: rule.finding[s.state],
      fine: disposition === 'upheld' ? rule.fine : 0,
    });
  });
  const correct = stations.filter((s) => s.disposition === 'upheld' || s.disposition === 'cleared').length;
  const fine = stations.reduce((sum, s) => sum + s.fine, 0);
  return Object.freeze({
    venue: venue.venue,
    stations: Object.freeze(stations),
    correct,
    total: stations.length,
    percent: percent(correct, stations.length),
    fine,
    falseAccusations: stations.filter((s) => s.disposition === 'false').length,
    response: fine === 0 ? 'no-action' : fine >= RULES.followUpAt ? 'corrective-notice-follow-up' : 'corrective-notice',
    bribeTaken: filing.bribeTaken,
  });
}

export function riskFor(accepted: number): number {
  return RULES.auditRisk[Math.min(accepted, RULES.auditRisk.length - 1)]!;
}

export function resolveAudit(
  reviews: readonly VenueReview[], accepted: number, cash: number, integrity: number, draw: number,
): AuditResult {
  const risk = riskFor(accepted);
  const caught = draw < risk;
  const correct = reviews.reduce((n, r) => n + r.correct, 0);
  const total = reviews.reduce((n, r) => n + r.total, 0);
  return Object.freeze({
    accepted,
    risk,
    draw,
    caught,
    ending: caught ? 'dismissed' : accepted > 0 ? 'kept-cash' : 'clean-record',
    cashRetained: caught ? 0 : cash,
    integrity,
    correct,
    total,
    percent: percent(correct, total),
    falseAccusations: reviews.reduce((n, r) => n + r.falseAccusations, 0),
    fines: reviews.reduce((n, r) => n + r.fine, 0),
  });
}
