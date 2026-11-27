package com.anitracker.app.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitracker.app.AnitrackerApp
import com.anitracker.app.data.*
import com.anitracker.app.data.local.LibraryRepository
import com.anitracker.app.data.remote.CatalogRepository
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Shared state for the whole app: the tracked library (Room-backed), theme and
 * view preferences, catalog access, and one-shot snackbar messages.
 */
class LibraryViewModel(application: Application) : AndroidViewModel(application) {

    private val app = application as AnitrackerApp
    private val repo: LibraryRepository = app.libraryRepository
    private val catalog: CatalogRepository = CatalogRepository.get(application)

    val items: StateFlow<List<LibraryItem>> = repo.items
        .catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val theme: StateFlow<ThemePreference> = repo.theme
    val libraryView: StateFlow<LibraryView> = repo.libraryView

    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    /* ---------- library actions ---------- */

    fun addToLibrary(meta: AnimeMeta, status: TrackingStatus) {
        viewModelScope.launch {
            val result = repo.addAnime(meta, status)
            val label = statusLabel(status)
            _messages.emit(
                if (result.created) "Added “${meta.title}” as $label."
                else "“${meta.title}” is already in your library.",
            )
        }
    }

    /** Manual add: builds a local-only anime and adds it. Returns the new id. */
    fun addManual(title: String, status: TrackingStatus): String {
        val meta = AnimeMeta(
            id = "local:${UUID.randomUUID()}",
            source = "manual",
            malId = null,
            title = title.trim(),
        )
        viewModelScope.launch {
            val result = repo.addAnime(meta, status)
            _messages.emit(
                if (result.created) "Added “${meta.title}” as ${statusLabel(status)}."
                else "“${meta.title}” is already in your library.",
            )
        }
        return meta.id
    }

    fun setStatus(id: String, status: TrackingStatus) {
        viewModelScope.launch { repo.setStatus(id, status)?.let { _messages.emit(it) } }
    }

    fun setProgress(id: String, episodes: Int) {
        viewModelScope.launch { repo.setProgress(id, episodes) }
    }

    fun stepProgress(id: String, delta: Int) {
        viewModelScope.launch { repo.stepProgress(id, delta) }
    }

    fun toggleFavorite(id: String) {
        viewModelScope.launch { repo.toggleFavorite(id) }
    }

    fun setRating(id: String, rating: Int?) {
        viewModelScope.launch { repo.setRating(id, rating) }
    }

    fun setNotes(id: String, notes: String) {
        viewModelScope.launch { repo.setNotes(id, notes) }
    }

    fun setTags(id: String, raw: String) {
        val tags = raw.split(',').mapNotNull { it.trim().lowercase().takeIf(String::isNotEmpty) }
        viewModelScope.launch { repo.setTags(id, tags) }
    }

    fun setStartedOn(id: String, date: String?) {
        viewModelScope.launch { repo.setStartedOn(id, date) }
    }

    fun setCompletedOn(id: String, date: String?) {
        viewModelScope.launch { repo.setCompletedOn(id, date) }
    }

    fun setRewatchCount(id: String, count: Int) {
        viewModelScope.launch { repo.setRewatchCount(id, count) }
    }

    fun remove(id: String) {
        viewModelScope.launch {
            repo.remove(id)
            _messages.emit("Removed from your library.")
        }
    }

    fun clearAll() {
        viewModelScope.launch {
            repo.clearAll()
            _messages.emit("Library cleared.")
        }
    }

    /** Emit a one-off message to whoever is collecting [messages] (the root scaffold). */
    fun notify(message: String) { _messages.tryEmit(message) }

    /** Refresh the provider metadata of a tracked entry; no-op if it isn't tracked. */
    suspend fun refreshMeta(meta: AnimeMeta) { repo.refreshMeta(meta) }

    fun setTheme(theme: ThemePreference) = repo.setTheme(theme)

    fun setLibraryView(view: LibraryView) = repo.setLibraryView(view)

    /* ---------- catalog passthroughs ---------- */

    suspend fun searchCatalog(query: String) = catalog.search(query)

    suspend fun fetchDetail(malId: Long) = catalog.detail(malId)

    suspend fun fetchRecommendations(malId: Long) = catalog.recommendations(malId)

    /* ---------- import / export ---------- */

    suspend fun buildExportJson(): String = repo.exportJson()

    suspend fun buildExportCsv(): String = repo.exportCsv()

    suspend fun exportSizeEstimateKb(): Long =
        (repo.exportJson().toByteArray().size / 1024L).coerceAtLeast(1)

    fun previewImport(text: String): ImportParseResult = TransferJson.parse(text)

    suspend fun applyImport(data: ImportData, strategy: DuplicateStrategy): String =
        repo.applyImport(data, strategy)

    suspend fun currentIds(): Set<String> = repo.currentIds()
}
