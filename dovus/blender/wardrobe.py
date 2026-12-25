"""MakeHuman'ın CC0 deri, göz, saç ve kıyafetlerini okur ve karaktere giydirir."""
import functools
import gzip
import json
import os

import bpy
import numpy as np

from makehuman import BODY_VERTS

MH_HEIGHT = 16.6  # MakeHuman birimiyle ortalama boy (desimetre)
ARRAY_TYPES = {"Uint8Array": np.uint8, "Uint16Array": np.uint16, "Uint32Array": np.uint32,
               "Int16Array": np.int16, "Float32Array": np.float32}


class Garment:
    """Bir giysinin ağı; köşeleri vücut köşelerine bağlıdır, vücut değişince o da uyar."""

    def __init__(self, wardrobe, name, material):
        meta, data = wardrobe.pack(name)
        self.refs = data["refs"].reshape(-1, 3).astype(int)
        self.blend = data["weights"].reshape(-1, 3)
        self.offsets = data["offsets"].reshape(-1, 3)
        self.scale = meta["scale"]
        ends = np.cumsum(data["faceSizes"].astype(int))
        self.faces = [f.tolist() for f in np.split(data["faceVerts"].astype(int), ends[:-1])]
        self.face_uvs = [f.tolist() for f in np.split(data["faceUVs"].astype(int), ends[:-1])]
        self.uvs = data["uvs"].reshape(-1, 2)
        self.hides = data["deleteVerts"].astype(int)
        self.material = material

    def fit(self, points):
        """points: Blender düzenindeki bütün vücut köşeleri."""
        size = []
        default = np.ptp(points[:BODY_VERTS, 2]) / MH_HEIGHT
        for rule, axis in zip(self.scale or [None] * 3, (0, 2, 1)):
            if rule:
                a, b, length = rule
                size.append(abs(points[int(a), axis] - points[int(b), axis]) / length)
            else:
                size.append(default)
        x, y, z = (self.offsets * size).T
        return (points[self.refs] * self.blend[..., None]).sum(1) + np.stack([x, -z, y], axis=1)

    def follow(self, shift):
        """Vücut köşeleri `shift` kadar kayınca giysinin köşelerinin kayması."""
        return (shift[self.refs] * self.blend[..., None]).sum(1)

    def components(self):
        """Birbirine değmeyen parçaların yüz listeleri, büyükten küçüğe."""
        parent = list(range(len(self.refs)))

        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        for face in self.faces:
            for v in face[1:]:
                parent[find(v)] = find(face[0])
        groups = {}
        for i, face in enumerate(self.faces):
            groups.setdefault(find(face[0]), []).append(i)
        return sorted(groups.values(), key=len, reverse=True)

    def skinning(self, weights):
        w = (weights[self.refs] * np.maximum(self.blend, 0)[..., None]).sum(1)
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


class Wardrobe:
    def __init__(self, root):
        self.root = root
        with open(os.path.join(root, "catalog.json")) as f:
            self.catalog = json.load(f)

    def pack(self, name):
        raw = gzip.open(os.path.join(self.root, "proxies", name + ".pack")).read()
        size = int.from_bytes(raw[4:8], "little")
        head = json.loads(raw[8:8 + size])
        body = raw[8 + size:]
        arrays = {}
        for a in head["arrays"]:
            kind = ARRAY_TYPES[a["type"]]
            arrays[a["name"]] = np.frombuffer(body, kind, a["length"], a["offset"])
        return head["meta"], arrays

    def item(self, kind, name):
        if kind == "eyeMesh":
            return Garment(self, "eyes_high-poly", {"diffuse": None})
        entry = next(e for e in self.catalog[kind] if e["id"] == name)
        file = os.path.splitext(os.path.basename(entry["file"]))[0]
        return Garment(self, file, entry["material"])

    @functools.cache
    def blurry(self, file):
        """Resmin ince ayrıntısı silinmiş, 16 kat küçük hâli."""
        image = self.image(file)
        h, w = image.shape[0] // 16, image.shape[1] // 16
        return image[: h * 16, : w * 16].reshape(h, 16, w, 16, 4).mean(axis=(1, 3))

    def image(self, file):
        """Resmi (yükseklik, genişlik, 4) olarak verir; satır 0 en alttadır."""
        image = bpy.data.images.load(os.path.join(self.root, "textures", file), check_existing=True)
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        data = np.empty(w * h * 4, dtype=np.float32)
        image.pixels.foreach_get(data)
        return data.reshape(h, w, 4)


def sample(image, uv, smooth=1.0):
    """UV'deki rengi komşu piksellerden karıştırarak okur; `smooth` küçültürken pürüzü önler."""
    h, w = image.shape[:2]
    if smooth > 2.5:  # Fotoğraf çok büyük: önce yarıya indir.
        k = 2
        small = image[: h // k * k, : w // k * k].reshape(h // k, k, w // k, k, -1).mean(axis=(1, 3))
        return sample(small, uv, smooth / 2)
    x, y = (uv[:, 0] % 1) * w - 0.5, (uv[:, 1] % 1) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    x0, y0 = np.maximum(x0, 0), np.maximum(y0, 0)
    return ((image[y0, x0] * (1 - fx) + image[y0, x1] * fx) * (1 - fy)
            + (image[y1, x0] * (1 - fx) + image[y1, x1] * fx) * fy)
