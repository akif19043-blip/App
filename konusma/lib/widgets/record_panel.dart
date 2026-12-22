import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../services/app_services.dart';
import '../services/player.dart';
import '../services/recorder.dart';
import 'playback_card.dart';

enum _Phase { ready, starting, recording, finishing }

/// Sayaç, kayıt düğmesi ve son kaydı dinleme.
///
/// ListView içine koyma: ekrandan kayınca silinir ve kayıt kaybolur.
class RecordPanel extends StatefulWidget {
  const RecordPanel({
    super.key,
    required this.services,
    required this.limit,
    this.countDown = true,
    this.onBusyChanged,
    this.onRecorded,
  });

  final AppServices services;

  /// Bu süre dolunca kayıt kendiliğinden biter.
  final Duration limit;

  /// Kalan süreyi mi, geçen süreyi mi göstersin.
  final bool countDown;

  final ValueChanged<bool>? onBusyChanged;
  final VoidCallback? onRecorded;

  @override
  State<RecordPanel> createState() => _RecordPanelState();
}

class _RecordPanelState extends State<RecordPanel> with WidgetsBindingObserver {
  late final SpeechRecorder _recorder = widget.services.createRecorder();
  late final SpeechPlayer _player = widget.services.createPlayer();
  late final StreamSubscription<void> _interruptions;

  _Phase _phase = _Phase.ready;
  DateTime? _startedAt;
  Timer? _ticker;
  Duration _elapsed = Duration.zero;

  /// Son kaydın süresi; henüz kayıt yoksa null.
  Duration? _takeLength;

  /// Kayıt düğmesinin altında gösterilen hata.
  String? _error;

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
    _player.dispose();
    _recorder.dispose();
    super.dispose();
  }

  /// Android arka plandaki uygulamanın mikrofonunu susturur. Sessizlik
  /// kaydetmektense o ana kadarki kaydı bitir. Tarayıcıda sekme değiştirmek
  /// kaydı bozmaz.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused && !kIsWeb) _finish();
  }

  Future<void> _start() async {
    if (_phase != _Phase.ready) return;
    setState(() {
      _phase = _Phase.starting;
      _error = null;
    });
    widget.onBusyChanged?.call(true);
    try {
      if (!await _recorder.hasPermission()) {
        _backToReady(
          'Kayıt için mikrofon izni gerekiyor. '
          'İzni telefonun ayarlarından açabilirsin.',
        );
        return;
      }
      if (!mounted) return;
      // Örnek okuma ya da eski kayıt mikrofona karışmasın.
      await widget.services.speaker.stop();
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
    if (_elapsed >= widget.limit) _finish();
  }

  Future<void> _finish() async {
    if (_phase != _Phase.recording) return;
    _ticker?.cancel();
    final length = clock.now().difference(_startedAt!);
    setState(() => _phase = _Phase.finishing);
    try {
      final path = await _recorder.stop();
      if (path == null) throw StateError('kayıt dosyası yok');
      if (!mounted) return;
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
    widget.onBusyChanged?.call(false);
    widget.onRecorded?.call();
    WidgetsBinding.instance.addPostFrameCallback((_) => _showPlayback());
  }

  /// Küçük ekranda dinleme kartı aşağıda kalmasın.
  void _showPlayback() {
    if (!mounted) return;
    Scrollable.ensureVisible(
      context,
      duration: const Duration(milliseconds: 300),
      alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
    );
  }

  void _backToReady(String message) {
    if (!mounted) return;
    setState(() {
      _phase = _Phase.ready;
      _error = message;
    });
    widget.onBusyChanged?.call(false);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final recording = _phase == _Phase.recording;
    final takeLength = _takeLength;
    final error = _error;
    return Column(
      children: [
        _Timer(
          limit: widget.limit,
          elapsed: recording ? _elapsed : Duration.zero,
          countDown: widget.countDown,
        ),
        const SizedBox(height: 24),
        if (recording)
          FilledButton.icon(
            style: FilledButton.styleFrom(
              backgroundColor: scheme.error,
              foregroundColor: scheme.onError,
              minimumSize: const Size(200, 56),
            ),
            onPressed: _finish,
            icon: const Icon(Icons.stop),
            label: const Text('Bitir'),
          )
        else
          FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size(200, 56)),
            onPressed: _phase == _Phase.ready ? _start : null,
            icon: const Icon(Icons.mic),
            label: Text(takeLength == null ? 'Kaydı başlat' : 'Yeniden kaydet'),
          ),
        if (error != null) ...[
          const SizedBox(height: 16),
          Text(
            error,
            textAlign: TextAlign.center,
            style: TextStyle(color: scheme.error),
          ),
        ],
        if (takeLength != null) ...[
          const SizedBox(height: 24),
          PlaybackCard(
            player: _player,
            length: takeLength,
            onPlay: widget.services.speaker.stop,
          ),
        ],
      ],
    );
  }
}

class _Timer extends StatelessWidget {
  const _Timer({
    required this.limit,
    required this.elapsed,
    required this.countDown,
  });

  final Duration limit;
  final Duration elapsed;
  final bool countDown;

  @override
  Widget build(BuildContext context) {
    // Yukarı yuvarla: 60 saniyelik kayıt 1:00'dan başlasın, 0:00'da bitsin.
    final left = max(0, ((limit - elapsed).inMilliseconds / 1000).ceil());
    return Column(
      children: [
        Text(
          formatDuration(countDown ? Duration(seconds: left) : elapsed),
          key: const Key('timer'),
          style: Theme.of(context).textTheme.displayMedium
              ?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
        ),
        if (countDown) ...[
          const SizedBox(height: 12),
          LinearProgressIndicator(
            value: (elapsed.inMilliseconds / limit.inMilliseconds).clamp(0, 1),
          ),
        ],
      ],
    );
  }
}
