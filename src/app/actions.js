// What each button does. A button names its action in data-act; its other data-* values arrive as `d`.
import { hush, speak } from '../ui/voice.js';

const LISTS = {
  recent: { title: 'Recent', note: 'Places you navigate to will show up here.' },
  saved: { title: 'Saved', note: 'Save a place from its card and it will show up here.' },
};

const actions = (app) => {
  const { drive, trip, map, pages, store, settings, toast } = app;

  const move = (list, i) => { const next = [...list]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return next; };
  const setPaused = (paused) => {
    drive.paused = paused;
    if (paused) hush();
    app.render();
    app.loop.wake();
  };

  return {
    // map
    zoomin: () => { map.zoomBy(1); app.loop.wake(); },
    zoomout: () => { map.zoomBy(-1); app.loop.wake(); },
    center: () => map.recenter(),
    full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
    street: () => {
      const [lon, lat] = app.place?.lngLat ?? drive.position;
      if (drive.running) setPaused(true);
      const query = new URLSearchParams({ api: 1, map_action: 'pano', viewpoint: `${lat.toFixed(6)},${lon.toFixed(6)}` });
      if (!app.place) query.set('heading', Math.round(drive.heading));
      window.open(`https://www.google.com/maps/@?${query}`, '_blank', 'noopener');
    },

    // pages
    menu: () => pages.open('home'),
    viewmap: () => { pages.close(); if (!trip.options.length && !app.place) map.setFollow(true); },
    whereto: () => { if (app.place) app.dismissPlace(); pages.open('whereto'); },
    settings: () => pages.open('settings'),
    turns: () => pages.open('turns'),
    tripinfo: () => pages.open('tripinfo'),
    back: () => pages.back(),
    list: (d) => pages.open('list', { ...LISTS[d.list], items: settings[d.list] }),
    cat: (d) => pages.openCategory(d.cat),
    place: (d) => app.showPlace(pages.results[d.i]),

    // settings
    volume: () => {
      store.set({ volume: settings.volume ? 0 : 0.8 });
      if (!settings.volume) hush();
      pages.open('home');
    },
    set: (d) => {
      store.set({ [d.key]: JSON.parse(d.v) });
      if (d.key === 'units') {
        drive.setDriver(drive.driver);
        const route = drive.route ?? trip.chosen;
        if (route) app.showLimits(route);
      }
      if (d.key === 'units' || d.key === 'streetLimits') app.applyStreetLimits();
      if (d.key === 'volume') { if (settings.volume) speak('Voice guidance is on', settings.volume); else hush(); }
      pages.open('settings');
      app.applyTheme();
      app.render();
    },
    locate: () => {
      if (!navigator.geolocation) { toast.show('This browser cannot share your location.'); return; }
      toast.show('Finding you…', 15000);
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => { app.moveCar([coords.longitude, coords.latitude]); toast.show('The car is now at your location.'); },
        () => toast.show('Location was not available. Tap the map to place the car instead.', 5000),
        { timeout: 12000, enableHighAccuracy: true },
      );
    },

    // the place card
    dismiss: () => app.dismissPlace(),
    save: () => { store.toggleSaved(app.place); app.hud.render(); },
    sethome: () => { store.set({ home: app.place }); toast.show('Home saved.'); },
    carhere: () => app.moveCar(app.place.lngLat),
    go: () => {
      const { place } = app;
      if (!drive.active) { trip.clear(); map.showRoutes([], null); }
      app.dismissPlace();
      trip.plan([place], place);
    },
    addstop: () => { const { place } = app; app.dismissPlace(); trip.plan([...trip.stops, place], place); },
    stop: () => { const { place } = app; app.dismissPlace(); trip.addToDrive(place); },

    // the trip card
    gohome: () => {
      if (settings.home) trip.plan([...trip.stops, settings.home], settings.home);
      else toast.show('No home yet. Pick a place, then choose “Set as home”.', 4500);
    },
    up: (d) => trip.plan(move(trip.stops, +d.i)),
    remove: (d) => trip.plan(trip.stops.filter((_, i) => i !== +d.i)),
    pick: (d) => { trip.choice = +d.i; app.hud.render(); trip.showChosen(); },
    start: () => app.startDrive(),
    cancel: () => app.endDrive(),

    // driving
    stopnav: () => { pages.close(); app.endDrive(); },
    pause: () => setPaused(!drive.paused),
    pace: (d) => { drive.pace = +d.v; app.render(); },
    over: (d) => { drive.setDriver(+d.v); app.render(); },
    miss: () => drive.missTurn(),
    skip: () => { drive.skipAhead(); app.loop.wake(); },
  };
};

export function listen(app) {
  const run = actions(app);
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-act]');
    if (button && !button.disabled) run[button.dataset.act](button.dataset);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.pages.current) run.back();
    if (e.key === ' ' && app.drive.active && !/INPUT|BUTTON/.test(e.target.tagName)) {
      e.preventDefault();
      run.pause();
    }
  });
}
