package com.anitracker.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.sp
import com.anitracker.app.ui.screens.DashboardScreen
import com.anitracker.app.ui.screens.DetailScreen
import com.anitracker.app.ui.screens.DiscoverScreen
import com.anitracker.app.ui.screens.LibraryScreen
import com.anitracker.app.ui.screens.SettingsScreen
import com.anitracker.app.ui.screens.StatisticsScreen
import com.anitracker.app.ui.theme.AnitrackerTheme
import com.anitracker.app.ui.viewmodel.LibraryViewModel

private enum class Tab(val route: String, val label: String) {
    DASHBOARD("dashboard", "Dashboard"),
    DISCOVER("discover", "Discover"),
    LIBRARY("library", "My Anime"),
    STATS("statistics", "Stats"),
    SETTINGS("settings", "Settings"),
}

/**
 * Root composable: applies the saved theme, owns the tab/detail navigation state,
 * and surfaces one-shot messages from the ViewModel as snackbars.
 */
@Composable
fun AnitrackerRoot(vm: LibraryViewModel) {
    val theme by vm.theme.collectAsState()

    AnitrackerTheme(theme) {
        val snackbarHostState = remember { SnackbarHostState() }
        LaunchedEffect(Unit) {
            vm.messages.collect { message ->
                snackbarHostState.showSnackbar(message, withDismissAction = false)
            }
        }

        var tab by remember { mutableStateOf(Tab.DASHBOARD) }
        var detailId by remember { mutableStateOf<String?>(null) }

        val openDetail: (String) -> Unit = { id -> detailId = id }
        val navigateToTab: (String) -> Unit = { route ->
            detailId = null
            tab = Tab.entries.firstOrNull { it.route == route } ?: Tab.DASHBOARD
        }

        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            bottomBar = {
                if (detailId == null) {
                    NavigationBar {
                        val items = listOf(
                            Tab.DASHBOARD to Icons.Filled.Dashboard,
                            Tab.DISCOVER to Icons.Filled.Search,
                            Tab.LIBRARY to Icons.Filled.Tv,
                            Tab.STATS to Icons.Filled.BarChart,
                            Tab.SETTINGS to Icons.Filled.Settings,
                        )
                        for ((entry, icon) in items) {
                            NavigationBarItem(
                                selected = tab == entry,
                                onClick = { tab = entry },
                                icon = {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = entry.label,
                                    )
                                },
                                label = { Text(entry.label, fontSize = 9.sp) },
                            )
                        }
                    }
                }
            },
        ) { innerPadding ->
            Box(Modifier.padding(innerPadding)) {
                val currentDetail = detailId
                if (currentDetail != null) {
                    DetailScreen(
                        vm = vm,
                        animeId = currentDetail,
                        onBack = { detailId = null },
                    )
                } else {
                    when (tab) {
                        Tab.DASHBOARD -> DashboardScreen(vm = vm, onOpenDetail = openDetail, onNavigate = navigateToTab)
                        Tab.DISCOVER -> DiscoverScreen(vm = vm, onOpenDetail = openDetail)
                        Tab.LIBRARY -> LibraryScreen(vm = vm, onOpenDetail = openDetail, onDiscover = { tab = Tab.DISCOVER })
                        Tab.STATS -> StatisticsScreen(vm = vm, onDiscover = { tab = Tab.DISCOVER })
                        Tab.SETTINGS -> SettingsScreen(vm = vm)
                    }
                }
            }
        }
    }
}
