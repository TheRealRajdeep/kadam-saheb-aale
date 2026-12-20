// Authors both venue layouts. Output JSON is the single source for Blender, colliders and gameplay anchors.
// Metres, Y up, floor at y=0, spawn faces -Z. Anchor yaw is rotation about +Y; at 0 the prop faces +Z.
import { writeFileSync } from 'node:fs';

const PI = Math.PI;
const wall = (name, x0, x1, z0, z1, y1 = 3.5) => ({ name, min: [x0, 0, z0], max: [x1, y1, z1], walk: true, occlude: true });
const solid = (name, x0, x1, z0, z1, y1) => ({ name, min: [x0, 0, z0], max: [x1, y1, z1], walk: true, occlude: true });
const soft = (name, x0, x1, z0, z1, y1) => ({ name, min: [x0, 0, z0], max: [x1, y1, z1], walk: true });
const slab = (name, x0, x1, z0, z1, y0, y1) => ({ name, min: [x0, y0, z0], max: [x1, y1, z1], occlude: true });

// Inspection cameras and reticle targets, shared by station type so both states always read the same way.
const VIEW = {
  pest: { target: [0, 0.02, 0.02], targetRadius: 0.3, camera: { position: [0, 0.6, 1.0], lookAt: [0, 0.06, 0] } },
  pestRack: { target: [0, 0.02, 0.1], targetRadius: 0.42, camera: { position: [0, 0.5, 1.15], lookAt: [0, 0.05, 0] } },
  hands: { target: [0, 1.0, 0.05], targetRadius: 0.5, camera: { position: [0.02, 1.5, 0.72], lookAt: [0, 0.97, -0.12], fov: 46 } },
  waste: { target: [0, 0.5, 0], targetRadius: 0.42, camera: { position: [0.12, 1.3, 0.95], lookAt: [0, 0.38, 0.05], fov: 48 } },
  board: { target: [0, 0.06, 0], targetRadius: 0.36, camera: { position: [0, 0.6, 0.5], lookAt: [0, 0.06, -0.06], fov: 48 } },
  storage: { target: [0, 1.0, 0.2], targetRadius: 0.55, camera: { position: [-0.06, 1.28, 1.02], lookAt: [0, 0.84, 0], fov: 50 } },
  storageLow: { target: [0, 0.48, 0.2], targetRadius: 0.42, camera: { position: [-0.04, 0.82, 0.98], lookAt: [0, 0.4, 0], fov: 50 } },
  date: { target: [0, 0.1, 0.05], targetRadius: 0.24, camera: { position: [0, 0.2, 0.46], lookAt: [0, 0.1, 0.02], fov: 40 } },
  water: { target: [-0.06, 0.11, 0.02], targetRadius: 0.3, camera: { position: [-0.17, 0.42, 0.52], lookAt: [-0.17, 0.07, 0], fov: 44 } },
  paneer: { target: [-0.06, 0.04, 0], targetRadius: 0.3, camera: { position: [-0.15, 0.44, 0.44], lookAt: [-0.15, 0.03, 0.01], fov: 44 } },
  chemicals: { target: [0, 1.0, 0.1], targetRadius: 0.55, camera: { position: [0, 1.4, 1.12], lookAt: [0, 0.95, 0], fov: 50 } },
  display: { target: [0.45, 1.1, 0.15], targetRadius: 0.8, camera: { position: [0.5, 1.5, 1.15], lookAt: [0.42, 1.05, 0.05], fov: 48 } },
};
const anchor = (id, key, location, position, yaw, view = key) => ({ id, key, location, position, yaw, ...VIEW[view] });

