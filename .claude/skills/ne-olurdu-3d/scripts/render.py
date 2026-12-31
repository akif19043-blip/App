#!/usr/bin/env python3
"""Render a story file to an MP4.

  render.py hikaye.json                         full render (resumes; unchanged shots are reused)
  render.py hikaye.json --onizleme              contact sheet: 3 stills per shot, no video
  render.py hikaye.json --taslak                fast low-resolution draft video with sound
  render.py hikaye.json --sahne uzay1 --kare .5 one full-quality still of one shot
"""
import argparse
import hashlib
import json
import math
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def load(path):
    st = json.load(open(path, encoding='utf-8'))
    st.setdefault('kadro', {}).setdefault('kahraman', {'base': 'kahraman'})
    st.setdefault('anlatici', {'model': 'fahrettin', 'hiz': 1.05})
    seen = set()
    for i, s in enumerate(st['sahneler']):
        s.setdefault('id', f's{i + 1:02d}')
        if s['id'] in seen:
            raise SystemExit(f"Aynı sahne id'si iki kez: {s['id']}")
        seen.add(s['id'])
    return st


def check(st):
    """Fail on typos before spending minutes rendering."""
    from engine import audio, core, face, poses, props, sets, stage
    bad = []

    def need(v, table, what, where):
        if v not in table:
            bad.append(f"{where}: bilinmeyen {what} '{v}' (olabilir: {', '.join(sorted(table))})")
    fx3 = {'toz', 'sok', 'moloz', 'yuzen_tas', 'aura', 'simsek', 'yagmur', 'yol'}
    fx2 = {'sarsinti', 'hizcizgi', 'flas', 'negatif'}
    for s in st['sahneler']:
        w = s['id']
        need(s.get('dunya', 'sehir'), sets.SETS, 'dunya', w)
        need(s.get('isik', 'gunduz'), core.LOOKS, 'isik', w)
        names = {a.get('ad', a['kim']) for a in s.get('oyuncular', [])}
        for a in s.get('oyuncular', []):
            need(a['kim'], st['kadro'], 'oyuncu', w)
            h = a.get('hareket', 'dur')
            for q in ([[0, h]] if isinstance(h, str) else h):
                need(q[1], poses.ACTIONS, 'hareket', w)
            d = a.get('duygu', 'normal')
            for q in ([[0, d]] if isinstance(d, str) else d):
                need(q[1], face.EMO, 'duygu', w)
        for e in s.get('efektler', []):
            need(e['tip'], fx3 | fx2, 'efekt', w)
            if 'kim' in e:
                need(e['kim'], names, 'oyuncu', w)
        for p in s.get('esyalar', []):
            need(p['tip'], props.PROPS, 'esya', w)
        for q in s.get('sesler', []):
            need(q[1], audio.SFX, 'ses', w)
        k = s.get('kamera', {})
        if 'konum' not in k:
            need(k.get('kadraj', 'boy'), stage.FRAMING, 'kadraj', w)
            if isinstance(k.get('hedef'), str):
                need(k['hedef'], names, 'oyuncu', w)
        if s.get('muzik'):
            need(s['muzik'], list(audio.MOODS) + ['yok'], 'muzik', w)
    if bad:
        raise SystemExit('Hikâye dosyasında hata:\n  ' + '\n  '.join(bad))


def plan(st, work, base):
    """Speak every line, then lay the shots on a timeline."""
    from engine import audio
    t, out = 0.0, []
    for s in st['sahneler']:
        lines, at = [], s.get('ses_bas', .15)
        said = s.get('anlat')
        items = said if isinstance(said, list) else ([{'metin': said}] if said else [])
        for it in items:
            it = {'metin': it} if isinstance(it, str) else it
            who = it.get('kim')
            voice = dict(st['anlatici'])
            if who:
                voice = dict(st['kadro'][who].get('ses', {'model': 'fettah'}))
            if it.get('dosya'):
                x = audio.read(os.path.join(base, it['dosya']))
            else:
                x = audio.speak(it.get('okunus', it['metin']), voice, os.path.join(work, 'ses'))
            lines.append(dict(at=at, x=x, text=it['metin'], who=who, len=len(x) / audio.SR))
            at += len(x) / audio.SR + it.get('ara', .22)
        need = (at + s.get('bekle', .12)) if lines else 2.5
        dur = max(need, s['sure']) if 'sure' in s and lines else s.get('sure', need)
        out.append(dict(shot=s, start=t, dur=dur, lines=lines))
        t += dur
    return out, t


