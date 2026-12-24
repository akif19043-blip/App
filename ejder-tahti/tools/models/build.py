"""Bake every 3D model of the game into one compact file, assets/models.bin.

    python tools/models/build.py <folder with the three KayKit packs>

Sources are KayKit's CC0 packs (Medieval Hexagon, Adventurers, Skeletons, by
Kay Lousberg) plus the animals in creatures.py. For each part this keeps the
shape, the bone weights, which colour swatch every vertex uses and how shaded
its corner is (ambient occlusion, by ray casting). Colours are resolved in the
game, so one body can wear any kingdom's colours.

Needs Python 3.13 with `pip install bpy numpy pillow` (Blender as a module).
"""

import glob
import json
import os
import struct
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import creatures  # noqa: E402
from gltf import Gltf, axis_angle, matrix, quat_mul  # noqa: E402

FPS = 20
BONES = ['root', 'hips', 'spine', 'chest', 'head',
         'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'handslot.l',
         'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'handslot.r',
         'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l',
         'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r']

LIMBS = ('ArmLeft', 'ArmRight', 'LegLeft', 'LegRight', 'Body')
# part name -> (file, node names). Parts of one file shade each other.
FIGURES = {
    'Knight': {
        'knight': [f'Knight_{n}' for n in (*LIMBS, 'Head', 'Cape', 'Helmet')],
        'sword': ['1H_Sword'], 'greatsword': ['2H_Sword'], 'shield_kite': ['Badge_Shield'],
        'shield_tower': ['Rectangle_Shield'], 'shield_round': ['Round_Shield'],
    },
    'Barbarian': {
        'barbarian': [f'Barbarian_{n}' for n in (*LIMBS, 'Head', 'Cape')], 'bearhat': ['Barbarian_Hat'],
        'axe': ['1H_Axe'], 'greataxe': ['2H_Axe'], 'shield_wood': ['Barbarian_Round_Shield'],
    },
    'Rogue': {'rogue': [f'Rogue_{n}' for n in (*LIMBS, 'Head', 'Cape')]},
    'Rogue_Hooded': {'hooded': [f'Rogue_{n}' for n in (*LIMBS, 'Head_Hooded', 'Cape')]},
    'Mage': {'mage': [f'Mage_{n}' for n in (*LIMBS, 'Head', 'Cape')], 'magehat': ['Mage_Hat'], 'staff': ['2H_Staff']},
    'Skeleton_Warrior': {'boneguard': [f'Skeleton_Warrior_{n}' for n in (*LIMBS, 'Head', 'Jaw', 'Eyes', 'Cloak', 'Helmet')]},
    'Skeleton_Minion': {'bones': [f'Skeleton_Minion_{n}' for n in (*LIMBS, 'Head', 'Jaw', 'Eyes', 'Cloak')]},
    'Skeleton_Rogue': {'bonehood': [f'Skeleton_Rogue_{n}' for n in (*LIMBS, 'Head', 'Jaw', 'Eyes', 'Hood', 'Cape')]},
    'Skeleton_Mage': {'bonemage': [f'Skeleton_Mage_{n}' for n in (*LIMBS, 'Skull', 'Jaw', 'Eyes', 'Hat')]},
}
# Loose props: part -> (file, bone, which figure node to copy the placement of).
PROPS = {
    'bone_blade': ('Skeleton_Blade', 'handslot.r'), 'bone_axe': ('Skeleton_Axe', 'handslot.r'),
    'bone_staff': ('Skeleton_Staff', 'handslot.r'), 'bone_shield': ('Skeleton_Shield_Large_A', 'handslot.l'),
    'bone_buckler': ('Skeleton_Shield_Small_A', 'handslot.l'),
}
QUIVERS = {'quiver': 'quiver', 'bone_quiver': 'Skeleton_Quiver'}

CLIPS = {
    'idle': 'Idle', 'ready': 'Unarmed_Idle', 'run': 'Running_A', 'slash': '1H_Melee_Attack_Slice_Diagonal',
    'chop': '1H_Melee_Attack_Chop', 'shoot': '2H_Ranged_Shoot', 'aim': '2H_Ranged_Aiming', 'cast': 'Spellcast_Shoot',
    'hit': 'Hit_A', 'death': 'Death_A', 'cheer': 'Cheer',
}
# Needed only to pose the riders and the bow.
SCAFFOLD = ('ready', 'aim')

