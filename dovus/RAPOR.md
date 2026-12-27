# Teknik rapor: büyük görsel yenileme (Faz 1)

Bu rapor hiçbir şey değiştirilmeden önce, 26 Aralık 2026'da yazıldı. Kodun ve bütün modellerin incelenmesine dayanır.

## Kısa sonuç

- Oyunun temeli sağlam: dövüş kuralları çizimden tamamen ayrı. Görünüşü değiştirmek vuruşları bozmaz.
- En zayıf yerler: Kor dışındaki beş dövüşçünün kıyafeti, fotoğraf olan beş dövüş yeri ve ana menü.
- En büyük risk hız ve bellek. Modellerin görüntüleri sıkıştırılmadan ekran kartına gidiyor.

## Bugünkü durum

| Konu | Nasıl çalışıyor | Dosya |
|---|---|---|
| Sahne | Tek sahne, tek kamera, tek güneş ışığı ve gölgesi; güçler için bir ışık daha. Menü de aynı sahneyi kullanır | `src/render/stage.ts` |
| Model yükleme | `GLTFLoader`, sıkıştırma eklentisi yok. En çok 3 dövüşçü bellekte tutulur | `src/render/models.ts` |
| Malzeme | Renk, kabartı ve pürüz dokusu. Metal, pürüz dokusunun içinde saklı; kıyafet rengini oyun boyar | `src/render/outfits.ts` |
| Hareket | Her dövüşçüde 45-46 hareket, 25-31 kemik; yüz ve el biçimleri ayrı | `src/render/clips.ts`, `skeletonPose.ts` |
| Kumaş | Kuşak, saç, kol ucu ve etek yayla sallanır | `src/render/sway.ts` |
| Dövüş yeri | Bir büyük resim zemine ve arkadaki duvara yansıtılır. Yanardağ Eteği'nde önde duran ayrı yapılar var. Öbür beş yerin zemini ve yapıları gerçek 3D | `src/render/arena.ts` |
| Ana menü | Düz düğme listesi; arkada iki dövüşçü ve seçili yer | `src/ui/menu.ts`, `menu.css` |
| Dövüşçü seçimi | Solda 3D dövüşçü, sağda altı küçük resim. Hepsinin ışığı ve arkası aynı | aynı dosyalar |
| Hız ayarı | FPS düşünce görüntü dört kademede sadeleşir | `src/render/quality.ts` |
| Android | Capacitor, yatay ekran, en az Android 8 | `android/` |

### Dövüşçüler

| Dövüşçü | Üçgen | Dosya | Ekran kartındaki görüntü | Durum |
|---|---|---|---|---|
| Kor | 25.831 | 2,27 MB | 44 MB | Yeni: deri, demir, dövme |
| Poyraz | 17.098 | 2,08 MB | 42 MB | Eski: düz kumaş ceket |
| Derya | 17.039 | 2,08 MB | 42 MB | Eski: düz tunik, saçı kask gibi |
| Toprak | 14.318 | 2,21 MB | 42 MB | Eski: tulum; belinde sivri parça |
| Şimşek | 16.550 | 2,47 MB | 42 MB | Eski: düz ceket |
| Ayaz | 17.596 | 2,04 MB | 42 MB | Eski: beyaz takım elbise; yakasında sivri uç |

### Dövüş yerleri

| Yer | Bugün | Senin resimlerine uzaklığı |
|---|---|---|
| Yanardağ | Oyuna özel yapılmış tapınak, ateş, bayrak, zincir, lav | Yakın |
| Gece | Çöl, ateş çanakları, yıldızlar | Orta |
| Göl | Kar fotoğrafı; arkada apartmanlar görünüyor | Uzak |
| Orman, Sahil, Avlu | Gerçek yer fotoğrafı; bank, otel ve fabrika görünüyor | Uzak |

Her yerin büyük resmi ekran kartında 46 MB, Yanardağ'ın ön yapıları 23 MB daha tutuyor.

## Telefonun sınırları

- Bir maçta iki dövüşçü ve bir yer ekran kartında yaklaşık 130-155 MB görüntü tutuyor.
- Görüntü sayısı, üçgenden daha pahalı. Kor'da üçgen yarı yarıya arttı, çizim sayısı artmadı.
- Gerçek zamanlı aynasal yansıma, gerçek duman hacmi ve film gibi bulanıklık telefonda 60 FPS'i düşürür. Bunların yerine göz aldatan hafif yolları kullanılır.
- Son sürümün telefondaki FPS'i henüz bilinmiyor.

## Neler değişecek, ne kadar iyi olabilir

Ölçü: 10, bilgisayardaki en yeni Mortal Kombat. Telefonda ve tarayıcı motoruyla 10 olmaz. Sayılar tahmindir.

