"""Parmakları büker: dövüşte kapalı yumruk, blokta ve selamda açık el."""
import numpy as np

FINGERS = ("Index", "Middle", "Ring", "Pinky")

# Her parmağın üç boğumunun büküldüğü açı (derece); işaret parmağından serçeye.
CURL = dict.fromkeys(FINGERS, (78, 100, 62))
# İşaret parmağı daha uzun: o kadar bükülürse ucu elin sırtından dışarı çıkar.
CURL["Index"] = (82, 92, 40)
# Bitirişte sayarken yumruktan sırayla kalkan parmaklar.
COUNT = ("Index", "Middle", "Ring")
STRAIGHT = (2, 6, 4)
OPEN = {"Index": (6, 12, 8), "Middle": (10, 16, 10), "Ring": (15, 20, 12), "Pinky": (20, 24, 14)}


def unit(v):
    return v / np.linalg.norm(v)


def rotation(axis, angle):
    x, y, z = axis
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def bend_fingers(points, joints, weights, names, angles):
    """Parmakları `angles` kadar büker. Köşelerin yeni yerini ve avuçların baktığı yönü döndürür."""
    out, palms = points.copy(), {}
    for side in ("Left", "Right"):
        def bone(finger, k):
            return f"mixamorig:{side}Hand{finger}{k}"

        wrist = joints[f"mixamorig:{side}Hand"][0]
        knuckles = {f: joints[bone(f, 1)][0] for f in FINGERS}
        palm = unit(np.cross(knuckles["Index"] - wrist, knuckles["Pinky"] - wrist))
        if palm @ (joints[bone("Thumb", 3)][1] - knuckles["Middle"]) < 0:
            palm = -palm
        palms[side] = palm
        chains = dict(angles)
        if angles is not OPEN:
            # Başparmak bükülen parmakların önüne kapanır.
            across = unit(knuckles["Pinky"] - knuckles["Index"])
            forward = unit(knuckles["Middle"] - wrist)
            chains["Thumb"] = (forward * 0.75 + palm * 0.70 - across * 0.12,
                               forward * 0.45 + palm * 0.45 + across * 0.70,
                               forward * -0.05 + palm * 0.05 + across * 1.0)
        for finger, bends in chains.items():
            matrix, offset = np.eye(3), np.zeros(3)
            for k, bend in enumerate(bends, 1):
                head, tail, _ = joints[bone(finger, k)]
                along = unit(tail - head)
                if finger == "Thumb":
                    now, goal = matrix @ along, unit(bend)
                    swing = rotation(unit(np.cross(now, goal)), np.arccos(np.clip(now @ goal, -1, 1)))
                    turn = matrix.T @ swing @ matrix
                else:
                    turn = rotation(unit(np.cross(along, palm)), np.radians(bend))
                offset = matrix @ (head - turn @ head) + offset
                matrix = matrix @ turn
                w = weights[:, names.index(bone(finger, k))][:, None]
                out += w * (points @ matrix.T + offset - points)
    return out, palms
