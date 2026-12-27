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
  knockdown, rise, win, dash, backdash, throw (atan), held (tutulan); bitirişte dizzy (sallanır), finale (bitirişi yapan) ve kaybedenin
  float, spin, reel, adrift, buried, jolt, slip durumları. Bunlarda yeri `src/game/finale.ts` hesaplar.
- Her saldırının startup, active, recovery, hasar ve geri itme değerleri tek bir ayar
  dosyasında durur. Bu sayıları başka yere yazma.
- Bilgisayar rakip (`src/game/ai.ts`) yalnızca tuşlara basar ve oyuncuyu `reaction` kare gecikmeyle
  görür. Zorluk ayarları da aynı ayar dosyasındadır; `habit`
  tekrarlanan harekete ne kadar alıştığıdır. Ayar değişince `npm test` dengeyi denetler.
  Menüde kolay, normal, orta ve zor vardır; `expert` (Usta) ve `champion` (Şampiyon) yalnızca turnuvadadır.
  Oyuncu türleri ve kazanma oranını ölçen işlev `tests/players.ts` içindedir. Kolay ve zor hiç alışmaz (`habit` 0).
- Öğretici `src/game/lesson.ts`, turnuva `src/game/tournament.ts` içindedir; ikisi de ekranı bilmez. Yazıları `src/ui/coach.ts`,
  kaydı `src/ui/progress.ts`, rakiplerin yerleri `src/ui/roster.ts` (`HOMES`) içindedir. Öğretici dövüşün kurallarını değiştirmez;
  yalnızca kombo adımında değen vuruşun donmasını uzatır.
- Yatay telefonda maç başlarken iki dövüşçü de düğmelerin arasında kalır: `src/render/framing.ts`. Düğme eklenir veya büyürse
  `TouchControls.covered` onu da ölçmeli.
