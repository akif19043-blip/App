# Kur'an-ı Kerim

Arapça metni, Türkçe okunuşu ve üç Türkçe mealiyle Kur'an-ı Kerim okuma sitesi.
Oyundan bağımsızdır; derleme adımı ve sunucu tarafı yoktur, `kuran/` klasörünü
herhangi bir statik barındırmaya koymak yeterlidir.

```bash
python3 -m http.server 8080 -d kuran     # http://localhost:8080
node kuran/tests/site.test.mjs           # tarayıcı testleri (playwright gerekir)
```

- **Sûre görünümü**: âyet âyet okuma, dinleme, kaydetme, kopyalama
- **Mushaf görünümü**: 604 sayfa; âyete dokununca meali açılır, ok tuşu ya da kaydırmayla sayfa çevrilir
- **Tefsir**: her âyetin altında Muhtasar Tefsir ve Diyanet'in tefsir sayfasına bağlantı
- **Hatim takibi**: okunan sayfalar, cüz cüz ilerleme, günlük hedef
- **Ezber**: âyet aralığını tekrar tekrar dinleme, arada bekleme, metni gizleme
- **Uygulama gibi**: telefonda alt menü, ana ekrana yükleme, bütün metinleri internetsiz okumak için indirme
- **Kısa yollar**: çok okunanlar ve namaz sûreleri ana sayfada
- **Özel günler**: kandil, Ramazan, bayram ve cuma duaları günü gelince ana sayfada çıkar (`data/gunler.json`; Diyanet takvimi her yıl için elle eklenir)
- **Cevşen**: 100 bab ve kapanış duası; Arapça, okunuş, meal
- **Arama**: `2:255`, `bakara 255`, `yasin`, `sabir` / `sabır`, `العالمين`
- **Kaldığın yer, kayıtlar, hatim, ezber, ayarlar** tarayıcıda saklanır; hesap yoktur
- Bir kez açılan sûreler çevrimdışı da okunur

## Veri

`data/` klasörünü `tools/build_data.py` üretir; elle düzenlemeyin. Betik Arapça
metni iki ayrı nüshayla âyet âyet karşılaştırır ve betikte açıkça listelenmemiş
bir fark bulursa durur.

| İçerik | Kaynak |
|---|---|
| Arapça metin, kolay okunan yazı (varsayılan) | Tanzil Project, Simple Plain 1.1 (CC BY 3.0, `data/TANZIL.txt`) |
| Arapça metin, Medine mushafı yazısı | Khaled Hosny, quran-data (Hafs, Osmânî imlâ) |
| Karşılaştırma | Quran Academy ve Kral Fahd Mushaf Kompleksi nüshaları |
| Türkçe okunuş | fawazahmed0/quran-api `tur-latinalphabet1`, `tools/okunus.py` ile düzeltilir |
| Diyanet Vakfı, Elmalılı (sadeleştirilmiş) | Tanzil.net |
| Şaban Piriş | QuranEnc.com |
| Ses | EveryAyah.com (canlı çalınır) |
| Tefsir | QuranEnc.com, Muhtasar Tefsir (metin değiştirilmeden) |
| Cevşen | github.com/alperenugus/cevsen (CC BY 4.0) |

Okunuş, `tools/okunus.py` içinde Medine yazısının harekelerinden okunur ve kaynak
buna göre düzeltilir: ü/u, ı/i, uzatmalar, idgam ve iklab, duraklar, yazım hataları.
Sonuç Arapçayla yeniden karşılaştırılır; listelenmemiş bir fark betiği durdurur.

Diyanet Vakfı ve Elmalılı meallerindeki açık dizgi hataları `tools/meal_fixes.py`
içinde tek tek listelenir (`3:26 yanlış = doğru`); çevirenin sözüne dokunulmaz.
Şaban Piriş meali QuranEnc'in şartı gereği olduğu gibi kalır.

`data/tefsir/` klasörünü `tools/build_tefsir.py` QuranEnc.com'dan indirir.
Kullanım şartı: metin değiştirilmez, kaynak ve sürüm sayfada yazar, yeni sürüm
çıkınca betik yeniden çalıştırılır.

`data/cevsen.json` dosyasını `tools/build_cevsen.py` üretir; okunuşu harekeli
Arapçayla ses ses karşılaştırır, listelenmemiş bir fark bulursa durur. Birleşen
harfler ve ü / u ayrımı Kur'an'daki gibi yazılır (`Yâ Mel lehü'l-mülkü`).

Mealindeki düzeltmeler `tools/cevsen_meal.py` içinde satır satır listelenir.

Dışarıdan sese izin vermeyen yerlerde (ör. claude.ai önizlemesi)
`tools/pack_audio.py` çok okunan sûrelerin sesini paketler: çıkan `ses/`
klasörünü ve `ses.json` dosyasını (`data/ses.json` olarak) siteyle yayınlayın.
Depodaki `data/ses.json` boştur; site o zaman sesi canlı çalar.

Kolay okunan yazı, tefsir ve Cevşen dışındaki metinler [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) üzerinden
indirilir. "Diyanet İşleri" meali bilerek kullanılmadı: dolaşımdaki dosyada bazı
âyetlerin sonu eksik (ör. 2:175, 9:114, 35:7).

**Yayımlamadan önce:** Meallerin telif hakları sahiplerine aittir; Tanzil
çevirileri yalnızca ticari olmayan kullanıma açar. Türkiye'de Kur'an metni yayını
Diyanet İşleri Başkanlığı Mushafları İnceleme ve Kıraat Kurulu'nun alanına girer.

Yazı tipleri (Scheherazade New, Alegreya, Alegreya Sans) SIL Open Font License
altındadır. Çini pano ve simge `tools/make_art.py` ile çizilir. Yayımlanan bir
dosya değişince `sw.js` içindeki `VERSION` artırılmalıdır.
