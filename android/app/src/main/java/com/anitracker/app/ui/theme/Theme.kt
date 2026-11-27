package com.anitracker.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.anitracker.app.data.ThemePreference

/* Calm persimmon accent, mirroring the web design system. */

private val LightScheme = lightColorScheme(
    primary = Color(0xFFB4432A),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFF5D9D0),
    onPrimaryContainer = Color(0xFF3B1004),
    secondary = Color(0xFF71500A),
    onSecondary = Color(0xFFFFFFFF),
    tertiary = Color(0xFF2B4270),
    onTertiary = Color(0xFFFFFFFF),
    background = Color(0xFFF6F3ED),
    onBackground = Color(0xFF26282E),
    surface = Color(0xFFFFFDF9),
    onSurface = Color(0xFF26282E),
    surfaceVariant = Color(0xFFEFECE5),
    onSurfaceVariant = Color(0xFF60646E),
    outline = Color(0xFFCFC8B8),
    error = Color(0xFFB3382C),
)

private val DarkScheme = darkColorScheme(
    primary = Color(0xFFE07856),
    onPrimary = Color(0xFF26120B),
    primaryContainer = Color(0xFF5C2B1E),
    onPrimaryContainer = Color(0xFFFFDCCF),
    secondary = Color(0xFFECC97A),
    onSecondary = Color(0xFF2E2100),
    tertiary = Color(0xFFA9C2F0),
    onTertiary = Color(0xFF0B1D3D),
    background = Color(0xFF14161C),
    onBackground = Color(0xFFE6E4DE),
    surface = Color(0xFF1B1E26),
    onSurface = Color(0xFFE6E4DE),
    surfaceVariant = Color(0xFF232733),
    onSurfaceVariant = Color(0xFFA2A5B1),
    outline = Color(0xFF3F4454),
    error = Color(0xFFE5907F),
)

@Composable
fun AnitrackerTheme(themePreference: ThemePreference, content: @Composable () -> Unit) {
    val systemDark = isSystemInDarkTheme()
    val colors = when (themePreference) {
        ThemePreference.LIGHT -> LightScheme
        ThemePreference.DARK -> DarkScheme
        ThemePreference.SYSTEM -> if (systemDark) DarkScheme else LightScheme
    }
    MaterialTheme(colorScheme = colors, content = content)
}
