import { segmented } from './components.js';
import { swap } from './dom.js';
import { icon } from './icons.js';

/** The simulator's own controls, shown under the device while driving. */
export function renderSimBar(el, { drive, settings }) {
  el.hidden = !drive.active;
  if (!drive.active) return;
  const step = settings.units === 'miles' ? 5 : 10;
  swap(el, `
    <button class="play" data-act="pause">${icon(drive.paused ? 'play' : 'pause')}${drive.paused ? 'Resume' : 'Pause'}</button>
    <div class="group"><span>Time</span>${segmented('pace', [1, 2, 5, 10].map((n) => [n, `${n}×`]), drive.pace)}</div>
    <div class="group"><span>Driver</span>${segmented('over', [[-1, 'Slow'], [0, 'At limit'], [1, `+${step}`], [2, `+${step * 2}`]], drive.driver)}</div>
    <button data-act="miss">Miss next turn</button>
    <button data-act="skip">Skip to next turn</button>`);
}
