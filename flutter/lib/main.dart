// Entry point: load the persisted library before first frame, then run.

import 'package:flutter/material.dart';

import 'src/library_model.dart';
import 'src/shell.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final model = LibraryModel();
  await model.init();
  runApp(AnimeTrackerApp(model: model));
}