const dhaba = {
  id: 'dhaba',
  name: 'Mile 47 Dhaba',
  spawn: { position: [0.35, 0, 3.7], yaw: 0 },
  bounds: { min: [-3.6, 0, -5.8], max: [3.6, 3.5, 4.4] },
  doorway: [-2.95, -2.0],
  boh: { x: [-3.17, 1.3], z: [-5.9, -2.68], height: 2.85 },
  colliders: [
    wall('wall-left', -3.6, -3.13, -2.7, 0.75), wall('wall-right', 3.13, 3.6, -2.7, 0.75),
    wall('back-wall-west', -3.6, -2.95, -2.7, -2.44), wall('back-wall-east', -2.0, 3.6, -2.7, -2.44),
    slab('door-lintel', -2.95, -2.0, -2.7, -2.44, 2.12, 3.5),
    wall('boh-left', -3.6, -3.13, -6.2, -2.7), wall('boh-right', 1.26, 1.7, -6.2, -2.7), wall('boh-far', -3.6, 1.7, -6.3, -5.86),
    solid('kitchen-counter', -2.03, 0.61, -0.75, 0.01, 0.92), solid('side-counter', 1.57, 2.71, -0.81, -0.12, 0.92),
    solid('range-table', -1.19, 1.19, -2.46, -1.95, 1.0), solid('wash-station', 1.59, 2.99, -2.46, -1.74, 0.9),
    soft('dining-table', -2.24, -1.1, 1.04, 1.74, 0.76), soft('chair-left', -2.8, -2.3, 1.24, 1.74, 0.76), soft('chair-right', -1.1, -0.6, 1.22, 1.72, 0.76),
    soft('charpoy', 0.86, 2.66, 1.02, 1.92, 0.5),
    solid('prep-table', -1.4, 0.5, -5.9, -5.17, 0.9), solid('fridge', 0.56, 1.3, -3.66, -2.94, 1.75),
    solid('nook-table', 0.62, 1.3, -4.62, -3.84, 0.9), solid('rack', -1.28, -0.16, -3.2, -2.7, 1.8),
    soft('sacks-west', -3.17, -2.62, -5.15, -4.15, 0.68), soft('sacks-corner', 0.66, 1.3, -5.86, -4.86, 0.68),
    soft('gas-cylinder', -3.17, -2.8, -3.75, -3.3, 0.64),
  ],
  anchors: [
    anchor('dhaba.pest.store', 'pest', 'Dry store, west wall', [-2.88, 0, -4.65], PI / 2),
    anchor('dhaba.pest.corner', 'pest', 'Dry store, back corner', [0.98, 0, -5.36], -PI / 2),
    anchor('dhaba.hands.sink', 'hands', 'Handwash sink, service area', [2.29, 0, -2.07], 0),
    anchor('dhaba.waste.exit', 'waste', 'Beside the back exit', [-1.74, 0, -5.5], 0),
    anchor('dhaba.waste.door', 'waste', 'Inside the kitchen door', [-1.6, 0, -3.06], PI),
    anchor('dhaba.board.counter', 'board', 'Service counter, kitchen side', [-0.2, 0.922, -0.4], PI),
    anchor('dhaba.board.prep', 'board', 'Kitchen prep table', [-0.92, 0.902, -5.48], 0),
    anchor('dhaba.storage.fridge', 'storage', 'Cold nook fridge', [0.92, 0, -3.3], -PI / 2),
    anchor('dhaba.date.counter', 'date', 'Service counter, kitchen side', [0.41, 0.922, -0.46], PI),
    anchor('dhaba.date.rack', 'date', 'Kitchen rack', [-0.72, 1.183, -3.02], PI),
    anchor('dhaba.water.counter', 'water', 'Side counter', [2.34, 0.922, -0.4], 0),
    anchor('dhaba.water.table', 'water', 'Dining table', [-1.6, 0.757, 1.32], 0),
    anchor('dhaba.paneer.nook', 'paneer', 'Cold nook table', [0.93, 0.902, -4.16], -PI / 2),
    anchor('dhaba.paneer.prep', 'paneer', 'Kitchen prep table', [0.2, 0.902, -5.48], 0),
  ],
  emitters: [
    { id: 'fridge', sound: 'fridge-hum', position: [0.95, 0.5, -3.3], gain: 0.5, refDistance: 0.9, loop: true },
    { id: 'burner', sound: 'burner', position: [-1.15, 1.1, -0.4], gain: 0.28, refDistance: 0.8, loop: true },
    { id: 'lid', sound: 'lid-rattle', position: [-1.4, 1.3, -0.4], gain: 0.35, refDistance: 1, every: [7, 15] },
    { id: 'plates', sound: 'steel-clink', position: [-1.67, 0.9, 1.4], gain: 0.3, refDistance: 1.2, every: [5, 12] },
    { id: 'road', sound: 'road', position: [0, 1, 11], gain: 0.8, refDistance: 5, loop: true },
    { id: 'truck', sound: 'truck-pass', position: [0, 1, 11], gain: 0.8, refDistance: 5, every: [16, 34] },
    { id: 'clock', sound: 'clock-tick', position: [0, 2.2, -2.35], gain: 0.16, refDistance: 0.6, loop: true },
  ],
};

