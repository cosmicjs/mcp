#!/usr/bin/env node

/**
 * Cosmic MCP - hosted streamable-HTTP entry
 *
 * Per-request multi-tenant MCP server. Each HTTP request carries the bucket
 * scope in the URL path and the bucket key in the `Authorization` header,
 * gets a fresh `StreamableHTTPServerTransport` (stateless mode), and tool
 * handlers resolve the bucket-scoped Cosmic SDK client via AsyncLocalStorage.
 *
 * Routes:
 *   GET  /                                          - descriptor JSON
 *   GET  /healthz                                   - liveness for ALB
 *   GET  /.well-known/oauth-protected-resource      - RFC 9728 PRM
 *   GET  /.well-known/mcp/server-card.json          - Smithery static server card
 *   GET  /.well-known/glama.json                    - Glama claim, when GLAMA_CLAIM_TOKEN is set
 *   POST /v1/buckets/:slug                          - MCP request entry
 *   GET  /v1/buckets/:slug                          - MCP SSE entry
 *   DEL  /v1/buckets/:slug                          - MCP session terminate
 *   POST /v1/agent                                  - agent signup tools
 *   POST /v1/account                                - billing tools, with an account token
 *   *    /v1/*                                      - 404 reserved
 *
 * For stdio mode, see `stdio.ts`. Tool definitions live in `./tools/*` and
 * are wired up by `createServer()` in `./server.ts`.
 */

import http, {
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import {
  createBucketClientForRequest,
  withRequestContext,
  type RequestContext,
} from './client.js';
import { withAgentRequestContext } from './dapiClient.js';
import {
  SERVER_NAME,
  SERVER_VERSION,
  createServer,
  getToolsForScope,
  type ServerScope,
} from './server.js';

const PORT = parseInt(process.env.PORT ?? '3000', 10);
const PROTOCOL_VERSION = '2025-06-18';

const ORIGIN_ALLOWLIST = [
  /^https:\/\/claude\.ai$/,
  /^https:\/\/.*\.claude\.ai$/,
  /^https:\/\/chatgpt\.com$/,
  /^https:\/\/.*\.chatgpt\.com$/,
  /^https:\/\/.*\.cursor\.sh$/,
  /^https:\/\/.*\.cursor\.com$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  return ORIGIN_ALLOWLIST.some((re) => re.test(origin));
}

function sendJson(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function authorizationServer(): string {
  return (
    process.env.MCP_AUTHORIZATION_SERVER ??
    'https://dapi.cosmicjs.com/cli/oauth'
  );
}

function send401(
  res: ServerResponse,
  error: string,
  errorDescription: string,
  resourcePath = '',
): void {
  const metadataPath = resourcePath
    ? `/.well-known/oauth-protected-resource${resourcePath}`
    : '/.well-known/oauth-protected-resource';
  const resourceMetadataUrl =
    process.env.MCP_RESOURCE_METADATA_URL ??
    `http://localhost:${PORT}${metadataPath}`;
  res.writeHead(401, {
    'Content-Type': 'application/json; charset=utf-8',
    'WWW-Authenticate': `Bearer realm="cosmic-mcp", error="${error}", error_description="${errorDescription}", resource_metadata="${resourceMetadataUrl}"`,
  });
  res.end(
    JSON.stringify({
      error,
      error_description: errorDescription,
    })
  );
}

function readBody(req: IncomingMessage, maxBytes = 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let received = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function getDescriptor() {
  const bucketToolDescriptors = getToolsForScope('bucket').map((t) => ({
    name: t.name,
    description: t.description,
  }));
  const agentToolDescriptors = getToolsForScope('agent').map((t) => ({
    name: t.name,
    description: t.description,
  }));
  const accountToolDescriptors = getToolsForScope('account').map((t) => ({
    name: t.name,
    description: t.description,
  }));
  return {
    name: SERVER_NAME,
    version: SERVER_VERSION,
    protocol: 'MCP',
    protocolVersion: PROTOCOL_VERSION,
    transport: 'streamable-http',
    description:
      'Cosmic CMS MCP server. Three scopes: `/v1/buckets/{slug}` for bucket-scoped tools (objects, media, types, AI gen) authenticated with bucket keys, `/v1/agent` for the agent signup flow (no prior credentials required) where an AI agent can provision a Cosmic project tied to a human email, and `/v1/account` for payment links for plans, AI tokens, and add-ons, and for website analytics, authenticated with an account token.',
    endpoints: {
      bucket: '/v1/buckets/{bucket-slug}',
      agent: '/v1/agent',
      account: '/v1/account',
    },
    documentation: 'https://www.cosmicjs.com/docs',
    tools: {
      bucket: bucketToolDescriptors,
      agent: agentToolDescriptors,
      account: accountToolDescriptors,
    },
  };
}

function getServerCard() {
  return {
    serverInfo: {
      name: 'Cosmic',
      version: SERVER_VERSION,
    },
    authentication: {
      required: true,
      schemes: ['bearer'],
    },
    tools: getToolsForScope('bucket').map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
    })),
    resources: [],
    prompts: [],
  };
}

