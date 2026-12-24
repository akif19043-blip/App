# Fusion Squad (deneme sürümü)

Piksel kahramanlarla takım savaşı. Kahramanlar kendileri dövüşür; oyuncu güçleri seçer.
Farklı elementten iki güç **arka arkaya** kullanılırsa birleşir (15 birleşim). Birleşim vurduktan sonra ikinci kahraman kendi gücünü de yapar
(Cole + Finn: önce Fire Tornado, ardından Healing Gale takımı iyileştirir). Oyun yazıları İngilizce, ekran yatay.
**Perfect:** ilk gücün vurduğu anda ikinci karta basılırsa (kartın çevresindeki çerçeve altın olunca) birleşim de ikinci kahramanın kendi gücü de %50 daha güçlü olur. Sayıları `savas.js` içindeki `TAM`. Auto Perfect yapmaz ve her güçten sonra 1 saniye bekler (`OTO`).
**Zayıflık:** her düşmanın bir zayıf elementi var (`veri.js`, `DUSMAN` içindeki `zaaf`); o elementten gelen vuruş %50 daha çok acıtır (`AYAR.zaaf`).
Füzyonda iki elementten birinin tutması yeter. Lava Forge baştan sona buza, Frost Peak ateşe zayıf.
**Mega Fusion:** 5. bölümden sonra açılır. Füzyonlar göstergeyi doldurur (Perfect iki kutu); dolunca yapılan füzyonun ardından üçüncü bir element gelirse Mega çıkar.
20 Mega var, her element kendi etkisini katar (`veri.js`: `MEGA`, `MEGA_ETKI`, `AYAR.mega`). Yalnız gücü değil gösterisi de ayrı: `mega.js`.
**Zor mod:** 30. bölüm geçilince haritada Hard sekmesi açılır. Aynı bölümler `BOLUM` listesinde 31-60 olarak durur; düşman gücü `ZOR`, her dünyanın kuralı `KURAL` listesinde:
Swift (hızlı), Shielded (kalkanlı), Revenge (biri düşünce ötekiler sertleşir), Burning (yakar), Healing (iyileşir), Undead (bir kez kalkar). Boss iki yardımcıyla gelir.
**Zorluk:** hedef, ilk 30 bölümde ortalama 4, Zor modda 7-10 yenilgi. `node piksel/arac/denge.cjs bolum` deneme botlarıyla ölçer; bölüm gücü `veri.js`, `BOLUM` içindeki `g`.
Legendary kahramanlar aynı rolde ötekilerden belirgin güçlü olmalı; testlerde kontrolü var.
16 kahraman, 6 dünya, 30 bölüm, 6 boss var. 10. bölümden sonra bitmeyen mod (Endless Tower) açılır; sayıları `veri.js` içindeki `AYAR.kule`.
**Kule bonusları:** başta ve her bosstan sonra üç karttan biri seçilir (`BONUS`, 18 tane). Rekorun yarısına kadarki dalgalar atlanır, onların bonusları başta seçilir. Ölçmek için: `node piksel/arac/denge.cjs kule`.
Bu tarayıcı sürümü fikri denemek içindir; asıl hedef Roblox. Gerçek para yok.
Her gün bir hediye ve üç görev gelir (**Daily**); sayıları `veri.js` içindeki `AYAR.gunluk`. Gün atlayan kaldığı yerden devam eder.

## Dosyalar
| Dosya | İş |
|---|---|
| `veri.js` | Bütün sayılar: kahramanlar, birleşimler, düşmanlar, bölümler, ödüller |
| `savas.js` | Savaş kuralları. Ekranı bilmez, aynı tohumla hep aynı sonucu verir; Roblox sunucusuna taşınacak kısım |
| `gunluk.js` | Günlük hediye (7 günlük döngü) ve günlük görevlerin kuralları; gün oyuncunun kendi saatine göre değişir |
| `kayit.js` | Kaydın alanları, bozuk değerlerin temizlenmesi, **yedek kodu** (`FS1-…`). Yeni kayıt alanı eklenecekse yalnız buradaki `ALAN` listesine yazılır |
| `cizim.js` | Piksel çizim motoru: iskelet, duruşlar, silahlar, ışık |
| `gorunus.js`, `yaratik.js` | Kahramanların ve düşmanların görünüşü |
| `sahne.js`, `efekt.js` | Arka planlar; güç ve birleşim efektleri |
| `mega.js` | Sekiz Mega Fusion gösterisi (ejder, anka, meteor, kara delik, yumruk, çekiç, kılıç, top) |
| `ses.js`, `ikon.js` | Kodla üretilen ses, müzik ve ikonlar |
| `oyun.js`, `index.html` | Ekranlar, dokunma, kayıt |
| `arac/denge.cjs` | Zorluk ölçer: dört deneme botu oyunu baştan sona oynar |
| `arac/kod.cjs` | Arkadaşların yedek kodunu okur: nereye gelmişler, en çok nerede yenilmişler |

Test: `node --test piksel/test/*.mjs`

## Roblox klasörü
**Şu an bilerek geride.** Roblox sürümü en sona kaldı; her değişikliği iki yerde yapmamak için `roblox/` klasörü 43e5915 kaydındaki kurallarda duruyor.
Bu yüzden `esit.mjs` şimdi çalıştırılırsa geçmez. Tarayıcı sürümü bitince önce `cevir.mjs`, sonra `Savas.luau` güncellenecek ve test yeniden geçecek.

`roblox/ortak/` içindeki iki dosya Roblox'a taşınacak ilk parçalar: `Veri.luau` (sayılar) ve `Savas.luau` (kurallar).
`Veri.luau` elle değişmez; `veri.js` değişince `node piksel/roblox/cevir.mjs` yeniden üretir.
`roblox/test/esit.mjs` aynı 270 maçı iki dilde oynatıp olay olay karşılaştırır (bir Luau çalıştırıcısı ister: `LUAU=...`).
Roblox Studio içinde henüz denenmedi. Ekran, kayıt ve çok oyunculu kısım daha yazılmadı.

## Yeni kahraman eklemek
1. `gorunus.js` içine görünüşünü yaz (saç, yüz, kıyafet, silah türü).
2. `veri.js` içindeki `KADRO` listesine elementini, canını ve gücünü ekle.
3. Gücün özel hareketi olacaksa `oyun.js` içindeki `durum` ve `gucFx` bölümlerine ekle.
Geniş silahlıysa `oyun.js` başındaki `IRI` listesine de ekle; `AYAR.surum` bir artarsa eski kayıtlar hediye elmas alır (yazısı `AYAR.haber`).
Birleşimler elemente bağlı olduğu için yeni kahraman var olan 15 birleşimi kendiliğinden kullanır.

## Takvim
| Zaman | Hedef |
|---|---|
| Ocak 2027 | Deneme sürümünü oynayıp fikri netleştirmek, kuralları Luau'ya taşımak (kurallar taşındı) |
| Şubat | Roblox'ta savaş, ekranlar, kayıt |
| Mart | Yeni kahramanlar ve bölümler; oyun mart sonunda hazır |
| Nisan | Arkadaşlarla deneme, düzeltme |
| Mayıs | Çıkış |
| Haziran–Temmuz | Yedek süre ve güncellemeler |

Roblox için gerekenler: Windows ya da Mac bilgisayar (Roblox Studio) ve yayın için hesap doğrulaması.
