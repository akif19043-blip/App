# Dövüş Oyunu: Plan

Three.js ile telefon için 1'e 1 dövüş oyunu. Teknik kurallar `CLAUDE.md` dosyasında.

**Şu anki durum:** Aşama 1, 2, 3 ve öne alınan Aşama 4 onaylandı. Aşama 5 yapıldı; kullanıcının oynayıp onaylaması bekleniyor. Aşama 6'ya başlanmadı.

## Oyun

- 3D görüntü, 2D hareket: sağ-sol, zıplama, eğilme
- Karakterler, isimler ve logo tamamen özgün
- Telefon yatay tutulur, hedef 60 FPS

## Aşamalar

| Aşama | Ne yapılacak | Bitti sayılması için | Durum |
|---|---|---|---|
| 1 | Kutu karakterler, hareket, yumruk, tekme, blok | İki karakter dövüşebiliyor | Bitti |
| 2 | Can barı, raunt, süre, rakip | Baştan sona maç oynanıyor | Bitti |
| 3 | Dokunmatik tuşlar, telefon testi | Telefonda akıcı çalışıyor | Bitti |
| 4 | Gerçek modeller ve animasyonlar | Kutular yerine dövüşçüler var | Bitti (öne alındı) |
| 5 | Kombo, özel hareket, ses, efekt | Vuruşlar güçlü hissettiriyor | Yapıldı, oynama onayı bekliyor |
| 6 | Menü, karakter seçimi, Android | Uygulama telefona kuruluyor | Bekliyor |

Bir aşama, kullanıcı oynayıp onaylamadan bitmiş sayılmaz. Onaysız sonrakine geçilmez.

## Aşama 1: Kutu karakterlerle hareket ve vuruş

- [x] Vite + TypeScript + Three.js kurulumu
- [x] Saniyede 60 sabit adımlı oyun döngüsü, çizimden ayrı
- [x] Ortak girdi sistemi ve klavye
- [x] Hareket: yürüme, zıplama, eğilme, rakibe dönme, arena sınırı, iç içe geçmeme
- [x] State machine
- [x] Yumruk, tekme, blok; değerler tek ayar dosyasında
- [x] Hitbox ve hurtbox; H tuşu ile gösterme
- [x] Vuruş ve hasar testleri
- [x] Oyunu açma ve tuş anlatımı

Açmak için `dovus/` klasöründe: `npm install`, sonra `npm run dev`. Testler: `npm test`.

Kullanıcı oyunu kurmadan, claude.ai üzerindeki özel bir sayfadan da açabiliyor. Oyun aynı oyundur.

| Tuşlar | Hareket | Yumruk | Tekme | Blok | Özel |
|---|---|---|---|---|---|
| Oyuncu 1 | A / D, W zıpla, S eğil | J | K | L | Ş |
| Oyuncu 2 | Ok tuşları | I | O | P | Ğ |

H hitbox kutularını gösterir, R zorluk seçimini açıp maçı baştan başlatır.
Oyuncu 2 tuşları yalnızca "2 kişi" seçilince çalışır.

Saldırılar yalnızca ayakta yapılır; zıplarken ve eğilirken saldırı yok.

## Aşama 2: Maç

- [x] Can barı ve 99 saniye süre
- [x] 3 rauntluk maç (2 alan kazanır) ve K.O. ekranı
- [x] Kolay, orta, zor rakip; insan gibi tepki gecikmesi
- [x] Maç başında ve sonunda zorluk seçimi; aynı klavyede 2 kişi de oynanabiliyor
- [x] Maç, süre ve rakip testleri

Süre bitince canı çok olan rauntu alır. Berabere biten raunt kimseye yazılmaz, tekrar oynanır.

Rakip, oyuncunun yaptığını kolayda 30, ortada 23, zorda 18 kare geç görür (0,5 / 0,4 / 0,3 saniye).
Bütün ayarları `src/game/config.ts` içindeki `AI` bölümündedir. Oyuncu şimdilik hep Kor;
karakter seçimi Aşama 6'da.

