import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/topics.dart';
import '../services/app_services.dart';
import '../widgets/record_panel.dart';

/// Serbest konuşma: konu ver → süre tut → kaydet → dinlet.
class PracticeScreen extends StatefulWidget {
  const PracticeScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends State<PracticeScreen> {
  final _random = Random();
  late Topic _topic = topics[_random.nextInt(topics.length)];
  Duration _target = const Duration(minutes: 1);
  bool _busy = false;

  void _nextTopic() {
    setState(() {
      final others = topics.where((t) => t != _topic).toList();
      _topic = others[_random.nextInt(others.length)];
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Serbest konuşma')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _TopicCard(topic: _topic, onNext: _busy ? null : _nextTopic),
                  const SizedBox(height: 24),
                  SegmentedButton<Duration>(
                    segments: [
                      for (final minutes in [1, 2, 3])
                        ButtonSegment(
                          value: Duration(minutes: minutes),
                          label: Text('$minutes dk'),
                        ),
                    ],
                    selected: {_target},
                    onSelectionChanged: _busy
                        ? null
                        : (value) => setState(() => _target = value.single),
                  ),
                  const SizedBox(height: 32),
                  RecordPanel(
                    services: widget.services,
                    limit: _target,
                    onBusyChanged: (busy) => setState(() => _busy = busy),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _TopicCard extends StatelessWidget {
  const _TopicCard({required this.topic, required this.onNext});

  final Topic topic;
  final VoidCallback? onNext;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(topic.title, style: text.headlineSmall),
            const SizedBox(height: 8),
            Text(topic.hint, style: text.bodyLarge),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: onNext,
                icon: const Icon(Icons.shuffle),
                label: const Text('Başka konu'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