KIT = {
    'castle': 'building_castle_blue', 'keep': 'building_barracks_blue', 'church': 'building_church_blue',
    'home_a': 'building_home_A_blue', 'home_b': 'building_home_B_blue', 'tower_a': 'building_tower_A_blue',
    'tower_b': 'building_tower_B_blue', 'well': 'building_well_blue', 'mill': 'building_windmill_blue',
    'ruin': 'building_destroyed', 'palisade': 'fence_wood_straight', 'stonewall': 'fence_stone_straight',
    'barrel': 'barrel', 'crate': 'crate_A_big', 'flag': 'flag_blue',
    'pine': 'tree_single_A', 'oak': 'tree_single_B',
    'crag_a': 'mountain_A_grass', 'crag_b': 'mountain_B_grass', 'crag_c': 'mountain_C_grass',
    'rock_a': 'rock_single_C', 'rock_b': 'rock_single_E', 'rock_c': 'rock_single_D', 'lily': 'waterlily_A',
}

BEAST = {
    'hide': '#a9683c #6e3d22', 'belly': '#d9b48a #a87b52', 'mane': '#4a2c1e #2b1811', 'hoof': '#40333a #211a20',
    'team': '#4a8df0 #1f4fa8', 'trim': '#f7dc8a #c08a2e', 'saddle': '#8a4a2c #57291a', 'horn': '#f4e8cf #b59b76',
    'eye': '#1a1216 #1a1216', 'skull': '#f1e6cf #b8a486', 'membrane': '#e8604c #8e2436', 'plate': '#f3d9a0 #c0884a',
    'mouth': '#7a1f2a #4c1019', 'wood': '#9a5f38 #5f3420', 'grip': '#4c3a44 #2f232b', 'string': '#f2ead8 #d8cdb4',
    'metal': '#dfe6ea #8d99a3', 'skin': '#ffd9b8 #e8a684',
}


class Swatches:
    """The colours in use: each an 8-step ramp, found again by atlas and cell."""

    def __init__(self):
        self.list, self.index, self.images = [], {}, {}

    def _add(self, key, ramp):
        # Neighbouring columns of a cell are usually the same ramp: share it.
        key = (key, *ramp)
        if key not in self.index:
            self.index[key] = len(self.list)
            self.list.append({'k': key[0], 'c': ramp})
        return self.index[key]

    def from_uv(self, atlas, path, uv):
        if atlas not in self.images:
            self.images[atlas] = np.asarray(Image.open(path).convert('RGB'), float)
        img = self.images[atlas]
        size = img.shape[0]
        u, v = np.clip(uv[:, 0] % 1, 0, 0.9999), np.clip(uv[:, 1] % 1, 0, 0.9999)
        col, row = (u * 32).astype(int), (v * 4).astype(int)
        inside = v * 4 - row
        ids = np.zeros(len(uv), np.uint8)
        for c, r in sorted(set(zip(col, row))):
            x = int((c + 0.5) / 32 * size)
            ys = ((r + (np.arange(8) + 0.5) / 8) / 4 * size).astype(int)
            ramp = ['%02x%02x%02x' % tuple(int(round(k)) for k in img[y, x]) for y in ys]
            ids[(col == c) & (row == r)] = self._add(f'{atlas}:{c // 4},{r}', ramp)
        return ids, np.clip(np.round((inside * 8 - 0.5) / 7 * 255), 0, 255).astype(np.uint8)

    def named(self, atlas, name, ends):
        a, b = (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) for h in ends.split())
        ramp = ['%02x%02x%02x' % tuple(int(round(k)) for k in a + (b - a) * t) for t in np.linspace(0, 1, 8)]
        return self._add(f'{atlas}:{name}', ramp)


# --------------------------------------------------------------- occlusion

def fan(n):
    i = np.arange(n) + 0.5
    r, a = np.sqrt(i / n), np.pi * (1 + 5 ** 0.5) * i
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)], 1)


