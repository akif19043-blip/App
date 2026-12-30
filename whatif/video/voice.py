"""Makes voice.mp3 and words.json from the ElevenLabs take: shorter pauses, 8% faster, same loudness.
Word times below came with the take (seconds)."""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = HERE + "/voice/take1.mp3"; SPEED, END = 1.08, 21.92
WORDS = """Ya .08 .24|oyuncak .32 .8|ayın .84 1.04|seni 1.12 1.44|10 1.52 1.6|yıldır 1.68 2|gizlice 2.08 2.48|eğitiyorsa? 2.52 3.2
Her 3.65 3.84|gece 3.92 4.16|sen 4.24 4.4|uyurken 4.48 4.88|düdüğünü 4.96 5.36|takıyor. 5.44 5.91
İlk 6.41 6.56|gece, 6.64 7.08|bir 7.23 7.36|küp 7.44 7.6|kaldırıyorsun. 7.64 8.30
Birinci 8.65 9.12|yıl, 9.2 9.48|masayı. 9.6 10.14
Beşinci 10.38 10.88|yıl, 10.96 11.24|yatağı... 11.36 11.82|içindeyken! 11.97 12.86
Bu 13.17 13.28|sabah 13.36 13.68|alarmı 13.76 14.08|susturuyorsun. 14.12 14.81|Saat 15.02 15.36|duvara 15.44 15.76|gömülüyor. 15.84 16.31
Perdeyi 16.68 17.04|açıyorsun. 17.12 17.66|Pencere 17.92 18.32|elinde 18.36 18.64|kalıyor. 18.72 19.07
Ayı 19.42 19.68|göz 19.76 19.92|kırpıyor: 20 20.45|Yarın 20.70 21.04|bacak 21.12 21.44|günü. 21.52 21.80"""
PAUSES = [(3.195, 3.653, .22), (5.906, 6.406, .18), (8.304, 8.652, .16), (10.144, 10.377, .14), (12.860, 13.174, .20),
          (14.809, 15.019, .15), (16.309, 16.685, .20), (17.656, 17.920, .16), (19.074, 19.416, .20), (20.445, 20.704, .20)]
keep, at = [], 0.0                                                     # what stays: cut the middle of each long pause
for a, b, want in PAUSES: keep.append((at, a + want / 2)); at = b - want / 2
keep.append((at, END))

def new(t):
    done = 0.0
    for a, b in keep:
        if t <= b: return round((done + max(0, t - a)) / SPEED, 3)
        done += b - a
    return round(done / SPEED, 3)

lines = [[dict(text=w.rsplit(" ", 2)[0], start=new(float(w.split()[-2])), end=new(float(w.split()[-1]))) for w in l.split("|")] for l in WORDS.split("\n")]
json.dump(dict(length=new(END), lines=lines), open(HERE + "/words.json", "w"), ensure_ascii=False, indent=1)
f = "".join(f"[0]atrim={a}:{b},asetpts=N/SR/TB,afade=in:d=0.008,afade=out:st={b - a - .008}:d=0.008[p{i}];" for i, (a, b) in enumerate(keep))
f += "".join(f"[p{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=0:a=1,atempo={SPEED},loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", SRC, "-filter_complex", f, "-b:a", "192k", HERE + "/voice.mp3"], check=True)
print("length", new(END)); [print(l[0]["start"], l[-1]["end"], " ".join(w["text"] for w in l)) for l in lines]
