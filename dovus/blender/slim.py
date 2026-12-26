"""GLB içindeki gereksiz hareket kayıtlarını atar, kalanları sıkıştırır.

Dışa aktarıcı her harekette her kemiğin yerini, dönüşünü ve boyunu yazar. Oyun yalnızca dönüşleri ve
kalçanın yerini okur; boylar hep 1, öbür kemiklerin yeri hep aynıdır. Sallanan kemikleri de oyun çevirir.
Oyun iki kaydın arasını düz çizgiyle doldurur: çizginin zaten geçtiği kareler de atılır, dönüşler yarı boyda yazılır.
"""
import json
import struct

import numpy as np

SIZE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
FLOAT, SHORT, WHOLE, BYTE = 5126, 5122, 5123, 5121
# Atılan karenin çizgiden en çok ne kadar sapabileceği: dönüş (radyan) ve yer (metre).
STRAY = {"rotation": 0.004, "translation": 0.001}
# Bir yüz veya el biçiminde bundan az oynayan nokta oynamamış sayılır: yer (metre) ve yüzeyin yönü.
STILL = {"POSITION": 1e-5, "NORMAL": 0.02}
# İki kayıt arasında en çok bu kadar kare olur.
LONGEST = 14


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
    values = numbers(doc, blob, animation["samplers"][channel["sampler"]]["output"])
    return np.abs(values - node.get("translation", [0, 0, 0])).max() > 1e-4


def numbers(doc, blob, index):
    """Ondalık sayılardan oluşan bir kaydı dizi olarak okur."""
    accessor = doc["accessors"][index]
    assert accessor["componentType"] == FLOAT
    start = doc["bufferViews"][accessor["bufferView"]].get("byteOffset", 0) + accessor.get("byteOffset", 0)
    return np.frombuffer(blob, "<f4", accessor["count"] * SIZE[accessor["type"]], start).reshape(accessor["count"], -1)


def straight(times, tracks, a, b):
    """`a` ile `b` arasındaki kareler düz çizginin üstünde mi?"""
    t = ((times[a + 1:b] - times[a]) / (times[b] - times[a]))[:, None]
    for path, values in tracks:
        line = values[a] + (values[b] - values[a]) * t
        if path == "rotation":
            line /= np.linalg.norm(line, axis=1, keepdims=True)
            away = 2 * np.arccos(np.clip(np.abs((line * values[a + 1:b]).sum(1)), 0, 1))
        else:
            away = np.linalg.norm(line - values[a + 1:b], axis=1)
        if (away > STRAY[path]).any():
            return False
    return True


def needed(times, tracks):
    """Hareketi aynı gösteren en az kare."""
    kept = [0]
    while kept[-1] < len(times) - 1:
        a = kept[-1]
        b = a + 1
        while b + 1 < min(len(times), a + 1 + LONGEST) and straight(times, tracks, a, b + 1):
            b += 1
        kept.append(b)
    return kept


def squeeze(doc, blob):
    """Her hareketin aynı anlarda yazılmış kayıtlarını birlikte seyreltir; dönüşleri 16 bite indirir."""
    def add(values, kind):
        nonlocal blob
        blob += b"\0" * (-len(blob) % 4)
        whole = values.dtype == np.int16
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": values.nbytes})
        accessor = {"bufferView": len(doc["bufferViews"]) - 1, "componentType": SHORT if whole else FLOAT, "count": len(values), "type": kind}
        if whole:
            accessor["normalized"] = True
        if kind == "SCALAR":
            accessor["min"], accessor["max"] = [float(values.min())], [float(values.max())]
        doc["accessors"].append(accessor)
        blob += values.tobytes()
        return len(doc["accessors"]) - 1

    for animation in doc["animations"]:
        paths = {c["sampler"]: c["target"]["path"] for c in animation["channels"]}
        together = {}
        for i, sampler in enumerate(animation["samplers"]):
            # Hiç kımıldamayan kemiği dışa aktarıcı basamaklı yazar; düz çizgi de aynısını gösterir.
            assert sampler.pop("interpolation", "LINEAR") == "LINEAR" or np.ptp(numbers(doc, blob, sampler["output"]), axis=0).max() < 1e-5
            together.setdefault(sampler["input"], []).append(i)
        for moments, group in together.items():
            times = numbers(doc, blob, moments)[:, 0]
            tracks = [(paths[i], numbers(doc, blob, animation["samplers"][i]["output"])) for i in group]
            kept = needed(times, tracks)
            first = add(times[kept].astype("<f4"), "SCALAR")
            for i, (path, values) in zip(group, tracks):
                values = values[kept]
                if path == "rotation":
                    values = np.round(values / np.linalg.norm(values, axis=1, keepdims=True) * 32767).astype("<i2")
                animation["samplers"][i].update(input=first, output=add(values, "VEC4" if path == "rotation" else "VEC3"))
    return blob


