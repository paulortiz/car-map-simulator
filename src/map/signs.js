// Speed limit signs for the map, drawn to match the one beside the car's speed.
import { speedValue } from '../core/units.js';

const SIZE = 60; // drawn at twice the displayed size, so it stays sharp

export const signName = (limit, units) => `limit-${units}-${speedValue(limit, units)}`;

/** Image for a name made by signName, or null for any other name. */
export function drawSign(name) {
  const [, units, number] = /^limit-(miles|kilometers)-(\d+)$/.exec(name) ?? [];
  if (!number) return null;
  const ctx = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }).getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.beginPath();
  if (units === 'miles') {
    ctx.roundRect(8, 2, 44, 56, 6);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.font = '700 10px Helvetica, Arial, sans-serif';
    ctx.fillText('SPEED', 30, 16);
    ctx.fillText('LIMIT', 30, 26);
    ctx.font = '700 27px Helvetica, Arial, sans-serif';
    ctx.fillText(number, 30, 51);
  } else {
    ctx.arc(30, 30, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#c8161d';
    ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.font = `700 ${number.length > 2 ? 20 : 25}px Helvetica, Arial, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(number, 30, 32);
  }
  return ctx.getImageData(0, 0, SIZE, SIZE);
}