| Konu | Bugün | Hedef | Nasıl |
|---|---|---|---|
| Dövüşçülerin kıyafeti | 3 (Kor 6; 1. adımdan sonra 7) | 7 | Plaka zırh, kürk, deri, işleme, parlayan çatlaklar. Kor'da kurulan araçlar hazır |
| Yüz ve ten | 5 | 6 | Daha belirgin yüz, gözenek, yara, boya. Gerçek oyuncu taraması olmadan 6'yı geçmek zor |
| Güçlerin görüntüsü | 5 | 7 | Üst üste binen alev, duman, sis ve kıvılcım katmanları |
| Dövüş yerleri | 3 (Yanardağ 6) | 7 | Beş yer de Yanardağ gibi baştan kurulur |
| Ana menü | 3 | 7 | Ortada tek dövüşçü, kendi dünyası, yavaş kamera, sis ve kor |
| Dövüşçü seçimi | 4 | 7 | Her dövüşçüye kendi ışığı, gücü ve girişi |

## Sıra

Kullanıcının verdiği sıra. Her adımdan sonra test, APK ve kayıt var. Kullanıcı bakmadan sonrakine geçilmez.

| Adım | İş | Değişecek dosyalar |
|---|---|---|
| 1 | Kor'u kalite ölçüsü yapmak: yüz, kat kat deri, kabartmalı metal, parlayan kor çatlakları | `blender/kor.py`, `armor.py`, `fighters.py`, `detail.py`, `build.py`, `src/render/outfits.ts`, `public/models/kor.*`, `public/portraits/kor.webp` |
| 2 | Öbür beş dövüşçüyü aynı ölçüye getirmek | `blender/` içinde her dövüşçünün kendi dosyası, `gear.py`, `src/render/sway.ts`, `outfits.ts`, `public/models/`, `public/portraits/` |
| 3 | Fotoğraf olan yerleri gerçek 3D ortama çevirmek | `arena/`, `src/render/arena.ts`, `weather.ts`, `litter.ts`, `public/arenas/` |
| 4 | Işık, gölge ve sinema efektleri | `src/render/stage.ts`, `effects.ts`, `powers.ts`, `blaze.ts`, `cinema.ts` |
| 5 | Ana menü ve dövüşçü seçimi | `src/ui/menu.ts`, `menu.css`, `src/render/stage.ts`, yeni menü sahnesi dosyası |
| 6 | Telefonda hız ve bellek | `src/render/models.ts`, `quality.ts`, `blender/slim.py`, `rig.py`, `tests/` |

Her adımda hız da ölçülür; en sona bırakılan yalnızca büyük hız işidir.

### 1. adımın sonucu (Kor)

| Ölçü | Önce | Sonra |
|---|---|---|
| Üçgen | 25.831 | 29.250 |
| Dosya | 2,27 MB | 2,48 MB |
| Bir karede çizim sayısı | 21 | 22 |
| Bir karede üçgen (iki dövüşçü, gölge, yer) | yaklaşık 90 bin | yaklaşık 102 bin |

Işık hesabı biraz daha ağır. Telefondaki FPS'i ancak kullanıcı görebilir.

### 2. adımın sonucu (öbür beş dövüşçü)

| Ölçü | Önce | Sonra |
|---|---|---|
| Bir dövüşçünün üçgeni | 14.318 - 17.596 | 25.253 - 29.131 |
| Bir dövüşçünün dosyası | 2,04 - 2,47 MB | 2,02 - 2,45 MB |
| Bir karede üçgen (iki dövüşçü, gölge, yer) | en çok yaklaşık 102 bin | 112 - 127 bin |
| Bir karede çizim sayısı (iki dövüşçü duruyor) | 22 | 15 - 27 (yere göre) |
| APK | 24,0 MB | 26,1 MB |

En yüklü an Yanardağ Eteği'nde Kor ile Ayaz'ın maçı: 127 bin üçgen. Telefondaki FPS'i ancak kullanıcı görebilir.

### 3. adımın sonucu: Donmuş Göl

| Ölçü | Önce (fotoğraf) | Sonra (gerçek 3D) |
|---|---|---|
| Yerin üçgeni, buzdaki yansımayla | 9 bin | 20 bin (söz verilen sınır 30 bin) |
| Bir karede üçgen (Ayaz ile Kor duruyor, gölgeyle) | 127 bin | 137 bin |
| Bir karede çizim sayısı | 16 | 22 |
| Dosyalar | 0,2 MB | 1,3 MB |
| Ekran kartındaki görüntü | 46 MB | 71 MB (Yanardağ Eteği 69 MB) |

Işık dokuya işlendiği için ışık hesabı eklenmedi. Yansıma, yavaş telefonda kendiliğinden kapanır.
Gök ve uzak dağlar resim olarak kaldı. Yapıların gölgesi dövüşçülerin üstüne düşmez.

### 3. adımın sonucu: Sonbahar Ormanı

| Ölçü | Önce (fotoğraf) | Sonra (gerçek 3D) |
|---|---|---|
| Yerin üçgeni | 9 bin | 15 bin (söz verilen sınır 30 bin) |
| Bir karede üçgen (Toprak ile Kor duruyor, gölgeyle) | 124 bin | 132 bin |
| Bir karede çizim sayısı | 16 | 22 |
| Dosyalar | 1,7 MB | 2,8 MB |
| Ekran kartındaki görüntü | 44 MB | 85 MB |

