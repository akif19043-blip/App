# Mahalle Potası

Tarayıcıda çalışan 3B sokak basketbolu oyunu. Dörtyol'dan bağımsızdır.
Çizim Three.js r160 (MIT), canlandırma GSAP 3.15.1 (standart ücretsiz lisans). Fizik, saha, dokular ve sesler kodun içinde üretilir. Seyircilerin modelleri ve hareketleri [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) arşivinden (MIT, `LISANS-rocketbox.md`); yalnız kızın tişört rengi değiştirildi, dosyalar küçültüldü.

Çalıştırmak için: `python3 -m http.server -d basket` ve ardından <http://localhost:8000>.

- Atış: ekrana dokunup yukarı çek ve bırak (fareyle de olur). Çekiş uzadıkça top hızlanır, sağa sola kaydırınca yön değişir. Duraklat: Esc veya P.
- **60 saniye**: skor modu. **Mahalle turu**: 12 bölüm. **Eşek**: iki kişi tek telefonda ya da bilgisayara karşı.

| Dosya | İş |
| --- | --- |
| `fizik.js` | Top, çember, pano, engel ve rüzgâr; çizimden bağımsız |
| `bolumler.js` | Mahalle turunun bölümleri |
| `sahne.js` | Mahalle, pota, file, toplar, kedi |
| `insan.js` | Seyirciler: kim nerede durur, topa bakma, sevinme |
| `insanlar.js` | Seyirci modelleri ve hareket verisi (üretilmiş dosya, elle düzenlenmez) |
| `oyun.js` | Modlar, girdi, kamera, ses, kayıt |
| `index.html` | Arayüz |

Test: `node --test basket/test/fizik.test.mjs` (her bölümün her noktasından basket atılabildiğini de denetler).
