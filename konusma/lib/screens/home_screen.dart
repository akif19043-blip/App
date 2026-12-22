import 'package:material_ui/material_ui.dart';

import '../data/lessons.dart';
import '../services/app_services.dart';
import 'lesson_screen.dart';
import 'practice_screen.dart';

/// Sırayla dersler, en sonda serbest konuşma.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.services});

  final AppServices services;

  void _open(BuildContext context, Widget screen) =>
      Navigator.of(context)
          .push(MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final progress = services.progress;
    return Scaffold(
      appBar: AppBar(title: const Text('Konuşma Antrenmanı')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListenableBuilder(
              listenable: progress,
              builder: (context, _) {
                final done = lessons.where((l) => progress.isDone(l.id)).length;
                final next = lessons.indexWhere((l) => !progress.isDone(l.id));
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 0, 4, 12),
                      child: Text(
                        done == 0
                            ? 'Önce kelimeleri öğren, sonra sesli oku, '
                                  'en son kendi cümlelerinle anlat.'
                            : '${lessons.length} dersin $done tanesi bitti.',
                        style: theme.textTheme.bodyLarge,
                      ),
                    ),
                    for (final (i, lesson) in lessons.indexed)
                      Card(
                        color: i == next ? scheme.primaryContainer : null,
                        clipBehavior: Clip.antiAlias,
                        child: ListTile(
                          leading: CircleAvatar(
                            child: progress.isDone(lesson.id)
                                ? const Icon(
                                    Icons.check,
                                    semanticLabel: 'Bitti',
                                  )
                                : Text('${i + 1}'),
                          ),
                          title: Text(lesson.title),
                          subtitle: Text(lesson.goal),
                          trailing: i == next
                              ? const Icon(Icons.play_arrow)
                              : null,
                          onTap: () => _open(
                            context,
                            LessonScreen(lesson: lesson, services: services),
                          ),
                        ),
                      ),
                    const Divider(height: 32),
                    Card(
                      clipBehavior: Clip.antiAlias,
                      child: ListTile(
                        leading: const CircleAvatar(child: Icon(Icons.mic)),
                        title: const Text('Serbest konuşma'),
                        subtitle: const Text(
                          'Dersleri bitirince: rastgele bir konu, süre tut, anlat.',
                        ),
                        onTap: () =>
                            _open(context, PracticeScreen(services: services)),
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
