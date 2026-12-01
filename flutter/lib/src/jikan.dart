// Normalizing client for the MyAnimeList catalogue via Tenrai
// (https://tenrai.org) — the Jikan v4-compatible successor to the Jikan
// public API (api.jikan.moe), which was discontinued on 2026-10-01.
// Tenrai serves the same v4 schema at https://api.tenrai.org/v1; no key
// required. The UI never sees provider shapes. Responses are cached in
// memory for a few minutes; the saved library itself lives in
// SharedPreferences and never needs the network.
// Stored identifiers keep the historical 'jikan' prefix on purpose.

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'models.dart';

enum CatalogErrorKind { rateLimited, network, notFound, server, invalidResponse }

class CatalogException implements Exception {
  CatalogException(this.kind, this.message);
  final CatalogErrorKind kind;
  final String message;

  @override
  String toString() => 'CatalogException($kind): $message';
}

class _CacheEntry {
  _CacheEntry(this.value, this.storedAt);
  final Object value;
  final int storedAt; // ms since epoch
}

class JikanClient {
  JikanClient({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;
  static const _baseUrl = 'https://api.tenrai.org/v1';
  static const _ttlMs = 5 * 60 * 1000;
  static const _maxCache = 200;

  // LinkedHashMap with access-order semantics ≈ LRU.
  final Map<String, _CacheEntry> _cache = {};

  static const Duration _timeout = Duration(seconds: 12);

  T? _cacheGet<T>(String key) {
    final entry = _cache.remove(key);
    if (entry == null) return null;
    if (DateTime.now().millisecondsSinceEpoch - entry.storedAt > _ttlMs) {
      return null; // expired; dropped already
    }
    _cache[key] = entry; // re-insert as most-recent
    return entry.value as T;
  }

  void _cachePut(String key, Object value) {
    _cache.remove(key);
    if (_cache.length >= _maxCache) {
      _cache.remove(_cache.keys.first); // evict oldest
    }
    _cache[key] = _CacheEntry(value, DateTime.now().millisecondsSinceEpoch);
  }

  Future<List<AnimeMeta>> search(String query) async {
    final q = query.trim();
    if (q.isEmpty) return const [];
    final cacheKey = 'search:${q.toLowerCase()}';
    final cached = _cacheGet<List<AnimeMeta>>(cacheKey);
    if (cached != null) return cached;

    final uri = Uri.parse('$_baseUrl/anime').replace(queryParameters: {
      'q': q,
      'limit': '20',
      'order_by': 'members',
      'sort': 'desc',
    });
    final body = await _get(uri);
    final results = _asList(body['data'])
        .map(_normalizeAnime)
        .whereType<AnimeMeta>()
        .toList(growable: false);
    _cachePut(cacheKey, results);
    return results;
  }

  Future<AnimeMeta> detail(int malId, {bool forceRefresh = false}) async {
    final cacheKey = 'anime:$malId';
    if (!forceRefresh) {
      final cached = _cacheGet<AnimeMeta>(cacheKey);
      if (cached != null) return cached;
    }

    final uri = Uri.parse('$_baseUrl/anime/$malId/full');
    final body = await _get(uri);
    final data = _asMap(body['data']);
    if (data == null) {
      throw CatalogException(CatalogErrorKind.invalidResponse,
          'The catalog returned an unusable detail payload.');
    }
    final meta = _normalizeAnime(data);
    if (meta == null) {
      throw CatalogException(CatalogErrorKind.invalidResponse,
          'The catalog returned an unusable detail payload.');
    }
    _cachePut(cacheKey, meta);
    return meta;
  }

  /// Recommendations supplied by MyAnimeList members — not AI-generated.
  Future<List<AnimeMeta>> recommendations(int malId) async {
    final cacheKey = 'recs:$malId';
    final cached = _cacheGet<List<AnimeMeta>>(cacheKey);
    if (cached != null) return cached;

    final uri = Uri.parse('$_baseUrl/anime/$malId/recommendations');
    final body = await _get(uri);
    final seen = <String>{};
    final out = <AnimeMeta>[];
    for (final raw in _asList(body['data'])) {
      final rec = _asMap(raw);
      final entry = _asMap(rec?['entry']);
      if (entry == null) continue;
      final anime = _normalizeAnime(entry);
      if (anime == null) continue;
      if (seen.add(anime.id)) out.add(anime);
      if (out.length >= 12) break;
    }
    _cachePut(cacheKey, out);
    return out;
  }

  void dispose() => _client.close();

  /* ---------------- internals ---------------- */

  Future<Map<String, dynamic>> _get(Uri uri) async {
    final http.Response response;
    try {
      response = await _client.get(uri, headers: const {
        'Accept': 'application/json',
        'User-Agent': 'AnimeTracker/1.0 (+https://github.com/smaaqib/anitracker)',
      }).timeout(_timeout);
    } on SocketException catch (e) {
      throw CatalogException(CatalogErrorKind.network,
          'Could not reach the catalog service. Check your connection and retry. (${e.osError?.message ?? e.message})');
    } on TimeoutException catch (_) {
      throw CatalogException(CatalogErrorKind.network,
          'The catalog service took too long to respond. Retry shortly.');
    } on http.ClientException catch (e) {
      throw CatalogException(CatalogErrorKind.network,
          'Could not reach the catalog service. Check your connection and retry. (${e.message})');
    }

    if (response.statusCode == 429) {
      throw CatalogException(CatalogErrorKind.rateLimited,
          'The catalog service is rate-limiting requests. Wait a moment and retry.');
    }
    if (response.statusCode == 404) {
      throw CatalogException(CatalogErrorKind.notFound,
          'That anime was not found in the catalog.');
    }
    if (response.statusCode >= 500) {
      throw CatalogException(CatalogErrorKind.server,
          'The catalog service had a problem (HTTP ${response.statusCode}). Retry shortly.');
    }
    if (response.statusCode != 200) {
      throw CatalogException(CatalogErrorKind.invalidResponse,
          'Unexpected catalog response (HTTP ${response.statusCode}).');
    }

    try {
      final decoded = jsonDecode(response.body);
      if (decoded is! Map<String, dynamic>) {
        throw CatalogException(CatalogErrorKind.invalidResponse,
            'The catalog returned an unexpected payload.');
      }
      return decoded;
    } on FormatException {
      throw CatalogException(CatalogErrorKind.invalidResponse,
          'The catalog returned malformed data. Retry shortly.');
    }
  }

  static Map<String, dynamic>? _asMap(dynamic value) =>
      value is Map<String, dynamic> ? value : (value is Map ? value.cast<String, dynamic>() : null);

  static List<dynamic> _asList(dynamic value) => value is List ? value : const [];

  static String? _str(Map<String, dynamic>? obj, String key) {
    if (obj == null) return null;
    final v = obj[key];
    if (v is! String) return null;
    final t = v.trim();
    return t.isEmpty ? null : t;
  }

  static int? _int(Map<String, dynamic>? obj, String key) {
    if (obj == null) return null;
    final v = obj[key];
    if (v is num && v.isFinite) return v.truncate();
    if (v is String) return num.tryParse(v)?.truncate();
    return null;
  }

  static double? _double(Map<String, dynamic>? obj, String key) {
    if (obj == null) return null;
    final v = obj[key];
    if (v is num && v.isFinite) return v.toDouble();
    if (v is String) return num.tryParse(v)?.toDouble();
    return null;
  }

  static List<String> _nameList(dynamic value) {
    if (value is! List) return const [];
    final out = <String>[];
    for (final item in value) {
      final name = item is Map ? item['name'] : null;
      if (name is String && name.trim().isNotEmpty) out.add(name.trim());
      if (out.length >= 30) break;
    }
    return out;
  }

  static List<String> _strList(Map<String, dynamic>? obj, String key) {
    if (obj == null) return const [];
    final v = obj[key];
    if (v is! List) return const [];
    return v.whereType<String>().map((s) => s.trim()).where((s) => s.isNotEmpty).take(30).toList();
  }

  static String _normalizeAiringStatus(String raw) {
    final lower = raw.toLowerCase();
    if (lower.contains('currently')) return 'Currently Airing';
    if (lower.contains('not yet')) return 'Not Yet Aired';
    if (lower.contains('finished')) return 'Finished Airing';
    return raw;
  }

  static AnimeMeta? _normalizeAnime(dynamic raw) {
    final obj = _asMap(raw);
    if (obj == null) return null;
    final malId = _int(obj, 'mal_id');
    if (malId == null) return null;
    final title = _str(obj, 'title') ?? _str(obj, 'title_english') ?? _str(obj, 'title_japanese');
    if (title == null) return null;

    final episodes = _int(obj, 'episodes');
    final startYear = _int(obj, 'year');
    final aired = _asMap(obj['aired']);
    final airedProp = _asMap(aired?['prop']);
    final airedFrom = _asMap(airedProp?['from']);
    final airedYear = _int(airedFrom, 'year');

    final images = _asMap(obj['images']);
    final webp = _asMap(images?['webp']);
    final jpg = _asMap(images?['jpg']);
    final image = _str(webp, 'large_image_url') ??
        _str(webp, 'image_url') ??
        _str(jpg, 'large_image_url') ??
        _str(jpg, 'image_url');

    final score = _double(obj, 'score');
    return AnimeMeta(
      id: 'jikan:$malId',
      source: 'jikan',
      malId: malId,
      title: title,
      englishTitle: _str(obj, 'title_english'),
      nativeTitle: _str(obj, 'title_japanese'),
      synonyms: _strList(obj, 'title_synonyms').take(12).toList(growable: false),
      imageUrl: image,
      synopsis: _str(obj, 'synopsis'),
      format: _str(obj, 'type'),
      airingStatus: () {
        final s = _str(obj, 'status');
        return s == null ? null : _normalizeAiringStatus(s);
      }(),
      totalEpisodes: (episodes != null && episodes > 0) ? episodes : null,
      score: (score != null && score >= 0 && score <= 10) ? score : null,
      genres: _nameList(obj['genres']),
      studios: _nameList(obj['studios']),
      startYear: (startYear != null && startYear >= 1900 && startYear <= 2200)
          ? startYear
          : ((airedYear != null && airedYear >= 1900 && airedYear <= 2200) ? airedYear : null),
      season: _str(obj, 'season'),
      broadcastDay: _str(_asMap(obj['broadcast']), 'day'),
      broadcastTime: _str(_asMap(obj['broadcast']), 'time'),
      broadcastTimezone: _str(_asMap(obj['broadcast']), 'timezone'),
      sourceUrl: _str(obj, 'url'),
      lastFetchedAt: DateTime.now().toUtc().toIso8601String(),
    );
  }
}
