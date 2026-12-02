/**
 * Client for the self-hosted DappGo app-data gateway (F3, GCP-COST-20261130).
 *
 * The stock apps keep Firebase anonymous auth as the identity, but user data
 * (push device registration, notification prefs, feedback, account deletion)
 * goes to `https://data.dappgo.com/v1/app/*` instead of Firestore.
 *
 * Like the rest of `mobile/`, this module imports no native or Firebase code:
 * the app passes its auth user, fetch and an AsyncStorage-compatible storage.
 *
 * - `request(method, path, body?)`: Firebase ID token + contract headers,
 *   10 s timeout per attempt, retries with exponential backoff on network
 *   errors, timeouts, 408/429/5xx; one forced token refresh on 401.
 * - `send(op)`: PUT /device and PATCH /prefs go through a small persisted outbox.
 *   A retryable failure keeps the write queued and `flushOutbox()` delivers it
 *   later (app start, foreground). Device writes coalesce to the latest body;
 *   prefs writes merge their dotted `set` maps.
 * - PATCH /prefs that gets 409 `device_not_registered` PUTs the device first
 *   (from the outbox or `getDeviceRegistration`, token optional) and retries once.
 */
import { createFetchWithTimeout, type FetchImplementation } from './fetch-with-timeout';

export type AppGatewayApp = 'us' | 'tw' | 'options';
export type AppGatewayMethod = 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE';

export const APP_GATEWAY_DEFAULT_BASE_URL = 'https://data.dappgo.com';
export const APP_GATEWAY_PATH_PREFIX = '/v1/app/';
export const APP_GATEWAY_TIMEOUT_MS = 10_000;
export const APP_GATEWAY_DEFAULT_RETRIES = 2;
export const APP_GATEWAY_BACKOFF_BASE_MS = 500;
export const APP_GATEWAY_BACKOFF_MAX_MS = 8_000;
export const APP_GATEWAY_OUTBOX_KEY = 'dappgo-app-gateway-outbox-v1';

/** Structural slice of a Firebase `User` (JS SDK or RN Firebase). */
export interface AppGatewayAuthUser {
  getIdToken(forceRefresh?: boolean): Promise<string>;
}

/** AsyncStorage-compatible adapter; only this protocol crosses the boundary. */
export interface AppGatewayStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
}

export interface AppGatewayOptions {
  app: AppGatewayApp;
  /** Returns `auth.currentUser` (may wait for the persisted user to load). */
  getCurrentUser: () => AppGatewayAuthUser | null | undefined | Promise<AppGatewayAuthUser | null | undefined>;
  /** Defaults to the global fetch. */
  fetch?: FetchImplementation;
  /** Persisted outbox; without it the outbox lives in memory only. */
  storage?: AppGatewayStorage;
  /** Defaults to https://data.dappgo.com (an empty value also uses the default). */
  baseUrl?: string | null;
  timeoutMs?: number;
  /** Extra attempts after the first one. */
  retries?: number;
  backoffBaseMs?: number;
  /**
   * Device body (push_token may be omitted) used when PATCH /prefs answers
   * 409 device_not_registered: the client PUTs it, then retries the PATCH once.
   * Lets users who never granted notification permission save prefs.
   */
  getDeviceRegistration?: () => DeviceRegistration | null | undefined | Promise<DeviceRegistration | null | undefined>;
  /** Test seam for the backoff wait. */
  sleep?: (ms: number) => Promise<void>;
  /** Test seam for backoff jitter (0..1). */
  random?: () => number;
}

export interface AppGatewayRequestOptions {
  /** Overrides the client's retry count for this call. */
  retries?: number;
}

export type AppGatewayErrorCode = 'unauthenticated' | 'network' | 'timeout' | 'http' | 'invalid_path';

export class AppGatewayError extends Error {
  readonly code: AppGatewayErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly body: unknown;
  constructor(code: AppGatewayErrorCode, message: string, status = 0, retryable = false, body: unknown = null) {
    super(message);
    this.name = 'AppGatewayError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.body = body;
  }
}

export interface DeviceRegistration {
  bundle_id: string;
  platform: 'ios' | 'android';
  push_token?: string;
  markets_subscribed: string[];
  locale?: string;
  device_tz?: string;
  /** Simulator/emulator registration (real APNs/FCM token), so QA rows are easy to filter. */
  is_simulator?: boolean;
}

