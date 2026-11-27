package com.anitracker.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.anitracker.app.R
import com.anitracker.app.data.TrackingStatus
import com.anitracker.app.data.statusLabel

/** Poster image with local placeholder; alt text equivalent always provided. */
@Composable
fun Poster(
    imageUrl: String?,
    title: String,
    modifier: Modifier = Modifier,
) {
    val placeholder = painterResource(R.drawable.poster_placeholder)
    AsyncImage(
        model = imageUrl,
        contentDescription = "Poster for $title",
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0x2226282E)),
        placeholder = placeholder,
        error = placeholder,
        fallback = placeholder,
        contentScale = ContentScale.Crop,
    )
}

private fun statusColors(status: TrackingStatus): Pair<Color, Color> = when (status) {
    TrackingStatus.WATCHING -> Color(0x332E7D4F) to Color(0xFF6FCF97)
    TrackingStatus.PLANNED -> Color(0x333C5A92) to Color(0xFF8FB3E8)
    TrackingStatus.COMPLETED -> Color(0x33A97A12) to Color(0xFFE4C568)
    TrackingStatus.ON_HOLD -> Color(0x33A56A24) to Color(0xFFE2B97B)
    TrackingStatus.DROPPED -> Color(0x338F4645) to Color(0xFFDC9C9C)
}

@Composable
fun StatusChip(status: TrackingStatus) {
    val (bg, fg) = statusColors(status)
    Surface(shape = CircleShape, color = bg) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(fg),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = statusLabel(status),
                color = fg,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
fun MetaChip(text: String) {
    Surface(shape = RoundedCornerShape(6.dp), color = Color(0x228B8B84)) {
        Text(
            text = text,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
fun EpisodeStepper(
    value: Int,
    onChange: (Int) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        OutlinedIconButton(
            onClick = { onChange((value - 1).coerceAtLeast(0)) },
            enabled = value > 0,
        ) {
            Icon(Icons.Filled.Remove, contentDescription = "Decrease $label")
        }
        Text(
            text = value.toString(),
            modifier = Modifier.width(44.dp),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            fontWeight = FontWeight.Bold,
        )
        OutlinedIconButton(onClick = { onChange(value + 1) }) {
            Icon(androidx.compose.material.icons.Icons.Filled.Add, contentDescription = "Increase $label")
        }
    }
}

@Composable
fun RatingRow(rating: Int?, onRate: (Int?) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Your rating", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.width(10.dp))
        for (n in 1..10) {
            IconButton(onClick = { onRate(if (rating == n) null else n) }, modifier = Modifier.size(30.dp)) {
                Icon(
                    if (rating != null && n <= rating) Icons.Filled.Star else Icons.Outlined.StarBorder,
                    contentDescription = "Rate $n out of 10",
                    modifier = Modifier.size(18.dp),
                    tint = if (rating != null && n <= rating) Color(0xFFD9A43B) else Color(0xFF9A9A92),
                )
            }
        }
        Text(
            text = rating?.let { "$it/10" } ?: "not rated",
            modifier = Modifier.width(54.dp),
            fontSize = 11.sp,
        )
    }
}

@Composable
fun ProgressLine(progress: Float, modifier: Modifier = Modifier) {
    LinearProgressIndicator(
        progress = { progress.coerceIn(0f, 1f) },
        modifier = modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(CircleShape),
    )
}

@Composable
fun EmptyBox(
    title: String,
    body: String,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
) {
    Column(
        modifier = modifier.fillMaxWidth().padding(vertical = 40.dp, horizontal = 20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        Text(body, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        if (action != null) {
            Spacer(Modifier.height(6.dp))
            action()
        }
    }
}

@Composable
fun SectionHeader(title: String, action: (@Composable () -> Unit)? = null) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        action?.invoke()
    }
}

@Composable
fun ConfirmDialog(
    title: String,
    body: String,
    confirmLabel: String,
    danger: Boolean = false,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(body) },
        confirmButton = {
            if (danger) {
                Button(onClick = { onConfirm(); onDismiss() }, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB3382C))) {
                    Text(confirmLabel)
                }
            } else {
                Button(onClick = { onConfirm(); onDismiss() }) { Text(confirmLabel) }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun LabeledDivider() {
    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), thickness = 0.5.dp)
}

/** Sectioned card container used by detail/tracking panels. */
@Composable
fun PanelCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        tonalElevation = 2.dp,
        shadowElevation = 1.dp,
    ) {
        Column(Modifier.padding(16.dp)) { content() }
    }
}
