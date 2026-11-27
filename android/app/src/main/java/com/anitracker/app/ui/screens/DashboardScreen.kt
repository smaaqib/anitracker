package com.anitracker.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.AnimeMeta
import com.anitracker.app.data.LibraryItem
import com.anitracker.app.data.TrackingStatus
import com.anitracker.app.data.computeStats
import com.anitracker.app.ui.EmptyBox
import com.anitracker.app.ui.Poster
import com.anitracker.app.ui.ProgressLine
import com.anitracker.app.ui.SectionHeader
import com.anitracker.app.ui.StatusChip
import com.anitracker.app.ui.timeAgoIso
import com.anitracker.app.ui.viewmodel.LibraryViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
fun DashboardScreen(
    vm: LibraryViewModel,
    onOpenDetail: (String) -> Unit,
    onNavigate: (String) -> Unit,
) {
    val items by vm.items.collectAsState()

    if (items.isEmpty()) {
        EmptyBox(
            title = "Your library is empty",
            body = "Search the catalog for something you're watching, or add a title manually — everything is saved privately on this device.",
            modifier = Modifier.padding(top = 48.dp),
            action = {
                Button(onClick = { onNavigate("discover") }) {
                    Text("Discover anime")
                }
            },
        )
        return
    }

    val stats = remember(items) { computeStats(items) }
    val continueWatching = remember(items) {
        items.filter { it.entry.status == TrackingStatus.WATCHING }
            .sortedByDescending { it.entry.updatedAt }
            .take(12)
    }
    val recentlyUpdated = remember(items) {
        items.sortedByDescending { it.entry.updatedAt }.take(6)
    }
    val airing = remember(items) {
        items.filter { it.meta.airingStatus == "Currently Airing" }
    }

    LazyColumn(modifier = Modifier.fillMaxWidth()) {
        item {
            val dateLine = java.time.LocalDate.now().format(
                java.time.format.DateTimeFormatter.ofPattern("EEEE, MMMM d", java.util.Locale.US),
            )
            Column(Modifier.padding(16.dp)) {
                Text(dateLine, fontSize = 11.sp, letterSpacing = 1.2.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Dashboard", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
            }
        }

        // Status tiles
        item {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                StatTile("Watching", stats.byStatus[TrackingStatus.WATCHING] ?: 0, Modifier.weight(1f)) { onNavigate("library") }
                StatTile("Planned", stats.byStatus[TrackingStatus.PLANNED] ?: 0, Modifier.weight(1f)) { onNavigate("library") }
                StatTile("Completed", stats.byStatus[TrackingStatus.COMPLETED] ?: 0, Modifier.weight(1f)) { onNavigate("library") }
                StatTile("Episodes", stats.episodesWatched, Modifier.weight(1f)) { onNavigate("statistics") }
            }
        }

        // Continue watching
        item {
            SectionHeader(
                title = "Continue watching",
                action = { TextButton(onClick = { onNavigate("library") }) { Text("Library →") } },
            )
            if (continueWatching.isEmpty()) {
                Text(
                    "Nothing in progress. Pick something from your plan to watch.",
                    modifier = Modifier.padding(horizontal = 16.dp),
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                val state = rememberLazyListState()
                LazyRow(
                    state = state,
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(continueWatching, key = { it.meta.id }) { item ->
                        ContinueWatchingCard(item, vm, onOpenDetail)
                    }
                }
            }
        }

        // Currently airing
        if (airing.isNotEmpty()) {
            item {
                SectionHeader(title = "Currently airing")
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (item in airing) {
                        AiringRow(item, onOpenDetail)
                    }
                    Text(
                        "Provider-supplied weekly broadcast slots (MyAnimeList via Jikan), in the timezone the provider reports. Not confirmed next-episode dates — they can shift.",
                        fontSize = 10.5.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
            }
        }

        // Recently updated
        item {
            SectionHeader(
                title = "Recently updated",
                action = { TextButton(onClick = { onNavigate("library") }) { Text("See all →") } },
            )
            Column(Modifier.padding(horizontal = 16.dp)) {
                for (item in recentlyUpdated) {
                    RecentRow(item, onOpenDetail)
                }
            }
        }

        // Basic recommendations (MAL members' lists, seeded by your ratings — not AI)
        item {
            RecommendationsBlock(items, vm, onOpenDetail)
        }

        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun StatTile(label: String, value: Int, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = modifier,
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(10.dp)) {
            Text(value.toString(), fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
            Text(label, fontSize = 10.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun ContinueWatchingCard(
    item: LibraryItem,
    vm: LibraryViewModel,
    onOpenDetail: (String) -> Unit,
) {
    val total = item.meta.totalEpisodes?.takeIf { it > 0 }
    val progress = if (total != null) item.entry.episodesWatched.toFloat() / total else null
    Card(
        modifier = Modifier.width(140.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column {
            Poster(
                imageUrl = item.meta.imageUrl,
                title = item.meta.title,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(170.dp)
                    .clickable { onOpenDetail(item.meta.id) },
            )
            Column(Modifier.padding(8.dp)) {
                Text(
                    item.meta.title,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .height(32.dp)
                        .clickable { onOpenDetail(item.meta.id) },
                )
                Text(
                    "${item.entry.episodesWatched}${total?.let { " / $it" } ?: ""} ep",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                progress?.let {
                    Spacer(Modifier.height(4.dp))
                    ProgressLine(it)
                }
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { vm.stepProgress(item.meta.id, -1) }, modifier = Modifier.size(28.dp), enabled = item.entry.episodesWatched > 0) {
                        Icon(androidx.compose.material.icons.Icons.Filled.Remove, contentDescription = "Decrease episodes", modifier = Modifier.size(16.dp))
                    }
                    IconButton(onClick = { vm.stepProgress(item.meta.id, 1) }, modifier = Modifier.size(28.dp)) {
                        Icon(Icons.Filled.PlayArrow, contentDescription = "Log one episode", modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun AiringRow(item: LibraryItem, onOpenDetail: (String) -> Unit) {
    val slot = listOfNotNull(item.meta.broadcastDay, item.meta.broadcastTime).joinToString(" ")
    Column(
        Modifier
            .fillMaxWidth()
            .clickable { onOpenDetail(item.meta.id) }
            .padding(vertical = 4.dp),
    ) {
        Text(item.meta.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            text = if (slot.isNotBlank()) {
                buildString {
                    append(slot)
                    item.meta.broadcastTimezone?.let { append(" ($it)") }
                }
            } else {
                "No schedule info from provider"
            },
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun RecentRow(item: LibraryItem, onOpenDetail: (String) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenDetail(item.meta.id) }
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Poster(item.meta.imageUrl, item.meta.title, modifier = Modifier.size(38.dp, 57.dp))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(item.meta.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(2.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                StatusChip(item.entry.status)
                Spacer(Modifier.width(6.dp))
                Text("ep ${item.entry.episodesWatched}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Text(timeAgoIso(item.entry.updatedAt), fontSize = 10.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

private sealed interface RecsState {
    data object Loading : RecsState
    data object Failed : RecsState
    data class Ready(val items: List<AnimeMeta>) : RecsState
}

@Composable
private fun RecommendationsBlock(
    items: List<LibraryItem>,
    vm: LibraryViewModel,
    onOpenDetail: (String) -> Unit,
) {
    val trackedIds = remember(items) { items.map { it.meta.id }.toSet() }
    val seeds = remember(items) {
        items.filter { it.entry.userRating != null && it.meta.source == "jikan" && it.meta.malId != null }
            .sortedByDescending { it.entry.userRating }
            .take(2)
            .mapNotNull { it.meta.malId }
    }
    val seedKey = seeds.joinToString("|")
    var state by remember { mutableStateOf<RecsState>(RecsState.Loading) }

    LaunchedEffect(seedKey) {
        if (seeds.isEmpty()) return@LaunchedEffect
        state = RecsState.Loading
        val settled = withContext(Dispatchers.IO) {
            seeds.map { seed -> runCatching { vm.fetchRecommendations(seed) } }
        }
        val failures = settled.count { it.isFailure }
        val lists = settled.map { it.getOrDefault(emptyList()) }
        val seen = HashSet<String>()
        val merged = ArrayList<AnimeMeta>()
        for (list in lists) {
            for (anime in list) {
                if (anime.id in trackedIds || !seen.add(anime.id)) continue
                merged.add(anime)
            }
        }
        state = if (failures == settled.size && settled.isNotEmpty()) {
            // Every request failed — that's the catalog being unavailable, not "no suggestions".
            RecsState.Failed
        } else {
            RecsState.Ready(merged.take(6))
        }
    }

    if (seeds.isEmpty()) return

    SectionHeader(title = "Basic recommendations")
    Column(Modifier.padding(horizontal = 16.dp)) {
        when (val s = state) {
            RecsState.Loading -> Text("Loading recommendations…", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            RecsState.Failed -> Text("Recommendations are unavailable right now — the catalog service could not be reached.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            is RecsState.Ready -> {
                if (s.items.isEmpty()) {
                    Text("No new titles to suggest yet — rate more of what you watch and check back.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    for (anime in s.items) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onOpenDetail(anime.id) }
                                .padding(vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Poster(anime.imageUrl, anime.title, modifier = Modifier.size(40.dp, 60.dp))
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(anime.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                Text(
                                    listOfNotNull(anime.format, anime.startYear?.toString()).joinToString(" · ").ifBlank { "Format unknown" },
                                    fontSize = 10.5.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            TextButton(onClick = { vm.addToLibrary(anime, TrackingStatus.PLANNED) }) { Text("Add") }
                        }
                    }
                }
            }
        }
        Text(
            "From MyAnimeList members' lists via Jikan, based on your highest-rated titles. Not AI-generated, not personalized beyond that.",
            fontSize = 10.5.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 6.dp),
        )
    }
}
