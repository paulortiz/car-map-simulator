import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWaitingTiles, focusTilesOn, limitTile } from '../src/services/limit-tiles.js';

// The tile at zoom 14 that holds Olathe, Kansas.
const HERE = [-94.7989, 38.8554], X = 3877, Y = 6270;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const never = () => new AbortController().signal;

test('street tiles', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { x, y } = JSON.parse(new URL(url).searchParams.get('json')).tile;
    asked.push(`${x}/${y}`);
    await pause(5);
    return new Response(new Uint8Array([1, 2, 3]));
  });
  focusTilesOn(() => HERE);

  await t.test('many requests for one tile share a single download', async () => {
    const tiles = await Promise.all(Array.from({ length: 20 }, () => limitTile(`14/${X}/${Y}`, never())));
    assert.equal(asked.length, 1);
    assert.ok(tiles.every((data) => data.byteLength === 3));
    assert.notEqual(tiles[0], tiles[1], 'each caller owns its copy');
    await limitTile(`14/${X}/${Y}`, never());
    assert.equal(asked.length, 1, 'remembered afterwards');
  });

  await t.test('far tiles wait until the focus comes near', async () => {
    const far = limitTile(`14/${X + 6}/${Y}`, never());
    await pause(500);
    assert.equal(asked.length, 1);
    focusTilesOn(() => [HERE[0] + (6 * 360) / 2 ** 14, HERE[1]]);
    checkWaitingTiles();
    await far;
    assert.equal(asked.at(-1), `${X + 6}/${Y}`);
  });

  await t.test('one caller leaving does not cancel it for the others', async () => {
    focusTilesOn(() => HERE);
    await pause(450);
    const leaving = new AbortController();
    const first = limitTile(`14/${X + 1}/${Y}`, leaving.signal);
    const second = limitTile(`14/${X + 1}/${Y}`, never());
    leaving.abort();
    await assert.rejects(first);
    assert.equal((await second).byteLength, 3);
  });
});
