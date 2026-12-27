# Dövüşçüleri ve dövüş yerlerini yeniden üretme

Oyunu oynamak için buna gerek yok. Hazır dosyalar `public/` içinde.
Bu adımlar yalnızca görünüşü veya animasyonları değiştirmek için.

`dovus/` klasöründe, bir kez:

```sh
python3 -m venv /tmp/dovus/venv
/tmp/dovus/venv/bin/pip install bpy==5.3.1 numpy pillow fonttools brotli
/tmp/dovus/venv/bin/pip download --no-deps -d /tmp/dovus/anny anny==0.6.2
unzip -q /tmp/dovus/anny/anny-*.whl -d /tmp/dovus/anny/x
for p in ara3d-data@1.4.0 aframe-enviropacks@0.10.0; do
  mkdir -p /tmp/dovus/${p%@*} && npm pack --pack-destination /tmp/dovus/${p%@*} $p
  tar xzf /tmp/dovus/${p%@*}/*.tgz -C /tmp/dovus/${p%@*}
done
```

Dövüşçüler ve yüz resimleri (sona ad yazılırsa yalnızca o üretilir, örnek: `kor`):

```sh
/tmp/dovus/venv/bin/python blender/build.py /tmp/dovus/anny/x/anny/data/mpfb2 /tmp/dovus/ara3d-data/package/assets public/models /tmp/dovus/ara
/tmp/dovus/venv/bin/python blender/portraits.py /tmp/dovus/ara public/portraits
```

Yanardağ Eteği (çekim çeyrek saat kadar sürer; ilk komutun sonuna `0.25` yazılırsa iki dakikalık küçük bir deneme çıkar):

```sh
/tmp/dovus/venv/bin/python arena/render.py /tmp/dovus/aframe-enviropacks/package /tmp/dovus/yer yanardag
/tmp/dovus/venv/bin/python arena/build.py /tmp/dovus/yer public/arenas
```

Gerçek 3D yerler (`gol`, `orman`, `sahil`, `avlu` ve `gece`; her biri yarım saat kadar sürer). `yapi`, `zemin` ve `isik` 4'er GB bellek ister:
15 GB'lık bilgisayarda `isik` öbürleri bitince koşar. `oyun` en son çalışır.
`gol` dışındakilerde bölümler ikişer ikişer koşar (`gok` ile `yaprak`, sonra `zemin` ile `yapi`, sonra `isik`); 24, 26, 16, 16 ve 40 örnek yeter.
Sona `0.5 8` yazılırsa birkaç dakikalık küçük bir deneme çıkar; o zaman `oyun` bölümüne de `0.5` yazılır.

```sh
yer() { /tmp/dovus/venv/bin/python arena/bake.py /tmp/dovus/aframe-enviropacks/package /tmp/dovus/gol gol "$@"; }   # öbürleri için: /tmp/dovus/orman orman, /tmp/dovus/sahil sahil, /tmp/dovus/avlu avlu, /tmp/dovus/gece gece
yer gok 1 48 & yer zemin 1 32 & yer yapi 1 32 & wait
yer isik 1 64 && yer oyun 1 && cp /tmp/dovus/gol/oyun/* public/arenas/
yer bak 1 12 0,5 3,7   # pişirmeden hızlı bakış: oyundaki kameranın x ve z yeri
yer yapi 1 24 basamak,sutun   # küçük düzeltmeden sonra yalnızca bu yüzeyler (ardından yine `oyun`)
```

