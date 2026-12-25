"""MakeHuman'ın CC0 insan verisini okur: vücut, biçim hedefleri, iskelet, ağırlıklar.

Koordinatlar Blender düzenindedir: metre, Z yukarı, karakter -Y yönüne bakar.
"""
import gzip
import json
import os

import numpy as np

BODY_VERTS = 13380  # Bundan sonraki köşeler yardımcı geometridir (kıyafet, saç, eklem).


class HumanData:
    def __init__(self, root):
        self.root = root
        self.verts, self.uvs, self.groups = self._read_obj(os.path.join(root, "3dobjs", "base.obj"))
        self.weights = self._json("rigs/standard/weights.mixamo.json")["weights"]
        self.rig = self._json("rigs/standard/rig.mixamo.json")["bones"]

    def _json(self, path):
        with open(os.path.join(self.root, path)) as f:
            return json.load(f)

    @staticmethod
    def _read_obj(path):
        verts, uvs, groups, current = [], [], {}, None
        with open(path) as f:
            for line in f:
                kind, *rest = line.split() or [""]
                if kind == "v":
                    verts.append([float(v) for v in rest])
                elif kind == "vt":
                    uvs.append([float(v) for v in rest[:2]])
                elif kind == "g":
                    current = groups.setdefault(rest[0], [])
                elif kind == "f":
                    corners = [c.split("/") for c in rest]
                    current.append(([int(c[0]) - 1 for c in corners], [int(c[1]) - 1 for c in corners]))
        return np.array(verts), np.array(uvs), groups

    def _target(self, name):
        offsets = np.zeros_like(self.verts)
        with gzip.open(os.path.join(self.root, "targets", name + ".target.gz"), "rt") as f:
            for line in f:
                parts = line.split()
                if len(parts) == 4 and parts[0].isdigit():
                    offsets[int(parts[0])] = [float(v) for v in parts[1:]]
        return offsets

    def _offsets(self, targets):
        x, y, z = sum(self._target(name) * amount for name, amount in targets.items()).T
        return np.stack([x, -z, y], axis=1)

    def shape(self, targets, height):
        """Hedefleri uygular, boyu `height` metreye getirir ve ayakları yere koyar. Ölçeği de döndürür."""
        x, y, z = self.verts.T
        points = np.stack([x, -z, y], axis=1) + self._offsets(targets)
        body = points[:BODY_VERTS]
        low, high = body[:, 2].min(), body[:, 2].max()
        points[:, 2] -= low
        scale = height / (high - low)
        return points * scale, scale

    def expression(self, people, units, scale):
        """Yüz ifadesi: her köşenin kaç metre kayacağı. `units`: MakeHuman'ın yüz kası hedefleri."""
        return self._offsets({f"expression/units/{people}/{name}": amount for name, amount in units.items()}) * scale

    def joints(self, points):
        """Her kemiğin baş ve uç noktası."""
        def locate(end):
            if end["strategy"] == "CUBE":
                faces = self.groups[end["cube_name"]]
                index = sorted({v for face, _ in faces for v in face})
            else:
                index = end["vertex_indices"]
            return points[index].mean(axis=0)

        return {name: (locate(b["head"]), locate(b["tail"]), b["parent"]) for name, b in self.rig.items()}
