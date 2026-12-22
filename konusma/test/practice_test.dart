import 'package:flutter_test/flutter_test.dart';
import 'package:konusma_antrenmani/data/topics.dart';
import 'package:konusma_antrenmani/screens/practice_screen.dart';
import 'package:konusma_antrenmani/services/app_services.dart';
import 'package:konusma_antrenmani/services/progress.dart';
import 'package:konusma_antrenmani/widgets/playback_card.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';

void main() {
  late FakeRecorder recorder;
  late FakePlayer player;

  late AppServices services;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    recorder = FakeRecorder();
    player = FakePlayer();
    services = AppServices(
      createRecorder: () => recorder,
      createPlayer: () => player,
      speaker: FakeSpeaker(),
      progress: await LessonProgress.load(),
    );
  });

  Future<void> open(WidgetTester tester) async {
    // Küçük bir telefon.
    tester.view
      ..physicalSize = const Size(360, 720)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(home: PracticeScreen(services: services)),
    );
  }

  Future<void> startRecording(WidgetTester tester) async {
    await tester.tap(find.text('Kaydı başlat'));
    await tester.pump();
    await tester.pump();
    expect(find.text('Bitir'), findsOneWidget);
  }

  String countdown(WidgetTester tester) =>
      tester.widget<Text>(find.byKey(const Key('timer'))).data!;

  String topic() =>
      topics.singleWhere((t) => find.text(t.title).evaluate().isNotEmpty).title;

  testWidgets('kaydeder, geri sayar, bitirince dinletir', (tester) async {
    await open(tester);
    expect(countdown(tester), '1:00');
    expect(find.byType(PlaybackCard), findsNothing);

    await startRecording(tester);
    await tester.pump(const Duration(seconds: 12));
    expect(countdown(tester), '0:48');

    await tester.tap(find.text('Bitir'));
    await tester.pumpAndSettle();
    expect(recorder.stops, 1);
    expect(player.loaded, ['kayit.m4a']);
    expect(find.text('0:00 / 0:12'), findsOneWidget);

    await tester.tap(find.byTooltip('Dinle'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Duraklat'), findsOneWidget);
  });

  testWidgets('süre dolunca kendiliğinden durur', (tester) async {
    await open(tester);
    await tester.tap(find.text('2 dk'));
    await tester.pumpAndSettle();
    expect(countdown(tester), '2:00');

    await startRecording(tester);
    await tester.pump(const Duration(seconds: 119));
    expect(recorder.stops, 0);
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(recorder.stops, 1);
    expect(find.text('0:00 / 2:00'), findsOneWidget);
  });

  testWidgets('kesinti ya da arka plan kaydı bitirir ve saklar', (
    tester,
  ) async {
    await open(tester);
    await startRecording(tester);
    await tester.pump(const Duration(seconds: 5));
    recorder.interrupted.add(null);
    await tester.pumpAndSettle();
    expect(recorder.stops, 1);
    expect(find.text('0:00 / 0:05'), findsOneWidget);

    await tester.tap(find.text('Yeniden kaydet'));
    await tester.pump();
    await tester.pump();
    expect(find.byType(PlaybackCard), findsNothing);
    await tester.pump(const Duration(seconds: 7));
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pump();
    for (final state in [
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pumpAndSettle();
    expect(recorder.stops, 2);
    expect(find.text('0:00 / 0:07'), findsOneWidget);
  });

  testWidgets('izin yoksa kayda başlamaz, nedenini söyler', (tester) async {
    recorder.permission = false;
    await open(tester);
    await tester.tap(find.text('Kaydı başlat'));
    await tester.pumpAndSettle();
    expect(recorder.starts, 0);
    expect(find.textContaining('mikrofon izni'), findsOneWidget);
    expect(find.text('Kaydı başlat'), findsOneWidget);
  });

  testWidgets('kayıt hatasında yeniden denenebilir', (tester) async {
    recorder.failOnStart = true;
    await open(tester);
    await tester.tap(find.text('Kaydı başlat'));
    await tester.pumpAndSettle();
    expect(find.textContaining('başlatılamadı'), findsOneWidget);

    recorder
      ..failOnStart = false
      ..path = null;
    await startRecording(tester);
    await tester.tap(find.text('Bitir'));
    await tester.pumpAndSettle();
    expect(find.byType(PlaybackCard), findsNothing);
    expect(find.text('Kaydı başlat'), findsOneWidget);
  });

  testWidgets('konu değişir ama kayıt sırasında değişmez', (tester) async {
    await open(tester);
    final first = topic();
    await tester.tap(find.text('Başka konu'));
    await tester.pump();
    final second = topic();
    expect(second, isNot(first));

    await startRecording(tester);
    await tester.tap(find.text('Başka konu'));
    await tester.pump();
    expect(topic(), second);
  });
}
