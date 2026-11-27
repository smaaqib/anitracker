// Material 3 theme — calm persimmon accent, mirrors the web design system.

import 'package:flutter/material.dart';

import 'models.dart';

const _lightScheme = ColorScheme(
  brightness: Brightness.light,
  primary: Color(0xFFB4432A),
  onPrimary: Color(0xFFFFFFFF),
  primaryContainer: Color(0xFFF5D9D0),
  onPrimaryContainer: Color(0xFF3B1004),
  secondary: Color(0xFF71500A),
  onSecondary: Color(0xFFFFFFFF),
  secondaryContainer: Color(0xFFF3E3B8),
  onSecondaryContainer: Color(0xFF241A00),
  tertiary: Color(0xFF2B4270),
  onTertiary: Color(0xFFFFFFFF),
  tertiaryContainer: Color(0xFFD8E2FA),
  onTertiaryContainer: Color(0xFF0B1D3D),
  error: Color(0xFFB3382C),
  onError: Color(0xFFFFFFFF),
  errorContainer: Color(0xFFF9DEDC),
  onErrorContainer: Color(0xFF410E0B),
  surface: Color(0xFFFFFDF9),
  onSurface: Color(0xFF26282E),
  surfaceContainerHighest: Color(0xFFEFECE5),
  onSurfaceVariant: Color(0xFF60646E),
  outline: Color(0xFFCFC8B8),
  outlineVariant: Color(0xFFE1DCCF),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  inverseSurface: Color(0xFF2E3138),
  onInverseSurface: Color(0xFFF4F1EA),
  inversePrimary: Color(0xFFE07856),
  surfaceTint: Color(0xFFB4432A),
);

const _darkScheme = ColorScheme(
  brightness: Brightness.dark,
  primary: Color(0xFFE07856),
  onPrimary: Color(0xFF26120B),
  primaryContainer: Color(0xFF5C2B1E),
  onPrimaryContainer: Color(0xFFFFDCCF),
  secondary: Color(0xFFECC97A),
  onSecondary: Color(0xFF2E2100),
  secondaryContainer: Color(0xFF4A3A12),
  onSecondaryContainer: Color(0xFFF8E89E),
  tertiary: Color(0xFFA9C2F0),
  onTertiary: Color(0xFF0B1D3D),
  tertiaryContainer: Color(0xFF233452),
  onTertiaryContainer: Color(0xFFD8E2FA),
  error: Color(0xFFE5907F),
  onError: Color(0xFF601410),
  errorContainer: Color(0xFF8C1D18),
  onErrorContainer: Color(0xFFF9DEDC),
  surface: Color(0xFF1B1E26),
  onSurface: Color(0xFFE6E4DE),
  surfaceContainerHighest: Color(0xFF232733),
  onSurfaceVariant: Color(0xFFA2A5B1),
  outline: Color(0xFF3F4454),
  outlineVariant: Color(0xFF2B2E38),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  inverseSurface: Color(0xFFE6E4DE),
  onInverseSurface: Color(0xFF1B1E26),
  inversePrimary: Color(0xFFB4432A),
  surfaceTint: Color(0xFFE07856),
);

ThemeData buildTheme(Brightness brightness) {
  final scheme = brightness == Brightness.dark ? _darkScheme : _lightScheme;
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: brightness == Brightness.dark ? const Color(0xFF14161C) : const Color(0xFFF6F3ED),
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
