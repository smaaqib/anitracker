// Shared widgets — poster image, chips, steppers, dialogs.

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import 'library_logic.dart';
import 'models.dart';

class PosterImage extends StatelessWidget {
  const PosterImage({
    super.key,
    required this.url,
    required this.title,
    this.width = 120,
    this.height = 180,
    this.borderRadius = 10,
  });

  final String? url;
  final String title;
  final double width;
  final double height;
  final double borderRadius;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(borderRadius),
      ),
      child: Icon(Icons.movie_creation_outlined,
          size: 40, color: Theme.of(context).colorScheme.onSurfaceVariant),
    );
    return Semantics(
      label: 'Poster for $title',
      image: true,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius),
        child: SizedBox(
          width: width,
          height: height,
          child: (url == null || url!.isEmpty)
              ? placeholder
              : CachedNetworkImage(
                  imageUrl: url!,
                  width: width,
                  height: height,
                  fit: BoxFit.cover,
                  placeholder: (_, __) => placeholder,
                  errorWidget: (_, __, ___) => placeholder,
                ),
        ),
      ),
    );
  }
}

Color _statusColor(TrackingStatus status) => switch (status) {
      TrackingStatus.watching => const Color(0xFF2E7D4F),
      TrackingStatus.planned => const Color(0xFF3C5A92),
      TrackingStatus.completed => const Color(0xFFA97A12),
      TrackingStatus.onHold => const Color(0xFFA56A24),
      TrackingStatus.dropped => const Color(0xFF8F4645),
    };

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.status});

  final TrackingStatus status;

  @override
  Widget build(BuildContext context) {
    final color = _statusColor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: color.withOpacity(0.22), borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(width: 7, height: 7, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
          const SizedBox(width: 6),
          Text(
            statusLabel(status),
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color),
          ),
        ],
      ),
    );
  }
}

class MetaChip extends StatelessWidget {
  const MetaChip({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest.withOpacity(0.6),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(label,
          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
    );
  }
}

class EpisodeStepper extends StatefulWidget {
  const EpisodeStepper({
    super.key,
    required this.value,
    required this.onChanged,
    required this.decreaseLabel,
    required this.increaseLabel,
  });

  final int value;
  final ValueChanged<int> onChanged;
  final String decreaseLabel;
  final String increaseLabel;

  @override
  State<EpisodeStepper> createState() => _EpisodeStepperState();
}

/// Minus/plus stepper with a directly editable number field in the middle,
/// so jumping to e.g. 45 never means tapping + 45 times.
class _EpisodeStepperState extends State<EpisodeStepper> {
  late final TextEditingController _controller =
      TextEditingController(text: '${widget.value}');
  final FocusNode _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(_onFocusChanged);
  }

