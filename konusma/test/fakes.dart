import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:konusma_antrenmani/services/player.dart';
import 'package:konusma_antrenmani/services/recorder.dart';
import 'package:konusma_antrenmani/services/speaker.dart';

class FakeRecorder implements SpeechRecorder {
  bool permission = true;
  bool failOnStart = false;
  String? path = 'kayit.m4a';
  int starts = 0;
  int stops = 0;
  final interrupted = StreamController<void>.broadcast();

  @override
  Future<bool> hasPermission() async => permission;

  @override
  Future<void> start() async {
    if (failOnStart) throw Exception('mikrofon meşgul');
    starts++;
  }

  @override
  Future<String?> stop() async {
    stops++;
    // Gerçek kaydedici de stop() sırasında "durdu" bildirir.
    interrupted.add(null);
    return path;
  }

  @override
  Stream<void> get interruptions => interrupted.stream;

  @override
  Future<void> dispose() async {}
}

class FakePlayer implements SpeechPlayer {
  final loaded = <String>[];
  final _playing = StreamController<bool>.broadcast();
  final _position = StreamController<Duration>.broadcast();

  @override
  Future<void> load(String path) async => loaded.add(path);

  @override
  Future<void> play() async => _playing.add(true);

  @override
  Future<void> pause() async => _playing.add(false);

  @override
  Future<void> seek(Duration position) async => _position.add(position);

  @override
  Stream<bool> get playing => _playing.stream;

  @override
  Stream<Duration> get position => _position.stream;

  @override
  Future<void> dispose() async {}
}

class FakeSpeaker implements Speaker {
  bool hasVoice = true;
  final said = <String>[];

  @override
  final ValueNotifier<String?> speaking = ValueNotifier<String?>(null);

  @override
  Future<bool> speak(String text) async {
    if (!hasVoice) return false;
    said.add(text);
    speaking.value = text;
    return true;
  }

  @override
  Future<void> stop() async => speaking.value = null;
}
