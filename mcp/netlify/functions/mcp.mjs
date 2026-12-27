// Netlify Function: the entry point at /api/mcp. It only reads settings and wires the other modules together.
import { createFeedLoader } from '../../src/feed-client.mjs';
import { handle } from '../../src/http.mjs';
import { createJobsServer } from '../../src/server.mjs';

const SITE_URL = (process.env.AJAR_SITE_URL ?? 'https://therodguyyy.github.io/Ajar-Site').replace(/\/$/, '');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://therodguyyy.github.io').split(',').map((item) => item.trim()).filter(Boolean);

const log = (event) => console.log(JSON.stringify({ time: new Date().toISOString(), service: 'ajar-chat-tools', ...event }));
const loadFeed = createFeedLoader({ url: `${SITE_URL}/jobs-feed.json` });

export default async function handler(request) {
  try {
    return await handle(request, { createServer: () => createJobsServer({ loadFeed, siteUrl: SITE_URL, log }), allowedOrigins: ALLOWED_ORIGINS, log });
  } catch (error) {
    // Outer boundary only: record the problem and answer with a plain error instead of crashing.
    log({ level: 'ERROR', event: 'UNHANDLED', error: error.name, message: String(error.message), stack: error.stack });
    return new Response(JSON.stringify({ error: 'Something went wrong.' }), { status: 500, headers: { 'content-type': 'application/json' } });
  }
}

export const config = { path: '/api/mcp' };
