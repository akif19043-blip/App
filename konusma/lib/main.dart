import 'package:material_ui/material_ui.dart';

import 'screens/home_screen.dart';
import 'services/app_services.dart';
import 'services/player.dart';
import 'services/progress.dart';
import 'services/recorder.dart';
import 'services/speaker.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    KonusmaApp(
      services: AppServices(
        createRecorder: MicRecorder.new,
        createPlayer: DevicePlayer.new,
        speaker: DeviceSpeaker(),
        progress: await LessonProgress.load(),
      ),
    ),
  );
}

class KonusmaApp extends StatelessWidget {
  const KonusmaApp({super.key, required this.services});

  final AppServices services;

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
      home: HomeScreen(services: services),
    );
  }
}
