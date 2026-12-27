# Dövüş Oyunu: Plan

Three.js ile telefon için 1'e 1 dövüş oyunu. Teknik kurallar `CLAUDE.md` dosyasında.

**Şu anki durum:** Aşama 1-13 bitti. Aşama 14 (arkadaşınla internetten maç) sunucu hesabını bekliyor. Aşama 17 ve 18 (altı dövüşçünün güçleri ve komboları) yapıldı. Kullanıcı görünüş için altı adımlık kendi sırasını verdi (Aşama 16). 1. adım (Kor) onaylandı. 2. adım (öbür beş dövüşçü) de onaylandı. 3. adımda dövüş yerleri gerçek 3D oluyor: Donmuş Göl, Sonbahar Ormanı, Gün Batımı Sahili ve Terk Edilmiş Avlu onaylandı, Yıldızlı Çöl yapıldı ve kullanıcının bakması bekleniyor. Beğenirse son yer olan Yanardağ Eteği yapılır.

## Oyun

- 3D görüntü, 2D hareket: sağ-sol, zıplama, eğilme
- Karakterler, isimler ve logo tamamen özgün. Oyunun adı: **Altı Güç** (Claude'un önerisi; kullanıcı değiştirebilir)
- Telefon yatay tutulur, hedef 60 FPS

## Aşamalar

| Aşama | Ne yapılacak | Bitti sayılması için | Durum |
|---|---|---|---|
| 1 | Kutu karakterler, hareket, yumruk, tekme, blok | İki karakter dövüşebiliyor | Bitti |
| 2 | Can barı, raunt, süre, rakip | Baştan sona maç oynanıyor | Bitti |
| 3 | Dokunmatik tuşlar, telefon testi | Telefonda akıcı çalışıyor | Bitti |
| 4 | Gerçek modeller ve animasyonlar | Kutular yerine dövüşçüler var | Bitti (öne alındı) |
| 5 | Kombo, özel hareket, ses, efekt | Vuruşlar güçlü hissettiriyor | Bitti |
| 6 | Menü, 6 dövüşçü, 6 yer, Android | Uygulama telefona kuruluyor | Bitti |
| 7 | Zorluk, yeni tekmeler, yer seçimi, müzik | Yalnızca tekmeye basmak yetmiyor | Bitti |
| 8 | Sinema ve darbe: K.O., özel, tanıtım, düşüp kalkma | Vuruşlar ve K.O. film gibi görünüyor | Bitti |
| 9 | Canlı dövüşçüler ve joystick | Dövüşçüler canlı duruyor, her biri kendi stiliyle dövüşüyor | Bitti |
| 10 | Gerçekçi görünüş: cilt, kumaş, özel hareketin ışığı, düşüşte toz ve kar, ek kıyafet renkleri | Dövüşçüler daha gerçek görünüyor | Bitti |
| 11 | Kansız bitiriş hareketleri | Son vuruştan sonra her dövüşçünün kendi bitirişi var | Bitti |
| 12 | Tutma, fırlatma ve atılma | Blokta bekleyen rakip fırlatılabiliyor; kombo tuşlarına ezbere basmak ortada yetmiyor | Yapıldı |
| 13 | Denge, öğretici, turnuva | Yeni oynayan da öğreniyor; 5 rakibi yenen kupa alıyor | Bitti |
| 14 | Arkadaşınla internetten maç | İki telefon oda koduyla aynı maçı oynuyor | Yapılıyor |
| 15 | Ayrıntılı dövüşçüler: saç, kas, deri, kıyafet | Dövüşçüler yakından da gerçek duruyor, telefonda yine 60 FPS | Kor yapıldı; devamı Aşama 16'da |
| 16 | Yeni görünüş: dünya, vücut ve kıyafet, efekt | Oyun baştan sona daha görkemli duruyor, telefonda yine 60 FPS | Yapılıyor (2. adım, öbür beş dövüşçü: bakılması bekleniyor) |
| 17 | Kor'un güçleri ve kendi kombosu; daha kısa bekleme, sık dolan Özel, uzun tutma | Kor öbürlerinden farklı dövüşüyor | Yapıldı |
| 18 | Öbür beş dövüşçünün güçleri ve komboları | Altı dövüşçünün altı ayrı tarzı var | Yapıldı, oynanması bekleniyor |
| 19 | Güç çubuğu, kombodan kurtulma, son koz | Geride kalan da maçı çevirebiliyor | Aşama 16'dan sonra |

Bir aşama, kullanıcı oynayıp onaylamadan bitmiş sayılmaz. Onaysız sonrakine geçilmez.

## Aşama 1: Kutu karakterlerle hareket ve vuruş

- [x] Vite + TypeScript + Three.js kurulumu
- [x] Saniyede 60 sabit adımlı oyun döngüsü, çizimden ayrı
- [x] Ortak girdi sistemi ve klavye
- [x] Hareket: yürüme, zıplama, eğilme, rakibe dönme, arena sınırı, iç içe geçmeme
- [x] State machine
- [x] Yumruk, tekme, blok; değerler tek ayar dosyasında
- [x] Hitbox ve hurtbox; istenince gösterme
- [x] Vuruş ve hasar testleri
- [x] Oyunu açma ve tuş anlatımı

Açmak için `dovus/` klasöründe: `npm install`, sonra `npm run dev`. Testler: `npm test`.

Kullanıcı oyunu kurmadan, claude.ai üzerindeki özel bir sayfadan da açabiliyor. Oyun aynı oyundur.

| Tuşlar | Hareket | Yumruk | Tekme | Blok | Özel | Tut |
|---|---|---|---|---|---|---|
| Oyuncu 1 | A / D, W zıpla, S eğil | J | K | L | Ş | H |
| Oyuncu 2 | Ok tuşları | I | O | P | Ğ | U |

Esc duraklatır. Oyuncu 2 tuşları yalnızca "2 kişi oyna" seçilince çalışır.
Hitbox kutuları ayarlardaki "Çarpışma kutuları" ile görünür.

Eğilirken Tekme alçak tekme, zıplarken Tekme uçan tekme atar. Yumruk ve özel yalnızca ayakta yapılır.

## Aşama 2: Maç

- [x] Can barı ve 99 saniye süre
- [x] 3 rauntluk maç (2 alan kazanır) ve K.O. ekranı
- [x] Kolay, orta, zor rakip; insan gibi tepki gecikmesi
- [x] Maç başında ve sonunda zorluk seçimi; aynı klavyede 2 kişi de oynanabiliyor
- [x] Maç, süre ve rakip testleri

Süre bitince canı çok olan rauntu alır. Berabere biten raunt kimseye yazılmaz, tekrar oynanır.

Rakip, oyuncunun yaptığını kolayda 30, ortada 23, zorda 18 kare geç görür (0,5 / 0,4 / 0,3 saniye).
Bütün ayarları `src/game/config.ts` içindeki `AI` bölümündedir. Rakip bütün dövüşçülerle oynayabilir.

## Aşama 3: Telefon

- [x] Solda yön; sağda yumruk, tekme, blok ve özel tuşları
- [x] Aynı anda birden fazla parmak; parmak kaldırılmadan başka tuşa kayabiliyor
- [x] Ekranda FPS (sürenin altında)
- [x] Yavaş telefonda görüntü kendiliğinden sadeleşiyor
- [x] Aynı Wi-Fi'daki telefondan açma anlatımı
- [ ] Gerçek telefonda FPS ölçümü (kullanıcı onayladı ama sayıyı henüz söylemedi)

Telefon dik tutulunca oyun üstte, düğmeler altta durur.

**Telefondan açmak (aynı Wi-Fi):**

1. Bilgisayarda `dovus/` klasöründe `npm install`, sonra `npm run phone` yaz.
2. Çıkan yazıda `Network:` satırındaki adresi bul. Örnek: `http://192.168.1.20:4173/`
3. Telefon aynı Wi-Fi'dayken bu adresi telefonun tarayıcısına yaz.
4. Açılmazsa bilgisayarın güvenlik duvarı sorusuna "izin ver" de. Misafir Wi-Fi'ı kullanma.

Bilgisayardaki pencere açık kaldıkça oyun telefonda çalışır. Kapatmak için Ctrl+C.

## Aşama 4: Modeller

Mixamo kullanılmadı. İki dövüşçü, serbest (CC0) insan verisinden bu proje için yapıldı.
Böylece kullanıcının dosya indirmesi gerekmedi ve karakterler özgün kaldı.
Kaynaklar `CREDITS.md`, üretim adımları `blender/README.md` dosyasında.

- [x] İki özgün dövüşçü: Kor (turuncu) ve Poyraz (yeşil)
- [x] Her durum için animasyon: bekleme, yürüme, zıplama, eğilme, yumruk, tekme, blok, darbe, yere düşme, kazanma
- [x] GLB dosyaları telefon için küçük: her dövüşçü yaklaşık 1,4 MB
- [x] Animasyonlar saldırı sürelerine uyuyor; süre `config.ts` içinde değişirse animasyon da uyar

## Aşama 5: His

- [x] 3 vuruşluk kombo, her karaktere 1 özel hareket
- [x] Vuruşta kısa donma, ekran titremesi, parçacık efekti
- [x] Ticari kullanıma izin veren sesler; kaynaklar `CREDITS.md` dosyasında
- [x] Rakip de kombo ve özel hareket yapıyor; zorluk ayarı yeniden ölçüldü

**Kombo:** yumruk, yumruk, tekme. İkinci tuş yalnızca ilk yumruk değerse kroşeye, üçüncüsü döner
tekmeye dönüşür. Üçü birden 23 can götürür. İlk vuruş bloklanırsa rakip sonrakileri de bloklayabilir.

| Karakter | Özel hareket | Hasar |
|---|---|---|
| Kor | Ateş Yumruğu: ileri atılıp yanan yumruğunu saplar | 15 |
| Poyraz | Rüzgâr Dalgası: uzağa giden bir dalga iter; üstünden atlanabilir | 13 |

Özel, raunt başında boştur ve 7 saniyede dolar (Aşama 17'den beri 3 saniyede; hasarlar da orada değişti). Can çubuğunun altındaki ince çubuk sarı olunca hazırdır.
İki özel hareket de bloklanabilir.

Sesler `sound/build.py` ile üretilir.

## Aşama 6: Uygulama

- [x] Logo, ana menü, dövüşçü ve yer seçimi, ayarlar, duraklatma, maç sonu ekranı
- [x] 6 dövüşçü, her birinin kendi özel hareketi, sesi ve zafer duruşu
- [x] 6 dövüş yeri: 4 gerçek fotoğraf, 2 gerçek taş taramalarıyla kurulmuş sahne
- [x] Dövüşçüler gerçekçi: gerçek cilt, saç ve kumaş dokuları, durdukları yerin ışığı ve gölgesi
- [x] Capacitor ile Android projesi (`android/`)
- [x] Kurulum dosyası (APK) derlendi; adım adım anlatım `KURULUM.md` dosyasında
- [ ] Gerçek telefona kurma ve oynama (kullanıcı yapacak)

| Dövüşçü | Güç | Özel hareket | Hasar | Nasıl kaçılır |
|---|---|---|---|---|
| Kor | Ateş | Ateş Yumruğu: uzaktan atılır | 15 | Blok |
| Poyraz | Rüzgâr | Rüzgâr Dalgası: uzağa gider | 13 | Blok, üstünden zıpla |
| Derya | Su | Dev Dalga: yavaş ve geniş | 13 | Blok, üstünden zıpla |
| Toprak | Kaya | Yer Sarsıntısı: kısa menzil, ağır | 15 | Blok, zıpla, uzak dur |
| Şimşek | Yıldırım | Yıldırım Tekmesi: en hızlı atılış | 13 | Blok |
| Ayaz | Buz | Buz Kıymığı: uzun süre dondurur | 14 | Blok, eğil |

Yumruk, tekme ve kombo altısında da aynıdır.

APK depoya konmaz; `KURULUM.md` içindeki adımlarla yeniden derlenir. Mağazaya koymak için ayrıca imzalı
sürüm gerekir; bu aşamada yok.

Yerler: Sonbahar Ormanı, Gün Batımı Sahili, Donmuş Göl, Terk Edilmiş Avlu, Yıldızlı Çöl, Yanardağ Eteği.

## Aşama 7: Zorluk, yeni tekmeler, müzik

- [x] Orta zorluk: rakip aynı hareketi tekrar edene alışıyor (testi var)
- [x] Kolay ve zorun zorluğu aynı kaldı: aynı oyuncularla ölçüldü, en büyük fark 9,5 puan
- [x] Uçan tekme ve alçak tekme; altı dövüşçüde de animasyonu var
- [x] Rakip üç seviyede de yeni tekmeleri kullanıyor ve savunuyor; dövüşçülerin dengesi yeniden ölçüldü
- [x] Yer seçiminde 6 yer yatay telefonda tek satırda, dövüşçüler başından ayağına görünüyor
- [x] Menü ve dövüş müziği; ayarlarda ayrı müzik sesi; kaynaklar `CREDITS.md` dosyasında
- [x] Testler, yeni APK

| Tekme | Nasıl yapılır | Hasar | Nasıl kaçılır |
|---|---|---|---|
| Uçan tekme | Zıplarken Tekme | 9 | Blok; alçak tekmenin üstünden geçer |
| Alçak tekme | Eğilirken Tekme | 6 | Blok, üstünden zıpla; ayaktaki yumruğun altından geçer |

**Alışma:** ortadaki rakip son hareketleri aklında tutar. Aynı hareket tekrarlanınca onu bekler, bloklar ve
karşılık verir. Oyuncu hareketini değiştirince beklemeyi bırakır. Tepki süresi değişmedi.

Orta zorlukta kazanma oranı, oyuncu başına 150 maç:

| Oyuncu | Önce | Sonra |
|---|---|---|
| Yalnızca tekme (5 ayrı zamanlama) | %0 - %100 | %0 - %41 |
| Yalnızca yumruk | %61 | %25 |
| Yalnızca alçak tekme | yoktu | %11 |
| Hep yumruk-yumruk-tekme | %99 | %100 |

Son satır o zaman bilinen eksikti: kombo tuşlarına hiç durmadan basan oyuncu ortayı yeniyordu. Aşama 12'de düzeltildi.

Denge: bilgisayar kendisiyle oynatıldı; her dövüşçü maçlarının %44 ile %55 arasını kazanıyor.

**Müzik:** duraklatınca ve uygulamadan çıkınca susar, ayarlarda çalmaya devam eder. Dosyalar `sound/music.py` ile üretilir.

Bu aşamada yok: Google Play için imzalı sürüm, her dövüşçüye ayrı yumruk ve tekme.

## Aşama 8: Sinema ve darbe

- [x] K.O. anında yaklaşık 1 saniye ağır çekim ve yakın kamera; "K.O." yazısı bundan sonra çıkar
- [x] Özel hareket başlarken yarım saniyeden kısa yakın plan ve kararan arka plan; dövüş durmaz, rakip ekranda kalır
- [x] Maç başında her dövüşçünün tanıtım duruşu; dokununca veya tuşa basınca geçilir
- [x] Başa, karna ve bacağa ayrı darbe animasyonu; vuruşun değdiği yüksekliğe göre seçilir
- [x] Kombonun son vuruşu yere düşürür; yerdeyken ve kalkarken vurulamaz
- [x] Telefonda "hareketi azalt" açıksa kamera hareketleri kapalı; ayarlarda "Kamera hareketi" seçeneği
- [x] Zorluk (fark en çok 10 puan) ve dövüşçü dengesi (%40-%60) önce ve sonra ölçüldü
- [x] Testler, yeni APK

**Düşme:** yumruk-yumruk-tekmenin son tekmesi bloklanmazsa rakibi yere düşürür. Düşen yaklaşık 1 saniyede kalkar;
bu sürede vurulamaz ve tuşları işlemez. Bloklanan tekme düşürmez.

**Darbe:** yumruk başa, tekme karna, alçak tekme bacağa değer. Eğilenin karnına giden tekme başına gelir.

**Hareketi azalt:** açıkken yakın plan ve titreme hiç olmaz; ağır çekim ve kararma kalır. Aynısı ayarlardaki
"Kamera hareketi" ile de kapatılır. Raunt bitince dokunmatik düğmeler çekilir ki düşeni kapatmasın.

Kazanma oranı, oyuncu başına 160 maç (15 ayrı oyuncu, 3 zorluk). En büyük fark 10 puan:

| Oyuncu | Orta önce | Orta sonra | Zor önce | Zor sonra |
|---|---|---|---|---|
| Yalnızca tekme (en iyi zamanlama) | %39 | %36 | %39 | %36 |
| Yalnızca yumruk | %24 | %14 | %1 | %1 |
| Hep yumruk-yumruk-tekme | %99 | %96 | %69 | %63 |
| Tekme ve alçak tekme karışık | %85 | %91 | %23 | %24 |
| Uzaktan özel | %39 | %37 | %37 | %39 |

Bunun için ortadaki rakibin alışma ayarı 0,90'dan 0,85'e indi. Bilinen eksik sürüyor: kombo tuşlarına hiç durmadan
basan oyuncu ortayı hâlâ yeniyor.

Denge: bilgisayar kendisiyle oynatıldı; her dövüşçü maçlarının %44 ile %54 arasını kazanıyor.

Kullanıcı telefonda 60 FPS'in üstünü gördü. Yeni efektler yeni çizim eklemez: kamera yaklaşır, arka plan fotoğrafı karartılır.

## Aşama 9: Canlı dövüşçüler ve joystick

- [x] Ayarlarda "Hareket: Oklar / Joystick"; joystick parmağın değdiği yerde çıkar
- [x] Yüz: göz kırpma, vurulunca acı, saldırırken sert bakış, kazanınca gülümseme
- [x] Eller: blokta, tanıtımda, kazanınca ve bazı vuruşlarda parmaklar açılır
- [x] Kuşak, saç, etek ve geniş kollar hareketle sallanır (fizik motoru yok); Poyraz'ın kol hatası düzeldi
- [x] Her dövüşçünün bekleyişi, yumruğu ve tekmesi kendine ait; süre ve hasar aynı
- [x] Can %25'in altına inince yorgun duruş ve nefes nefese yüz; dövüşçünün gücü değişmez
- [x] Zayıf telefonda kademe kademe kapanma
- [x] Testler, yeni APK

| Dövüşçü | Bekleyiş | Yumruk | Tekme |
|---|---|---|---|
| Kor | Omuzlarını sallar | Ağır düz yumruk | Öne saplama |
| Poyraz | Açık eliyle havada daire çizer | Avuç darbesi | Yan tekme |
| Derya | Elleri dalga gibi iner çıkar | Alttan savrulan el tersi | Yay çizen tekme |
| Toprak | Ağır ağır soluk alır | Yukarıdan inen balyoz | Topukla itme |
| Şimşek | Parmak uçlarında seker | Öndeki elle hızlı çakma | Kırbaç gibi yan tekme |
| Ayaz | Bir eli arkasında, kıpırdamaz | Kılıç gibi düz el | Eller arkada düz tekme |

Yumruk hepsinde 18, tekme 32 karedir ve aynı karede değer; dövüş kuralları ve bilgisayar rakip değişmedi.

**Zayıf telefon:** görüntü yetişmezse önce çözünürlük düşer, sonra sallanma, en son yüz ve el hareketleri kapanır.

Kullanıcı bu sürümde 120 FPS gördü; hedef 60 olduğu için yeni efektlere yer var.

## Aşama 10: Gerçekçi görünüş

- [x] Cilt: gözenek, renk değişimi, hafif ter parlaklığı
- [x] Kumaş: dokuma, gerçek kırışık, solma ve paçada toz
- [x] Kor'un saçındaki kara benekler ve Şimşek'in ceketindeki leke düzeldi
- [x] Özel hareketin ışığı iki dövüşçüye ve yere vuruyor; her dövüşçünün kendi rengi
- [x] Ağır düşüşte yere göre yaprak, kar, kum, toz veya kül kalkıyor
- [x] Her dövüşçüye 2 ek kıyafet rengi; seçim ekranında görünüyor ve hatırlanıyor
- [x] Zayıf telefonda kademe kademe kapanma
- [x] Testler, yeni APK

| Dövüşçü | Kendi rengi | Ek renkler | Özelin ışığı |
|---|---|---|---|
| Kor | Turuncu | Koyu kırmızı, Kül grisi | Turuncu |
| Poyraz | Turkuaz | Gece moru, Kum rengi | Yeşilimsi turkuaz |
| Derya | Mavi | Mercan, Yosun yeşili | Mavi |
| Toprak | Toprak | Kot mavisi, Kömür | Kehribar |
| Şimşek | Sarı | Kırmızı, Mor | Sarı |
| Ayaz | Buz beyazı | Gece siyahı, Çam yeşili | Açık mavi |

Kırışıklar gerçek kumaş hesabından gelir. Hesap yalnızca model üretilirken yapılır; oyunda fizik motoru yoktur ve
ayrıntılar resmin içinde olduğu için telefona ek yük bindirmez. Kıyafet rengi de oyunda boyanır, ek dosya inmez.

Vuruş süreleri, hasar ve bilgisayar rakip değişmedi.

## Aşama 11: Bitiriş hareketleri

Kansız ve özgün. Kullanıcı 6 fikri de onayladı. Önce Kor'unki, sonra öbür 5'i yapıldı.

- [x] Raundu kazandıran vuruştan sonra 3 saniye süre: rakip sallanır, "Son söz senin!" yazar, Özel düğmesi parlar
- [x] Kor'un bitirişi: Sıcak Hava
- [x] Bitirişi geçme: ekrana dokununca veya bir tuşa basınca
- [x] Alev ve el çırpma sesleri
- [x] Testler, yeni APK
- [x] Düzeltildi: tuşlara hızlı basınca "Son söz senin!" yazısı görünmeden bitiriş başlıyor ve hemen geçiliyordu
- [x] Öbür 5 bitiriş, yeni sesleri (dönen rüzgâr, gök gürültüsü, parmak şıklatma, buzda kayma, çiçek) ve testleri
- [x] Kullanıcının isteğiyle bitiriş yalnızca maçın sonunda değil, kazanılan her rauntta yapılabiliyor
- [x] Kullanıcı bitirişleri denedi ve sonraki aşamayı onayladı
- [ ] Poyraz'ın bitirişinde telefonda FPS ölçümü (kullanıcı sayıyı henüz söylemedi)

| Dövüşçü | Bitiriş | Ne olur? | Durum |
|---|---|---|---|
| Kor | Sıcak Hava | Yere yumruk atar, rakibin çevresinde ateşten bir halka yanar. Sıcak hava rakibi balon gibi kaldırır. Kor ellerini çırpınca ateş söner. Rakip, isli ve dumanı tüten halde yere düşer. | Yapıldı |
| Poyraz | Topaç | Rüzgâr rakibi topaç gibi döndürür; yerdeki yaprak, kar veya kum da döner. Poyraz tek parmağıyla rüzgârı durdurur. Başı dönen rakip birkaç adım sendeler ve devrilir. | Yapıldı |
| Derya | Gelgit | Bir dalga rakibi ekranın kenarına götürür. Sonra su çekilir ve rakibi Derya'nın ayaklarının önüne geri bırakır. | Yapıldı |
| Toprak | Bahçıvan | Ayağını yere vurur, rakip beline kadar toprağa gömülür. Başında küçük bir çiçek açar. Toprak çiçeği beğenip başını sallar. Rakip, başında çiçekle gömülü kalır. | Yapıldı |
| Şimşek | Geç Gelen Gök Gürültüsü | Bir ışık gibi rakibin yanından geçer ve arkasını döner. Önce hiçbir şey olmaz. Üç parmağıyla sayar, sonra yıldırım düşer, gürültü gelir ve rakip isli halde devrilir. | Yapıldı |
| Ayaz | Buz Pisti | Parmağını şıklatır, yer buz olur. Rakip kayar, çırpınır ve düşer. Ayaz buzda süzülüp selam verir. | Yapıldı |

**Nasıl çalışır:**

1. Süre, raundu kazandıran her K.O.'dan sonra verilir; hangi vuruşla kazanıldığı fark etmez. Maç bitmediyse rakip sonraki rauntta ayağa kalkar. Süre bitince kazanılan rauntta ve ikisi birden düşünce verilmez.
2. Özel'e basılırsa bitiriş oynar. Basılmazsa rakip olağan biçimde düşer. Özel çubuğunun dolu olması gerekmez.
3. Tuş K.O. anında basılıysa sayılmaz; bırakıp yeniden basmak gerekir. Yazı çıkınca basılan hatırlanır, bitiriş yazı okunacak kadar durduktan sonra başlar.
4. Bilgisayar kazanırsa bitiriş yapmaz. İki kişilik oyunda kazanan oyuncu yapabilir.
5. Bitirişin ilk 2 saniyesi geçilmez; sonra dokununca geçilir ve rakip olduğu yerde düşer. Gömülen rakip gömülü kalır.

Hasar, vuruş süreleri ve bilgisayar rakip değişmedi. Bilgisayarda yapılan ölçümde bir bitiriş karesinin çizimi, sıradan dövüş karesinden en çok 1,4 kat uzun sürdü (Topaç).
Telefon yetişemezse görüntü kendiliğinden sadeleşir. Telefondaki FPS'e kullanıcı bakacak. Dövüşçü dosyaları, animasyon kareleri seyreltilerek toplam 1 MB küçüldü.

## Aşama 12: Tutma, fırlatma ve atılma

- [x] Fırlatma, yeni Tut düğmesi ve klavye tuşları
- [x] İleri ve geri atılma; oklarla, joystick'le ve klavyeyle
- [x] Kor'un fırlatması; kullanıcı beğendi
- [x] Öbür 5 dövüşçünün kendi fırlatması
- [x] Bilgisayar rakip fırlatıyor, atılıyor ve fırlatılmaktan kurtulmaya çalışıyor; kolayda çok az
- [x] Denge: kombo tuşlarına hiç durmadan basan oyuncu ortada maçların en çok yarısını kazanıyor (testi var)
- [x] Testler, yeni APK
- [ ] Kullanıcı 6 fırlatmayı telefonda denedi ve beğendi

| Hareket | Nasıl yapılır | Ne olur? |
|---|---|---|
| Fırlatma | Yakındayken Tut | 12 hasar; blok durdurmaz. Boşa giderse kısa süre açıkta kalınır |
| Kurtulma | Tutulunca çeyrek saniye içinde Tut | İkisi de geri itilir, hasar olmaz |
| Atılma | Aynı yöne iki kez hızlı basmak | İleri 1,25 metre, geri 1,1 metre. Sırasında vurulabilir |

Süre, hasar ve rakibin düştüğü uzaklık altısında da aynıdır; yalnızca görünüş ve yön değişir:

| Dövüşçü | Fırlatma | Ne olur? | Rakip nereye düşer? |
|---|---|---|---|
| Kor | Omuzdan Aşırma | Sırtını döner, rakibi omzunun üstünden yere vurur. | Arkasına |
| Poyraz | Rüzgâr Gülü | Bileğinden tutup yol verir; rakip havada pervane gibi döner. | Arkasına |
| Derya | Aşan Dalga | Geriye yatar, ayağıyla rakibi üstünden aşırır. | Arkasına |
| Toprak | Kaya | Rakibi başının üstüne kaldırır, bir an tutar, yere çarpar. | Önüne |
| Şimşek | Çakan Çelme | Yere çöküp döner, ayaklarını yerden keser; rakip havada geriye takla atar. | Önüne |
| Ayaz | Tek El | Bir eli arkasında, tek eliyle ve bir bacağıyla devirir. | Önüne |

**Fırlatmayı ne durdurur?** Zıplamak, geri atılmak veya daha önce başlamış bir vuruş. Vurulan, düşen veya
kalkan rakip tutulamaz. Fırlatarak da K.O. yapılır: rakip kalkar, sallanır ve bitiriş yapılabilir.

**Ortadaki rakip** artık komboyu da öğrenir. Aynı komboyu iki kez görünce sonuna kadar bloklar, sonra karşılık verir.
Hep tutmaya çalışanı da öğrenir. Oyuncu hareketlerini karıştırınca şaşırır.

Orta zorlukta kazanma oranı. "Önce" sütunu oyuncu başına 60, "Sonra" sütunu 60-300 maçtır:

| Oyuncu | Önce | Sonra |
|---|---|---|
| Durup hep yumruk-yumruk-tekme basan (30 ayrı zamanlama) | ölçülen ikisi %88 ve %98 | %0 - %22 |
| Üstüne yürüyerek hep yumruk-yumruk-tekme basan (8 ayrı zamanlama) | ölçülen biri %100 | %15 - %48 |
| Her vuruşu tam zamanında basan | %78 | %11 |
| Yalnızca tutan | yoktu | %0 |
| Komboyu, bloğu, tutmayı ve alçak tekmeyi karıştıran | yoktu | %95 |

Kolay ve zor için alışma ayarı değişmedi; aynı oyuncularla ölçülen en büyük fark 11 puan. Bilinen eksik: kombo tuşlarına
hiç durmadan basan oyuncu **zorda** hâlâ çok kazanıyor (%45 - %95). Değiştirmek kullanıcının kararıdır.

Denge: 6 fırlatma da yapıldıktan sonra bilgisayar kendisiyle oynatıldı (3000 maç); her dövüşçü maçlarının %47 ile %55 arasını kazanıyor.

Eski vuruşların hasarı ve süresi, bitirişler ve dövüş yerleri değişmedi. Yeni ağır efekt eklenmedi.

## Aşama 13: Denge, öğretici, turnuva

- [x] Ortadaki rakip uçan tekmeyi de öğreniyor; ezbere uçan tekme maçların en çok yarısını kazanıyor (erken, orta ve geç basma testi)
- [x] Kolay ile Orta arasına "Normal" zorluk; öbür zorluklar aynı
- [x] Yatay telefonda maç başlarken dövüşçüler düğmelerin arkasında kalmıyor (testi var)
- [x] Ana menüde "Öğren": 7 adım
- [x] Ana menüde "Turnuva": 5 rakip, tekrar deneme, kayıt, kupa ekranı
- [x] Testler, yeni APK
- [x] Kullanıcı telefonda denedi ve onayladı: Öğren'in yazıları anlaşılıyor, FPS 60'ın altına düşmüyor

**Uçan tekmenin sebebi:** zıplar zıplamaz basılan tekme, daha yükselirken 7-10 karede değiyor; rakip ise oyuncuyu 23 kare geç
görüyor. Ortadaki rakip öbür ezberlere alışıyordu ama uçan tekme bu alışmanın dışında kalmıştı. Eski test yalnızca geç basmayı
deniyordu, o yüzden görmedi. Artık rakip buna da alışıyor: blokluyor ve oyuncu yere inerken vuruyor.

| Ortada hep uçan tekme atan oyuncu | Önce | Sonra |
|---|---|---|
| Zıpladıktan sonra 1.-3. karede basan | %92-97 | en çok %17 |
| 4. karede basan | %88 | en çok %17 |
| Zıplarken Tekme'ye durmadan basan | %63 | en çok %17 |

Testler erken, orta ve geç basmayı ayrı ayrı dener; hiçbiri %50'yi geçemez.

Hareketlerini karıştıran oyuncu ortada %83 yerine %80 kazanıyor. Kolay ve zordaki rakip, denenen maçlarda tuşlara eskisiyle bire bir aynı basıyor.

**Normal zorluk** (Normal için 600, öbürleri için 200-300 maç):

| Oyuncu | Kolay | Normal | Orta |
|---|---|---|---|
| Yürüyüp vuruş tuşlarına rastgele basan | %93-100 | %36-54 | %9-20 |

Bilinen eksik: Normal'de yalnızca Tekme'ye basan oyuncu hâlâ maçların neredeyse hepsini kazanıyor. Rakibi buna karşı güçlendirmek,
rastgele basan yeni oyuncuyu %30'un altına düşürüyordu.

**Maç başı:** küçük yatay ekranda düğmeler biraz küçülür, kamera maç başında geri çekilir; dövüşçüler yaklaşınca eskisi gibi yakınlaşır.
Önce 568×320 ekranda ikisinin de %64'ü düğmelerin altındaydı; şimdi 6 ekran boyunda da %0.

**Öğren:** yürüme, blok, kombo, özel, tutma, kurtulma, atılma. Basılacak düğme parlar; hareketi yapınca sıradaki adım gelir.
"Bu adımı geç" ve "Çık" düğmeleri vardır. Can bitmez, süre akmaz. Kombo adımında vuruş değince dövüş sıradaki tuşu kısa süre bekler; maçta beklemez.

**Turnuva:** dövüşçünü seç, öbür 5'i karışık sırayla gelir. Her rakip kendi yerinde dövüşür:
Kor yanardağda, Poyraz avluda, Derya sahilde, Toprak ormanda, Şimşek yıldızlı çölde, Ayaz gölde.

| Rakip | Zorluk | Hareketlerini karıştıran oyuncu (200 maç) |
|---|---|---|
| 1 | Kolay | %100 |
| 2 | Normal | %97 |
| 3 | Orta | %89 |
| 4 | Usta | %41 |
| 5 | Şampiyon | %6 |

Bu oyuncu tuşlara ezbere basan bir programdır; insan rakibe bakıp karşılık verdiği için oranı farklı olur.

Usta ve Şampiyon yalnızca turnuvadadır ve ezbere de alışır; menüdeki Zor değişmedi. Kaybeden aynı rakibi yeniden dener.
İlerleme her maçtan sonra telefona kaydedilir, uygulama kapansa da kalır. 5 rakip de yenilince kupa ekranı açılır.

Denge: bilgisayar kendisiyle oynatıldı; her dövüşçü dört zorlukta da maçlarının %45 ile %57 arasını kazanıyor.

## Aşama 14: Arkadaşınla internetten maç

- [x] Ana menüde "Arkadaşınla oyna": oda kur, 4 harfli kodla katıl
- [x] Herkes kendi telefonunda dövüşçüsünü seçer; bitince "Tekrar oyna"
- [x] Kendi tuşun hemen çalışır; rakibin tuşu geç gelirse oyun o kareleri düzeltir
- [x] Telefonlar doğrudan bağlanır; olmazsa oda sunucusu araya girer
- [x] Kopunca "Bağlantı bekleniyor"; rakip 10 saniyede dönmezse maç biter
- [x] Testler: yavaş ve kopuk internette iki taraf hep aynı maçı görüyor
- [ ] Oda sunucusu kullanıcının ücretsiz Cloudflare hesabında çalışıyor
- [ ] Yeni APK
- [ ] Kullanıcı iki telefonda denedi ve beğendi

## Aşama 15: Ayrıntılı dövüşçüler

Ücretli araç kullanılmadı. Dövüşçüler yine Blender ile, serbest (CC0) insan verisinin üstüne bizim eklediğimiz ayrıntılarla yapılıyor.

- [x] Kor'un saçı ve kaşı: seyrelen saç çizgisi, dolgun kaş, az parlama
- [x] Kor'un vücudu: kollarda kas, damar ve dirsek ayrıntısı
- [x] Kor'un derisi: plastik parlaklık gitti, ter yer yer kaldı; alında ince çizgiler
- [x] Kor'un kıyafeti: tişörtte kırışık ve dikiş, kalın yaka ve kol ağzı
- [x] Eski ve yeni Kor yan yana karşılaştırıldı
- [ ] Kullanıcı Kor'a telefonda baktı ve beğendi; FPS 60'ın altına düşmüyor
- [ ] Öbür 5 dövüşçü (Aşama 16'dan sonra)

Kullanıcının yorumu: "Biraz değişiklik olmuş ama çok da iyi değil." İnsan şekli, kıyafet, efekt ve arka plan daha iyi olmalı. Bunlar Aşama 16'ya alındı; yeni Kor temel olarak kaldı.

Vuruşlar, denge, hareketler, isimler ve kıyafet renkleri değişmedi.

| Kor | Eski | Yeni |
|---|---|---|
| Üçgen | 15.477 | 17.051 (öbür dövüşçüler 14.300 - 17.600) |
| Dosya | 2,24 MB | 2,40 MB |
| Bir karedeki çizim sayısı | 15 | 15 |

Bilgisayarda bir karenin süresi ölçülebilir biçimde uzamadı. Telefondaki FPS'e kullanıcı bakacak.

Bu arada düzelen eski kusurlar: yumrukta elin sırtından çıkan parmak ucu, pantolondaki siyah leke, kuşak düğümündeki delik.

## Aşama 16: Yeni görünüş

Kullanıcının verdiği sıra. Her adımdan sonra durulur, kullanıcı bakar. Ayrıntılı inceleme `RAPOR.md` dosyasında.

| Adım | İş | Durum |
|---|---|---|
| 1 | Kor'u görsel kalite ölçüsüne getirmek | Yapıldı, onaylandı |
| 2 | Öbür beş dövüşçüyü aynı kaliteye yükseltmek | Yapıldı, onaylandı |
| 3 | Dövüş yerlerini fotoğraftan gerçek 3D ortama taşımak | Donmuş Göl onaylandı; Sonbahar Ormanı yapıldı, bakılması bekleniyor; öbür dördü sonra |
| 4 | Işık, gölge ve sinematik efektler | Bekliyor |
| 5 | Ana menüyü daha kaliteli ve sinematik yapmak | Bekliyor |
| 6 | Android telefonlarda hız testi | Bekliyor (her adımda FPS yine sorulur) |

Bu sıradan önce ilk örnek yapılmıştı: Kor ve onun yeri olan Yanardağ Eteği.
Vuruşlar, denge, isimler ve Kor'un turuncu, altın ve siyah renkleri değişmez. Oyun kansız ve özgün kalır; ücretli araç kullanılmaz.

**1. Dünya**

- [x] Lavların ortasında kara taştan dövüş alanı; ortasında oyunun arması
- [x] Oymalı büyük taç kapı, yıkık duvarlar, sütunlar, zincirler; uzakta kümbetler ve yanardağ, hafif pus
- [x] Oyunda canlı olanlar: ateş çanakları, sallanan bayraklar, parlayıp sönen lav, uçuşan korlar
- [x] Derinlik: kamera kayınca sütunlar arkadakilerin önünden geçer; en önde koyu taşlar durur
- [ ] Kullanıcı telefonda baktı ve beğendi; FPS 60'ın altına düşmüyor

**2. Vücut ve kıyafet**

Kullanıcının isteği: öbürlerinin de görünüşü düzelsin, daha ayrıntılı olsun. Sıra: önce yalnız Kor, beğenilirse öbür beşi.

- [x] Kor: geniş omuz, kalın kol, daha belirgin kas ve damar, alçak ve sağlam duruş
- [x] Yanık deri yelek, sağ omuzda dövme demir, alev tokalı kemer, demirli deri kolluk, çizme, diz yaması
- [x] Sol kolda alev dövmesi, sağ yanakta eski yara izi
- [x] Metal metal gibi, deri deri gibi parlıyor; dikişler ve yıpranmış kenarlar belli oluyor
- [x] Üç kıyafet renginde kumaş değişiyor, deri ve demir aynı kalıyor
- [x] Bütün hareketlere, güçlere ve bitirişlere bakıldı: kıyafette yırtılma ve boşluk yok
- [ ] Kullanıcı telefonda baktı ve beğendi; FPS 60'ın altına düşmüyor

| Kor | Eski | Yeni |
|---|---|---|
| Üçgen | 17.052 | 25.831 |
| Dosya | 2,45 MB | 2,27 MB |

**1. adım: Kor kalite ölçüsü**

- [x] Kabartmalı demir: omuzlukta altın kıvrımlar ve dikenler, sağ göğüste levha, dizlik ve baldırlık
- [x] Demirin ve derinin çatlaklarında parlayan kor; Özel dolunca daha parlak yanar
- [x] Önde ve arkada ucu yanık, işlemeli kumaş; yürürken ve vururken sallanır, bacağı izler
- [x] Kalçada üst üste deri levhalar, isli ve kirli bandaj, paçaya doğru kararan pantolon
- [x] Tende gözenek ve içine işleyen ışık, gözde parıltı, kenardan vuran ışık, daha doğal kaş
- [x] Tendeki ince ızgara izi gitti (sebep: gölge tenin kendi üstüne düşüyordu)
- [x] 45 harekete, vuruşlara, güçlere, bitirişlere ve üç kıyafet rengine oyunun içinde bakıldı
- [x] Kullanıcı onayladı, 2. adıma geçildi
- [ ] Telefondaki FPS 60'ın altına düşmüyor (sayı henüz söylenmedi)

| Kor | İlk hâli | Önceki | Şimdi |
|---|---|---|---|
| Üçgen | 17.052 | 25.831 | 29.250 |
| Dosya | 2,45 MB | 2,27 MB | 2,48 MB |

**2. adım: öbür beşi.** Ana renkleri, güçleri, vuruşları ve dengeleri değişmedi:

| Dövüşçü | Yeni görünüş |
|---|---|
| Poyraz | Kat kat, rüzgârda uçuşan ceket, örme göğüslük, atkı, sargılı baldır, bot |
| Derya | Pul desenli su zırhı, gümüş tokalı kemer, bileklik, dizlik; kask gibi duran saç düzelir |
| Toprak | Kalın deri önlük, taş omuzluk, geniş kemer, demirci eldiveni, ağır çizme; belinden çıkan sivri parça düzelir |
| Şimşek | Kısa dövüş ceketi, bakır şeritler, parmaksız eldiven, dizlik, bot |
| Ayaz | Uzun buz ceketi, kristal omuzluk, gümüş işleme, kürk yaka; yakasındaki sivri uç düzelir |

- [x] Ayaz: kapitone buz ceketi, parlayan kristaller, kürk yaka, kar tanesi tokası, işlemeli etekler
- [x] Şimşek: kısa ceket, bakır omuzluk ve kolluk, yıldırımlı dizlik, eldiven, bot
- [x] Toprak: taş oyma desenli önlük, taş omuzluk, geniş kemer, tokalı deri askı, eldiven, çizme, gür sakal
- [x] Derya: pullu zırh, gümüş göğüs takısı, deniz kabuğu omuzluk, işlemeli kumaş, at kuyruğu
- [x] Poyraz: rüzgâr işlemeli kat kat ceket, örme göğüslük, uçuşan atkı, sargılı baldır, bot
- [x] Altısının da hareketlerine, vuruşlarına, güçlerine, bitirişlerine ve üç kıyafet rengine oyunun içinde bakıldı
- [x] Eski kusurlar gitti: Derya'nın kask gibi saçı, Toprak'ın belindeki sivri parça, Ayaz'ın yakasındaki sivri uç
- [ ] Kullanıcı telefonda baktı ve beğendi; FPS 60'ın altına düşmüyor

| Dövüşçü | Üçgen: eski | Üçgen: yeni | Dosya: eski | Dosya: yeni |
|---|---|---|---|---|
| Ayaz | 17.596 | 29.131 | 2,04 MB | 2,41 MB |
| Şimşek | 16.550 | 27.092 | 2,47 MB | 2,35 MB |
| Toprak | 14.318 | 28.033 | 2,21 MB | 2,45 MB |
| Derya | 17.039 | 26.251 | 2,08 MB | 2,28 MB |
| Poyraz | 17.098 | 25.253 | 2,08 MB | 2,02 MB |

Bilinen küçük kusur: yere düşen dövüşçünün ön kumaşı bazen kısa bir an dik kalıyor.

**3. adım: dövüş yerleri gerçek 3D.** Yer adları, genişlik, dövüşçülerin durduğu yer, güçler ve denge değişmez. Sırayla:

| Yer | Yeni görünüş | Durum |
|---|---|---|
| Donmuş Göl (Ayaz) | Gölün ortasında yıkık buz tapınağı: kırık kemer, ışıldayan buz kristali, buzlu sütunlar, donmuş dev dalga, kuzey ışığı | Yapıldı, onaylandı |
| Sonbahar Ormanı (Toprak) | Köklerinin üstünde duran ulu ağaç, kök kemerinin içinde ışıyan taş mühür, dev gövdeler, yosunlu dikili taşlar, devrilmiş kütük, süzülen ışık | Yapıldı, onaylandı |
| Gün Batımı Sahili (Derya) | Yarısı suya batmış tapınak, içinde inci yanan dev istiridye, mozaik döşeme, kıyıya gelip çekilen deniz, denize uzanan kemerler, palmiyeler | Yapıldı, onaylandı |
| Terk Edilmiş Avlu (Poyraz) | Bulutların üstünde rüzgârlı eski avlu: uçurumun üstünden ince köprü, ucundaki kapıda dönen rüzgâr çarkı, sivri kemerler, rüzgâr kuleleri, uçuşan bayraklar, rüzgârda eğilmiş ağaç | Yapıldı, onaylandı |
| Yıldızlı Çöl (Şimşek) | Kızıl kayaların arasında dikili taşlardan çember; yarılmış dev taşın arasında bakır halkalar ve gökten düşmüş taş, yıldırımı çeken bakır direkler, Samanyolu, ufukta çakan fırtına | Yapıldı, bakılması bekleniyor |
| Yanardağ Eteği (Kor) | Görünüşü kalır, yapıları gerçek 3D olur | Bekliyor |

- [x] Donmuş Göl'ün zemini, sütunları, kemerleri, kristali, buz kıymıkları ve dalgası gerçek 3D; kamera kayınca aralarından derinlik görünüyor
- [x] Buz gerçekten yansıtıyor: yapılar ve kuzey ışığı buzun altında görünür (dövüşçüler yansımaz, onların gölgesi düşer)
- [x] Canlı olanlar: buz alevli iki çanak, dalgalanan kuzey ışığı, nabız gibi atan kristal ve arma, yağan kar
- [x] Kullanıcı Donmuş Göl'ü beğendi, sıradaki yere geçilmesini onayladı
- [x] Sonbahar Ormanı'nın zemini, gövdeleri, kökleri, mührü, dikili taşları ve kütüğü gerçek 3D; dallar, eğreltiler ve otlar uzaklıklarına dikilmiş saydam levhalar
- [x] Ormanda canlı olanlar: rüzgârda sallanan dallar, süzülen ışık demetleri, nabız gibi atan mühür ve arma, düşen yapraklar
- [x] Kullanıcı ormandan sonra devam edilmesini istedi
- [x] Gün Batımı Sahili'nin döşemesi, sütunları, kirişleri, kemerleri, istiridyesi, kayaları ve palmiye gövdeleri gerçek 3D; yapraklar ve otlar saydam levha
- [x] Sahilde canlı olanlar: kıyıya gelip çekilen deniz, yürüyen köpük, suda titreyen yansımalar ve gün batımı parıltısı, istiridyeden dökülen sular, inci, sallanan palmiyeler
- [x] Kullanıcı sahilden sonra devam edilmesini istedi
- [x] Terk Edilmiş Avlu'nun döşemesi, köprüsü, kapısı, kemerleri, kuleleri, korkulukları, taşları ve ağaç gövdesi gerçek 3D; çark, yapraklar, sarmaşık ve otlar saydam levha
- [x] Avluda canlı olanlar: dönen rüzgâr çarkı, dalgalanan dört bayrak ve ipe dizili flamalar, uçurumda kayan bulutlar, rüzgârın önünde uçan kuru otlar, sallanan ağaç
- [x] Kullanıcı avludan sonra devam edilmesini istedi
- [x] Yıldızlı Çöl'ün döşemesi, kum tepeleri, dikili taşları, halkaları, direkleri, ateş çanakları, kayaları ve ağaç gövdeleri gerçek 3D; yapraklar ve otlar saydam levha
- [x] Çölde canlı olanlar: ufukta ara sıra çakan şimşek, direklerin ucunda ve halkaların içinde kıvılcımlar, titreyen yıldızlar, yerde süzülen kum, yanan iki çanak
- [x] Şimşek göz yormuyor: hiçbir saniyede üçten çok parlama olmuyor, bunu bir test denetliyor
- [ ] Kullanıcı çöle telefonda baktı ve beğendi; FPS 60'ın altına düşmüyor

**4. adıma kalan efekt işleri**

- [ ] Gerçek alev, kıvılcım, duman ve daha güçlü ışık
- [ ] Ateş Yumruğu'nda dövüşçülerin iç içe geçmesi (önce sebebi bulunacak)


## Aşama 17: Kor'un güçleri

Güçler özgündür: bir yön ve Özel ile yapılır.

| Tuşlar | Hareket | Hasar | Nasıl kaçılır |
|---|---|---|---|
| Özel | Ateş Yumruğu: uzaktan atılır | 11 | Blok |
| Rakibe doğru + Özel | Alevli Diz: en hızlısı, yakından | 12 | Blok, uzak dur |
| Geriye + Özel | Ateş Duvarı: 1,4 saniye yanar, içine gireni yakar, atılanı söndürür | 8 | Üstünden zıpla, sönmesini bekle |
| Aşağı + Özel | Alev Sütunu: rakibin durduğu yer kızarır, 0,4 saniye sonra alev fışkırır | 11 | Yerinden ayrıl, blok |
| Yumruk, Yumruk, Yumruk | Ateşli Aparkat: yere düşürür, rakip yakında kalır | 7 | İlk yumruğu blokla |

- [x] Dört yeni hareket, alevleri, ışıkları ve sesleri
- [x] Vuruştan sonraki bekleme yaklaşık dörtte bir kısaldı
- [x] Özel 7 yerine 3 saniyede doluyor. Sık geldiği için her dövüşçünün Özel'i daha az can götürüyor (en az 9, en çok 12)
- [x] Tutma 1,25 yerine 1,40 metreden yakalıyor
- [x] Bilgisayar rakip de güçleri kullanıyor; ateşin içine yürümüyor, kalkarken blok yapıyor
- [x] Dövüşçü seçiminde ve duraklatınca "Hareketler" ekranı
- [x] Zorluk ölçüldü: hareketlerini karıştıran oyuncu kolayda %100, normalde %100, ortada %93 kazanıyor (değişmedi); zorda %26'dan %31'e çıktı
- [x] İnternetten maçta kesinleşmemiş bir karenin "bitti" sayılabildiği küçük hata düzeltildi
- [ ] Kullanıcı telefonda oynadı ve beğendi; FPS 60'ın altına düşmüyor

## Aşama 18: Öbür beş dövüşçünün güçleri

Güçler özgündür: bir yön ve Özel ile yapılır. Parantezdeki sayı hasardır. Yumruk, Yumruk, Tekme herkeste kalır.

| Dövüşçü | Türü | Rakibe doğru + Özel | Geriye + Özel | Aşağı + Özel | Kendi kombosu |
|---|---|---|---|---|---|
| Poyraz | Mesafeyi ayarlar | Rakibi rüzgârla çeker (5) | Geriye süzülür (6) | Hortumla havaya kaldırır (8) | Tekme, Tekme: uzağa savurur (5) |
| Derya | Karşılık verir | Uzun su kamçısı (11) | Atılanı atana geri yollar (9) | Ayağını yakalayan girdap (9) | Yumruk, Tekme: biraz havaya kaldırır (12) |
| Toprak | Ağır, tutar | Koşup yakalar, blok durdurmaz (12) | Bir vuruşu yutan taş zırh, 3 saniye | Taş duvar (8) | Tekme, Yumruk: yere düşürür (6) |
| Şimşek | En hızlısı | Kaybolup rakibin arkasında çıkar (7) | Yere elektrik tuzağı kurar (7) | Uzağa yıldırım düşürür (8) | 4 kez Yumruk (4 ve 9) |
| Ayaz | Tuzak kurar | Buz dikenleri (9) | Vuruşu vurana geri çeviren ayna (10) | Yavaşlatan kar (6) | Tekme, Yumruk: kısa süre dondurur (8) |

- [x] On beş yeni güç, beş yeni kombo; hareketleri, görüntüleri ve sesleri
- [x] Bilgisayar rakip hepsini kullanıyor ve karşılığını biliyor: tuzağın üstünden zıplıyor, duvarı kırıyor, koşanı tekmeyle durduruyor
- [x] Öğreticiye "Güçler" adımı geldi: 8 adım
- [x] "Hareketler" ekranı altı dövüşçü için de tam
- [x] Zorluk ölçüldü: hareketlerini karıştıran oyuncu kolayda %100, normalde %97, ortada %91, zorda %25 kazanıyor. Zor, Aşama 17'den önceki yerine (%26) döndü
- [x] Dövüşçüler birbirine karşı ölçüldü: ortada %45 ile %55, zorda %42 ile %59, kolayda %40 ile %64 arasında kazanıyorlar
- [x] Bunun için Kor'un Ateşli Aparkat'ı 7 yerine 10 can götürüyor
- [x] Sonsuz kombo arandı, bulunmadı: en uzun kombo canın %41'ini götürüyor
- [ ] Kullanıcı telefonda oynadı ve beğendi; FPS 60'ın altına düşmüyor

**Sonraya kalanlar:** dövüştükçe toz ve ter izi; uzakta kuşlar, sis ve bulut; Google Play için imzalı sürüm.
