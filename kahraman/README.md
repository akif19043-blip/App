# Hoop Heroes (Pota Kahramanları)

Tarayıcıda çalışan, özel güçlü kahramanlarla 3'e 3, 2'ye 2 ya da 1'e 1 oynanan basket oyunu. Yatay ekranda oynanır, oyun içi yazılar İngilizcedir. Kurulum yok: `index.html` bir web sunucusundan açılır.

| Dosya | Görevi |
|---|---|
| `mac.js` | Maçın kuralları: hareket, şut çubuğu, smaç, blok, çalma, top, süreler. Çizimden bağımsız. |
| `kahramanlar.js` | Altı kahraman, özellikleri, güçleri ve auraları |
| `ai.js` | Bilgisayar oyuncuları |
| `gorsel.js` | Görüntü altyapısı: ışık taşması, zemin yansıması, gökyüzü, ortak malzeme |
| `model.js` | Ortak biçim yardımcıları ve takım renkleri |
| `insan.js` | İnsan karakterler: beden, forma, basketçi hareketleri, topa uzanan eller |
| `kisiler.js` | Karakter modelleri, dokuları, hareket kayıtları ve seyirci resimleri (üretilmiş veri) |
| `arena.js` | Çatı sahası, potalar, seyirci, şehir |
| `efekt.js` | Güç efektleri |
| `ses.js`, `ikon.js` | Üretilen sesler, düğme simgeleri |
| `oyun.js`, `index.html` | Ekranlar, kontroller, kamera |
| `three.min.js` | Three.js r160 (MIT) |

Zorluk üç kademedir (Easy, Normal, Hard; varsayılan Easy). `oyun.js` içindeki `zorAyar`, oyuncuya verilen yardımı (`M.kolay`) ve rakibin gücünü (`M.zor`) birlikte ayarlar. Saha ölçüleri `mac.js` içindeki `SAHA`, `PZ` ve `UC` değerlerinden gelir; arena kendini bunlara göre çizer.

Test: `node --test kahraman/test/mac.test.mjs`

İnsan modellerinin ve hareket kayıtlarının kaynağı ve lisansı: [LISANS-modeller.md](LISANS-modeller.md)

Kahramanlar, takımlar ve güçler özgündür; gerçek oyuncu, takım ya da lig markası kullanılmaz.