def tighten(doc, blob):
    """Doku yerini 16 bite, kemik paylarını ve köşenin türünü 8 bite indirir: dosya küçülür, telefon da daha az veri okur."""
    done = {}
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            for name, index in primitive["attributes"].items():
                accessor = doc["accessors"][index]
                if index in done or name not in ("TEXCOORD_0", "WEIGHTS_0", "_KIND", "NORMAL") or accessor["componentType"] != FLOAT:
                    continue
                values = numbers(doc, blob, index)
                if name == "NORMAL":
                    # Yüzeyin yönü: üç sayı ve dörde tamamlayan bir boşluk.
                    packed = np.zeros((len(values), 4), "<i2")
                    packed[:, :3] = np.round(np.clip(values, -1, 1) * 32767)
                    blob += b"\0" * (-len(blob) % 4)
                    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": packed.nbytes, "byteStride": 8, "target": 34962})
                    accessor.update(bufferView=len(doc["bufferViews"]) - 1, componentType=SHORT, normalized=True)
                    blob += packed.tobytes()
                    done[index] = True
                    for key in ("extensionsUsed", "extensionsRequired"):
                        doc[key] = sorted({*doc.get(key, []), "KHR_mesh_quantization"})
                    continue
                if name == "WEIGHTS_0":
                    values = values / values.sum(1, keepdims=True)
                if values.min() < 0 or values.max() > 1:
                    continue
                small = name != "TEXCOORD_0"
                packed = np.round(values * (255 if small else 65535)).astype("<u1" if small else "<u2")
                if name == "WEIGHTS_0":
                    # Payların toplamı tam 1 kalsın: yuvarlama farkını en büyük pay alır.
                    packed[np.arange(len(packed)), values.argmax(1)] += (255 - packed.astype(int).sum(1)).astype("<u1")
                blob += b"\0" * (-len(blob) % 4)
                doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": packed.nbytes, "target": 34962})
                accessor.update(bufferView=len(doc["bufferViews"]) - 1, componentType=BYTE if small else WHOLE, normalized=True)
                for key in ("byteOffset", "min", "max"):
                    accessor.pop(key, None)
                blob += packed.tobytes()
                done[index] = True
    return blob


def hush(doc, blob):
    """Yüz ve el biçimlerinde yerinden oynamayan noktaları atar: dışa aktarıcı yuvarlama farklarını da yazar."""
    for mesh in doc["meshes"]:
        for target in (t for p in mesh["primitives"] for t in p.get("targets", [])):
            for name, index in target.items():
                sparse = doc["accessors"][index].get("sparse")
                if not sparse:
                    continue
                where, what = (doc["bufferViews"][sparse[part]["bufferView"]]["byteOffset"] for part in ("indices", "values"))
                points = np.frombuffer(blob, {5121: "<u1", 5123: "<u2", 5125: "<u4"}[sparse["indices"]["componentType"]], sparse["count"], where)
                values = np.frombuffer(blob, "<f4", sparse["count"] * 3, what).reshape(-1, 3)
                moved = np.linalg.norm(values, axis=1) > STILL[name]
                if not moved.any():
                    continue
                for part, kept in (("indices", points[moved]), ("values", values[moved])):
                    blob += b"\0" * (-len(blob) % 4)
                    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": kept.nbytes})
                    sparse[part]["bufferView"] = len(doc["bufferViews"]) - 1
                    blob += kept.tobytes()
                sparse["count"] = int(moved.sum())
    return blob


def bundle(doc, blob):
    """Bütün hareket kayıtlarını tek parçada toplar: her birinin yerini ayrı ayrı anlatmak yer tutuyordu."""
    whole, start = b"", {}
    for animation in doc["animations"]:
        for sampler in animation["samplers"]:
            for index in (sampler["input"], sampler["output"]):
                if index not in start:
                    accessor = doc["accessors"][index]
                    view = doc["bufferViews"][accessor["bufferView"]]
                    assert "byteOffset" not in accessor
                    start[index] = len(whole)
                    whole += blob[view["byteOffset"]:view["byteOffset"] + view["byteLength"]]
                    whole += b"\0" * (-len(whole) % 4)
    blob += b"\0" * (-len(blob) % 4)
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(whole)})
    for index, at in start.items():
        doc["accessors"][index].update(bufferView=len(doc["bufferViews"]) - 1, byteOffset=at)
    return blob + whole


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
    blob = bundle(doc, hush(doc, tighten(doc, squeeze(doc, blob))))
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
