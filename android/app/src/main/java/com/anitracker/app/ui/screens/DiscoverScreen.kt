package com.anitracker.app.ui.screens

import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.rememberLazyGridState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.ListAlt
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.AnimeMeta
import com.anitracker.app.data.TrackingStatus
import com.anitracker.app.data.remote.CatalogErrorKind
import com.anitracker.app.data.remote.CatalogException
import com.anitracker.app.ui.Poster
import com.anitracker.app.ui.viewmodel.LibraryViewModel
import kotlinx.coroutines.delay

private val SUGGESTIONS = listOf(
    "Frieren", "One Piece", "Chainsaw Man", "Spy x Family",
    "The Apothecary Diaries", "Dungeon Meshi", "Gundam", "Jujutsu Kaisen",
)

private sealed interface SearchState {
    data object Idle : SearchState
    data object Loading : SearchState
    data class Error(val kind: CatalogErrorKind, val message: String) : SearchState
    data class Ready(val results: List<AnimeMeta>) : SearchState
}

@Composable
fun DiscoverScreen(
    vm: LibraryViewModel,
    onOpenDetail: (String) -> Unit,
) {
    var query by remember { mutableStateOf("") }
    var state by remember { mutableStateOf<SearchState>(SearchState.Idle) }
    var retryNonce by remember { mutableStateOf(0) }
    var manualOpen by remember { mutableStateOf(false) }

    val items by vm.items.collectAsState()
    val trackedIds = remember(items) { items.map { it.meta.id }.toSet() }

    // Debounce: restart on every keystroke, only search after 350 ms of quiet.
    LaunchedEffect(query, retryNonce) {
        val q = query.trim()
        if (q.isEmpty()) {
            state = SearchState.Idle
            return@LaunchedEffect
        }
        delay(350)
        state = SearchState.Loading
        state = try {
            SearchState.Ready(vm.searchCatalog(q))
        } catch (e: CatalogException) {
            SearchState.Error(e.kind, e.message ?: "Search failed.")
        } catch (e: Exception) {
            SearchState.Error(CatalogErrorKind.NETWORK, e.message ?: "Search failed.")
        }
    }

    Column(Modifier.fillMaxSize()) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Catalog · MyAnimeList via Jikan", fontSize = 10.sp, letterSpacing = 1.4.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Discover", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
            }
            OutlinedButton(onClick = { manualOpen = true }) {
                Icon(Icons.Filled.ListAlt, contentDescription = null, modifier = Modifier.size(17.dp))
                Spacer(Modifier.width(6.dp))
                Text("Manual add")
            }
        }

        // Search field
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            placeholder = { Text("Search anime by title…") },
            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
            trailingIcon = {
                if (query.isNotEmpty()) {
                    IconButton(onClick = { query = "" }) {
                        Icon(Icons.Filled.Close, contentDescription = "Clear search")
                    }
                }
            },
            singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, keyboardType = KeyboardType.Text),
            shape = androidx.compose.foundation.shape.RoundedCornerShape(14.dp),
        )
        Spacer(Modifier.height(10.dp))

        when (val s = state) {
            SearchState.Idle -> {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Text("Try searching for", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        // First suggestion row
                        AssistChip(onClick = { query = SUGGESTIONS[0] }, label = { Text(SUGGESTIONS[0]) })
                        AssistChip(onClick = { query = SUGGESTIONS[1] }, label = { Text(SUGGESTIONS[1]) })
                        AssistChip(onClick = { query = SUGGESTIONS[2] }, label = { Text(SUGGESTIONS[2]) })
                        AssistChip(onClick = { query = SUGGESTIONS[3] }, label = { Text(SUGGESTIONS[3]) })
                    }
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AssistChip(onClick = { query = SUGGESTIONS[4] }, label = { Text(SUGGESTIONS[4]) })
                        AssistChip(onClick = { query = SUGGESTIONS[5] }, label = { Text(SUGGESTIONS[5]) })
                        AssistChip(onClick = { query = SUGGESTIONS[6] }, label = { Text(SUGGESTIONS[6]) })
                        AssistChip(onClick = { query = SUGGESTIONS[7] }, label = { Text(SUGGESTIONS[7]) })
                    }
                    Spacer(Modifier.height(14.dp))
                    Text(
                        "Results come live from MyAnimeList via the free Jikan API — no account or key needed. If the catalog is unavailable, add titles manually.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            SearchState.Loading -> {
                Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator()
                    Spacer(Modifier.height(10.dp))
                    Text("Searching for “${query.trim()}”…", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            is SearchState.Error -> {
                val (title, hint) = when (s.kind) {
                    CatalogErrorKind.RATE_LIMITED -> "Rate limited by the catalog" to
                        "Jikan allows only a few requests per second. Wait a few seconds and retry — or add the title manually."
                    CatalogErrorKind.NETWORK -> "Catalog unreachable" to
                        "You may be offline. Your saved library still works — retry, or add the title manually."
                    CatalogErrorKind.NOT_FOUND -> "Not found" to "The catalog has no match for that request."
                    else -> "Catalog error" to "${s.message} You can retry, or add the title manually."
                }
                Column(Modifier.fillMaxSize().padding(28.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(if (s.kind == CatalogErrorKind.NETWORK) Icons.Filled.CloudOff else Icons.Filled.Timer, contentDescription = null, modifier = Modifier.size(38.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(10.dp))
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    Text(hint, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    Spacer(Modifier.height(16.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(onClick = { retryNonce += 1 }) { Text("Retry") }
                        OutlinedButton(onClick = { manualOpen = true }) { Text("Add manually") }
                    }
                }
            }

            is SearchState.Ready -> {
                if (s.results.isEmpty()) {
                    Column(Modifier.fillMaxSize().padding(28.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Filled.Search, contentDescription = null, modifier = Modifier.size(38.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(10.dp))
                        Text("No results for “${query.trim()}”", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(6.dp))
                        Text("Check the spelling, try the Japanese or English title — or add it manually.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(16.dp))
                        Button(onClick = { manualOpen = true }) { Text("Add manually") }
                    }
                } else {
                    Text(
                        "${s.results.size} results for “${query.trim()}” · by popularity",
                        modifier = Modifier.padding(horizontal = 16.dp).padding(bottom = 6.dp),
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    val gridState = rememberLazyGridState()
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(minSize = 148.dp),
                        state = gridState,
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(s.results, key = { it.id }) { anime ->
                            ResultCard(
                                anime = anime,
                                tracked = anime.id in trackedIds,
                                onOpenDetail = { onOpenDetail(anime.id) },
                                onAdd = { vm.addToLibrary(anime, TrackingStatus.PLANNED) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (manualOpen) {
        ManualAddDialog(
            onDismiss = { manualOpen = false },
            onAdd = { title, status ->
                val id = vm.addManual(title, status)
                manualOpen = false
                onOpenDetail(id)
            },
        )
    }
}

@Composable
private fun ResultCard(
    anime: AnimeMeta,
    tracked: Boolean,
    onOpenDetail: () -> Unit,
    onAdd: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)) {
        Column {
            Poster(
                imageUrl = anime.imageUrl,
                title = anime.title,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(190.dp)
                    .clickable(onClick = onOpenDetail),
            )
            Column(Modifier.padding(8.dp)) {
                Text(
                    anime.title,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.5.sp,
                    modifier = Modifier.height(34.dp).clickable(onClick = onOpenDetail),
                )
                Text(
                    listOfNotNull(anime.format, anime.startYear?.toString()).joinToString(" · ").ifBlank { "Format unknown" },
                    fontSize = 10.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        anime.score?.let { "★ %.2f".format(it) } ?: "No score",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (anime.score != null) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    if (tracked) {
                        Icon(Icons.Filled.Check, contentDescription = "In your library", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                    } else {
                        FilledIconButton(onClick = onAdd, modifier = Modifier.size(30.dp)) {
                            Icon(Icons.Filled.Add, contentDescription = "Add ${anime.title} to library", modifier = Modifier.size(17.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ManualAddDialog(
    onDismiss: () -> Unit,
    onAdd: (title: String, status: TrackingStatus) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var status by remember { mutableStateOf(TrackingStatus.PLANNED) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add anime manually") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Use this when the catalog can't find a title or is unavailable.",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Add to list", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TrackingStatus.entries.take(3).forEach { s ->
                        androidx.compose.material3.FilterChip(
                            selected = status == s,
                            onClick = { status = s },
                            label = { Text(com.anitracker.app.data.statusLabel(s), fontSize = 10.sp) },
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TrackingStatus.entries.drop(3).forEach { s ->
                        androidx.compose.material3.FilterChip(
                            selected = status == s,
                            onClick = { status = s },
                            label = { Text(com.anitracker.app.data.statusLabel(s), fontSize = 10.sp) },
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = { onAdd(title, status) }, enabled = title.isNotBlank()) { Text("Add to library") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
