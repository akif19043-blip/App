"""Small sound-effect maker: every sound is built from numbers. put(time, sound, volume) adds to Track.fx."""
import numpy as np
R = 48000; rnd = np.random.RandomState(3)
T = lambda d: np.arange(int(d * R)) / R
class Track:
    def __init__(self, length): self.n = int(round(length * R)); self.fx = np.zeros(self.n)
    def put(self, t, s, vol): i = int(t * R); s = s[: max(0, self.n - i)] * vol; self.fx[i:i + len(s)] += s
def band(s, lo, hi): F = np.fft.rfft(s); f = np.fft.rfftfreq(len(s), 1 / R); return np.fft.irfft(F * np.clip((f - lo) / (lo * .3 + 1), 0, 1) * np.clip((hi - f) / (hi * .3), 0, 1), len(s))
def tone(f, d, dec): t = T(d); f = np.broadcast_to(f, t.shape); return np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * dec)
def noise(d, lo, hi): s = band(rnd.normal(size=int(d * R)), lo, hi); return s / np.abs(s).max()
def whistle(d=.20): t = T(d); return np.sin(2 * np.pi * np.cumsum(2350 + 130 * np.sign(np.sin(2 * np.pi * 34 * t))) / R) * np.minimum(1, t / .012) * np.minimum(1, (d - t) / .04) + .12 * noise(d, 2000, 5000)
def thud(f=85, d=.22): t = T(d); return tone(f * (1 + .9 * np.exp(-t * 40)), d, 18) + .25 * noise(d, 100, 900) * np.exp(-t * 60)
def whoosh(d, lo=300, hi=2600): t = T(d); return noise(d, lo, hi) * np.sin(np.pi * np.minimum(1, t / d)) ** 2
def boing(f0, f1, d): t = T(d); return tone(f0 + (f1 - f0) * (t / d) ** .6, d, 6) * np.minimum(1, t / .008)
def click(f, d=.05): return tone(f, d, 90) + .4 * noise(d, f, f * 3) * np.exp(-T(d) * 120)
def paper(d): t = T(d); return noise(d, 1800, 9000) * (.55 + .45 * np.sin(2 * np.pi * 23 * t + 3 * np.sin(2 * np.pi * 5 * t))) * np.sin(np.pi * t / d) ** .7
def scratch(d, f=13): t = T(d); return noise(d, 2200, 7000) * np.abs(np.sin(np.pi * f * t)) * np.minimum(1, t / .02) * np.minimum(1, (d - t) / .03)
def chime(d=.8): s = np.zeros(int(d * R)); [s.__iadd__(a * tone(f, d, 6)) for f, a in ((1568, 1), (2093, .8), (3136, .5))]; return s
def creak(d, f0=70, f1=120): t = T(d); return np.sign(np.sin(2 * np.pi * np.cumsum(f0 + (f1 - f0) * t / d + 9 * np.sin(2 * np.pi * 6 * t)) / R)) * noise(d, 300, 1600) * np.sin(np.pi * t / d) ** .6
def rumble(d): t = T(d); s = noise(d, 28, 150) + .35 * noise(d, 150, 700) * (.5 + .5 * np.sin(2 * np.pi * 11 * t)); return s * np.minimum(1, t / .25) * np.minimum(1, (d - t) / .15)
