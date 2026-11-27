package com.anitracker.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material.icons.filled.Download
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anitracker.app.data.DuplicateStrategy
import com.anitracker.app.data.ImportParseResult
import com.anitracker.app.data.ThemePreference
import com.anitracker.app.data.TransferJson
import com.anitracker.app.ui.ConfirmDialog
import com.anitracker.app.ui.viewmodel.LibraryViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun SettingsScreen(vm: LibraryViewModel) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val theme by vm.theme.collectAsState()
    val items by vm.items.collectAsState()

    var importPreview by remember { mutableStateOf<ImportParseResult?>(null) }
    var duplicateStrategy by remember { mutableStateOf(DuplicateStrategy.SKIP) }
    var confirmClear by remember { mutableStateOf(false) }
    var importError by remember { mutableStateOf<String?>(null) }

    val dateStamp = remember { SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date()) }

    fun writeToUri(uri: Uri, text: String) {
        scope.launch {
            val ok = runCatching {
                withContext(Dispatchers.IO) {
                    context.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(text) }
                        ?: error("Could not open the file for writing.")
                }
            }
            if (ok.isSuccess) {
                vm.notify("Backup saved.")
            } else {
                vm.notify("Export failed: ${ok.exceptionOrNull()?.message ?: "unknown error"}")
            }
        }
    }

    // Export launchers
    val jsonExporter = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json"),
    ) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            val text = vm.buildExportJson()
            writeToUri(uri, text)
        }
    }
    val csvExporter = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("text/csv"),
    ) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            val text = vm.buildExportCsv()
            writeToUri(uri, text)
        }
    }

    // Import launcher: read the picked backup, parse + validate it, then ask to confirm.
    val importer = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument(),
    ) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            val parsed: ImportParseResult = try {
                val text = withContext(Dispatchers.IO) {
                    context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                        ?: error("Couldn't read the selected file.")
                }
                vm.previewImport(text)
            } catch (e: Exception) {
                ImportParseResult.Err(e.message ?: "Couldn't read the selected file.")
            }
            when (parsed) {
                is ImportParseResult.Ok -> importPreview = parsed
                is ImportParseResult.Err -> importError = parsed.message
            }
        }
    }

    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Column(Modifier.padding(16.dp)) {
                Text("On this device", fontSize = 10.sp, letterSpacing = 1.4.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Settings", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
            }
        }

        // Appearance
        item {
            SectionCard("Appearance") {
                Text("Theme", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(2.dp))
                ThemePreference.entries.forEach { option ->
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(
                            selected = theme == option,
                            onClick = { vm.setTheme(option) },
                        )
                        Text(
                            when (option) {
                                ThemePreference.SYSTEM -> "System default"
                                ThemePreference.LIGHT -> "Light"
                                ThemePreference.DARK -> "Dark"
                            },
                            fontSize = 13.sp,
                        )
                    }
                }
            }
        }

        // Backup & restore
        item {
            SectionCard(
                title = "Backup & restore",
                subtitle = "JSON backups are compatible with the Anime Tracker web app. Nothing is uploaded — files never leave this device unless you move them.",
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { jsonExporter.launch("anitracker-backup-$dateStamp.json") }) {
                        Icon(Icons.Filled.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Export JSON")
                    }
                    OutlinedButton(onClick = { csvExporter.launch("anitracker-library-$dateStamp.csv") }) {
                        Icon(Icons.Filled.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Export CSV")
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = { importer.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }) {
                    Icon(Icons.Filled.Upload, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Import backup (JSON)")
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    "Import merges with your library: new titles are added; duplicates are skipped by default or replaced, as chosen before applying. Your ratings, notes and progress are never silently overwritten.",
                    fontSize = 10.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        // About & data
        item {
            SectionCard("About") {
                InfoLine("App", "Anime Tracker for Android · 1.0.0")
                InfoLine("Storage", "Room database, on this device only — no account, no analytics, no sync")
                InfoLine("Catalog", "MyAnimeList data via the free Jikan API v4 (no key required)")
                InfoLine("Your data", "Stays on this device until you export it. Uninstalling deletes it.")
                Spacer(Modifier.height(4.dp))
                Text(
                    "Anime Tracker is an unofficial client. MyAnimeList is a trademark of MyAnimeList Co., Ltd. Broadcast schedules come from the provider and can change without notice.",
                    fontSize = 10.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        // Danger zone
        item {
            SectionCard("Reset") {
                Text(
                    "Deletes every tracked title, note, rating and tag stored on this device. Export a backup first if you might want it back. This cannot be undone.",
                    fontSize = 11.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = { confirmClear = true },
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                ) {
                    Icon(Icons.Filled.Delete, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Clear library & settings")
                }
            }
        }

        item { Spacer(Modifier.height(28.dp)) }
    }

    // Import confirmation dialog
    val preview = importPreview
    if (preview is ImportParseResult.Ok) {
        val data = preview.data
        var ids by remember { mutableStateOf<Set<String>?>(null) }
        LaunchedEffect(data) { ids = vm.currentIds() }
        val summary = ids?.let { TransferJson.summarize(it, data, duplicateStrategy) }
        AlertDialog(
            onDismissRequest = { importPreview = null },
            title = { Text("Import backup?") },
            text = {
                Column {
                    Text("The file contains ${data.items.size} titles.", fontSize = 13.sp)
                    if (data.invalidEntries + data.invalidAnime > 0) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "${data.invalidEntries + data.invalidAnime} record(s) in the file were unreadable and will be skipped.",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.secondary,
                        )
                    }
                    if (summary != null) {
                        Spacer(Modifier.height(6.dp))
                        Text("${summary.added} new, ${summary.duplicates} already in your library.", fontSize = 12.sp)
                        Spacer(Modifier.height(6.dp))
                        Text("Duplicates:", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = duplicateStrategy == DuplicateStrategy.SKIP,
                                onClick = { duplicateStrategy = DuplicateStrategy.SKIP },
                                label = { Text("Keep mine (skip)") },
                            )
                            FilterChip(
                                selected = duplicateStrategy == DuplicateStrategy.REPLACE,
                                onClick = { duplicateStrategy = DuplicateStrategy.REPLACE },
                                label = { Text("Use backup (replace)") },
                            )
                        }
                    }
                    if (data.warnings.isNotEmpty()) {
                        Spacer(Modifier.height(6.dp))
                        Text(
                            data.warnings.take(3).joinToString("\n") { "• $it" },
                            fontSize = 10.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        val message = vm.applyImport(data, duplicateStrategy)
                        vm.notify(message)
                        importPreview = null
                    }
                }) { Text("Apply import") }
            },
            dismissButton = { TextButton(onClick = { importPreview = null }) { Text("Cancel") } },
        )
    }

    // Import error dialog
    if (importError != null) {
        AlertDialog(
            onDismissRequest = { importError = null },
            title = { Text("Couldn't import this backup") },
            text = { Text(importError ?: "Unknown error.") },
            confirmButton = { Button(onClick = { importError = null }) { Text("OK") } },
        )
    }

    // Clear confirmation
    if (confirmClear) {
        ConfirmDialog(
            title = "Clear everything?",
            body = "This deletes all tracked titles, progress, ratings, notes and tags stored on this device, and resets theme and view preferences. Exported backup files are not affected.",
            confirmLabel = "Delete everything",
            danger = true,
            onConfirm = {
                vm.clearAll()
            },
            onDismiss = { confirmClear = false },
        )
    }
}

@Composable
private fun InfoLine(label: String, value: String) {
    Column(Modifier.padding(vertical = 2.dp)) {
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 0.8.sp)
        Text(value, fontSize = 12.sp)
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
            Spacer(Modifier.height(8.dp))
            content()
        }
    }
}