function getGlamaClaim(): { $schema: string; claim: string | string[] } | null {
  const raw = process.env.GLAMA_CLAIM_TOKEN?.trim();
  if (!raw) return null;
  const claims = raw.split(',').map((part) => part.trim()).filter(Boolean);
  if (claims.length === 0) return null;
  return {
    $schema: 'https://glama.ai/mcp/schemas/connector.json',
    claim: claims.length === 1 ? claims[0] : claims,
  };
}

function getProtectedResourceMetadata(host: string, resourcePath = '') {
  const scheme = host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https';
  return {
    resource: resourcePath ? `${scheme}://${host}${resourcePath}` : `${scheme}://${host}`,
    bearer_methods_supported: ['header'],
    resource_documentation: 'https://www.cosmicjs.com/docs',
    resource_signing_alg_values_supported: [],
    authorization_servers: [authorizationServer()],
    cosmic: {
      auth_model:
        'Bucket-scoped bearer tokens. `Authorization: Bearer cos_<token>` uses a project API token, created in the Cosmic dashboard under Project settings > API tokens; its scopes decide which tools succeed. Bucket keys also work: `Authorization: Bearer <read_key>` enables read-only tools, and `Authorization: Bearer <read_key>:<write_key>` enables write tools as well. The write key may also be sent via the `X-Cosmic-Write-Key` header. Bucket keys are issued under each bucket\'s API Access settings at https://app.cosmicjs.com.',
    },
  };
}

const RESERVED_V1_PATH_RESPONSE = {
  error: 'not_found',
  error_description:
    'This path is reserved. v1 exposes `/v1/buckets/{slug}`, `/v1/agent`, and `/v1/account`.',
};

interface RouteMatch {
  bucketSlug: string;
}

