# Yayınlama ve Para Kazanma Rehberi

Oyunu test edip çalıştığını gördükten sonra bu adımları izle.
Sıra önemli: önce yayınla ve oyuncu gelsin, sonra Robux ürünlerini aç.

> ⚠️ Kazanç garantisi yok. En zor kısım oyunu yapmak değil, oyuncuya
> ulaştırmak. Kısa videolar (Shorts/TikTok) ve düzenli güncelleme şart.

---

## 1. Yayınlama

1. Studio'da **File > Publish to Roblox** → isim: `Steal a Crystal Egg!`
   → açıklama alanına `oyun-aciklamasi.md` içindeki İngilizce metni yapıştır
   → **Create / Publish**.
2. **Home > Game Settings**:
   - **Places:** Max Players = **6** (oyunda 6 üs var).
   - **Security:** **Enable Studio Access to API Services** açık olsun
     (Studio testinde kayıt için).
3. Tarayıcıdan **create.roblox.com** (Creator Hub) → **Creations** →
   oyunun → oyunu **Public** yap.
4. Roblox yayın için şunları ister:
   - Hesapta **yaş kontrolü** (age check) tamamlanmış olmalı,
   - **İçerik/olgunluk anketi** (content maturity questionnaire)
     doldurulmalı. Oyunda kan/şiddet yok; sopa sadece geri teptiriyor,
     bekçi yumurtayı geri alıyor — anketi buna göre dürüstçe cevapla.
5. Creator Hub'da oyunun sayfasından:
   - **İkon:** `ikon.png` (512×512) yükle.
   - **Thumbnail:** `thumbnail.png` (1920×1080) yükle.
   - **Açıklama:** `oyun-aciklamasi.md` metnini yapıştır.
6. Oyunu Roblox uygulamasından (telefondan da olur) açıp gerçek sunucuda
   test et: kayıt çalışıyor mu, liderlik panoları doluyor mu, çevrimdışı
   kazanç bildirimi geliyor mu?

## 2. Game Pass'ler (bir kez alınır, kalıcı)

Creator Hub → oyunun → **Monetization > Passes > Create Pass**.
Her pass için isim, açıklama ve ikon (512×512, ortası önemli) gir, fiyat koy,
**Listed / For Sale** açık olsun. Oluşturduktan sonra pass'in **ID**'sini
kopyala (pass sayfasının adresinde veya detayında yazar).

Oyunun beklediği 4 pass ve önerilen başlangıç fiyatları:

| Pass | Ne yapar? | Önerilen fiyat | ID nereye? |
|---|---|---|---|
| 2x Coins | Yaratık geliri kalıcı 2 kat | 399 Robux | `GamePasses.DoubleCoins.Id` |
| 2x Speed | Koşu bandı 2 kat hızlı | 299 Robux | `GamePasses.DoubleSpeed.Id` |
| VIP | +%25 gelir + altın VIP etiketi | 499 Robux | `GamePasses.VIP.Id` |
| All Pens | 6 yuvanın hepsi anında açık | 249 Robux | `GamePasses.ExtraPen.Id` |

## 3. Developer Product'lar (tekrar tekrar alınır)

Creator Hub → oyunun → **Monetization > Developer Products > Create**.
İsim, açıklama, ikon ve fiyat gir; ID'yi kopyala.

| Ürün | Ne yapar? | Önerilen fiyat | ID nereye? |
|---|---|---|---|
| Instant Hatch | Bekleyen yumurtayı anında çatlatır | 49 Robux | `DeveloperProducts.InstantHatch.Id` |
| Luck Potion | 15 dk: çatlayan Normal yumurta %24 Golden, %6 Rainbow olur | 79 Robux | `DeveloperProducts.LuckPotion.Id` |
| Coins Pack | Büyük para paketi (rebirth ile artar) | 99 Robux | `DeveloperProducts.CoinsPack.Id` |

> Fiyatlar başlangıç tahminidir. Oyuncu sayısı ve satışlara göre
> Creator Hub'dan istediğin zaman değiştirebilirsin; kod değişmez.

## 4. ID'leri oyuna bağlama

1. Studio'da oyunu aç → **ReplicatedStorage > GameConfig** dosyasını aç.
2. `GameConfig.GamePasses` ve `GameConfig.DeveloperProducts` bölümlerinde
   `Id = 0` yazan yerlere kopyaladığın ID'leri yapıştır. Örnek:

```lua
DoubleCoins = { Id = 123456789, Name = "2x Coins", Description = "..." },
```

3. **File > Publish to Roblox** ile tekrar yayınla.
4. Oyuna girip SHOP panelini aç: ürünler artık "Coming soon" yerine
   "(Robux)" görünmeli. Bir ürüne tıklayınca Roblox satın alma penceresi
   açılmalı. (Kendi oyununda test satın alması Robux harcar; dikkatli ol,
   önce küçük fiyatlı ürünle dene veya arkadaşına denet.)

> Luck Potion ücretli rastgele öge sayılabilir: oranlar mağazada yazar ve
> kısıtlı ülkelerde ürün gizlenir. Bu davranışı kaldırma; ankette de belirt.

> ID'si 0 kalan ürünler kapalı kalır; hepsini aynı gün açmak zorunda değilsin.

## 5. Para çekme (DevEx)

- Satışların yaklaşık **%70'i** sana kalır (Roblox %30 alır).
- Kazandığın Robux'u gerçek paraya çevirmek için **Developer Exchange
  (DevEx)** gerekir:
  - En az **30.000 kazanılmış Robux** (satın alınmış Robux sayılmaz),
  - **13 yaş ve üzeri** olmak,
  - Doğrulanmış e-posta ve DevEx portalı hesabı,
  - Vergi formu: ABD dışı için **W-8** (Creator Hub / DevEx sayfasından).
- Standart kur: **Robux başına 0,0038 $**. Yani 30.000 Robux ≈ 114 $,
  1000 $ hedefi ≈ **263.000 kazanılmış Robux** demek.
- DevEx başvurusu ve vergi adımları senin hesabınla yapılır; Muse
  senin adına başvuru yapamaz. Takıldığın yerde ekran görüntüsü gönder,
  adım adım anlatayım.

## 6. Oyuncu getirme (büyüme)

- **Kısa videolar:** Oyundan 15-30 saniyelik klipler çek (meteor yumurtası
  kapışması, Mythic çatlatma, sopayla yumurta düşürme) → Shorts/TikTok'a
  İngilizce başlıkla yükle. Muse başlık/etiket ve video fikirleri hazırlayabilir.
- **Kodlar:** Her güncellemede yeni kod ekle (`GameConfig.Codes` bölümüne
  satır eklemek yeterli), kodu açıklamada duyur.
- **Güncellemeler:** Başlığa `[UPDATE]` etiketi ekle, açıklamanın üstüne
  ne eklendiğini yaz. Yeni bölge/yaratık eklemek için Muse'a söyle,
  yeni `.rbxl` üreteyim.
- **Denge:** Oyuncular nerede takılıyor, hangi bölgeye ulaşamıyor bak;
  sayılar `GameConfig.lua`'da, birlikte ayarlarız.