## Aşama 3: Telefon

- [x] Solda yön; sağda yumruk, tekme, blok ve özel tuşları
- [x] Aynı anda birden fazla parmak; parmak kaldırılmadan başka tuşa kayabiliyor
- [x] Ekranda FPS (sürenin altında)
- [x] Yavaş telefonda görüntü kendiliğinden sadeleşiyor
- [x] Aynı Wi-Fi'daki telefondan açma anlatımı
- [ ] Gerçek telefonda FPS ölçümü (kullanıcı onayladı ama sayıyı henüz söylemedi)

Telefon dik tutulunca oyun üstte, düğmeler altta durur.

**Telefondan açmak (aynı Wi-Fi):**

1. Bilgisayarda `dovus/` klasöründe `npm install`, sonra `npm run phone` yaz.
2. Çıkan yazıda `Network:` satırındaki adresi bul. Örnek: `http://192.168.1.20:4173/`
3. Telefon aynı Wi-Fi'dayken bu adresi telefonun tarayıcısına yaz.
4. Açılmazsa bilgisayarın güvenlik duvarı sorusuna "izin ver" de. Misafir Wi-Fi'ı kullanma.

Bilgisayardaki pencere açık kaldıkça oyun telefonda çalışır. Kapatmak için Ctrl+C.

## Aşama 4: Modeller

Mixamo kullanılmadı. İki dövüşçü, serbest (CC0) insan verisinden bu proje için yapıldı.
Böylece kullanıcının dosya indirmesi gerekmedi ve karakterler özgün kaldı.
Kaynaklar `CREDITS.md`, üretim adımları `blender/README.md` dosyasında.

- [x] İki özgün dövüşçü: Kor (turuncu) ve Poyraz (yeşil)
- [x] Her durum için animasyon: bekleme, yürüme, zıplama, eğilme, yumruk, tekme, blok, darbe, yere düşme, kazanma
- [x] GLB dosyaları telefon için küçük: her dövüşçü yaklaşık 1,4 MB
- [x] Animasyonlar saldırı sürelerine uyuyor; süre `config.ts` içinde değişirse animasyon da uyar

## Aşama 5: His

- [x] 3 vuruşluk kombo, her karaktere 1 özel hareket
- [x] Vuruşta kısa donma, ekran titremesi, parçacık efekti
- [x] Ticari kullanıma izin veren sesler; kaynaklar `CREDITS.md` dosyasında
- [x] Rakip de kombo ve özel hareket yapıyor; zorluk ayarı yeniden ölçüldü

**Kombo:** yumruk, yumruk, tekme. İkinci tuş yalnızca ilk yumruk değerse kroşeye, üçüncüsü döner
tekmeye dönüşür. Üçü birden 23 can götürür. İlk vuruş bloklanırsa rakip sonrakileri de bloklayabilir.

| Karakter | Özel hareket | Hasar |
|---|---|---|
| Kor | Ateş Yumruğu: ileri atılıp yanan yumruğunu saplar | 15 |
| Poyraz | Rüzgâr Dalgası: uzağa giden bir dalga iter; üstünden atlanabilir | 13 |

Özel, raunt başında boştur ve 7 saniyede dolar. Can çubuğunun altındaki ince çubuk sarı olunca hazırdır.
İki özel hareket de bloklanabilir.

Bu aşamada müzik ve ses ayarı yok; ses ayarı Aşama 6'da. Titreme, telefonunda "hareketi azalt"
açık olan kişide kapanır. Sesler `sound/build.py` ile üretilir.

## Aşama 6: Uygulama

- [ ] Ana menü, karakter seçimi, ayarlar, duraklatma
- [ ] Capacitor ile Android projesi
- [ ] Telefona kurma anlatımı