def occlusion(job):
    """How open each vertex is to the sky around it, 0 (buried) to 1."""
    import bpy  # noqa: F401 - loading Blender is what makes mathutils importable
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    pos, nrm, solid_v, solid_f, reach, ground = job
    if ground:
        k = len(solid_v)
        solid_v = np.vstack([solid_v, [[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]]])
        solid_f = np.vstack([solid_f, [[k, k + 2, k + 1], [k, k + 3, k + 2]]])
    tree = BVHTree.FromPolygons(solid_v.tolist(), solid_f.tolist())
    rays = fan(40)
    seen, out = {}, np.ones(len(pos))
    for i, (p, n) in enumerate(zip(pos, nrm)):
        key = (*np.round(p, 3), *np.round(n, 1))
        if key in seen:
            out[i] = seen[key]
            continue
        a = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0))
        a /= np.linalg.norm(a) or 1
        b = np.cross(n, a)
        start = Vector(p + n * 0.012)
        shut = 0.0
        for d in rays[:, :1] * a + rays[:, 1:2] * b + rays[:, 2:] * n:
            hit = tree.ray_cast(start, Vector(d), reach)[3]
            if hit is not None:
                shut += (1 - hit / reach) ** 0.7
        out[i] = seen[key] = 1 - shut / len(rays)
    return out


# ------------------------------------------------------------------ gather

class Part:
    def __init__(self, pos, nrm, tri, swatch, ramp, joints=None, weights=None):
        self.pos, self.nrm, self.tri = np.asarray(pos, float), np.asarray(nrm, float), np.asarray(tri, int)
        self.swatch, self.ramp, self.joints, self.weights = swatch, ramp, joints, weights
        self.ao = np.ones(len(pos))

    @staticmethod
    def join(parts):
        base, tris = 0, []
        for p in parts:
            tris.append(p.tri + base)
            base += len(p.pos)
        pick = lambda k: None if getattr(parts[0], k) is None else np.concatenate([getattr(p, k) for p in parts])
        return Part(pick('pos'), pick('nrm'), np.concatenate(tris), pick('swatch'), pick('ramp'),
                    pick('joints'), pick('weights'))


def transform(m, pos, nrm):
    n = nrm @ np.linalg.inv(m[:3, :3])
    return pos @ m[:3, :3].T + m[:3, 3], n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def read_node(g, node, atlas, image, swatches, bones=None, place=None, bone=None):
    """One node of a glTF as a Part, in the figure's rest pose if it has bones."""
    i = g.by_name[node] if isinstance(node, str) else node
    out = []
    for attrs, tri, material in g.primitives(i):
        m = place if place is not None else (np.eye(4) if 'skin' in g.nodes[i] else g.world(i))
        pos, nrm = transform(m, attrs['POSITION'].astype(float), attrs['NORMAL'].astype(float))
        if material == 'Glow':
            swatch = np.full(len(pos), swatches.named('glow', 'eye', '#fff27a #ffb52e'), np.uint8)
            ramp = np.zeros(len(pos), np.uint8)
        else:
            swatch, ramp = swatches.from_uv(atlas, image, attrs['TEXCOORD_0'].astype(float))
        joints = weights = None
        if bones is not None:
            if 'skin' in g.nodes[i]:
                order = g.j['skins'][g.nodes[i]['skin']]['joints']
                names = [g.nodes[k]['name'] for k in order]
                # Control bones carry no skin; if one ever does, fall back to the root.
                remap = np.array([bones.index(n) if n in bones else 0 for n in names])
                joints, weights = remap[attrs['JOINTS_0'].astype(int)], attrs['WEIGHTS_0'].astype(float)
                joints = np.where(weights > 0, joints, 0)
            else:
                b = bones.index(bone or g.nodes[g.parent[i]]['name'])
                joints = np.tile([b, 0, 0, 0], (len(pos), 1))
                weights = np.tile([1.0, 0, 0, 0], (len(pos), 1))
        out.append(Part(pos, nrm, tri, swatch, ramp, joints, weights))
    return Part.join(out)


