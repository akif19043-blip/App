# Steal a Crystal Egg! — v2 Kurulum

## Oyunu aç
1. `oyun-v2.rbxl` dosyasını indir.
2. Roblox Studio → **File > Open from File** → dosyayı seç → **Play (F5)**.

Harita, yaratıklar ve arayüz Play'e basınca kodla kurulur; düzenleme görünümünde
sahnenin boş olması normaldir.

> **Studio'da denenmedi.** Scriptler, Roblox taklidi bir test ortamında çalıştırıldı;
> fizik, ses, gerçek DataStore ve satın alma penceresi orada yok. İlk Play'de
> **View > Output** panelindeki kırmızı satırları gönder.

## v2'de ne değişti
| Sorun | Çözüm |
|---|---|
| 6 yaratıkta oyun bitiyordu | PETS menüsü: **SELL** ve **FUSE** |
| Luck Potion çalışmıyordu | Çatlayan Normal yumurta %24 Golden, %6 Rainbow olur; oranlar mağazada yazar |
| Satın alma kaybolabiliyordu | Kayıt yazılmadan alım "verildi" sayılmaz, Roblox tekrar dener |
| Bekçiler etkisizdi | Her karede takip; hız formülü ve bekçi hızları yeniden dengelendi |
| Paneller telefonda taşıyordu | Arayüz ekrana göre ölçeklenir, menü sola alındı |
| Tabela üs çıkışını kapatıyordu | Tabela yükseltildi, meydan yolu açıldı |
| Kodlar bölge atlatıyordu | Üç kod toplam 450 Speed (ilk kapı 500) |

**Fusion:** İki yaratık birleşip hibrit olur (Moss Chick + Dew Fox = Moss Fox).
Gelir = ikisinin toplamı × 1,25 ve bir yuva boşalır. Hibrit bir kez daha birleşip
**Mega** olur. Meydandaki sunaktan veya PETS menüsünden açılır.

**Ayrıca:** 24 yaratık için 18 farklı gövde tipi, gerçek yumurta biçimi,
animasyonlar, yeni bekçiler ve bölge dekorları, yön gösteren ışın, hazır Roblox
sesleri, harita kenarı duvarı, çalınmayan yumurtaların 2 dakikada yenilenmesi.

## Studio'da kontrol et
- [ ] Üsten düz yürüyerek çıkabiliyor musun?
- [ ] Yumurta çal → üsse koy → çatlat; yaratık hareket ediyor mu?
- [ ] Bekçi düzgün kovalıyor mu, yakalayınca yumurta yuvaya dönüyor mu?
- [ ] PETS: iki yaratığı birleştir, birini sat.
- [ ] Sesler geliyor mu? (Gelmezse `GameConfig.Sounds` içinden değiştir.)
- [ ] **Test > Device Emulator**: telefonda menü, sopa ve zıplama tuşu çakışıyor mu?
- [ ] **Test > Players: 2**: çalma, sopa, tuzak, üs kilidi.

## Kayıt
Studio testinde kayıt için oyunu bir kez yayınla, sonra **Game Settings > Security >
Enable Studio Access to API Services** aç. Kapalıyken oyun çalışır ama kaydetmez ve
test satın alımları teslim edilmez. **Max Players = 6** yap. v1 kayıtları v2'de çalışır.

## Geliştirici
```sh
rojo build -o oyun-v2.rbxl
LUNE=/yol/lune ./tests/run.sh
```
