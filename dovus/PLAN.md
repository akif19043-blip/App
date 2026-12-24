# Dövüş Oyunu: Plan

Three.js ile telefon için 1'e 1 dövüş oyunu. Teknik kurallar `CLAUDE.md` dosyasında.

**Şu anki durum:** Aşama 1 yapıldı, kullanıcının oynayıp onaylaması bekleniyor. Aşama 2'ye başlanmadı.

## Oyun

- 3D görüntü, 2D hareket: sağ-sol, zıplama, eğilme
- Karakterler, isimler ve logo tamamen özgün
- Telefon yatay tutulur, hedef 60 FPS

## Aşamalar

| Aşama | Ne yapılacak | Bitti sayılması için | Durum |
|---|---|---|---|
| 1 | Kutu karakterler, hareket, yumruk, tekme, blok | İki karakter dövüşebiliyor | Yapıldı, oynama onayı bekliyor |
| 2 | Can barı, raunt, süre, rakip | Baştan sona maç oynanıyor | Bekliyor |
| 3 | Dokunmatik tuşlar, telefon testi | Telefonda akıcı çalışıyor | Bekliyor |
| 4 | Gerçek modeller ve animasyonlar | Kutular yerine dövüşçüler var | Bekliyor |
| 5 | Kombo, özel hareket, ses, efekt | Vuruşlar güçlü hissettiriyor | Bekliyor |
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

| Tuşlar | Hareket | Yumruk | Tekme | Blok |
|---|---|---|---|---|
| Oyuncu 1 | A / D, W zıpla, S eğil | J | K | L |
| Oyuncu 2 | Ok tuşları | I | O | P |

H hitbox kutularını gösterir, R dövüşü baştan başlatır.

Saldırılar yalnızca ayakta yapılır; zıplarken ve eğilirken saldırı yok.

## Aşama 2: Maç

- [ ] Can barı ve 99 saniye süre
- [ ] 3 rauntluk maç (2 alan kazanır) ve K.O. ekranı
- [ ] Kolay, orta, zor rakip; insan gibi tepki gecikmesi

## Aşama 3: Telefon

- [ ] Solda yön; sağda yumruk, tekme, blok ve özel tuşları
- [ ] Aynı anda birden fazla parmak
- [ ] Ekranda FPS
- [ ] Aynı Wi-Fi'daki telefondan açma anlatımı

## Aşama 4: Modeller

- [ ] Mixamo karakter, animasyon ve indirme ayarları listesi (dosyaları kullanıcı indirir, beklenir)
- [ ] GLB'ye çevirme ve telefon için küçültme
- [ ] Animasyonları saldırı sürelerine uydurma

## Aşama 5: His

- [ ] 3 vuruşluk kombo, her karaktere 1 özel hareket
- [ ] Vuruşta kısa donma, ekran titremesi, parçacık efekti
- [ ] Ticari kullanıma izin veren sesler; kaynaklar `CREDITS.md` dosyasında

## Aşama 6: Uygulama

- [ ] Ana menü, karakter seçimi, ayarlar, duraklatma
- [ ] Capacitor ile Android projesi
- [ ] Telefona kurma anlatımı
