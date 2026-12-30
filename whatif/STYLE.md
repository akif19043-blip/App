# Kanalın görünümü

**Sürüm 2.** youtube.com/@toi-histoire kanalından 36 kare ve 12 kapak incelendi (30 Aralık 2026).
Karelerin 12'si yalnızca bakmak için `style/` klasöründe duruyor; GitHub'a yüklenmez, videolarda kullanılmaz.

## O tarzı çalıştıran şeyler
1. **Koyu çizgi yalnızca karakterlerde.** Arka planda çizgi yok; göz hemen kahramana gidiyor.
2. **Arka plan yumuşak ve gerçekçi ışıklı**, yakın planda hafif bulanık.
3. **Yüz sade, kaş çok iş görüyor.** Yarı kapalı "havalı" bakış neredeyse her videoda var.
4. **Kahramanın rengi hep aynı**; kalabalıkta bile bulunuyor.
5. **Kamera yakın.** Karelerin çoğu bel üstü. Geniş plan yalnızca büyük olaylarda.
6. **Kapaklar tek bakışta anlaşılıyor:** tek abartılı durum, 2-4 kelime ya da bir sayı, şaşıran biri.

## Bizim kurallarımız
- **Çizgi:** koyu erik moru, yalnızca Zeki'de, diğer karakterlerde ve o an elinde tuttuğu eşyada (`T.outline(obj)`).
- **Oda:** çizgisiz, sıcak güneş + yumuşak gölge. Zeki'nin arkası sade kalmalı.
- **Kamera:** oda 32 mm; yakın plan 40 mm ve arka plan bulanık (`focus=`). Büyüdüğü anlarda kamera alçakta.
- **Yüzler:** duygu önce kaş ve gözbebeğinden okunur. Yüzle birlikte kollar da oynar.
- **Kalite:** videolarda 8 örnek, kapak ve tanıtım resimlerinde 24.

## Zeki
Top gibi yuvarlak kafa; burun, kulak ve insan saçı yok. Sıcak vanilya teni, kalın koyu kaş, yarı kapalı havalı bakış.
Geniş omuz, kaslı kol. Kolsuz turuncu kapüşonlu, lacivert pantolon, kırmızı ayakkabı.
**İşaretleri:** Z harfi gibi turkuaz şimşek saç ve hep farklı renkte iki bileklik/çorap (sarı ve turkuaz). Logo yok.
İfadeler: `neutral`, `happy`, `surprised`, `scared`, `proud`, `cool`, `sad`; ayrıca göz kırpma, konuşma, bakış yönü.

## Asla
Başka kanalların karakterleri, kıyafetleri, logoları veya mekânları kopyalanmaz. O kanalın kahramanı kel,
bembeyaz başlı ve mavi kapüşonlu: Miko'nunki mor bukleli, leylak tenli ve sarı atletli,
IFNation'ınki simsiyah kafalı ve sarı kapüşonlu. Zeki'ye bunların hiçbiri verilmez.

## Dosyalar
- `assets/zeki.blend`, `assets/bedroom.blend`: kayıtlı karakter ve oda
- `lib/zeki.py`: `load`, `face`, `pose` · `lib/bedroom.py`: `load` · `lib/toon.py`: görünüm, ışık, kamera
- `python3 build_assets.py`: ikisini baştan kurar · `python3 look.py faces|room|cool`: tanıtım resimleri
