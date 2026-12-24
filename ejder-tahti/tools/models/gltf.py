"""Just enough glTF reading for the KayKit packs: meshes, skins, clips, swatches."""

import base64
import json
import os
import struct

import numpy as np

TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def quat_mul(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a, float), -1, 0)
    bx, by, bz, bw = np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz], -1)


def axis_angle(axis, degrees):
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    half = np.radians(degrees) / 2
    return np.append(axis * np.sin(half), np.cos(half))


def matrix(t=(0, 0, 0), r=(0, 0, 0, 1), s=(1, 1, 1)):
    x, y, z, w = np.asarray(r, float) / np.linalg.norm(r)
    m = np.eye(4)
    m[:3, :3] = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.asarray(s, float)
    m[:3, 3] = t
    return m


class Gltf:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        if raw[:4] == b'glTF':
            n = struct.unpack('<I', raw[12:16])[0]
            self.j = json.loads(raw[20:20 + n])
            self.buffers = [raw[28 + n:]]
        else:
            self.j = json.loads(raw)
            self.buffers = []
            for b in self.j['buffers']:
                uri = b['uri']
                self.buffers.append(base64.b64decode(uri.split(',', 1)[1]) if uri.startswith('data:')
                                    else open(os.path.join(os.path.dirname(path), uri), 'rb').read())
        self.nodes = self.j['nodes']
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}
        self.by_name = {n['name']: i for i, n in enumerate(self.nodes)}

    def read(self, i):
        a = self.j['accessors'][i]
        view = self.j['bufferViews'][a['bufferView']]
        kind, width = TYPES[a['componentType']], WIDTH[a['type']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = view.get('byteStride') or np.dtype(kind).itemsize * width
        buf = self.buffers[view['buffer']]
        if stride == np.dtype(kind).itemsize * width:
            out = np.frombuffer(buf, kind, a['count'] * width, start).reshape(-1, width)
        else:
            out = np.stack([np.frombuffer(buf, kind, width, start + k * stride) for k in range(a['count'])])
        if a.get('normalized'):
            out = out / np.iinfo(kind).max
        return out

    def local(self, i):
        n = self.nodes[i]
        return matrix(n.get('translation', (0, 0, 0)), n.get('rotation', (0, 0, 0, 1)), n.get('scale', (1, 1, 1)))

    def world(self, i):
        m = self.local(i)
        while i in self.parent:
            i = self.parent[i]
            m = self.local(i) @ m
        return m

    def primitives(self, i):
        """Yield (attributes, triangles, material name) of the mesh on node i."""
        for p in self.j['meshes'][self.nodes[i]['mesh']]['primitives']:
            attrs = {k: self.read(v) for k, v in p['attributes'].items()}
            tris = self.read(p['indices']).reshape(-1, 3).astype(int)
            yield attrs, tris, self.j['materials'][p['material']]['name']

    def clip(self, name, bones, fps):
        """Sample a clip: rotations (frames, bones, 4) and hips positions (frames, 3)."""
        anim = next(a for a in self.j['animations'] if a['name'] == name)
        tracks = {}
        for ch in anim['channels']:
            s = anim['samplers'][ch['sampler']]
            tracks[(self.nodes[ch['target']['node']]['name'], ch['target']['path'])] = (
                self.read(s['input'])[:, 0], self.read(s['output']), s.get('interpolation', 'LINEAR'))
        length = max(t[0][-1] for t in tracks.values())
        frames = max(2, int(round(length * fps)) + 1)
        times = np.linspace(0, length, frames)

        def sample(key, rest):
            if key not in tracks:
                return np.tile(rest, (frames, 1))
            keys, values, mode = tracks[key]
            if len(keys) == 1:
                return np.tile(values[0], (frames, 1))
            k = np.clip(np.searchsorted(keys, times, 'right') - 1, 0, len(keys) - 2)
            f = np.clip((times - keys[k]) / (keys[k + 1] - keys[k]), 0, 1)[:, None]
            if mode == 'STEP':
                f = (f >= 1).astype(float)
            a, b = values[k].astype(float), values[k + 1].astype(float)
            if key[1] == 'rotation':
                b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b)
            out = a * (1 - f) + b * f
            return out / np.linalg.norm(out, axis=1, keepdims=True) if key[1] == 'rotation' else out

        rot = np.stack([sample((b, 'rotation'), self.nodes[self.by_name[b]].get('rotation', [0, 0, 0, 1]))
                        for b in bones], 1)
        hips = sample(('hips', 'translation'), self.nodes[self.by_name['hips']]['translation'])
        return rot, hips, length
