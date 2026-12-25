"""GLB içindeki gereksiz hareket kayıtlarını atar.

Dışa aktarıcı her harekette her kemiğin yerini, dönüşünü ve boyunu yazar. Oyun yalnızca dönüşleri ve
kalçanın yerini okur; boylar hep 1, öbür kemiklerin yeri hep aynıdır. Sallanan kemikleri de oyun çevirir.
"""
import json
import struct

import numpy as np

SIZE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(path):
    data = open(path, "rb").read()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length]), data[28 + length:]


def write(path, doc, blob):
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    text += b" " * (-len(text) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)


def moves(doc, blob, animation, channel):
    """Bu kayıt oyunda bir şeyi oynatıyor mu?"""
    node, path = doc["nodes"][channel["target"]["node"]], channel["target"]["path"]
    if ":Sway" in node["name"] or path == "scale":
        return False
    if path != "translation":
        return True
    accessor = doc["accessors"][animation["samplers"][channel["sampler"]]["output"]]
    start = doc["bufferViews"][accessor["bufferView"]].get("byteOffset", 0) + accessor.get("byteOffset", 0)
    values = np.frombuffer(blob, "<f4", accessor["count"] * SIZE[accessor["type"]], start).reshape(accessor["count"], -1)
    return np.abs(values - node.get("translation", [0, 0, 0])).max() > 1e-4


def accessors_in(part):
    """Belgede görüntü noktalarına işaret eden bütün yerler: (sözlük, anahtar)."""
    for mesh in part["meshes"]:
        for primitive in mesh["primitives"]:
            if "indices" in primitive:
                yield primitive, "indices"
            for group in (primitive["attributes"], *primitive.get("targets", [])):
                for name in group:
                    yield group, name
    for skin in part.get("skins", []):
        if "inverseBindMatrices" in skin:
            yield skin, "inverseBindMatrices"
    for animation in part["animations"]:
        for sampler in animation["samplers"]:
            yield sampler, "input"
            yield sampler, "output"


def keep_used(items, places):
    """`items` içinde işaret edilmeyenleri atar, kalanların sırasını `places` içinde düzeltir."""
    used = sorted({holder[key] for holder, key in places})
    order = {old: new for new, old in enumerate(used)}
    for holder, key in places:
        holder[key] = order[holder[key]]
    return [items[i] for i in used]


def slim(path):
    doc, blob = read(path)
    for animation in doc["animations"]:
        animation["channels"] = [c for c in animation["channels"] if moves(doc, blob, animation, c)]
        animation["samplers"] = keep_used(animation["samplers"], [(c, "sampler") for c in animation["channels"]])
    doc["accessors"] = keep_used(doc["accessors"], list(accessors_in(doc)))
    views = [(a, "bufferView") for a in doc["accessors"] if "bufferView" in a]
    views += [(a["sparse"][part], "bufferView") for a in doc["accessors"] if "sparse" in a for part in ("indices", "values")]
    views += [(image, "bufferView") for image in doc.get("images", []) if "bufferView" in image]
    doc["bufferViews"] = keep_used(doc["bufferViews"], views)
    packed = b""
    for view in doc["bufferViews"]:
        start = view.get("byteOffset", 0)
        piece = blob[start:start + view["byteLength"]]
        view["byteOffset"] = len(packed)
        packed += piece + b"\0" * (-len(piece) % 4)
    doc["buffers"] = [{"byteLength": len(packed)}]
    write(path, doc, packed)
