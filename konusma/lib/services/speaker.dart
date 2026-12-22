import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

/// Kelimeleri ve metinleri Türkçe seslendirir. Testlerde sahtesi kullanılır.
abstract class Speaker {
  /// O anda okunan metin; okuma yoksa null.
  ValueListenable<String?> get speaking;

  /// Okumaya başlar. Cihazda Türkçe ses yoksa false döner.
  Future<bool> speak(String text);

  Future<void> stop();
}

class DeviceSpeaker implements Speaker {
  DeviceSpeaker() {
    _tts
      ..setCompletionHandler(_ended)
      ..setCancelHandler(_ended)
      ..setErrorHandler((message) {
        debugPrint('Seslendirme hatası: $message');
        _ended();
      });
  }

  static const _language = 'tr-TR';

  final _tts = FlutterTts();
  final _speaking = ValueNotifier<String?>(null);

  void _ended() => _speaking.value = null;

  @override
  ValueListenable<String?> get speaking => _speaking;

  @override
  Future<bool> speak(String text) async {
    await stop();
    if (await _tts.isLanguageAvailable(_language) != true) return false;
    await _tts.setLanguage(_language);
    // Normalden biraz yavaş. Telefonda normal hız 0.5, tarayıcıda 1.
    await _tts.setSpeechRate(kIsWeb ? 0.85 : 0.43);
    _speaking.value = text;
    await _tts.speak(text);
    return true;
  }

  @override
  Future<void> stop() async {
    if (_speaking.value == null) return;
    await _tts.stop();
    _ended();
  }
}
