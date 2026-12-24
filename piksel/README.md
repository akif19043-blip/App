# Fusion Squad (deneme sürümü)

Piksel kahramanlarla takım savaşı. Kahramanlar kendileri dövüşür; oyuncu güçleri seçer.
Farklı elementten iki güç **arka arkaya** kullanılırsa birleşir (15 birleşim). Oyun yazıları İngilizce, ekran yatay.
16 kahraman, 6 dünya, 30 bölüm, 6 boss var. 10. bölümden sonra bitmeyen mod (Endless Tower) açılır; sayıları `veri.js` içindeki `AYAR.kule`.
Bu tarayıcı sürümü fikri denemek içindir; asıl hedef Roblox. Gerçek para yok.

## Dosyalar
| Dosya | İş |
|---|---|
| `veri.js` | Bütün sayılar: kahramanlar, birleşimler, düşmanlar, bölümler, ödüller |
| `savas.js` | Savaş kuralları. Ekranı bilmez, aynı tohumla hep aynı sonucu verir; Roblox sunucusuna taşınacak kısım |
| `cizim.js` | Piksel çizim motoru: iskelet, duruşlar, silahlar, ışık |
| `gorunus.js`, `yaratik.js` | Kahramanların ve düşmanların görünüşü |
| `sahne.js`, `efekt.js` | Arka planlar; güç ve birleşim efektleri |
| `ses.js`, `ikon.js` | Kodla üretilen ses, müzik ve ikonlar |
| `oyun.js`, `index.html` | Ekranlar, dokunma, kayıt |

Test: `node --test piksel/test/*.mjs`

## Roblox klasörü
`roblox/ortak/` içindeki iki dosya Roblox'a taşınacak ilk parçalar: `Veri.luau` (sayılar) ve `Savas.luau` (kurallar).
`Veri.luau` elle değişmez; `veri.js` değişince `node piksel/roblox/cevir.mjs` yeniden üretir.
`roblox/test/esit.mjs` aynı 270 maçı iki dilde oynatıp olay olay karşılaştırır (bir Luau çalıştırıcısı ister: `LUAU=...`).
Roblox Studio içinde henüz denenmedi. Ekran, kayıt ve çok oyunculu kısım daha yazılmadı.

## Yeni kahraman eklemek
1. `gorunus.js` içine görünüşünü yaz (saç, yüz, kıyafet, silah türü).
2. `veri.js` içindeki `KADRO` listesine elementini, canını ve gücünü ekle.
3. Gücün özel hareketi olacaksa `oyun.js` içindeki `durum` ve `gucFx` bölümlerine ekle.
Geniş silahlıysa `oyun.js` başındaki `IRI` listesine de ekle; `AYAR.surum` bir artarsa eski kayıtlar hediye elmas alır (yazısı `oyun.js` sonunda).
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
