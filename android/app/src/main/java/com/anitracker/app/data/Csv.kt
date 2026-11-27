package com.anitracker.app.data

/** CSV export (RFC 4180-ish). Export only — JSON is the round-trip format. */

private val CSV_COLUMNS = listOf(
    "title",
    "status",
    "episodes_watched",
    "total_episodes",
    "rating",
    "favorite",
    "tags",
    "started_on",
    "completed_on",
    "rewatch_count",
    "notes",
)

private fun csvCell(value: String?): String {
    val s = value ?: ""
    return if (s.contains('"') || s.contains(',') || s.contains('\n') || s.contains('\r')) {
        "\"" + s.replace("\"", "\"\"") + "\""
    } else {
        s
    }
}

fun libraryToCsv(items: List<LibraryItem>): String {
    val rows = mutableListOf(CSV_COLUMNS.joinToString(","))
    val sorted = items.sortedBy { it.meta.title.lowercase() }
    for (item in sorted) {
        val entry = item.entry
        val meta = item.meta
        rows += listOf(
            csvCell(meta.title),
            csvCell(statusLabel(entry.status)),
            csvCell(entry.episodesWatched.toString()),
            csvCell(meta.totalEpisodes?.toString() ?: ""),
            csvCell(entry.userRating?.toString() ?: ""),
            csvCell(if (entry.isFavorite) "yes" else "no"),
            csvCell(entry.tags.joinToString("; ")),
            csvCell(entry.startedOn ?: ""),
            csvCell(entry.completedOn ?: ""),
            csvCell(entry.rewatchCount.toString()),
            csvCell(entry.notes.replace(Regex("\\r?\\n"), " ")),
        ).joinToString(",")
    }
    // BOM so spreadsheet apps detect UTF-8.
    return "﻿" + rows.joinToString("\r\n")
}
