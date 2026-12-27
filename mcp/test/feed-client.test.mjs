import assert from 'node:assert/strict';
import test from 'node:test';
import { CACHE_MS, FeedError, MAX_FEED_AGE_MS, createFeedLoader, parseFeed } from '../src/feed-client.mjs';
import { NOW, feedBody, job, loaderFor } from './helpers.mjs';

test('keeps good jobs and drops a record with an unsafe link', () => {
  const feed = parseFeed(feedBody([job(), job({ id: 'bad', applyUrl: 'javascript:alert(1)' })]), NOW);
  assert.deepEqual(feed.jobs.map((item) => item.id), ['remote-support-1']);
});

test('refuses a file that is not shaped like a jobs file', () => {
  assert.throws(() => parseFeed({ nope: true }, NOW), { code: 'FEED_SHAPE' });
  assert.throws(() => parseFeed({ generatedAt: 'not a date', jobs: [] }, NOW), { code: 'FEED_SHAPE' });
});

test('refuses a stale file and an empty one', () => {
  const old = new Date(NOW - MAX_FEED_AGE_MS - 1000).toISOString();
  assert.throws(() => parseFeed(feedBody([job()], old), NOW), { code: 'FEED_STALE' });
  assert.throws(() => parseFeed(feedBody([]), NOW), { code: 'FEED_EMPTY' });
});

test('remembers the file for a few minutes', async () => {
  const { calls, loadFeed } = loaderFor(feedBody([job()]));
  await loadFeed();
  await loadFeed();
  assert.equal(calls.length, 1);
});

test('an unreachable site with no earlier copy is a clear error', async () => {
  const loader = createFeedLoader({ url: 'https://x.test/f.json', fetchFn: async () => { throw new TypeError('network'); }, now: () => NOW });
  await assert.rejects(loader(), (error) => error instanceof FeedError && error.code === 'FEED_UNREACHABLE');
});

test('a bad status is a clear error', async () => {
  const { loadFeed } = loaderFor({}, 503);
  await assert.rejects(loadFeed(), { code: 'FEED_HTTP' });
});

test('after a short outage the last good copy is still used while it is fresh', async () => {
  let time = NOW;
  let fail = false;
  const fetchFn = async () => {
    if (fail) throw new TypeError('network');
    return new Response(JSON.stringify(feedBody([job()])));
  };
  const loader = createFeedLoader({ url: 'https://x.test/f.json', fetchFn, now: () => time });
  await loader();
  time += CACHE_MS + 1;
  fail = true;
  assert.equal((await loader()).jobs.length, 1);
});

test('the last good copy stops being used once it is too old', async () => {
  let time = NOW;
  let fail = false;
  const fetchFn = async () => {
    if (fail) throw new TypeError('network');
    return new Response(JSON.stringify(feedBody([job()], new Date(NOW).toISOString())));
  };
  const loader = createFeedLoader({ url: 'https://x.test/f.json', fetchFn, now: () => time });
  await loader();
  time += MAX_FEED_AGE_MS + 1000;
  fail = true;
  await assert.rejects(loader(), { code: 'FEED_STALE' });
});

test('invalid JSON is a clear error', async () => {
  const loader = createFeedLoader({ url: 'https://x.test/f.json', fetchFn: async () => new Response('<html>'), now: () => NOW });
  await assert.rejects(loader(), { code: 'FEED_SHAPE' });
});