Zemin yansıtmaz, bu yüzden yapılar bir kez çizilir. Dallar, eğreltiler ve otlar saydam levhadır; kamera kayınca önündeki ve arkasındakiyle
arası açılır ama kendi kalınlıkları yoktur. Uzak orman resimdir. Ekran kartında en çok yer tutan dövüş yeri artık burasıdır (öncekilerin en büyüğü 71 MB).

### 3. adımın sonucu: Gün Batımı Sahili

| Ölçü | Önce (fotoğraf) | Sonra (gerçek 3D) |
|---|---|---|
| Yerin üçgeni, sudaki yansımayla | 9 bin | 20 bin (söz verilen sınır 30 bin) |
| Bir karede üçgen (Derya ile Kor duruyor, gölgeyle) | 120 bin | 134 bin |
| Bir karede çizim sayısı | 16 | 24 |
| Dosyalar | 0,3 MB | 2,3 MB |
| Ekran kartındaki görüntü | 44 MB | 85 MB |

Deniz düz bir yüzeydir; dalga, köpük ve parıltı üçgenle değil renk hesabıyla çizilir. Kuru taşta bu hesap atlanır. Ekran kartı olmayan
bilgisayardaki ölçümde bir kare Donmuş Göl'den yaklaşık yüzde 16 uzun sürüyor (202'ye karşı 174 ms); telefondaki FPS'i ancak kullanıcı görebilir. Yansıma, yavaş telefonda kendiliğinden kapanır.

### 3. adımın sonucu: Terk Edilmiş Avlu

| Ölçü | Önce (fotoğraf) | Sonra (gerçek 3D) |
|---|---|---|
| Yerin üçgeni | 9 bin | 12 bin (söz verilen sınır 30 bin) |
| Bir karede üçgen (Poyraz ile Kor duruyor, gölgeyle) | 118 bin | 122 bin |
| Bir karede çizim sayısı | 16 | 24 |
| Dosyalar | 0,9 MB | 2,3 MB |
| Ekran kartındaki görüntü | 44 MB | 85 MB |

Zemin yansıtmaz, bu yüzden yapılar bir kez çizilir. Kumaşların dalgası, çarkın dönüşü ve bulutların kayması ekran kartında hesaplanır, işlemciye iş
çıkmaz. Ekran kartı olmayan bilgisayarda aynı anda ölçülünce bir kare Donmuş Göl'den ve Gün Batımı Sahili'nden kısa sürüyor (220'ye karşı 240 ve 270 ms); telefondaki
FPS'i ancak kullanıcı görebilir. Çark, ağacın yaprakları, sarmaşık ve otlar saydam levhadır, kalınlıkları yoktur. Uzak doruklar ve bulut denizi resimdir.

### 3. adımın sonucu: Yıldızlı Çöl

| Ölçü | Önce (resim) | Sonra (gerçek 3D) |
|---|---|---|
| Yerin üçgeni | Düz zemin ve arkada resim | 17 bin (söz verilen sınır 30 bin) |
| Bir karede üçgen (Şimşek ile Kor duruyor, gölgeyle) | 122 bin | 134 bin |
| Bir karede çizim sayısı | 22 | 27 |
| Dosyalar | 0,6 MB | 2,2 MB |
| Ekran kartındaki görüntü | 46 MB | 89 MB |

Zemin yansıtmaz, yapılar bir kez çizilir. Şimşek, kıvılcım, yıldızların titremesi ve süzülen kum ekran kartında hesaplanır; yeni ışık eklenmedi. Ekran kartı
olmayan bilgisayarda aynı anda ölçülünce bir kare Donmuş Göl'den ve Gün Batımı Sahili'nden kısa sürüyor (215'e karşı 230 ve 255 ms); telefondaki FPS'i ancak
kullanıcı görebilir. Gök, fırtına bulutu ve ufuktaki dağlar resimdir; bulut çakınca oyunda aydınlanır. Ağaçların yaprakları, sarısabırlar ve otlar saydam levhadır.
Şimşek saniyede en çok üç kez parlayabilir, bunu bir test denetler.

## İstenenlerden dikkat gerekenler

- **KTX2 / Basis:** Ekran kartı belleğini yaklaşık dörtte bire indirir, en değerli hız işidir. Çözücüsü claude.ai sayfasında çalışmayabilir. Önce denenecek, sayfada çalışmazsa orada bugünkü WebP kalacak.
- **Draco:** Kullanılmayacak. Yüz ve el biçimleri olan modellerde kazancı az. Yerine Meshopt denenecek.
- **LOD (uzakta sade model):** Kazancı az, çünkü ekranda hep iki dövüşçü var ve ikisi de yakın. Onun yerine yavaş telefona hafif görüntü veren kademeler genişletilecek.
- **Silah:** Resimdeki mızrak eklenmeyecek. Vuruşların menzilini ve hareketleri değiştirirdi.
- **Resimler:** Yalnızca hava ve kalite için örnek alınır. Hiçbir karakter, logo veya ekran birebir yapılmaz.
- **Yüzler:** Dövüşçülerin yüzü açık kalacak. Kapalı kask, yüz ifadelerini ve "ayrıntılı yüz" isteğini boşa çıkarır.
