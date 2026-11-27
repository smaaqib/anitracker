package com.anitracker.app.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

/**
 * Flattened storage row: provider metadata + user tracking data for one
 * tracked anime, keyed by the stable anime id ("jikan:<id>" / "local:<uuid>").
 *
 * List-valued fields are stored with a "|" delimiter (pipe is stripped from
 * user-typed tags on input, so round-trips are safe).
 */
@Entity(tableName = "library_items")
data class LibraryItemEntity(
    @PrimaryKey val id: String,
    // ---- provider-owned metadata ----
    val source: String,
    val malId: Long?,
    val title: String,
    val englishTitle: String?,
    val nativeTitle: String?,
    val synonyms: String,
    val imageUrl: String?,
    val synopsis: String?,
    val format: String?,
    val airingStatus: String?,
    val totalEpisodes: Int?,
    val score: Double?,
    val genres: String,
    val studios: String,
    val startYear: Int?,
    val season: String?,
    val broadcastDay: String?,
    val broadcastTime: String?,
    val broadcastTimezone: String?,
    val sourceUrl: String?,
    val lastFetchedAt: String?,
    // ---- user-owned tracking data ----
    val status: String,
    val episodesWatched: Int,
    val userRating: Int?,
    val isFavorite: Boolean,
    val tags: String,
    val notes: String,
    val startedOn: String?,
    val completedOn: String?,
    val rewatchCount: Int,
    val createdAt: String,
    val updatedAt: String,
)
