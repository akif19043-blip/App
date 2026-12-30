# Kanalın görünümü

**Durum: ilk sürüm.** `style/` klasörüne ekran görüntüleri henüz gelmedi. Bu rehber, "what if" hikâye
videolarının genel özelliklerine dayanıyor; görüntüler gelince onlarla karşılaştırılıp güncellenecek.

## Kurallar
- **Şekiller:** yuvarlak ve sade. Nico'nun başı boyunun yaklaşık yarısı. Köşeler yumuşatılmış.
- **Çizgiler:** siyah değil, koyu mor-siyah. Nico'da en kalın (8-14 mm), eşyalarda ince (4-8 mm), uzakta daha kalın.
- **Renkler:** odada sakin turkuaz ve ahşap; Nico'da parlak turuncu. Kahraman her karede ilk göze çarpan olmalı.
- **Işık:** iki ton (ışık + serin mor gölge), sert kenarlı. Güneş soldan ve önden gelir, yere pencere ışığı düşer.
- **Doluluk:** her duvarda bakılacak bir şey var, ama Nico'nun arkası sade kalmalı.
- **Kamera:** oda için 32 mm. Duygu için yüz karenin yarısını doldurur. Büyüdüğü anlarda kamera alçakta.
- **Yüzler:** duygu önce kaş ve gözbebeğinden okunur. Korkuda gözbebeği küçülür, mutlulukta büyür. Yüzle birlikte kollar da oynar.

## Nico
Mor, sola savrulan saç; yeşil göz; turuncu, krem şeritli kapüşonlu; mavi şort; kırmızı ayakkabı. Logo yok.
İfadeler: `neutral`, `happy`, `surprised`, `scared`, `proud`; ayrıca göz kırpma, konuşma ve bakış yönü.

## Dosyalar
- `assets/nico.blend`, `assets/bedroom.blend`: yeni videolarda kullanılacak kayıtlı karakter ve oda
- `lib/nico.py`: `load`, `face`, `pose` · `lib/bedroom.py`: `load` · `lib/toon.py`: çizgi film görünümü
- `python3 build_assets.py`: karakteri ve odayı baştan kurar · `python3 look.py faces|room`: iki tanıtım resmi

## Asla
Başka kanalların karakterleri, kıyafetleri, logoları veya mekânları kopyalanmaz.
