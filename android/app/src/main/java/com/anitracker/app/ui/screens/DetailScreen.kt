package com.anitracker.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.AnimeMeta
import com.anitracker.app.data.LibraryEntry
import com.anitracker.app.data.STATUS_ORDER
import com.anitracker.app.data.exceedsKnownTotal
import com.anitracker.app.data.statusLabel
import com.anitracker.app.data.remote.CatalogException
import com.anitracker.app.ui.ConfirmDialog
import com.anitracker.app.ui.EpisodeStepper
import com.anitracker.app.ui.LabeledDivider
import com.anitracker.app.ui.MetaChip
import com.anitracker.app.ui.PanelCard
import com.anitracker.app.ui.Poster
import com.anitracker.app.ui.ProgressLine
import com.anitracker.app.ui.RatingRow
import com.anitracker.app.ui.StatusChip
import com.anitracker.app.ui.viewmodel.LibraryViewModel
import kotlinx.coroutines.launch

private sealed interface DetailFetch {
    data object Loading : DetailFetch
    data class Failed(val message: String) : DetailFetch
    data class Ready(val meta: AnimeMeta) : DetailFetch
}

private val DATE_PATTERN = Regex("^\\d{4}-\\d{2}-\\d{2}$")

@Composable
fun DetailScreen(
    vm: LibraryViewModel,
    animeId: String,
    onBack: () -> Unit,
) {
    val items by vm.items.collectAsState()
    val trackedItem = items.firstOrNull { it.meta.id == animeId }

    var fetchState by remember { mutableStateOf<DetailFetch>(DetailFetch.Loading) }
    var retryNonce by remember { mutableStateOf(0) }
    var refreshing by remember { mutableStateOf(false) }
    var confirmRemove by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val isCatalog = animeId.startsWith("jikan:")
    val malId = remember(animeId) { animeId.removePrefix("jikan:").toLongOrNull() }

    // Catalog titles that aren't tracked anywhere need a metadata fetch.
    LaunchedEffect(animeId, retryNonce) {
        if (trackedItem != null) return@LaunchedEffect
        if (!isCatalog || malId == null) {
            fetchState = DetailFetch.Failed("This title is not in your library anymore.")
            return@LaunchedEffect
        }
        fetchState = DetailFetch.Loading
        fetchState = try {
            DetailFetch.Ready(vm.fetchDetail(malId))
        } catch (e: CatalogException) {
            DetailFetch.Failed(e.message ?: "The catalog is unavailable right now.")
        } catch (e: Exception) {
            DetailFetch.Failed(e.message ?: "The catalog is unavailable right now.")
        }
    }

    val meta: AnimeMeta? = trackedItem?.meta ?: (fetchState as? DetailFetch.Ready)?.meta

    if (meta == null) {
        when (val s = fetchState) {
            DetailFetch.Loading -> {
                Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator()
                }
            }
            is DetailFetch.Failed -> {
                Column(
                    Modifier.fillMaxSize().padding(28.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("Couldn't load this title", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        s.message,
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    )
                    Spacer(Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        TextButton(onClick = onBack) { Text("← Back") }
                        if (isCatalog) Button(onClick = { retryNonce += 1 }) { Text("Retry") }
                    }
                }
            }
            is DetailFetch.Ready -> Unit
        }
        return
    }

    val entry = trackedItem?.entry
    val total = meta.totalEpisodes?.takeIf { it > 0 }

    // Edit drafts seeded from the entry (remember keys follow external changes, e.g. import).
    var notesDraft by remember(trackedItem?.entry?.notes) { mutableStateOf(trackedItem?.entry?.notes ?: "") }
    var tagsDraft by remember(trackedItem?.entry?.tags) {
        mutableStateOf(trackedItem?.entry?.tags?.joinToString(", ") ?: "")
    }
    var startedDraft by remember(trackedItem?.entry?.startedOn) { mutableStateOf(trackedItem?.entry?.startedOn ?: "") }
    var completedDraft by remember(trackedItem?.entry?.completedOn) { mutableStateOf(trackedItem?.entry?.completedOn ?: "") }

    LazyColumn(Modifier.fillMaxSize()) {
        // Top bar
        item {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
                Text("Details", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (isCatalog && malId != null) {
                    IconButton(onClick = {
                        if (!refreshing) {
                            refreshing = true
                            scope.launch {
                                try {
                                    val fresh = vm.fetchDetail(malId)
                                    vm.refreshMeta(fresh)
                                    vm.notify("Catalog metadata refreshed.")
                                } catch (e: Exception) {
                                    vm.notify("Couldn't refresh: ${e.message ?: "catalog unavailable"}")
                                } finally {
                                    refreshing = false
                                }
                            }
                        }
                    }) {
                        if (refreshing) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh catalog metadata")
                        }
                    }
                }
            }
        }

        // Poster + headline
        item {
            Column(Modifier.padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Poster(meta.imageUrl, meta.title, modifier = Modifier.size(168.dp, 252.dp))
                Spacer(Modifier.height(10.dp))
                Text(
                    meta.title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
                meta.englishTitle?.takeIf { it.isNotBlank() && it != meta.title }?.let {
                    Text(it, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
                meta.nativeTitle?.let {
                    Text(it, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    meta.format?.let { MetaChip(it) }
                    meta.startYear?.let { MetaChip(it.toString()) }
                    total?.let { MetaChip("$it eps") }
                }
                meta.airingStatus?.let {
                    Spacer(Modifier.height(6.dp))
                    MetaChip(it)
                }
            }
        }

        // Genres / score / studios / synopsis
        item {
            Column(Modifier.padding(16.dp)) {
                if (meta.genres.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        meta.genres.take(6).forEach { genre ->
                            AssistChip(onClick = {}, label = { Text(genre, fontSize = 10.sp) })
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
                meta.score?.let {
                    Text(
                        "★ %.2f community score".format(it),
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.secondary,
                    )
                    Spacer(Modifier.height(6.dp))
                }
                if (meta.studios.isNotEmpty()) {
                    Text(meta.studios.joinToString(", "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(6.dp))
                }
                meta.synopsis?.let { Text(it, fontSize = 13.sp, lineHeight = 19.sp) }
            }
        }

        // Broadcast slot — provider-supplied, honestly labeled
        item {
            if (meta.airingStatus == "Currently Airing" || meta.broadcastDay != null || meta.broadcastTime != null) {
                Surface(
                    modifier = Modifier.padding(horizontal = 16.dp).fillMaxWidth(),
                    shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                ) {
                    Column(Modifier.padding(12.dp)) {
                        Text("Broadcast slot", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        val slot = listOfNotNull(meta.broadcastDay, meta.broadcastTime).joinToString(" · ")
                        if (slot.isNotBlank()) {
                            Spacer(Modifier.height(2.dp))
                            Text(
                                buildString {
                                    append(slot)
                                    meta.broadcastTimezone?.let { append(" ($it)") }
                                },
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        } else {
                            Spacer(Modifier.height(2.dp))
                            Text(
                                "No schedule information is available for this title from the provider.",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "General weekly slot as reported by MyAnimeList via Jikan — not a confirmed next-episode release date. Slots can shift; check the source link.",
                            fontSize = 10.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        // Tracking panel or add-to-library
        item {
            Spacer(Modifier.height(16.dp))
            if (entry == null) {
                PanelCard(Modifier.padding(horizontal = 16.dp)) {
                    Text("Track this anime", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Choose a list — you can change it any time.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        STATUS_ORDER.chunked(2).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { status ->
                                    Button(
                                        onClick = { vm.addToLibrary(meta, status) },
                                        modifier = Modifier.weight(1f),
                                    ) { Text(statusLabel(status), fontSize = 11.sp, maxLines = 1) }
                                }
                            }
                        }
                    }
                }
            } else {
                TrackingPanel(
                    meta = meta,
                    entry = entry,
                    total = total,
                    notesDraft = notesDraft,
                    onNotesChange = { notesDraft = it },
                    tagsDraft = tagsDraft,
                    onTagsChange = { tagsDraft = it },
                    startedDraft = startedDraft,
                    onStartedChange = { startedDraft = it },
                    completedDraft = completedDraft,
                    onCompletedChange = { completedDraft = it },
                    onSaveNotesAndTags = {
                        vm.setNotes(meta.id, notesDraft)
                        vm.setTags(meta.id, tagsDraft)
                        vm.notify("Notes and tags saved.")
                    },
                    onCommitStarted = {
                        val v = startedDraft.trim()
                        if (v.isEmpty() || DATE_PATTERN.matches(v)) vm.setStartedOn(meta.id, v.ifBlank { null })
                    },
                    onCommitCompleted = {
                        val v = completedDraft.trim()
                        if (v.isEmpty() || DATE_PATTERN.matches(v)) vm.setCompletedOn(meta.id, v.ifBlank { null })
                    },
                    onRemove = { confirmRemove = true },
                    vm = vm,
                )
            }
        }

        // Attribution footer
        item {
            Spacer(Modifier.height(24.dp))
            Text(
                if (meta.source == "manual") {
                    "This entry was added manually — metadata shown is yours, not from a catalog."
                } else {
                    "Catalog data belongs to MyAnimeList and may be incomplete. Episode counts and scores are the provider's, not ours."
                },
                modifier = Modifier.padding(horizontal = 18.dp).padding(bottom = 24.dp),
                fontSize = 10.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    if (confirmRemove) {
        ConfirmDialog(
            title = "Remove from library?",
            body = "“${meta.title}” and your tracking data (progress, rating, notes, tags) will be deleted from this device.",
            confirmLabel = "Remove",
            danger = true,
            onConfirm = { vm.remove(meta.id) },
            onDismiss = { confirmRemove = false },
        )
    }
}

/** Full tracking editor for an entry that is in the library. */
@Composable
private fun TrackingPanel(
    meta: AnimeMeta,
    entry: LibraryEntry,
    total: Int?,
    notesDraft: String,
    onNotesChange: (String) -> Unit,
    tagsDraft: String,
    onTagsChange: (String) -> Unit,
    startedDraft: String,
    onStartedChange: (String) -> Unit,
    completedDraft: String,
    onCompletedChange: (String) -> Unit,
    onSaveNotesAndTags: () -> Unit,
    onCommitStarted: () -> Unit,
    onCommitCompleted: () -> Unit,
    onRemove: () -> Unit,
    vm: LibraryViewModel,
) {
    PanelCard(Modifier.padding(horizontal = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Your tracking", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            IconButton(onClick = { vm.toggleFavorite(meta.id) }) {
                Icon(
                    if (entry.isFavorite) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                    contentDescription = if (entry.isFavorite) "Remove from favorites" else "Mark as favorite",
                    tint = if (entry.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            IconButton(onClick = onRemove) { Icon(Icons.Filled.Delete, contentDescription = "Remove from library") }
        }

        Spacer(Modifier.height(6.dp))
        Text("Status", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(4.dp))
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            STATUS_ORDER.chunked(3).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.forEach { status ->
                        FilterChip(
                            selected = entry.status == status,
                            onClick = { vm.setStatus(meta.id, status) },
                            label = { Text(statusLabel(status), fontSize = 10.sp, maxLines = 1) },
                        )
                    }
                }
            }
        }

        LabeledDivider()

        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Episodes", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            StatusChip(entry.status)
        }
        Spacer(Modifier.height(2.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            EpisodeStepper(
                value = entry.episodesWatched,
                onChange = { vm.setProgress(meta.id, it) },
                label = "episodes watched",
            )
            total?.let {
                Spacer(Modifier.width(10.dp))
                Text("/ $it", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        total?.let {
            Spacer(Modifier.height(6.dp))
            ProgressLine((entry.episodesWatched.toFloat() / it).coerceIn(0f, 1f))
        }
        if (exceedsKnownTotal(entry, total)) {
            Spacer(Modifier.height(4.dp))
            Text(
                "Saved progress (${entry.episodesWatched}) exceeds the known total of $total episodes. It was kept — adjust it when you're sure.",
                fontSize = 10.5.sp,
                color = MaterialTheme.colorScheme.secondary,
            )
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Rewatches", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(90.dp))
            EpisodeStepper(
                value = entry.rewatchCount,
                onChange = { vm.setRewatchCount(meta.id, it) },
                label = "rewatches",
            )
        }

        LabeledDivider()

        RatingRow(entry.userRating) { vm.setRating(meta.id, it) }

        LabeledDivider()

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = startedDraft,
                onValueChange = onStartedChange,
                label = { Text("Started (YYYY-MM-DD)") },
                singleLine = true,
                modifier = Modifier.weight(1f),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
            OutlinedTextField(
                value = completedDraft,
                onValueChange = onCompletedChange,
                label = { Text("Completed (YYYY-MM-DD)") },
                singleLine = true,
                modifier = Modifier.weight(1f),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
        }
        Row {
            TextButton(onClick = onCommitStarted) { Text("Set start date") }
            TextButton(onClick = onCommitCompleted) { Text("Set completion date") }
        }
        Spacer(Modifier.height(4.dp))

        OutlinedTextField(
            value = tagsDraft,
            onValueChange = onTagsChange,
            label = { Text("Tags (comma separated)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = notesDraft,
            onValueChange = onNotesChange,
            label = { Text("Notes (saved on this device)") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 2,
        )
        Spacer(Modifier.height(6.dp))
        Button(onClick = onSaveNotesAndTags) { Text("Save notes & tags") }
    }
}
