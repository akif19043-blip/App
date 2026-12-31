"""audio.py -- offline Turkish narration (Piper voices), synthesised
sound effects and a generated music bed. No account, no key, no samples."""
import hashlib
import math
import os
import subprocess
import wave

import numpy as np

SR = 44100
HOME = os.environ.get('NEOLURDU_HOME', os.path.expanduser('~/.cache/ne-olurdu-3d'))
_tts = {}


def read(path):
    """Any audio file -> mono float at SR."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'f4').copy()


def write(path, x):
    x = np.clip(x, -1, 1)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())


def speak(text, voice, cache):
    """voice: {model: fahrettin|fettah, hiz: speed, perde: pitch factor}"""
    model, speed, pitch = voice.get('model', 'fahrettin'), voice.get('hiz', 1.0), voice.get('perde', 1.0)
    os.makedirs(cache, exist_ok=True)
    out = os.path.join(cache, hashlib.md5(repr((text, model, speed, pitch)).encode()).hexdigest()[:12] + '.npy')
    if os.path.exists(out):
        return np.load(out)
    if model not in _tts:
        from piper_tts import PiperVoice
        d = os.path.join(HOME, 'voices', model)
        if not os.path.isdir(d):
            raise SystemExit(f'Ses modeli yok: {d}\nÖnce scripts/setup.sh çalıştırın.')
        _tts[model] = PiperVoice.load(os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.onnx'))))
    from piper_tts import SynthesisConfig
    # resampling below changes pitch and length together, so undo the length here
    parts = list(_tts[model].synthesize(text, SynthesisConfig(length_scale=pitch / speed, noise_scale=.6, noise_w_scale=.75, sentence_silence=.18)))
    rate = parts[0].sample_rate
    x = np.concatenate([p.audio_float_array for p in parts]).astype('f')
    n = int(len(x) * SR / (rate * pitch))
    x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype('f')
    # presence lift + gentle compression: the raw model sounds dull on phone speakers
    lo = np.convolve(x, np.ones(9, 'f') / 9, 'same')
    x = x + .55 * (x - lo)
    x /= np.abs(x).max() + 1e-6
    x = np.tanh(1.9 * x) / np.tanh(1.9)
    keep = np.where(np.abs(x) > .02)[0]
    x = x[max(0, keep[0] - 800):keep[-1] + 3000] * .86
    np.save(out, x)
    return x


def envelope(x):
    """Loudness at 100 Hz, 0..1, for lip sync."""
    h = SR // 100
    n = len(x) // h
    if not n:
        return np.zeros(1, 'f')
    e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))
    e = np.convolve(e, np.ones(4) / 4, 'same')
    return np.clip(e / (np.percentile(e, 95) + 1e-6), 0, 1)


# ------------------------------------------------------------------ effects
def _t(d):
    return np.arange(int(d * SR)) / SR


def _noise(n, seed=0):
    return np.random.RandomState(seed).uniform(-1, 1, n)


def _lp(x, k):
    """Cheap low-pass: moving average of k samples, twice."""
    k = max(1, int(k))
    w = np.ones(k) / k
    return np.convolve(np.convolve(x, w, 'same'), w, 'same')


def _sweep(f):
    return np.sin(2 * math.pi * np.cumsum(f) / SR)


def sfx(name):
    if name == 'vinn':          # whoosh
        t = _t(.45)
        n = _noise(len(t))
        e = np.sin(math.pi * (t / t[-1]) ** .6) ** 2
        return (_lp(n, 6) * e * 1.6 - _lp(n, 40) * e) * .8
    if name == 'yumruk':
        t = _t(.4)
        return np.tanh(3 * (_sweep(150 * np.exp(-t * 22) + 48) * np.exp(-t * 13) + _lp(_noise(len(t)), 5) * np.exp(-t * 55) * 1.5)) * .9
    if name == 'patlama':
        t = _t(2.2)
        return np.tanh(2.6 * (_sweep(90 * np.exp(-t * 5) + 30) * np.exp(-t * 2.6) + _lp(_noise(len(t)), 34) * np.exp(-t * 2.3) * 3.2 + _lp(_noise(len(t), 2), 5) * np.exp(-t * 14))) * .95
    if name == 'adim':
        t = _t(.12)
        return (_lp(_noise(len(t)), 14) * np.exp(-t * 48) * 2.2 + np.sin(2 * math.pi * 90 * t) * np.exp(-t * 50) * .5) * .5
    if name == 'pop':
        t = _t(.13)
        return _sweep(380 + 900 * t / t[-1]) * np.exp(-t * 26) * .6
    if name == 'cin':           # ding
        t = _t(1.1)
        return sum(np.sin(2 * math.pi * f * t) * np.exp(-t * d) * a for f, d, a in ((1318, 4, .4), (2637, 7, .2), (3951, 11, .1)))
    if name == 'yuksel':        # riser
        t = _t(1.6)
        x = t / t[-1]
        return (_sweep(140 * 5 ** x) * .3 + _lp(_noise(len(t)), 9) * .8) * x ** 2 * .8
    if name == 'enerji':
        t = _t(1.8)
        s = np.sin(2 * math.pi * 7 * t)
        return np.tanh(2 * (_sweep(95 + 40 * t + 10 * s) + .5 * _sweep(190 + 80 * t + 22 * s))) * np.minimum(1, t * 4) * np.clip((1.8 - t) * 3, 0, 1) * .42
    if name == 'simsek':
        t = _t(.6)
        g = (np.random.RandomState(3).rand(len(t) // 900 + 1).repeat(900)[:len(t)] > .45)
        return _lp(_noise(len(t)), 2) * g * np.exp(-t * 5) * .8
    if name == 'alarm':
        t = _t(1.6)
        return np.tanh(3 * np.sin(2 * math.pi * np.where((t * 2.5) % 1 < .5, 620, 470) * t)) * .22
    if name == 'ufo':
        t = _t(2.4)
        return _sweep(260 + 70 * np.sin(2 * math.pi * 5.5 * t)) * np.sin(math.pi * t / 2.4) * .34
    if name == 'dusus':
        t = _t(1.0)
        return _sweep(1100 * np.exp(-t * 1.9)) * np.minimum(1, (1 - t) * 8) * .3
    if name == 'gulme':         # comic boing
        t = _t(.55)
        return _sweep(190 + 150 * np.sin(2 * math.pi * 9 * t) * np.exp(-t * 3)) * np.exp(-t * 5) * .6
    if name == 'cam':
        t = _t(.9)
        r = np.random.RandomState(5)
        return sum(np.sin(2 * math.pi * r.uniform(2200, 7200) * t) * np.exp(-np.clip(t - d, 0, 9) * r.uniform(12, 30)) * (t > d) for d in r.uniform(0, .3, 16)) * .1 + _lp(_noise(len(t)), 2) * np.exp(-t * 26) * .5
    raise SystemExit(f'Bilinmeyen efekt sesi: {name}')


SFX = 'vinn yumruk patlama adim pop cin yuksel enerji simsek alarm ufo dusus gulme cam'.split()

# ------------------------------------------------------------------- music
# chords as semitones from A2 (110 Hz); bpm; layers
MOODS = {
    'gizem':  dict(ch=[(0, 7, 15), (-4, 3, 12), (-2, 5, 14), (-5, 2, 11)], bpm=84, drum=0, arp=1, bright=.35),
    'epik':   dict(ch=[(0, 7, 12, 15), (-4, 3, 8, 12), (3, 10, 15, 19), (-2, 5, 10, 14)], bpm=122, drum=2, arp=1, bright=.7),
    'gergin': dict(ch=[(0, 6, 12), (0, 7, 13), (-1, 6, 11), (0, 6, 15)], bpm=104, drum=1, arp=1, bright=.45),
    'komik':  dict(ch=[(3, 7, 10), (8, 12, 15), (10, 14, 17), (3, 7, 10)], bpm=112, drum=1, arp=2, bright=.5),
    'sakin':  dict(ch=[(3, 10, 14, 19), (0, 7, 15, 19), (-4, 8, 12, 15), (-2, 5, 14, 17)], bpm=72, drum=0, arp=1, bright=.3),
}


def music(mood, dur):
    m = MOODS[mood]
    beat = 60 / m['bpm']
    n = int(dur * SR) + SR
    out = np.zeros(n)

    def put(x, at, g=1.0):
        i = int(at * SR)
        if i < n:
            x = x[:n - i]
            out[i:i + len(x)] += x * g
    f = lambda s: 110 * 2 ** (s / 12)
    saw = lambda q, t: sum(np.sin(2 * math.pi * q * k * t) / k * (m['bright'] ** (k - 1)) for k in range(1, 7))
    kt = _t(.28)
    kick = _sweep(120 * np.exp(-kt * 28) + 46) * np.exp(-kt * 11)
    ht = _t(.05)
    hat = (_noise(len(ht)) - _lp(_noise(len(ht)), 5)) * np.exp(-ht * 90)
    st = _t(.2)
    snare = (_noise(len(st)) * .7 + np.sin(2 * math.pi * 185 * st)) * np.exp(-st * 22)
    bars = int(dur / (beat * 4)) + 1
    for b in range(bars):
        c = m['ch'][b % 4]
        t0 = b * beat * 4
        t = _t(beat * 4.3)
        e = np.minimum(1, t / .5) * np.clip((t[-1] - t) / .5, 0, 1)
        for i, s in enumerate(c):
            put(saw(f(s) * (1.003 if i % 2 else .998), t) * e, t0, .05)
        for k in range(8):
            tb = _t(beat * .48)
            if m['drum'] or k % 4 == 0:
                put(np.tanh(2 * saw(f(c[0] - 12), tb)) * np.exp(-tb * 5), t0 + k * beat / 2, .15 if m['drum'] else .10)
        steps = 16 if m['drum'] == 2 else 8
        for k in range(steps):
            ta = _t(.45)
            s = c[(k * (3 if m['arp'] == 2 else 1)) % len(c)] + 24 + (12 if k % 4 == 3 else 0)
            put(np.sin(2 * math.pi * f(s) * ta + .6 * np.sin(4 * math.pi * f(s) * ta)) * np.exp(-ta * 8), t0 + k * beat * 4 / steps, .045)
        if m['drum']:
            for k in range(4):
                if m['drum'] == 2 or k % 2 == 0:
                    put(kick, t0 + k * beat, .55)
                if k % 2 == 1:
                    put(snare, t0 + k * beat, .16)
                put(hat, t0 + (k + .5) * beat, .10)
    return out[:int(dur * SR)]


def mix(total, voices, effects, beds, music_gain=.32):
    """voices/effects: [(start s, samples, gain)], beds: [(start, end, mood)]"""
    n = int(total * SR) + 1
    v, x, b = np.zeros(n), np.zeros(n), np.zeros(n)
    for buf, items in ((v, voices), (x, effects)):
        for at, s, g in items:
            i = max(0, int(at * SR))
            s = s[:max(0, n - i)]
            buf[i:i + len(s)] += s * g
    for a, e, mood in beds:
        if mood == 'yok':
            continue
        s = music(mood, e - a + .8)
        k = np.arange(len(s)) / SR
        s = s * np.minimum(1, k / .8) * np.clip((len(s) / SR - k) / .8, 0, 1)
        i = int(a * SR)
        s = s[:n - i]
        b[i:i + len(s)] += s
    # duck the music under speech
    w = SR // 100
    e = np.abs(v[:n // w * w]).reshape(-1, w).max(1)
    e = np.convolve((e > .05).astype(float), np.ones(35) / 35, 'same')
    duck = 1 - .55 * np.interp(np.arange(n) / w, np.arange(len(e)), e)
    out = v * .92 + x * .5 + b * duck * music_gain
    return np.tanh(out * 1.05) * .94
