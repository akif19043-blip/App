"""Joins the intro and the new half into one film, only if every frame is there and readable.
python3 join.py frames_preview 640x360 preview.mp4        intro taken from video/zeki_film.mp4
python3 join.py frames_full 1920x1080 zeki_bolum1.mp4     intro taken from its own full-size frames when they exist"""
import json, os, subprocess, sys
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); D, (w, h), out = f"{H}/{sys.argv[1]}", [int(v) for v in sys.argv[2].split("x")], f"{H}/{sys.argv[3]}"
n = round(json.load(open(H + "/shots.json"))[-1]["end"] * 30); bad = []
for i in range(n):
    try:
        with Image.open(f"{D}/f{i:05d}.png") as im: im.load(); assert im.size == (w, h); assert max(b - a for a, b in im.convert("RGB").getextrema()) > 60
    except Exception as e: bad.append((i, type(e).__name__))
print(f"{n - len(bad)} of {n} frames good")
if bad: sys.exit(f"missing or damaged: {bad[:12]} ...")
F = H + "/../video/frames_full"; full = w == 1920 and all(os.path.exists(f"{F}/f{i:05d}.png") for i in range(584))
first = ["-framerate", "30", "-i", F + "/f%05d.png"] if full else ["-i", H + "/../video/zeki_film.mp4"]; print("intro from", "frames" if full else "film")
subprocess.run(["ffmpeg", "-v", "error", "-y", *first, "-framerate", "30", "-i", D + "/f%05d.png", "-i", H + "/episode.wav", "-filter_complex",
    f"[0:v]trim=end_frame=584,setpts=N/30/TB,scale={w}:{h}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1[a];[1:v]setpts=N/30/TB,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1[b];[a][b]concat=n=2:v=1[v]",
    "-map", "[v]", "-map", "2:a", "-r", "30", "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out], check=True)
print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,nb_frames,duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout)
