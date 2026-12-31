"""Sound effects, all made here from numbers (no samples), then mixed under the voice: python3 sounds.py [voice.mp3 sound.wav]
Only for things you can see. Times match anim.py."""
import json, os, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); VOICE, OUT = sys.argv[1:3] if len(sys.argv) > 2 else (HERE + "/voice.mp3", HERE + "/sound.wav"); R = 48000; END = json.load(open(HERE + "/shots.json"))[-1]["end"]; N = int(END * R); fx = np.zeros(N); rnd = np.random.RandomState(3)
T = lambda d: np.arange(int(d * R)) / R
def put(t, s, vol):
    i = int(t * R); s = s[: max(0, N - i)] * vol; fx[i:i + len(s)] += s
def band(s, lo, hi):
    F = np.fft.rfft(s); f = np.fft.rfftfreq(len(s), 1 / R); return np.fft.irfft(F * np.clip((f - lo) / (lo * .3 + 1), 0, 1) * np.clip((hi - f) / (hi * .3), 0, 1), len(s))
def tone(f, d, dec): t = T(d); f = np.broadcast_to(f, t.shape); return np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * dec)
def noise(d, lo, hi): s = band(rnd.normal(size=int(d * R)), lo, hi); return s / np.abs(s).max()
def whistle(d=.20): t = T(d); return np.sin(2 * np.pi * np.cumsum(2350 + 130 * np.sign(np.sin(2 * np.pi * 34 * t))) / R) * np.minimum(1, t / .012) * np.minimum(1, (d - t) / .04) + .12 * noise(d, 2000, 5000)
def thud(f=85, d=.22): t = T(d); return tone(f * (1 + .9 * np.exp(-t * 40)), d, 18) + .25 * noise(d, 100, 900) * np.exp(-t * 60)
def whoosh(d, lo=300, hi=2600): t = T(d); return noise(d, lo, hi) * np.sin(np.pi * np.minimum(1, t / d)) ** 2
def boing(f0, f1, d): t = T(d); return tone(f0 + (f1 - f0) * (t / d) ** .6, d, 6) * np.minimum(1, t / .008)
def click(f, d=.05): return tone(f, d, 90) + .4 * noise(d, f, f * 3) * np.exp(-T(d) * 120)
def crash(d=.5): t = T(d); return .8 * noise(d, 80, 5000) * np.exp(-t * 14) + thud(65, d) + .3 * noise(d, 2500, 9000) * np.exp(-t * 26)

put(.04, whoosh(.30), .10); put(1.98, boing(300, 520, .12), .06); put(2.56, boing(520, 300, .10), .06)
put(3.64, boing(260, 620, .20), .16); put(3.92, thud(150, .14), .22)
for t, v in ((4.86, .22), (5.08, .22), (5.55, .10), (6.10, .10), (6.62, .10), (7.45, .09), (8.08, .10), (8.50, .09), (9.00, .08), (9.68, .08), (10.01, .08), (17.86, .13), (18.18, .16)): put(t, whistle(), v)
put(5.80, thud(120, .12), .12); put(6.50, whoosh(.42), .16); put(6.98, thud(170, .12), .16)
put(8.06, whoosh(.34, 150, 1500), .20); put(8.32, thud(90), .30)
for i in range(9): put(8.36 + i * .052 + rnd.uniform(0, .012), click(700 + 260 * (i % 3)), .16 * .84 ** i)
t = T(.42); put(9.02, np.sign(np.sin(2 * np.pi * np.cumsum(55 + 45 * t / .42) / R)) * noise(.42, 300, 1400) * np.sin(np.pi * t / .42), .16)
for i in range(6):
    if 9.35 + .33 * i < 11.2: put(9.35 + .33 * i, thud(70, .20), .34 if i < 3 else .24)
t = T(1.25); put(11.25, (np.sin(2 * np.pi * 2093 * t) + .7 * np.sin(2 * np.pi * 2637 * t)) * (.35 + .65 * (np.sin(2 * np.pi * 15 * t) > 0)) * np.minimum(1, t / .01) * np.interp(t, [0, .5, .75, 1.25], [1, .7, .55, .65]), .085)
put(12.34, whoosh(.16), .16); put(12.50, crash(.35), .40); put(12.52, tone(1500, .5, 9) + tone(2230, .5, 11), .07)
put(12.92, whoosh(.24, 500, 4000), .26); put(13.16, crash(.55), .48); put(13.17, tone(1870, .7, 6) + .6 * tone(2790, .7, 8), .06)
for i in range(11): put(13.30 + rnd.uniform(0, .55), click(rnd.uniform(500, 1500), .04), .10)
put(14.70, whoosh(.40, 900, 7000), .26); put(15.02, click(1100, .06), .12)
for i in range(4): put(15.35 + i * .04, click(420, .05), .10)
put(15.52, crash(.35), .36); put(15.54, whoosh(.24), .20)
for i in range(8): put(15.72 + rnd.uniform(0, .45), click(rnd.uniform(400, 1200), .04), .09)
for f, a in ((1568, 1), (2093, .8), (3136, .5)): put(17.16 + (f > 1600) * .05, tone(f, .8, 6), .085 * a)
put(18.18, boing(240, 560, .18), .14); put(18.40, thud(120, .16), .22)
for i in range(11): put(18.52 + i * .0924, click(520 if i % 2 else 640, .04), .11)

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", VOICE, "-ac", "1", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
v = np.zeros(N); a = np.frombuffer(raw, np.float32)[:N]; v[:len(a)] = a
env = np.sqrt(np.convolve(v ** 2, np.ones(4800) / 4800, "same")); duck = 1 - .45 * np.clip(env / .10, 0, 1)            # effects step back while he speaks
fx *= duck; m = v + fx; fade = np.minimum(1, (N - np.arange(N)) / (.12 * R)); m = np.tanh(m * fade / .92) * .92
talk = env > .03; db = lambda s: 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9)
print(f"voice {db(v[talk]):.1f} dB, effects while he speaks {db(fx[talk]):.1f} dB, peak {np.abs(m).max():.2f}, length {END}")
(np.repeat(m[:, None], 2, 1) * 32767).astype("<i2").tofile("/tmp/zeki_mix.raw"); subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(R), "-ac", "2", "-i", "/tmp/zeki_mix.raw", OUT], check=True); os.remove("/tmp/zeki_mix.raw")
