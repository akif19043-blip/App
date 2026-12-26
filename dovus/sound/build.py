"""Oyunun seslerini üretir: python build.py <kenney impact-sounds klasörü> <çıktı klasörü>

Darbelerin temeli Kenney kayıtlarıdır (CC0). Savrulma, ateş, rüzgâr ve darbelerin üstündeki
"şak" sesi burada gürültüden yapılır. Telefon hoparlörü kalın sesi veremez; darbeler bu
yüzden orta ve ince seslerle de duyulacak biçimde karıştırılır.

Kayıtlar: `npm pack game-sound-effects@0.2.5` ile inen paketin `public/sounds/impact-sounds` klasörü.
Gerekenler: numpy ve ffmpeg. Çıktı oyunda `public/sounds` klasörüdür.

Çıktı WAV'dır: MP3 başa birkaç milisaniye sessizlik ekler, vuruşun sesi geç kalır.
"""
import os
import subprocess
import sys
import wave

import numpy as np

RATE = 32000
rng = np.random.default_rng(7)


def seconds(n):
    return np.arange(int(n * RATE)) / RATE


def record(folder, name, speed=1.0):
    """Kaydı okur, baştaki sessizliği atar. `speed` küçüldükçe ses kalınlaşır."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", os.path.join(folder, name + ".mp3"), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    data = np.frombuffer(raw, dtype=np.float32).astype(float)
    data = data[np.argmax(np.abs(data) > 0.15 * np.abs(data).max()):]
    data = np.interp(np.arange(0, len(data) - 1, speed), np.arange(len(data)), data)
    return data / np.abs(data).max()


def noise(length, center, width):
    """Tınısı zamanla değişen gürültü. `center` ve `width` (Hz) zamana göre dizidir."""
    t = seconds(length)
    size, hop = 1024, 256
    window = np.hanning(size)
    out = np.zeros(len(t) + size)
    freqs = np.fft.rfftfreq(size, 1 / RATE)
    for start in range(0, len(t), hop):
        c, w = center[start], width[start]
        shape = np.exp(-(((freqs - c) / w) ** 2))
        piece = np.fft.irfft(np.fft.rfft(rng.standard_normal(size)) * shape)
        out[start:start + size] += piece / (np.sqrt(np.mean(piece**2)) + 1e-9) * window
    out = out[size // 2:size // 2 + len(t)]
    return out / np.abs(out).max()


def curve(length, *points):
    """(saniye, değer) noktalarını yumuşak birleştirir."""
    times, values = zip(*points)
    return np.interp(seconds(length), times, values)


def slap(length=0.05, center=2400):
    t = seconds(length)
    return noise(length, np.full(len(t), center), np.full(len(t), center * 0.6)) * np.exp(-t / (length / 3))


def thump(length, high, low):
    """Aniden kalınlaşan tok ses."""
    t = seconds(length)
    pitch = low + (high - low) * np.exp(-t / 0.03)
    return np.sin(2 * np.pi * np.cumsum(pitch) / RATE) * np.exp(-t / (length / 4))


def crackle(length, density, decay):
    """Ateşin çıtırtısı: seyrek, kısa patlamalar."""
    t = seconds(length)
    out = np.zeros(len(t))
    for at in rng.uniform(0, length * 0.95, int(density * length)):
        i = int(at * RATE)
        pop = slap(0.012, rng.uniform(1500, 5000))[:len(t) - i]
        out[i:i + len(pop)] += pop * rng.uniform(0.2, 1) * np.exp(-at / decay)
    return out


def swing(length, start, end):
    t = seconds(length)
    center = curve(length, (0, start), (length * 0.55, end), (length, start * 0.8))
    envelope = np.sin(np.pi * np.clip(t / length, 0, 1)) ** 2
    return noise(length, center, center * 0.45) * envelope


def for_phone(sound):
    """Küçük hoparlörün veremediği kalın sesi azaltır, duyulan orta sesleri yükseltir."""
    size = len(sound) * 2
    freqs = np.fft.rfftfreq(size, 1 / RATE)
    low = 1 - 0.65 / (1 + (freqs / 170) ** 4)
    presence = 1 + 1.6 * np.exp(-((np.log2(np.maximum(freqs, 1) / 1500) / 1.3) ** 2))
    return np.fft.irfft(np.fft.rfft(sound, size) * low * presence)[:len(sound)]


def mix(*layers):
    """(ses, güç[, gecikme]) katmanlarını toplar; taşan tepeleri yumuşatır ve sonunu kısar."""
    total = np.zeros(max(len(s[0]) + int((s[2] if len(s) > 2 else 0) * RATE) for s in layers))
    for sound, gain, *delay in layers:
        at = int((delay[0] if delay else 0) * RATE)
        total[at:at + len(sound)] += sound * gain
    total = for_phone(np.tanh(total * 1.6))
    fade = min(len(total), int(0.02 * RATE))
    total[-fade:] *= np.linspace(1, 0, fade)
    return total / np.abs(total).max() * 0.9


def ember():
    """Ateş kısılıp toplanır, atılırken (0,3. saniye) parlar."""
    n = 0.85
    center = curve(n, (0, 300), (0.28, 900), (0.36, 1400), (n, 350))
    roar = noise(n, center, center * 0.9)
    flicker = 0.75 + 0.25 * noise(n, np.full(len(seconds(n)), 22.0), np.full(len(seconds(n)), 14.0))
    envelope = curve(n, (0, 0), (0.15, 0.22), (0.27, 0.4), (0.33, 1), (0.5, 0.55), (n, 0))
    return mix((roar * flicker * envelope, 1.0), (crackle(n, 70, 0.5), 0.45), (thump(0.3, 170, 60), 0.6, 0.29))


def gale():
    """Rüzgâr belde toplanır, itince (0,3. saniye) uğuldayarak uzaklaşır."""
    n = 1.0
    center = curve(n, (0, 250), (0.27, 450), (0.36, 1000), (0.65, 550), (n, 350))
    whistle = noise(n, center, center * 0.16)
    air = noise(n, center * 1.6, center * 1.1)
    envelope = curve(n, (0, 0), (0.2, 0.25), (0.28, 0.35), (0.35, 1), (0.6, 0.5), (n, 0))
    return mix((whistle * envelope, 0.6), (air * envelope, 0.6), (thump(0.25, 140, 60), 0.4, 0.3))


def tide():
    """Su toplanır, kabarıp öne devrilir (0,28. saniye)."""
    n = 1.1
    center = curve(n, (0, 300), (0.24, 500), (0.34, 1500), (0.7, 900), (n, 500))
    body = noise(n, center, center * 0.8)
    envelope = curve(n, (0, 0), (0.2, 0.3), (0.28, 0.45), (0.36, 1), (0.7, 0.55), (n, 0))
    return mix((body * envelope, 1.0), (bubbles(n, 60, 0.6), 0.5), (thump(0.3, 150, 60), 0.4, 0.28))


def bubbles(length, density, decay):
    """Su sesi: incelen, çok kısa damla sesleri."""
    t = seconds(length)
    out = np.zeros(len(t))
    for at in rng.uniform(0, length * 0.9, int(density * length)):
        i, n = int(at * RATE), seconds(0.03)
        pitch = rng.uniform(500, 1700)
        drop = np.sin(2 * np.pi * (pitch * n + 9000 * n**2)) * np.exp(-n / 0.008)
        drop = drop[:len(t) - i]
        out[i:i + len(drop)] += drop * rng.uniform(0.2, 1) * np.exp(-at / decay)
    return out


def quake(kenney):
    """Yumruklar kalkar, yere iner (0,37. saniye); taşlar yuvarlanır."""
    n = 1.2
    t = seconds(n)
    rumble = noise(n, np.full(len(t), 260.0), np.full(len(t), 200.0)) * curve(n, (0, 0), (0.36, 0.05), (0.38, 1), (0.7, 0.4), (n, 0))
    return mix((swing(0.3, 350, 900), 0.3, 0.05), (rumble, 0.7), (kenney("impactMining_001", 0.6), 1.0, 0.36), (thump(0.5, 200, 45), 1.0, 0.36),
               (kenney("impactMining_003", 0.8), 0.5, 0.47), (kenney("impactMining_000", 0.9), 0.4, 0.58))


def zap(length, density, decay):
    """Elektrik: düzensiz aralıklarla çakan sert vızıltı."""
    t = seconds(length)
    buzz = np.sign(np.sin(2 * np.pi * 118 * t)) * 0.4 + noise(length, np.full(len(t), 3200.0), np.full(len(t), 2600.0))
    gate = np.repeat(rng.random(int(length * 90) + 1) > 0.42, RATE // 90 + 1)[:len(t)]
    return buzz * gate * np.exp(-t / decay) * 0.7 + crackle(length, density, decay) * 0.8


def bolt():
    """Kısa cızırtı, sonra (0,22. saniye) çakarak fırlama."""
    return mix((zap(0.24, 90, 0.4), 0.45), (zap(0.4, 160, 0.13), 1.0, 0.21), (swing(0.3, 900, 3200), 0.6, 0.18))


def frost():
    """Buz toplanırken ince çınlar, 0,3. saniyede fırlar."""
    n = 0.8
    t = seconds(n)
    chime = sum(np.sin(2 * np.pi * f * t) * np.exp(-np.abs(t - at) / 0.09) for f, at in ((2300, 0.08), (2950, 0.17), (3600, 0.26), (4300, 0.32)))
    center = curve(n, (0, 2600), (0.3, 3400), (n, 1800))
    air = noise(n, center, center * 0.4) * curve(n, (0, 0), (0.25, 0.25), (0.33, 1), (0.55, 0.3), (n, 0))
    return mix((chime / 4, 0.7), (air, 0.7))


def flames():
    """Yanan ateş halkası. Oyun 54 karede (0,9 saniye) bir yeniden çalar; baştaki ve sondaki yumuşak geçiş üst üste gelir."""
    n = 1.15
    t = seconds(n)
    center = curve(n, (0, 420), (0.4, 620), (0.8, 480), (n, 420))
    roar = noise(n, center, center * 0.95)
    flutter = 0.7 + 0.3 * noise(n, np.full(len(t), 16.0), np.full(len(t), 10.0))
    envelope = curve(n, (0, 0), (0.25, 1), (0.9, 1), (n, 0))
    return mix((roar * flutter * envelope, 0.9), (crackle(n, 60, 3.0) * envelope, 0.6))


def clap():
    """Avuçlar birleşir, ateş üflenmiş gibi söner."""
    n = 0.7
    center = curve(n, (0, 1500), (0.12, 900), (n, 260))
    puff = noise(n, center, center * 0.8) * curve(n, (0, 0), (0.05, 1), (0.25, 0.45), (n, 0))
    return mix((slap(0.09, 1500), 1.0), (slap(0.05, 2600), 0.7, 0.004), (thump(0.14, 240, 110), 0.5), (puff, 0.55, 0.03))


def wind():
    """Dönen rüzgâr. Oyun üst üste çalar; başı ve sonu bu yüzden yumuşaktır."""
    n = 1.3
    t = seconds(n)
    howl = 520 + 130 * np.sin(2 * np.pi * 1.8 * t)
    envelope = curve(n, (0, 0), (0.3, 1), (0.95, 1), (n, 0))
    return mix((noise(n, howl, howl * 0.14) * envelope, 0.6), (noise(n, howl * 2.1, howl * 1.3) * envelope, 0.6))


def thunder():
    """Yakına düşen yıldırım: önce şaklar, sonra uzun uzun gürler."""
    n = 2.2
    t = seconds(n)
    crack = noise(0.4, curve(0.4, (0, 4200), (0.12, 2200), (0.4, 900)), np.full(len(seconds(0.4)), 2200.0)) * np.exp(-seconds(0.4) / 0.09)
    # Gürültü birkaç dalga halinde gelir ve giderek uzaklaşır.
    rolls = 0.35 + 0.65 * np.clip(np.sin(2 * np.pi * (2.6 * t - 0.45 * t**2)), 0, 1)
    rumble = noise(n, curve(n, (0, 700), (0.5, 330), (n, 190)), curve(n, (0, 600), (0.5, 260), (n, 130))) * rolls * np.exp(-t / 0.8)
    return mix((crack, 1.2), (rumble, 1.1, 0.04), (thump(0.9, 190, 45), 0.9), (crackle(0.5, 60, 0.15), 0.5))


def snap():
    """Parmak şıklaması."""
    t = seconds(0.05)
    return mix((slap(0.06, 2700), 1.0), (np.sin(2 * np.pi * 1750 * t) * np.exp(-t / 0.008), 0.6), (slap(0.09, 1200), 0.25, 0.004))


def skid():
    """Buzda kayan ayakların gıcırtısı: kısa kısa, tizleşen sesler ve sürtünme."""
    n = 0.9
    layers = [(noise(n, np.full(len(seconds(n)), 3200.0), np.full(len(seconds(n)), 1500.0)) * curve(n, (0, 0), (0.05, 1), (0.6, 0.6), (n, 0)), 0.35)]
    for at, low, high in ((0.0, 900, 1500), (0.17, 1100, 1750), (0.33, 850, 1450), (0.5, 1000, 1900)):
        t = seconds(0.13)
        pitch = low + (high - low) * (t / t[-1]) ** 0.6 + 40 * np.sin(2 * np.pi * 70 * t)
        layers.append((np.sin(2 * np.pi * np.cumsum(pitch) / RATE) * np.sin(np.pi * t / t[-1]) ** 0.7, 0.4, at))
    return mix(*layers)


def bloom():
    """Çiçek açar: yükselen, çan gibi beş küçük nota."""
    layers = []
    for i, pitch in enumerate((1046.5, 1318.5, 1568.0, 1760.0, 2093.0)):
        t = seconds(0.9 if i == 4 else 0.45)
        tone = np.sin(2 * np.pi * pitch * t) + 0.35 * np.sin(2 * np.pi * pitch * 2.76 * t) * np.exp(-t / 0.05)
        layers.append((tone * np.minimum(1, t / 0.004) * np.exp(-t / (0.3 if i == 4 else 0.14)), 0.3, i * 0.075))
    return mix(*layers)


def flare():
    """Yumruk veya diz alev alıp savrulur (0,15. saniye)."""
    n = 0.5
    center = curve(n, (0, 500), (0.13, 1700), (n, 420))
    roar = noise(n, center, center * 0.85) * curve(n, (0, 0), (0.1, 0.35), (0.16, 1), (0.3, 0.4), (n, 0))
    return mix((roar, 1.0), (swing(0.22, 600, 1900), 0.5, 0.05), (crackle(n, 60, 0.3), 0.35), (thump(0.2, 180, 70), 0.4, 0.14))


def curtain():
    """Ateş perdesi yerden kalkar (0,23. saniye), yanmayı sürdürüp söner."""
    n = 1.7
    center = curve(n, (0, 260), (0.2, 700), (0.3, 1200), (0.6, 620), (n, 380))
    flutter = 0.75 + 0.25 * noise(n, np.full(len(seconds(n)), 17.0), np.full(len(seconds(n)), 10.0))
    roar = noise(n, center, center * 0.95) * flutter * curve(n, (0, 0), (0.17, 0.25), (0.26, 1), (0.6, 0.5), (1.3, 0.35), (n, 0))
    return mix((roar, 1.0), (crackle(n, 55, 1.2), 0.45), (thump(0.3, 160, 60), 0.5, 0.22))


def stoke():
    """Yumruk yere iner (0,27. saniye), yer cızırdayarak ısınır."""
    n = 0.72
    center = curve(n, (0, 300), (0.3, 420), (n, 1500))
    sizzle = noise(n, center, center * 0.7) * curve(n, (0, 0), (0.26, 0.05), (0.34, 0.35), (0.62, 0.9), (n, 0))
    return mix((sizzle, 0.8), (slap(0.14, 900), 0.8, 0.26), (thump(0.35, 170, 48), 1.0, 0.26), (crackle(0.4, 80, 0.6), 0.4, 0.3))


def erupt():
    """Alev yerden fışkırır."""
    n = 0.9
    center = curve(n, (0, 1500), (0.1, 1100), (0.4, 600), (n, 320))
    roar = noise(n, center, center * 0.95) * curve(n, (0, 0.2), (0.03, 1), (0.22, 0.7), (n, 0))
    return mix((roar, 1.0), (thump(0.5, 210, 45), 1.0), (slap(0.12, 1100), 0.6), (crackle(n, 80, 0.4), 0.5))


def build(folder):
    kenney = lambda name, speed=1.0: record(folder, name, speed)
    out = {"swing": swing(0.14, 900, 2300), "swingHeavy": swing(0.24, 450, 1500)}
    for i, take in enumerate((0, 1, 3), 1):
        out[f"hit{i}"] = mix((kenney(f"impactPunch_medium_00{take}"), 0.8), (slap(0.07, 1900 + 300 * i), 0.9))
        out[f"heavy{i}"] = mix((kenney(f"impactPunch_heavy_00{take}", 0.95), 1.0), (slap(0.11, 1300 + 200 * i), 1.0),
                               (thump(0.22, 210, 65), 0.7))
    for i in (1, 2):
        out[f"block{i}"] = mix((kenney(f"impactSoft_medium_00{i}", 1.2), 0.7), (kenney(f"impactWood_light_00{i}", 1.1), 0.6),
                               (slap(0.06, 1000 + 250 * i), 0.7))
    out["blast"] = mix((kenney("impactPunch_heavy_004", 0.8), 1.0), (slap(0.18, 1200), 1.1), (thump(0.5, 180, 45), 0.9),
                       (swing(0.4, 1400, 500), 0.45, 0.01))
    out["ember"], out["gale"] = ember(), gale()
    out["jump"] = swing(0.16, 350, 900)
    out["land"] = mix((kenney("footstep_carpet_000", 0.85), 0.8), (thump(0.1, 130, 60), 0.5), (slap(0.05, 700), 0.35))
    out["fall"] = mix((kenney("impactSoft_heavy_000", 0.9), 1.0), (kenney("footstep_carpet_001", 0.7), 0.6, 0.02),
                      (thump(0.25, 150, 50), 0.6), (slap(0.14, 600), 0.6), (kenney("impactSoft_medium_003", 0.8), 0.35, 0.13))
    out["bell"] = mix((kenney("impactBell_heavy_001"), 1.0))
    out["ko"] = mix((kenney("impactBell_heavy_000", 0.55), 0.9), (thump(0.9, 160, 42), 0.9), (slap(0.25, 900), 0.8), (kenney("impactBell_heavy_001", 0.7), 0.5))
    # Yenileri sona ekle: gürültü sırayla üretilir, araya girerse eski sesler değişir.
    out["tide"], out["quake"], out["bolt"], out["frost"] = tide(), quake(kenney), bolt(), frost()
    out["splash"] = mix((slap(0.25, 1300), 0.9), (bubbles(0.6, 120, 0.2), 0.6), (kenney("impactSoft_heavy_001", 0.9), 0.8), (thump(0.3, 180, 60), 0.6))
    out["zap"] = mix((slap(0.06, 3000), 0.9), (zap(0.45, 150, 0.12), 0.9), (kenney("impactPunch_heavy_002", 1.0), 0.8))
    out["shatter"] = mix((kenney("impactGlass_heavy_001", 1.0), 1.0), (kenney("impactGlass_light_002", 1.2), 0.5, 0.05), (slap(0.08, 1800), 0.6))
    out["click"] = mix((kenney("impactWood_light_000", 1.5), 0.6), (slap(0.03, 1700), 0.3))
    out["flames"], out["clap"] = flames(), clap()
    out["wind"], out["thunder"], out["snap"], out["skid"], out["bloom"] = wind(), thunder(), snap(), skid(), bloom()
    out["flare"], out["curtain"], out["stoke"], out["erupt"] = flare(), curtain(), stoke(), erupt()
    return out


def main():
    folder, target = sys.argv[1:]
    os.makedirs(target, exist_ok=True)
    total = 0
    for name, sound in build(folder).items():
        path = os.path.join(target, name + ".wav")
        sound = sound / np.abs(sound).max() * 0.9
        with wave.open(path, "wb") as file:
            file.setnchannels(1)
            file.setsampwidth(2)
            file.setframerate(RATE)
            file.writeframes((sound * 32767).astype("<i2").tobytes())
        total += os.path.getsize(path)
    print(f"{total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
