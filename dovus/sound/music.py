"""Oyunun müziklerini hazırlar: python music.py <battle_theme_a.mp3> <The 9th Circle V2.ogg> <çıktı klasörü>

Parçalar CC0'dır (kaynaklar CREDITS.md dosyasında). Burada yalnızca kesilir, ses yükseklikleri eşitlenir ve
döngünün eki duyulmayacak hale getirilir: müzik `start + length` anına gelince `start` anına atlar.

Kayıtlar:
- `npm pack @netforge/asset-library-files@0.2.0`, içindeki `library/audio/music/battle_theme_a.mp3`
- Ubuntu'nun `cdogs-sdl-data` 2.0.0 paketi, içindeki `music/end/The 9th Circle V2.ogg`
Gerekenler: numpy ve ffmpeg. Çıktı oyunda `public/music` klasörüdür; döngü süreleri `src/audio/music.ts` içindedir.
"""
import os
import subprocess
import sys

import numpy as np

RATE = 44100
# Döngü tam ölçü sayısıdır: 146 vuruşla 48 ölçü, 90 vuruşla 16 ölçü. Parçanın iki ucu burada aynı çalar.
TRACKS = {
    "fight": {"start": 1.5, "length": 48 * 4 * 60 / 146},
    "menu": {"start": 13.68, "length": 16 * 4 * 60 / 90},
}
# Eski sondan yeni başa geçişin süresi.
FADE = 0.08
# MP3 sesi birkaç milisaniye kaydırır; döngünün iki ucunda bu kadar fazlası aynı olsun ki ek yine tutsun.
SLACK = 0.06
LOUDNESS = -16


def read(path):
    raw = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(float)


def looped(sound, start, length):
    at = lambda seconds: round(seconds * RATE)
    first, last, slack, fade = at(start), at(start + length), at(SLACK), at(FADE)
    out = np.concatenate([sound[:last], sound[first:first + slack]])
    out[last - slack:last] = sound[first - slack:first]
    t = np.linspace(0, np.pi / 2, fade)[:, None]
    seam = slice(last - slack - fade, last - slack)
    out[seam] = sound[seam] * np.cos(t) ** 2 + sound[first - slack - fade:first - slack] * np.sin(t) ** 2
    return out


def loudness(sound):
    report = subprocess.run(
        ["ffmpeg", "-hide_banner", "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-i", "-", "-af", "ebur128", "-f", "null", "-"],
        input=sound.astype(np.float32).tobytes(), check=True, capture_output=True,
    ).stderr.decode()
    return float(report.rsplit("I:", 1)[1].split()[0])


def main():
    fight, menu, out = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    for name, path in (("fight", fight), ("menu", menu)):
        sound = looped(read(path), **TRACKS[name])
        sound *= 10 ** ((LOUDNESS - loudness(sound)) / 20)
        sound *= min(1, 0.89 / np.abs(sound).max())
        target = os.path.join(out, f"{name}.mp3")
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-i", "-", "-map_metadata", "-1",
             "-c:a", "libmp3lame", "-b:a", "128k", target],
            input=sound.astype(np.float32).tobytes(), check=True,
        )
        print(name, f"{len(sound) / RATE:.2f} sn, {os.path.getsize(target) / 1e6:.2f} MB, döngü:", TRACKS[name])


if __name__ == "__main__":
    main()
