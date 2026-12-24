# Varşova GT

Varşova merkezinin gerçek harita verisi üzerinde geçen, Skyline GT-R R34 ile oynanan 3B yarış oyunu. Derleme adımı yoktur; klasör herhangi bir statik sunucudan açılır.

```
cd varsova && python3 -m http.server 8000   # http://localhost:8000
```

## İçerik

- 4,8 × 3,4 km şehir: 8.151 bina, 23 bin ağaç, 3.300 sokak lambası, Vistül, köprüler, Kültür Sarayı, Ulusal Stadyum
- Üç parkur: Kültür Sarayı Turu (2,6 km), Vistül Köprüleri (5,0 km), Eski Şehir Gran Prix (6,6 km)
- Yarış (0, 4 ya da 7 rakip; dört zorluk) ve trafikli serbest sürüş (12 simge yapı)
- Haritadan üretilen çim avlular, otoparklar, 3B çim, çıkma balkonlar, çatı ekipmanı, 6.300 park yeri
- Gün batımı, öğle, ıslak gece, sağanak yağmur
- Geri sarma, ideal çizgi, dört kamera, garaj, klavye / dokunmatik / oyun kolu
- Gyro direksiyon: telefonu çevirdikçe ekrandaki simit döner; üç hassasiyet, simide çift dokununca ortalama

| | Klavye | Oyun kolu |
|---|---|---|
| Gaz, fren, direksiyon | Oklar ya da WASD | RT, LT, sol çubuk |
| El freni / kamera / geri sar | Boşluk / C / F | A / Y / X |
| Yola dön / duraklat | R / P | Back / Start |
| Elle vites | Q, E | LB, RB |

## Gyro direksiyon

Açı, yerçekimi yönünden hesaplanır (`js/gyro.js`); telefon yatık da dik de tutulsa çalışır. Algılayıcı yalnız HTTPS (ya da localhost) üzerinde ve izinle çalışır; iOS izni dokunuşla sorar. Algılayıcı yoksa ya da izin verilmezse aynı simit parmakla çevrilir. Ayarlar'da simit, kaydırma ve düğme seçenekleri de var.

## Drift

Virajda el frenine dokun, sonra gaza bas: arka kopar, gaz kaymayı yaklaşık 40 derecede tutar. Gazı kesince ya da karşı direksiyon verince araç toparlar. Ayarlar'daki "Drift" sürüş ayarında güç arkaya gider, el freni gerekmez ve ters yöne kırınca kayma yön değiştirir. Puan, açı ile hızın çarpımından toplanır; çarpınca silinir.

## Gölgelendirme

| Etki | Nerede | Kademe |
|---|---|---|
| Prosedürel gürültü (değer gürültüsü, fBm) | Asfalt aşınması, çatlak, yağ lekesi, cephe akıntısı, bariyer izleri, araç tozu, bulut gölgesi | Orta+ (bulut gölgesi hepsi) |
| Normal haritası + prosedürel ayrıntı | Zemin, cephe, bariyer, lastik, vernik, su | Haritalar hepsi, ayrıntı Orta+ |
| Pürüzlülük haritası + gürültü | Zemin, cephe, araç, bariyer | Haritalar hepsi, gürültü Orta+ |
| Ortam örtüsü | Araçta pişirilmiş, binada yüksekliğe bağlı; ayrıca yarım çözünürlük SSAO | SSAO Yüksek+ |
| Yumuşak yön gölgesi | Engel uzaklığına göre açılan yarı gölge | Orta+ |
| Altyüzey saçılımı | Yaprak, çim, far camı, dalga sırtı | Hepsi |
| Düzlemsel yansıma | Islak yol, nehir, menü zemini; Ultra'da kuru yol | Yüksek+ |
| Fresnel kenar ışığı | Araç, ağaç, bariyer, köprü | Hepsi |
| Pencere girintisi ve camın arkasında oda (kutu izdüşümü) | Cephe, vitrin | Orta+ (yakın), Yüksek+ (uzak) |
| ACES filmik ton eşleme | Son işlem | Hepsi |

## Yapı

- `js/gfx.js` çizici: üç gölge haritası, ortam küpü, düzlemsel yansıma, SSAO, bloom, ACES, hareket bulanıklığı, 60 FPS bekçisi (`govern`)
- `js/city.js` şehir, `js/detail.js` avlu haritası, çim, balkon, çatı ve park etmiş araçlar, `js/car.js` araçlar ve efektler, `js/physics.js` sürüş, `js/race.js` parkur, rakip ve trafik, `js/audio.js` motor sentezi, `js/input.js` ve `js/gyro.js` girdi, `js/main.js` akış ve arayüz
- `tools/` varlıkları üretir: `fetch_map.py` (Overture verisi), `build_map.py`, `build_car.py`, `build_facades.py`, `build_textures.py`. Oyunu çalıştırmak için gerekmez.

## Bütçe (Yüksek kademe)

Kare başına yaklaşık 150–300 çizim çağrısı, 520–860 bin üçgen. "Otomatik" ayarı kare süresi uzayınca önce çözünürlüğü, sonra kademeyi düşürür.

## Kaynaklar

Harita: © OpenStreetMap katkıcıları, Overture Maps Foundation (ODbL). three.js (MIT). Araç modeli, dokular ve sesler bu proje için üretildi. Nissan ve Skyline, Nissan Motor Co. markalarıdır; bu bir hayran projesidir. Mağazada yayımlamak marka izni gerektirir.
