# Ejder Tahtı

Altıgen haritada geçen, sıra tabanlı ortaçağ fantezi strateji oyunu. Telefon
tarayıcısında oynanır, internetsiz de açılır. Reklam ve satın alma yok.

Bu klasör kendi başına bir oyundur; depodaki Dörtyol'la kod paylaşmaz.

| Krallığını seç | Savaş |
|---|---|
| ![Krallık seçimi](docs/kurulum.png) | ![Ejderha saldırısı](docs/savas.png) |

## Oynamak için

```bash
cd ejder-tahti
python3 -m http.server 8080
```

Bilgisayarda `http://localhost:8080`, aynı Wi-Fi'daki telefonda
`http://<bilgisayarın-ip-adresi>:8080`. Derleme adımı yok.

## Oyun

- **Amaç:** Bütün rakip başkentleri ele geçir. Başkenti düşen krallık yok olur.
- **Harita:** Her oyunda yeniden kurulur. Keşfetmediğin yerler kapalıdır, görüş
  alanın dışına çıkan düşmanı göremezsin.
- **Krallıklar:** Aslan Krallığı (altın), Gümüşorman (orman ve okçular), Kızıldiş
  (piyade ve şövalye), Kül Tacı (öldürdükçe iyileşir). 1-3 rakip, üç zorluk.
- **Birlikler:** Piyade ve okçu her şehirde, şövalye ve büyücü 2. seviyede,
  ejderha 3. seviyede eğitilir.
- **Savaşta zar yok.** Saldırmadan önce iki tarafın kaç can kaybedeceği görünür
  ve aynen o olur.
- **Kayıt:** Her hamlede kendiliğinden kaydedilir.

Klavye: `N` sıradaki birlik, `E` turu bitir, `U` geri al, `Enter` saldır,
`Esc` vazgeç ya da menü.

## Dosyalar

```
js/data.js      bütün sayılar ve isimler; denge ayarı yalnızca burada
js/rules.js     kurallar: çizim, ses ve DOM bilmez, Node'da da çalışır
js/mapgen.js    adil harita üretimi
js/ai.js        rakipler; oyuncuyla aynı hamleleri kullanır, sisin arkasını görmez
js/models.js    figürler, şehirler, ağaçlar: hepsi kodla üretilir
js/board.js     3B çizim, kamera, dokunma, canlandırma
js/panels.js    panellerin metni, doğrudan kural tablolarından
js/main.js      ekranlar ve tur akışı
js/hex.js  js/rng.js  js/tags.js  js/audio.js  js/save.js
vendor/three/   three.js r180 (MIT)
fonts/          Grenze Gotisch ve Alegreya Sans (SIL OFL)
```

Kurallar çizimden ayrıdır: her hamle durumu değiştirir ve olanların listesini
döndürür, tabla da bu listeyi canlandırır. Rakiplerin kendi aralarında yüzlerce
oyun oynayabilmesi ve dengenin ölçülebilmesi bu sayede mümkün.

## Test ve denge

```bash
npm install        # yalnızca tarayıcı testleri için
npm test           # kurallar, oynanış, ekran boyutları (yan yana çalışır)
npm run balance    # rakipler birbiriyle oynar, kim ne kadar kazanıyor
npm run icons      # simgeleri yeniden üret
npm run sw         # dosya değişince çevrimdışı listeyi güncelle
```

Dört krallıklı 240 oyunluk ölçümde krallıkların kazanma oranı %20 ile %28
arasında. İki krallıkta Gümüşorman %67 ile hâlâ önde.
