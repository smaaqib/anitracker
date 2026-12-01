// Dashboard: continue watching, status tiles, currently-airing list,
// recently updated, basic (explicitly not AI) recommendations.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../format.dart';
import '../jikan.dart';
import '../library_logic.dart';
import '../library_model.dart';
import '../models.dart';
import '../widgets.dart';

class DashboardScreen extends StatelessWidget {
  const DashboardScreen({
    super.key,
    required this.onOpenDetail,
    required this.onGoDiscover,
    required this.onGoLibrary,
    required this.onGoStatistics,
  });

  final void Function(String animeId) onOpenDetail;
  final VoidCallback onGoDiscover;
  final VoidCallback onGoLibrary;
  final VoidCallback onGoStatistics;

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final items = model.items;

    if (items.isEmpty) {
      return EmptyBox(
        title: 'Your library is empty',
        body:
            'Search the catalog for something you are watching, or add a title manually — everything is saved privately on this device.',
        action: FilledButton(onPressed: onGoDiscover, child: const Text('Discover anime')),
      );
    }

    final stats = computeStats(items);
    final continueWatching = items
        .where((i) => i.entry.status == TrackingStatus.watching)
        .toList()
      ..sort((a, b) => b.entry.updatedAt.compareTo(a.entry.updatedAt));
    final recentlyUpdated = [...items]..sort((a, b) => b.entry.updatedAt.compareTo(a.entry.updatedAt));
    final airing = items.where((i) => i.meta.airingStatus == 'Currently Airing').toList();

    final now = DateTime.now();
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    final dateLine = '${days[now.weekday - 1]}, ${months[now.month - 1]} ${now.day}';

    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(dateLine.toUpperCase(),
                  style: TextStyle(
                      fontSize: 11,
                      letterSpacing: 1.2,
                      color: Theme.of(context).colorScheme.onSurfaceVariant)),
              const Text('Dashboard',
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        // Status tiles
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              Expanded(child: _StatTile(label: 'Watching', value: '${stats.byStatus[TrackingStatus.watching] ?? 0}', onTap: onGoLibrary)),
              const SizedBox(width: 8),
              Expanded(child: _StatTile(label: 'Planned', value: '${stats.byStatus[TrackingStatus.planned] ?? 0}', onTap: onGoLibrary)),
              const SizedBox(width: 8),
              Expanded(child: _StatTile(label: 'Completed', value: '${stats.byStatus[TrackingStatus.completed] ?? 0}', onTap: onGoLibrary)),
              const SizedBox(width: 8),
              Expanded(child: _StatTile(label: 'Episodes', value: '${stats.episodesWatched}', onTap: onGoStatistics)),
            ],
          ),
        ),
        // Continue watching
        SectionHeader(
          title: 'Continue watching',
          action: TextButton(onPressed: onGoLibrary, child: const Text('Library →')),
        ),
        if (continueWatching.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(
              'Nothing in progress. Pick something from your plan to watch.',
              style: TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          )
        else
          SizedBox(
            height: 296,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: continueWatching.take(12).length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (context, index) =>
                  _ContinueCard(item: continueWatching[index], onOpenDetail: onOpenDetail),
            ),
          ),
        // Currently airing
        if (airing.isNotEmpty) ...[
          const SectionHeader(title: 'Currently airing'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final item in airing)
                  _AiringRow(item: item, onOpenDetail: onOpenDetail),
                const SizedBox(height: 4),
                Text(
                  'Provider-supplied weekly broadcast slots (MyAnimeList via Tenrai), in the timezone the provider reports. Not confirmed next-episode dates — they can shift.',
                  style: TextStyle(
                      fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ],
        // Recently updated
        SectionHeader(
          title: 'Recently updated',
          action: TextButton(onPressed: onGoLibrary, child: const Text('See all →')),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Column(
            children: [
              for (final item in recentlyUpdated.take(6))
                _RecentRow(item: item, onOpenDetail: onOpenDetail),
            ],
          ),
        ),
        // Basic recommendations (MAL members' lists, seeded by your ratings — not AI)
        _RecommendationsBlock(items: items, onOpenDetail: onOpenDetail),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.label, required this.value, required this.onTap});

  final String label;
  final String value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 1,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              Text(label,
                  style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ],
          ),
        ),
      ),
    );
  }
}

class _ContinueCard extends StatelessWidget {
  const _ContinueCard({required this.item, required this.onOpenDetail});

  final LibraryItem item;
  final void Function(String) onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final model = context.read<LibraryModel>();
    final total = item.meta.totalEpisodes;
    final showTotal = total != null && total > 0;
    final fraction = showTotal ? (item.entry.episodesWatched / total).clamp(0.0, 1.0) : null;