- Güçler: bir yön + Özel. Hangi yönde ne çıktığı ve kendi kombosu `config.ts` (`CHARACTERS`: `powers`, `combo`), adları `src/ui/roster.ts`,
  hareketi `blender/motion.py` (`POWERS`) içindedir; vuruş kareleri iki dosyada aynı olmalı. Hepsi aynı dolmayı harcar (`spendsSpecial`).
  Yerinde duran güç (duvar, tuzak, girdap, kar), hızı 0 olan bir atıştır: `delay` ısınma süresi, `seek` rakibin yerini bulma, `stops` atılanı
  söndürme, `solid` geçit vermeme. Aynısı ikinci kez yapılınca ilki kaybolur. Vuruşun öbür etkileri de `config.ts` alanlarıdır: `lifts`, `evades`,
  `behind`, `reflects`, `roots`, `slows`, `counters`, `armours`; süren etkiler dövüşçünün `rooted`, `slowed` ve `armour` sayaçlarıdır.
  Rakibin bir gücü ne zaman seçeceği `src/game/ai.ts` (`USES`) içindedir. Görüntüleri `src/render/powers.ts` (Kor'unki `blaze.ts`) kurar, rengi
  `src/render/element.ts` verir. Yeni güç: `config.ts`, `ai.ts`, `motion.py`, `powers.ts`, `src/audio/cues.ts`, `roster.ts`.
- Fırlatmanın kuralları `src/game/throw.ts`, kareleri `config.ts` (`THROW`, `THROWS`), hareketi `blender/motion.py` (`THROWS`, `HELD`)
  içindedir; iki dosyadaki kareler aynı olmalı. Görünüş dövüşçüye göre değişir, süre ve hasar hepsinde aynıdır.
- Hitbox ve hurtbox basit kutulardır. Fizik motoru kullanma.
- Klavye, dokunmatik, yapay zekâ ve internetteki rakip aynı girdi sistemini kullanır. Dövüş mantığı
  girdinin nereden geldiğini bilmez.
- Dövüş, olan biteni `fight.events` ile bildirir (vuruş, savrulma, düşme). Ses, kıvılcım ve titreme
  yalnızca bunu dinler; dövüşü değiştirmez. Donma ise dövüşün parçasıdır (`fight.frozen`).
- Yakın plan, kararma ve ağır çekim `src/render/cinema.ts` içindedir ve yalnızca maçın o anki karesinden hesaplanır.
  Ağır çekim yalnızca raunt bittikten sonra olur; dövüş sürerken hız hiç değişmez.
  Telefonda "hareketi azalt" açıksa kamera hareketi hep kapalıdır.
- Özel hareketin ışığı (`src/render/glow.ts`) ve yerden kalkanlar (`src/render/litter.ts`) dövüşü yalnızca okur. Işık sayısı hiç
  değişmez; değişirse telefon oyun ortasında takılır.
- Bitirişin kuralları `src/game/finale.ts` ve `match.ts` (`chance`, `finale`) içinde, kareleri `config.ts` (`FINALES`) içindedir;
  hareketi `blender/motion.py` (`FINALES`), görüntüsü `src/render/acts/` (her bitirişe bir dosya; seçeni `src/render/finales.ts`). İki dosyadaki kareler aynı olmalı.
  Bitiriş, oyuncunun K.O. ile kazandığı her raunttan sonra yapılabilir ve sonucu değiştirmez. Kansızdır.
- Kıyafet renkleri `src/render/outfits.ts` içindedir. İlk renk dövüşçünün kendi dosyasındaki (`blender/kor.py` gibi) `dyes` ile aynı olmalı.
- Deri ve demir parçalar `blender/armor.py` ile kurulur. Kıyafetin pürüz dokusunda iki renk payı (kırmızı ve mavi) birden doluysa orası
  metaldir; parlaklığını `src/render/outfits.ts` verir ve renk seçimi orayı değiştirmez. Parçaları `blender/gear.py` hazırlar, desenleri `blender/ornament.py` çizer.
- Yakın plan malzeme (gözenek, tene işleyen ışık, göz parıltısı, kenar ışığı, parlayan kor) `src/render/surface.ts` içindedir. Neyin ne olduğunu
  modelin köşelerindeki `_KIND` söyler (`blender/build.py`: ten, ışıyabilir, göz, dokuma); bu bilgisi olmayan eski model eskisi gibi çizilir.
  Çok doygun ateş ve buz rengi kendiliğinden parlar (`embers = True`), Özel dolunca daha çok. Kabartma süsler `blender/ornament.py` ile çizilir.
- Yüz (`src/render/face.ts`), sallanan kumaş (`src/render/sway.ts`) ve yorgun duruş yalnızca görünüştür.
  Kumaşın nasıl sallanacağını kemiğin adı söyler (`Coat`, `Panel`, `Pony`, `Scarf`, `Gale` gibi); yeni ad gelirse `sway.ts` içine de yazılır.
  Dövüşçülerin duruşu ve vuruşu farklı görünür, ama vuruş kareleri ve süreleri `blender/motion.py` içinde hepsinde aynıdır.
- Sesler `public/sounds/` içindedir ve `sound/build.py` ile üretilir; WAV dosyalarını elle değiştirme.
- Müzikler `public/music/` içindedir, `sound/music.py` ile üretilir. Döngü süreleri orada ve `src/audio/music.ts`
  içinde aynı olmalıdır.
- Dövüşçü modelleri, yüz resimleri, dövüş yerleri ve logo `blender/`, `arena/`, `logo/` betikleriyle üretilir.
  `public/` içindekileri elle değiştirme; betiği değiştirip yeniden üret (`blender/README.md`).
- Yeni dövüşçü: `config.ts` (`CHARACTERS`, özel hareketi, bitirişi), `src/ui/roster.ts`, `src/render/outfits.ts`, `blender/<ad>.py` ve `blender/roster.py` içindeki liste.
  Turnuva altı dövüşçüye göredir; yedincisi gelirse `TOURNAMENT` da uzar, `HOMES` içine yeri yazılır.
  Yeni yer: `src/render/arena.ts` (`ARENA_IDS`), `src/ui/roster.ts`, `src/render/litter.ts` (`GROUNDS`), `arena/<ad>.py` (kurulum örneği `arena/gol.py`, bitkili olanı `arena/orman.py`, denizli olanı `arena/sahil.py`, bayraklı ve uçurumlu olanı `arena/avlu.py`, kumlu ve şimşekli olanı `arena/gece.py`). Testler eksik dosyayı söyler.
- Bir yerin önde duran yapıları ayrı, saydam bir resimdir (`ad-on.webp`); kamera kayınca arkadakinin önünden geçer. Ateş
  (`src/render/braziers.ts`) ve bayrak (`src/render/banners.ts`) resimdeki çanak ve demirlerin üstünde durur: yerleri `arena/temple.py` ile aynı olmalı.
- Gerçek 3D yer (`json` içinde `solid`; Yanardağ Eteği dışında hepsi) `arena/bake.py` ile üretilir: gök resimdir, zemin ve yapılar `ad.glb` içindedir, ışık
  dokuya işlenmiştir (`ad-zemin.webp`, `ad-yapi.webp`). Yer başına en çok 30 bin üçgen; dövüş alanı düz ve boş kalır (testler denetler).
  Zemin dokusunun saydamlığı yansımadır: yapılar buzun altında ters çizilir; yavaş telefonda `quality.ts` (`mirror`) kapatır.
  Ormanda (`nature: 'forest'`) zemin yansıtmaz; aynı saydamlık orada ışıyan oymaların payıdır. Bitkiler `arena/plants.py` ile kurulur, oyuna
  uzaklıklarına dikilmiş saydam levhalar olarak girer (`ad-yaprak.webp`); süzülen ışık demetlerinin yeri `arena/orman.py` (`BEAMS`) içindedir.
  Sahilde (`nature: 'sea'`) aynı saydamlık suyun derinliğidir: deniz düz bir yüzeydir, dalgayı, köpüğü ve parıltıyı `src/render/sea.ts` çizer.
  Denizin yüksekliği, güneşin yönü ve dökülen sular `arena/sahil.py` içinden `json` dosyasına yazılır.
  Avluda (`nature: 'high'`) zemin yansıtmaz. Bayrakları, flamaları, kayan bulutları ve dönen çarkı `src/render/wind.ts` çizer; yerleri `arena/avlu.py`
  içinden `json` dosyasına yazılır. Çark bir yaprak levhasıdır (`hung: 2`), ortasında döner.
  Çölde (`nature: 'desert'`) zemin yansıtmaz. Çakan şimşeği, direklerdeki kıvılcımı, parlak yıldızları ve süzülen kumu `src/render/storm.ts` çizer; yerleri
  `arena/gece.py` içinden gelir. Şimşek göz yormasın diye saniyede en çok üç kez parlayabilir (test denetler). Işık eklenmez, parıltı dokuların üstündedir.
- Menü (`src/ui/menu.ts`) dövüşü bilmez, yalnızca olay bildirir; ekranlar arası akış `src/main.ts` içindedir.
- İnternetten maç `src/net/` içindedir. İki telefon yalnızca tuşları yollar ve aynı maçı kendisi işletir (`rollback.ts`): karşının
  tuşu gecikirse tahmin edilir, tutmazsa maç geri sarılıp düzeltilir. Bu yüzden `src/game/` aynı tuşlarla hep aynı sonucu vermeli:
  orada saat, `Math.random` veya cihaza göre değişen bir şey kullanma. Olaylar `echo.ts` ile bir kez gösterilir.
  Maç yalnızca iki telefonda da `src/game/` ve `src/net/` aynıysa başlar (`__RULES__`, `vite.config.js`); biri değişince iki telefona da yeni APK gerekir.
- Oda sunucusu `sunucu/` içindedir (Cloudflare Worker), adresi `src/net/server.ts` dosyasındadır. Oyunu bilmez, iki telefonu buluşturur.
  Denemek için: `sunucu/` içinde `npm install`, `npm run dev`, `npm test`; oyunu `npm run dev` ile `?oda=ws://127.0.0.1:8787` ekleyerek aç.
  İnternetten maç claude.ai sayfasında çalışmaz, düğmesi orada görünmez. Ekranları `src/ui/friend.ts` içindedir.
- Android projesi `android/` içindedir. Oyun değişince `npm run android` ile içine kopyalanır (Node 24 ister).
  İmza anahtarı, parola ve APK depoya girmez.
- Telefon yetişemezse görüntü `src/render/quality.ts` ile kademe kademe sadeleşir; dövüş hızı değişmez.
- Kullanıcı oyunu claude.ai'deki özel bir sayfadan da oynar. Bir aşama bitince `npm run build` ile
  `dist/` üret ve aynı sayfayı güncelle. Sayfada dış adres ve `blob:` için fetch çalışmaz.
- Dışarıdan alınan her şeyin kaynağı ve lisansı `CREDITS.md` dosyasına yazılır. Depo herkese
  açık; dosyayı paylaşmaya izin vermeyen kaynakları ekleme.
- Hedef: telefonda, yatay ekranda 60 FPS.
