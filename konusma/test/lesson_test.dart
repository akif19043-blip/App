import 'package:flutter_test/flutter_test.dart';
import 'package:konusma_antrenmani/data/lessons.dart';
import 'package:konusma_antrenmani/main.dart';
import 'package:konusma_antrenmani/services/app_services.dart';
import 'package:konusma_antrenmani/services/progress.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';

void main() {
  late FakeSpeaker speaker;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    speaker = FakeSpeaker();
  });

  Future<void> open(WidgetTester tester) async {
    tester.view
      ..physicalSize = const Size(360, 720)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    // Uygulama yeniden açılmış gibi: ilerleme diskten okunur.
    SharedPreferences.resetStatic();
    final services = AppServices(
      createRecorder: FakeRecorder.new,
      createPlayer: FakePlayer.new,
      speaker: speaker,
      progress: await LessonProgress.load(),
    );
    await tester.pumpWidget(KonusmaApp(key: UniqueKey(), services: services));
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  bool enabled(WidgetTester tester, String label) => tester
      .widget<ButtonStyleButton>(
        find.ancestor(
          of: find.text(label),
          matching: find.byWidgetPredicate((w) => w is ButtonStyleButton),
        ),
      )
      .enabled;

  Future<void> learnWords(WidgetTester tester, Lesson lesson) async {
    for (var i = 1; i < lesson.words.length; i++) {
      await tap(tester, find.text('Sonraki kelime'));
    }
    await tap(tester, find.text('Teste geç'));
  }

  Word asked(WidgetTester tester, Lesson lesson) {
    final meaning = tester
        .widget<Text>(find.byKey(const Key('question')))
        .data!;
    return lesson.words.singleWhere((w) => w.meaning == meaning);
  }

  Future<void> record(WidgetTester tester) async {
    final start = find.text('Kaydı başlat');
    await tester.ensureVisible(start);
    await tester.pumpAndSettle();
    await tester.tap(start);
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(seconds: 6));
    await tap(tester, find.text('Bitir'));
  }

  testWidgets('ders baştan sona biter ve ilerleme saklanır', (tester) async {
    final lesson = lessons.first;
    await open(tester);
    await tap(tester, find.text(lesson.title));

    expect(find.text(lesson.words.first.word), findsOneWidget);
    await tap(tester, find.text('Dinle'));
    expect(speaker.said.single, contains(lesson.words.first.example));
    await learnWords(tester, lesson);
    expect(speaker.speaking.value, isNull);

    for (var i = 0; i < lesson.words.length; i++) {
      expect(enabled(tester, 'Devam'), isFalse);
      await tap(tester, find.text(asked(tester, lesson).word));
      await tap(tester, find.text('Devam'));
    }

    // Kaydetmeden geçilemez; kayıt başlayınca örnek okuma susar.
    expect(find.textContaining('Sesli oku'), findsOneWidget);
    expect(enabled(tester, 'Devam'), isFalse);
    await tap(tester, find.text('Önce örneği dinle'));
    expect(speaker.said.last, lesson.plainText);
    await record(tester);
    expect(speaker.speaking.value, isNull);
    // Dinleme kartı kendiliğinden görünür alana gelir.
    expect(find.byTooltip('Dinle').hitTestable(), findsOneWidget);
    await tap(tester, find.text('Devam'));

    // Yeni adım eski kayıtla açılmaz.
    expect(find.text(lesson.starters.first), findsOneWidget);
    expect(enabled(tester, 'Devam'), isFalse);
    await record(tester);
    await tap(tester, find.text('Devam'));

    expect(find.textContaining(lesson.outline.first), findsOneWidget);
    expect(enabled(tester, 'Dersi bitir'), isFalse);
    await record(tester);
    await tap(tester, find.text('Dersi bitir'));
    expect(find.text('Ders bitti'), findsOneWidget);
    await tap(tester, find.text('Derslere dön'));
    await tester.drag(find.byType(ListView), const Offset(0, 600));
    await tester.pumpAndSettle();
    expect(find.text('6 dersin 1 tanesi bitti.'), findsOneWidget);

    await open(tester);
    expect(find.text('6 dersin 1 tanesi bitti.'), findsOneWidget);
  });

  testWidgets('testte yanlış yapılan kelime yeniden sorulur', (tester) async {
    final lesson = lessons.first;
    await open(tester);
    await tap(tester, find.text(lesson.title));
    await learnWords(tester, lesson);

    final missed = asked(tester, lesson);
    final wrong = lesson.words.firstWhere(
      (w) => w != missed && find.text(w.word).evaluate().isNotEmpty,
    );
    await tap(tester, find.text(wrong.word));
    expect(find.text('Olmadı, bir daha dene.'), findsOneWidget);
    expect(enabled(tester, 'Devam'), isFalse);

    final order = <Word>[];
    while (find.byKey(const Key('question')).evaluate().isNotEmpty) {
      order.add(asked(tester, lesson));
      await tap(tester, find.text(order.last.word));
      await tap(tester, find.text('Devam'));
    }
    expect(order, hasLength(lesson.words.length + 1));
    expect(order.last, missed);
  });

  testWidgets('Türkçe ses yoksa söyler, ders yine ilerler', (tester) async {
    speaker.hasVoice = false;
    await open(tester);
    await tap(tester, find.text(lessons.first.title));
    await tap(tester, find.text('Dinle'));
    expect(find.textContaining('Türkçe ses bulunamadı'), findsOneWidget);
    await tap(tester, find.text('Sonraki kelime'));
    expect(find.textContaining('Türkçe ses bulunamadı'), findsNothing);
    expect(find.text(lessons.first.words[1].word), findsOneWidget);
  });

  test('her dersin kelimeleri okuma metninde sırayla işaretli', () {
    expect(lessons.map((l) => l.id).toSet(), hasLength(lessons.length));
    for (final lesson in lessons) {
      final parts = lesson.text.split('*');
      expect(parts.length.isOdd, isTrue, reason: lesson.title);
      final marked = [for (var i = 1; i < parts.length; i += 2) parts[i]];
      expect(marked, hasLength(lesson.words.length), reason: lesson.title);
      expect(lesson.words.map((w) => w.meaning).toSet(), hasLength(5));
      for (final (i, word) in lesson.words.indexed) {
        final start = word.word.substring(0, 3).toLowerCase();
        final found = marked[i].replaceAll('İ', 'i').toLowerCase();
        expect(found, startsWith(start), reason: lesson.title);
      }
    }
  });
}
