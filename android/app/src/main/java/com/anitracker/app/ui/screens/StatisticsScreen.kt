package com.anitracker.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.TrackingStatus
import com.anitracker.app.data.computeStats
import com.anitracker.app.data.statusLabel
import com.anitracker.app.ui.EmptyBox
import com.anitracker.app.ui.viewmodel.LibraryViewModel

@Composable
fun StatisticsScreen(
    vm: LibraryViewModel,
    onDiscover: () -> Unit,
) {
    val items by vm.items.collectAsState()

    if (items.isEmpty()) {
        EmptyBox(
            title = "Nothing to measure yet",
            body = "Statistics appear once you start tracking. Add your first title and log a few episodes.",
            modifier = Modifier.padding(top = 48.dp),
            action = {
                androidx.compose.material3.Button(onClick = onDiscover) { Text("Discover anime") }
            },
        )
        return
    }

    val stats = remember(items) { computeStats(items) }
    val maxRating = (stats.ratingDistribution.maxOfOrNull { it.count } ?: 0).coerceAtLeast(1)
    val maxGenre = (stats.genreBreakdown.maxOfOrNull { it.count } ?: 0).coerceAtLeast(1)
    val maxMonth = (stats.completionTrend.maxOfOrNull { it.count } ?: 0).coerceAtLeast(1)

    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Column(Modifier.padding(16.dp)) {
                Text("Computed on-device", fontSize = 10.sp, letterSpacing = 1.4.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Statistics", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
            }
        }

        // Headline numbers
        item {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                BigStat("Tracked", stats.tracked.toString(), Modifier.weight(1f))
                BigStat("Favorites", stats.favorites.toString(), Modifier.weight(1f))
                BigStat("Episodes", stats.episodesWatched.toString(), Modifier.weight(1f))
                BigStat("Rewatches", stats.rewatches.toString(), Modifier.weight(1f))
            }
        }
        item { Spacer(Modifier.height(8.dp)) }

        // Status breakdown
        item {
            SectionCard("By status") {
                for (status in TrackingStatus.entries) {
                    val count = stats.byStatus[status] ?: 0
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 3.dp)) {
                        Text(statusLabel(status), fontSize = 12.sp, modifier = Modifier.width(140.dp))
                        Box(Modifier.weight(1f).height(10.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant)) {
                            val fraction = if (stats.tracked > 0) count.toFloat() / stats.tracked else 0f
                            Box(Modifier.fillMaxWidth(fraction).height(10.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary))
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(count.toString(), fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.width(28.dp))
                    }
                }
            }
        }

        // Rating distribution
        item {
            SectionCard(
                title = "Your ratings",
                subtitle = stats.averageRating?.let { "Average %.2f across %d rated".format(it, stats.ratingCount) }
                    ?: "No ratings yet — rate titles from their detail page",
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().height(110.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    for (bucket in stats.ratingDistribution) {
                        Column(
                            modifier = Modifier.weight(1f),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Bottom,
                        ) {
                            Text(
                                if (bucket.count > 0) bucket.count.toString() else "",
                                fontSize = 9.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(2.dp))
                            val heightFraction = bucket.count.toFloat() / maxRating
                            Box(
                                Modifier
                                    .fillMaxWidth()
                                    .height((8 + 72 * heightFraction).dp)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(
                                        if (bucket.count > 0) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.surfaceVariant,
                                    ),
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(bucket.rating.toString(), fontSize = 9.sp, modifier = Modifier.padding(bottom = 2.dp))
                        }
                    }
                }
            }
        }

        // Completions per month (only if any)
        if (stats.completionTrend.isNotEmpty()) {
            item {
                SectionCard("Completions by month") {
                    for (month in stats.completionTrend) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 3.dp)) {
                            Text(month.label, fontSize = 11.sp, modifier = Modifier.width(64.dp))
                            Box(Modifier.weight(1f).height(10.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant)) {
                                Box(
                                    Modifier
                                        .fillMaxWidth(month.count.toFloat() / maxMonth)
                                        .height(10.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.secondary),
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Text(month.count.toString(), fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.width(28.dp))
                        }
                    }
                }
            }
        }

        // Genres
        item {
            SectionCard(
                title = "Genres",
                subtitle = "Counted across tracked titles (a title can have several genres)",
            ) {
                val top = stats.genreBreakdown.take(8)
                if (top.isEmpty()) {
                    Text(
                        "No genre data — manual entries don't carry genres, and some catalog titles lack them.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    for (genre in top) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 3.dp)) {
                            Text(genre.genre, fontSize = 11.sp, modifier = Modifier.width(150.dp), maxLines = 1)
                            Box(Modifier.weight(1f).height(10.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant)) {
                                Box(
                                    Modifier
                                        .fillMaxWidth(genre.count.toFloat() / maxGenre)
                                        .height(10.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.tertiary),
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Text(genre.count.toString(), fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.width(28.dp))
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(28.dp)) }
    }
}

@Composable
private fun BigStat(label: String, value: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier, elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)) {
        Column(Modifier.padding(10.dp)) {
            Text(value, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
            Text(label, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun SectionCard(
    title: String,
    subtitle: String? = null,
    content: @Composable () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(14.dp)) {
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            if (subtitle != null) {
                Text(subtitle, fontSize = 10.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Spacer(Modifier.height(6.dp))
            content()
        }
    }
}