def from_shape(shape, bones, swatches, atlas='beast', crease=48):
    """Turn a creatures.Shape into a Part with smoothed normals."""
    v = np.array(shape.v)
    tris, tint, group = [], [], []
    for f, t, g in zip(shape.f, shape.tint, shape.group):
        for k in range(1, len(f) - 1):
            tris.append((f[0], f[k], f[k + 1]))
            tint.append(t)
            group.append(g)
    tris = np.array(tris)
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    area = np.linalg.norm(fn, axis=1)
    keep = area > 1e-9
    tris, fn, area = tris[keep], fn[keep], area[keep]
    tint = [t for t, k in zip(tint, keep) if k]
    group = [g for g, k in zip(group, keep) if k]
    unit = fn / area[:, None]
    around = {}
    for k, t in enumerate(tris):
        for i in t:
            around.setdefault(int(i), []).append(k)
    low, high = v[:, 1].min(), v[:, 1].max()
    limit = np.cos(np.radians(crease))
    seen, out, faces = {}, [], []
    for k, t in enumerate(tris):
        row = []
        for i in t:
            i = int(i)
            n = sum(fn[o] for o in around[i] if group[o] == group[k] and unit[o] @ unit[k] > limit)
            n = n / np.linalg.norm(n)
            key = (i, *np.round(n, 2), tint[k])
            if key not in seen:
                seen[key] = len(out)
                w = sorted(shape.w[i].items(), key=lambda kv: -kv[1])[:4]
                total = sum(x for _, x in w)
                j = [bones.index(b) for b, _ in w] + [0] * (4 - len(w))
                q = [x / total for _, x in w] + [0.0] * (4 - len(w))
                shade = shape.shade[i]
                shade = shade if shade is not None else 0.85 - 0.75 * (v[i][1] - low) / (high - low)
                out.append((v[i], n, swatches.named(atlas, tint[k], BEAST[tint[k]]), int(np.clip(shade, 0, 1) * 255), j, q))
            row.append(seen[key])
        faces.append(row)
    cols = list(zip(*out))
    return Part(cols[0], cols[1], faces, np.array(cols[2], np.uint8), np.array(cols[3], np.uint8),
                np.array(cols[4]), np.array(cols[5], float))


# ------------------------------------------------------------------- clips

def rider_clips(figure, clips):
    """Seat the soldier: legs astride, the rest of the body from other clips."""
    rest = {b: figure.nodes[figure.by_name[b]] for b in BONES}
    parent = {b: BONES.index(figure.nodes[figure.parent[figure.by_name[b]]]['name']) if b != 'root' else -1 for b in BONES}
    sit, _, _ = figure.clip('Sit_Chair_Pose', BONES, FPS)
    seat = sit[0].copy()
    for side, sign in (('l', 1), ('r', -1)):
        k = BONES.index(f'upperleg.{side}')
        chain, p = [], parent[f'upperleg.{side}']
        while p != -1:
            chain.append(p)
            p = parent[BONES[p]]
        above = np.array([0, 0, 0, 1.0])
        for p in chain[::-1]:
            above = quat_mul(above, seat[p])
        spread = quat_mul(axis_angle((0, 0, 1), 38 * sign), axis_angle((1, 0, 0), 22))
        inverse = above * (-1, -1, -1, 1)
        seat[k] = quat_mul(inverse, quat_mul(spread, quat_mul(above, seat[k])))
    legs = [i for i, b in enumerate(BONES) if any(b.startswith(n) for n in ('upperleg', 'lowerleg', 'foot', 'toes', 'hips', 'root'))]
    out = {}
    for name, source in (('ride', 'idle'), ('ride_slash', 'chop'), ('ride_hit', 'hit'), ('ride_cheer', 'cheer')):
        rot, hips, length = clips[source]
        rot = rot.copy()
        rot[:, legs] = seat[legs]
        out[name] = (rot, np.tile(rest['hips']['translation'], (len(hips), 1)), length)
    return out


