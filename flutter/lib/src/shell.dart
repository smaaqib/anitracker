// Root shell: bottom navigation across the five tabs, IndexedStack to keep
// tab state, one-shot messages surfaced as snackbars, detail pages pushed
// on the root navigator so system back works.

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'library_model.dart';
import 'models.dart';
import 'screens/dashboard_screen.dart';
import 'screens/detail_screen.dart';
import 'screens/discover_screen.dart';
import 'screens/library_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/statistics_screen.dart';
import 'theme.dart';

class AnimeTrackerApp extends StatelessWidget {
  const AnimeTrackerApp({super.key, required this.model});

  final LibraryModel model;

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider<LibraryModel>.value(
      value: model,
      child: Consumer<LibraryModel>(
        builder: (context, model, _) {
          return MaterialApp(
            title: 'Anime Tracker',
            debugShowCheckedModeBanner: false,
            themeMode: switch (model.theme) {
              ThemePreference.system => ThemeMode.system,
              ThemePreference.light => ThemeMode.light,
              ThemePreference.dark => ThemeMode.dark,
            },
            theme: buildTheme(Brightness.light),
            darkTheme: buildTheme(Brightness.dark),
            home: const _Shell(),
          );
        },
      ),
    );
  }
}

class _Shell extends StatefulWidget {
  const _Shell();

  @override
  State<_Shell> createState() => _ShellState();
}

class _ShellState extends State<_Shell> {
  int _index = 0;
  StreamSubscription<String>? _messageSubscription;

  @override
  void initState() {
    super.initState();
    final model = context.read<LibraryModel>();
    _messageSubscription = model.messages.listen((message) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    });
  }

  @override
  void dispose() {
    _messageSubscription?.cancel();
    super.dispose();
  }

  void _openDetail(String animeId) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => DetailScreen(animeId: animeId)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tabs = <Widget>[
      DashboardScreen(
        onOpenDetail: _openDetail,
        onGoDiscover: () => setState(() => _index = 1),
        onGoLibrary: () => setState(() => _index = 2),
        onGoStatistics: () => setState(() => _index = 3),
      ),
      DiscoverScreen(onOpenDetail: _openDetail),
      LibraryScreen(
        onOpenDetail: _openDetail,
        onGoDiscover: () => setState(() => _index = 1),
      ),
      StatisticsScreen(onGoDiscover: () => setState(() => _index = 1)),
      const SettingsScreen(),
    ];

    return Scaffold(
      body: SafeArea(
        child: IndexedStack(index: _index, children: tabs),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(
              icon: Icon(Icons.dashboard_outlined),
              selectedIcon: Icon(Icons.dashboard),
              label: 'Dashboard'),
          NavigationDestination(
              icon: Icon(Icons.search), selectedIcon: Icon(Icons.search), label: 'Discover'),
          NavigationDestination(
              icon: Icon(Icons.tv_outlined), selectedIcon: Icon(Icons.tv), label: 'My Anime'),
          NavigationDestination(
              icon: Icon(Icons.bar_chart_outlined),
              selectedIcon: Icon(Icons.bar_chart),
              label: 'Stats'),
          NavigationDestination(
              icon: Icon(Icons.settings_outlined),
              selectedIcon: Icon(Icons.settings),
              label: 'Settings'),
        ],
      ),
    );
  }
}
