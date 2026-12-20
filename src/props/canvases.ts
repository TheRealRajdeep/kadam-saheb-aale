import * as THREE from 'three';
import type { StationState, VenueId } from '../contracts';
import { SHIFT_DATE, USE_BY } from '../rules/config';

/** Print-sharp labels drawn at runtime, so dates and results never depend on texture compression. */

const INK = '#1d2a33';

function sheet(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  draw(c);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}

function paper(c: CanvasRenderingContext2D, w: number, h: number, color: string, seed: number): void {
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(90,70,40,${r() * 0.05})`;
    c.beginPath();
    c.arc(r() * w, r() * h, r() * 9, 0, Math.PI * 2);
    c.fill();
  }
}

export function boardLog(state: StationState): THREE.CanvasTexture {
  return sheet(768, 1040, (c) => {
    paper(c, 768, 1040, '#f2ecd9', 11);
    c.fillStyle = INK;
    c.textBaseline = 'middle';
    c.font = '700 54px Mukta';
    c.fillText('PREP LOG · तयारी नोंद', 44, 70);
    c.font = '500 38px Mukta';
    c.fillText(SHIFT_DATE, 44, 128);
    c.strokeStyle = '#6d7f86';
    c.lineWidth = 3;
    const cols = [44, 180, 430, 600, 728];
    const rows = [176, 250, 372, 494, 616, 738, 860];
    for (const y of rows) { c.beginPath(); c.moveTo(44, y); c.lineTo(728, y); c.stroke(); }
    for (const x of cols) { c.beginPath(); c.moveTo(x, 176); c.lineTo(x, 860); c.stroke(); }
    c.font = '700 32px Mukta';
    ['TIME', 'ITEM', 'BOARD', 'WASHED'].forEach((t, i) => c.fillText(t, cols[i]! + 12, 214));
    const entries = state === 'clear'
      ? [['18:05', 'Raw chicken', 'RED', '18:15'], ['18:20', 'Salad', 'GREEN', '18:40']]
      : [['18:05', 'Raw chicken', 'WOOD', ''], ['18:20', 'Salad', 'WOOD', '']];
    c.fillStyle = '#23408e';
    c.font = '700 44px "Courier Prime"';
    entries.forEach((row, r) => row.forEach((t, i) => c.fillText(t, cols[i]! + 12, 312 + r * 122, cols[i + 1]! - cols[i]! - 20)));
    c.fillStyle = INK;
    c.font = '500 32px Mukta';
    c.fillText('Write the time each board is washed.', 44, 930);
  });
}

export function dateLabel(state: StationState, venue: VenueId): THREE.CanvasTexture {
  const packed = state === 'clear' ? '13 DEC 2026' : '07 DEC 2026';
  return sheet(912, 648, (c) => {
    paper(c, 912, 648, '#f7f4ea', 23);
    c.fillStyle = '#14564c';
    c.fillRect(0, 0, 912, 138);
    c.fillStyle = '#f7f4ea';
    c.textBaseline = 'middle';
    c.font = '700 86px Mukta';
    c.fillText(venue === 'dhaba' ? 'DAHI · दही' : 'MALAI · मलई', 40, 76);
    c.fillStyle = INK;
    c.font = '500 54px Mukta';
    c.fillText(`PACKED  ${packed}`, 40, 214);
    c.font = '700 66px Mukta';
    c.fillText('USE BY', 40, 344);
    c.font = '700 118px Mukta';
    c.fillText(USE_BY[state], 40, 460);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.strokeRect(20, 290, 872, 250);
    c.font = '500 40px Mukta';
    c.fillText('Keep below 5 °C', 40, 594);
  });
}

export function shiftCard(): THREE.CanvasTexture {
  return sheet(576, 456, (c) => {
    paper(c, 576, 456, '#fbf6e6', 5);
    c.fillStyle = '#7d2a22';
    c.fillRect(0, 0, 576, 116);
    c.fillStyle = '#fbf6e6';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 60px Mukta';
    c.fillText('TODAY · आज', 288, 64);
    const [d, m, y] = SHIFT_DATE.split(' ');
    c.fillStyle = INK;
    c.font = '700 178px Mukta';
    c.fillText(d!, 288, 228);
    c.font = '700 78px Mukta';
    c.fillText(`${m} ${y}`, 288, 374);
  });
}

export type ScreenMode = 'idle' | 'running' | StationState;

/** The water cartridge shows a word and a symbol, never colour alone. */
export class CartridgeScreen {
  readonly texture: THREE.CanvasTexture;
  private last = '';

  constructor() {
    this.texture = sheet(592, 384, () => {});
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.show('idle', 0);
  }

  show(mode: ScreenMode, progress: number): void {
    const key = `${mode}${Math.floor(progress * 24)}`;
    if (key === this.last) return;
    this.last = key;
    const canvas = this.texture.image as HTMLCanvasElement;
    const c = canvas.getContext('2d')!;
    const [bg, fg] = mode === 'violation' ? ['#5b1410', '#ffd9c8'] : mode === 'clear' ? ['#0e3d30', '#c9f7dc'] : ['#1a2420', '#9fc4b2'];
    c.fillStyle = bg;
    c.fillRect(0, 0, 592, 384);
    c.fillStyle = fg;
    c.strokeStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 16;
    c.lineJoin = 'round';
    if (mode === 'idle') {
      c.font = '700 64px Mukta';
      c.fillText('ADD SAMPLE', 296, 196);
    } else if (mode === 'running') {
      c.font = '700 64px Mukta';
      c.fillText('SCREENING', 296, 140);
      c.lineWidth = 6;
      c.strokeRect(80, 214, 432, 54);
      c.fillRect(90, 224, 412 * progress, 34);
    } else if (mode === 'violation') {
      c.beginPath();
      c.moveTo(296, 44);
      c.lineTo(380, 180);
      c.lineTo(212, 180);
      c.closePath();
      c.stroke();
      c.font = '700 92px Mukta';
      c.fillText('!', 296, 138);
      c.font = '700 66px Mukta';
      c.fillText('CONTAMINATION', 296, 250);
      c.fillText('ALERT', 296, 324);
    } else {
      c.beginPath();
      c.arc(296, 120, 72, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(262, 122);
      c.lineTo(288, 150);
      c.lineTo(334, 94);
      c.stroke();
      c.font = '700 72px Mukta';
      c.fillText('SCREEN CLEAR', 296, 280);
    }
    this.texture.needsUpdate = true;
  }
}
