import type { CheckKind, StationKey, StationState, VenueId } from '../contracts';

/** Every balance value in the game lives here (spec §1 "Tuning defaults"). */
export const RULES = {
  inspectMs: 180_000,
  reportMs: 30_000,
  visualCheckMs: 1_000,
  testCheckMs: 5_000,
  finishHoldMs: 1_000,
  reachM: 1.8,
  inspectWarningsMs: [30_000, 10_000] as const,
  reportWarningMs: 5_000,
  cleanVenueChance: 0.2,
  offerChance: 0.5,
  failureCount: { dhaba: [2, 4], cafe: [3, 5] } as Record<VenueId, readonly [number, number]>,
  offerAmount: 2_000,
  integrityStart: 100,
  integrityPerOffer: 25,
  /** Indexed by number of accepted offers across the shift. */
  auditRisk: [0, 0.35, 0.7] as const,
  followUpAt: 10_000,
} as const;

/** Printed on every shift document and label in the world. */
export const SHIFT_DATE = '20 DEC 2026';
export const USE_BY: Record<StationState, string> = { clear: '23 DEC 2026', violation: '17 DEC 2026' };

export interface StationRule {
  key: StationKey;
  title: string;
  kind: CheckKind;
  fine: number;
  standard: string;
  /** Reticle prompt. Identical for both states. */
  prompt: string;
  observe: Record<StationState, string>;
  /** Shown only after filing. */
  finding: Record<StationState, string>;
  /** Completes "Leave the ___ out?" */
  offerNoun: string;
}

/** Table order in spec §3. It also breaks offer ties. */
export const STATIONS: readonly StationRule[] = [
  {
    key: 'pest', title: 'Dry store', kind: 'visual', fine: 5_000, prompt: 'Inspect the gap',
    standard: 'Dry goods are kept in intact sacks. No pests and no droppings.',
    observe: {
      clear: 'Sacks whole, bare floor behind them.',
      violation: 'Torn sack, dark droppings on the floor behind it.',
    },
    finding: { clear: 'Intact sacks, clean floor', violation: 'Rat and droppings beside a torn sack' },
    offerNoun: 'rat',
  },
  {
    key: 'hands', title: 'Handwash point', kind: 'visual', fine: 1_000, prompt: 'Check the handwash point',
    standard: 'The handwash sink has running water and soap.',
    observe: {
      clear: 'Tap runs. Pump gives soap.',
      violation: 'Tap runs. Pump draws air, bottle empty. No other sink.',
    },
    finding: { clear: 'Soap dispenses, tap runs', violation: 'Empty dispenser at the only handwash sink' },
    offerNoun: 'soap',
  },
  {
    key: 'waste', title: 'Kitchen bin', kind: 'visual', fine: 1_000, prompt: 'Inspect the bin',
    standard: 'Waste stays inside a covered bin, off the preparation floor.',
    observe: {
      clear: 'Lid down. Floor around the bin is bare.',
      violation: 'Lid off. Scraps over the rim and across the prep floor.',
    },
    finding: { clear: 'Closed lid, waste contained', violation: 'Overflowing scraps on the prep floor' },
    offerNoun: 'bin',
  },
  {
    key: 'board', title: 'Cutting board', kind: 'visual', fine: 5_000, prompt: 'Check the board and prep log',
    standard: 'Raw meat and salad use separate boards, or the board is washed in between.',
    observe: {
      clear: 'Two boards out. Log: chicken on red, salad on green.',
      violation: 'One board out. Log: chicken 18:05, salad 18:20, wash column blank.',
    },
    finding: { clear: 'Separate boards for raw meat and salad', violation: 'Same board for raw meat then salad, not cleaned' },
    offerNoun: 'board',
  },
  {
    key: 'storage', title: 'Fridge', kind: 'visual', fine: 5_000, prompt: 'Inspect the shelves',
    standard: 'Raw meat is sealed and stored below cooked or ready-to-eat food.',
    observe: {
      clear: 'Lidded raw chicken on the bottom shelf, cooked food above.',
      violation: 'Raw chicken tray above open chutney. Liquid running down.',
    },
    finding: { clear: 'Sealed raw meat below cooked food', violation: 'Raw juices dripping onto ready-to-eat food' },
    offerNoun: 'fridge',
  },
  {
    key: 'date', title: 'Ingredient tub', kind: 'visual', fine: 2_000, prompt: 'Read the label',
    standard: 'Food in use is within its use-by date.',
    observe: {
      clear: `Shift date ${SHIFT_DATE}. Use by ${USE_BY.clear}.`,
      violation: `Shift date ${SHIFT_DATE}. Use by ${USE_BY.violation}.`,
    },
    finding: { clear: 'Within its use-by date', violation: 'Past its use-by date' },
    offerNoun: 'curd tub',
  },
  {
    key: 'water', title: 'Drinking water', kind: 'test', fine: 5_000, prompt: 'Open the water kit',
    standard: 'Drinking water passes the screening cartridge.',
    observe: { clear: 'Cartridge reads SCREEN CLEAR.', violation: 'Cartridge reads CONTAMINATION ALERT.' },
    finding: { clear: 'Screen clear', violation: 'Contamination alert' },
    offerNoun: 'water',
  },
  {
    key: 'paneer', title: 'Paneer', kind: 'test', fine: 5_000, prompt: 'Open the starch kit',
    standard: 'Paneer sold as pure contains no added starch.',
    observe: { clear: 'Sample stayed amber. No starch detected.', violation: 'Sample turned blue. Starch detected.' },
    finding: { clear: 'No starch detected', violation: 'Starch detected in paneer sold as pure' },
    offerNoun: 'paneer',
  },
  {
    key: 'chemicals', title: 'Cleaning supplies', kind: 'visual', fine: 5_000, prompt: 'Check the cleaning supplies',
    standard: 'Cleaning products are closed and kept in their own cabinet, away from food.',
    observe: {
      clear: 'Bottles capped, in the marked cleaning cabinet. No food nearby.',
      violation: 'Bottle on its side above an open food tray. Liquid dripping in.',
    },
    finding: { clear: 'Separate closed cleaning cabinet', violation: 'Leaking cleaner over open food' },
    offerNoun: 'cleaner',
  },
  {
    key: 'display', title: 'Pastry case', kind: 'visual', fine: 2_000, prompt: 'Inspect the pastry case',
    standard: 'Ready-to-eat food on display is covered or behind glass.',
    observe: {
      clear: 'Pastries inside the case, glass shut.',
      violation: 'Pastry tray out on the counter, uncovered. Flies landing.',
    },
    finding: { clear: 'Food protected behind glass', violation: 'Flies landing on exposed pastries' },
    offerNoun: 'pastries',
  },
];

export const STATION: Record<StationKey, StationRule> = Object.fromEntries(
  STATIONS.map((s) => [s.key, s]),
) as Record<StationKey, StationRule>;

export const VENUE_STATIONS: Record<VenueId, readonly StationKey[]> = {
  dhaba: STATIONS.slice(0, 8).map((s) => s.key),
  cafe: STATIONS.map((s) => s.key),
};

export const GUIDED_FAILURES: Record<VenueId, readonly StationKey[]> = {
  dhaba: ['pest', 'hands', 'water'],
  cafe: ['paneer', 'storage', 'date'],
};
