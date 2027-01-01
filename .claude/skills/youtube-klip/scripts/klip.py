#!/usr/bin/env python3
"""Plandaki klipleri keser, kadrajlar, altyazı basar ve kontrol görselleri çıkarır.

  klip.py plan.json [--yalniz 01,03]

plan.json (süreler "12:05.3" ya da saniye):
{
  "video": "yayin.mp4", "satirlar": "satirlar.json", "cikti": "klipler",
  "klipler": [{
    "ad": "01-oyun-plani",
    "baslik": "Asıl sorun futbolcular değil",        # isteğe bağlı, üstte ilk 4 sn
    "parcalar": [{"bas": "12:05.3", "son": "12:41"}], # birden çoksa sırayla birleşir
    "bicim": "otomatik",   # otomatik | kirp | bol | bulanik | yatay
    "altyazi": true
  }]
}
"kirp" için parçaya "odak": 0-1 (yatay merkez) yazılırsa yüz takibi yerine o kullanılır.
"bol" için parçaya "odaklar": [üst, alt] yazılabilir.
"""
import argparse, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
from yaziya_dok import sn, ses, HZ

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1080, 1920


def calistir(k):
    r = subprocess.run(k, capture_output=True, text=True, errors="replace")
    if r.returncode:
        raise RuntimeError(r.stderr[-1500:])
    return r.stdout


