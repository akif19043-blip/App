import 'player.dart';
import 'progress.dart';
import 'recorder.dart';
import 'speaker.dart';

/// Ekranların cihazla konuştuğu her şey; testler sahtelerini verir.
class AppServices {
  const AppServices({
    required this.createRecorder,
    required this.createPlayer,
    required this.speaker,
    required this.progress,
  });

  final SpeechRecorder Function() createRecorder;
  final SpeechPlayer Function() createPlayer;
  final Speaker speaker;
  final LessonProgress progress;
}
