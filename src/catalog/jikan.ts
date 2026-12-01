/**
 * Catalog adapter for the MyAnimeList catalogue via Tenrai (https://tenrai.org),
 * the schema-compatible successor to the Jikan public API (api.jikan.moe),
 * which was discontinued on 2026-10-01. Implements the Jikan v4 schema at
 * https://api.tenrai.org/v1 — same payloads, no key required.
 *
 * The UI never sees provider response shapes — everything goes through
 * `normalizeJikanAnime`. Handles timeouts, rate limits, malformed payloads,
 * and keeps a short-lived in-memory cache to avoid hammering the API.
 *
 * Stored identifiers keep the historical `jikan:` prefix on purpose: user
 * libraries and exported backups reference them, so they are not renamed.
 */
import type { AnimeMetadata } from '../types';

const API_BASE = 'https://api.tenrai.org/v1';
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 200;
const DEFAULT_TIMEOUT_MS = 12_000;

export type CatalogErrorKind =
  | 'rate_limited'
  | 'network'
  | 'timeout'
  | 'not_found'
  | 'server'
  | 'invalid_response';

export class CatalogError extends Error {
  kind: CatalogErrorKind;
  status?: number;
  constructor(kind: CatalogErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'CatalogError';
    this.kind = kind;
    this.status = status;
  }
}

interface CacheEntry {
  at: number;
  value: unknown;
}

const cache = new Map<string, CacheEntry>();

export function clearCatalogCache(): void {
  cache.clear();
}

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}

function cacheSet(key: string, value: unknown): void {
  if (cache.size >= CACHE_MAX) {
    // Evict oldest entry.
    let oldestKey: string | null = null;
    let oldestAt = Infinity;
    for (const [k, v] of cache) {
      if (v.at < oldestAt) {
        oldestAt = v.at;
        oldestKey = k;
      }
    }
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { at: Date.now(), value });
}

export interface FetchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function jget<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { signal, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timer);
      throw new CatalogError('network', 'Request was cancelled.');
    }
    signal.addEventListener('abort', onOuterAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onOuterAbort);
    if (timedOut) {
      throw new CatalogError('timeout', 'The catalog service took too long to respond. Check your connection and retry.');
    }
    if (signal?.aborted) {
      throw new CatalogError('network', 'Request was cancelled.');
    }
    throw new CatalogError('network', 'Could not reach the catalog service. Check your connection and retry.');
  }
  window.clearTimeout(timer);
  signal?.removeEventListener('abort', onOuterAbort);

  if (response.status === 429) {
    throw new CatalogError('rate_limited', 'The catalog service is rate-limiting requests. Wait a moment and retry.', 429);
  }
  if (response.status === 404) {
    throw new CatalogError('not_found', 'That anime was not found in the catalog.', 404);
  }
  if (response.status >= 500) {
    throw new CatalogError('server', `The catalog service had a problem (HTTP ${response.status}). Retry shortly.`, response.status);
  }
  if (!response.ok) {
    throw new CatalogError('server', `Unexpected catalog response (HTTP ${response.status}).`, response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new CatalogError('invalid_response', 'The catalog returned malformed data. Retry shortly.');
  }
}

/* ---------- normalization ---------- */

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function strOrNull(value: unknown): string | null {
  const s = str(value);
  return s ? s : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function yearOf(raw: Record<string, unknown>): number | null {
  const direct = num(raw.year);
  if (direct && direct >= 1900 && direct <= 2200) return Math.floor(direct);
  const aired = raw.aired as Record<string, unknown> | undefined;
  const prop = aired?.prop as Record<string, unknown> | undefined;
  const from = prop?.from as Record<string, unknown> | undefined;
  const y = num(from?.year);
  return y && y >= 1900 && y <= 2200 ? Math.floor(y) : null;
}

function normalizeAiringStatus(value: unknown): string | undefined {
  const s = str(value);
  if (!s) return undefined;
  const lower = s.toLowerCase();
  if (lower.includes('currently')) return 'Currently Airing';
  if (lower.includes('not yet')) return 'Not Yet Aired';
  if (lower.includes('finished')) return 'Finished Airing';
  return s; // unknown wording: keep provider's text rather than inventing
}

function imageOf(raw: Record<string, unknown>): string | undefined {
  const images = raw.images as Record<string, any> | undefined;
  return (
    str(images?.webp?.large_image_url) ??
    str(images?.webp?.image_url) ??
    str(images?.jpg?.large_image_url) ??
    str(images?.jpg?.image_url)
  );
}

function namedArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const name = item && typeof item === 'object' ? str((item as Record<string, unknown>).name) : undefined;
    if (name) out.push(name);
  }
  return out;
}