  @override
  void dispose() {
    _focus.removeListener(_onFocusChanged);
    _focus.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(EpisodeStepper oldWidget) {
    super.didUpdateWidget(oldWidget);
    // External changes (e.g. stepper taps) overwrite the field only while it
    // is not being edited, so typing is never interrupted.
    if (!_focus.hasFocus && _controller.text != '${widget.value}') {
      _controller.text = '${widget.value}';
    }
  }

  void _onFocusChanged() {
    if (!_focus.hasFocus) _commit();
  }

  /// Parse the field, clamp, apply, and normalize the displayed text.
  /// Unparseable input reverts to the last saved value — never crashes.
  void _commit() {
    final parsed = int.tryParse(_controller.text.trim());
    if (parsed == null) {
      _controller.text = '${widget.value}';
      return;
    }
    final clamped = parsed.clamp(0, 1000000);
    if (clamped != widget.value) widget.onChanged(clamped);
    if (_controller.text != '$clamped') _controller.text = '$clamped';
  }

  int get _current => int.tryParse(_controller.text.trim()) ?? widget.value;

  @override
  Widget build(BuildContext context) {
    final outline = Theme.of(context).colorScheme.outline;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton.outlined(
          onPressed: widget.value > 0 || _current > 0
              ? () {
                  final base = _current;
                  widget.onChanged((base - 1).clamp(0, 1000000));
                }
              : null,
          icon: const Icon(Icons.remove, size: 18),
          tooltip: widget.decreaseLabel,
        ),
        SizedBox(
          width: 64,
          child: TextField(
            controller: _controller,
            focusNode: _focus,
            textAlign: TextAlign.center,
            keyboardType: const TextInputType.numberWithOptions(signed: false),
            textInputAction: TextInputAction.done,
            decoration: InputDecoration(
              isDense: true,
              filled: true,
              fillColor: Theme.of(context).colorScheme.surfaceContainerHighest,
              contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: outline),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: outline),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: Theme.of(context).colorScheme.primary, width: 1.6),
              ),
            ),
            style: const TextStyle(fontWeight: FontWeight.w700),
            onSubmitted: (_) {
              _commit();
              _focus.unfocus();
            },
            onEditingComplete: _commit,
          ),
        ),
        IconButton.outlined(
          onPressed: () => widget.onChanged((_current + 1).clamp(0, 1000000)),
          icon: const Icon(Icons.add, size: 18),
          tooltip: widget.increaseLabel,
        ),
      ],
    );
  }
}

class RatingRow extends StatelessWidget {
  const RatingRow({super.key, required this.rating, required this.onRate});

  final int? rating;
  final ValueChanged<int?> onRate;

  @override
  Widget build(BuildContext context) {
    // Two-line layout: stars expand to fill the width so the row always fits
    // inside its card on any screen size.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Text('Your rating',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
            const Spacer(),
            Text(
              rating != null ? '$rating/10' : 'Not rated',
              style: TextStyle(
                  fontSize: 11, fontWeight: FontWeight.w600,
                  color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ],
        ),
        Row(
          children: [
            for (var n = 1; n <= 10; n++)
              Expanded(
                child: IconButton(
                  onPressed: () => onRate(rating == n ? null : n),
                  iconSize: 21,
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(minHeight: 42, minWidth: 0),
                  icon: Icon(
                    rating != null && n <= rating! ? Icons.star_rounded : Icons.star_border_rounded,
                    color: rating != null && n <= rating! ? const Color(0xFFD9A43B) : null,
                    semanticLabel: 'Rate $n out of 10',
                  ),
                  tooltip: 'Rate $n out of 10',
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class ProgressLine extends StatelessWidget {
  const ProgressLine({super.key, required this.fraction});

  final double fraction;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: LinearProgressIndicator(
        value: fraction.clamp(0.0, 1.0),
        minHeight: 6,
      ),
    );
  }
}

class EmptyBox extends StatelessWidget {
  const EmptyBox({
    super.key,
    required this.title,
    required this.body,
    this.action,
  });

  final String title;
  final String body;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(title,
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
                textAlign: TextAlign.center),
            const SizedBox(height: 8),
            Text(body,
                style: TextStyle(
                    fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant),
                textAlign: TextAlign.center),
            if (action != null) ...[
              const SizedBox(height: 14),
              action!,
            ],
          ],
        ),
      ),
    );
  }
}

class SectionHeader extends StatelessWidget {
  const SectionHeader({super.key, required this.title, this.action});

  final String title;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
      child: Row(
        children: [
          Expanded(
            child: Text(title,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          ),
          if (action != null) action!,
        ],
      ),
    );
  }
}

class PanelCard extends StatelessWidget {
  const PanelCard({super.key, required this.child, this.padding = const EdgeInsets.all(16)});

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 1,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(padding: padding, child: child),
    );
  }
}

Future<bool> showConfirmDialog(
  BuildContext context, {
  required String title,
  required String body,
  String confirmLabel = 'Confirm',
  bool danger = false,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
        FilledButton(
          style: danger
              ? FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error)
              : null,
          onPressed: () => Navigator.of(dialogContext).pop(true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result ?? false;
}
