"""Makes voice.mp3 and words.json for the second half: pauses trimmed or stretched for the joke, same speed and loudness as the intro."""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = HERE + "/voice/take1.mp3"; SPEED, END = 1.08, 51.15
W = json.load(open(HERE + "/voice/take1_words.json"))
# silence in the take (from, to) -> how long it should be, in take seconds
PAUSES = [(1.261, 1.642, .30), (3.346, 3.880, .34), (6.021, 6.261, .20), (7.356, 7.801, .36), (8.865, 9.103, .20), (10.231, 10.549, .22), (11.566, 11.924, .34), (13.418, 13.688, .42), (15.580, 15.926, .55),
          (16.972, 17.214, .36), (18.581, 18.853, .27), (19.574, 19.968, .50), (21.171, 21.413, .22), (24.811, 25.109, .42), (27.943, 28.336, .55), (29.745, 30.063, .28), (30.967, 31.190, .24), (32.060, 32.413, .34),
          (33.386, 33.578, .19), (34.513, 34.722, .21), (36.188, 36.407, .30), (37.536, 37.767, 1.10), (39.948, 40.139, .24), (41.763, 42.125, .90), (44.053, 44.331, .55), (46.666, 47.017, .75), (48.047, 48.327, .50), (49.529, 50.005, .70)]
parts, at = [], 0.0                                                     # (from, to, silence after)
for a, b, want in PAUSES:
    room = .10 if want > .2 else want / 2; extra = max(0, want - (b - a)); cut = max(0, (b - a) - want)
    m = (a + b) / 2; parts.append((at, m - cut / 2, extra)); at = m + cut / 2
parts.append((at, END, 0))
def new(t):
    done = 0.0
    for a, b, gap in parts:
        if t <= b: return round((done + max(0, t - a)) / SPEED, 3)
        done += b - a + gap
    return round(done / SPEED, 3)
sent, lines = [], []
for w, a, b in W:
    sent.append(dict(text=w, start=new(a), end=new(b)))
    if w[-1] in '.!?"' or w.endswith("..."): lines.append(sent); sent = []
json.dump(dict(length=new(END), lines=lines), open(HERE + "/words.json", "w"), ensure_ascii=False, indent=1)
n = len(parts); f = f"[0]aresample=48000,asplit={n}" + "".join(f"[s{i}]" for i in range(n)) + ";"
f += "".join(f"[s{i}]atrim={a}:{b},asetpts=N/SR/TB,afade=in:d=0.008,afade=out:st={b - a - .008}:d=0.008" + (f",apad=pad_dur={gap}" if gap else "") + f"[p{i}];" for i, (a, b, gap) in enumerate(parts))
f += "".join(f"[p{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1,atempo={SPEED},loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", SRC, "-filter_complex", f, "-b:a", "192k", HERE + "/voice.mp3"], check=True)
print("length", new(END)); [print(l[0]["start"], l[-1]["end"], " ".join(f'{w["text"]}@{w["start"]}' for w in l)) for l in lines]
