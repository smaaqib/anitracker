// Material 3 theme — calm leaf-green accent, mirrors the web design system.

import 'package:flutter/material.dart';

import 'models.dart';

const _lightScheme = ColorScheme(
  brightness: Brightness.light,
  primary: Color(0xFF3E7C4F),
  onPrimary: Color(0xFFFFFFFF),
  primaryContainer: Color(0xFFCFE8D3),
  onPrimaryContainer: Color(0xFF0E3A1F),
  secondary: Color(0xFF4E6142),
  onSecondary: Color(0xFFFFFFFF),
  secondaryContainer: Color(0xFFDDE8CE),
  onSecondaryContainer: Color(0xFF1F2C12),
  tertiary: Color(0xFF276B5F),
  onTertiary: Color(0xFFFFFFFF),
  tertiaryContainer: Color(0xFFBFE3DA),
  onTertiaryContainer: Color(0xFF08352E),
  error: Color(0xFFB3382C),
  onError: Color(0xFFFFFFFF),
  errorContainer: Color(0xFFF9DEDC),
  onErrorContainer: Color(0xFF410E0B),
  surface: Color(0xFFFBFDF8),
  onSurface: Color(0xFF252823),
  surfaceContainerHighest: Color(0xFFE8ECE3),
  onSurfaceVariant: Color(0xFF5A6055),
  outline: Color(0xFFC3CBB9),
  outlineVariant: Color(0xFFDEE3D6),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  inverseSurface: Color(0xFF2E322D),
  onInverseSurface: Color(0xFFEFF2EC),
  inversePrimary: Color(0xFF8FD0A2),
  surfaceTint: Color(0xFF3E7C4F),
);

const _darkScheme = ColorScheme(
  brightness: Brightness.dark,
  primary: Color(0xFF8FD0A2),
  onPrimary: Color(0xFF10241A),
  primaryContainer: Color(0xFF294E36),
  onPrimaryContainer: Color(0xFFD2F3DB),
  secondary: Color(0xFFB9CCA6),
  onSecondary: Color(0xFF222E12),
  secondaryContainer: Color(0xFF37402A),
  onSecondaryContainer: Color(0xFFE2EFCF),
  tertiary: Color(0xFF9AD2C6),
  onTertiary: Color(0xFF0C2B26),
  tertiaryContainer: Color(0xFF1E4A43),
  onTertiaryContainer: Color(0xFFCDEDE4),
  error: Color(0xFFE5998C),
  onError: Color(0xFF601410),
  errorContainer: Color(0xFF8C1D18),
  onErrorContainer: Color(0xFFF9DEDC),
  surface: Color(0xFF1A201B),
  onSurface: Color(0xFFE3E6DE),
  surfaceContainerHighest: Color(0xFF222922),
  onSurfaceVariant: Color(0xFFA0AA9E),
  outline: Color(0xFF3D463D),
  outlineVariant: Color(0xFF2C342C),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  inverseSurface: Color(0xFFE3E6DE),
  onInverseSurface: Color(0xFF1A201B),
  inversePrimary: Color(0xFF3E7C4F),
  surfaceTint: Color(0xFF8FD0A2),
);

ThemeData buildTheme(Brightness brightness) {
  final scheme = brightness == Brightness.dark ? _darkScheme : _lightScheme;
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: brightness == Brightness.dark ? const Color(0xFF121711) : const Color(0xFFF3F6F0),
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      foregroundColor: scheme.onSurface,
      elevation: 0,
      centerTitle: false,
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}

ThemeData themeFor(ThemePreference pref, Brightness platformBrightness) {
  return switch (pref) {
    ThemePreference.light => buildTheme(Brightness.light),
    ThemePreference.dark => buildTheme(Brightness.dark),
    ThemePreference.system => buildTheme(platformBrightness),
  };
}