/** Normalize any provider anime payload (search result or detail) into our model. */
export function normalizeJikanAnime(raw: unknown): AnimeMetadata | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const malId = num(obj.mal_id);
  const title = str(obj.title) ?? str(obj.title_english) ?? str(obj.title_japanese);
  if (malId === null || !title) return null;

  const episodes = num(obj.episodes);
  const broadcast = obj.broadcast as Record<string, unknown> | null | undefined;

  return {
    id: `jikan:${malId}`,
    source: 'jikan',
    sourceId: String(malId),
    title,
    englishTitle: str(obj.title_english),
    nativeTitle: str(obj.title_japanese),
    synonyms: asSynonyms(obj.title_synonyms),
    imageUrl: imageOf(obj),
    synopsis: str(obj.synopsis),
    format: str(obj.type),
    airingStatus: normalizeAiringStatus(obj.status),
    totalEpisodes: episodes && episodes > 0 ? Math.floor(episodes) : null,
    score: num(obj.score),
    genres: namedArray(obj.genres),
    studios: namedArray(obj.studios),
    startYear: yearOf(obj),
    season: str(obj.season),
    broadcastDay: broadcast ? strOrNull(broadcast.day) : null,
    broadcastTime: broadcast ? strOrNull(broadcast.time) : null,
    broadcastTimezone: broadcast ? strOrNull(broadcast.timezone) : null,
    sourceUrl: strOrNull(obj.url),
    lastFetchedAt: new Date().toISOString(),
  };
}

function asSynonyms(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.map(str).filter((s): s is string => Boolean(s)).slice(0, 12);
  return out.length ? out : undefined;
}

export interface CatalogPage {
  results: AnimeMetadata[];
  hasNextPage: boolean;
}

export async function searchAnime(query: string, options: FetchOptions = {}): Promise<AnimeMetadata[]> {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = `search:${q.toLowerCase()}`;
  const cached = cacheGet<AnimeMetadata[]>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    q,
    limit: '20',
    order_by: 'members',
    sort: 'desc',
  });
  const payload = await jget<{ data?: unknown[] }>(`/anime?${params.toString()}`, options);
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new CatalogError('invalid_response', 'The catalog returned an unexpected search payload.');
  }
  const results = payload.data
    .map(normalizeJikanAnime)
    .filter((a): a is AnimeMetadata => a !== null);
  cacheSet(cacheKey, results);
  return results;
}

export function jikanIdFromStableId(stableId: string): number | null {
  const match = /^jikan:(\d+)$/.exec(stableId);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isSafeInteger(n) ? n : null;
}

export async function getAnimeById(stableId: string, options: FetchOptions = {}): Promise<AnimeMetadata> {
  const malId = jikanIdFromStableId(stableId);
  if (malId === null) {
    throw new CatalogError('invalid_response', 'Invalid catalog id.');
  }
  const cacheKey = `anime:${malId}`;
  const cached = cacheGet<AnimeMetadata>(cacheKey);
  if (cached) return cached;

  const payload = await jget<{ data?: unknown }>(`/anime/${malId}/full`, options);
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new CatalogError('invalid_response', 'The catalog returned an unexpected detail payload.');
  }
  const anime = normalizeJikanAnime(payload.data);
  if (!anime) {
    throw new CatalogError('invalid_response', 'The catalog returned an unusable detail payload.');
  }
  cacheSet(cacheKey, anime);
  return anime;
}

/** Recommendations supplied by MyAnimeList users, normalized. Not AI-generated. */
export async function getRecommendations(
  stableId: string,
  options: FetchOptions = {},
): Promise<AnimeMetadata[]> {
  const malId = jikanIdFromStableId(stableId);
  if (malId === null) return [];
  const cacheKey = `recs:${malId}`;
  const cached = cacheGet<AnimeMetadata[]>(cacheKey);
  if (cached) return cached;

  const payload = await jget<{ data?: Array<{ entry?: unknown }> }>(
    `/anime/${malId}/recommendations`,
    options,
  );
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new CatalogError('invalid_response', 'The catalog returned an unexpected recommendations payload.');
  }
  const seen = new Set<string>();
  const out: AnimeMetadata[] = [];
  for (const item of payload.data) {
    const anime = normalizeJikanAnime(item?.entry);
    if (anime && !seen.has(anime.id)) {
      seen.add(anime.id);
      out.push(anime);
    }
    if (out.length >= 12) break;
  }
  cacheSet(cacheKey, out);
  return out;
}

/** Build a stable local id for manually created anime (cannot collide with jikan:<id>). */
export function createLocalAnimeId(): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `local:${uuid}`;
}
