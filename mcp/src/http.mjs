// The web layer: who may call, which methods, and handing the request to the MCP transport.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

const MAX_BODY_BYTES = 16 * 1024;

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

/** Allowed origins come from an environment value, separated by commas. A call with no Origin header (a server, an app) is allowed. */
export function corsHeaders(origin, allowed) {
  return origin && allowed.includes(origin)
    ? { 'access-control-allow-origin': origin, vary: 'Origin', 'access-control-expose-headers': 'mcp-session-id' }
    : { vary: 'Origin' };
}

export async function handle(request, { createServer, allowedOrigins, log = () => {} }) {
  const origin = request.headers.get('origin');
  if (origin && !allowedOrigins.includes(origin)) {
    log({ level: 'WARN', event: 'ORIGIN_REFUSED', origin });
    return json(403, { error: 'This origin may not use this server.' }, corsHeaders(origin, allowedOrigins));
  }
  const cors = corsHeaders(origin, allowedOrigins);
  if (request.method === 'OPTIONS') {
    const wanted = request.headers.get('access-control-request-headers') ?? 'content-type';
    return new Response(null, {
      status: 204,
      headers: { ...cors, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': wanted, 'access-control-max-age': '600' },
    });
  }
  if (request.method !== 'POST') {
    return json(405, { error: 'Use POST.' }, { ...cors, allow: 'POST, OPTIONS' });
  }
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    return json(413, { error: 'The request is too large.' }, cors);
  }
  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, maxRequestBodySize: MAX_BODY_BYTES });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  for (const [name, value] of Object.entries(cors)) {
    response.headers.set(name, value);
  }
  return response;
}