def speech_env(p, st):
    """Lip-sync loudness for the character who speaks in this shot (or the narrator's line if they mouth it)."""
    import numpy as np
    from engine import audio
    e = np.zeros(int(p['dur'] * 100) + 2, 'f')
    speakers = {l['who'] for l in p['lines'] if l['who']}
    for l in p['lines']:
        if speakers and not l['who']:
            continue
        q = audio.envelope(l['x'])
        i = int(l['at'] * 100)
        q = q[:len(e) - i]
        e[i:i + len(q)] = q
    return e


def worker(job):
    """Runs in its own process: build one shot, render a list of its frames."""
    import bpy
    from PIL import Image
    from engine import post, stage
    st, shot, dur, env, caps, size, samples, fps, frames, folder, seed, threads = job
    s = stage.Stage(st, shot, dur, env, size, samples, seed)
    s.sc.render.threads_mode = 'FIXED'
    s.sc.render.threads = threads
    for i in frames:
        dst = os.path.join(folder, f'{i:05d}.jpg')
        t = i / fps
        s.apply(t)
        tmp = os.path.join(folder, f'raw{i:05d}_{os.getpid()}.png')
        s.sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = Image.open(tmp).convert('RGB')
        im = post.finish(im, shot, t, dur, i, caps)
        im.save(dst + '.tmp', 'JPEG', quality=94, subsampling=0)
        os.replace(dst + '.tmp', dst)
        os.remove(tmp)
    return len(frames)


def quiet():
    """Blender prints a line per sample; keep stdout for our own progress."""
    fd = os.open(os.devnull, os.O_WRONLY)
    os.dup2(fd, 1)


def engine_hash():
    h = hashlib.md5()
    d = os.path.join(HERE, 'engine')
    for f in sorted(os.listdir(d)):
        if f.endswith('.py') and f != 'audio.py':
            h.update(open(os.path.join(d, f), 'rb').read())
    return h.hexdigest()


