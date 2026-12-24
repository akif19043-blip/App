# Varşova GT

Varşova merkezinin gerçek harita verisi üzerinde geçen, Skyline GT-R R34 ile oynanan 3B yarış oyunu. Derleme adımı yoktur; klasör herhangi bir statik sunucudan açılır.

```
cd varsova && python3 -m http.server 8000   # http://localhost:8000
```

## İçerik

- 4,8 × 3,4 km şehir: 8.151 bina, 23 bin ağaç, 3.300 sokak lambası, Vistül, köprüler, Kültür Sarayı, Ulusal Stadyum
- Üç parkur: Kültür Sarayı Turu (2,6 km), Vistül Köprüleri (5,0 km), Eski Şehir Gran Prix (6,6 km)
- Yarış (0, 4 ya da 7 rakip; dört zorluk) ve trafikli serbest sürüş (12 simge yapı)
- Gün batımı, öğle, ıslak gece, sağanak yağmur
- Geri sarma, ideal çizgi, dört kamera, garaj, klavye / dokunmatik / oyun kolu

| | Klavye | Oyun kolu |
|---|---|---|
| Gaz, fren, direksiyon | Oklar ya da WASD | RT, LT, sol çubuk |
| El freni / kamera / geri sar | Boşluk / C / F | A / Y / X |
| Yola dön / duraklat | R / P | Back / Start |
| Elle vites | Q, E | LB, RB |

## Yapı

- `js/gfx.js` çizici: üç gölge haritası, ortam küpü, ıslak zeminde düzlemsel yansıma, bloom, ACES, hareket bulanıklığı, 60 FPS bekçisi (`govern`)
- `js/city.js` şehir, `js/car.js` araçlar ve efektler, `js/physics.js` sürüş, `js/race.js` parkur, rakip ve trafik, `js/audio.js` motor sentezi, `js/input.js` girdi, `js/main.js` akış ve arayüz
- `tools/` varlıkları üretir: `fetch_map.py` (Overture verisi), `build_map.py`, `build_car.py`, `build_facades.py`, `build_textures.py`. Oyunu çalıştırmak için gerekmez.

## Bütçe (Yüksek kademe)

Kare başına yaklaşık 150–240 çizim çağrısı, 450–700 bin üçgen; Düşük kademede yaklaşık 95 çağrı, 170 bin üçgen. "Otomatik" ayarı kare süresi uzayınca önce çözünürlüğü, sonra kademeyi düşürür.

## Kaynaklar

Harita: © OpenStreetMap katkıcıları, Overture Maps Foundation (ODbL). three.js (MIT). Araç modeli, dokular ve sesler bu proje için üretildi. Nissan ve Skyline, Nissan Motor Co. markalarıdır; bu bir hayran projesidir. Mağazada yayımlamak marka izni gerektirir.
