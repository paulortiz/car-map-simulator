export const $ = (selector, root = document) => root.querySelector(selector);

/** Makes text from outside (place names, files) safe to put in HTML. */
export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const identity = (el) => (el?.dataset?.act ? JSON.stringify(el.dataset) : null);

/** Replaces an element's content, keeping keyboard focus on the same control. */
export function swap(el, html) {
  const focused = el.contains(document.activeElement) ? identity(document.activeElement) : null;
  el.innerHTML = html;
  if (focused) [...el.querySelectorAll('[data-act]')].find((b) => identity(b) === focused)?.focus();
}