function matchBucketRoute(pathname: string): RouteMatch | null {
  const m = pathname.match(/^\/v1\/buckets\/([^\/?#]+)\/?$/);
  if (!m) return null;
  return { bucketSlug: decodeURIComponent(m[1]) };
}

const SCOPE_HANDLERS: Record<string, typeof handleAgentMcpRequest> = {
  '/v1/agent': handleAgentMcpRequest,
  '/v1/account': handleAccountMcpRequest,
};

async function handleMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  bucketSlug: string,
): Promise<void> {
  const auth = req.headers['authorization'];
  if (!auth || typeof auth !== 'string') {
    return send401(
      res,
      'invalid_request',
      'Missing Authorization header. Send `Authorization: Bearer <token>` with a project API token, or `Authorization: Bearer <read_key>` for read-only access or `Authorization: Bearer <read_key>:<write_key>` for full access.',
      `/v1/buckets/${bucketSlug}`,
    );
  }
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) {
    return send401(
      res,
      'invalid_request',
      'Authorization header must be `Bearer <token>`, `Bearer <read_key>`, or `Bearer <read_key>:<write_key>`.',
      `/v1/buckets/${bucketSlug}`,
    );
  }
  const bearerToken = m[1].trim();
  if (!bearerToken) {
    return send401(res, 'invalid_token', 'Empty bearer token.', `/v1/buckets/${bucketSlug}`);
  }

  // Scoped API tokens carry their own permissions, which the Cosmic API
  // enforces per request. Bucket keys never start with `cos_`.
  if (bearerToken.startsWith('cos_') && !bearerToken.includes(':')) {
    const client = createBucketClientForRequest({
      bucketSlug,
      token: bearerToken,
    });
    return serveBucketMcp(req, res, { client, bucketSlug, hasWriteAccess: true });
  }

  // Cosmic uses separate read and write keys; the read key cannot write and
  // the write key cannot read. To fit both into one MCP bearer, we accept
  // `<read_key>` for read-only access or `<read_key>:<write_key>` for full
  // access. The fallback header `X-Cosmic-Write-Key` lets clients that can't
  // colon-pack a token (e.g. UIs that strictly validate base64-ish tokens)
  // send the write key out-of-band.
  const colonIdx = bearerToken.indexOf(':');
  let readKey: string;
  let writeKey: string | undefined;
  if (colonIdx >= 0) {
    readKey = bearerToken.slice(0, colonIdx);
    const tail = bearerToken.slice(colonIdx + 1);
    writeKey = tail.length > 0 ? tail : undefined;
  } else {
    readKey = bearerToken;
    writeKey = undefined;
  }

  const headerWriteKey = req.headers['x-cosmic-write-key'];
  if (!writeKey && typeof headerWriteKey === 'string' && headerWriteKey.trim()) {
    writeKey = headerWriteKey.trim();
  }

  if (!readKey) {
    return send401(
      res,
      'invalid_token',
      'Bearer token is empty or only contains a write key. Send `Bearer <read_key>` or `Bearer <read_key>:<write_key>`.',
      `/v1/buckets/${bucketSlug}`,
    );
  }

  const hasWriteAccess = !!writeKey;

  const client = createBucketClientForRequest({
    bucketSlug,
    readKey,
    writeKey,
  });

  return serveBucketMcp(req, res, { client, bucketSlug, hasWriteAccess });
}

const serveBucketMcp = (req: IncomingMessage, res: ServerResponse, ctx: RequestContext) =>
  serveMcp(req, res, 'bucket', (handle) => withRequestContext(ctx, handle));

/**
 * Answer one MCP request with the tools for `scope`. `run` provides the
 * credentials the tool handlers read.
 */
async function serveMcp(
  req: IncomingMessage,
  res: ServerResponse,
  scope: ServerScope,
  run: (handle: () => Promise<void>) => Promise<void>,
): Promise<void> {
  let parsedBody: unknown = undefined;
  if (req.method === 'POST') {
    try {
      const raw = await readBody(req);
      parsedBody = raw.length === 0 ? undefined : JSON.parse(raw);
    } catch (error) {
      return sendJson(res, 400, {
        jsonrpc: '2.0',
        error: {
          code: -32700,
          message: 'Parse error',
          data: { detail: (error as Error).message },
        },
        id: null,
      });
    }
  }

  // Stateless mode: per-request transport + server. Each MCP call is fully
  // isolated, no session state shared across requests, no concurrency
  // surprises if multiple long-running tool calls overlap. This is the
  // canonical pattern from the SDK docs for `sessionIdGenerator: undefined`.
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const mcpServer = createServer({ scope });

  res.on('close', () => {
    transport.close().catch(() => {});
  });

  await mcpServer.connect(transport);

  await run(() => transport.handleRequest(req, res, parsedBody));
}

function readBearer(req: IncomingMessage): string | undefined {
  return req.headers['authorization']?.match(/^Bearer\s+(.+)$/i)?.[1].trim() || undefined;
}

function requestClientIp(req: IncomingMessage): string | undefined {
  const header = req.headers['x-forwarded-for'];
  const raw = Array.isArray(header) ? header.join(',') : header;
  if (typeof raw === 'string' && raw.length) {
    const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress || undefined;
}

async function handleAgentMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  // Agent scope auth: Bearer is OPTIONAL because cosmic_agent_signup is
  // public. cosmic_agent_verify and cosmic_agent_status will throw inside
  // their handlers (via `getAgentKey()`) if no key is present.
  const agentKey = readBearer(req);
  const clientIp = requestClientIp(req);
  return serveMcp(req, res, 'agent', (handle) =>
    withAgentRequestContext({ agentKey, clientIp }, handle),
  );
}

async function handleAccountMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const accountToken = readBearer(req);
  if (!accountToken?.startsWith('cos_')) {
    return send401(
      res,
      accountToken ? 'invalid_token' : 'invalid_request',
      'Send `Authorization: Bearer cos_<token>` with an account token from Account settings. Bucket keys do not work here.',
      '/v1/account',
    );
  }
  return serveMcp(req, res, 'account', (handle) =>
    withAgentRequestContext({ accountToken }, handle),
  );
}

