# Mahalle Potası

Tarayıcıda çalışan 3B sokak basketbolu oyunu. Dörtyol'dan bağımsızdır.
Çizim Three.js r160 (MIT), canlandırma GSAP 3.15.1 (standart ücretsiz lisans). Fizik, modeller, dokular ve sesler kodun içinde üretilir.

Çalıştırmak için: `python3 -m http.server -d basket` ve ardından <http://localhost:8000>.

- Atış: ekrana dokunup yukarı çek ve bırak (fareyle de olur). Çekiş uzadıkça top hızlanır, sağa sola kaydırınca yön değişir. Duraklat: Esc veya P.
- **60 saniye**: skor modu. **Mahalle turu**: 12 bölüm. **Eşek**: iki kişi tek telefonda ya da bilgisayara karşı.

| Dosya | İş |
| --- | --- |
| `fizik.js` | Top, çember, pano, engel ve rüzgâr; çizimden bağımsız |
| `bolumler.js` | Mahalle turunun bölümleri |
| `sahne.js` | Mahalle, pota, file, toplar, seyirciler |
| `oyun.js` | Modlar, girdi, kamera, ses, kayıt |
| `index.html` | Arayüz |

Test: `node --test basket/test/fizik.test.mjs` (her bölümün her noktasından basket atılabildiğini de denetler).
