package com.anitracker.app.data

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.TreeMap

/**
 * Pure library rules — mirrors the web app's TypeScript domain logic.
 * No Android imports; everything is deterministic given explicit inputs.
 */

fun todayLocal(): String = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)

fun nowIso(): String = java.time.Instant.now().toString()

fun normalizeProgress(value: Number?): Int {
    if (value == null) return 0
    val n = value.toDouble()
    if (n.isNaN() || n.isInfinite() || n < 0) return 0
    return n.toLong().coerceAtLeast(0).toInt()
}

fun normalizeRating(value: Number?): Int? {
    if (value == null) return null
    val n = value.toDouble()
    if (n.isNaN() || n.isInfinite()) return null
    val r = Math.round(n).toInt()
    return if (r in 1..10) r else null
}

fun normalizeTags(value: List<String>?): List<String> {
    if (value == null) return emptyList()
    val seen = LinkedHashSet<String>()
    for (raw in value) {
        val tag = raw.trim().lowercase()
        if (tag.isEmpty()) continue
        seen.add(tag.take(60))
        if (seen.size >= 24) break
    }
    return seen.toList()
}

fun normalizeNotes(value: String?): String = (value ?: "").take(5000)

fun normalizeDateString(value: String?): String? {
    if (value.isNullOrBlank()) return null
    val trimmed = value.trim()
    return try {
        LocalDate.parse(trimmed, DateTimeFormatter.ISO_LOCAL_DATE)
        trimmed
    } catch (e: Exception) {
        null
    }
}

fun createEntry(status: TrackingStatus, now: java.time.Instant = java.time.Instant.now()): LibraryEntry {
    val iso = now.toString()
    val today = LocalDate.ofInstant(now, java.time.ZoneId.systemDefault())
        .format(DateTimeFormatter.ISO_LOCAL_DATE)
    return LibraryEntry(
        status = status,
        episodesWatched = 0,
        userRating = null,
        isFavorite = false,
        tags = emptyList(),
        notes = "",
        startedOn = if (status == TrackingStatus.WATCHING) today else null,
        completedOn = if (status == TrackingStatus.COMPLETED) today else null,
        rewatchCount = 0,
        createdAt = iso,
        updatedAt = iso,
    )
}

/**
 * Apply a status change, preserving all user data. Sets startedOn the first
 * time an entry becomes Watching, and completedOn the first time it becomes
 * Completed. Never erases dates, notes, tags, ratings or progress.
 */
fun applyStatus(
    entry: LibraryEntry,
    status: TrackingStatus,
    today: String = todayLocal(),
    now: String = nowIso(),
): LibraryEntry {
    if (entry.status == status) return entry
    var next = entry.copy(status = status, updatedAt = now)
    if (status == TrackingStatus.WATCHING && next.startedOn == null) {
        next = next.copy(startedOn = today)
    }
    if (status == TrackingStatus.COMPLETED && next.completedOn == null) {
        next = next.copy(completedOn = today)
    }
    return next
}

/**
 * Setting an entry to Completed fills in the known catalog total when the
 * user's saved progress is behind it. Never reduces saved progress.
 * Returns (entry, raisedTo) where raisedTo is null when unchanged.
 */
fun applyCompletionProgress(
    entry: LibraryEntry,
    totalEpisodes: Int?,
): Pair<LibraryEntry, Int?> {
    val total = totalEpisodes
    if (total != null && total > 0 && entry.episodesWatched < total) {
        return entry.copy(episodesWatched = total) to total
    }
    return entry to null
}

/** True when saved progress exceeds the known catalog total (kept, with a UI warning). */
fun exceedsKnownTotal(entry: LibraryEntry, totalEpisodes: Int?): Boolean =
    totalEpisodes != null && totalEpisodes > 0 && entry.episodesWatched > totalEpisodes

/* ---------------- Statistics ---------------- */

data class GenreStat(val genre: String, val count: Int)

data class MonthStat(val key: String, val label: String, val count: Int)

data class RatingBucket(val rating: Int, val count: Int)

data class LibraryStats(
    val tracked: Int,
    val favorites: Int,
    val byStatus: Map<TrackingStatus, Int>,
    val episodesWatched: Int,
    val ratingCount: Int,
    val averageRating: Double?,
    val ratingDistribution: List<RatingBucket>,
    val genreBreakdown: List<GenreStat>,
    /** Completions per calendar month, chronological. Only months with ≥1 completion. */
    val completionTrend: List<MonthStat>,
    val rewatches: Int,
)

private val MONTH_LABELS = arrayOf(
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
)

fun computeStats(items: List<LibraryItem>): LibraryStats {
    val byStatus = TrackingStatus.entries.associateWith { 0 }.toMutableMap()
    var episodesWatched = 0
    var favorites = 0
    var rewatches = 0
    var ratingSum = 0.0
    var ratingCount = 0
    val ratingDistribution = (1..10).map { RatingBucket(it, 0) }.toMutableList()
    val genreCounts = LinkedHashMap<String, Int>()
    val monthCounts = TreeMap<String, Int>()

    for (item in items) {
        val entry = item.entry
        byStatus[entry.status] = (byStatus[entry.status] ?: 0) + 1
        episodesWatched += entry.episodesWatched
        if (entry.isFavorite) favorites += 1
        rewatches += entry.rewatchCount

        entry.userRating?.let { rating ->
            if (rating in 1..10) {
                ratingCount += 1
                ratingSum += rating
                ratingDistribution[rating - 1] = ratingDistribution[rating - 1].copy(
                    count = ratingDistribution[rating - 1].count + 1,
                )
            }
        }

        for (genre in item.meta.genres.toSet()) {
            genreCounts[genre] = (genreCounts[genre] ?: 0) + 1
        }

        val completed = entry.completedOn
        if (completed != null && completed.length >= 7 && completed[4] == '-') {
            val key = completed.substring(0, 7)
            if (key[0].isDigit() && key[1].isDigit() && key[2].isDigit() && key[3].isDigit()) {
                monthCounts[key] = (monthCounts[key] ?: 0) + 1
            }
        }
    }

    val genreBreakdown = genreCounts.entries
        .map { GenreStat(it.key, it.value) }
        .sortedWith(compareByDescending<GenreStat> { it.count }.thenBy { it.genre })

    val completionTrend = monthCounts.entries.map { (key, count) ->
        val year = key.substring(0, 4).toIntOrNull() ?: 0
        val month = key.substring(5, 7).toIntOrNull() ?: 1
        val label = "${MONTH_LABELS[(month - 1).coerceIn(0, 11)]} $year"
        MonthStat(key, label, count)
    }

    return LibraryStats(
        tracked = items.size,
        favorites = favorites,
        byStatus = byStatus,
        episodesWatched = episodesWatched,
        ratingCount = ratingCount,
        averageRating = if (ratingCount > 0) ratingSum / ratingCount else null,
        ratingDistribution = ratingDistribution,
        genreBreakdown = genreBreakdown,
        completionTrend = completionTrend,
        rewatches = rewatches,
    )
}
