import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

/// Konuşmayı kaydeder. Ekran yalnızca bu arayüzü bilir; testlerde sahtesi
/// kullanılır.
abstract class SpeechRecorder {
  /// Mikrofon iznini yoklar, gerekirse kullanıcıya sorar.
  Future<bool> hasPermission();

  Future<void> start();

  /// Kaydı bitirir ve dosyanın yolunu döndürür (web'de blob adresi).
  Future<String?> stop();

  /// Kayıt uygulamanın isteği dışında durduğunda haber verir: telefon
  /// çalması, kulaklığın çıkması ya da kayıt hatası.
  Stream<void> get interruptions;

  Future<void> dispose();
}

class MicRecorder implements SpeechRecorder {
  final _recorder = AudioRecorder();
  String? _lastPath;

  @override
  Future<bool> hasPermission() => _recorder.hasPermission();

  @override
  Future<void> start() async {
    await _deleteLast();
    // Konuşma için tek kanal yeterli. AAC'yi desteklemeyen tarayıcılarda Opus.
    final encoder = await _recorder.isEncoderSupported(AudioEncoder.aacLc)
        ? AudioEncoder.aacLc
        : AudioEncoder.opus;
    await _recorder.start(
      RecordConfig(encoder: encoder, numChannels: 1, bitRate: 64000),
      path: kIsWeb ? '' : await _newPath(),
    );
  }

  @override
  Future<String?> stop() async => _lastPath = await _recorder.stop();

  @override
  Stream<void> get interruptions =>
      _recorder.onStateChanged().where((state) => state != RecordState.record);

  @override
  Future<void> dispose() => _recorder.dispose();

  /// Her kayıt yeni bir ad alır; oynatıcı aynı addaki eski kaydı çalmasın.
  Future<String> _newPath() async {
    final dir = await getTemporaryDirectory();
    final stamp = DateTime.now().millisecondsSinceEpoch;
    return '${dir.path}/konusma_$stamp.m4a';
  }

  /// Bu sürümde yalnızca son kayıt tutulur.
  Future<void> _deleteLast() async {
    final path = _lastPath;
    _lastPath = null;
    if (path == null || kIsWeb) return;
    final file = File(path);
    if (await file.exists()) await file.delete();
  }
}
