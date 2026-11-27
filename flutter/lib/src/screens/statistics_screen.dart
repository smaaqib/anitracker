// Statistics: computed on-device from the library. No network, no analytics.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../library_logic.dart';
import '../library_model.dart';
import '../models.dart';
import '../widgets.dart';

class StatisticsScreen extends StatelessWidget {
  const StatisticsScreen({super.key, required this.onGoDiscover});

  final VoidCallback onGoDiscover;

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final items = model.items;

    if (items.isEmpty) {
      return EmptyBox(
        title: 'Nothing to measure yet',
        body: 'Statistics appear once you start tracking. Add your first title and log a few episodes.',
        action: FilledButton(onPressed: onGoDiscover, child: const Text('Discover anime')),
      );
    }

    final stats = computeStats(items);
    final maxRating = stats.ratingDistribution.fold<int>(1, (m, b) => b.count > m ? b.count : m);
    final maxGenre = stats.genreBreakdown.isEmpty
        ? 1
        : stats.genreBreakdown.map((g) => g.count).reduce((a, b) => a > b ? a : b);
    final maxMonth = stats.completionTrend.isEmpty
        ? 1
        : stats.completionTrend.map((m) => m.count).reduce((a, b) => a > b ? a : b);

    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('COMPUTED ON-DEVICE',
                  style: TextStyle(
                      fontSize: 10,
                      letterSpacing: 1.4,
                      color: Theme.of(context).colorScheme.onSurfaceVariant)),
              const Text('Statistics',
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        // Headline numbers
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              Expanded(child: _BigStat(label: 'Tracked', value: '${stats.tracked}')),
              const SizedBox(width: 8),
              Expanded(child: _BigStat(label: 'Favorites', value: '${stats.favorites}')),
              const SizedBox(width: 8),
              Expanded(child: _BigStat(label: 'Episodes', value: '${stats.episodesWatched}')),
              const SizedBox(width: 8),
              Expanded(child: _BigStat(label: 'Rewatches', value: '${stats.rewatches}')),
            ],
          ),
        ),
        // Status breakdown
        _SectionCard(
          title: 'By status',
          child: Column(
            children: [
              for (final status in statusOrder)
                _BarRow(
                  label: statusLabel(status),
                  fraction: stats.tracked == 0 ? 0 : (stats.byStatus[status] ?? 0) / stats.tracked,
                  count: stats.byStatus[status] ?? 0,
                  color: Theme.of(context).colorScheme.primary,
                ),
            ],
          ),
        ),
        // Ratings
        _SectionCard(
          title: 'Your ratings',
          subtitle: stats.averageRating != null
              ? 'Average ${stats.averageRating!.toStringAsFixed(2)} across ${stats.ratingCount} rated'
              : 'No ratings yet — rate titles from their detail page',
          child: SizedBox(
            height: 130,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                for (final bucket in stats.ratingDistribution)
                  Expanded(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        Text(bucket.count > 0 ? '${bucket.count}' : '',
                            style: const TextStyle(fontSize: 9)),
                        const SizedBox(height: 2),
                        Container(
                          height: 8 + 76 * (bucket.count / maxRating),
                          margin: const EdgeInsets.symmetric(horizontal: 1),
                          decoration: BoxDecoration(
                            color: bucket.count > 0
                                ? Theme.of(context).colorScheme.primary
                                : Theme.of(context).colorScheme.surfaceContainerHighest,
                            borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text('${bucket.rating}', style: const TextStyle(fontSize: 9)),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
        // Completions per month
        if (stats.completionTrend.isNotEmpty)
          _SectionCard(
            title: 'Completions by month',
            child: Column(
              children: [
                for (final month in stats.completionTrend)
                  _BarRow(
                    label: month.label,
                    fraction: month.count / maxMonth,
                    count: month.count,
                    color: Theme.of(context).colorScheme.secondary,
                  ),
              ],
            ),
          ),
        // Genres
        _SectionCard(
          title: 'Genres',
          subtitle: 'Counted across tracked titles (a title can have several genres)',
          child: stats.genreBreakdown.isEmpty
              ? Text(
                  'No genre data — manual entries don’t carry genres, and some catalog titles lack them.',
                  style: TextStyle(
                      fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
                )
              : Column(
                  children: [
                    for (final genre in stats.genreBreakdown.take(8))
                      _BarRow(
                        label: genre.genre,
                        fraction: genre.count / maxGenre,
                        count: genre.count,
                        color: Theme.of(context).colorScheme.tertiary,
                      ),
                  ],
                ),
        ),
      ],
    );
  }
}

class _BigStat extends StatelessWidget {
  const _BigStat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 1,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            Text(label,
                style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, this.subtitle, required this.child});

  final String title;
  final String? subtitle;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 1,
      margin: const EdgeInsets.fromLTRB(16, 6, 16, 6),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
            if (subtitle != null)
              Text(subtitle!,
                  style: TextStyle(
                      fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant)),
            const SizedBox(height: 8),
            child,
          ],
        ),
      ),
    );
  }
}

class _BarRow extends StatelessWidget {
  const _BarRow({
    required this.label,
    required this.fraction,
    required this.count,
    required this.color,
  });

  final String label;
  final double fraction;
  final int count;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          SizedBox(
            width: 128,
            child: Text(label,
                maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
          ),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                value: fraction.clamp(0.0, 1.0),
                minHeight: 10,
                backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
                valueColor: AlwaysStoppedAnimation<Color>(color),
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 28,
            child: Text('$count',
                textAlign: TextAlign.end,
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }
}