/** `{ "path.to.key": value }`, dotted paths with depth at most 3. */
export type PrefsSet = Record<string, unknown>;

export type OutboxOp =
  | { kind: 'device'; body: DeviceRegistration }
  | { kind: 'prefs'; set: PrefsSet };

export interface Outbox {
  device?: DeviceRegistration;
  prefs?: PrefsSet;
}

export type SendResult<T = unknown> = { status: 'sent'; data: T } | { status: 'queued' };

export const PREFS_MAX_DEPTH = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** Throws when a prefs path is empty or deeper than the gateway allows. */
export function assertPrefsPath(path: string): void {
  const parts = path.split('.');
  if (parts.length === 0 || parts.length > PREFS_MAX_DEPTH || parts.some((p) => p.length === 0)) {
    throw new AppGatewayError('invalid_path', `invalid prefs path: ${path}`);
  }
}

/** Applies a dotted `set` map to a copy of `target` (same semantics as the gateway's jsonb deep set). */
export function applyPrefsSet<T extends Record<string, unknown>>(target: T | null | undefined, set: PrefsSet): T {
  const result: Record<string, unknown> = isRecord(target) ? cloneJson(target) : {};
  for (const [path, value] of Object.entries(set)) {
    const parts = path.split('.');
    let node = result;
    for (const part of parts.slice(0, -1)) {
      if (!isRecord(node[part])) node[part] = {};
      node = node[part] as Record<string, unknown>;
    }
    node[parts[parts.length - 1]] = cloneJson(value);
  }
  return result as T;
}

/**
 * Merges a later prefs `set` into an earlier one so the result equals applying
 * both in order: a later key replaces the same key and any key below it; a
 * later key below an earlier object value is folded into that value.
 */
export function mergePrefsSet(earlier: PrefsSet | undefined, later: PrefsSet): PrefsSet {
  const merged: PrefsSet = { ...(earlier ?? {}) };
  for (const [path, value] of Object.entries(later)) {
    for (const key of Object.keys(merged)) {
      if (key === path || key.startsWith(`${path}.`)) delete merged[key];
    }
    const parts = path.split('.');
    let folded = false;
    for (let i = parts.length - 1; i >= 1 && !folded; i -= 1) {
      const ancestor = parts.slice(0, i).join('.');
      if (ancestor in merged && isRecord(merged[ancestor])) {
        merged[ancestor] = applyPrefsSet(merged[ancestor] as Record<string, unknown>, { [parts.slice(i).join('.')]: value });
        folded = true;
      }
    }
    if (!folded) merged[path] = cloneJson(value);
  }
  return merged;
}

