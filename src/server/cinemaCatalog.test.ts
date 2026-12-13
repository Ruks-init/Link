import test from 'node:test';
import assert from 'node:assert/strict';
import { getCinemaCatalogEntry, listCinemaCatalog } from './cinemaCatalog.ts';

test('listCinemaCatalog returns movies and multi-episode series', () => {
  const items = listCinemaCatalog();
  const movies = items.filter((item) => item.kind === 'movie');
  const series = items.filter((item) => item.kind === 'series');

  assert.equal(movies.length, 3);
  assert.equal(series.length, 3);
  for (const show of series) {
    assert.ok(show.episodes.length >= 3);
  }
});

test('getCinemaCatalogEntry resolves movie and series episodes cleanly', () => {
  const movieEntry = getCinemaCatalogEntry('orbital-horizon');
  assert.ok(movieEntry);
  assert.equal(movieEntry.filename, 'orbital-horizon-1080p.mp4');
  assert.equal(movieEntry.episode, null);

  const ep2Entry = getCinemaCatalogEntry('meridian-station', 's1e2');
  assert.ok(ep2Entry);
  assert.equal(ep2Entry.episode?.episode, 2);
  assert.equal(ep2Entry.filename, 'meridian-station-s01e02.mp4');

  assert.equal(getCinemaCatalogEntry('unknown-title'), null);
  assert.equal(getCinemaCatalogEntry('meridian-station', 's9e9'), null);
});
