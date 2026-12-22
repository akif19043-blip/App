import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';

/// Kaydı dinletir. Testlerde sahtesi kullanılır.
abstract class SpeechPlayer {
  Future<void> load(String path);

  /// Kaldığı yerden, kayıt bittiyse baştan çalar.
  Future<void> play();

  Future<void> pause();

  Future<void> seek(Duration position);

  Stream<bool> get playing;

  Stream<Duration> get position;

  Future<void> dispose();
}

class DevicePlayer implements SpeechPlayer {
  DevicePlayer() {
    // Varsayılan davranış kayıt bitince dosyayı bırakır, tekrar çalınamaz.
    _player.setReleaseMode(ReleaseMode.stop);
  }

  final _player = AudioPlayer();

  @override
  Future<void> load(String path) =>
      _player.setSource(kIsWeb ? UrlSource(path) : DeviceFileSource(path));

  @override
  Future<void> play() => _player.resume();

  @override
  Future<void> pause() => _player.pause();

  @override
  Future<void> seek(Duration position) => _player.seek(position);

  @override
  Stream<bool> get playing =>
      _player.onPlayerStateChanged.map((s) => s == PlayerState.playing);

  @override
  Stream<Duration> get position => _player.onPositionChanged;

  @override
  Future<void> dispose() => _player.dispose();
}
