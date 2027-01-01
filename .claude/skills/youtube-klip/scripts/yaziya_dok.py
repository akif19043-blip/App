#!/usr/bin/env python3
"""Videonun istenen aralıklarını yazıya döker; kesim ve altyazı için hassas süre verir.

  yaziya_dok.py video.mp4 -o satirlar.json 12:05-12:50 31:10-32:00
  yaziya_dok.py video.mp4 -o satirlar.json              # videonun tamamı

Çıktı: [{"bas": sn, "son": sn, "metin": "..."}]; süreler videonun başından itibaren.
"metin" elle düzeltilebilir: klip.py kelime sürelerini render sırasında hesaplar.
"""
import argparse, json, os, subprocess, sys, time

HZ = 16000


def sn(s):
    t = 0.0
    for p in str(s).strip().replace(",", ".").split(":"):
        t = t * 60 + float(p)
    return t


def saat(t):
    return f"{int(t) // 3600:02d}:{int(t) % 3600 // 60:02d}:{t % 60:05.2f}"


def ses(video, bas, sure):
    import numpy as np
    k = ["ffmpeg", "-v", "error", "-nostdin", "-ss", str(bas)]
    k += (["-t", str(sure)] if sure else []) + ["-i", video, "-vn", "-ac", "1", "-ar", str(HZ), "-f", "s16le", "-"]
    r = subprocess.run(k, capture_output=True)
    if r.returncode:
        sys.exit("ffmpeg: " + r.stderr.decode(errors="replace")[-600:])
    return np.frombuffer(r.stdout, "int16").astype("float32") / 32768


def bloklar(x, vad_yol):
    """Konuşma parçalarını en çok ~20 sn'lik bloklara toplar; kesimler sessizliğe denk gelir."""
    import sherpa_onnx as so
    c = so.VadModelConfig()
    c.silero_vad.model = vad_yol
    c.silero_vad.min_silence_duration = 0.25
    c.silero_vad.max_speech_duration = 15
    c.sample_rate = HZ
    v = so.VoiceActivityDetector(c, buffer_size_in_seconds=60)
    out = []

    def al():
        while not v.empty():
            b, n = v.front.start, len(v.front.samples)
            b, e = max(0, b - 1600), min(len(x), b + n + 1600)
            if out and e - out[-1][0] < 20 * HZ and b - out[-1][1] < HZ:
                out[-1][1] = e
            else:
                out.append([b, e])
            v.pop()
    for i in range(0, len(x), 512):
        v.accept_waveform(x[i:i + 512]); al()
    v.flush(); al()
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video"); a.add_argument("araliklar", nargs="*")
    a.add_argument("-o", "--cikti", default="satirlar.json")
    a.add_argument("--dil", default="tr")
    a = a.parse_args()
    import sherpa_onnx as so
    K = os.environ.get("YTKLIP_HOME", os.path.expanduser("~/.cache/youtube-klip"))
    M = f"{K}/turbo/turbo"
    tani = so.OfflineRecognizer.from_whisper(
        encoder=M + "-encoder.int8.onnx", decoder=M + "-decoder.int8.onnx", tokens=M + "-tokens.txt",
        language=a.dil, num_threads=min(8, os.cpu_count() or 4), enable_segment_timestamps=True)
    ar = [tuple(map(sn, s.split("-"))) for s in a.araliklar] or [(0, None)]
    satir, t0 = [], time.time()
    for bas, son in sorted(ar, key=lambda r: r[0]):
        x = ses(a.video, bas, son and son - bas)
        if not len(x):
            print(f"UYARI: {saat(bas)} videonun dışında kalıyor."); continue
        bl = bloklar(x, K + "/silero_vad.onnx")
        for i, (b, e) in enumerate(bl):
            s = tani.create_stream(); s.accept_waveform(HZ, x[b:e]); tani.decode_stream(s); r = s.result
            T = bas + b / HZ
            parca = list(zip(r.segment_timestamps, r.segment_durations, r.segment_texts)) or [(0, (e - b) / HZ, r.text)]
            for p, d, m in parca:
                if m.strip():
                    satir.append({"bas": round(T + p, 2), "son": round(min(T + p + d, bas + e / HZ), 2), "metin": m.strip()})
            if len(bl) > 20 and i % 10 == 9:
                print(f"%{100 * e // len(x)} ({time.time() - t0:.0f} sn)", flush=True)
                json.dump(satir, open(a.cikti, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    json.dump(satir, open(a.cikti, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    for s in satir[:400]:
        print(f"[{saat(s['bas'])} - {saat(s['son'])}] {s['metin']}")
    print(f"{len(satir)} satır, {time.time() - t0:.0f} sn -> {a.cikti}")


if __name__ == "__main__":
    main()
