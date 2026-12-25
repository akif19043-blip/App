"""UV üçgenlerini tarayıp her pikselin 3B konumunu çıkarır; boyama numpy ile yapılır."""
import numpy as np
from mathutils.bvhtree import BVHTree


def rasterize(uv, values, size):
    """uv: (T,3,2), values: (T,3,K). Her piksele üçgen değerlerini yazar."""
    out = np.zeros((size, size, values.shape[2]), dtype=np.float32)
    owner = np.full((size, size), -1, dtype=np.int32)
    pixels = uv * size - 0.5
    for t in range(len(pixels)):
        a, b, c = pixels[t]
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9:
            continue
        x0, y0 = np.maximum(np.floor(pixels[t].min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(pixels[t].max(0)).astype(int) + 1, size)
        x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
        w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
        w0 = 1 - w1 - w2
        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not inside.any():
            continue
        w = np.stack([w0[inside], w1[inside], w2[inside]], axis=1)
        out[y[inside], x[inside]] = w @ values[t]
        owner[y[inside], x[inside]] = t
    return out, owner


def fill_gaps(image, mask, steps=12):
    """Boş pikselleri komşularıyla doldurur; küçültünce kenarlarda çizgi çıkmaz."""
    image, mask = image.copy(), mask.copy()
    for _ in range(steps):
        total, count = np.zeros_like(image), np.zeros(mask.shape, dtype=np.float32)
        for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.roll(mask, shift, axis)
            total += np.roll(image, shift, axis) * near[..., None]
            count += near
        new = ~mask & (count > 0)
        image[new] = total[new] / count[new][:, None]
        mask |= new
    return image


def normal_map(height, position, mask):
    """Metre cinsinden yükseklikten teğet uzayında normal haritası üretir."""
    def slope(axis):
        ahead, behind = np.roll(height, -1, axis), np.roll(height, 1, axis)
        pa, pb = np.roll(position, -1, axis), np.roll(position, 1, axis)
        length = np.linalg.norm(pa - pb, axis=2)
        valid = mask & np.roll(mask, 1, axis) & np.roll(mask, -1, axis) & (length > 1e-6) & (length < 0.05)
        return np.where(valid, (ahead - behind) / np.maximum(length, 1e-6), 0)

    normal = np.stack([-slope(1), -slope(0), np.ones_like(height)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return normal * 0.5 + 0.5


def frames(points, uv, normals):
    """Üçgen başına, dokunun sağa ve yukarı artan yönü; three.js'in normal haritasını okuduğu eksenler."""
    a, b = points[:, 1] - points[:, 0], points[:, 2] - points[:, 0]
    s, t = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    face = normals.mean(1)
    across, along = np.cross(b, face), np.cross(face, a)
    axes = [across * s[:, k:k + 1] + along * t[:, k:k + 1] for k in (0, 1)]
    return [axis / (np.linalg.norm(axis, axis=1, keepdims=True) + 1e-12) for axis in axes]


def turned(slope, source, target, owner):
    """Eski yerleşimdeki eğimi, parçanın yeni yerleşimde döndüğü kadar döndürür."""
    def frame(uv):
        return np.stack([uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]], axis=2)

    a, b = frame(source), frame(target)
    det = a[:, 0, 0] * a[:, 1, 1] - a[:, 0, 1] * a[:, 1, 0]
    inverse = np.stack([np.stack([a[:, 1, 1], -a[:, 0, 1]], 1), np.stack([-a[:, 1, 0], a[:, 0, 0]], 1)], 1)
    move = b @ inverse / np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None, None]
    move /= np.linalg.norm(move, axis=(1, 2), keepdims=True) / np.sqrt(2) + 1e-12
    return (move[owner] @ slope[..., None])[..., 0]


def occlusion(points, normals, triangles, rays=48, reach=0.35, seed=1):
    """Köşe başına ortam gölgesi: koltuk altı, kumaş dibi gibi yerler koyulaşır."""
    tree = BVHTree.FromPolygons(points.tolist(), triangles.tolist())
    rng = np.random.default_rng(seed)
    directions = rng.normal(size=(rays, 3))
    directions /= np.linalg.norm(directions, axis=1, keepdims=True)
    result = np.ones(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        d = directions + n
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        start = p + n * 0.002
        blocked = 0.0
        for ray in d:
            distance = tree.ray_cast(start.tolist(), ray.tolist(), reach)[3]
            if distance is not None:
                blocked += 1 - distance / reach
        result[i] = 1 - blocked / rays
    # Tek tük kıvrım içi köşeler leke yapmasın.
    for _ in range(3):
        total, count = result.copy(), np.ones(len(points))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(total, triangles[:, a], result[triangles[:, b]])
            np.add.at(count, triangles[:, a], 1)
        result = total / count
    return result
