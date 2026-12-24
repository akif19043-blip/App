# Dövüşçü modellerini yeniden üretme

Oyunu oynamak için buna gerek yok. Hazır modeller `public/models/` içinde.
Bu adımlar yalnızca görünüşü veya animasyonları değiştirmek için.

`dovus/` klasöründe:

```sh
python3 -m venv /tmp/dovus-venv
/tmp/dovus-venv/bin/pip install bpy==5.3.1 numpy
/tmp/dovus-venv/bin/pip download --no-deps -d /tmp/anny anny==0.6.2
unzip -q /tmp/anny/anny-*.whl -d /tmp/anny/x
/tmp/dovus-venv/bin/python blender/build.py /tmp/anny/x/anny/data/mpfb2 public/models /tmp/dovus-ara
```

Son satırın sonuna `kor` veya `poyraz` yazılırsa yalnızca o dövüşçü üretilir.

| Dosya | İçindeki |
|---|---|
| `fighters.py` | Vücut şekli, kıyafet, saç, renkler |
| `motion.py` | Animasyonların pozları ve süreleri |
| `makehuman.py` | İnsan verisini okuma |
| `geometry.py`, `texture.py`, `rig.py` | Ağ, doku ve iskelet araçları |
| `build.py` | Hepsini birleştirip GLB yazma |