/** PATCH /prefs before any PUT /device: the gateway has no user row yet. */
export function isDeviceNotRegistered(error: unknown): boolean {
  return error instanceof AppGatewayError && error.status === 409
    && (error.body as { error?: unknown } | null)?.error === 'device_not_registered';
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function parseRetryAfterMs(header: string | null | undefined): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  return null;
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  let text = '';
  try { text = await response.text(); } catch { return null; }
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

function normalizeBaseUrl(baseUrl: string | null | undefined): string {
  const trimmed = (baseUrl ?? '').trim();
  return (trimmed || APP_GATEWAY_DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function emptyOutbox(outbox: Outbox): boolean {
  return !outbox.device && !(outbox.prefs && Object.keys(outbox.prefs).length > 0);
}

export function createAppGateway(options: AppGatewayOptions) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? APP_GATEWAY_TIMEOUT_MS;
  const defaultRetries = options.retries ?? APP_GATEWAY_DEFAULT_RETRIES;
  const backoffBaseMs = options.backoffBaseMs ?? APP_GATEWAY_BACKOFF_BASE_MS;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options.random ?? Math.random;
  const fetchWithTimeout = createFetchWithTimeout((input, init) => (options.fetch ?? fetch)(input, init));

  let memoryOutbox: Outbox = {};
  let outboxLoaded = !options.storage;
  let storageQueue: Promise<unknown> = Promise.resolve();
  let flushing: Promise<boolean> | null = null;
  let generation = 0;

  function backoffMs(attempt: number, retryAfterMs: number | null): number {
    if (retryAfterMs !== null) return Math.min(retryAfterMs, APP_GATEWAY_BACKOFF_MAX_MS);
    const exp = Math.min(backoffBaseMs * 2 ** attempt, APP_GATEWAY_BACKOFF_MAX_MS);
    return Math.round(exp / 2 + (exp / 2) * random());
  }

  async function idToken(forceRefresh: boolean): Promise<string> {
    const user = await options.getCurrentUser();
    if (!user) throw new AppGatewayError('unauthenticated', 'no signed-in user', 0, true);
    try {
      const token = await user.getIdToken(forceRefresh);
      if (!token) throw new Error('empty token');
      return token;
    } catch (error) {
      if (error instanceof AppGatewayError) throw error;
      // Token refresh needs the network; treat it like a network failure.
      throw new AppGatewayError('network', `id token unavailable: ${String(error)}`, 0, true);
    }
  }

  async function attempt(method: AppGatewayMethod, path: string, body: unknown, forceRefresh: boolean) {
    const token = await idToken(forceRefresh);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'X-DappGo-App': options.app,
      Accept: 'application/json',
      'Cache-Control': 'no-store',
    };
    const init: RequestInit = { method, headers, cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    try {
      return await fetchWithTimeout(`${baseUrl}${path}`, init, timeoutMs);
    } catch (error) {
      const aborted = (error as { name?: string } | null)?.name === 'AbortError';
      throw new AppGatewayError(aborted ? 'timeout' : 'network', aborted ? 'request timed out' : String(error), 0, true);
    }
  }

  /** One gateway call with retries. Resolves with the parsed body (null for 204). */
  async function request<T = unknown>(
    method: AppGatewayMethod,
    path: string,
    body?: unknown,
    requestOptions: AppGatewayRequestOptions = {},
  ): Promise<T> {
    if (!path.startsWith(APP_GATEWAY_PATH_PREFIX)) {
      throw new AppGatewayError('invalid_path', `gateway path must start with ${APP_GATEWAY_PATH_PREFIX}`);
    }
    const retries = requestOptions.retries ?? defaultRetries;
    let refreshed = false;
    let lastError: AppGatewayError | null = null;
    for (let i = 0; i <= retries; i += 1) {
      let retryAfter: number | null = null;
      try {
        let response = await attempt(method, path, body, false);
        if (response.status === 401 && !refreshed) {
          refreshed = true;
          response = await attempt(method, path, body, true);
        }
        if (response.ok) return (await readBody(response)) as T;
        const errorBody = await readBody(response);
        const retryable = isRetryableStatus(response.status);
        lastError = new AppGatewayError('http', `gateway ${method} ${path} -> ${response.status}`, response.status, retryable, errorBody);
        if (!retryable) throw lastError;
        retryAfter = parseRetryAfterMs(response.headers?.get?.('Retry-After'));
      } catch (error) {
        if (!(error instanceof AppGatewayError) || !error.retryable) throw error;
        lastError = error;
        if (error.code === 'unauthenticated') throw error;
      }
      if (i < retries) await sleep(backoffMs(i, retryAfter));
    }
    throw lastError ?? new AppGatewayError('network', 'request failed', 0, true);
  }

  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = storageQueue.then(task, task);
    storageQueue = run.catch(() => undefined);
    return run;
  }

  async function loadOutbox(): Promise<Outbox> {
    if (outboxLoaded) return memoryOutbox;
    try {
      const raw = await options.storage!.getItem(APP_GATEWAY_OUTBOX_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (isRecord(parsed)) {
        memoryOutbox = {
          ...(isRecord(parsed.device) ? { device: parsed.device as unknown as DeviceRegistration } : {}),
          ...(isRecord(parsed.prefs) ? { prefs: parsed.prefs as PrefsSet } : {}),
        };
      }
    } catch { /* unreadable outbox: start empty */ }
    outboxLoaded = true;
    return memoryOutbox;
  }

  async function saveOutbox(next: Outbox): Promise<void> {
    memoryOutbox = next;
    if (!options.storage) return;
    try {
      if (emptyOutbox(next)) await options.storage.removeItem(APP_GATEWAY_OUTBOX_KEY);
      else await options.storage.setItem(APP_GATEWAY_OUTBOX_KEY, JSON.stringify(next));
    } catch { /* memory copy still delivers this session */ }
  }

  function enqueue(op: OutboxOp): Promise<void> {
    if (op.kind === 'prefs') Object.keys(op.set).forEach(assertPrefsPath);
    return serialize(async () => {
      const current = await loadOutbox();
      const next: Outbox = { ...current };
      if (op.kind === 'device') next.device = cloneJson(op.body);
      else next.prefs = mergePrefsSet(current.prefs, op.set);
      await saveOutbox(next);
    });
  }

  /** A copy of what is still waiting to be delivered. */
  function peekOutbox(): Promise<Outbox> {
    return serialize(async () => cloneJson(await loadOutbox()));
  }

  /** Drops queued writes (Delete my data). */
  function clearOutbox(): Promise<void> {
    generation += 1;
    return serialize(() => saveOutbox({}));
  }

  async function deliver(kind: 'device' | 'prefs', outbox: Outbox): Promise<unknown> {
    if (kind === 'device') return request('PUT', '/v1/app/device', outbox.device);
    try {
      return await request('PATCH', '/v1/app/prefs', { set: outbox.prefs });
    } catch (error) {
      if (!isDeviceNotRegistered(error)) throw error;
      const device = outbox.device ?? (await options.getDeviceRegistration?.()) ?? null;
      if (!device) throw error;
      await request('PUT', '/v1/app/device', device);
      return request('PATCH', '/v1/app/prefs', { set: outbox.prefs });
    }
  }

  /**
   * Sends queued writes, device first (prefs need the user row). Resolves true
   * when the outbox is empty afterwards. A permanent (4xx) failure drops that
   * entry so it cannot block later writes.
   */
  function flushOutbox(): Promise<boolean> {
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        for (const kind of ['device', 'prefs'] as const) {
          const startGeneration = generation;
          const snapshot = await peekOutbox();
          if (kind === 'device' ? !snapshot.device : !snapshot.prefs || Object.keys(snapshot.prefs).length === 0) continue;
          let drop = false;
          try {
            await deliver(kind, snapshot);
            drop = true;
          } catch (error) {
            if (error instanceof AppGatewayError && error.retryable) return false;
            drop = true;
          }
          if (drop && startGeneration === generation) {
            await serialize(async () => {
              const current = await loadOutbox();
              const next: Outbox = { ...current };
              // Keep anything enqueued while this write was in flight.
              if (JSON.stringify(current[kind]) === JSON.stringify(snapshot[kind])) delete next[kind];
              await saveOutbox(next);
            });
          }
        }
        return emptyOutbox(await peekOutbox());
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  }

  /**
   * Queue-backed write for PUT /device and PATCH /prefs. Resolves `sent` with
   * the gateway response once delivered, or `queued` when the gateway is
   * unreachable (the outbox keeps it). Rejects on a permanent failure (4xx).
   */
  async function send<T = unknown>(op: OutboxOp): Promise<SendResult<T>> {
    await enqueue(op);
    const startGeneration = generation;
    // Wait for an in-flight flush so ordering stays device -> prefs.
    if (flushing) {
      const empty = await flushing;
      if (!empty) return { status: 'queued' };
    }
    const snapshot = await peekOutbox();
    if (op.kind === 'prefs' && snapshot.device) {
      return (await flushOutbox()) ? { status: 'sent', data: null as T } : { status: 'queued' };
    }
    if (op.kind === 'device' ? !snapshot.device : !snapshot.prefs) {
      // Another flush already delivered it.
      return { status: 'sent', data: null as T };
    }
    try {
      const data = (await deliver(op.kind, snapshot)) as T;
      if (startGeneration === generation) {
        await serialize(async () => {
          const current = await loadOutbox();
          const next: Outbox = { ...current };
          if (JSON.stringify(current[op.kind]) === JSON.stringify(snapshot[op.kind])) delete next[op.kind];
          await saveOutbox(next);
        });
      }
      return { status: 'sent', data };
    } catch (error) {
      if (error instanceof AppGatewayError && error.retryable) return { status: 'queued' };
      await serialize(async () => {
        const current = await loadOutbox();
        const next: Outbox = { ...current };
        if (JSON.stringify(current[op.kind]) === JSON.stringify(snapshot[op.kind])) delete next[op.kind];
        await saveOutbox(next);
      });
      throw error;
    }
  }

  return { request, send, enqueue, flushOutbox, peekOutbox, clearOutbox, baseUrl };
}

export type AppGateway = ReturnType<typeof createAppGateway>;
