# Konuşma Antrenmanı

Konuşma pratiği uygulaması (Flutter). Depodaki Dörtyol oyunundan bağımsızdır.

Şu an 1. adım hazır: rastgele konu → geri sayım → ses kaydı → dinleme.
Yalnızca son kayıt tutulur ve cihazdan dışarı çıkmaz.

## Çalıştırma

    flutter pub get
    flutter run          # bağlı telefonda
    flutter test

## Düzen

    lib/
      main.dart
      data/topics.dart              konular
      screens/practice_screen.dart  alıştırma ekranı ve kayıt akışı
      services/recorder.dart        ses kaydı (record)
      services/player.dart          dinleme (audioplayers)
      widgets/playback_card.dart    oynatma kartı

## Sıradaki adımlar

1. ~~Konu + sayaç + kayıt + dinleme~~
2. Sesi yazıya çevirme + hız hesabı. Önce gerçek telefonda kayıt ile
   `speech_to_text` aynı anda çalışıyor mu, denenmeli.
3. Kaydetme + grafik
4. Yapay zekâ geri bildirimi (API anahtarı sunucuda kalır)