def run(jobs, procs, total):
    import multiprocessing as mp
    from concurrent.futures import ProcessPoolExecutor, as_completed
    t0, done = time.time(), 0
    if not jobs:
        return
    # a fresh process per job keeps Blender's memory from creeping up on long videos
    with ProcessPoolExecutor(procs, mp_context=mp.get_context('spawn'), initializer=quiet, max_tasks_per_child=4) as ex:
        for f in as_completed([ex.submit(worker, j) for j in jobs]):
            done += f.result()
            el = time.time() - t0
            print(f'{done}/{total} kare  {el:.0f} sn  kalan ~{el / done * (total - done) / 60:.1f} dk', flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('hikaye')
    ap.add_argument('--cikti')
    ap.add_argument('--onizleme', action='store_true')
    ap.add_argument('--taslak', action='store_true')
    ap.add_argument('--sahne', help='yalnızca bu sahneler (virgülle)')
    ap.add_argument('--kare', type=float, help='0..1: tek kare (tam kalite)')
    ap.add_argument('--islem', type=int, default=os.cpu_count())
    a = ap.parse_args()
    st = load(a.hikaye)
    paths = list(sys.path)
    check(st)
    sys.path[:] = paths        # importing bpy edits sys.path, which would break the spawned workers
    base = os.path.dirname(os.path.abspath(a.hikaye))
    stem = os.path.splitext(os.path.basename(a.hikaye))[0]
    work = os.path.join(base, stem + '_calisma')
    os.makedirs(work, exist_ok=True)
    size = tuple(st.get('boyut', (1280, 720)))
    samples, fps = st.get('ornek', 8), st.get('fps', 24)
    if a.taslak or a.onizleme:
        size = tuple(x // 2 // 2 * 2 for x in size)
        samples, fps = 4, 12
    from engine import audio
    tl, total = plan(st, work, base)
    if a.sahne:
        pick = a.sahne.split(',')
        tl = [p for p in tl if p['shot']['id'] in pick]
        if not tl:
            raise SystemExit('Böyle bir sahne yok: ' + a.sahne)
        total = 0
        for p in tl:
            p['start'], total = total, total + p['dur']
    print(f"{len(tl)} sahne, {total:.1f} sn, {size[0]}x{size[1]} @ {fps}")
    eh, jobs, n = engine_hash(), [], 0
    from engine import post
    for p in tl:
        s = p['shot']
        env = speech_env(p, st)
        caps = None
        if st.get('altyazi'):
            caps = [(l['at'] + x, l['at'] + y, c) for l in p['lines'] for x, y, c in post.captions(l['text'], l['len'], 24 if size[0] >= size[1] else 13)]
        p['n'] = max(1, round((p['start'] + p['dur']) * fps) - round(p['start'] * fps))
        looks = {k: v for k, v in s.items() if k not in ('sesler', 'muzik', 'not')}
        key = hashlib.md5(json.dumps([looks, st['kadro'], round(p['dur'], 3), size, samples, fps, eh, caps], sort_keys=True, default=str).encode()).hexdigest()[:10]
        p['dir'] = os.path.join(work, f"{s['id']}-{key}")
        os.makedirs(p['dir'], exist_ok=True)
        if a.kare is not None:
            fr = [min(p['n'] - 1, int(a.kare * p['n']))]
        elif a.onizleme:
            fr = sorted({int(p['n'] * f) for f in (.12, .5, .9)})
        else:
            fr = range(p['n'])
        p['show'] = list(fr)
        todo = [i for i in fr if not os.path.exists(os.path.join(p['dir'], f'{i:05d}.jpg'))]
        n += len(todo)
        for i in range(0, len(todo), 24):
            jobs.append((st, s, p['dur'], env, caps, size, samples, fps, todo[i:i + 24], p['dir'], s.get('tohum', 7), max(1, os.cpu_count() // max(1, min(a.islem, len(tl) if n < 24 else a.islem)))))
    run(jobs, a.islem, n)
    if a.kare is not None:
        for p in tl:
            print(os.path.join(p['dir'], f"{p['show'][0]:05d}.jpg"))
        return
    if a.onizleme:
        from PIL import Image, ImageDraw
        w, h = (400, int(400 * size[1] / size[0]))
        cols = min(len(tl), 2 if size[0] >= size[1] else 4)
        rows = math.ceil(len(tl) / cols)
        sh = Image.new('RGB', (cols * (w * 3 + 14), rows * (h + 26)), '#14101f')
        for k, p in enumerate(tl):
            x0, y0 = k % cols * (w * 3 + 14), k // cols * (h + 26)
            ImageDraw.Draw(sh).text((x0 + 4, y0 + 3), f"{p['shot']['id']}  {p['start']:.1f}-{p['start'] + p['dur']:.1f} sn", font=post.font('Baloo2-ExtraBold.ttf', 15), fill='white')
            for j, i in enumerate(p['show'][:3]):
                sh.paste(Image.open(os.path.join(p['dir'], f'{i:05d}.jpg')).resize((w, h)), (x0 + j * w, y0 + 24))
        out = a.cikti or os.path.join(base, stem + '_onizleme.png')
        sh.save(out)
        print(out)
        return
    voices, fx, beds = [], [], []
    mood = st.get('muzik', 'gizem')
    for p in tl:
        s = p['shot']
        voices += [(p['start'] + l['at'], l['x'], 1.0) for l in p['lines']]
        for q in s.get('sesler', []):
            fx.append((p['start'] + q[0] * p['dur'], audio.sfx(q[1]), q[2] if len(q) > 2 else 1.0))
        m = s.get('muzik') or mood
        mood = m
        if beds and beds[-1][2] == m:
            beds[-1][1] = p['start'] + p['dur']
        else:
            beds.append([p['start'], p['start'] + p['dur'], m])
    wav = os.path.join(work, 'ses.wav')
    audio.write(wav, audio.mix(total, voices, fx, beds, st.get('muzik_ses', .32)))
    lst = os.path.join(work, 'liste.txt')
    with open(lst, 'w') as f:
        for p in tl:
            for i in range(p['n']):
                f.write(f"file '{p['dir']}/{i:05d}.jpg'\nduration {1 / fps:.6f}\n")
    out = a.cikti or os.path.join(base, stem + ('_taslak' if a.taslak else '') + '.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-i', wav, '-r', str(max(24, fps)), '-c:v', 'libx264',
                    '-preset', 'medium', '-crf', '17' if not a.taslak else '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-f', 'mp4', out + '.part'], check=True)
    os.replace(out + '.part', out)              # never leave a half-written video under the final name
    print(out)


if __name__ == '__main__':
    main()
