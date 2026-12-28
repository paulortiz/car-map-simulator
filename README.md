# Car map simulator

**Try it: https://paulortiz.github.io/car-map-simulator/**

A web app that behaves like a Garmin-style car GPS: search for a place, pick a route, and watch a
simulated car drive it with turn-by-turn guidance. Not affiliated with Garmin.

    npm install
    npm run dev      # http://localhost:5173
    npm run build    # static site in dist/

## Seeing Garmin's real route

Routes worked out here are OpenStreetMap estimates: Garmin's routing is private. To see what a Garmin
chose, export the trip from the device as GPX and open it with Where To? > Load a Garmin route. The app
follows the path in the file and lists its own routes beside it. Files that hold only the stops give estimates.

## How it fits together

    src/core/       Pure logic: geometry, routes and guidance, voice timing, the car, GPX. No page, no network.
    src/services/   Everything that talks to a server. The app plans routes only through routing.js.
    src/app/        drive.js   one drive: car, expected route, missed turns, recalculating
                    trip.js    the trip being planned: stops, route choices, GPX import
                    app.js     joins the parts and decides what is on screen
                    actions.js what each button does
                    loop.js    draws only while something moves
    src/map/        The map, its colors and the route layers
    src/ui/         HTML for the driving display, cards and pages
    src/styles/     One stylesheet per part of the screen

- Imports point one way: `core` uses nothing else, and `drive.js` knows nothing about the page.
- The car has its own path, separate from the route being guided. That is how it can miss a turn.
- To add a button, give it `data-act="name"` and add `name` to `actions.js`.

## Speed limits

Posted limits come from OpenStreetMap through Valhalla. `app/limits.js` loads them ahead of the car,
`core/limits.js` finds where they change, and `map/signs.js` draws the signs. They cover most main
roads but not temporary, variable or school-zone limits.

`map/street-limits.js` shows them on every street once zoomed in, using tiles from
`services/limit-tiles.js`, which spaces out its requests and gives way to route planning.

## Checks

    npm run lint
    npm test                          # logic, no network
    npm run build && npm run test:e2e # real Chrome against the live services, about a minute

`node e2e/perf.mjs` prints CPU use in several situations (needs `npm run preview -- --port 4173`).

## Publishing

Every push to `main` runs the lint and logic tests, then publishes to GitHub Pages
(`.github/workflows/publish.yml`). To check the live site:

    APP_URL=https://paulortiz.github.io/car-map-simulator/ npm run test:e2e

## Services

No API keys are needed: OpenFreeMap (tiles), Photon (search) and FOSSGIS Valhalla (routing and speed
limits), plus the OSRM demo server to split trips over 1,400 km into sections. All use OpenStreetMap data. The search and routing servers are shared and meant for light
use, so host your own or use a paid provider before publishing this widely. There is no live traffic.
