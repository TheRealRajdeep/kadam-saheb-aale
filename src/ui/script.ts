import type { StationKey, VenueId } from '../contracts';

export type Speaker = 'vikram' | 'owner';
export interface Line { who: Speaker; text: string; ms: number; cue?: string }

export const GAME_TITLE = 'Kadam Saheb Aale!';
export const OFFICER = 'Vikram Kadam';

export interface VenueScript {
  name: string;
  place: string;
  assignment: string;
  ownerName: string;
  ownerPortrait: string;
  opening: Line[];
  licence: { holder: string; number: string; kind: string; validUntil: string };
}

/** Same words for every case in a venue, clean or not, so the greeting never gives anything away. */
export const VENUES: Record<VenueId, VenueScript> = {
  dhaba: {
    name: 'Mile 47 Dhaba',
    place: 'State highway, evening service',
    assignment: 'Routine visit. Check the service area, the kitchen behind it, the cold nook and the dry store.',
    ownerName: 'Owner, Mile 47',
    ownerPortrait: 'ui/dhaba-owner.webp',
    opening: [
      { who: 'owner', text: 'Two more rotis for table four! Haan ji, dinner?', ms: 3000, cue: 'arrive-dhaba' },
      { who: 'vikram', text: 'Namaste. Food Safety. I’m here for an inspection.', ms: 2800 },
      { who: 'owner', text: 'Achha. Raju, take the counter. I’ll show you around.', ms: 3000 },
      { who: 'vikram', text: 'Licence first, please.', ms: 1900 },
      { who: 'owner', text: 'Right here, saheb. Framed and everything.', ms: 2500, cue: 'paper' },
    ],
    licence: { holder: 'Mile 47 Dhaba', number: 'SIM / MH / 0047', kind: 'Eating house, 24 covers', validUntil: '31 MAR 2027' },
  },
  cafe: {
    name: 'Station Road Café',
    place: 'Mumbai, mid-morning',
    assignment: 'Routine visit. Check the till and pastry counter, the wash area and the prep room.',
    ownerName: 'Owner, Station Road',
    ownerPortrait: 'ui/cafe-owner.webp',
    opening: [
      { who: 'owner', text: 'One chai, one bun maska?', ms: 2400, cue: 'arrive-cafe' },
      { who: 'vikram', text: 'Food Safety. I’m here for an inspection.', ms: 2500 },
      { who: 'owner', text: 'Ah. So just the chai?', ms: 2100 },
      { who: 'vikram', text: 'Just the kitchen, thanks. After your licence.', ms: 2700 },
      { who: 'owner', text: 'Older than my knees. Still valid.', ms: 2500, cue: 'paper' },
    ],
    licence: { holder: 'Station Road Café', number: 'SIM / MH / 1958', kind: 'Bakery and eating house, 32 covers', validUntil: '30 JUN 2027' },
  },
};

/** "Saab, ₹2,000. Leave the paneer out?" */
export const offerLine = (amount: string, noun: string) => `Saab, ${amount}. Leave the ${noun} out?`;

/** Areas and standards only. Never a count of violations. */
export const AREA_HINT: Record<StationKey, string> = {
  pest: 'Look behind and beneath. Bring the torch.',
  hands: 'Run the tap, press the pump.',
  waste: 'Lid, rim and floor.',
  board: 'Read the prep log beside it.',
  storage: 'Open the door first.',
  date: 'Compare with the shift date.',
  water: 'Five-second cartridge screen.',
  paneer: 'Five-second starch drop.',
  chemicals: 'Where are the bottles, and what is below them?',
  display: 'Covered, or out in the open?',
};
