import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CatalogError,
  clearCatalogCache,
  getAnimeById,
  jikanIdFromStableId,
  normalizeJikanAnime,
  searchAnime,
} from '../catalog/jikan';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const jikanSearchPayload = {
  data: [
    {
      mal_id: 52991,
      url: 'https://myanimelist.net/anime/52991/Frieren',
      title: 'Sousou no Frieren',
      title_english: 'Frieren: Beyond Journey\'s End',
      title_japanese: '葬送のフリーレン',
      type: 'TV',
      episodes: 28,
      status: 'Finished Airing',
      score: 9.29,
      year: 2023,
      season: 'fall',
      images: { webp: { large_image_url: 'https://cdn.example/frieren-l.jpg' } },
      genres: [{ name: 'Adventure' }, { name: 'Drama' }],
      studios: [{ name: 'Madhouse' }],
      broadcast: { day: 'Fridays', time: '00:00', timezone: 'Asia/Tokyo', string: 'Fridays at 00:00 (JST)' },
      title_synonyms: ['Frieren'],
    },
    {
      mal_id: 999999,
      title: 'Mystery Show',
      type: 'TV',
      episodes: null,
      status: 'Currently Airing',
      score: null,
      images: {},
      genres: [],
      studios: [],
      broadcast: null,
    },
  ],
};

beforeEach(() => {
  clearCatalogCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('normalizeJikanAnime', () => {
  it('maps a full provider payload to the internal model', () => {
    const [raw] = jikanSearchPayload.data;
    const anime = normalizeJikanAnime(raw);
    expect(anime).not.toBeNull();
    expect(anime!.id).toBe('jikan:52991');
    expect(anime!.title).toBe('Sousou no Frieren');
    expect(anime!.englishTitle).toBe('Frieren: Beyond Journey\'s End');
    expect(anime!.totalEpisodes).toBe(28);
    expect(anime!.score).toBe(9.29);
    expect(anime!.startYear).toBe(2023);
    expect(anime!.airingStatus).toBe('Finished Airing');
    expect(anime!.genres).toEqual(['Adventure', 'Drama']);
    expect(anime!.studios).toEqual(['Madhouse']);
    expect(anime!.broadcastDay).toBe('Fridays');
    expect(anime!.broadcastTimezone).toBe('Asia/Tokyo');
    expect(anime!.imageUrl).toBe('https://cdn.example/frieren-l.jpg');
    expect(anime!.sourceUrl).toContain('myanimelist.net');
  });

  it('tolerates missing optional fields without inventing values', () => {
    const anime = normalizeJikanAnime(jikanSearchPayload.data[1]);
    expect(anime).not.toBeNull();
    expect(anime!.totalEpisodes).toBeNull();
    expect(anime!.score).toBeNull();
    expect(anime!.imageUrl).toBeUndefined();
    expect(anime!.broadcastDay).toBeNull();
    expect(anime!.synopsis).toBeUndefined();
  });

  it('rejects payloads without an id or title', () => {
    expect(normalizeJikanAnime({ title: 'No ID' })).toBeNull();
    expect(normalizeJikanAnime({ mal_id: 1 })).toBeNull();
    expect(normalizeJikanAnime(null)).toBeNull();
    expect(normalizeJikanAnime('string')).toBeNull();
  });
});

describe('searchAnime', () => {
  it('returns normalized results for a query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, jikanSearchPayload));
    vi.stubGlobal('fetch', fetchMock);
    const results = await searchAnime('frieren');
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe('jikan:52991');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/anime?'), expect.any(Object));
  });

  it('returns an empty array for a blank query without calling the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await searchAnime('   ')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws CatalogError(rate_limited) on HTTP 429', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(429, {})));
    const err = await searchAnime('x').catch((e) => e);
    expect(err).toBeInstanceOf(CatalogError);
    expect((err as CatalogError).kind).toBe('rate_limited');
  });

  it('throws CatalogError(network) when fetch rejects (offline)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await searchAnime('x').catch((e) => e);
    expect((err as CatalogError).kind).toBe('network');
  });

  it('throws CatalogError(invalid_response) on malformed JSON payloads', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, 'garbage')));
    const err = await searchAnime('x').catch((e) => e);
    expect((err as CatalogError).kind).toBe('invalid_response');
  });

  it('serves repeat queries from the short-lived cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, jikanSearchPayload));
    vi.stubGlobal('fetch', fetchMock);
    await searchAnime('frieren');
    await searchAnime('FRIEREN');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('getAnimeById', () => {
  it('normalizes detail payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { data: jikanSearchPayload.data[0] })),
    );
    const anime = await getAnimeById('jikan:52991');
    expect(anime.title).toBe('Sousou no Frieren');
  });

  it('throws not_found on HTTP 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(404, {})));
    const err = await getAnimeById('jikan:12345').catch((e) => e);
    expect((err as CatalogError).kind).toBe('not_found');
  });

  it('rejects invalid stable ids', async () => {
    await expect(getAnimeById('local:abc')).rejects.toBeInstanceOf(CatalogError);
  });
});

describe('jikanIdFromStableId', () => {
  it('parses jikan ids only', () => {
    expect(jikanIdFromStableId('jikan:52991')).toBe(52991);
    expect(jikanIdFromStableId('local:abc')).toBeNull();
    expect(jikanIdFromStableId('jikan:abc')).toBeNull();
  });
});
