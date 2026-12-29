/**
 * Lightweight dapi (cosmic-backend) client for the agent and account scopes.
 *
 * The bucket-scope MCP talks to api.cosmicjs.com (the data plane) via the
 * Cosmic SDK. These scopes talk to a *different* API: dapi.cosmicjs.com (the
 * control plane / dashboard API), where /v3/agents/* and billing live. Both go
 * to different hosts and use different auth shapes, so they need separate
 * clients.
 *
 * No SDK exists for dapi; we just use fetch.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export type DapiEnvironment = 'production' | 'staging';

export interface AgentRequestContext {
  /** Optional agent_key for verify/status. signup does not require one. */
  agentKey?: string;
  /** Account token for the account scope. */
  accountToken?: string;
  /** Real caller IP, forwarded to dapi on hosted agent signup. */
  clientIp?: string;
}

const agentRequestContextStorage = new AsyncLocalStorage<AgentRequestContext>();

export function withAgentRequestContext<T>(
  ctx: AgentRequestContext,
  fn: () => Promise<T>,
): Promise<T> {
  return agentRequestContextStorage.run(ctx, fn);
}

export function getAgentRequestContext(): AgentRequestContext | undefined {
  return agentRequestContextStorage.getStore();
}

export function getDapiEnvironment(): DapiEnvironment {
  const raw = (process.env.COSMIC_API_ENVIRONMENT ?? '').toLowerCase().trim();
  return raw === 'staging' ? 'staging' : 'production';
}

export function getDapiBaseUrl(): string {
  const override = process.env.COSMIC_DAPI_URL?.trim();
  if (override) return override.replace(/\/$/, '');
  return getDapiEnvironment() === 'staging'
    ? 'https://dapi.cosmic-staging.com/v3'
    : 'https://dapi.cosmicjs.com/v3';
}

/**
 * Resolve the agent_key to use for an authenticated call. Order of precedence:
 *   1. Explicit argument on the tool call.
 *   2. Per-request context (HTTP mode Authorization header).
 *   3. COSMIC_AGENT_KEY env var (stdio mode).
 * Throws a Zod-friendly Error if none is set.
 */
export function getAgentKey(explicit?: string): string {
  const fromArg = explicit?.trim();
  if (fromArg) return fromArg;
  const ctx = agentRequestContextStorage.getStore();
  if (ctx?.agentKey) return ctx.agentKey;
  const env = process.env.COSMIC_AGENT_KEY?.trim();
  if (env) return env;
  throw new Error(
    'Agent key is required. Pass agent_key from cosmic_agent_signup, send `Authorization: Bearer agk_<...>`, or set COSMIC_AGENT_KEY.',
  );
}

/** The account token to use: per-request in HTTP mode, COSMIC_TOKEN in stdio. */
export function getAccountToken(): string {
  const token =
    agentRequestContextStorage.getStore()?.accountToken || process.env.COSMIC_TOKEN?.trim();
  if (token) return token;
  throw new Error(
    'An account token is required. In HTTP mode, send `Authorization: Bearer cos_<...>`. In stdio mode, set COSMIC_TOKEN.',
  );
}

interface DapiRequestOptions {
  method: 'GET' | 'POST';
  path: string; // e.g. '/agents/sign-up'
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  /** Send the agent key. */
  authenticated?: boolean;
  /** Agent key from the tool call. Takes priority over the header and env. */
  agentKey?: string;
  /** Send this token instead of the agent key. */
  token?: string;
}

export interface DapiError extends Error {
  status: number;
  code?: string;
  body?: unknown;
}

export async function dapiRequest<T>(opts: DapiRequestOptions): Promise<T> {
  const query = opts.query ? `?${new URLSearchParams(opts.query)}` : '';
  const url = `${getDapiBaseUrl()}${opts.path}${query}`;
  // dapi rejects most routes without an allowed Origin before it checks the token.
  const headers: Record<string, string> = { Origin: 'https://app.cosmicjs.com', ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token || opts.authenticated) {
    headers['Authorization'] = `Bearer ${opts.token ?? getAgentKey(opts.agentKey)}`;
  }
  const clientIp = agentRequestContextStorage.getStore()?.clientIp;
  const mcpSecret = process.env.COSMIC_MCP_CLIENT_IP_SECRET?.trim();
  if (clientIp && mcpSecret) {
    headers['X-Cosmic-Client-IP'] = clientIp;
    headers['X-Cosmic-MCP-Secret'] = mcpSecret;
  }

  const res = await fetch(url, {
    method: opts.method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const err = new Error(
      typeof parsed === 'object' && parsed !== null && 'message' in parsed
        ? String((parsed as { message?: unknown }).message)
        : `dapi request failed (${res.status})`,
    ) as DapiError;
    err.status = res.status;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'code' in parsed &&
      typeof (parsed as { code?: unknown }).code === 'string'
    ) {
      err.code = (parsed as { code: string }).code;
    }
    err.body = parsed;
    throw err;
  }

  return parsed as T;
}

/** A request as the owner of the account token. */
export const accountRequest = <T>(
  opts: Omit<DapiRequestOptions, 'authenticated' | 'token'>,
): Promise<T> => dapiRequest<T>({ ...opts, token: getAccountToken() });