const server = http.createServer(async (req, res) => {
  const requestStart = Date.now();
  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (method !== 'GET' && method !== 'HEAD' && !isOriginAllowed(req.headers.origin)) {
    return sendJson(res, 403, {
      error: 'forbidden_origin',
      error_description: 'Origin not allowed.',
    });
  }

  try {
    if ((method === 'GET' || method === 'HEAD') && pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('ok');
    }

    if ((method === 'GET' || method === 'HEAD') && pathname === '/') {
      return sendJson(res, 200, getDescriptor());
    }

    if (
      (method === 'GET' || method === 'HEAD') &&
      (pathname === '/.well-known/oauth-protected-resource' ||
        pathname.startsWith('/.well-known/oauth-protected-resource/'))
    ) {
      const resourcePath =
        pathname === '/.well-known/oauth-protected-resource'
          ? ''
          : pathname.slice('/.well-known/oauth-protected-resource'.length);
      return sendJson(
        res,
        200,
        getProtectedResourceMetadata(req.headers.host ?? 'localhost', resourcePath),
      );
    }

    if (
      (method === 'GET' || method === 'HEAD') &&
      pathname === '/.well-known/mcp/server-card.json'
    ) {
      return sendJson(res, 200, getServerCard());
    }

    if ((method === 'GET' || method === 'HEAD') && pathname === '/.well-known/glama.json') {
      const claim = getGlamaClaim();
      if (!claim) {
        return sendJson(res, 404, {
          error: 'not_found',
          error_description:
            'Set GLAMA_CLAIM_TOKEN to the claim value Glama shows, then redeploy.',
        });
      }
      return sendJson(res, 200, claim);
    }

    const bucketMatch = matchBucketRoute(pathname);
    if (bucketMatch) {
      if (method !== 'POST' && method !== 'GET' && method !== 'DELETE') {
        res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'POST, GET, DELETE' });
        return res.end(JSON.stringify({ error: 'method_not_allowed' }));
      }
      await handleMcpRequest(req, res, bucketMatch.bucketSlug);
      return;
    }

    const handleScope = SCOPE_HANDLERS[pathname];
    if (handleScope) {
      if (method !== 'POST' && method !== 'GET' && method !== 'DELETE') {
        res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'POST, GET, DELETE' });
        return res.end(JSON.stringify({ error: 'method_not_allowed' }));
      }
      await handleScope(req, res);
      return;
    }

    if (pathname.startsWith('/v1/')) {
      return sendJson(res, 404, RESERVED_V1_PATH_RESPONSE);
    }

    return sendJson(res, 404, {
      error: 'not_found',
      error_description: `No handler for ${method} ${pathname}.`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'unhandled_request_error',
        method,
        pathname,
        error: message,
        latencyMs: Date.now() - requestStart,
      }),
    );
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'internal_error', error_description: message });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      msg: 'mcp_http_listening',
      port: PORT,
      version: SERVER_VERSION,
      protocolVersion: PROTOCOL_VERSION,
    }),
  );
});

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(JSON.stringify({ level: 'info', msg: 'mcp_http_shutdown_starting', signal }));

  server.close(() => {
    console.log(JSON.stringify({ level: 'info', msg: 'mcp_http_shutdown_complete' }));
    process.exit(0);
  });

  setTimeout(() => {
    console.warn(JSON.stringify({ level: 'warn', msg: 'mcp_http_shutdown_force_exit' }));
    process.exit(0);
  }, 25_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
