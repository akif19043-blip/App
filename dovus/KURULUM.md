# Altı Güç'ü Android telefona kurma

## Kolay yol: hazır dosya

1. `alti-guc.apk` dosyasını telefona indir. Bilgisayardaysa USB ile, Google Drive ile veya kendine
   mesaj atarak telefona geçir.
2. Telefonda **Dosyalar** uygulamasını aç, **İndirilenler** içinden `alti-guc.apk` dosyasına dokun.
3. Telefon "bilinmeyen uygulama" uyarısı verirse **Ayarlar**'a dokun, **Bu kaynağa izin ver**'i aç, geri dön.
4. **Yükle**'ye dokun. Google Play Protect sorarsa **Yine de yükle**'yi seç. Uygulama mağazada
   olmadığı için sorar.
5. Kurulunca **Aç**'a dokun. Oyun internetsiz de çalışır.

Kurduktan sonra 3. adımdaki izni kapatabilirsin.

Yeni sürüm kurulurken "Uygulama yüklenmedi" yazarsa önce eski Altı Güç'ü kaldır, sonra yenisini kur.

Android 8 veya daha yenisi gerekir. iPhone'a bu dosya kurulmaz.

## Kendin derlemek istersen

Bilgisayarda **Node.js 24** ve **Android Studio** kurulu olmalı.

1. `dovus/` klasöründe `npm install`, sonra `npm run android` yaz.
2. Android Studio'yu aç, **Open** ile `dovus/android` klasörünü seç. İlk açılışta eksikleri indirir; bitmesini bekle.
3. Telefonda **Ayarlar > Telefon hakkında > Yapı numarası**'na 7 kez dokun. Sonra **Geliştirici seçenekleri**
   içinde **USB hata ayıklama**'yı aç.
4. Telefonu USB ile bağla, telefonda çıkan soruya izin ver.
5. Android Studio'da üstte telefonunun adını seç ve yeşil **Run** düğmesine bas.

Dosya olarak almak için: **Build > Build App Bundle(s) / APK(s) > Build APK(s)**.
