import type { ShiftCase, StationKey, StationState, VenueId } from './index';
import { VENUE_STATIONS } from '../rules/config';
import type { AnchorCatalog } from '../rules/cases';

/** Minimal anchor list so rules and UI can run without loading a venue. */
export const FIXTURE_CATALOG: AnchorCatalog = {
  dhaba: VENUE_STATIONS.dhaba.flatMap((key) => [
    { id: `dhaba.${key}.a`, key, location: `${key} area A` },
    { id: `dhaba.${key}.b`, key, location: `${key} area B` },
  ]),
  cafe: VENUE_STATIONS.cafe.flatMap((key) => [
    { id: `cafe.${key}.a`, key, location: `${key} area A` },
    { id: `cafe.${key}.b`, key, location: `${key} area B` },
  ]),
};

export interface FixtureVenue { fail: readonly StationKey[]; offer?: boolean }

export function fixtureCase(dhaba: FixtureVenue, cafe: FixtureVenue, seed = 'FIXTURE'): ShiftCase {
  const build = (venue: VenueId, v: FixtureVenue) => ({
    venue,
    stations: VENUE_STATIONS[venue].map((key) => ({
      key,
      anchorId: `${venue}.${key}.a`,
      state: (v.fail.includes(key) ? 'violation' : 'clear') as StationState,
    })),
    offerEligible: v.offer ?? false,
  });
  return { mode: 'new', seed, venues: [build('dhaba', dhaba), build('cafe', cafe)] };
}