def held(figure, pose, slot, want):
    """Rest-pose transform that puts a prop upright in a hand during `pose`.

    `want` is the turn (and size) the prop should have in that pose."""
    parent = {b: figure.nodes[figure.parent[figure.by_name[b]]]['name'] for b in BONES if b != 'root'}
    rot, hips, _ = pose
    mid = len(rot) // 2

    def world(b):
        n = figure.nodes[figure.by_name[b]]
        t = hips[mid] if b == 'hips' else n.get('translation', (0, 0, 0))
        m = matrix(t, rot[mid][BONES.index(b)])
        return m if b == 'root' else world(parent[b]) @ m
    hand = world(slot)
    want = want.copy()
    want[:3, 3] = hand[:3, 3]
    return figure.world(figure.by_name[slot]) @ np.linalg.inv(hand) @ want


# -------------------------------------------------------------------- pack

class Pack:
    def __init__(self):
        self.data = bytearray()

    def add(self, array):
        while len(self.data) % 4:
            self.data.append(0)
        at = len(self.data)
        self.data += np.ascontiguousarray(array).tobytes()
        return at


def octa(n):
    """Unit normals folded onto a square: two bytes instead of three."""
    n = n / np.abs(n).sum(1, keepdims=True)
    xy = n[:, :2].copy()
    fold = n[:, 2] < 0
    xy[fold] = (1 - np.abs(n[fold][:, 1::-1])) * np.where(n[fold][:, :2] >= 0, 1, -1)
    return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)


def write(path, parts, rigs, clips, swatches):
    pack = Pack()
    head = {'swatches': swatches.list, 'rigs': rigs, 'fps': FPS, 'clips': {}, 'parts': {}}
    for name, (rot, hips, length) in clips.items():
        head['clips'][name] = {
            'n': len(rot), 'len': round(float(length), 4),
            'rot': pack.add(np.round(rot * 32767).astype('<i2')),
            'hips': pack.add(np.round(hips * 8192).astype('<i2')),
        }
    for name, p in parts.items():
        size = float(np.abs(p.pos).max())
        entry = {
            'v': len(p.pos), 'i': int(p.tri.size), 'size': round(size, 5),
            'pos': pack.add(np.round(p.pos / size * 32767).astype('<i2')), 'nrm': pack.add(octa(p.nrm)),
            'look': pack.add(np.stack([p.swatch, p.ramp, np.round(p.ao * 255).astype(np.uint8)], 1).astype(np.uint8)),
            'tri': pack.add(p.tri.astype('<u2')),
        }
        if p.joints is not None:
            w = np.round(p.weights / p.weights.sum(1, keepdims=True) * 255).astype(int)
            w[:, 0] += 255 - w.sum(1)
            entry['bone'] = pack.add(p.joints.astype(np.uint8))
            entry['weight'] = pack.add(w.astype(np.uint8))
        head['parts'][name] = entry
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(b'EJDR' + struct.pack('<I', len(text)) + text + pack.data)


