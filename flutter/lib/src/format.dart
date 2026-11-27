// Small formatting helpers, mirroring the web app.

String timeAgoIso(String? iso) {
  if (iso == null || iso.trim().isEmpty) return '';
  final then = DateTime.tryParse(iso);
  if (then == null) return '';
  final diff = DateTime.now().toUtc().difference(then.toUtc());
  final abs = diff.inSeconds.abs();
  String value;
  if (abs < 45) return 'just now';
  if (abs < 3600) {
    value = '${abs ~/ 60} minute${(abs ~/ 60) == 1 ? '' : 's'}';
  } else if (abs < 86400) {
    value = '${abs ~/ 3600} hour${(abs ~/ 3600) == 1 ? '' : 's'}';
  } else if (abs < 86400 * 30) {
    value = '${abs ~/ 86400} day${(abs ~/ 86400) == 1 ? '' : 's'}';
  } else if (abs < 86400 * 365) {
    value = '${abs ~/ (86400 * 30)} month${(abs ~/ (86400 * 30)) == 1 ? '' : 's'}';
  } else {
    value = '${abs ~/ (86400 * 365)} year${(abs ~/ (86400 * 365)) == 1 ? '' : 's'}';
  }
  return diff.isNegative ? 'in $value' : '$value ago';
}

String formatIsoDate(String? iso) {
  if (iso == null || iso.trim().isEmpty) return '';
  final then = DateTime.tryParse(iso);
  if (then == null) return '';
  final local = then.toLocal();
  return '${_month(local.month)} ${local.day}, ${local.year}';
}

/// Human label for a YYYY-MM-DD local date.
String formatLocalDate(String? dateStr) {
  if (dateStr == null || dateStr.trim().isEmpty) return '';
  final parsed = DateTime.tryParse(dateStr);
  if (parsed == null) return dateStr;
  return '${_month(parsed.month)} ${parsed.day}, ${parsed.year}';
}

String _month(int month) =>
    const ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month.clamp(1, 12)];
