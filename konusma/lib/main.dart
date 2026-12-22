import 'package:material_ui/material_ui.dart';

import 'screens/practice_screen.dart';
import 'services/player.dart';
import 'services/recorder.dart';

void main() {
  runApp(const KonusmaApp());
}

class KonusmaApp extends StatelessWidget {
  const KonusmaApp({super.key});

  static ThemeData _theme(Brightness brightness) => ThemeData(
    colorScheme: ColorScheme.fromSeed(
      seedColor: const Color(0xFF00796B),
      brightness: brightness,
    ),
  );

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Konuşma Antrenmanı',
      theme: _theme(Brightness.light),
      darkTheme: _theme(Brightness.dark),
      home: const PracticeScreen(
        createRecorder: MicRecorder.new,
        createPlayer: DevicePlayer.new,
      ),
    );
  }
}
