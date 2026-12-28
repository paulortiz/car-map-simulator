// Small pieces of HTML shared by the screens. Buttons name an action from app/actions.js in data-act.
import { esc } from './dom.js';
import { icon } from './icons.js';

export const roundButton = (act, iconName, label, cls = '') =>
  `<button class="round ${cls}" data-act="${act}" aria-label="${label}">${icon(iconName)}</button>`;

export const tile = (act, iconName, label, attributes = '') =>
  `<button class="tile" data-act="${act}" ${attributes}>${icon(iconName)}<span>${label}</span></button>`;

export const header = (title) => `<header>${roundButton('back', 'back', 'Back', 'flat')}<h1>${esc(title)}</h1></header>`;

export const note = (text) => `<p class="note">${esc(text)}</p>`;

export const stats = (pairs) =>
  `<dl class="stats">${pairs.map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;

/** A row of buttons where one is pressed. options: [[value, text]] */
export const segmented = (act, options, current, attributes = '') => `<div class="seg" role="group">${options.map(([value, text]) =>
  `<button data-act="${act}" ${attributes} data-v='${JSON.stringify(value)}' aria-pressed="${current === value}">${text}</button>`).join('')}</div>`;
