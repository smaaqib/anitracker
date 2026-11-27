package com.anitracker.app.data.local

import android.content.Context
import android.content.SharedPreferences
import com.anitracker.app.data.LibraryView
import com.anitracker.app.data.ThemePreference
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Tiny preferences store on top of SharedPreferences.
 * Kept behind a repository so screens never touch the framework directly.
 */
class PrefsRepository(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences("anitracker_prefs", Context.MODE_PRIVATE)

    private val _theme = MutableStateFlow(ThemePreference.fromWire(prefs.getString(KEY_THEME, "system")))
    val theme: StateFlow<ThemePreference> = _theme.asStateFlow()

    private val _libraryView = MutableStateFlow(LibraryView.fromWire(prefs.getString(KEY_VIEW, "grid")))
    val libraryView: StateFlow<LibraryView> = _libraryView.asStateFlow()

    fun setTheme(theme: ThemePreference) {
        prefs.edit().putString(KEY_THEME, theme.wire).apply()
        _theme.value = theme
    }

    fun setLibraryView(view: LibraryView) {
        prefs.edit().putString(KEY_VIEW, view.wire).apply()
        _libraryView.value = view
    }

    fun clear() {
        prefs.edit().clear().apply()
        _theme.value = ThemePreference.SYSTEM
        _libraryView.value = LibraryView.GRID
    }

    companion object {
        private const val KEY_THEME = "theme"
        private const val KEY_VIEW = "library_view"
    }
}