| Dosya | İçindeki |
|---|---|
| `kor.py`, `poyraz.py`, `derya.py`, `toprak.py`, `simsek.py`, `ayaz.py` | Altı dövüşçünün her biri: vücut, yüz, saç, kıyafet, renk |
| `roster.py` | Altı dövüşçünün listesi |
| `person.py` | Altısının ortak ten, dövme, saç ve kumaş ayarları |
| `gear.py` | Hazır giysi parçaları: kemer, çizme, kolluk, dizlik, omuzluk, bandaj |
| `detail.py` | Yakın plan ayrıntıları: saç çizgisi, kaş, kol kası, damar, kalın yaka ve kol ağzı |
| `armor.py` | Deri ve demir parçalar: kemer, kayış, toka, perçin, kolluk, omuzluk, kabartmalı levha, dizlik, diken, yırtık önlük, çizme koncu |
| `ornament.py` | Kabartma ve işlemelerin desenleri: alev, kar tanesi, kristal, yıldırım, taş oyma, dalga, rüzgâr; formülle çizilir, hazır resim değildir |
| `wardrobe.py` | Kıyafet ve saç parçalarını vücuda giydirme |
| `drape.py` | Kumaşı bedene dökme: gerçek kırışıklar (dövüşçü başına bir dakika kadar) |
| `motion.py` | Animasyonların pozları ve süreleri; her dövüşçünün stili `STYLES`, bitirişi `FINALES`, fırlatması `THROWS`, tutulanın hareketi `HELD`, güçleri ve kombosu `POWERS` içinde |
| `slim.py` | GLB'yi küçültme: hiç değişmeyen animasyon kanallarını, düz giden hareketin ara karelerini, yüz ve el biçimlerinde oynamayan noktaları atma; sayıları kısaltma |
| `hands.py` | Parmakları yumruk yapma ve açma |
| `makehuman.py` | İnsan verisini okuma |
| `fighters.py`, `geometry.py`, `texture.py`, `rig.py` | Dövüşçü temeli, yüz ifadeleri (`FACES`), sallanan kemikler; ağ, doku ve iskelet araçları |
| `build.py` | Hepsini birleştirip GLB yazma |
| `portraits.py` | Seçim ekranındaki yüz resimleri |
| `../arena/render.py` | Yanardağ Eteği sahnesi |
| `../arena/temple.py` | Yanardağ Eteği'nin taş yapıları: döşeme, taç kapı, duvar, sütun, zincir, ön taşlar |
| `../arena/build.py` | Yanardağ Eteği çekimini oyuna hazırlama: kesit, küçük resim, ışık, önde duran yapılar |
| `../arena/gol.py` | Donmuş Göl: gök, dağlar, buz ve taş malzemeleri, zemin, bütün yapılar, ışıklar, pus |
| `../arena/orman.py` | Sonbahar Ormanı: gök, uzak orman, kabuk ve taş malzemeleri, zemin ve dökülmüş yapraklar, ulu ağaç, kökler, mühür, dikili taşlar, bitkilerin yeri, ışıklar, pus |
| `../arena/sahil.py` | Gün Batımı Sahili: gök, adalar, mozaik döşeme, suyun derinliği, batık sütunlar, kemerler, istiridye, palmiyeler, ışıklar, pus |
| `../arena/avlu.py` | Terk Edilmiş Avlu: gök, bulut denizi, doruklar, döşeme ve uçurum, köprü, kapı ve çark, kemerler, rüzgâr kuleleri, ağaç, bayrakların ve bulutların yeri, ışık, pus |
| `../arena/gece.py` | Yıldızlı Çöl: gök, Samanyolu, fırtına bulutları, kum tepeleri, döşeme ve takımyıldızlar, taş çember, bakır halkalar ve direkler, kayalar, kokerbum ağaçları, şimşeklerin ve kıvılcımların yeri, ışık, pus |
| `../arena/plants.py` | Yaprak, dal, eğrelti, ot ve sarmaşık |
| `../arena/solid.py` | 3D yerlerin araçları: gürültü, ızgara yüzeyler, malzeme yazma, dokuya dizme, oyunun hafif modeli |
| `../arena/bake.py` | 3D yerin ışığını dokulara işleme ve `public/arenas/` dosyalarını yazma |
| `../logo/build.py` | Logo ve uygulama simgesi |