def bilgi(v):
    d = json.loads(calistir(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", v]))
    vs = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    if not vs or not any(s["codec_type"] == "audio" for s in d["streams"]):
        sys.exit(f"{v}: görüntü ya da ses yok; video doğru inmemiş olabilir.")
    p, q = map(int, vs["avg_frame_rate"].split("/"))
    return vs["width"], vs["height"], min(60, max(24, p / q if q else 30)), float(d["format"]["duration"])


def sessize_kaydir(video, t, geri, ileri, sure):
    """Kesimi pencere içindeki en sessiz ana taşır ki kelime ortadan bölünmesin."""
    b = max(0, t - geri); x = ses(video, b, min(sure, t + ileri) - b)
    n = HZ // 50
    if len(x) < 4 * n:
        return t
    e = np.sqrt(np.convolve(np.square(x), np.ones(3 * n) / (3 * n), "same")[::n])
    i = np.arange(len(e)) * n / HZ + b
    # Eşit sessizlikte istenen ana yakın olan kazansın
    return float(i[np.argmin(20 * np.log10(e + 1e-4) + 6 * np.abs(i - t))])


# ---------- kadraj ----------
def yuzler(video, bas, son, w, h):
    """Saniyede 3 kare: [(t, sahne_no, [(merkez_x 0-1, genişlik 0-1)])]"""
    gw = 640; gh = round(gw * h / w / 2) * 2
    r = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-ss", str(bas), "-t", str(son - bas), "-i", video,
                        "-vf", f"fps=3,scale={gw}:{gh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True)
    kare = np.frombuffer(r.stdout, np.uint8)
    kare = kare[:len(kare) // (gw * gh * 3) * gw * gh * 3].reshape(-1, gh, gw, 3)
    det = cv2.FaceDetectorYN.create(f"{KOK}/assets/yuz_yunet.onnx", "", (gw, gh), 0.7)
    out, sahne, once = [], 0, None
    for i, k in enumerate(kare):
        k = np.ascontiguousarray(k)
        kucuk = cv2.resize(k, (32, 18)).astype(np.int16)
        if once is not None and np.abs(kucuk - once).mean() > 28:
            sahne += 1
        once = kucuk
        f = det.detect(k)[1]
        f = [] if f is None else [((x[0] + x[2] / 2) / gw, x[2] / gw) for x in f if x[2] > 0.03 * gw]
        en = max((g for _, g in f), default=0)
        out.append((i / 3, sahne, [q for q in f if q[1] > en * 0.5]))  # arka plandaki küçük yüzler sayılmaz
    return out


def bicim_sec(y):
    n = [len(f) for *_, f in y if f]
    if len(n) < len(y) * 0.4:
        return "bulanik"
    o = float(np.median(n))
    if o == 1:
        return "kirp"
    if o == 2:
        xs = np.array([sorted(c for c, _ in f) for *_, f in y if len(f) == 2])
        if np.median(xs[:, 1] - xs[:, 0]) > 0.25 and xs.std(axis=0).max() < 0.08:
            return "bol"
    return "bulanik"


def kadraj(parca, y, bicim, w, h):
    """[giris] -> [cikis] için ffmpeg filtresi (1080x1920)."""
    if bicim == "kirp":
        cw = min(w, int(h * 9 / 16) // 2 * 2)
        kon = lambda c: int(min(max(c * w - cw / 2, 0), w - cw))
        if "odak" in parca:
            x = str(kon(parca["odak"]))
        else:
            merkez, son = [], 0.5
            for s in sorted({a[1] for a in y}):  # her sahnede sabit kadraj: titreme olmaz
                c = [max(f, key=lambda q: q[1])[0] for _, z, f in y if z == s and f]
                son = float(np.median(c)) if c else son
                merkez.append((next(t for t, z, _ in y if z == s), kon(son)))
            x = str(merkez[-1][1]) if merkez else str(kon(0.5))
            for (_, v), (t2, _) in reversed(list(zip(merkez, merkez[1:]))):
                x = f"if(lt(t\\,{max(0, t2 - 0.17):.2f})\\,{v}\\,{x})"
        return f"crop={cw}:{h}:{x}:0,scale={W}:{H}:flags=lanczos"
    if bicim == "bol":
        o = parca.get("odaklar")
        if not o:
            xs = [sorted(c for c, _ in f) for *_, f in y if len(f) == 2]
            o = np.median(np.array(xs), axis=0).tolist() if xs else [0.25, 0.75]
        cw = min(w // 2, int(h * 9 / 8)) // 2 * 2; ch = int(cw * 8 / 9) // 2 * 2
        g = [int(min(max(c * w - cw / 2, 0), w - cw)) for c in o]
        ust = (h - ch) // 3
        return (f"split[u][a];[u]crop={cw}:{ch}:{g[0]}:{ust},scale={W}:{H // 2}:flags=lanczos[u1];"
                f"[a]crop={cw}:{ch}:{g[1]}:{ust},scale={W}:{H // 2}:flags=lanczos[a1];[u1][a1]vstack")
    if bicim == "bulanik":
        return (f"split[z][o];[z]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=12,"
                f"eq=brightness=-0.12,scale={W}:{H}[z1];[o]scale={W}:-2:flags=lanczos[o1];[z1][o1]overlay=0:(H-h)/2")
    return f"scale={H}:{W}:force_original_aspect_ratio=decrease:flags=lanczos,pad={H}:{W}:-1:-1"


# ---------- altyazı ----------
def kelimeler(satir, x, x0):
    """Satırdaki kelimelere süre dağıtır; süre yalnız ses olan anlara paylaştırılır."""
    m = satir["metin"].split()
    b, s = satir["bas"], max(satir["son"], satir["bas"] + 0.2)
    n = HZ // 50
    d = x[int(max(0, b - x0) * HZ):int((s - x0) * HZ)]
    e = np.array([np.sqrt(np.mean(d[i:i + n] ** 2)) for i in range(0, len(d) - n, n)])
    sesli = (e > max(0.004, np.percentile(e, 95) * 0.08)).astype(float) if len(e) > 5 else np.ones(5)
    kum = np.concatenate([[0], np.cumsum(sesli + 1e-3)]); kum /= kum[-1]
    zaman = np.linspace(b, s, len(kum))
    ag = np.cumsum([0] + [len(k) + 1 for k in m]); ag = ag / ag[-1]
    t = np.interp(ag, kum, zaman)
    return [[float(t[i]), float(t[i + 1]), k] for i, k in enumerate(m)]


def ass_saat(t):
    c = max(0, round(t * 100))
    return f"{c // 360000}:{c // 6000 % 60:02d}:{c // 100 % 60:02d}.{c % 100:02d}"


def altyazi(kel, baslik, sure, bicim, yol):
    yatay = bicim == "yatay"
    gw, gh = (H, W) if yatay else (W, H)
    # Alttaki ~%20 TikTok/Reels/Shorts düğmelerinin altında kalır, yazı oraya inmez
    y = {"kirp": 1370, "bol": 965, "bulanik": 1400, "yatay": 960}[bicim]
    # Başlık yüze binmesin: "bol"da iki kişinin arasında, altyazının hemen üstünde durur
    by, hiza = {"kirp": (150, 8), "bol": (890, 2), "bulanik": (330, 8), "yatay": (60, 8)}[bicim]
    fs, sinir = (64, 34) if yatay else (84, 20)
    b = [f"[Script Info]\nScriptType: v4.00+\nPlayResX: {gw}\nPlayResY: {gh}\nWrapStyle: 0\n\n[V4+ Styles]\n"
         "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
         f"Style: Alt,Inter ExtraBold,{fs},&H00FFFFFF,&H0,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,6,2,5,70,70,0,1\n"
         f"Style: Baslik,Inter ExtraBold,{60 if yatay else 68},&H00101010,&H0,&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,3,16,0,8,110,110,0,1\n\n"
         "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"]
    tem = lambda s: s.replace("\\", "").replace("{", "(").replace("}", ")")
    if baslik:
        bs = sure if bicim == "bulanik" else min(4, sure)
        b.append(f"Dialogue: 1,{ass_saat(0)},{ass_saat(bs)},Baslik,,0,0,0,,{{\\an{hiza}\\pos({gw // 2},{by})}}{tem(baslik)}\n")
    grup = []
    for k in kel:
        g = grup[-1] if grup else None
        if g and len(" ".join(q[2] for q in g + [k])) <= sinir and k[0] - g[-1][1] < 0.5 and not re.search(r"[.!?…]$", g[-1][2]):
            g.append(k)
        else:
            grup.append([k])
    for i, g in enumerate(grup):
        bit = min(g[-1][1] + 0.35, grup[i + 1][0][0] if i + 1 < len(grup) else sure, sure)
        for j, k in enumerate(g):
            s, e = k[0], (g[j + 1][0] if j + 1 < len(g) else max(bit, k[1]))
            if round(e * 100) <= round(s * 100):
                continue
            yazi = " ".join(f"{{\\c&H00E5FF&}}{tem(q[2])}{{\\c&HFFFFFF&}}" if q is k else tem(q[2]) for q in g)
            b.append(f"Dialogue: 0,{ass_saat(s)},{ass_saat(e)},Alt,,0,0,0,,{{\\pos({gw // 2},{y})}}{yazi}\n")
    open(yol, "w", encoding="utf-8").writelines(b)


# ---------- bir klip ----------
def yap(k, plan, bil, satirlar, cikti):
    v = plan["video"]; w, h, fps, toplam = bil
    parcalar, kel, t0 = [], [], 0.0
    for p in k["parcalar"]:
        b, s = sn(p["bas"]), sn(p["son"])
        if not 0 <= b < s <= toplam + 1:
            raise ValueError(f"süre hatalı: {p['bas']} - {p['son']} (video {toplam:.0f} sn)")
        b = sessize_kaydir(v, b, 0.4, 0.15, toplam); s = min(toplam, sessize_kaydir(v, s, 0.15, 0.5, toplam))
        x0 = max(0, b - 2); x = ses(v, x0, s - x0 + 2)
        for r in satirlar:
            if r["son"] > b and r["bas"] < s:
                for c, d, m in kelimeler(r, x, x0):
                    if b - 0.05 <= (c + d) / 2 <= s + 0.05:
                        kel.append([max(0, c - b) + t0, min(d, s) - b + t0, m])
        parcalar.append((p, b, s)); t0 += s - b
    bicim = k.get("bicim", "otomatik")
    yz = [yuzler(v, b, s, w, h) if bicim in ("otomatik", "kirp", "bol") else [] for _, b, s in parcalar]
    if bicim == "otomatik":
        bicim = "kirp" if w <= h * 0.6 else bicim_sec([a for y in yz for a in y])
    ass = f"{cikti}/.{k['ad']}.ass"
    altyazi(kel if k.get("altyazi", True) else [], k.get("baslik"), t0, bicim, ass)
    gir, f = [], []
    for i, ((p, b, s), y) in enumerate(zip(parcalar, yz)):
        gir += ["-ss", f"{b:.3f}", "-t", f"{s - b:.3f}", "-i", v]
        # bol/bulanik içindeki etiketler parçalar arasında çakışmasın
        kd = re.sub(r"\[(\w+)\]", lambda m: f"[{m[1]}_{i}]", kadraj(p, y, bicim, w, h))
        f.append(f"[{i}:v]setpts=PTS-STARTPTS,fps={fps:.3f},{kd},setsar=1,format=yuv420p[v{i}]")
        f.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,"
                 f"afade=t=in:d=0.03,afade=t=out:st={max(0, s - b - 0.05):.3f}:d=0.05[a{i}]")
    n = len(parcalar)
    kac = lambda q: q.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    f.append("".join(f"[v{i}][a{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=1[vc][ac]")
    f.append(f"[vc]ass=filename='{kac(ass)}':fontsdir='{kac(KOK + '/assets')}'[vo];[ac]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[ao]")
    yol = f"{cikti}/{k['ad']}.mp4"
    calistir(["ffmpeg", "-v", "error", "-nostdin", "-y", *gir, "-filter_complex", ";".join(f), "-map", "[vo]", "-map", "[ao]",
              "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
              "-movflags", "+faststart", yol])
    os.remove(ass)
    gercek = bilgi(yol)[3]
    os.makedirs(f"{cikti}/kontrol", exist_ok=True)
    calistir(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", yol, "-vf", f"fps=8/{gercek:.3f},scale={480 if bicim == 'yatay' else 270}:-2,tile={'4x2' if bicim == 'yatay' else '8x1'}",
              "-frames:v", "1", f"{cikti}/kontrol/{k['ad']}.jpg"])
    uyari = "" if abs(gercek - t0) < 0.3 else f"  UYARI: beklenen {t0:.1f} sn"
    if k.get("altyazi", True) and not kel:
        uyari += "  UYARI: bu aralık için yazı yok, altyazısız"
    aralik = ", ".join(f"{b:.2f}-{s:.2f}" for _, b, s in parcalar)
    return f"{yol}: {gercek:.1f} sn, {bicim}, {os.path.getsize(yol) / 1e6:.1f} MB [{aralik}]{uyari}\n  «{' '.join(q[2] for q in kel)}»"


def main():
    a = argparse.ArgumentParser()
    a.add_argument("plan"); a.add_argument("--yalniz", default="")
    a = a.parse_args()
    plan = json.load(open(a.plan, encoding="utf-8"))
    kok = os.path.dirname(os.path.abspath(a.plan))
    tam = lambda p: p if os.path.isabs(p) else os.path.join(kok, p)
    plan["video"] = tam(plan["video"]); cikti = tam(plan.get("cikti", "klipler")); os.makedirs(cikti, exist_ok=True)
    satirlar = json.load(open(tam(plan["satirlar"]), encoding="utf-8")) if plan.get("satirlar") else []
    sec = [s for s in a.yalniz.split(",") if s]
    ks = [k for k in plan["klipler"] if not sec or any(k["ad"].startswith(s) for s in sec)]
    for k in ks:
        if not re.fullmatch(r"[\w-]+", k["ad"]):
            sys.exit(f"Klip adı yalnız harf, rakam ve tire içerebilir: {k['ad']}")
    bil, hata = bilgi(plan["video"]), 0
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) // 4)) as h:
        for k, i in [(k, h.submit(yap, k, plan, bil, satirlar, cikti)) for k in ks]:
            try:
                print(i.result(), flush=True)
            except Exception as e:
                hata += 1; print(f"HATA {k['ad']}: {e}", flush=True)
    sys.exit(1 if hata else 0)


if __name__ == "__main__":
    main()
