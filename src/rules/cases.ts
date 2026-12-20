import { VENUE_IDS } from '../contracts';
import type { ShiftCase, ShiftMode, StationKey, VenueCase, VenueId } from '../contracts';
import { GUIDED_FAILURES, RULES, VENUE_STATIONS } from './config';
import { int, pick, sample, stream } from './rng';

export interface AnchorInfo { id: string; key: StationKey; location: string }
export type AnchorCatalog = Record<VenueId, readonly AnchorInfo[]>;

export const GUIDED_SEED = 'GUIDED';

function anchorsFor(catalog: AnchorCatalog, venue: VenueId, key: StationKey): AnchorInfo[] {
  const found = catalog[venue].filter((a) => a.key === key);
  if (!found.length) throw new Error(`No anchor for ${venue}/${key}`);
  return found;
}

function guidedVenue(venue: VenueId, catalog: AnchorCatalog): VenueCase {
  const failures = GUIDED_FAILURES[venue];
  const stations = VENUE_STATIONS[venue].map((key) => ({
    key,
    anchorId: anchorsFor(catalog, venue, key)[0]!.id,
    state: failures.includes(key) ? ('violation' as const) : ('clear' as const),
  }));
  return venue === 'cafe'
    ? { venue, stations, offerEligible: true, offerPriority: 'paneer' }
    : { venue, stations, offerEligible: false };
}

function seededVenue(seed: string, venue: VenueId, catalog: AnchorCatalog): VenueCase {
  // Separate streams: changing placement or offers never changes which stations fail.
  const states = stream(seed, venue, 'state');
  const placement = stream(seed, venue, 'placement');
  const offers = stream(seed, venue, 'offer');

  const keys = VENUE_STATIONS[venue];
  const clean = states() < RULES.cleanVenueChance;
  const [min, max] = RULES.failureCount[venue];
  const failures = clean ? [] : sample(states, keys, int(states, min, max));

  return {
    venue,
    stations: keys.map((key) => ({
      key,
      anchorId: pick(placement, anchorsFor(catalog, venue, key)).id,
      state: failures.includes(key) ? ('violation' as const) : ('clear' as const),
    })),
    offerEligible: offers() < RULES.offerChance,
  };
}

export function buildCase(mode: ShiftMode, seed: string, catalog: AnchorCatalog): ShiftCase {
  return {
    mode,
    seed: mode === 'guided' ? GUIDED_SEED : seed,
    venues: VENUE_IDS.map((v) => (mode === 'guided' ? guidedVenue(v, catalog) : seededVenue(seed, v, catalog))),
  };
}
