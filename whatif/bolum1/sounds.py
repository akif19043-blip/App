"""Effects for the second half, mixed under the voice, then joined to the intro's sound: python3 sounds.py  ->  episode.wav
Only for things you can see. Times match scenes.py."""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), "lib"))
from sfx import *
END = json.load(open(HERE + "/shots.json"))[-1]["end"]; k = Track(END); put = k.put
put(3.62, boing(260, 620, .20), .15); put(3.92, thud(150, .14), .20); put(4.52, click(900), .12); put(5.02, whistle(), .20)
put(5.98, paper(.42), .22); put(6.40, click(500), .10)
for t in (7.36, 8.66, 9.98): put(t - .02, scratch(.14, 9), .20); put(t + .10, click(1250, .06), .16)
for t in (9.28, 9.566, 9.85): put(t, thud(130, .14), .16)
put(11.36, scratch(.50, 8), .18); put(12.50, whoosh(.36), .20); put(12.50, boing(240, 640, .24), .14); put(12.96, thud(95), .32)
put(15.12, paper(.34), .16); put(15.44, thud(210, .10), .12)
put(19.10, click(480, .06), .30); put(19.12, boing(420, 900, .12), .10); put(19.47, click(1300), .16); put(19.68, click(1500), .10)
t = T(1.45); put(19.80, noise(1.45, 300, 1500) * (.6 + .4 * np.sin(2 * np.pi * 9 * t)) * np.minimum(1, t / .05) * np.minimum(1, (1.45 - t) / .2), .07)
for q in (20.16, 20.53): put(q, click(1200), .14)
for i in range(4): put(21.28 + .092 * i, click(900 + 90 * i, .04), .10)
put(21.62, boing(760, 210, .34), .11); put(22.546, thud(230, .10), .16); put(22.546, click(1100), .12); put(22.78, click(1300), .08); put(22.92, chime(), .06)
put(26.55, whoosh(.85, 500, 2400), .14); put(27.44, whoosh(.50, 300, 1500), .14)
put(29.30, creak(.92, 48, 95), .17); put(30.02, thud(60, .30), .22)
put(30.10, rumble(4.0), .20)
for i in range(46): put(30.25 + i * .036 + rnd.uniform(0, .02), click(rnd.uniform(600, 1800), .04), .05 + .03 * (i % 3 == 0))
put(31.92, boing(330, 190, .22), .20); put(31.92, thud(170, .12), .24); put(32.70, whoosh(1.20, 250, 1800), .16)
put(34.18, whoosh(.55, 120, 1500), .26); put(34.76, thud(52, .45), .42); put(34.80, creak(.35, 60, 45), .10)
put(36.40, whoosh(.34), .13); put(36.40, boing(300, 620, .18), .08); put(36.92, thud(120, .18), .26)
put(37.52, click(700, .06), .22); put(37.90, chime(), .08); put(39.10, thud(140, .16), .18)
put(40.75, creak(1.45, 85, 50), .11); put(42.27, thud(62, .32), .28)
for q in (42.62, 42.95 - .15): put(q, thud(180, .08), .08)
for q in (43.22, 43.59): put(q, thud(150, .12), .12)
put(43.62, whoosh(.20), .08)
for q, v in ((44.20, .10), (44.46, .08)): put(q, tone(2900, .25, 16) + .5 * tone(4350, .25, 20), v); put(q, click(1500), .10)
put(44.74, boing(900, 220, .38), .11); put(45.24, tone(2300, .30, 14), .035)
put(49.40, paper(.48), .20); put(50.42, whoosh(.58, 200, 1600), .16); put(51.04, thud(70, .34), .44); put(51.05, click(420, .06), .12)
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", HERE + "/voice.mp3", "-ac", "1", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
v = np.zeros(k.n); a = np.frombuffer(raw, np.float32)[:k.n]; v[:len(a)] = a
env = np.sqrt(np.convolve(v ** 2, np.ones(4800) / 4800, "same")); fx = k.fx * (1 - .45 * np.clip(env / .10, 0, 1)); fade = np.minimum(1, (k.n - np.arange(k.n)) / (.12 * R)); m = np.tanh((v + fx) * fade / .92) * .92
talk = env > .03; db = lambda s: 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9)
print(f"voice {db(v[talk]):.1f} dB, effects while he speaks {db(fx[talk]):.1f} dB, loudest effects second {max(db(fx[i:i+R]) for i in range(0, k.n - R, R // 4)):.1f} dB, peak {np.abs(m).max():.2f}")
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", HERE + "/../video/sound.wav", "-map_channel" if False else "-af", "pan=mono|c0=c0", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
first = np.zeros(round(584 / 30 * R)); a = np.frombuffer(raw, np.float32)[:len(first)]; first[:len(a)] = a; print(f"intro voice+effects {db(first):.1f} dB, new half {db(m):.1f} dB")
whole = np.concatenate([first, m]); (np.repeat(whole[:, None], 2, 1) * 32767).astype("<i2").tofile("/tmp/zeki_ep.raw")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(R), "-ac", "2", "-i", "/tmp/zeki_ep.raw", HERE + "/episode.wav"], check=True); os.remove("/tmp/zeki_ep.raw"); print("length", len(whole) / R)
