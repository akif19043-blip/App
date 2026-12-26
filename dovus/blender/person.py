"""Bütün dövüşçülerin ortak insan yanı: yüz, saç ve giysi yardımcıları."""
import numpy as np

from fighters import SIDES, Fighter, rgb
from gear import Gear


def both_arms(**changes):
    return {f"arms/{side}-{name.replace('_', '-')}": v for side in "lr" for name, v in changes.items()}


def black_shoes(photo, p, uv):
    """Ayakkabının üstünden görünen açık renk çorap da koyu olsun."""
    return photo * np.clip(0.42 / np.maximum(photo.mean(1), 1e-3), 0.12, 1)[:, None] ** 2


def leather(photo, p, uv):
    """Koyu kahverengi, yıpranmış deri."""
    return rgb("6B4428") * np.clip(0.25 + photo.mean(1) * 1.1, 0, 1.3)[:, None]


class Person(Gear, Fighter):
    brows, lashes = "eyebrow001", "eyelashes01"
    hair, hair_photo = "short01", "dye"
    hair_gain = 1.0
    brow_light, lash_light = 2.4, 2.4  # Kaşın ve kirpiğin, sakal rengine göre açıklığı; koyu renkler ince telde kaybolur.
    hair_cards = False  # Saç üst üste binen ince şeritlerse True; hepsi dışa baktırılır.
    strand_budget = (4200, 160, 220, None)

    def dye_hair(self, photo):
        light = photo.mean(1)
        if self.hair_contrast != 1:
            middle = light.mean()
            light = middle * (light / middle) ** self.hair_contrast
        return self.hair_color * np.clip(light * self.hair_gain, 0, 2.2)[:, None]

    def strand_pieces(self):
        out = []
        for kind, name, dye in (("hair", self.hair, self.dye_hair), ("eyebrows", self.brows, None), ("eyelashes", self.lashes, None)):
            piece, source = self.strands(kind, name)
            if kind == "hair":
                if self.hair_cards:
                    piece.face_away([0, self.j.Head[1], self.eye["l"][2]])
                self.swinging_hair(piece)
            photo = source.get(self.hair_photo if kind == "hair" else "diffuse") or source["diffuse"]
            brow = self.beard_color * (self.lash_light if kind == "eyelashes" else self.brow_light)
            out.append((piece, photo, dye or (lambda texels, c=brow: np.tile(c, (len(texels), 1)))))
        if self.locks:
            out.append((self.lock_pieces(), self.lock_photo(), lambda photo: self.hair_color * photo.mean(1)[:, None] * self.hair_gain))
        return out

    def upper(self, name):
        """Takımın üst parçasının sırası (en yukarıdaki parça)."""
        garment = self.wardrobe.item("outfits", name)
        z = garment.fit(self.points)[:, 2]
        tops = [max(z[v] for i in g for v in garment.faces[i]) for g in garment.components()]
        return [int(np.argmax(tops))]

    @property
    def waist(self):
        return self.j.Hips[2] + 0.10

    def ankle_cut(self, piece, amount):
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Leg"), getattr(self.j, side + "Foot")
            piece.cut(a + (b - a) * amount, b - a, lambda c, s=sign: c.x * s > 0 and c.z < 0.45)
        return piece
