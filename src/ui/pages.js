// Opens and closes the full-screen pages, and runs the search box on "Where To?".
import { nearby, search } from '../services/places.js';
import { note } from './components.js';
import { $, swap } from './dom.js';
import { CATEGORIES, SCREENS, placeRows } from './screens.js';

const PARENT = { list: 'whereto', whereto: 'home', settings: 'home' };
const SEARCH_DOWN = 'Search is not responding. Try again in a moment.';

export class Pages {
  /** onFile(file) is called when a GPX file is chosen; onToggle(open) when pages cover or reveal the map. */
  constructor(el, app, { onFile, onToggle }) {
    Object.assign(this, { el, app, onToggle, current: null, results: [] });
    el.addEventListener('input', (e) => {
      if (e.target.name !== 'q') return;
      clearTimeout(this.typing);
      this.typing = setTimeout(() => this.search(e.target.value), 350);
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      clearTimeout(this.typing);
      this.search(e.target.q.value);
    });
    el.addEventListener('change', (e) => { if (e.target.id === 'gpx' && e.target.files[0]) onFile(e.target.files[0]); });
    el.addEventListener('keydown', (e) => {
      if (!e.target.closest('.import') || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      $('#gpx', el).click();
    });
  }

  open(name, args) {
    // Redrawing the same page should not lose the reader's place.
    const scroll = this.current === name ? $('.body', this.el)?.scrollTop : 0;
    this.leave();
    this.current = name;
    this.results = args?.items ?? [];
    this.el.className = `open ${name}`;
    swap(this.el, SCREENS[name](this.app, args));
    if (scroll) $('.body', this.el).scrollTop = scroll;
    this.onToggle(true);
  }

  close() {
    if (!this.current) return;
    this.leave();
    this.current = null;
    this.el.className = '';
    this.el.innerHTML = '';
    this.onToggle(false);
  }

  back() {
    const parent = PARENT[this.current];
    if (parent) this.open(parent); else this.close();
  }

  /** Drops any search still under way, so its answer cannot land on another page. */
  leave() {
    clearTimeout(this.typing);
    this.pending?.abort();
  }

  async search(text) {
    const q = text.trim();
    const hits = $('#hits', this.el);
    if (!hits) return;
    this.pending?.abort();
    $('.grid', this.el).hidden = q.length > 0;
    hits.hidden = !q;
    if (q.length < 3) { hits.innerHTML = q ? note('Keep typing…') : ''; return; }
    const { signal } = (this.pending = new AbortController());
    if (!$('.row', hits)) hits.innerHTML = note('Searching…');
    try {
      const found = await search(q, this.app.drive.position, signal);
      if (signal.aborted) return;
      this.results = found;
      hits.innerHTML = placeRows(this.app, found, `No matches for “${q}”. Try adding a city.`);
    } catch {
      if (!signal.aborted) hits.innerHTML = note(SEARCH_DOWN);
    }
  }

  async openCategory(key) {
    const [title, tags] = CATEGORIES[key];
    this.open('list', { title, items: [], note: 'Searching nearby…' });
    const { signal } = (this.pending = new AbortController());
    const result = await nearby(tags, this.app.drive.position)
      .then((items) => ({ items, note: 'None found nearby.' }), () => ({ items: [], note: SEARCH_DOWN }));
    if (!signal.aborted) this.open('list', { title, ...result });
  }
}