def main(source):
    find = lambda pattern: glob.glob(os.path.join(source, '**', pattern), recursive=True)[0]
    swatches, parts, jobs = Swatches(), {}, []

    def shade(names, solid, reach, ground):
        for n in names:
            jobs.append((n, (parts[n].pos, parts[n].nrm, solid.pos, solid.tri, reach, ground)))

    figure = None
    for file, wanted in FIGURES.items():
        g = Gltf(find(f'Characters/gltf/{file}.glb'))
        figure = figure or g
        atlas = 'skeleton' if 'Skeleton' in file else file.split('_')[0].lower()
        image = find(f'Textures/{atlas}_texture.png')
        for k, (name, nodes) in enumerate(wanted.items()):
            parts[name] = Part.join([read_node(g, n, atlas, image, swatches, BONES) for n in nodes])
            body = parts[next(iter(wanted))]
            shade([name], body if k == 0 else parts[name] if name not in ('magehat', 'bearhat') else Part.join([body, parts[name]]), 0.55, False)
    rest = lambda b: figure.world(figure.by_name[b])
    sword = figure.local(figure.by_name['1H_Sword'])
    shield = figure.local(figure.by_name['Badge_Shield'])
    for name, (file, bone) in PROPS.items():
        g = Gltf(find(f'Assets/gltf/{file}.gltf'))
        place = rest(bone) @ (shield if 'shield' in name or 'buckler' in name else sword)
        parts[name] = read_node(g, g.j['scenes'][0]['nodes'][0], 'skeleton', find('Textures/skeleton_texture.png'),
                                swatches, BONES, place, bone)
        shade([name], parts[name], 0.4, False)
    for name, file in QUIVERS.items():
        g = Gltf(find(f'Assets/gltf/{file}.gltf'))
        atlas = 'skeleton' if 'Skeleton' in file else 'rogue'
        place = matrix((-0.02, 1.02, -0.42), quat_mul(axis_angle((0, 0, 1), -24), axis_angle((0, 1, 0), 180)))
        parts[name] = read_node(g, g.j['scenes'][0]['nodes'][0], atlas, find(f'Textures/{atlas}_texture.png'),
                                swatches, BONES, place, 'chest')
        shade([name], parts[name], 0.4, False)

    clips = {k: figure.clip(v, BONES, FPS) for k, v in CLIPS.items()}
    clips |= rider_clips(figure, clips)

    # Staffs are carried head up, not trailed along the ground.
    for name in ('staff', 'bone_staff'):
        back = np.linalg.inv(rest('handslot.r') @ sword)
        m = held(figure, clips['idle'], 'handslot.r', matrix(r=axis_angle((1, 0, 0.35), 9))) @ back
        parts[name].pos, parts[name].nrm = transform(m, parts[name].pos, parts[name].nrm)

    # The home-made half.
    bow = creatures.bow()
    m = held(figure, clips['aim'], 'handslot.l',
             matrix(r=quat_mul(axis_angle((0, 1, 0), -8), axis_angle((0, 0, 1), -14)), s=(0.92,) * 3))
    bow.v = [(m @ np.append(p, 1))[:3] for p in bow.v]
    bow.w = [{'handslot.l': 1}] * len(bow.v)
    for name, shape in (('bow', bow), ('ears', creatures.ears()), ('tusks', creatures.tusks())):
        parts[name] = from_shape(shape, BONES, swatches)
        shade([name], parts[name], 0.3, False)
    rigs = {'figure': []}
    for b in BONES:
        n = figure.nodes[figure.by_name[b]]
        up = None if b == 'root' else BONES.index(figure.nodes[figure.parent[figure.by_name[b]]]['name'])
        rigs['figure'].append([b, up, [round(x, 5) for x in n.get('translation', (0, 0, 0))],
                               [round(x, 5) for x in n.get('rotation', (0, 0, 0, 1))]])
    beasts = {k: (creatures.mount_bones(k), creatures.mount(k)) for k in creatures.MOUNTS}
    beasts['dragon'] = (creatures.DRAGON_BONES, creatures.dragon())
    for name, (bones, shape) in beasts.items():
        names = [b[0] for b in bones]
        at = {b[0]: np.array(b[2], float) for b in bones}
        rigs[name] = [[b, None if up is None else names.index(up),
                       [round(float(x), 5) for x in (p if up is None else np.array(p) - at[up])], [0, 0, 0, 1]]
                      for b, up, p in bones]
        parts[name] = from_shape(shape, names, swatches)
        shade([name], parts[name], 0.7, False)

    atlas = find('Textures/hexagons_medieval.png')
    for name, file in KIT.items():
        g = Gltf(find(f'Assets/gltf/**/{file}.gltf'))
        parts[name] = Part.join([read_node(g, i, 'kit', atlas, swatches) for i, n in enumerate(g.nodes) if 'mesh' in n])
        shade([name], parts[name], 0.7 if name not in ('pine', 'oak') else 0.45, name not in ('lily', 'flag'))

    with Pool() as pool:
        for (name, _), ao in zip(jobs, pool.map(occlusion, [j for _, j in jobs], chunksize=1)):
            glow = [i for i, w in enumerate(swatches.list) if w['k'].endswith(':eye')]
            parts[name].ao = np.where(np.isin(parts[name].swatch, glow), 1.0, ao)
    out = os.path.join(HERE, '..', '..', 'assets', 'models.bin')
    write(out, parts, rigs, {k: c for k, c in clips.items() if k not in SCAFFOLD}, swatches)
    for n, p in parts.items():
        print(f'{n:14s} {len(p.pos):6d} points {len(p.tri):6d} triangles  shade {p.ao.mean():.2f}')
    print(len(swatches.list), 'swatches,', os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1])
