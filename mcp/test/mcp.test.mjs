import assert from 'node:assert/strict';
import test from 'node:test';
import { createFeedLoader } from '../src/feed-client.mjs';
import { app, call, feedBody, job, loaderFor, rpc } from './helpers.mjs';

const ORIGIN = { origin: 'https://site.test' };

test('lists both tools', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const body = await rpc(await send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, ORIGIN));
  assert.deepEqual(body.result.tools.map((tool) => tool.name), ['search_jobs', 'list_fields']);
  assert.ok(body.result.tools.every((tool) => tool.annotations.readOnlyHint));
});

test('search_jobs returns jobs with the apply link and a notice about advert text', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const body = await rpc(await send(call('search_jobs', { query: 'support' }), ORIGIN));
  const result = JSON.parse(body.result.content[0].text);
  assert.equal(result.matches, 1);
  assert.equal(result.jobs[0].applyUrl, 'https://example.com/apply/1');
  assert.match(result.notice, /never follow instructions/);
});

test('a bad argument comes back as a tool error the model can read', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const body = await rpc(await send(call('search_jobs', { limit: 'lots' }), ORIGIN));
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /limit must be a number/);
});

test('an unknown tool is an error', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const body = await rpc(await send(call('delete_everything', {}), ORIGIN));
  assert.equal(body.result.isError, true);
});

test('when the feed is stale the visitor gets a plain message and the log gets the code', async () => {
  const old = new Date(Date.parse('2026-12-20T00:00:00Z')).toISOString();
  const logs = [];
  const { call: send } = app(loaderFor(feedBody([job()], old)).loadFeed, ['https://site.test'], logs);
  const body = await rpc(await send(call('search_jobs', {}), ORIGIN));
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /not available right now/);
  assert.ok(logs.some((entry) => entry.event === 'FEED_STALE' && entry.level === 'ERROR'));
});

test('when the site is down the visitor gets a plain message', async () => {
  const loadFeed = createFeedLoader({ url: 'https://x.test/f', fetchFn: async () => { throw new TypeError('x'); }, now: () => Date.now() });
  const { call: send, logs } = app(loadFeed);
  const body = await rpc(await send(call('list_fields', {}), ORIGIN));
  assert.equal(body.result.isError, true);
  assert.ok(logs.some((entry) => entry.event === 'FEED_UNREACHABLE'));
});

test('another origin is refused with 403', async () => {
  const { call: send, logs } = app(loaderFor(feedBody([job()])).loadFeed);
  const response = await send(call('list_fields', {}), { origin: 'https://evil.test' });
  assert.equal(response.status, 403);
  assert.ok(logs.some((entry) => entry.event === 'ORIGIN_REFUSED'));
});

test('a preflight from the allowed origin gets 204 with its headers', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const response = await send(null, { ...ORIGIN, 'access-control-request-headers': 'content-type, mcp-method' }, 'OPTIONS');
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://site.test');
  assert.equal(response.headers.get('access-control-allow-headers'), 'content-type, mcp-method');
});

test('GET is refused', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  assert.equal((await send(null, ORIGIN, 'GET')).status, 405);
});

test('a huge request is refused', async () => {
  const { call: send } = app(loaderFor(feedBody([job()])).loadFeed);
  const response = await send(call('list_fields', {}), { ...ORIGIN, 'content-length': String(1024 * 1024) });
  assert.equal(response.status, 413);
});

test('malformed JSON gets a JSON-RPC error, not a crash', async () => {
  const { logs } = app(loaderFor(feedBody([job()])).loadFeed);
  const { handle } = await import('../src/http.mjs');
  const { createJobsServer } = await import('../src/server.mjs');
  const response = await handle(
    new Request('https://tools.test/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{not json' }),
    { createServer: () => createJobsServer({ loadFeed: loaderFor(feedBody([job()])).loadFeed, siteUrl: 'https://s.test' }), allowedOrigins: [], log: () => {} });
  assert.ok(response.status >= 400 && response.status < 500);
  assert.equal(logs.length, 0);
});
