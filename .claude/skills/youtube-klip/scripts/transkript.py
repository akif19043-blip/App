#!/usr/bin/env python3
"""Kullanıcının attığı transkripti tek biçime çevirir: her satır "[ss:dd:sn] metin".

  transkript.py girdi.txt -o transkript.txt

YouTube'daki "Transkripti göster" panelinden kopyalanan metni, .srt ve .vtt'yi tanır.
Yalnız standart kütüphane kullanır.
"""
import argparse, html, re, sys

SAAT = r"(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?"
# YouTube'un ekran okuyucu etiketi bazen kopyaya karışır: "1 dakika 5 saniye", "1 minute, 5 seconds"
ETIKET = re.compile(r"^\s*(?:\d+\s*(?:saat|dakika|saniye|hours?|minutes?|seconds?)\s*,?\s*)+", re.I)


def sn(m):
    s, d, n, k = m
    return int(s or 0) * 3600 + int(d) * 60 + int(n) + (float("0." + k) if k else 0)


def saat(t):
    t = int(t)
    return f"{t // 3600:02d}:{t % 3600 // 60:02d}:{t % 60:02d}"


def oku(metin):
    """[(saniye, metin)]"""
    metin = metin.lstrip("\ufeff").replace("\r", "")
    parca = []
    if "-->" in metin:  # srt / vtt
        for blok in re.split(r"\n\s*\n", metin):
            m = re.search(SAAT + r"\s*-->.*\n?", blok)
            if m:
                yazi = re.sub(r"<[^>]+>", "", blok[m.end():])
                for s in yazi.split("\n"):
                    s = html.unescape(s).strip()
                    # Otomatik altyazı vtt'si her satırı iki kez verir
                    if s and (not parca or parca[-1][1] != s):
                        parca.append((sn(m.groups()), s))
        return parca
    for satir in metin.split("\n"):
        satir = satir.strip()
        m = re.match(r"^[\[(]?" + SAAT + r"[\])]?(?!\d)\s*[-–—]?\s*", satir)
        if m:
            kalan = ETIKET.sub("", satir[m.end():]).strip()
            parca.append((sn(m.groups()), kalan))
        elif satir and parca:
            t, once = parca[-1]
            ek = satir if once else ETIKET.sub("", satir).strip()
            parca[-1] = (t, (once + " " + ek).strip())
    return [(t, s) for t, s in parca if s]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("girdi")
    a.add_argument("-o", "--cikti", default="transkript.txt")
    a = a.parse_args()
    p = oku(open(a.girdi, encoding="utf-8").read())
    if not p:
        sys.exit("Zaman damgası bulunamadı. Transkriptte 12:34 gibi süreler olmalı "
                 "(YouTube panelinde 'Zaman damgalarını aç/kapat' kapalı kalmış olabilir).")
    with open(a.cikti, "w", encoding="utf-8") as f:
        f.writelines(f"[{saat(t)}] {s}\n" for t, s in p)
    geri = [saat(y[0]) for x, y in zip(p, p[1:]) if y[0] < x[0]]
    print(f"{len(p)} satır, {saat(p[0][0])} - {saat(p[-1][0])} -> {a.cikti}")
    if geri:
        print(f"UYARI: süre {len(geri)} yerde geriye gidiyor (ilk: {geri[0]}); iki transkript birleşmiş olabilir.")


if __name__ == "__main__":
    main()
