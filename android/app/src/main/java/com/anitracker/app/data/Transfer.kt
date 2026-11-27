package com.anitracker.app.data

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Versioned JSON export/import. The schema is deliberately the SAME as the
 * web app's `anitracker` backup (schema v1): identical keys and semantics, so
 * a backup written here can be imported there and vice versa. Not
 * byte-identical (key order/spacing differ) — semantically identical.
 */

enum class DuplicateStrategy { SKIP, REPLACE }

data class ImportData(
    val items: List<LibraryItem>,
    val theme: ThemePreference?,
    val libraryView: LibraryView?,
    val invalidEntries: Int,
    val invalidAnime: Int,
    val warnings: List<String>,
)

sealed interface ImportParseResult {
    data class Ok(val data: ImportData) : ImportParseResult
    data class Err(val message: String) : ImportParseResult
}

data class ImportSummary(
    val added: Int,
    val duplicates: Int,
    val toSkip: Int,
    val toReplace: Int,
    val invalidRecords: Int,
)

object TransferJson {

    fun buildExport(items: List<LibraryItem>, theme: ThemePreference, view: LibraryView): String {
        val animeById = JSONObject()
        val entriesByAnimeId = JSONObject()
        for (item in items) {
            animeById.put(item.meta.id, animeToJson(item.meta))
            entriesByAnimeId.put(item.meta.id, entryToJson(item.entry, item.meta.id))
        }
        val prefs = JSONObject()
        prefs.put("theme", theme.wire)
        prefs.put("libraryView", view.wire)
        val root = JSONObject()
        root.put("app", EXPORT_APP)
        root.put("schemaVersion", SCHEMA_VERSION)
        root.put("exportedAt", nowIso())
        root.put("animeById", animeById)
        root.put("entriesByAnimeId", entriesByAnimeId)
        root.put("preferences", prefs)
        return root.toString(2)
    }

    fun parse(text: String): ImportParseResult {
        if (text.length > 25 * 1024 * 1024) {
            return ImportParseResult.Err(
                "That file is larger than 25 MB — it does not look like an Anime Tracker backup.",
            )
        }
        val root: JSONObject = try {
            JSONObject(text)
        } catch (e: JSONException) {
            return ImportParseResult.Err("The file is not valid JSON. Nothing was imported.")
        }

        val app = root.optString("app", EXPORT_APP)
        if (app != EXPORT_APP) {
            return ImportParseResult.Err("This backup is for \"$app\", not Anime Tracker.")
        }
        val schemaVersion = root.optInt("schemaVersion", SCHEMA_VERSION)
        if (schemaVersion > SCHEMA_VERSION) {
            return ImportParseResult.Err(
                "This backup uses schema v$schemaVersion, newer than this app supports (v$SCHEMA_VERSION). Update the app and try again.",
            )
        }
        if (!root.has("entriesByAnimeId") && !root.has("animeById")) {
            return ImportParseResult.Err("The file has no library data (missing entriesByAnimeId).")
        }

        val warnings = mutableListOf<String>()

        // ---- catalog metadata ----
        val animeById = HashMap<String, AnimeMeta>()
        var invalidAnime = 0
        root.optJSONObject("animeById")?.let { animeObj ->
            for (key in animeObj.keys()) {
                val raw = animeObj.optJSONObject(key)
                val meta = raw?.let { parseAnime(it, key) }
                if (meta == null) invalidAnime += 1 else animeById[meta.id] = meta
            }
        }

        // ---- entries (carry their anime id alongside) ----
        // Hand-authored files could repeat an id under different keys; last one wins,
        // keeping the result deterministic and duplicate-free.
        val parsedById = LinkedHashMap<String, LibraryEntry>()
        var invalidEntries = 0
        root.optJSONObject("entriesByAnimeId")?.let { entriesObj ->
            for (key in entriesObj.keys()) {
                val raw = entriesObj.optJSONObject(key)
                val animeId = raw?.let { entryAnimeId(it, key) }
                val entry = raw?.let { parseEntry(it) }
                if (animeId == null || entry == null) {
                    invalidEntries += 1
                    continue
                }
                if (!animeById.containsKey(animeId)) {
                    // An entry with no catalog metadata cannot be displayed honestly.
                    invalidEntries += 1
                    continue
                }
                parsedById[animeId] = entry
            }
        }
        val parsed = parsedById.entries.map { (id, entry) -> id to entry }

        if (parsed.isEmpty() && invalidEntries > 0) {
            return ImportParseResult.Err("Every library entry in the file was invalid. Nothing was imported.")
        }
        if (parsed.isEmpty() && invalidAnime > 0) {
            return ImportParseResult.Err("Every catalog record in the file was invalid. Nothing was imported.")
        }

        // ---- preferences ----
        var theme: ThemePreference? = null
        var view: LibraryView? = null
        root.optJSONObject("preferences")?.let { prefs ->
            theme = when (prefs.optString("theme", "")) {
                "light" -> ThemePreference.LIGHT
                "dark" -> ThemePreference.DARK
                "system" -> ThemePreference.SYSTEM
                else -> null
            }
            view = when (prefs.optString("libraryView", "")) {
                "grid" -> LibraryView.GRID
                "list" -> LibraryView.LIST
                else -> null
            }
        }

        if (invalidAnime > 0) warnings += "Dropped $invalidAnime invalid catalog record(s)."
        if (invalidEntries > 0) {
            warnings += "Dropped $invalidEntries invalid entr${if (invalidEntries == 1) "y" else "ies"}."
        }

        val items = parsed.map { (animeId, entry) ->
            LibraryItem(meta = animeById.getValue(animeId), entry = entry)
        }
        return ImportParseResult.Ok(
            ImportData(
                items = items,
                theme = theme,
                libraryView = view,
                invalidEntries = invalidEntries,
                invalidAnime = invalidAnime,
                warnings = warnings,
            ),
        )
    }

