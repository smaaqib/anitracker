package com.anitracker.app.data.local

import com.anitracker.app.data.*
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/**
 * Single source of truth for the user's library.
 * Everything the UI does goes through here — no direct DAO access elsewhere.
 */
class LibraryRepository(
    private val dao: LibraryDao,
    private val prefs: PrefsRepository,
) {
    val items: Flow<List<LibraryItem>> =
        dao.observeAll().map { rows -> rows.map { it.toDomain() } }

    val theme = prefs.theme
    val libraryView = prefs.libraryView

    suspend fun getAll(): List<LibraryItem> = dao.getAll().map { it.toDomain() }

    /* ---------- add / dedupe ---------- */

    data class AddResult(val item: LibraryItem, val created: Boolean)

    suspend fun addAnime(meta: AnimeMeta, status: TrackingStatus): AddResult {
        val existing = dao.getById(meta.id)?.toDomain()
        if (existing != null) {
            // Refresh provider metadata only — user tracking data stays untouched.
            dao.upsert(existing.copy(meta = meta).toEntity())
            return AddResult(existing, created = false)
        }
        val item = LibraryItem(meta = meta, entry = createEntry(status))
        dao.upsert(item.toEntity())
        return AddResult(item, created = true)
    }

    /**
     * Refresh provider metadata for a tracked title, keeping every piece of user data
     * (status, progress, rating, notes, tags, dates) untouched.
     */
    suspend fun refreshMeta(meta: AnimeMeta): Boolean {
        val existing = dao.getById(meta.id)?.toDomain() ?: return false
        dao.upsert(existing.copy(meta = meta).toEntity())
        return true
    }

    /* ---------- mutations (all preserve user data unless noted) ---------- */

    suspend fun setStatus(id: String, status: TrackingStatus): String? {
        val current = dao.getById(id)?.toDomain() ?: return null
        var next = applyStatus(current.entry, status)
        if (status == TrackingStatus.COMPLETED) {
            val (raisedEntry, raisedTo) = applyCompletionProgress(next, current.meta.totalEpisodes)
            next = raisedEntry.copy(updatedAt = nowIso())
            if (raisedTo != null) {
                dao.upsert(current.copy(entry = next).toEntity())
                return "Completed — progress set to $raisedTo (full series)."
            }
        } else if (next !== current.entry) {
            next = next.copy(updatedAt = nowIso())
        }
        dao.upsert(current.copy(entry = next).toEntity())
        return if (status != current.entry.status) "Status set to ${statusLabel(status)}." else null
    }

    suspend fun setProgress(id: String, episodes: Int) {
        mutateEntry(id) { it.copy(episodesWatched = normalizeProgress(episodes)) }
    }

    suspend fun stepProgress(id: String, delta: Int) {
        mutateEntry(id) { it.copy(episodesWatched = normalizeProgress(it.episodesWatched + delta)) }
    }

    suspend fun toggleFavorite(id: String) {
        mutateEntry(id) { it.copy(isFavorite = !it.isFavorite) }
    }

    suspend fun setRating(id: String, rating: Int?) {
        mutateEntry(id) { it.copy(userRating = normalizeRating(rating)) }
    }

    suspend fun setNotes(id: String, notes: String) {
        mutateEntry(id) { it.copy(notes = normalizeNotes(notes)) }
    }

    suspend fun setTags(id: String, tags: List<String>) {
        mutateEntry(id) { it.copy(tags = normalizeTags(tags)) }
    }

    suspend fun setStartedOn(id: String, date: String?) {
        mutateEntry(id) { it.copy(startedOn = normalizeDateString(date)) }
    }

    suspend fun setCompletedOn(id: String, date: String?) {
        mutateEntry(id) { it.copy(completedOn = normalizeDateString(date)) }
    }

    suspend fun setRewatchCount(id: String, count: Int) {
        mutateEntry(id) { it.copy(rewatchCount = normalizeProgress(count).coerceIn(0, 9999)) }
    }

    suspend fun remove(id: String) {
        dao.deleteById(id)
    }

    suspend fun clearAll() {
        dao.clearAll()
        prefs.clear()
    }

    /* ---------- preferences ---------- */

    fun setTheme(theme: ThemePreference) = prefs.setTheme(theme)

    fun setLibraryView(view: LibraryView) = prefs.setLibraryView(view)

    /* ---------- import / export ---------- */

    suspend fun exportJson(): String {
        val items = getAll()
        return TransferJson.buildExport(items, prefs.theme.value, prefs.libraryView.value)
    }

    suspend fun exportCsv(): String = libraryToCsv(getAll())

    suspend fun currentIds(): Set<String> = dao.getAll().map { it.id }.toSet()

    /**
     * Merge a validated import. New anime ids are added; duplicates are skipped
     * or replaced according to [strategy]; current data wins for skipped entries.
     * Returns a human-readable summary line.
     */
    suspend fun applyImport(data: ImportData, strategy: DuplicateStrategy): String {
        val currentById = dao.getAll().associateBy { it.id }
        var added = 0
        var replaced = 0
        var skipped = 0
        for (item in data.items) {
            val existing = currentById[item.meta.id]
            when {
                existing == null -> {
                    dao.upsert(item.toEntity())
                    added += 1
                }
                strategy == DuplicateStrategy.REPLACE -> {
                    dao.upsert(item.toEntity())
                    replaced += 1
                }
                else -> skipped += 1
            }
        }
        data.theme?.let { prefs.setTheme(it) }
        data.libraryView?.let { prefs.setLibraryView(it) }
        return "Import complete: $added added, $replaced replaced, $skipped skipped."
    }

    /* ---------- internals ---------- */

    private suspend fun mutateEntry(id: String, transform: (LibraryEntry) -> LibraryEntry) {
        val current = dao.getById(id)?.toDomain() ?: return
        val next = transform(current.entry).copy(updatedAt = nowIso())
        dao.upsert(current.copy(entry = next).toEntity())
    }
}

