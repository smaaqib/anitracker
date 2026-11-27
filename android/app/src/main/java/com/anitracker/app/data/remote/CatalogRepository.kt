package com.anitracker.app.data.remote

import com.anitracker.app.data.AnimeMeta
import com.anitracker.app.data.remote.dto.AnimeDto
import java.io.IOException
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

enum class CatalogErrorKind { RATE_LIMITED, NETWORK, NOT_FOUND, SERVER, INVALID_RESPONSE }

class CatalogException(val kind: CatalogErrorKind, message: String) : Exception(message)

/**
 * Normalizing wrapper around the Jikan API. The UI never sees provider shapes.
 * Responses are cached in memory for a few minutes; the saved library itself
 * lives in Room and never needs the network.
 */
class CatalogRepository private constructor(private val service: JikanService) {

    private val ttlMs = TimeUnit.MINUTES.toMillis(5)

    @Suppress("UNCHECKED_CAST")
    private val cache: LinkedHashMap<String, Pair<Long, Any>> = object : LinkedHashMap<String, Pair<Long, Any>>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Pair<Long, Any>>?): Boolean =
            size > MAX_CACHE
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T> cacheGet(key: String): T? {
        synchronized(cache) {
            val entry = cache[key] ?: return null
            if (System.currentTimeMillis() - entry.first > ttlMs) {
                cache.remove(key)
                return null
            }
            return entry.second as T
        }
    }

    private fun cachePut(key: String, value: Any) {
        synchronized(cache) {
            cache[key] = System.currentTimeMillis() to value
        }
    }

    suspend fun search(query: String): List<AnimeMeta> {
        val q = query.trim()
        if (q.isEmpty()) return emptyList()
        val cacheKey = "search:${q.lowercase()}"
        cacheGet<List<AnimeMeta>>(cacheKey)?.let { return it }

        val response = call { service.search(q) }
        val raw = response.data ?: throw CatalogException(
            CatalogErrorKind.INVALID_RESPONSE,
            "The catalog returned an unexpected search payload.",
        )
        val results = raw.mapNotNull(::normalize)
        cachePut(cacheKey, results)
        return results
    }

    suspend fun detail(malId: Long): AnimeMeta {
        val cacheKey = "anime:$malId"
        cacheGet<AnimeMeta>(cacheKey)?.let { return it }

        val response = call { service.detail(malId) }
        val anime = response.data?.let(::normalize) ?: throw CatalogException(
            CatalogErrorKind.INVALID_RESPONSE,
            "The catalog returned an unusable detail payload.",
        )
        cachePut(cacheKey, anime)
        return anime
    }

    /** Recommendations supplied by MyAnimeList members — not AI-generated. */
    suspend fun recommendations(malId: Long): List<AnimeMeta> {
        val cacheKey = "recs:$malId"
        cacheGet<List<AnimeMeta>>(cacheKey)?.let { return it }

        val response = call { service.recommendations(malId) }
        val seen = HashSet<String>()
        val out = ArrayList<AnimeMeta>()
        for (item in response.data.orEmpty()) {
            val anime = item.entry?.let(::normalize) ?: continue
            if (seen.add(anime.id)) out.add(anime)
            if (out.size >= 12) break
        }
        cachePut(cacheKey, out)
        return out
    }

    private suspend fun <T> call(block: suspend () -> T): T {
        try {
            return block()
        } catch (e: HttpException) {
            when (val code = e.code()) {
                429 -> throw CatalogException(CatalogErrorKind.RATE_LIMITED, "The catalog service is rate-limiting requests. Wait a moment and retry.")
                404 -> throw CatalogException(CatalogErrorKind.NOT_FOUND, "That anime was not found in the catalog.")
                else -> if (code >= 500) {
                    throw CatalogException(CatalogErrorKind.SERVER, "The catalog service had a problem (HTTP $code). Retry shortly.")
                } else {
                    throw CatalogException(CatalogErrorKind.SERVER, "Unexpected catalog response (HTTP $code).")
                }
            }
        } catch (e: IOException) {
            throw CatalogException(CatalogErrorKind.NETWORK, "Could not reach the catalog service. Check your connection and retry.")
        }
    }

    /* ---------- normalization ---------- */

    private fun normalize(dto: AnimeDto): AnimeMeta? {
        val malId = dto.malId ?: return null
        val title = dto.title?.takeIf { it.isNotBlank() }
            ?: dto.titleEnglish?.takeIf { it.isNotBlank() }
            ?: dto.titleJapanese?.takeIf { it.isNotBlank() }
            ?: return null

        val episodes = dto.episodes
        val airedYear = dto.aired?.prop?.from?.year
        val image = dto.images?.webp?.large
            ?: dto.images?.webp?.normal
            ?: dto.images?.jpg?.large
            ?: dto.images?.jpg?.normal

        return AnimeMeta(
            id = "jikan:$malId",
            source = "jikan",
            malId = malId,
            title = title,
            englishTitle = dto.titleEnglish?.takeIf { it.isNotBlank() },
            nativeTitle = dto.titleJapanese?.takeIf { it.isNotBlank() },
            synonyms = dto.titleSynonyms.orEmpty().filter { it.isNotBlank() }.take(12),
            imageUrl = image,
            synopsis = dto.synopsis?.takeIf { it.isNotBlank() },
            format = dto.type?.takeIf { it.isNotBlank() },
            airingStatus = normalizeAiringStatus(dto.status),
            totalEpisodes = episodes?.takeIf { it > 0 },
            score = dto.score,
            genres = dto.genres.orEmpty().mapNotNull { it.name?.takeIf { n -> n.isNotBlank() } },
            studios = dto.studios.orEmpty().mapNotNull { it.name?.takeIf { n -> n.isNotBlank() } },
            startYear = dto.year?.takeIf { it in 1900..2200 } ?: airedYear?.takeIf { it in 1900..2200 },
            season = dto.season?.takeIf { it.isNotBlank() },
            broadcastDay = dto.broadcast?.day?.takeIf { it.isNotBlank() },
            broadcastTime = dto.broadcast?.time?.takeIf { it.isNotBlank() },
            broadcastTimezone = dto.broadcast?.timezone?.takeIf { it.isNotBlank() },
            sourceUrl = dto.url?.takeIf { it.isNotBlank() },
            lastFetchedAt = java.time.Instant.now().toString(),
        )
    }

    private fun normalizeAiringStatus(value: String?): String? {
        val s = value?.takeIf { it.isNotBlank() } ?: return null
        val lower = s.lowercase()
        return when {
            lower.contains("currently") -> "Currently Airing"
            lower.contains("not yet") -> "Not Yet Aired"
            lower.contains("finished") -> "Finished Airing"
            else -> s
        }
    }

    companion object {
        private const val MAX_CACHE = 200

        @Volatile
        private var instance: CatalogRepository? = null

        fun get(context: android.content.Context): CatalogRepository =
            instance ?: synchronized(this) {
                instance ?: build(context).also { instance = it }
            }

        private fun build(context: android.content.Context): CatalogRepository {
            val cacheDir = java.io.File(context.cacheDir, "http-cache")
            val client = OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(12, TimeUnit.SECONDS)
                .cache(okhttp3.Cache(cacheDir, 10L * 1024 * 1024))
                .build()
            val retrofit = Retrofit.Builder()
                .baseUrl("https://api.jikan.moe/v4/")
                .client(client)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
            return CatalogRepository(retrofit.create(JikanService::class.java))
        }
    }
}