    fun summarize(
        currentIds: Set<String>,
        data: ImportData,
        strategy: DuplicateStrategy,
    ): ImportSummary {
        val duplicates = data.items.count { it.meta.id in currentIds }
        val added = data.items.size - duplicates
        return ImportSummary(
            added = added,
            duplicates = duplicates,
            toSkip = if (strategy == DuplicateStrategy.SKIP) duplicates else 0,
            toReplace = if (strategy == DuplicateStrategy.REPLACE) duplicates else 0,
            invalidRecords = data.invalidEntries + data.invalidAnime,
        )
    }

    /* ---------- internal helpers ---------- */

    private fun entryAnimeId(obj: JSONObject, key: String): String? =
        obj.optString("animeId", "").takeIf { it.isNotBlank() }
            ?: key.takeIf { it.isNotBlank() }

    private fun optStr(obj: JSONObject, key: String): String? =
        if (!obj.has(key) || obj.isNull(key)) null else obj.optString(key).takeIf { it.isNotBlank() }

    private fun optList(obj: JSONObject, key: String): List<String> {
        val arr: JSONArray = obj.optJSONArray(key) ?: return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val s = arr.optString(i)
            if (!s.isNullOrBlank()) out.add(s.take(120))
        }
        return out
    }

    private fun optInt(obj: JSONObject, key: String): Int? {
        if (!obj.has(key) || obj.isNull(key)) return null
        val d = obj.optDouble(key, Double.NaN)
        if (d.isNaN() || d.isInfinite()) return null
        return d.toLong().coerceIn(Int.MIN_VALUE.toLong(), Int.MAX_VALUE.toLong()).toInt()
    }

    private fun optDoubleIn(obj: JSONObject, key: String, min: Double, max: Double): Double? {
        if (!obj.has(key) || obj.isNull(key)) return null
        val d = obj.optDouble(key, Double.NaN)
        return if (d.isNaN() || d < min || d > max) null else d
    }

    private fun parseAnime(obj: JSONObject, key: String): AnimeMeta? {
        val id = optStr(obj, "id") ?: key.takeIf { it.isNotBlank() } ?: return null
        val title = optStr(obj, "title") ?: return null
        val source = when (val s = optStr(obj, "source")) {
            "jikan", "manual" -> s
            else -> if (id.startsWith("local:")) "manual" else "jikan"
        }
        return AnimeMeta(
            id = id,
            source = source,
            malId = optInt(obj, "malId")?.toLong() ?: optStr(obj, "sourceId")?.toLongOrNull(),
            title = title.take(300),
            englishTitle = optStr(obj, "englishTitle"),
            nativeTitle = optStr(obj, "nativeTitle"),
            synonyms = optList(obj, "synonyms"),
            imageUrl = optStr(obj, "imageUrl"),
            synopsis = optStr(obj, "synopsis")?.take(4000),
            format = optStr(obj, "format"),
            airingStatus = optStr(obj, "airingStatus"),
            totalEpisodes = optInt(obj, "totalEpisodes")?.takeIf { it > 0 },
            score = optDoubleIn(obj, "score", 0.0, 10.0),
            genres = optList(obj, "genres"),
            studios = optList(obj, "studios"),
            startYear = optInt(obj, "startYear")?.takeIf { it in 1900..2200 },
            season = optStr(obj, "season"),
            broadcastDay = optStr(obj, "broadcastDay"),
            broadcastTime = optStr(obj, "broadcastTime"),
            broadcastTimezone = optStr(obj, "broadcastTimezone"),
            sourceUrl = optStr(obj, "sourceUrl"),
            lastFetchedAt = optStr(obj, "lastFetchedAt"),
        )
    }

    private fun parseEntry(obj: JSONObject): LibraryEntry? {
        val status = TrackingStatus.fromWire(obj.optString("status", "")) ?: return null
        val now = nowIso()
        val createdAt = optStr(obj, "createdAt") ?: now
        val updatedAt = optStr(obj, "updatedAt") ?: createdAt
        return LibraryEntry(
            status = status,
            episodesWatched = normalizeProgress(
                if (obj.has("episodesWatched")) obj.optDouble("episodesWatched", 0.0) else 0.0,
            ),
            userRating = normalizeRating(
                if (obj.has("userRating") && !obj.isNull("userRating")) {
                    obj.optDouble("userRating", Double.NaN).takeIf { !it.isNaN() }
                } else {
                    null
                },
            ),
            isFavorite = obj.optBoolean("isFavorite", false),
            tags = normalizeTags(optList(obj, "tags")),
            notes = normalizeNotes(optStr(obj, "notes")),
            startedOn = normalizeDateString(optStr(obj, "startedOn")),
            completedOn = normalizeDateString(optStr(obj, "completedOn")),
            rewatchCount = normalizeProgress(
                if (obj.has("rewatchCount")) obj.optDouble("rewatchCount", 0.0) else 0.0,
            ).coerceIn(0, 9999),
            createdAt = createdAt,
            updatedAt = updatedAt,
        )
    }

    private fun entryToJson(entry: LibraryEntry, animeId: String): JSONObject {
        val obj = JSONObject()
        obj.put("animeId", animeId)
        obj.put("status", entry.status.wire)
        obj.put("episodesWatched", entry.episodesWatched)
        entry.userRating?.let { obj.put("userRating", it) }
        obj.put("isFavorite", entry.isFavorite)
        obj.put("tags", JSONArray(entry.tags))
        obj.put("notes", entry.notes)
        entry.startedOn?.let { obj.put("startedOn", it) }
        entry.completedOn?.let { obj.put("completedOn", it) }
        obj.put("rewatchCount", entry.rewatchCount)
        obj.put("createdAt", entry.createdAt)
        obj.put("updatedAt", entry.updatedAt)
        return obj
    }

    private fun animeToJson(meta: AnimeMeta): JSONObject {
        val obj = JSONObject()
        obj.put("id", meta.id)
        obj.put("source", meta.source)
        meta.malId?.let { obj.put("malId", it); obj.put("sourceId", it.toString()) }
        obj.put("title", meta.title)
        meta.englishTitle?.let { obj.put("englishTitle", it) }
        meta.nativeTitle?.let { obj.put("nativeTitle", it) }
        if (meta.synonyms.isNotEmpty()) obj.put("synonyms", JSONArray(meta.synonyms))
        meta.imageUrl?.let { obj.put("imageUrl", it) }
        meta.synopsis?.let { obj.put("synopsis", it) }
        meta.format?.let { obj.put("format", it) }
        meta.airingStatus?.let { obj.put("airingStatus", it) }
        meta.totalEpisodes?.let { obj.put("totalEpisodes", it) }
        meta.score?.let { obj.put("score", it) }
        if (meta.genres.isNotEmpty()) obj.put("genres", JSONArray(meta.genres))
        if (meta.studios.isNotEmpty()) obj.put("studios", JSONArray(meta.studios))
        meta.startYear?.let { obj.put("startYear", it) }
        meta.season?.let { obj.put("season", it) }
        meta.broadcastDay?.let { obj.put("broadcastDay", it) }
        meta.broadcastTime?.let { obj.put("broadcastTime", it) }
        meta.broadcastTimezone?.let { obj.put("broadcastTimezone", it) }
        meta.sourceUrl?.let { obj.put("sourceUrl", it) }
        meta.lastFetchedAt?.let { obj.put("lastFetchedAt", it) }
        return obj
    }
}
