import { createFeedLoader } from '../src/feed-client.mjs';
import { handle } from '../src/http.mjs';
import { createJobsServer } from '../src/server.mjs';

export const NOW = Date.parse('2026-12-27T12:00:00Z');
const hoursAgo = (hours) => new Date(NOW - hours * 3600_000).toISOString();

export function job(overrides = {}) {
  return {
    id: 'remote-support-1', title: 'Customer Support Agent', organisation: 'Acme', summary: 'Answer chats from customers.',
    field: 'Customer support', experience: 'entry', hours: 'full-time', travel: 'none', eligibility: 'yes', pay: '$5 an hour',
    postedAt: hoursAgo(5), closesAt: null, sourceName: 'Remotive', applyUrl: 'https://example.com/apply/1', page: 'remote-support-1.html',
    warnings: [], ...overrides,
  };
}

export const feedBody = (jobs, generatedAt = hoursAgo(1)) => ({ generatedAt, jobs });

export function loaderFor(body, status = 200) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, loadFeed: createFeedLoader({ url: 'https://site.test/jobs-feed.json', fetchFn, now: () => NOW }) };
}

export function app(loadFeed, allowedOrigins = ['https://site.test'], logs = []) {
  const log = (event) => logs.push(event);
  return {
    logs,
    call: (body, headers = {}, method = 'POST') => handle(
      new Request('https://tools.test/api/mcp', {
        method, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
      { createServer: () => createJobsServer({ loadFeed, siteUrl: 'https://site.test', now: () => NOW, log }), allowedOrigins, log },
    ),
  };
}

/** The transport answers with a server-sent event or plain JSON. Both hold one JSON-RPC message. */
export async function rpc(response) {
  const text = await response.text();
  const line = text.split('\n').find((item) => item.startsWith('data:'));
  return JSON.parse(line ? line.slice(5) : text);
}

export const call = (name, args, id = 1) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
