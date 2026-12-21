# Pota Kahramanları

Tarayıcıda çalışan, özel güçlü kahramanlarla 3'e 3, 2'ye 2 ya da 1'e 1 oynanan basket oyunu. Kurulum yok: `index.html` bir web sunucusundan açılır.

| Dosya | Görevi |
|---|---|
| `mac.js` | Maçın kuralları: hareket, şut çubuğu, smaç, blok, çalma, top, süreler. Çizimden bağımsız. |
| `kahramanlar.js` | Altı kahraman, özellikleri, güçleri ve auraları |
| `ai.js` | Bilgisayar oyuncuları |
| `gorsel.js` | Görüntü altyapısı: ışık taşması, zemin yansıması, gökyüzü, ortak malzeme |
| `model.js` | Blok karakterler, yüzleri ve hesaplanan hareketleri |
| `arena.js` | Çatı sahası, potalar, seyirci, şehir |
| `efekt.js` | Güç efektleri |
| `ses.js`, `ikon.js` | Üretilen sesler, düğme simgeleri |
| `oyun.js`, `index.html` | Ekranlar, kontroller, kamera |
| `three.min.js` | Three.js r160 (MIT) |

Test: `node --test kahraman/test/mac.test.mjs`

Karakterler, takımlar ve güçler özgündür; gerçek oyuncu, takım ya da lig markası kullanılmaz.
