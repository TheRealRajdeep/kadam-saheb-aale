// Builds public/credits.txt from the pack's register plus everything downloaded for this build.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const art = ['lib.py', 'venue.py', 'props.py', 'props_base.py', 'rat.py'].map((f) => readFileSync(`tools/art/${f}`, 'utf8')).join('\n');
const pack = readFileSync('On-the-Record/Credits.txt', 'utf8').trim();
const models = readdirSync('.art/ph').filter((s) => art.includes(`"${s}"`)).map((s) => JSON.parse(readFileSync(`.art/ph/${s}/info.json`, 'utf8')));
const lines = models.map((m) => `${m.name}  /  ${m.authors.join(', ')}  /  ${m.url}`);
writeFileSync('public/credits.txt', `KADAM SAHEB AALE!   /   Source register

Original code, kitchens, evidence props, signage, labels and lighting bakes were made for this game.
Every sound is synthesised by tools/audio.py. No recordings were used.
Character portraits were supplied by the project owner.
The main menu illustration was generated with Google Gemini for this game.

Added Poly Haven models, CC0 1.0 (https://polyhaven.com/license). Reduced, rescaled, recombined and recompressed. The rat was rigged for this game.
${lines.join('\n')}

Added Poly Haven HDRIs, CC0 1.0. Used for baked light and as a defocused street backdrop.
Small Rural Road 02  /  Sergej Majboroda  /  https://polyhaven.com/a/small_rural_road_02
Palermo Sidewalk  /  Andreas Mischok  /  https://polyhaven.com/a/palermo_sidewalk

Fonts, SIL Open Font License 1.1. Licence texts sit beside the files in /fonts.
Eczar  /  Mukta  /  Courier Prime

Software
three.js, MIT  /  Basis Universal transcoder, Apache 2.0  /  meshoptimizer, MIT

------------------------------------------------------------
Supplied asset pack
------------------------------------------------------------
${pack}
`);
console.log(lines.length, 'added models credited');
