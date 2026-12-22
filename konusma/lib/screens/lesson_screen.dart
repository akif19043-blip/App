import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/lessons.dart';
import '../services/app_services.dart';
import '../widgets/listen_button.dart';
import '../widgets/record_panel.dart';

/// Bir dersi adım adım yürütür:
/// kelimeler → mini test → sesli okuma → kalıplar → kendi cümlelerin.
class LessonScreen extends StatefulWidget {
  const LessonScreen({super.key, required this.lesson, required this.services});

  final Lesson lesson;
  final AppServices services;

  @override
  State<LessonScreen> createState() => _LessonScreenState();
}

class _LessonScreenState extends State<LessonScreen> {
  static const _titles = [
    'Kelimeleri öğren',
    'Hatırlıyor musun?',
    'Sesli oku',
    'Cümleyi tamamla',
    'Şimdi sen anlat',
  ];

  int _step = 0;

  @override
  void dispose() {
    widget.services.speaker.stop();
    super.dispose();
  }

  void _next() {
    widget.services.speaker.stop();
    setState(() => _step++);
    if (_step == _titles.length) {
      widget.services.progress.markDone(widget.lesson.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final lesson = widget.lesson;
    final services = widget.services;
    final finished = _step == _titles.length;
    return Scaffold(
      appBar: AppBar(
        title: Text(lesson.title),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(4),
          child: LinearProgressIndicator(value: _step / _titles.length),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: finished
                ? _Finished(lesson: lesson)
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                        child: Text(
                          '${_step + 1}/${_titles.length}  ${_titles[_step]}',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ),
                      Expanded(
                        child: switch (_step) {
                          0 => _WordsStep(lesson, services, _next),
                          1 => _QuizStep(lesson, _next),
                          2 => _ReadStep(lesson, services, _next),
                          3 => _StartersStep(lesson, services, _next),
                          _ => _TellStep(lesson, services, _next),
                        },
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

/// Kayan içerik ve altta sabit bir devam düğmesi.
class _StepLayout extends StatelessWidget {
  const _StepLayout({
    required this.children,
    required this.button,
    required this.onPressed,
    this.hint,
  });

  final List<Widget> children;
  final String button;
  final VoidCallback? onPressed;

  /// Düğme kapalıyken ne yapılması gerektiği.
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final hint = this.hint;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (onPressed == null && hint != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(hint, textAlign: TextAlign.center),
                ),
              FilledButton.tonal(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(52),
                ),
                onPressed: onPressed,
                child: Text(button),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _WordsStep extends StatefulWidget {
  const _WordsStep(this.lesson, this.services, this.onDone);

  final Lesson lesson;
  final AppServices services;
  final VoidCallback onDone;

  @override
  State<_WordsStep> createState() => _WordsStepState();
}

class _WordsStepState extends State<_WordsStep> {
  int _index = 0;

  void _next() {
    widget.services.speaker.stop();
    setState(() => _index++);
  }

  @override
  Widget build(BuildContext context) {
    final words = widget.lesson.words;
    final word = words[_index];
    final last = _index == words.length - 1;
    final text = Theme.of(context).textTheme;
    return _StepLayout(
      button: last ? 'Teste geç' : 'Sonraki kelime',
      onPressed: last ? widget.onDone : _next,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                Text('Kelime ${_index + 1}/${words.length}'),
                const SizedBox(height: 16),
                Text(
                  word.word,
                  style: text.headlineLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 12),
                Text(
                  word.meaning,
                  style: text.bodyLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                Text(
                  '“${word.example}”',
                  style: text.bodyLarge?.copyWith(fontStyle: FontStyle.italic),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                ListenButton(
                  key: ValueKey(word.word),
                  speaker: widget.services.speaker,
                  text: '${word.word}. ${word.example}',
                  label: 'Dinle',
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        const Text(
          'Kelimeyi ve cümleyi iki kez yüksek sesle tekrar et.',
          textAlign: TextAlign.center,
        ),
      ],
    );
  }
}

/// Anlamı gösterir, kelimeyi sorar. Yanlış yapılan kelime sonda yine sorulur.
class _QuizStep extends StatefulWidget {
  const _QuizStep(this.lesson, this.onDone);

  final Lesson lesson;
  final VoidCallback onDone;

  @override
  State<_QuizStep> createState() => _QuizStepState();
}

class _QuizStepState extends State<_QuizStep> {
  final _random = Random();
  late final List<Word> _queue = [...widget.lesson.words]..shuffle(_random);
  late List<Word> _options = _newOptions();
  final _wrong = <Word>{};
  bool _solved = false;

  Word get _asked => _queue.first;

  List<Word> _newOptions() {
    final others = widget.lesson.words.where((w) => w != _asked).toList()
      ..shuffle(_random);
    return [_asked, ...others.take(2)]..shuffle(_random);
  }

  void _choose(Word word) {
    setState(() {
      if (word == _asked) {
        _solved = true;
      } else {
        _wrong.add(word);
      }
    });
  }

  void _next() {
    final again = _wrong.isNotEmpty;
    if (_queue.length == 1 && !again) {
      widget.onDone();
      return;
    }
    setState(() {
      final asked = _queue.removeAt(0);
      if (again) _queue.add(asked);
      _wrong.clear();
      _solved = false;
      _options = _newOptions();
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    return _StepLayout(
      button: 'Devam',
      onPressed: _solved ? _next : null,
      hint: _wrong.isEmpty ? 'Doğru kelimeyi seç.' : 'Olmadı, bir daha dene.',
      children: [
        const Text('Hangi kelimenin anlamı bu?'),
        const SizedBox(height: 8),
        Text(
          _asked.meaning,
          key: const Key('question'),
          style: text.headlineSmall,
        ),
        const SizedBox(height: 24),
        for (final word in _options)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(56),
                disabledForegroundColor: _solved && word == _asked
                    ? scheme.onPrimaryContainer
                    : null,
                disabledBackgroundColor: _solved && word == _asked
                    ? scheme.primaryContainer
                    : null,
              ),
              onPressed: _solved || _wrong.contains(word)
                  ? null
                  : () => _choose(word),
              icon: _solved && word == _asked
                  ? const Icon(Icons.check)
                  : _wrong.contains(word)
                  ? const Icon(Icons.close)
                  : null,
              label: Text(word.word),
            ),
          ),
        if (_solved) ...[
          const SizedBox(height: 8),
          Text('“${_asked.example}”', style: text.bodyLarge),
        ],
      ],
    );
  }
}

class _ReadStep extends StatefulWidget {
  const _ReadStep(this.lesson, this.services, this.onDone);

  final Lesson lesson;
  final AppServices services;
  final VoidCallback onDone;

  @override
  State<_ReadStep> createState() => _ReadStepState();
}

class _ReadStepState extends State<_ReadStep> {
  bool _busy = false;
  bool _recorded = false;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.titleLarge
        ?.copyWith(height: 1.6, fontWeight: FontWeight.w400);
    final parts = widget.lesson.text.split('*');
    return _StepLayout(
      button: 'Devam',
      onPressed: _recorded && !_busy ? widget.onDone : null,
      hint: _busy ? null : 'Devam etmek için metni sesli okuyup kaydet.',
      children: [
        const Text('Virgülde kısa, noktada uzun dur. Acele etme.'),
        const SizedBox(height: 16),
        Text.rich(
          TextSpan(
            style: style,
            children: [
              // Yıldızların arası (tek sıradakiler) dersin kelimeleri.
              for (final (i, part) in parts.indexed)
                TextSpan(
                  text: part,
                  style: i.isOdd
                      ? TextStyle(
                          fontWeight: FontWeight.w700,
                          color: Theme.of(context).colorScheme.primary,
                        )
                      : null,
                ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        ListenButton(
          speaker: widget.services.speaker,
          text: widget.lesson.plainText,
          label: 'Önce örneği dinle',
          enabled: !_busy,
        ),
        const SizedBox(height: 24),
        RecordPanel(
          services: widget.services,
          limit: const Duration(minutes: 3),
          countDown: false,
          onBusyChanged: (busy) => setState(() => _busy = busy),
          onRecorded: () => setState(() => _recorded = true),
        ),
      ],
    );
  }
}

class _StartersStep extends StatefulWidget {
  const _StartersStep(this.lesson, this.services, this.onDone);

  final Lesson lesson;
  final AppServices services;
  final VoidCallback onDone;

  @override
  State<_StartersStep> createState() => _StartersStepState();
}

class _StartersStepState extends State<_StartersStep> {
  bool _busy = false;
  bool _recorded = false;

  @override
  Widget build(BuildContext context) {
    return _StepLayout(
      button: 'Devam',
      onPressed: _recorded && !_busy ? widget.onDone : null,
      hint: _busy ? null : 'Devam etmek için üç cümleyi söyleyip kaydet.',
      children: [
        const Text('Boşlukları kendine göre doldur, üçünü de sesli söyle.'),
        const SizedBox(height: 16),
        for (final starter in widget.lesson.starters)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                starter,
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
          ),
        const SizedBox(height: 24),
        RecordPanel(
          services: widget.services,
          limit: const Duration(minutes: 2),
          countDown: false,
          onBusyChanged: (busy) => setState(() => _busy = busy),
          onRecorded: () => setState(() => _recorded = true),
        ),
      ],
    );
  }
}

class _TellStep extends StatefulWidget {
  const _TellStep(this.lesson, this.services, this.onDone);

  final Lesson lesson;
  final AppServices services;
  final VoidCallback onDone;

  @override
  State<_TellStep> createState() => _TellStepState();
}

class _TellStepState extends State<_TellStep> {
  bool _busy = false;
  bool _recorded = false;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return _StepLayout(
      button: 'Dersi bitir',
      onPressed: _recorded && !_busy ? widget.onDone : null,
      hint: _busy ? null : 'Dersi bitirmek için anlatıp kaydet.',
      children: [
        const Text('Bu sırayla git, takılırsan kelimelere bak.'),
        const SizedBox(height: 16),
        for (final (i, point) in widget.lesson.outline.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text('${i + 1}. $point', style: text.titleLarge),
          ),
        const SizedBox(height: 8),
        _WordChips(widget.lesson),
        const SizedBox(height: 24),
        RecordPanel(
          services: widget.services,
          limit: const Duration(minutes: 1),
          onBusyChanged: (busy) => setState(() => _busy = busy),
          onRecorded: () => setState(() => _recorded = true),
        ),
      ],
    );
  }
}

class _WordChips extends StatelessWidget {
  const _WordChips(this.lesson);

  final Lesson lesson;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 8,
    runSpacing: 4,
    children: [for (final w in lesson.words) Chip(label: Text(w.word))],
  );
}

class _Finished extends StatelessWidget {
  const _Finished({required this.lesson});

  final Lesson lesson;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return _StepLayout(
      button: 'Derslere dön',
      onPressed: () => Navigator.of(context).pop(),
      children: [
        const SizedBox(height: 32),
        Icon(
          Icons.check_circle,
          size: 72,
          color: Theme.of(context).colorScheme.primary,
        ),
        const SizedBox(height: 16),
        Text(
          'Ders bitti',
          style: text.headlineMedium,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        const Text('Bugün çalıştığın kelimeler:'),
        const SizedBox(height: 8),
        _WordChips(lesson),
        const SizedBox(height: 16),
        const Text('Birini bugün bir konuşmanda kullanmayı dene.'),
      ],
    );
  }
}
