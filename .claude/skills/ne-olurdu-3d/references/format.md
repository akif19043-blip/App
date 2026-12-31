# Hikâye dosyası

İçindekiler: genel · kadro · sahne · oyuncu · kamera · dünyalar ve ışık · eşyalar · efektler · yazılar · sesler

Zamanlar aksi yazılmadıkça sahnenin 0..1 oranıdır. Uzunluklar metre. Kahraman ~2 m boyundadır.
Eksenler: x sağ, y kameradan uzağa (arka plan +y'de), z yukarı. Varsayılan kamera -y'de durur.
`render.py` yazım hatalarını baştan söyler ve geçerli seçenekleri listeler.

## Genel

```json
{"baslik": "...", "boyut": [1280,720], "fps": 24, "ornek": 8, "altyazi": true,
 "muzik": "gizem", "muzik_ses": 0.32, "anlatici": {"model":"fahrettin","hiz":1.08,"perde":1.0},
 "kadro": {...}, "sahneler": [...]}
```
Dikey video: `[720,1280]`. Full HD: `[1920,1080]` (yaklaşık iki kat süre). `ornek` kenar yumuşaklığıdır (6 hızlı, 12 pürüzsüz). `fps: 12` anime gibi
kesik hareket verir ve iki kat hızlıdır.

## Kadro

`"ad": {"base": "kahraman|insan|uzayli", ...değişiklikler}`

| Alan | Değer |
|---|---|
| hair | alev, filiz, diken (kahraman) · kisa, uzun, topuz, dagin, kel (insan) · null |
| skin, hair_color, brow, iris, top, trim, pants, shoes, scarf | renk; scarf null olabilir |
| top_style | uzun, kisa, atlet |
| muscle | 0..1 kas · scale: boy çarpanı (çocuk 0.7, dev 1.6) · eye: göz boyu |
| beard, glasses, helmet | true (helmet: cam uzay başlığı) |
| ses | `{"model":"fettah","hiz":1,"perde":0.8}`: düşük perde kalın ses |

## Sahne

```json
{"id":"gun5", "dunya":"sehir", "dunya_ayar":{}, "isik":"gunduz", "sure":3, "tohum":7,
 "anlat":"Cümle." , "ses_bas":0.15, "bekle":0.12,
 "oyuncular":[], "esyalar":[], "kamera":{}, "efektler":[], "yazilar":[], "sesler":[],
 "muzik":"epik", "gecis":"ac|karart|ikisi", "parlama":0.75, "vinyet":0.5}
```
Süre, konuşmadan çıkar; `sure` yalnızca daha uzunsa etkilidir. Konuşmasız sahnede `sure` yazın.
`anlat` metin, ya da satır listesi: `[{"metin":"Kim o?","kim":"zorg"}, {"metin":"...","okunus":"...","dosya":"ses/1.wav","ara":0.3}]`.
`kim` varsa o karakterin sesiyle okunur. `muzik` yazılınca sonraki sahnelerde de sürer
(gizem, epik, gergin, komik, sakin, yok). `tohum` değişince binalar/kayalar farklı dizilir.

## Oyuncu

```json
{"kim":"kahraman", "ad":"ikiz", "yer":[0,0], "yon":0, "git":[4,0], "git_t":[0,0.6], "yumusak":true,
 "hareket":[[0,"yuru"],[0.6,"sasir"]], "duygu":[[0,"normal"],[0.6,"saskin"]], "kas":[0.3,0.9],
 "kameraya":0.45, "bakis":[0,0], "bas":[0,0,0], "konusuyor":true, "ruzgar":0.3, "gorunum":{"top_style":"atlet"}, "ayar":{}}
```
- `yon`: 0 kameraya bakar, 90 ekranın sağına, 180 arkasını döner. `git` varsa yön kendiliğinden gelir.
- `yer` üçüncü sayı alabilir (havada/uzayda). `ad`, aynı kişiden iki tane koyarken gerekir.
- `kameraya` 0..1: kafayı kameraya çevirir. `bas`: ek [eğilme, yatma, dönme] derecesi.
- `konusuyor`: ağız o sahnedeki konuşmayla oynar.

**Hareketler** — günlük: dur, konus, anlat, yuru, kos, otur (48 cm'lik bir şeye), yere_otur, yat, comel,
isaret, yukari_bak, kol_kavustur, omuz_silk, el_salla, yemek, tut, yorgun, sasir, zafer. Antrenman/dövüş: gard, yumruk, antrenman,
tekme, sinav, mekik, agirlik, zipla, guc_topla, durdur (tek elle durdurma), savrul (geri uçup düşer). Hava: inis, uc, suzul, dus.
`ayar`: `hit` (yumruk/tekme/inis temas anı 0..1), `hiz` (antrenman/sinav/mekik), `yukseklik` (zipla/inis), `havada` (yere_otur, metre).
`agirlik` sahnenin 2/3'ünde kaldırmayı bitirir; elindeki nesne için eşyada `"elde":"kahraman.RL"`.

**Duygular**: normal, havali, kararli, kizgin, mutlu, kahkaha, saskin, korku, uzgun, aci, yorgun, supheli, uyku, guc (parlayan gözler)

## Kamera

Hazır: `{"kadraj":"yakin","hedef":"kahraman","az":18,"el":6,"hareket":"yaklas","miktar":1,"uzaklik":3,"kay":[0,0,0],"lens":45,"yatik":0,"takip":true}`
- kadraj: burun, yakin, orta, boy, genis, epik. `az`: sağdan (+) / soldan (-) açı. `el`: yükseklik açısı; eksi değer kahramanı büyütür.
- hareket: yaklas, uzaklas, don, sag, sol, yuksel, alcal, carp (ani yakınlaşma), sabit.

Serbest: `{"konum":[[x,y,z],[x,y,z]], "bak":[[x,y,z],[x,y,z]], "lens":28}`: iki ya da daha çok nokta arasında yol alır.
Dış mekânlarda gökyüzü için alçak konum + 26-32 lens en iyisi. Kamera +y'ye bakmalı; dünyaların arkası boştur.

## Dünyalar ve ışık

| dunya | Ayar (`dunya_ayar`) | Not |
|---|---|---|
| sehir | yikik, araba | Yol x -5..5 arası boş |
| uzayli_gezegen | zemin, zemin2, kristal, kule, ay [x,y,z,r] | |
| gemi | gezegen (dunya, mars, buz, lav), gezegen_r/x/z | Pencere y=11'de |
| uzay | gezegen, gezegen_r, gezegen_yer | Zemin yok: suzul, uc, dus |
| cayir | koy | Köy evleri ve tepeler |
| spor_salonu | torba | Duvar y=9.75, sütunlar x=0, ±3.1, ±6.2 |
| oda | | Duvar y=5.85 |
| col | | |
| bosluk | renk, duvar | Düz renk: şema, liste, şaka |

`isik`: gunduz, gunbatimi, gece, uzay, mor, zehir, alarm, soguk, ic. İnce ayar: `"isik_ayar":{"fog_rng":[10,80,0.8],"sky":["#...","#..."]}`.
Gökyüzünde güneş/ay: `"isik_ayar":{"disc_dir":[-0.3,1,0.35],"disc_size":0.035}`.

## Eşyalar

`{"tip":"kaya","yer":[0,0,0],"olcek":1,"renk":"#...","git":[..],"git_t":[0,1],"ivme":true,"hiz":[0,0,90],"donus":[0,0,0],"salin":0.1,"bas":0.3,"son":0.9,"elde":"kahraman.R"}`

Tipler: kaya, halter, kutu, bank, tabela, ekran, ufo (`isin`), roket (`ates`), gulle, meteor, enerji, kase, telefon,
araba, krater (yerde), duvar_krateri (duvarda). `elde`: R, L ya da RL (iki el arası). `bas`/`son` görünme aralığı.
`vurus:{"hiz":2.6,"guc":0.3,"yon":[0.8,0.6,0]}`: nesne, aynı `hiz`daki antrenman yumruklarıyla sarsılır.

## Efektler

`{"tip":"toz","t":0.3,"yer":[0,0,0],"guc":1,"renk":"#..."}`

3D: toz, sok (şok halkası; `dik`), moloz (`yon`, `adet`, `renkler`), yuzen_tas, aura (`kim`), simsek (`kim`), yagmur, yol (hız çizgileri).
2D: sarsinti (`sure` saniye), hizcizgi (`sure`, `merkez`), flas, negatif (tek karelik anime darbesi).

## Yazılar

`{"s":"{1..30}. gün","stil":"etiket","yer":[0.12,0.1],"t":[0.1,0.9],"renk":"#ffd35c","olcek":1,"yatik":-6}`: stil etiket, orta, buyuk, dev.
`{1..30}` sayaç olarak artar; başlıkta kullanmayın, ilk saniyede yanlış sayı okunur. `yer` ekran oranıdır (yazının ortası). Alt %15'i altyazıya bırakın.

## Sesler

`[[0.3,"patlama"],[0.5,"vinn",0.6]]` = [an, ad, ses düzeyi]. Adlar: vinn, yumruk, patlama, adim, pop, cin, yuksel, enerji, simsek,
alarm, ufo, dusus, gulme, cam.
