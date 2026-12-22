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

  /// Süren ya da son biten kaydın dosyası; web'de null.
  String? _path;

  @override
  Future<bool> hasPermission() => _recorder.hasPermission();

  @override
  Future<void> start() async {
    await _deleteLast();
    // Konuşma için tek kanal yeterli. AAC'yi desteklemeyen tarayıcılarda Opus.
    final encoder = await _recorder.isEncoderSupported(AudioEncoder.aacLc)
        ? AudioEncoder.aacLc
        : AudioEncoder.opus;
    final path = kIsWeb ? null : await _newPath();
    _path = path;
    await _recorder.start(
      RecordConfig(encoder: encoder, numChannels: 1, bitRate: 64000),
      path: path ?? '',
    );
  }

  @override
  Future<String?> stop() => _recorder.stop();

  @override
  Stream<void> get interruptions =>
      _recorder.onStateChanged().where((state) => state != RecordState.record);

  @override
  Future<void> dispose() async {
    await _recorder.dispose();
    await _deleteLast();
  }

  /// Her kayıt yeni bir ad alır; oynatıcı aynı addaki eski kaydı çalmasın.
  Future<String> _newPath() async {
    final dir = await getTemporaryDirectory();
    final stamp = DateTime.now().millisecondsSinceEpoch;
    return '${dir.path}/konusma_$stamp.m4a';
  }

  /// Yalnızca son kayıt tutulur, ekran kapanınca o da silinir.
  Future<void> _deleteLast() async {
    final path = _path;
    _path = null;
    if (path == null) return;
    final file = File(path);
    if (await file.exists()) await file.delete();
  }
}
