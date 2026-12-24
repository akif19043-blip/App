# Dövüş oyunu kuralları

Kullanıcıyla basit Türkçe konuş. Yapılacaklar ve durum `PLAN.md` dosyasında.

Bu oyun `dovus/` klasöründe yaşar. Deponun geri kalanı ayrı bir oyundur (Dörtyol).
Kullanıcı istemedikçe `dovus/` dışındaki dosyaları değiştirme.

## Çalışma şekli

- Aşamaları sırayla yap. Bir aşama bitince `PLAN.md` dosyasını güncelle ve dur.
- Hata bildirilince önce sebebini bul ve söyle, sonra düzelt. Başka şeyi değiştirme.
- Karakterler, isimler ve logo özgün olacak. Başka oyunlardan alma.

## Teknik kurallar

- Vite + TypeScript + Three.js.
- Dövüş mantığı saniyede 60 sabit adımla çalışır ve çizimden ayrıdır. Mantık kodu
  Three.js veya DOM kullanmaz; böylece testler tarayıcısız çalışır.
- Süreler saniye değil kare (1/60 sn) olarak yazılır.
- Karakterler state machine kullanır: idle, walk, jump, crouch, attack, block, hit,
  knockdown, win.
- Her saldırının startup, active, recovery, hasar ve geri itme değerleri tek bir ayar
  dosyasında durur. Bu sayıları başka yere yazma.
- Bilgisayar rakip (`src/game/ai.ts`) yalnızca tuşlara basar ve oyuncuyu `reaction` kare gecikmeyle
  görür. Zorluk ayarları da aynı ayar dosyasındadır. Ayar değişince `npm test` dengeyi denetler.
- Hitbox ve hurtbox basit kutulardır. Fizik motoru kullanma.
- Klavye, dokunmatik ve yapay zekâ aynı girdi sistemini kullanır. Dövüş mantığı
  girdinin nereden geldiğini bilmez.
- Dövüş, olan biteni `fight.events` ile bildirir (vuruş, savrulma, düşme). Ses, kıvılcım ve titreme
  yalnızca bunu dinler; dövüşü değiştirmez. Donma ise dövüşün parçasıdır (`fight.frozen`).
- Sesler `public/sounds/` içindedir ve `sound/build.py` ile üretilir; WAV dosyalarını elle değiştirme.
- Dövüşçü modelleri `public/models/` içindedir ve `blender/` betikleriyle üretilir. GLB
  dosyalarını elle değiştirme; betiği değiştirip yeniden üret (`blender/README.md`).
- Telefon yetişemezse görüntü `src/render/quality.ts` ile kademe kademe sadeleşir; dövüş hızı değişmez.
- Kullanıcı oyunu claude.ai'deki özel bir sayfadan da oynar. Bir aşama bitince `npm run build` ile
  `dist/` üret ve aynı sayfayı güncelle. Sayfada dış adres ve `blob:` için fetch çalışmaz.
- Dışarıdan alınan her şeyin kaynağı ve lisansı `CREDITS.md` dosyasına yazılır. Depo herkese
  açık; dosyayı paylaşmaya izin vermeyen kaynakları ekleme.
- Hedef: telefonda, yatay ekranda 60 FPS.
