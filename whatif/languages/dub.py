"""Puts a translated voice on the film: python3 dub.py english take2 [take1:6,9]
(take1:6,9 borrows phrases 6 and 9 from another take)
Every phrase starts when the same phrase starts in the Turkish voice. Long pauses are shortened first; the voice is at most 10% faster."""
import json, os, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); V = HERE + "/../video"; R = 48000; SPEED = 1.10; GAP = .05; FILM = 584 / 30
START = [.074, 3.159, 5.419, 7.319, 8.834, 10.306, 11.312, 12.969, 14.344, 15.395, 16.653, 17.783]                # Turkish phrase starts, from words.json
EARLY = dict(english=.12, spanish=.25)                                            # how far a late phrase may start before its picture
LAST = dict(english=["years?", "whistle.", "block.", "desk.", "bed...", "it!", "alarm.", "wall.", "curtains.", "too.", "winks:", 'day."'],
            spanish=["secreto?", "silbato.", "cubo.", "escritorio.", "cama...", "dentro!", "alarma.", "pared.", "cortina.", "ventana.", "ojo:", 'pierna."'])
ff = lambda *a, **k: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, **k)
lang, take = sys.argv[1:3]; D = f"{HERE}/{lang}"


def phrases(take):
    a = np.frombuffer(ff("-i", f"{D}/{take}.mp3", "-ac", "1", "-ar", str(R), "-f", "f32le", "-", capture_output=True).stdout, np.float32)
    env = np.sqrt(np.convolve(a ** 2, np.ones(R // 50) / (R // 50), "same")); quiet = env < .012 * max(1, env.max() / .4); W = json.load(open(f"{D}/{take}_words.json"))
    def silences(i, j):
        d = np.diff(np.r_[0, quiet[i:j].astype(int), 0]); return [(i + p, i + q) for p, q in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1))]

    cut, text, i = [0], [], 0                                                       # cut between phrases in the middle of the longest silence near the border
    have = [w for w in LAST[lang] if any(x[0] == w for x in W)]                  # a take may hold only some of the phrases
    for n, w in enumerate(have):
        j = next(x for x in range(i, len(W)) if W[x][0] == w); text.append(" ".join(x[0] for x in W[i:j + 1])); i = j + 1
        if i < len(W): p, q = max(silences(int((W[j][2] - .35) * R), int((W[i][1] + .20) * R)), key=lambda s: s[1] - s[0]); cut.append((p + q) // 2)
    cut.append(len(a)); parts = []
    for i, j in zip(cut, cut[1:]):
        on = np.flatnonzero(~quiet[i:j]); i, j = i + max(0, on[0] - int(.02 * R)), min(j, i + on[-1] + int(.05 * R)); out, at = [], i
        for p, q in silences(i, j):
            if q - p > .09 * R: k = int(.035 * R); out.append(a[at:p + k]); at = q - k
        out.append(a[at:j]); f = np.linspace(0, 1, int(.006 * R)); out = [np.r_[x[:len(f)] * f, x[len(f):-len(f)], x[-len(f):] * f[::-1]] for x in out]
        raw = np.concatenate(out).astype("<f4").tobytes(); parts.append(np.frombuffer(ff("-f", "f32le", "-ar", str(R), "-ac", "1", "-i", "-", "-af", f"atempo={SPEED}", "-f", "f32le", "-", input=raw, capture_output=True).stdout, np.float32))
    return dict(zip([LAST[lang].index(w) for w in have], zip(parts, text)))


got = phrases(take)
if len(sys.argv) > 3:
    other, nums = sys.argv[3].split(":"); more = phrases(other)
    for n in nums.split(","): got[int(n) - 1] = more[int(n) - 1]
parts, text = zip(*(got[n] for n in range(12)))
L = [len(p) / R for p in parts]; t = list(START)
for _ in range(300):                                                           # share out the little overlaps: later for the next, a bit earlier for this one
    for k in range(11):
        o = t[k] + L[k] + GAP - t[k + 1]
        if o > 0: t[k + 1] += o * .5; t[k] = max(t[k] - o * .5, .03 if k == 0 else START[k] - (EARLY[lang] if k > 6 else .12))
for k in range(11): t[k + 1] = max(t[k + 1], t[k] + L[k] + GAP * .6)
v = np.zeros(int(round(FILM * R)))
for s, p in zip(t, parts): i = int(s * R); n = min(len(p), len(v) - i); v[i:i + n] += p[:n]
for k in range(12): print(f"{t[k]:6.2f} - {t[k] + L[k]:5.2f}  moved {t[k] - START[k]:+.2f}  {text[k]}")
assert t[-1] + L[-1] < FILM - .05, "the last line runs over the end"
ff("-f", "f32le", "-ar", str(R), "-ac", "1", "-i", "-", "-af", f"loudnorm=I=-15:TP=-1.5:LRA=9,aresample={R}", "-b:a", "192k", f"{D}/voice.mp3", input=v.astype("<f4").tobytes())
subprocess.run([sys.executable, V + "/sounds.py", f"{D}/voice.mp3", f"{D}/mix.wav"], check=True)
ff("-i", f"{D}/mix.wav", "-af", f"apad,atrim=0:{FILM}", f"{D}/audio_{lang}.wav"); os.remove(f"{D}/mix.wav")
ff("-i", V + "/zeki_film.mp4", "-i", f"{D}/audio_{lang}.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", f"{D}/film_{lang}.mp4")
print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,duration", "-of", "csv=p=0", f"{D}/film_{lang}.mp4"], capture_output=True, text=True).stdout)
