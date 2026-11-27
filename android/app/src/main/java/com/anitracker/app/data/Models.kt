package com.anitracker.app.data

/**
 * Pure domain models — deliberately free of Android imports so they can be
 * unit-tested on the JVM and reasoned about without the framework.
 *
 * User-owned tracking data (LibraryEntry) is kept strictly separate from
 * provider-owned catalog metadata (AnimeMeta), exactly as in the web app.
 */

enum class TrackingStatus(val wire: String) {
    PLANNED("planned"),
    WATCHING("watching"),
    COMPLETED("completed"),
    ON_HOLD("on_hold"),
    DROPPED("dropped");

    companion object {
        fun fromWire(value: String?): TrackingStatus? =
            entries.firstOrNull { it.wire == value }
    }
}

fun statusLabel(status: TrackingStatus): String = when (status) {
    TrackingStatus.PLANNED -> "Plan to Watch"
    TrackingStatus.WATCHING -> "Watching"
    TrackingStatus.COMPLETED -> "Completed"
    TrackingStatus.ON_HOLD -> "On Hold"
    TrackingStatus.DROPPED -> "Dropped"
}

val STATUS_ORDER: List<TrackingStatus> = listOf(
    TrackingStatus.WATCHING,
    TrackingStatus.PLANNED,
    TrackingStatus.COMPLETED,
    TrackingStatus.ON_HOLD,
    TrackingStatus.DROPPED,
)

data class AnimeMeta(
    /** Stable id: "jikan:<mal_id>" for catalog entries, "local:<uuid>" for manual. */
    val id: String,
    val source: String, // "jikan" | "manual"
    val malId: Long?,
    val title: String,
    val englishTitle: String? = null,
    val nativeTitle: String? = null,
    val synonyms: List<String> = emptyList(),
    val imageUrl: String? = null,
    val synopsis: String? = null,
    val format: String? = null,
    /** Normalized label: "Currently Airing" | "Finished Airing" | "Not Yet Aired", or raw provider text. */
    val airingStatus: String? = null,
    val totalEpisodes: Int? = null,
    val score: Double? = null,
    val genres: List<String> = emptyList(),
    val studios: List<String> = emptyList(),
    val startYear: Int? = null,
    val season: String? = null,
    /** Provider-supplied general weekly slot (NOT a confirmed next-episode date). */
    val broadcastDay: String? = null,
    val broadcastTime: String? = null,
    val broadcastTimezone: String? = null,
    val sourceUrl: String? = null,
    val lastFetchedAt: String? = null,
)

data class LibraryEntry(
    val status: TrackingStatus,
    val episodesWatched: Int,
    val userRating: Int?, // 1..10 or null
    val isFavorite: Boolean,
    val tags: List<String>,
    val notes: String,
    val startedOn: String?,   // YYYY-MM-DD, local calendar
    val completedOn: String?, // YYYY-MM-DD, local calendar
    val rewatchCount: Int,
    val createdAt: String,    // ISO-8601
    val updatedAt: String,
)

/** One tracked anime: provider metadata + the user's own tracking data. */
data class LibraryItem(
    val meta: AnimeMeta,
    val entry: LibraryEntry,
)

enum class ThemePreference(val wire: String) {
    SYSTEM("system"), LIGHT("light"), DARK("dark");

    companion object {
        fun fromWire(value: String?): ThemePreference =
            entries.firstOrNull { it.wire == value } ?: SYSTEM
    }
}

enum class LibraryView(val wire: String) {
    GRID("grid"), LIST("list");

    companion object {
        fun fromWire(value: String?): LibraryView =
            entries.firstOrNull { it.wire == value } ?: GRID
    }
}

const val SCHEMA_VERSION = 1
const val EXPORT_APP = "anitracker"
