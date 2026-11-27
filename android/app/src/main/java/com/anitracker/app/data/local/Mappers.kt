package com.anitracker.app.data.local

import com.anitracker.app.data.AnimeMeta
import com.anitracker.app.data.LibraryEntry
import com.anitracker.app.data.LibraryItem
import com.anitracker.app.data.TrackingStatus

/** Delimit list fields for storage. Pipe is stripped from user input upstream. */
internal fun List<String>.toStored(): String = joinToString("|") { it.replace("|", "/") }

internal fun String.fromStored(): List<String> =
    if (isEmpty()) emptyList() else split("|").map { it.trim() }.filter { it.isNotEmpty() }

fun LibraryItem.toEntity(): LibraryItemEntity = LibraryItemEntity(
    id = meta.id,
    source = meta.source,
    malId = meta.malId,
    title = meta.title,
    englishTitle = meta.englishTitle,
    nativeTitle = meta.nativeTitle,
    synonyms = meta.synonyms.toStored(),
    imageUrl = meta.imageUrl,
    synopsis = meta.synopsis,
    format = meta.format,
    airingStatus = meta.airingStatus,
    totalEpisodes = meta.totalEpisodes,
    score = meta.score,
    genres = meta.genres.toStored(),
    studios = meta.studios.toStored(),
    startYear = meta.startYear,
    season = meta.season,
    broadcastDay = meta.broadcastDay,
    broadcastTime = meta.broadcastTime,
    broadcastTimezone = meta.broadcastTimezone,
    sourceUrl = meta.sourceUrl,
    lastFetchedAt = meta.lastFetchedAt,
    status = entry.status.wire,
    episodesWatched = entry.episodesWatched,
    userRating = entry.userRating,
    isFavorite = entry.isFavorite,
    tags = entry.tags.toStored(),
    notes = entry.notes,
    startedOn = entry.startedOn,
    completedOn = entry.completedOn,
    rewatchCount = entry.rewatchCount,
    createdAt = entry.createdAt,
    updatedAt = entry.updatedAt,
)

fun LibraryItemEntity.toDomain(): LibraryItem {
    val status = TrackingStatus.fromWire(status) ?: TrackingStatus.PLANNED
    return LibraryItem(
        meta = AnimeMeta(
            id = id,
            source = source,
            malId = malId,
            title = title,
            englishTitle = englishTitle,
            nativeTitle = nativeTitle,
            synonyms = synonyms.fromStored(),
            imageUrl = imageUrl,
            synopsis = synopsis,
            format = format,
            airingStatus = airingStatus,
            totalEpisodes = totalEpisodes.takeIf { it != null && it > 0 },
            score = score,
            genres = genres.fromStored(),
            studios = studios.fromStored(),
            startYear = startYear,
            season = season,
            broadcastDay = broadcastDay,
            broadcastTime = broadcastTime,
            broadcastTimezone = broadcastTimezone,
            sourceUrl = sourceUrl,
            lastFetchedAt = lastFetchedAt,
        ),
        entry = LibraryEntry(
            status = status,
            episodesWatched = episodesWatched.coerceAtLeast(0),
            userRating = userRating?.takeIf { it in 1..10 },
            isFavorite = isFavorite,
            tags = tags.fromStored(),
            notes = notes,
            startedOn = startedOn,
            completedOn = completedOn,
            rewatchCount = rewatchCount.coerceAtLeast(0),
            createdAt = createdAt,
            updatedAt = updatedAt,
        ),
    )
}
