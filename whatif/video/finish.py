"""Joins the frames and sound.wav into the film, but only if every frame is there and readable.
python3 finish.py frames_full zeki_film.mp4"""
import json, os, subprocess, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); D, out = os.path.join(HERE, sys.argv[1]), os.path.join(HERE, sys.argv[2])
n = round(json.load(open(HERE + "/shots.json"))[-1]["end"] * 30); bad = []; size = None
for i in range(n):
    try:
        with Image.open(f"{D}/f{i:05d}.png") as im: im.load(); size = size or im.size; assert im.size == size; assert max(b - a for a, b in im.convert("RGB").getextrema()) > 60
    except Exception as e: bad.append((i, type(e).__name__))
print(f"{n - len(bad)} of {n} frames good, {size}")
if bad: sys.exit(f"missing or damaged: {bad[:12]} ...")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", f"{D}/f%05d.png", "-i", HERE + "/sound.wav", "-c:v", "libx264", "-crf", "15", "-preset", "slow", "-pix_fmt", "yuv420p",
                "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out], check=True)
print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,nb_frames,duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout)
