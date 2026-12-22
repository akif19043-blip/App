import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../data/topics.dart';
import '../services/player.dart';
import '../services/recorder.dart';
import '../widgets/playback_card.dart';

enum _Phase { ready, starting, recording, finishing }

/// Konu ver → süre tut → kaydet → dinlet.
class PracticeScreen extends StatefulWidget {
  const PracticeScreen({
    super.key,
    required this.createRecorder,
    required this.createPlayer,
  });

  final SpeechRecorder Function() createRecorder;
  final SpeechPlayer Function() createPlayer;

  @override
  State<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends State<PracticeScreen>
    with WidgetsBindingObserver {
  late final SpeechRecorder _recorder = widget.createRecorder();
  late final SpeechPlayer _player = widget.createPlayer();
  late final StreamSubscription<void> _interruptions;
  final _random = Random();

  late Topic _topic = topics[_random.nextInt(topics.length)];
  Duration _target = const Duration(minutes: 1);
  _Phase _phase = _Phase.ready;

  DateTime? _startedAt;
  Timer? _ticker;
  Duration _elapsed = Duration.zero;

  /// Son kaydın süresi; henüz kayıt yoksa null.
  Duration? _takeLength;

  /// Kayıt düğmesinin altında gösterilen hata.
  String? _error;

  bool get _busy => _phase != _Phase.ready;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _interruptions = _recorder.interruptions.listen((_) => _finish());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ticker?.cancel();
    _interruptions.cancel();
    _recorder.dispose();
    _player.dispose();
    super.dispose();
  }

  /// Android arka plandaki uygulamanın mikrofonunu susturur. Sessizlik
  /// kaydetmektense o ana kadarki kaydı bitir. Tarayıcıda sekme değiştirmek
  /// kaydı bozmaz.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused && !kIsWeb) _finish();
  }

  void _nextTopic() {
    setState(() {
      final others = topics.where((t) => t != _topic).toList();
      _topic = others[_random.nextInt(others.length)];
    });
  }

  Future<void> _start() async {
    if (_phase != _Phase.ready) return;
    setState(() {
      _phase = _Phase.starting;
      _error = null;
    });
    try {
      if (!await _recorder.hasPermission()) {
        _backToReady(
          'Kayıt için mikrofon izni gerekiyor. '
          'İzni telefonun ayarlarından açabilirsin.',
        );
        return;
      }
      await _player.pause();
      if (!mounted) return;
      setState(() => _takeLength = null);
      await _recorder.start();
    } catch (error) {
      debugPrint('Kayıt başlatılamadı: $error');
      _backToReady('Kayıt başlatılamadı. Tekrar dene.');
      return;
    }
    if (!mounted) return;
    setState(() {
      _phase = _Phase.recording;
      _startedAt = clock.now();
      _elapsed = Duration.zero;
    });
    _ticker = Timer.periodic(const Duration(milliseconds: 200), (_) => _tick());
  }

  void _tick() {
    setState(() => _elapsed = clock.now().difference(_startedAt!));
    if (_elapsed >= _target) _finish();
  }

  Future<void> _finish() async {
    if (_phase != _Phase.recording) return;
    _ticker?.cancel();
    final length = clock.now().difference(_startedAt!);
    setState(() => _phase = _Phase.finishing);
    try {
      final path = await _recorder.stop();
      if (path == null) throw StateError('kayıt dosyası yok');
      await _player.load(path);
    } catch (error) {
      debugPrint('Kayıt tamamlanamadı: $error');
      _backToReady('Kayıt kaydedilemedi. Tekrar dene.');
      return;
    }
    if (!mounted) return;
    setState(() {
      _phase = _Phase.ready;
      _takeLength = length;
    });
  }

  void _backToReady(String message) {
    if (!mounted) return;
    setState(() {
      _phase = _Phase.ready;
      _error = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    final takeLength = _takeLength;
    final error = _error;
    return Scaffold(
      appBar: AppBar(title: const Text('Konuşma Antrenmanı')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                _TopicCard(topic: _topic, onNext: _busy ? null : _nextTopic),
                const SizedBox(height: 24),
                SegmentedButton<Duration>(
                  segments: const [
                    ButtonSegment(
                      value: Duration(minutes: 1),
                      label: Text('1 dk'),
                    ),
                    ButtonSegment(
                      value: Duration(minutes: 2),
                      label: Text('2 dk'),
                    ),
                    ButtonSegment(
                      value: Duration(minutes: 3),
                      label: Text('3 dk'),
                    ),
                  ],
                  selected: {_target},
                  onSelectionChanged: _busy
                      ? null
                      : (value) => setState(() => _target = value.single),
                ),
                const SizedBox(height: 32),
                _Countdown(
                  target: _target,
                  elapsed: _phase == _Phase.recording
                      ? _elapsed
                      : Duration.zero,
                ),
                const SizedBox(height: 32),
                Center(child: _recordButton(context)),
                if (error != null) ...[
                  const SizedBox(height: 16),
                  Text(
                    error,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ],
                if (takeLength != null) ...[
                  const SizedBox(height: 32),
                  PlaybackCard(player: _player, length: takeLength),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _recordButton(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    if (_phase == _Phase.recording) {
      return FilledButton.icon(
        style: FilledButton.styleFrom(
          backgroundColor: scheme.error,
          foregroundColor: scheme.onError,
          minimumSize: const Size(200, 56),
        ),
        onPressed: _finish,
        icon: const Icon(Icons.stop),
        label: const Text('Bitir'),
      );
    }
    return FilledButton.icon(
      style: FilledButton.styleFrom(minimumSize: const Size(200, 56)),
      onPressed: _busy ? null : _start,
      icon: const Icon(Icons.mic),
      label: Text(_takeLength == null ? 'Kaydı başlat' : 'Yeniden kaydet'),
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

class _Countdown extends StatelessWidget {
  const _Countdown({required this.target, required this.elapsed});

  final Duration target;
  final Duration elapsed;

  @override
  Widget build(BuildContext context) {
    final left = target - elapsed;
    // Yukarı yuvarla: 60 saniyelik kayıt 1:00'dan başlasın, 0:00'da bitsin.
    final seconds = max(0, (left.inMilliseconds / 1000).ceil());
    return Column(
      children: [
        Text(
          formatDuration(Duration(seconds: seconds)),
          key: const Key('countdown'),
          style: Theme.of(context).textTheme.displayLarge
              ?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
        ),
        const SizedBox(height: 16),
        LinearProgressIndicator(
          value: (elapsed.inMilliseconds / target.inMilliseconds).clamp(0, 1),
        ),
      ],
    );
  }
}
