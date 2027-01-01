---
name: youtube-klip
description: Uzun videodan (YouTube yayını, podcast, maç yorumu, röportaj) kısa klip çıkarır. Kullanıcının attığı transkripti okuyup klip olacak en iyi anları seçer; video gelince o anları keser, 9:16 dikey kadraja alır, Türkçe altyazı ve başlık basar. Kullanıcı transkript yapıştırdığında, "klip çıkar", "güzel yerleri bul", "videoyu kliplere böl", "shorts / reels / tiktok yap", "altyazılı kes" dediğinde ya da YouTube linki verip kesit istediğinde kullan. Use for turning long videos or transcripts into short clips.
---

# YouTube'dan klip

İş iki mesaja yayılır: kullanıcı önce **transkripti**, sonra **videoyu** atar. Seçim, kesim,
altyazı ve kontrol sende; kullanıcıdan teknik bir şey isteme. Ona Türkçe, sade yaz.

Betikler bu klasördeki `scripts/` içinde. Aşağıda `$S` bu skill'in klasörü, `$P` ise
`~/.cache/youtube-klip/venv/bin/python`. Her video için `klipler/<kısa-ad>/` klasörü aç ve her şeyi
orada tut. Videoları ve klipleri git'e ekleme.

## 1. Transkripti al

Kullanıcı yalnız link verdiyse transkripti iste: YouTube'da açıklamayı aç → **Transkripti göster** →
hepsini seçip kopyala → yapıştır (süreler görünür olmalı). YouTube sunuculara altyazı vermiyor,
"bot musun" doğrulamasını aşmaya çalışma. Transkripti hiç yoksa videoyu doğrudan atabilir;
3. adımdaki betik aralıksız çalışınca videonun tamamını yazıya döker (1 saat ≈ 15-20 dk, arka planda).

Metni dosyaya kaydedip temizle, sonra **baştan sona oku**; arama yaparak geçme, iyi an çoğu zaman
beklenmedik yerdedir:

    python3 $S/scripts/transkript.py ham.txt -o transkript.txt

## 2. Anları seç

Klibi izleyen kişi yayını görmemiştir. Aranan: iddialı ya da ters köşe bir fikir, tartışma, kahkaha,
itiraf, somut bir hikâye, net bir tahmin, alıntılanacak tek cümle. Her aday için sor:

- İlk 2 saniye kaydırmayı durdurur mu? Selamlama, "şimdi şöyle" gibi girişleri dışarıda bırak.
- Bağlam olmadan anlaşılır mı? "O adam" kimse, adı klibin içinde ya da başlıkta geçmeli.
- Bir sonuca varıyor mu? Cümle ya da espri bitmeden kesme.
- Söyleneni çarpıtıyor mu? Cevabı sorusundan, şakayı şaka olduğundan koparma.

Genelde 20-60 sn iyidir. Tekrar ya da boşluk varsa klibi iki-üç parçadan birleştir ama sırayı
anlam değişecek şekilde bozma. Zayıf anlarla sayı doldurma; 3 iyi klip 10 vasat klipten iyidir.

Kullanıcıya en güçlüden başlayarak kısa liste ver: **süre aralığı · başlık · neden tutar** (tek cümle)
ve ilk cümlesi. Ardından videoyu iste. Video zaten gelmişse onay bekleme, en iyi 3-5 tanesini yap.

Video büyükse 720p yeterli. Dosya sohbete sığmıyorsa kullanıcının bilgisayarındaki klasöre
bağlanmayı öner (Uzaktan Kontrol), ya da skill'i kendi bilgisayarında çalıştırmayı.

## 3. Seçilen yerleri hassas yazıya dök

Transkript süreleri birkaç saniye kayar ve noktalamasızdır; kesim ve altyazı için yetmez.

    $S/scripts/kur.sh            # ilk seferde ~2 dk, sonra anında
    $P $S/scripts/yaziya_dok.py video.mp4 -o satirlar.json 12:00-12:55 31:05-32:10

Her aralığa iki uçtan ~5 sn pay ver. Sonra:

- **Aynı yer mi?** Çıktıyı transkriptle karşılaştır. Farklıysa video kesilmiş ya da yayının başı
  atılmıştır; farkı bulup bütün sürelere uygula.
- **`metin` alanlarını düzelt.** Özel isimler (oyuncu, takım, şehir) ve ekler sık yanlış çıkar:
  "böyle maç kazınmaz" → "kazanılmaz". Transkript ve bağlamla karşılaştır. Emin olamadığın ismi
  kullanıcıya sor, çünkü altyazı videoya basılır. Yalnız yazımı düzelt, söylenen sözü değiştirme.

## 4. Kes

`plan.json` yaz (alanların tamamı `klip.py` başında). Süreleri `satirlar.json`'daki cümle baş ve
sonlarından al; betik kesimi en yakın sessizliğe kendisi kaydırır.

```json
{"video": "video.mp4", "satirlar": "satirlar.json", "cikti": "cikti",
 "klipler": [{"ad": "01-oyun-plani", "baslik": "Asıl sorun futbolcular değil",
              "parcalar": [{"bas": "12:05.3", "son": "12:41.2"}], "bicim": "otomatik"}]}
```

    $P $S/scripts/klip.py plan.json              # hepsi
    $P $S/scripts/klip.py plan.json --yalniz 02  # tek klibi yeniden

| bicim | ne zaman |
|---|---|
| `otomatik` | varsayılan; yüzlere bakıp aşağıdakilerden seçer |
| `kirp` | tek konuşan; yüzü takip eden dikey kadraj |
| `bol` | yan yana iki kişi; üst üste iki kare |
| `bulanik` | üç+ kişi, ekran paylaşımı, maç görüntüsü; tam kare, arkası bulanık |
| `yatay` | kullanıcı 16:9 isterse |

Başlık en çok ~35 karakter, klipte gerçekten söylenen şey olsun; söylenmeyeni vaat etme.

## 5. Bak, düzelt, gönder

`cikti/kontrol/*.jpg` içindeki her görseli **aç ve bak**: yüz kadrajda mı, başlık ya da altyazı yüzü
veya videodaki yazıyı kapatıyor mu, metin doğru mu. Betiğin yazdığı metin yarım cümleyle
başlıyor ya da bitiyorsa süreyi düzelt. Kadraj yanlışsa `bicim`'i değiştir ya da parçaya
`"odak": 0.3` ver, `--yalniz` ile yeniden yap.

Sonra klipleri dosya olarak gönder; her biri için başlık, süre ve paylaşırken kullanabileceği kısa
bir açıklama yaz. Video başkasınınsa paylaşmak için yayıncının izni gerektiğini bir kez, tek
cümleyle hatırlat.