const cafe = {
  id: 'cafe',
  name: 'Station Road Café',
  spawn: { position: [0.0, 0, 3.7], yaw: 0 },
  bounds: { min: [-3.6, 0, -5.8], max: [3.6, 3.5, 4.4] },
  doorway: [1.95, 2.9],
  boh: { x: [-1.3, 3.17], z: [-5.9, -2.68], height: 2.95 },
  colliders: [
    wall('wall-left', -3.6, -3.13, -2.7, 0.75), wall('wall-right', 3.13, 3.6, -2.7, 0.75),
    wall('back-wall-west', -3.6, 1.95, -2.7, -2.44), wall('back-wall-east', 2.9, 3.6, -2.7, -2.44),
    slab('door-lintel', 1.95, 2.9, -2.7, -2.44, 2.12, 3.5),
    wall('boh-left', -1.7, -1.26, -6.2, -2.7), wall('boh-right', 3.13, 3.6, -6.2, -2.7), wall('boh-far', -1.7, 3.6, -6.3, -5.86),
    solid('pastry-counter', -0.73, 1.57, -0.65, 0.11, 0.92), slab('pastry-glass', -0.58, 1.07, -0.58, 0.04, 0.92, 1.55),
    solid('till-counter', -2.13, -0.97, -0.65, 0.07, 0.91), solid('kitchen-counter', -1.76, 0.88, -2.46, -1.63, 0.92),
    soft('table-west', -2.24, -1.4, 1.18, 1.96, 0.76), soft('table-east', 1.53, 2.37, 1.28, 2.06, 0.76),
    soft('chair-1', -2.72, -2.28, 1.42, 1.86, 0.87), soft('chair-2', -1.36, -0.92, 1.42, 1.86, 0.87),
    soft('chair-3', 1.05, 1.49, 1.42, 1.86, 0.87), soft('chair-4', 2.41, 2.85, 1.42, 1.86, 0.87),
    solid('wash-station', 2.5, 3.17, -4.85, -3.45, 0.9), solid('cleaning-cabinet', 2.62, 3.17, -5.86, -4.95, 0.85),
    solid('prep-counter', -0.24, 1.92, -5.9, -5.17, 0.9), solid('under-counter-fridge', -0.98, -0.26, -5.9, -5.17, 0.9),
    solid('flour-rack', -1.3, -0.8, -4.66, -3.54, 1.8), solid('near-rack', -1.1, 0.0, -3.2, -2.7, 1.8),
    solid('near-cabinet', 0.14, 1.06, -3.22, -2.7, 0.85),
  ],
  anchors: [
    anchor('cafe.pest.rack', 'pest', 'Flour tins, west wall', [-1.04, 0, -4.1], PI / 2, 'pestRack'),
    anchor('cafe.pest.near', 'pest', 'Flour tins, door side', [-0.55, 0, -2.96], PI, 'pestRack'),
    anchor('cafe.hands.sink', 'hands', 'Wash area sink', [2.81, 0, -4.15], -PI / 2),
    anchor('cafe.waste.far', 'waste', 'End of the prep counter', [2.22, 0, -5.52], 0),
    anchor('cafe.waste.door', 'waste', 'Inside the kitchen door', [1.45, 0, -3.06], PI),
    anchor('cafe.board.prep', 'board', 'Prep counter', [0.2, 0.902, -5.48], 0),
    anchor('cafe.board.counter', 'board', 'Counter behind the pastry case', [-0.02, 0.922, -1.97], 0),
    anchor('cafe.storage.fridge', 'storage', 'Under-counter fridge', [-0.62, 0, -5.53], 0, 'storageLow'),
    anchor('cafe.date.prep', 'date', 'Prep counter', [1.66, 0.902, -5.44], 0),
    anchor('cafe.date.rack', 'date', 'Flour rack shelf', [-1.06, 1.183, -4.1], PI / 2),
    anchor('cafe.water.till', 'water', 'Till counter', [-1.72, 0.912, -0.16], 0),
    anchor('cafe.water.table', 'water', 'Dining table', [-2.03, 0.765, 1.47], 0),
    anchor('cafe.paneer.prep', 'paneer', 'Prep counter', [1.14, 0.902, -5.48], 0),
    anchor('cafe.paneer.counter', 'paneer', 'Counter behind the pastry case', [0.68, 0.922, -1.97], 0),
    anchor('cafe.chemicals.wash', 'chemicals', 'Wash area cabinet', [2.9, 0, -5.4], -PI / 2),
    anchor('cafe.chemicals.near', 'chemicals', 'Cabinet, door side', [0.6, 0, -2.97], PI),
    anchor('cafe.display.case', 'display', 'Pastry counter', [0.42, 0, -0.27], 0),
  ],
  emitters: [
    { id: 'fridge', sound: 'fridge-hum', position: [-0.62, 0.4, -5.5], gain: 0.5, refDistance: 0.9, loop: true },
    { id: 'burner', sound: 'burner', position: [-0.9, 1.1, -2.0], gain: 0.28, refDistance: 0.8, loop: true },
    { id: 'spoon', sound: 'teaspoon', position: [1.95, 0.85, 1.6], gain: 0.3, refDistance: 1.1, every: [6, 13] },
    { id: 'bottles', sound: 'bottle-clink', position: [-1.2, 1.1, -0.4], gain: 0.28, refDistance: 1, every: [9, 18] },
    { id: 'street', sound: 'street', position: [0, 1.5, 10], gain: 0.55, refDistance: 5, loop: true },
    { id: 'clock', sound: 'clock-tick', position: [0, 2.2, -2.35], gain: 0.2, refDistance: 0.7, loop: true },
  ],
};

for (const v of [dhaba, cafe]) {
  const round = (_, x) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
  writeFileSync(new URL(`../src/venues/${v.id}/layout.json`, import.meta.url), JSON.stringify(v, round, 1) + '\n');
}
console.log('layouts written');