    return SizedBox(
      width: 140,
      child: Card(
        elevation: 1,
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            InkWell(
              onTap: () => onOpenDetail(item.meta.id),
              child: PosterImage(
                url: item.meta.imageUrl,
                title: item.meta.title,
                width: 140,
                height: 160,
                borderRadius: 0,
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      item.meta.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.2),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${item.entry.episodesWatched}${showTotal ? ' / $total' : ''} ep',
                      style: TextStyle(
                          fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant),
                    ),
                    if (fraction != null) ...[
                      const SizedBox(height: 4),
                      ProgressLine(fraction: fraction),
                    ],
                    const Spacer(),
                    Row(
                      children: [
                        IconButton(
                          onPressed: item.entry.episodesWatched > 0
                              ? () => model.stepProgress(item.meta.id, -1)
                              : null,
                          icon: const Icon(Icons.remove_circle_outline, size: 20),
                          tooltip: 'Decrease episodes',
                          visualDensity: VisualDensity.compact,
                        ),
                        IconButton(
                          onPressed: () => model.stepProgress(item.meta.id, 1),
                          icon: const Icon(Icons.play_circle_outline, size: 26),
                          tooltip: 'Log one episode',
                          visualDensity: VisualDensity.compact,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AiringRow extends StatelessWidget {
  const _AiringRow({required this.item, required this.onOpenDetail});

  final LibraryItem item;
  final void Function(String) onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final slot = [item.meta.broadcastDay, item.meta.broadcastTime]
        .whereType<String>()
        .where((s) => s.trim().isNotEmpty)
        .join(' ');
    return InkWell(
      onTap: () => onOpenDetail(item.meta.id),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(item.meta.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            Text(
              slot.isEmpty
                  ? 'No schedule info from provider'
                  : '$slot${item.meta.broadcastTimezone != null ? ' (${item.meta.broadcastTimezone})' : ''}',
              style: TextStyle(
                  fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ],
        ),
      ),
    );
  }
}

class _RecentRow extends StatelessWidget {
  const _RecentRow({required this.item, required this.onOpenDetail});

  final LibraryItem item;
  final void Function(String) onOpenDetail;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: () => onOpenDetail(item.meta.id),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(
          children: [
            PosterImage(url: item.meta.imageUrl, title: item.meta.title, width: 38, height: 57),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.meta.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 3),
                  Row(
                    children: [
                      StatusChip(status: item.entry.status),
                      const SizedBox(width: 6),
                      Text('ep ${item.entry.episodesWatched}',
                          style: TextStyle(
                              fontSize: 11,
                              color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    ],
                  ),
                ],
              ),
            ),
            Text(timeAgoIso(item.entry.updatedAt),
                style: TextStyle(
                    fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}

/// Recommendations from MyAnimeList members' lists via Tenrai, seeded by your
/// highest-rated catalog titles. Explicitly NOT AI-generated.
class _RecommendationsBlock extends StatefulWidget {
  const _RecommendationsBlock({required this.items, required this.onOpenDetail});

  final List<LibraryItem> items;
  final void Function(String) onOpenDetail;

  @override
  State<_RecommendationsBlock> createState() => _RecommendationsBlockState();
}

class _RecommendationsBlockState extends State<_RecommendationsBlock> {
  Future<List<AnimeMeta>>? _future;
  String _seedKey = '';

  @override
  Widget build(BuildContext context) {
    final trackedIds = widget.items.map((i) => i.meta.id).toSet();
    final seeds = widget.items
        .where((i) => i.entry.userRating != null && i.meta.source == 'jikan' && i.meta.malId != null)
        .toList()
      ..sort((a, b) => b.entry.userRating!.compareTo(a.entry.userRating!));
    final seedIds = seeds.take(2).map((i) => i.meta.malId!).toList(growable: false);
    final seedKey = seedIds.join('|');

    if (seedIds.isEmpty) return const SizedBox.shrink();

    if (_future == null || _seedKey != seedKey) {
      _seedKey = seedKey;
      final model = context.read<LibraryModel>();
      _future = _loadRecs(model, seedIds, trackedIds);
    }

    return FutureBuilder<List<AnimeMeta>>(
      future: _future,
      builder: (context, snapshot) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SectionHeader(title: 'Basic recommendations'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: _buildBody(context, snapshot),
            ),
            const SizedBox(height: 6),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
              child: Text(
                'From MyAnimeList members’ lists via Tenrai, based on your highest-rated titles. Not AI-generated, not personalized beyond that.',
                style: TextStyle(
                    fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _buildBody(BuildContext context, AsyncSnapshot<List<AnimeMeta>> snapshot) {
    if (snapshot.connectionState != ConnectionState.done) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 12),
        child: Text('Loading recommendations…', style: TextStyle(fontSize: 12)),
      );
    }
    if (snapshot.hasError) {
      return Text(
        'Recommendations are unavailable right now — the catalog service could not be reached.',
        style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
      );
    }
    final recs = snapshot.data ?? const [];
    if (recs.isEmpty) {
      return Text(
        'No new titles to suggest yet — rate more of what you watch and check back.',
        style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
      );
    }
    final model = context.read<LibraryModel>();
    return Column(
      children: [
        for (final anime in recs)
          InkWell(
            onTap: () => widget.onOpenDetail(anime.id),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  PosterImage(url: anime.imageUrl, title: anime.title, width: 40, height: 60),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(anime.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.25)),
                        Text(
                          [anime.format, anime.startYear?.toString()]
                              .whereType<String>()
                              .join(' · '),
                          style: TextStyle(
                              fontSize: 10.5,
                              color: Theme.of(context).colorScheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  TextButton(
                    onPressed: () => model.addAnime(anime, TrackingStatus.planned),
                    child: const Text('Add'),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Future<List<AnimeMeta>> _loadRecs(
    LibraryModel model,
    List<int> seedIds,
    Set<String> trackedIds,
  ) async {
    final lists = <List<AnimeMeta>>[];
    var failures = 0;
    for (final id in seedIds) {
      try {
        lists.add(await model.fetchRecommendations(id));
      } catch (_) {
        failures += 1;
        lists.add(const <AnimeMeta>[]);
      }
    }
    // Every request failed — that's the catalog being unavailable, not
    // "no suggestions". Surface it as an error state.
    if (failures == seedIds.length) {
      throw CatalogException(CatalogErrorKind.network, 'catalog unreachable');
    }
    final seen = <String>{};
    final merged = <AnimeMeta>[];
    for (final list in lists) {
      for (final anime in list) {
        if (trackedIds.contains(anime.id)) continue;
        if (seen.add(anime.id)) merged.add(anime);
      }
    }
    return merged.take(6).toList(growable: false);
  }
}
