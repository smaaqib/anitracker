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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items as lazyItems
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.ViewList
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.LibraryItem
import com.anitracker.app.data.LibraryView
import com.anitracker.app.data.STATUS_ORDER
import com.anitracker.app.data.TrackingStatus
import com.anitracker.app.data.statusLabel
import com.anitracker.app.ui.EmptyBox
import com.anitracker.app.ui.Poster
import com.anitracker.app.ui.StatusChip
import com.anitracker.app.ui.timeAgoIso
import com.anitracker.app.ui.viewmodel.LibraryViewModel

private enum class LibrarySort(val label: String) {
    RECENT("Recently updated"),
    TITLE("Title A–Z"),
    PROGRESS("Progress"),
    RATING("My rating"),
    STATUS("Status"),
    YEAR("Newest first"),
}

private val ALL_STATUSES = "All"

@Composable
fun LibraryScreen(
    vm: LibraryViewModel,
    onOpenDetail: (String) -> Unit,
    onDiscover: () -> Unit,
) {
    val items by vm.items.collectAsState()
    val view by vm.libraryView.collectAsState()

    var statusFilter by remember { mutableStateOf(ALL_STATUSES) }
    var query by remember { mutableStateOf("") }
    var sort by remember { mutableStateOf(LibrarySort.RECENT) }
    var sortMenu by remember { mutableStateOf(false) }

    val filtered = remember(items, statusFilter, query, sort) {
        var out = items
        if (statusFilter != ALL_STATUSES) {
            val target = TrackingStatus.entries.first { statusLabel(it) == statusFilter }
            out = out.filter { it.entry.status == target }
        }
        val q = query.trim().lowercase()
        if (q.isNotEmpty()) {
            out = out.filter { item ->
                listOfNotNull(
                    item.meta.title, item.meta.englishTitle, item.meta.nativeTitle,
                ).any { it.lowercase().contains(q) } ||
                    item.entry.tags.any { it.contains(q) } ||
                    item.entry.notes.lowercase().contains(q)
            }
        }
        when (sort) {
            LibrarySort.RECENT -> out.sortedByDescending { it.entry.updatedAt }
            LibrarySort.TITLE -> out.sortedBy { it.meta.title.lowercase() }
            LibrarySort.PROGRESS -> out.sortedWith(
                compareByDescending<LibraryItem> {
                    val t = it.meta.totalEpisodes?.takeIf { t -> t > 0 }
                    if (t != null) it.entry.episodesWatched.toFloat() / t else it.entry.episodesWatched.toFloat() / 10_000
                },
            )
            LibrarySort.RATING -> out.sortedWith(
                compareByDescending<LibraryItem> { it.entry.userRating ?: 0 }
                    .thenByDescending { it.entry.updatedAt },
            )
            LibrarySort.STATUS -> out.sortedWith(
                compareBy<LibraryItem> { STATUS_ORDER.indexOf(it.entry.status) }
                    .thenByDescending { it.entry.updatedAt },
            )
            LibrarySort.YEAR -> out.sortedWith(
                compareByDescending<LibraryItem> { it.meta.startYear ?: Int.MIN_VALUE }
                    .thenBy { it.meta.title.lowercase() },
            )
        }
    }

    Column(Modifier.fillMaxSize()) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(top = 16.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Saved on this device", fontSize = 10.sp, letterSpacing = 1.4.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("My Anime", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
            }
            Text(
                "${items.size} total",
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = FontWeight.SemiBold,
            )
        }

        // Search + sort + view toggle
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Filter your library…") },
                singleLine = true,
                modifier = Modifier.weight(1f),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
            )
            IconButton(onClick = { sortMenu = true }) {
                Icon(Icons.Filled.ArrowDropDown, contentDescription = "Sort by (${sort.label})")
            }
            DropdownMenu(expanded = sortMenu, onDismissRequest = { sortMenu = false }) {
                LibrarySort.entries.forEach { option ->
                    DropdownMenuItem(
                        text = { Text(option.label, fontWeight = if (option == sort) FontWeight.Bold else FontWeight.Normal) },
                        onClick = { sort = option; sortMenu = false },
                    )
                }
            }
            IconButton(onClick = { vm.setLibraryView(if (view == LibraryView.GRID) LibraryView.LIST else LibraryView.GRID) }) {
                Icon(
                    if (view == LibraryView.GRID) Icons.Filled.ViewList else Icons.Filled.GridView,
                    contentDescription = if (view == LibraryView.GRID) "Switch to list view" else "Switch to grid view",
                )
            }
        }

        // Status filter chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(androidx.compose.foundation.rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(top = 10.dp, bottom = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            val chips = listOf(ALL_STATUSES) + STATUS_ORDER.map { statusLabel(it) }
            for (chip in chips) {
                FilterChip(
                    selected = statusFilter == chip,
                    onClick = { statusFilter = chip },
                    label = { Text(chip, fontSize = 10.sp, maxLines = 1) },
                )
            }
        }

        when {
            items.isEmpty() -> EmptyBox(
                title = "Your library is empty",
                body = "Everything you add is stored privately on this device. Start with the catalog — or add a title manually.",
                modifier = Modifier.padding(top = 24.dp),
                action = {
                    androidx.compose.material3.Button(onClick = onDiscover) { Text("Discover anime") }
                },
            )

            filtered.isEmpty() -> EmptyBox(
                title = "Nothing matches",
                body = "No titles match “${query.trim()}” with status “$statusFilter”. Clear the search or change the filter.",
                modifier = Modifier.padding(top = 24.dp),
                action = {
                    androidx.compose.material3.TextButton(onClick = { query = ""; statusFilter = ALL_STATUSES }) {
                        Text("Clear search & filters")
                    }
                },
            )

            view == LibraryView.GRID -> {
                val gridState = rememberLazyGridState()
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = 132.dp),
                    state = gridState,
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(filtered.size, key = { filtered[it].meta.id }) { index ->
                        GridCard(filtered[index], onOpenDetail)
                    }
                }
            }

            else -> {
                val listState = rememberLazyListState()
                LazyColumn(
                    state = listState,
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    lazyItems(filtered, key = { it.meta.id }) { item ->
                        ListRow(item, onOpenDetail)
                    }
                }
            }
        }
    }
}

@Composable
private fun GridCard(item: LibraryItem, onOpenDetail: (String) -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable { onOpenDetail(item.meta.id) },
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column {
            Poster(item.meta.imageUrl, item.meta.title, modifier = Modifier.fillMaxWidth().height(168.dp))
            Column(Modifier.padding(8.dp)) {
                Text(
                    item.meta.title,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.height(32.dp),
                )
                Text(
                    "${item.entry.episodesWatched}${item.meta.totalEpisodes?.let { " / $it" } ?: ""} ep${if (item.entry.episodesWatched == 1) "" else "s"}",
                    fontSize = 10.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(2.dp))
                StatusChip(item.entry.status)
            }
        }
    }
}

@Composable
private fun ListRow(item: LibraryItem, onOpenDetail: (String) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenDetail(item.meta.id) }
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Poster(item.meta.imageUrl, item.meta.title, modifier = Modifier.size(46.dp, 69.dp))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(item.meta.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(2.dp))
            Text(
                "ep ${item.entry.episodesWatched}${item.meta.totalEpisodes?.let { " / $it" } ?: ""}${item.entry.userRating?.let { " · ★ $it" } ?: ""}" +
                    if (item.entry.isFavorite) " · ♥" else "",
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(3.dp))
            StatusChip(item.entry.status)
        }
        Text(
            timeAgoIso(item.entry.updatedAt),
            fontSize = 10.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
