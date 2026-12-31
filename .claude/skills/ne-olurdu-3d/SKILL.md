---
name: ne-olurdu-3d
description: Produces complete 3D cartoon videos (MP4) in the cel-shaded "Ne Olurdu? / What If?" YouTube storytelling style - real Blender characters that walk, run, punch and fly through 3D worlds (city, spaceship, alien planet, space...), with Turkish narration, sound effects, music and captions, all rendered locally for free. Use it whenever the user wants a video, episode, Short/Reel or animation in this style, says things like "yeni bölüm yap", "ne olurdu videosu", "Miko tarzı", "3D karakterli video", "hikâyeyi videoya çevir", gives a "Ya ... olsaydı?" idea, or wants to change the hero, a scene, a voice or a world in an existing story file.
---

# Ne Olurdu 3D

One JSON story file in, one finished MP4 out. `scripts/render.py` builds every shot in
Blender (as a Python module, no app needed), poses the characters, speaks the lines,
mixes the sound and encodes the video. Your job is the part that makes it good: the
story, the staging and looking at the result.

Talk to the user in Turkish unless they write in another language. They are a creator,
not a programmer: show pictures and videos, not JSON.

## Workflow

1. **Setup** (once per machine, about half a minute here): `bash scripts/setup.sh`.
   It prints the Python to use, called `$PY` below (`~/.cache/ne-olurdu-3d/venv/bin/python`).
2. **Write the story.** If the user gave only a title or an idea, write the whole script
   yourself; do not interview them. Read `references/hikaye.md` first: it explains the beats
   and pacing that make this genre work. `examples/yercekimi.json` is a finished example.
3. **Turn it into shots.** `references/format.md` lists every world, light, action, emotion,
   prop, effect, camera and sound. Put the file in its own folder, for example
   `videolar/<ad>/<ad>.json`.
4. **Look before rendering.** `$PY scripts/render.py x.json --onizleme` draws three stills per
   shot in seconds. Open the sheet and check each shot: is the face visible? Does
   the action read without sound? Is anything blocking the camera or cut off? Fix and repeat.
   Nearly every bad shot is a camera problem, and here it costs seconds rather than minutes.
5. **Draft**: `--taslak` gives a small video with sound. Check timing, or for motion,
   extract a run of frames with ffmpeg and look at them.
6. **Final**: run without flags, in the background. Unchanged shots are reused, so a fix
   re-renders only its own shot, and an interrupted render continues where it stopped.
7. **Deliver** the MP4 and suggest a title and thumbnail: `--sahne <id> --kare 0.5` renders
   one full-quality still, and a shot with a big `yazilar` text makes a good thumbnail.

Rendering takes about 2 seconds per 720p frame on 4 cores: the 36-second example took 27 minutes
at 24 fps, so half that at `"fps": 12`. A draft of it takes about 3 minutes. Tell the user the
estimate up front (the script's own countdown is only reliable after the first dozen chunks),
and in a cloud session keep each render under an hour or so, since the machine is temporary. For long
videos, build one story file per chapter and join the results with ffmpeg.

## What makes it look right

- **The hero carries it.** Keep them in almost every shot, with a face that reacts. Change
  the emotion inside the shot (`"duygu": [[0,"normal"],[0.5,"saskin"]]`): the reaction is the joke.
- **Cut every 2-5 seconds** and change size when you cut: wide, then close, then medium. One
  narration sentence per shot is a good default.
- **Exteriors sell scale.** Use low cameras and `epik`/`genis` framing outdoors, and alternate
  `isik` moods so neighbouring shots differ in colour.
- **Hits need four things at the same `t`**: `sarsinti`, `toz` or `moloz`, a sound, and a
  `negatif` or `flas` frame. Fewer feels weak.
- **Dead-still shots look broken.** Give the camera a `hareket` and add `git`, wind or an effect.

## Keep it the user's own

The style (cel shading, "what if" stories, round-headed heroes) is free for anyone to use. A
specific channel's character, name, logo, script, thumbnail or voice is not, and copying
those gets channels struck or removed. So the hero here is an original design; change it freely in
`kadro` but do not rebuild another creator's mascot, and write new stories rather than
transcribing theirs. The same goes for anime characters: write an original "strongest
swordsman" rather than a named one.

## Voice

Default narration is a local Piper voice: free, offline, no account. Options, best first:
- The user's own recording: `{"metin": "...", "dosya": "ses/01.wav"}` per line. This is the
  strongest choice for a channel; suggest it once.
- `fahrettin` (default) or `fettah`, with `hiz` and `perde` to make different characters.
- A paid voice service only if the user asks for one; pass its files through `dosya` too.

If a word is mispronounced, keep `metin` for the caption and put the phonetic spelling in `okunus`.

## Extending it

The engine is plain Python in `scripts/engine/`. When a story needs something missing, add it
there rather than faking it: a world is one function in `sets.py` (decorated `@world`), a
prop one function in `props.py`, a movement one function in `poses.py` plus its name in
`ACTIONS`, an expression one line in `EMO` in `face.py`. Follow a neighbouring function, then
document it in `references/format.md`.
