# Konuşma Antrenmanı

Konuşma pratiği uygulaması (Flutter). Depodaki Dörtyol oyunundan bağımsızdır.

Kullanıcı boş ekranla baş başa kalmaz, altı dersle ilerler. Her ders beş adım:

1. **Kelimeler:** anlamı, örnek cümlesi ve okunuşu
2. **Mini test:** anlamdan kelimeyi bul, yanlışlar yeniden sorulur
3. **Sesli oku:** kelimelerin geçtiği kısa metni oku, kaydet, dinle
4. **Cümleyi tamamla:** hazır başlangıçlarla konuş
5. **Şimdi sen anlat:** üç maddelik planla bir dakika konuş

En sonda serbest konuşma var: rastgele konu ve geri sayım. Yalnızca son kayıt
tutulur, ekran kapanınca silinir.

Yeni ders eklemek için `lib/data/lessons.dart` yeterli.

## Çalıştırma

    flutter pub get
    flutter run          # bağlı telefonda
    flutter test

## Düzen

    lib/
      main.dart
      data/lessons.dart             dersler (kelimeler, metin, kalıplar)
      data/topics.dart              serbest konuşma konuları
      screens/home_screen.dart      ders listesi
      screens/lesson_screen.dart    dersin beş adımı
      screens/practice_screen.dart  serbest konuşma
      services/recorder.dart        ses kaydı (record)
      services/player.dart          dinleme (audioplayers)
      services/speaker.dart         örnek okuma (flutter_tts)
      services/progress.dart        biten dersler (shared_preferences)
      widgets/record_panel.dart     sayaç, kayıt düğmesi, dinleme
      widgets/playback_card.dart    oynatma kartı

## Sıradaki adımlar

1. ~~Konu + sayaç + kayıt + dinleme~~, ~~dersler~~
2. Sesi yazıya çevirme + hız hesabı. Önce gerçek telefonda kayıt ile
   `speech_to_text` aynı anda çalışıyor mu, denenmeli.
3. Kaydetme + grafik
4. Yapay zekâ geri bildirimi (API anahtarı sunucuda kalır)
