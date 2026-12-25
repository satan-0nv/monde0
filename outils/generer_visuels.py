"""Genere modeles, textures, animations et entites de MONDE 0. Usage : python generer_visuels.py [apercu.png]"""
import json, math, random, shutil, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / "behavior_pack", ROOT / "resource_pack"
NS = "monde0"
LIT = 255    # alpha normal : la lumiere du monde s'applique
GLOW = 12    # alpha faible : le materiau emissif ignore la lumiere
S = 2        # pixels de texture par unite de modele

rng = np.random.default_rng(303)
random.seed(303)


def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------- peinture
def skin(rgb, noise=10, grad=0.0, stains=0, stain=(30, 5, 5), streaks=0):
    """Fabrique un peintre : couleur + bruit pixelise + degrade vertical + taches."""
    def paint(h, w, face):
        a = np.zeros((h, w, 4), float)
        a[..., :3] = rgb
        n = rng.normal(0, noise, (h, w, 1))
        a[..., :3] += n
        if grad:
            a[..., :3] *= (1 - grad * np.linspace(0, 1, h))[:, None, None]
        for _ in range(streaks):
            x = rng.integers(0, w)
            y0 = rng.integers(0, max(1, h // 2))
            a[y0:y0 + rng.integers(2, max(3, h)), x, :3] *= 0.62
        for _ in range(stains):
            cy, cx, r = rng.integers(0, h), rng.integers(0, w), rng.uniform(1, max(1.5, min(h, w) / 3))
            yy, xx = np.mgrid[:h, :w]
            m = (yy - cy) ** 2 + (xx - cx) ** 2 + rng.normal(0, 1.5, (h, w)) < r * r
            a[m, :3] = np.array(stain) + rng.normal(0, 6, (m.sum(), 1))
        a[..., 3] = LIT
        shade = {"up": 1.06, "down": 0.6, "side": 0.86, "back": 0.9}.get(face, 1.0)
        a[..., :3] *= shade
        return a
    return paint


def px(a, x, y, w, h, rgb, glow=False):
    """Rectangle en unites de modele."""
    x0, y0, x1, y1 = [int(round(v * S)) for v in (x, y, x + w, y + h)]
    a[y0:y1, x0:x1, :3] = rgb
    a[y0:y1, x0:x1, 3] = GLOW if glow else LIT


def missing(h, w, face):
    a = np.zeros((h, w, 4))
    yy, xx = np.mgrid[:h, :w]
    m = ((yy // 4 + xx // 4) % 2).astype(bool)
    a[..., 3] = LIT
    a[m, :3] = (248, 0, 248)
    a[m, 3] = 90
    for _ in range(max(1, h // 8)):
        y = rng.integers(0, h)
        a[y] = np.roll(a[y], rng.integers(1, w + 1), 0)
    return a


def static(h, w, face):
    a = np.zeros((h, w, 4))
    a[..., :3] = rng.choice([0, 25, 90, 160, 235], (h, w, 1), p=[.35, .25, .2, .12, .08])
    a[..., 3] = np.where(a[..., 0] > 100, 60, LIT)
    return a


def void(holes=0.0, flecks=0.012):
    def paint(h, w, face):
        a = np.zeros((h, w, 4))
        a[..., :3] = np.clip(rng.normal(5, 3, (h, w, 1)), 0, 14)
        a[..., 3] = LIT
        m = rng.random((h, w)) < flecks
        a[m, :3], a[m, 3] = 190, GLOW
        if holes:
            for _ in range(int(h * w * holes / 12) + 1):
                y, x = rng.integers(0, h), rng.integers(0, w)
                a[y:y + rng.integers(1, 5), x:x + rng.integers(1, 6)] = 0
        return a
    return paint


def with_front(base, fn):
    def paint(h, w, face):
        a = base(h, w, face)
        if face == "front":
            fn(a)
        return a
    return paint


# ---------------------------------------------------------------- visages
def face_null(a):
    a[:] = 0
    a[..., 3] = LIT
    px(a, 1, 3.5, 2, 1, (255, 255, 255), True)
    px(a, 5, 3.5, 2, 1, (255, 255, 255), True)


def face_white(a):
    h, w = a.shape[:2]
    for cx in (w * .28, w * .72):
        yy, xx = np.mgrid[:h, :w]
        d = ((xx + .5 - cx) / 2.6) ** 2 + ((yy + .5 - h * .4) / 4) ** 2
        a[..., :3] = np.where((d < 1)[..., None], a[..., :3] * .62, a[..., :3])
    px(a, 3, 7.5, 1, .5, (120, 118, 118))


def face_hero(a):
    px(a, 0, 0, 8, 2, (43, 29, 14)); px(a, 0, 2, 1, 1, (43, 29, 14)); px(a, 7, 2, 1, 1, (43, 29, 14))
    px(a, 1, 4, 2, 1, (255, 255, 255), True); px(a, 5, 4, 2, 1, (255, 255, 255), True)
    px(a, 3, 5, 2, 1, (120, 72, 52)); px(a, 2, 6, 4, 1, (72, 38, 24))


def face_303(a):
    px(a, 0, 0, 8, 8, (4, 4, 5))
    px(a, 1.5, 3.5, 1.5, 1, (255, 12, 12), True); px(a, 5, 3.5, 1.5, 1, (255, 12, 12), True)


def face_copy(a):
    px(a, 0, 0, 8, 2, (45, 30, 16)); px(a, 0, 2, 1, 1, (45, 30, 16)); px(a, 7, 2, 1, 1, (45, 30, 16))
    px(a, .5, 3, 2.5, 2.5, (3, 0, 0)); px(a, 5, 3, 2.5, 2.5, (3, 0, 0))
    px(a, 1.5, 4, .5, .5, (255, 255, 255), True); px(a, 6, 4, .5, .5, (255, 255, 255), True)
    px(a, 1, 5.5, .5, 2, (70, 6, 6)); px(a, 6.5, 5, .5, 2.5, (70, 6, 6))
    px(a, .5, 6, 7, 1.5, (22, 0, 0))
    for i in range(7):
        px(a, .5 + i, 6, .5, .5, (226, 214, 188)); px(a, 1 + i, 7, .5, .5, (226, 214, 188))


def face_404(a):
    px(a, 0, 0, 8, 8, (0, 0, 0))
    glyph = {"4": ["1 1", "1 1", "111", "  1", "  1"], "0": ["111", "1 1", "1 1", "1 1", "111"]}
    x = 1.0
    for ch in "404":
        for r, row in enumerate(glyph[ch]):
            for c, v in enumerate(row):
                if v == "1":
                    px(a, x + c * .5, 1.5 + r, .5, 1, (255, 40, 40), True)
        x += 2.5


def face_crawler(a):
    px(a, 1, 1.5, 1, 1, (235, 235, 215), True); px(a, 6, 1.5, 1, 1, (235, 235, 215), True)
    px(a, .5, 3, 7, 3, (20, 0, 2))
    for i in range(7):
        px(a, .5 + i, 3, .5, 1, (214, 204, 176)); px(a, 1 + i, 5, .5, 1, (214, 204, 176))


def face_sleeper(a):
    h, w = a.shape[:2]
    for x in range(w):
        if x < w * .36 or x > w * .62 or rng.random() < .45:
            a[:, x, :3] = rng.normal(11, 4)
    px(a, 3, 3.5, 1, 1, (240, 240, 240), True)
    px(a, 3, 5.5, 2, 2.5, (8, 0, 0))


def face_listener(a):
    h, w = a.shape[:2]
    c = w // 2
    for y in range(int(h * .12), int(h * .95)):
        half = int(2 + 2 * math.sin(math.pi * y / h) * S)
        a[y, c - half:c + half, :3] = (28, 2, 4)
        if y % 3 == 0:
            a[y, c - half:c - half + 2, :3] = (215, 200, 170)
            a[y, c + half - 2:c + half, :3] = (215, 200, 170)


def face_cow(a):
    px(a, 2.5, 0, 3, 3, (222, 216, 208))
    px(a, 0, 2.5, 2.5, 1.5, (240, 236, 230)); px(a, 5.5, 2.5, 2.5, 1.5, (240, 236, 230))
    px(a, 1, 2.5, 1, 1.5, (12, 4, 2)); px(a, 6, 2.5, 1, 1.5, (12, 4, 2))
    px(a, 1.5, 5, 5, 2.5, (196, 158, 146)); px(a, 1, 6.5, 6, .5, (40, 4, 4))
    for i in range(6):
        px(a, 1 + i, 7, .5, .5, (235, 226, 205))


def face_child(a):
    px(a, 0, 0, 6, 1.5, (32, 24, 20))
    px(a, .5, 2, 2, 2, (0, 0, 0)); px(a, 3.5, 2, 2, 2, (0, 0, 0))
    px(a, 1, 4, .5, 2, (40, 8, 8)); px(a, 4.5, 4, .5, 2, (40, 8, 8))
    px(a, 2, 4.5, 2, 1.5, (0, 0, 0))


def face_giant(a):
    h, w = a.shape[:2]
    yy, xx = np.mgrid[:h, :w]
    d = np.hypot(xx + .5 - w / 2, yy + .5 - h * .45)
    a[d < w * .34, :3] = (6, 4, 4)
    m = d < w * .17
    a[m, :3], a[m, 3] = (255, 226, 150), GLOW


def face_dog(a):
    px(a, 1, 1.5, 1.5, 1, (255, 60, 30), True); px(a, 5.5, 1.5, 1.5, 1, (255, 60, 30), True)


def muzzle(a):
    """Le sourire trop humain du chien."""
    px(a, 0, 1, 6, 3, (14, 0, 0))
    for i in range(6):
        px(a, i, 1, .5, 1.5, (246, 240, 226), True); px(a, i + .5, 2.5, .5, 1.5, (246, 240, 226), True)


def face_rake(a):
    px(a, 1, 2.5, 2, 1.5, (4, 4, 6)); px(a, 5, 2.5, 2, 1.5, (4, 4, 6))
    px(a, 1.5, 3, .5, .5, (170, 210, 255), True); px(a, 6, 3, .5, .5, (170, 210, 255), True)
    px(a, 2, 5.5, 4, 2, (16, 2, 4))
    for i in range(4):
        px(a, 2 + i, 5.5, .5, .5, (190, 184, 170))


def face_422(a):
    px(a, 0, 0, 8, 2, (40, 40, 44)); px(a, 1, 4, 2, 1, (0, 0, 0)); px(a, 5, 4, 2, 1, (0, 0, 0))
    px(a, 0, 5, 8, 1, (20, 230, 220), True); px(a, 2, 6.5, 4, .5, (30, 30, 34))


def bronze(h, w, face):
    """La cloche : bronze verdi, une fêlure, et quelque chose qui regarde par la fêlure."""
    a = skin((104, 82, 40), 10, .3, 5, (52, 92, 78), 3)(h, w, face)
    if face in ("up", "down"):
        a[..., :3] *= .4
        return a
    a[:2, :, :3] = (66, 50, 24); a[-3:, :, :3] = (72, 54, 26)
    if face == "front" and h > 16:
        x = w // 2 + 1
        for y in range(3, h - 1):
            x = int(np.clip(x + rng.integers(-1, 2), w // 2 - 3, w // 2 + 3))
            r = 2 + 2 * (y > h * .25) + 2 * (y > h * .6)
            a[y, x - r:x + r, :3] = (6, 3, 4)
        for dx, dy in ((-3, .45), (2, .38)):
            px(a, (w / 2 + dx) / S, h * dy / S, 1.5, 1.5, (255, 214, 120), True)
    return a


def smile(h, w, face):
    a = np.zeros((h, w, 4))
    yy, xx = np.mgrid[:h, :w]
    nx, ny = (xx + .5) / w * 2 - 1, (yy + .5) / h
    for cx in (-.5, .5):
        e = ((nx - cx) / .2) ** 2 + ((ny - .2) / .13) ** 2
        a[e < 1] = (255, 255, 255, GLOW)
        a[((nx - cx) / .06) ** 2 + ((ny - .2) / .05) ** 2 < 1] = (0, 0, 0, LIT)
    top, bot = .48 + .1 * (1 - nx ** 2), .62 + .34 * (1 - nx ** 2)
    m = (ny > top) & (ny < bot) & (abs(nx) < .96)
    a[m] = (10, 0, 0, LIT)
    teeth = m & ((xx % 5) < 4) & (abs(ny - (top + bot) / 2) > .02)
    a[teeth] = (244, 240, 222, GLOW)
    return a


# ---------------------------------------------------------------- modeles
def cube(o, s, p, inflate=0):
    return dict(o=o, s=s, p=p, inflate=inflate)


def bone(name, pivot, cubes, parent=None, rot=None):
    return dict(name=name, pivot=pivot, cubes=cubes, parent=parent, rot=rot)


def biped(head, body, arm, leg, arm2=None, extra_head=(), extra_body=()):
    return [
        bone("root", [0, 0, 0], []),
        bone("body", [0, 24, 0], [cube([-4, 12, -2], [8, 12, 4], body), *extra_body], "root"),
        bone("head", [0, 24, 0], [cube([-4, 24, -4], [8, 8, 8], head), *extra_head], "body"),
        bone("arm_r", [-5, 22, 0], [cube([-8, 12, -2], [4, 12, 4], arm)], "body"),
        bone("arm_l", [5, 22, 0], [cube([4, 12, -2], [4, 12, 4], arm2 or arm)], "body"),
        bone("leg_r", [-2, 12, 0], [cube([-4, 0, -2], [4, 12, 4], leg)], "root"),
        bone("leg_l", [2, 12, 0], [cube([0, 0, -2], [4, 12, 4], leg)], "root"),
    ]


def lueur(p, a):
    """Alpha < 255 = lumineux dans le noir (materiau emissif)."""
    def paint(h, w, face):
        x = p(h, w, face)
        x[..., 3] = np.minimum(x[..., 3], a)
        return x
    return paint


WHITE = lueur(skin((232, 232, 230), 4, .12, streaks=1), 150)
PALE = skin((150, 142, 132), 9, .25, 2, (74, 40, 38), 2)
FLESH = skin((178, 126, 98), 6, .1)
SHIRT, PANTS = skin((0, 150, 150), 7, .15), skin((56, 48, 140), 7, .2)
HOOD, JEAN = lueur(skin((214, 214, 212), 6, .2, 2, (70, 8, 8)), 200), skin((24, 24, 30), 5)
GOWN = skin((176, 172, 160), 8, .45, 3, (58, 22, 18), 3)
HAIR = skin((12, 10, 11), 4, 0, streaks=2)
ROT = skin((92, 78, 66), 11, .25, 3, (44, 16, 14), 3)
BARK = skin((38, 33, 31), 8, .1, 0, streaks=2)
COW, COWLEG = skin((74, 50, 36), 6, .1, 3, (212, 206, 198)), skin((66, 44, 32), 6, .35)
WOOL = skin((84, 34, 38), 8, .2, 1, (20, 6, 8))
SHORTS = skin((40, 44, 58), 6, .2)
FUR = skin((44, 30, 26), 9, .2, 2, (84, 12, 8), 2)
RAKE = skin((168, 160, 156), 8, .3, 3, (90, 60, 62), 3)
CLAW = skin((30, 26, 24), 5, -.3)
BEAM = skin((70, 56, 44), 9, .15, 2, (34, 26, 22), 6)
SLATE = skin((50, 54, 64), 9, .1, 3, (34, 48, 40), 3)
IRON = skin((44, 42, 44), 8, .1, 2, (84, 46, 26))


def sleeved(sleeve, hand, cut=.35):
    def paint(h, w, face):
        a, b = sleeve(h, w, face), hand(h, w, face)
        if face not in ("up", "down"):
            a[int(h * cut):] = b[int(h * cut):]
        return b if face == "down" else a
    return paint


V, VH = void(), void(.10, .02)
MODELS = {
    "null": dict(bones=biped(with_front(V, face_null), VH, VH, VH), size=(.6, 1.9), eye=1.62),
    "herobrine": dict(bones=biped(with_front(skin((150, 98, 72), 5), face_hero), SHIRT, sleeved(SHIRT, FLESH), PANTS,
                                  extra_head=[cube([-4, 24, -4], [8, 8, 8], lambda h, w, f: _hair(h, w, f), .02)]),
                      size=(.6, 1.9), eye=1.62),
    "copie": dict(bones=biped(with_front(skin((190, 140, 116), 6), face_copy), SHIRT, sleeved(SHIRT, FLESH), PANTS,
                              extra_head=[cube([-4, 24, -4], [8, 8, 8], lambda h, w, f: _hair(h, w, f), .02)]),
                  size=(.6, 1.9), eye=1.62),
    "entite_303": dict(bones=biped(with_front(skin((4, 4, 5), 1), face_303), HOOD, sleeved(HOOD, V, .85), JEAN,
                                   extra_head=[cube([-4, 24, -4], [8, 8, 8], lambda h, w, f: _hood(h, w, f), .6)]),
                       size=(.6, 1.9), eye=1.62),
    "erreur_404": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 24, 0], [cube([-4, 18, -2], [8, 6, 4], missing), cube([-2, 12, -3], [8, 6, 4], static),
                                  cube([7, 20, 2], [3, 3, 3], missing), cube([-10, 27, -1], [2, 2, 2], static)], "root"),
        bone("head", [0, 25, 0], [cube([-3, 25, -5], [8, 8, 8], with_front(missing, face_404)),
                                  cube([-6, 30, 0], [3, 4, 4], static)], "body", [0, 0, 11]),
        bone("arm_r", [-5, 22, 0], [cube([-8, 17, -2], [4, 6, 4], static), cube([-10, 8, -3], [4, 7, 4], missing)], "body"),
        bone("arm_l", [6, 22, 0], [cube([5, 6, -2], [4, 17, 4], missing)], "body"),
        bone("leg_r", [-2, 12, 0], [cube([-4, 0, -2], [4, 11, 4], missing)], "root"),
        bone("leg_l", [2, 12, 0], [cube([1, 4, -1], [4, 8, 4], static), cube([0, 0, -3], [4, 3, 4], missing)], "root"),
    ], size=(.7, 2.0), eye=1.7),
    "homme_blanc": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 26, 0], [cube([-4, 26, -2], [8, 17, 4], WHITE)], "root"),
        bone("head", [0, 45, 0], [cube([-1, 43, -1], [2, 3, 2], WHITE), cube([-3, 46, -3], [7, 11, 7], with_front(WHITE, face_white))], "body"),
        bone("arm_r", [-5, 42, 0], [cube([-6, 13, -1], [2, 30, 2], WHITE)], "body"),
        bone("arm_l", [5, 42, 0], [cube([4, 13, -1], [2, 30, 2], WHITE)], "body"),
        bone("leg_r", [-2, 26, 0], [cube([-4, 0, -1], [3, 26, 3], WHITE)], "root"),
        bone("leg_l", [2, 26, 0], [cube([1, 0, -1], [3, 26, 3], WHITE)], "root"),
    ], size=(.7, 3.4), eye=3.1),
    "rampant": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 11, 0], [cube([-4, 9, -8], [8, 5, 16], PALE), cube([-1, 14, -7], [2, 1, 14], ROT)], "root"),
        bone("head", [0, 12, -8], [cube([-4, 9, -15], [8, 6, 7], with_front(PALE, face_crawler))], "body"),
        bone("arm_r", [-4, 12, -6], [cube([-6, 0, -8], [2, 14, 2], PALE), cube([-7, 0, -11], [4, 1, 4], ROT)], "body"),
        bone("arm_l", [4, 12, -6], [cube([4, 0, -8], [2, 14, 2], PALE), cube([3, 0, -11], [4, 1, 4], ROT)], "body"),
        bone("leg_r", [-4, 12, 7], [cube([-6, 0, 6], [2, 14, 2], PALE)], "body"),
        bone("leg_l", [4, 12, 7], [cube([4, 0, 6], [2, 14, 2], PALE)], "body"),
    ], size=(.9, .95), eye=.75),
    "sourire": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("head", [0, 20, 0], [cube([-13, 10, 0], [26, 18, 0], smile)], "root"),
    ], size=(.8, 1.8), eye=1.3),
    "dormeur": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 28, 0], [cube([-4, 16, -2], [8, 13, 4], GOWN), cube([-5, 2, -3], [10, 14, 6], GOWN)], "root"),
        bone("head", [0, 29, 0], [cube([-4, 29, -4], [8, 8, 8], with_front(PALE, face_sleeper)),
                                  cube([-4, 18, 3], [8, 19, 2], HAIR), cube([-5, 24, -4], [1, 13, 8], HAIR), cube([4, 24, -4], [1, 13, 8], HAIR),
                                  cube([-4, 37, -4], [8, 1, 9], HAIR)], "body", [14, 0, 8]),
        bone("arm_r", [-5, 27, 0], [cube([-7, 8, -1], [3, 20, 3], sleeved(GOWN, PALE, .5))], "body"),
        bone("arm_l", [5, 27, 0], [cube([4, 8, -1], [3, 20, 3], sleeved(GOWN, PALE, .5))], "body"),
        bone("leg_r", [-2, 4, 0], [cube([-3, 0, -1], [2, 3, 3], PALE)], "root"),
        bone("leg_l", [2, 4, 0], [cube([1, 0, -1], [2, 3, 3], PALE)], "root"),
    ], size=(.6, 2.2), eye=1.9),
    "ecouteur": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 16, 0], [cube([-5, 16, -3], [10, 16, 6], ROT), cube([-3, 17, -4], [6, 9, 1], skin((60, 24, 22), 9, 0, 2))], "root", [16, 0, 0]),
        bone("head", [0, 32, -1], [cube([-4, 32, -5], [8, 10, 8], with_front(ROT, face_listener)),
                                   cube([-11, 33, -1], [7, 10, 1], PALE), cube([4, 33, -1], [7, 10, 1], PALE)], "body"),
        bone("arm_r", [-6, 30, 0], [cube([-8, 4, -1], [3, 27, 3], ROT), cube([-9, 0, -2], [5, 4, 5], PALE)], "body"),
        bone("arm_l", [6, 30, 0], [cube([5, 4, -1], [3, 27, 3], ROT), cube([4, 0, -2], [5, 4, 5], PALE)], "body"),
        bone("leg_r", [-3, 16, 0], [cube([-5, 0, -2], [4, 16, 4], ROT)], "root"),
        bone("leg_l", [3, 16, 0], [cube([1, 0, -2], [4, 16, 4], ROT)], "root"),
    ], size=(.8, 2.6), eye=2.3),
    "vache_creuse": dict(bones=[
        bone("root", [0, 12, 8], []),
        bone("body", [0, 17, 0], [cube([-6, 11, -9], [12, 11, 18], COW)], "root"),
        bone("head", [0, 20, -8], [cube([-4, 16, -14], [8, 8, 6], with_front(COW, face_cow)),
                                   cube([-5, 22, -12], [1, 3, 1], skin((190, 184, 170), 6)), cube([4, 22, -12], [1, 3, 1], skin((190, 184, 170), 6))], "body"),
        bone("arm_r", [-4, 12, -6], [cube([-6, 0, -8], [4, 12, 4], COWLEG)], "root"),
        bone("arm_l", [4, 12, -6], [cube([2, 0, -8], [4, 12, 4], COWLEG)], "root"),
        bone("leg_r", [-4, 12, 7], [cube([-6, 0, 5], [4, 12, 4], COWLEG)], "root"),
        bone("leg_l", [4, 12, 7], [cube([2, 0, 5], [4, 12, 4], COWLEG)], "root"),
    ], size=(.9, 1.4), eye=1.25),
    "enfant": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 15, 0], [cube([-3, 7, -1], [6, 8, 3], WOOL)], "root"),
        bone("head", [0, 15, 0], [cube([-3, 15, -3], [6, 6, 6], with_front(PALE, face_child)), cube([-3, 21, -3], [6, 1, 6], HAIR),
                                  cube([-3, 16, 3], [6, 5, 1], HAIR)], "body"),
        bone("arm_r", [-4, 14, 0], [cube([-5, 6, -1], [2, 9, 2], sleeved(WOOL, PALE, .6))], "body"),
        bone("arm_l", [4, 14, 0], [cube([3, 6, -1], [2, 9, 2], sleeved(WOOL, PALE, .6))], "body"),
        bone("leg_r", [-2, 7, 0], [cube([-3, 0, -1], [3, 7, 3], sleeved(SHORTS, PALE, .5))], "root"),
        bone("leg_l", [2, 7, 0], [cube([0, 0, -1], [3, 7, 3], sleeved(SHORTS, PALE, .5))], "root"),
    ], size=(.5, 1.3), eye=1.1),
    "smile_dog": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 13, 0], [cube([-4, 10, -8], [8, 8, 9], FUR), cube([-3, 10, 1], [6, 6, 9], FUR)], "root"),
        bone("head", [0, 17, -7], [cube([-4, 15, -13], [8, 7, 6], with_front(FUR, face_dog)), cube([-3, 15, -18], [6, 4, 5], with_front(FUR, muzzle)),
                                   cube([-4, 22, -9], [2, 4, 1], FUR), cube([2, 22, -9], [2, 4, 1], FUR)], "body"),
        bone("arm_r", [-3, 11, -6], [cube([-4, 0, -7], [2, 11, 2], FUR)], "root"),
        bone("arm_l", [3, 11, -6], [cube([2, 0, -7], [2, 11, 2], FUR)], "root"),
        bone("leg_r", [-2, 11, 8], [cube([-3, 0, 7], [2, 11, 2], FUR)], "root"),
        bone("leg_l", [2, 11, 8], [cube([1, 0, 7], [2, 11, 2], FUR)], "root"),
    ], size=(.8, 1.3), eye=1.1),
    "rake": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 13, 2], [cube([-4, 13, -1], [8, 15, 4], RAKE), cube([-1, 14, 3], [2, 13, 1], ROT)], "root", [42, 0, 0]),
        bone("head", [0, 28, 0], [cube([-4, 27, -5], [8, 9, 7], with_front(RAKE, face_rake))], "body", [-42, 0, 0]),
        bone("arm_r", [-4, 26, 0], [cube([-6, 6, 0], [2, 21, 2], RAKE), *[cube([-7 + i, -1, 0], [1, 7, 1], CLAW) for i in (0, 2, 4)]], "body", [-42, 0, 0]),
        bone("arm_l", [4, 26, 0], [cube([4, 6, 0], [2, 21, 2], RAKE), *[cube([2 + i, -1, 0], [1, 7, 1], CLAW) for i in (0, 2, 4)]], "body", [-42, 0, 0]),
        bone("leg_r", [-2, 14, 2], [cube([-4, 0, 1], [3, 14, 3], RAKE)], "root"),
        bone("leg_l", [2, 14, 2], [cube([1, 0, 1], [3, 14, 3], RAKE)], "root"),
    ], size=(.8, 1.9), eye=1.6),
    "entite_422": dict(bones=biped(with_front(skin((122, 122, 126), 5), face_422), skin((70, 74, 78), 8, .1, 0, streaks=4), sleeved(skin((70, 74, 78), 8), skin((122, 122, 126), 5)),
                                   skin((38, 38, 42), 6, .2), arm2=static), size=(.6, 1.9), eye=1.62),
    # le Glas : un clocher qui marche. Quatre poutres, un toit d'ardoise, une cloche fêlée, et un bras en guise de battant
    "glas": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 60, 0], [cube([-13, 58, -13], [26, 4, 26], BEAM), *[cube([x, 62, z], [3, 32, 3], BEAM) for x in (-12, 9) for z in (-12, 9)],
                                  cube([-14, 94, -14], [28, 3, 28], BEAM), cube([-11, 97, -11], [22, 5, 22], SLATE), cube([-7, 102, -7], [14, 5, 14], SLATE),
                                  cube([-3, 107, -3], [6, 6, 6], SLATE), cube([-.5, 113, -.5], [1, 8, 1], IRON)], "root"),
        bone("head", [0, 94, 0], [cube([-1, 91, -1], [2, 4, 2], IRON), cube([-5, 87, -5], [10, 4, 10], bronze), cube([-7, 71, -7], [14, 16, 14], bronze), cube([-9, 66, -9], [18, 5, 18], bronze)], "body"),
        bone("jaw", [0, 84, 0], [cube([-2, 38, -1.5], [3, 30, 3], PALE), cube([-3.5, 30, -1.5], [6, 8, 3], PALE), *[cube([-3.5 + i * 1.75, 21 + i % 2, -.5], [1, 9 - i % 2, 1], CLAW) for i in range(4)]], "head"),
        bone("arm_r", [-10, 58, -10], [cube([-13, 0, -13], [5, 58, 5], BEAM), cube([-14, 0, -14], [7, 3, 7], IRON)], "root"),
        bone("arm_l", [10, 58, -10], [cube([8, 0, -13], [5, 58, 5], BEAM), cube([7, 0, -14], [7, 3, 7], IRON)], "root"),
        bone("leg_r", [-10, 58, 10], [cube([-13, 0, 8], [5, 58, 5], BEAM), cube([-14, 0, 7], [7, 3, 7], IRON)], "root"),
        bone("leg_l", [10, 58, 10], [cube([8, 0, 8], [5, 58, 5], BEAM), cube([7, 0, 7], [7, 3, 7], IRON)], "root"),
    ], size=(1.4, 6.8), eye=5.2),
    "geant": dict(bones=[
        bone("root", [0, 0, 0], []),
        bone("body", [0, 90, 0], [cube([-9, 90, -5], [18, 46, 10], BARK), cube([-4, 136, -3], [8, 10, 6], BARK)], "root", [9, 0, 0]),
        bone("head", [0, 146, 0], [cube([-8, 144, -9], [16, 18, 16], with_front(BARK, face_giant))], "body"),
        bone("arm_r", [-11, 134, 0], [cube([-15, 40, -2], [5, 96, 5], BARK), cube([-17, 28, -4], [8, 12, 8], BARK)], "body"),
        bone("arm_l", [11, 134, 0], [cube([10, 40, -2], [5, 96, 5], BARK), cube([9, 28, -4], [8, 12, 8], BARK)], "body"),
        bone("leg_r", [-5, 90, 0], [cube([-9, 0, -3], [6, 90, 6], BARK)], "root"),
        bone("leg_l", [5, 90, 0], [cube([3, 0, -3], [6, 90, 6], BARK)], "root"),
    ], size=(1.6, 10), eye=9.4),
}


def _hair(h, w, face):
    a = np.zeros((h, w, 4))
    depth = {"up": h, "back": int(h * .55), "side": int(h * .4)}.get(face, 0)
    a[:depth, :, :3] = rng.normal(0, 4, (depth, w, 1)) + np.array((43, 29, 14))
    a[:depth, :, 3] = LIT
    return a


def _hood(h, w, face):
    a = HOOD(h, w, face)
    if face == "front":
        a[int(h * .2):int(h * .94), int(w * .14):int(w * .86)] = 0
    if face == "down":
        a[:] = 0
    return a


def pack(bones):
    """Place les UV de chaque cube par etageres puis peint l'atlas."""
    cubes = [c for b in bones for c in b["cubes"]]
    order = sorted(cubes, key=lambda c: -(c["s"][1] + c["s"][2]))
    for width in (64, 128, 256):
        x = y = shelf = 0
        ok = True
        for c in order:
            w, h, d = c["s"]
            cw, ch = 2 * (w + d), h + d
            if cw > width:
                ok = False
                break
            if x + cw > width:
                x, y, shelf = 0, y + shelf, 0
            c["uv"] = [x, y]
            x, shelf = x + cw, max(shelf, ch)
        height = 1
        while height < y + shelf:
            height *= 2
        if ok and height <= width * 2:
            break
    atlas = np.zeros((height * S, width * S, 4), float)
    for c in cubes:
        (u, v), (w, h, d) = c["uv"], c["s"]
        faces = [("up", u + d, v, w, d), ("down", u + d + w, v, w, d), ("side", u, v + d, d, h),
                 ("front", u + d, v + d, w, h), ("side", u + d + w, v + d, d, h), ("back", u + 2 * d + w, v + d, w, h)]
        for face, fx, fy, fw, fh in faces:
            if fw and fh:
                atlas[fy * S:(fy + fh) * S, fx * S:(fx + fw) * S] = c["p"](fh * S, fw * S, face)
    return width, height, np.clip(atlas, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- animations
WALK = "math.cos(query.modified_distance_moved * {f}) * {a} * math.min(query.modified_move_speed, 1.0)"
ACTIVE = f"query.property('{NS}:actif')"


def swing(f, a):
    p, m = WALK.format(f=f, a=a), WALK.format(f=f, a=-a)
    return {"leg_r": {"rotation": [p, 0, 0]}, "leg_l": {"rotation": [m, 0, 0]},
            "arm_r": {"rotation": [m, 0, 0]}, "arm_l": {"rotation": [p, 0, 0]}}


ANIMS = {
    "regard": {"head": {"rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]}},
    "marche": swing(38, 42),
    "marche_lente": swing(12, 30),
    "glas": {"head": {"rotation": ["math.sin(query.life_time * 60) * 4", 0, "math.sin(query.life_time * 90) * 13"]}, "jaw": {"rotation": [0, 0, "math.sin(query.life_time * 90 - 40) * -11"]}},
    "souffle": {"body": {"rotation": ["math.sin(query.life_time * 80) * 1.6", 0, 0]},
                "arm_r": {"rotation": [0, 0, "2 + math.sin(query.life_time * 70) * 2"]},
                "arm_l": {"rotation": [0, 0, "-2 - math.sin(query.life_time * 70) * 2"]}},
    "bras_tendus": {"arm_r": {"rotation": ["-85 + math.sin(query.life_time * 500) * 6", 0, 0]},
                    "arm_l": {"rotation": ["-85 - math.sin(query.life_time * 460) * 6", 0, 0]}},
    "spasme": {"head": {"rotation": ["math.random(-4, 4)", "math.random(-4, 4)", "math.sin(query.life_time * 40) > 0.85 ? math.random(-38, 38) : 0"]}},
    "glitch": {"root": {"position": ["math.random(0, 1) > 0.9 ? math.random(-7, 7) : 0", "math.random(0, 1) > 0.94 ? math.random(-3, 5) : 0", 0]},
               "head": {"position": ["math.random(-0.6, 0.6)", "math.random(-0.6, 0.6)", 0]},
               "arm_r": {"rotation": ["math.random(-25, 25)", 0, "math.random(-10, 25)"]},
               "arm_l": {"rotation": ["math.random(-25, 25)", 0, "math.random(-25, 10)"]}},
    "rampe": {"arm_r": {"rotation": [WALK.format(f=70, a=48), 0, 16]}, "arm_l": {"rotation": [WALK.format(f=70, a=-48), 0, -16]},
              "leg_r": {"rotation": [WALK.format(f=70, a=-48), 0, 16]}, "leg_l": {"rotation": [WALK.format(f=70, a=48), 0, -16]},
              "body": {"rotation": [0, 0, WALK.format(f=70, a=7)]}},
    "flotte": {"root": {"position": ["math.sin(query.life_time * 40) * 1.5", "math.cos(query.life_time * 55) * 1.5", 0],
                        "scale": f"{ACTIVE} ? 1.7 : 1.0"}},
    "debout": {"root": {"rotation": [f"{ACTIVE} ? -82 : 0", 0, 0]},
               "head": {"rotation": [f"{ACTIVE} ? 78 : 0", 0, f"{ACTIVE} ? math.random(-6, 6) : 0"]},
               "arm_r": {"rotation": [f"{ACTIVE} ? 20 + math.sin(query.life_time * 600) * 30 : 0", 0, 0]},
               "arm_l": {"rotation": [f"{ACTIVE} ? 20 - math.sin(query.life_time * 600) * 30 : 0", 0, 0]},
               "leg_r": {"rotation": [f"{ACTIVE} ? 82 : 0", 0, 0]}, "leg_l": {"rotation": [f"{ACTIVE} ? 82 : 0", 0, 0]}},
    "souffle_chien": {"body": {"position": [0, "math.sin(query.life_time * 420) * 0.25", 0]}},
    "lacere": {"arm_r": {"rotation": ["-60 + math.sin(query.life_time * 620) * 45", 0, 0]}, "arm_l": {"rotation": ["-60 - math.sin(query.life_time * 620) * 45", 0, 0]}},
    "pleure": {"arm_r": {"rotation": [f"{ACTIVE} ? 0 : -138", f"{ACTIVE} ? 0 : -24", 0]},
               "arm_l": {"rotation": [f"{ACTIVE} ? 0 : -138", f"{ACTIVE} ? 0 : 24", 0]},
               "head": {"rotation": [f"{ACTIVE} ? 0 : 22 + math.sin(query.life_time * 420) * 3", 0, f"{ACTIVE} ? 35 : 0"]},
               "body": {"rotation": [f"{ACTIVE} ? 0 : 8 + math.sin(query.life_time * 420) * 2", 0, 0]}},
}

HUNT_ARMS = {"bras_tendus": ACTIVE}
# nom : (affichage, vie, degats, vitesse, animations, sons, oeuf, description)
MOBS = {
    "null": ("Null", 160, 9, .32, ["regard", "marche", "souffle", HUNT_ARMS], ("respiration", "cri_grave", "statique"), ("#000000", "#ffffff")),
    "homme_blanc": ("L'Homme blanc", 200, 10, .42, ["souffle"], ("murmures", "cri_aigu", "coup_sourd"), ("#ffffff", "#d0d0d0")),
    "erreur_404": ("Error 404", 60, 5, .34, ["regard", "marche", "glitch"], ("glitch", "glitch", "statique"), ("#f800f8", "#000000")),
    "herobrine": ("Herobrine", 120, 7, .30, ["regard", "marche", "souffle"], ("murmures", "cri_grave", "coup_sourd"), ("#00a0a0", "#ffffff")),
    "entite_303": ("Entity 303", 60, 6, .36, ["regard", "marche", "souffle", HUNT_ARMS], ("statique", "glitch", "coup_sourd"), ("#d6d6d4", "#ff0c0c")),
    "rampant": ("Le Rampant", 40, 5, .40, ["regard", "rampe"], ("cliquetis", "cri_aigu", "cliquetis"), ("#968e84", "#5c4e42")),
    "copie": ("La Copie", 40, 6, .33, ["regard", "marche", "spasme", HUNT_ARMS], ("respiration", "cri_aigu", "coup_sourd"), ("#009696", "#be8c74")),
    "sourire": ("Le Sourire", 30, 6, .2, ["flotte"], ("rire", "cri_aigu", "rire"), ("#050505", "#f4f0de")),
    "dormeur": ("La Dormeuse", 60, 6, .24, ["marche", "souffle", "spasme", HUNT_ARMS], ("respiration", "cri_aigu", "murmures"), ("#b0ac94", "#0c0a0b")),
    "ecouteur": ("L'Écouteur", 90, 9, .37, ["marche", "souffle", HUNT_ARMS], ("cliquetis", "cri_grave", "coup_sourd"), ("#5c4e42", "#1c0204")),
    "vache_creuse": ("La Vache creuse", 50, 7, .35, ["regard", {"marche": f"!{ACTIVE}"}, "debout"], ("respiration", "cri_grave", "cri_grave"), ("#4a3224", "#d4cec6")),
    "enfant": ("L'Enfant", 30, 5, .30, ["marche", "pleure"], ("pleurs", "cri_aigu", "pleurs"), ("#542226", "#968e84")),
    "smile_dog": ("Smile Dog", 45, 6, .42, ["regard", "marche", "souffle_chien"], ("chien", "cri_aigu", "chien"), ("#2c1e1a", "#f6f0e2")),
    "rake": ("Le Rake", 60, 7, .44, ["regard", "marche", {"lacere": ACTIVE}], ("os", "cri_aigu", "os"), ("#a8a09c", "#1e1a18")),
    "entite_422": ("Entity 422", 50, 5, .30, ["regard", "marche", "souffle", {"spasme": ACTIVE}], ("statique", "glitch", "glitch"), ("#464a4e", "#14e6dc")),
    "glas": ("Le Glas", 300, 12, .36, ["marche_lente", "glas"], ("grincement", "glas", "impact"), ("#4a3c30", "#c8a040")),
    "geant": ("Le Colosse", 500, 14, .30, ["marche_lente", "souffle"], ("corne", "corne", "impact"), ("#262120", "#ffe296")),
}


ACCROUPI = {"root": {"position": [0, -2, 0]}, "body": {"rotation": [28, 0, 0]}, "head": {"rotation": [-28, 0, 0]},
            "rightArm": {"rotation": [-6, 0, 0]}, "leftArm": {"rotation": [-6, 0, 0]},
            "rightLeg": {"position": [0, 2, 5]}, "leftLeg": {"position": [0, 2, 5]}}
COUP = {"animation_length": .3, "bones": {"rightArm": {"rotation": {"0.0": [0, 0, 0], "0.1": [-75, -18, 0], "0.2": [-40, -10, 0], "0.3": [0, 0, 0]}}}}


# ---------------------------------------------------------------- la Copie bouge et s'equipe comme un joueur
VANILLE = {"arm_r": "rightArm", "arm_l": "leftArm", "leg_r": "rightLeg", "leg_l": "leftLeg"}


def build_copie():
    f = RP / f"entity/{NS}/copie.entity.json"
    d = json.loads(f.read_text(encoding="utf-8"))
    c = d["minecraft:client_entity"]["description"]
    c["enable_attachables"] = True
    c["animations"].update({k: f"animation.{NS}.{k}_joueur" for k in ("marche", "bras_tendus", "accroupi")})
    c["scripts"]["animate"].append({"accroupi": f"query.property('{NS}:accroupi')"})
    dump(f, d)


def build_entity(name):
    label, hp, dmg, speed, anims, (amb, death, hurt), egg = MOBS[name]
    m = MODELS[name]
    w, h, atlas = pack(m["bones"])
    tex = RP / f"textures/entity/{NS}/{name}.png"
    tex.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(atlas).save(tex)

    bones = []
    for b in m["bones"]:
        j = {"name": b["name"], "pivot": b["pivot"]}
        if b["parent"]:
            j["parent"] = b["parent"]
        if b["rot"]:
            j["rotation"] = b["rot"]
        if b["cubes"]:
            j["cubes"] = [{"origin": c["o"], "size": c["s"], "uv": c["uv"], **({"inflate": c["inflate"]} if c["inflate"] else {})} for c in b["cubes"]]
        bones.append(j)
    if name == "copie":
        # os aux noms du jeu : l'armure et l'objet du joueur copie s'y accrochent
        for j in bones:
            j["name"] = VANILLE.get(j["name"], j["name"])
        bones.append({"name": "rightItem", "pivot": [-6, 15, 1], "parent": "rightArm"})
    vis = max(4, m["size"][1] * 2)
    dump(RP / f"models/entity/{NS}/{name}.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.{NS}.{name}", "texture_width": w, "texture_height": h,
                        "visible_bounds_width": vis, "visible_bounds_height": vis * 1.3, "visible_bounds_offset": [0, m["size"][1] / 2, 0]},
        "bones": bones}]})

    names = [k for a in anims for k in ([a] if isinstance(a, str) else a)]
    dump(RP / f"entity/{NS}/{name}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": f"{NS}:{name}", "materials": {"default": "entity_emissive_alpha"},
        "textures": {"default": f"textures/entity/{NS}/{name}"}, "geometry": {"default": f"geometry.{NS}.{name}"},
        "animations": {k: f"animation.{NS}.{k}" for k in names}, "scripts": {"animate": anims},
        "render_controllers": [{f"controller.render.{NS}": f"!query.property('{NS}:fantome')"}], "spawn_egg": {"base_color": egg[0], "overlay_color": egg[1]}}}})

    floats = name == "sourire"
    # un joueur cache dans une armoire n'existe plus pour l'IA du jeu, qui sinon le vise a travers les murs
    proie = {"all_of": [{"test": "is_family", "subject": "other", "value": "player"}, {"test": "has_tag", "subject": "other", "operator": "!=", "value": "m0_cache"}]}
    hunt = {
        "minecraft:movement": {"value": speed},
        "minecraft:behavior.nearest_attackable_target": {"priority": 1, "must_see": False, "reselect_targets": True, "within_radius": 48,
            "entity_types": [{"filters": proie, "max_dist": 48}]},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.0, "track_target": True},
        "minecraft:attack": {"damage": dmg},
        "minecraft:follow_range": {"value": 64, "max": 64},
    }
    still = {"minecraft:movement": {"value": 0.0}, "minecraft:behavior.look_at_player": {"priority": 1, "look_distance": 64, "probability": 1.0}}
    wander = {"minecraft:movement": {"value": speed * .55},
              "minecraft:behavior.random_stroll": {"priority": 3, "speed_multiplier": 1.0, "interval": 20, "xz_dist": 16},
              "minecraft:behavior.random_look_around": {"priority": 4}}
    flee = {"minecraft:movement": {"value": speed}, "minecraft:behavior.avoid_mob_type": {"priority": 1, "entity_types": [{
        "filters": proie, "max_dist": 40, "walk_speed_multiplier": 1.2, "sprint_speed_multiplier": 1.3}]}}
    groups = {f"{NS}:chasse": hunt, f"{NS}:fige": still, f"{NS}:erre": wander, f"{NS}:fuite": flee}
    if name == "copie":
        groups[f"{NS}:imite"] = {"minecraft:movement": {"value": 0.0}}
    events = {k: {"remove": {"component_groups": [g for g in groups if g != k]}, "add": {"component_groups": [k]}} for k in groups}
    events["minecraft:entity_spawned"] = {"add": {"component_groups": [f"{NS}:fige"]}}

    comps = {
        "minecraft:type_family": {"family": [NS, name, "monster", "mob"]},
        "minecraft:health": {"value": hp, "max": hp},
        "minecraft:collision_box": {"width": m["size"][0], "height": m["size"][1]},
        "minecraft:physics": {"has_gravity": not floats, "has_collision": not floats},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:knockback_resistance": {"value": .8},
        "minecraft:jump.static": {},
        "minecraft:movement.basic": {},
        "minecraft:navigation.walk": {"can_path_over_water": True, "avoid_damage_blocks": True, "can_open_doors": True, "can_pass_doors": True},
        "minecraft:can_climb": {},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True, "breathes_air": True},
        "minecraft:fire_immune": True,
        "minecraft:nameable": {"always_show": False, "allow_name_tag_renaming": False},
        "minecraft:persistent": {},
        "minecraft:conditional_bandwidth_optimization": {},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"}]},
        "minecraft:experience_reward": {"on_death": "query.last_hit_by_player ? 12 : 0"},
        "minecraft:behavior.float": {"priority": 0},
    }
    props = {f"{NS}:{k}": {"type": "bool", "default": False, "client_sync": True} for k in ("actif", "fantome", *(["accroupi"] if name == "copie" else []))}
    if name == "copie":
        comps["minecraft:nameable"] = {"always_show": True, "allow_name_tag_renaming": False}
        # ce qu'elle porte est une copie : rien ne tombe a sa mort
        comps["minecraft:equipment"] = {"table": f"loot_tables/{NS}/vide.json", "slot_drop_chance": [
            {"slot": s, "drop_chance": 0.0} for s in ("slot.armor.head", "slot.armor.chest", "slot.armor.legs", "slot.armor.feet", "slot.weapon.mainhand")]}
        dump(BP / f"loot_tables/{NS}/vide.json", {"pools": []})
    if name in ("copie", "ecouteur", "rampant", "homme_blanc", "null", "rake", "entite_422"):
        comps["minecraft:annotation.open_door"] = {}
    dump(BP / f"entities/{name}.json", {"format_version": "1.21.60", "minecraft:entity": {
        "description": {"identifier": f"{NS}:{name}", "is_spawnable": True, "is_summonable": True,
                        "properties": props},
        "component_groups": groups, "components": comps, "events": events}})
    return atlas, w, h, dict(ambient=amb, death=death, hurt=hurt)


# ---------------------------------------------------------------- apercu
def rot_m(r):
    rx, ry, rz = [math.radians(v) for v in r]
    X = np.array([[1, 0, 0], [0, math.cos(rx), -math.sin(rx)], [0, math.sin(rx), math.cos(rx)]])
    Y = np.array([[math.cos(ry), 0, math.sin(ry)], [0, 1, 0], [-math.sin(ry), 0, math.cos(ry)]])
    Z = np.array([[math.cos(rz), -math.sin(rz), 0], [math.sin(rz), math.cos(rz), 0], [0, 0, 1]])
    return Z @ Y @ X


def render(name, atlas, size=360, pose=None):
    bones = {b["name"]: b for b in MODELS[name]["bones"]}
    pts, cols = [], []

    def world(p, b):
        while b:
            r = [a + c for a, c in zip(b["rot"] or [0, 0, 0], (pose or {}).get(b["name"], [0, 0, 0]))]
            if any(r):
                pv = np.array(b["pivot"], float)
                p = (p - pv) @ rot_m([-r[0], -r[1], r[2]]).T + pv
            b = bones.get(b["parent"])
        return p
    K = 3
    for b in bones.values():
        for c in b["cubes"]:
            (u, v), (w, h, d) = c["uv"], c["s"]
            i = c["inflate"]
            x0, y0, z0 = [o - i for o in c["o"]]
            W, H, D = w + 2 * i, h + 2 * i, d + 2 * i
            for kind, fx, fy, fw, fh in [("n", u + d, v + d, w, h), ("e", u, v + d, d, h), ("w", u + d + w, v + d, d, h), ("t", u + d, v, w, d)]:
                if not fw or not fh:
                    continue
                n, mm = fw * S * K, fh * S * K
                a, bb = np.meshgrid((np.arange(n) + .5) / n, (np.arange(mm) + .5) / mm)
                tex = atlas[(fy * S + (bb * fh * S).astype(int)), (fx * S + (a * fw * S).astype(int))].reshape(-1, 4)
                a, bb = a.ravel(), bb.ravel()
                one = np.ones_like(a)
                P = {"n": (x0 + (1 - a) * W, y0 + (1 - bb) * H, z0 * one), "e": (x0 * one + W, y0 + (1 - bb) * H, z0 + (1 - a) * D),
                     "w": (x0 * one, y0 + (1 - bb) * H, z0 + a * D), "t": (x0 + (1 - a) * W, y0 * one + H, z0 + (1 - bb) * D)}[kind]
                keep = tex[:, 3] > 0
                pts.append(world(np.stack(P, 1), b)[keep])
                cc = tex[keep, :3].astype(float) * {"n": 1, "e": .75, "w": .7, "t": 1.05}[kind]
                cols.append(np.where((tex[keep, 3] < 100)[:, None], tex[keep, :3], cc * .85 + 6))
    P, C = np.concatenate(pts), np.concatenate(cols)
    P = P @ rot_m([0, 28, 0]).T @ rot_m([-8, 0, 0]).T
    lo, hi = P.min(0), P.max(0)
    sc = min((size - 50) / (hi[1] - lo[1]), (size - 30) / (hi[0] - lo[0]), 11)
    img = np.zeros((size, size, 3)) + np.array((44, 46, 54))
    X = ((-P[:, 0] + (hi[0] + lo[0]) / 2) * sc + size / 2).astype(int)
    Y = (size - 30 - (P[:, 1] - lo[1]) * sc).astype(int)
    o = np.argsort(-P[:, 2])
    r = max(1, math.ceil(sc / (S * K)) + 0)
    for dy in range(r):
        for dx in range(r):
            img[np.clip(Y[o] + dy, 0, size - 1), np.clip(X[o] + dx, 0, size - 1)] = C[o]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------- blocs, objets, brouillards, images
def block_texture(fn, frames=1):
    return Image.fromarray(np.clip(np.concatenate([fn(32, 32, "front") for _ in range(frames)]), 0, 255).astype(np.uint8)).convert("RGB")


def core_texture(h, w, face):
    a = np.zeros((h, w, 4))
    yy, xx = np.mgrid[:h, :w]
    d = np.maximum(abs(xx - 15.5), abs(yy - 15.5))
    a[..., :3] = 12
    for r, col in ((14, (90, 0, 0)), (10, (150, 6, 6)), (6, (220, 20, 20)), (3, (255, 190, 180))):
        a[abs(d - r) < 1.1, :3] = col
    a[d < 2.5, :3] = 255
    a[..., :3] += rng.normal(0, 6, (h, w, 1))
    return a


def wallpaper(h, w, face):
    a = skin((196, 178, 92), 5, .06, 0)(h, w, "front")
    xx = np.arange(w)
    a[:, xx % 8 < 1, :3] *= .86
    for y in range(3, h, 8):
        for x in range(4, w, 8):
            a[y:y + 2, x:x + 1, :3] *= .8; a[y + 1:y + 2, x - 1:x + 2, :3] *= .84
    a[-3:, :, :3] = (120, 100, 52)
    return a


def ceiling(h, w, face):
    a = skin((206, 200, 172), 7)(h, w, "front")
    a[::16, :, :3] *= .7; a[:, ::16, :3] *= .7
    return a


def light(h, w, face):
    a = skin((255, 250, 214), 3)(h, w, "front")
    a[:2, :, :3] = a[-2:, :, :3] = 170
    a[:, :2, :3] = a[:, -2:, :3] = 170
    return a


def photo(h, w, face):
    """Cadre d'une photo de famille au visage gratte."""
    im = Image.new("RGB", (w, h), (52, 34, 22))
    g = ImageDraw.Draw(im)
    g.rectangle([3, 3, w - 4, h - 4], (150, 132, 98))
    g.rectangle([3, 21, w - 4, h - 4], (92, 78, 54))
    for x, y, c in ((9, 13, (60, 62, 70)), (16, 11, (40, 38, 44)), (23, 15, (84, 40, 40))):
        g.rectangle([x - 2, y + 4, x + 2, h - 5], c)
        g.rectangle([x - 2, y - 1, x + 2, y + 3], (184, 158, 126))
    for a, b in (((13, 8), (20, 17)), ((20, 8), (13, 17)), ((14, 13), (21, 12)), ((12, 11), (19, 9))):
        g.line([a, b], (14, 8, 8), 1)
    a = np.dstack([np.array(im).astype(float), np.full((h, w), 255.0)])
    a[..., :3] += rng.normal(0, 7, (h, w, 1))
    return a


def letters(text, bg, fg, size=9):
    def paint(h, w, face):
        im = Image.new("RGB", (w, h), bg)
        g = ImageDraw.Draw(im)
        g.rectangle([1, 1, w - 2, h - 2], None, tuple(int(c * .6) for c in fg))
        g.fontmode = "1"
        g.multiline_text((w / 2, h / 2), text, fg, ImageFont.truetype("arialbd.ttf", size), "mm", align="center", spacing=1)
        a = np.dstack([np.array(im).astype(float), np.full((h, w), 255.0)])
        a[..., :3] += rng.normal(0, 6, (h, w, 1))
        return a
    return paint


# nom : (peinture, lumiere, nom francais, nom anglais, interactif)
PLACES = {
    "souvenir": (photo, 3, "Souvenir", "Keepsake", True),
    "papier_jaune": (wallpaper, 0, "Papier peint jaune", "Yellow Wallpaper", False),
    "moquette": (skin((150, 128, 64), 12), 0, "Moquette humide", "Damp Carpet", False),
    "dalle_plafond": (ceiling, 0, "Dalle de plafond", "Ceiling Tile", False),
    "neon": (light, 14, "Néon", "Fluorescent Light", False),
    "sortie": (letters("SORTIE", (8, 60, 24), (190, 255, 200), 7), 12, "Sortie", "Exit", True),
    "porte_bureau": (letters("E.V.\nn°7", (62, 40, 26), (214, 190, 130), 11), 4, "Porte du bureau", "Office Door", True),
    "terminal": (letters("> _\nCODE", (2, 10, 4), (60, 255, 90), 10), 8, "Terminal", "Terminal", True),
    "ecran": (letters("404\n303", (2, 10, 4), (40, 190, 70), 11), 5, "Écran", "Screen", False),
    "mur_bureau": (skin((92, 96, 100), 6, .05, 0, streaks=2), 0, "Mur de bureau", "Office Wall", False),
    "serveur": (static, 3, "Serveur", "Server", False),
}


def build_places():
    d = RP / f"textures/blocks/{NS}"
    path = RP / "textures/terrain_texture.json"
    terrain = json.loads(path.read_text("utf-8"))
    sounds = json.loads((RP / "blocks.json").read_text("utf-8"))
    for n, (fn, glow, _fr, _en, touch) in PLACES.items():
        block_texture(fn).save(d / f"{n}.png")
        terrain["texture_data"][f"{NS}_{n}"] = {"textures": f"textures/blocks/{NS}/{n}"}
        sounds[f"{NS}:{n}"] = {"sound": "cloth" if n in ("moquette", "papier_jaune") else "stone"}
        dump(BP / f"blocks/{n}.json", {"format_version": "1.21.90", "minecraft:block": {
            "description": {"identifier": f"{NS}:{n}", "menu_category": {"category": "construction"}},
            "components": {"minecraft:geometry": "minecraft:geometry.full_block",
                           "minecraft:material_instances": {"*": {"texture": f"{NS}_{n}", "render_method": "opaque", "face_dimming": glow < 10}},
                           "minecraft:destructible_by_mining": False, "minecraft:destructible_by_explosion": False,
                           "minecraft:light_emission": glow, "minecraft:map_color": "#807040", **({f"{NS}:touche": {}} if touch else {})}}})
    dump(path, terrain)
    dump(RP / "blocks.json", sounds)


def build_blocks():
    d = RP / f"textures/blocks/{NS}"
    d.mkdir(parents=True, exist_ok=True)
    block_texture(missing).save(d / "bloc_corrompu.png")
    block_texture(static, 8).save(d / "bloc_statique.png")
    block_texture(core_texture).save(d / "noyau.png")
    block_texture(skin((9, 9, 11), 3)).save(d / "bloc_vide.png")
    names = {"bloc_corrompu": (3, 1.0), "bloc_statique": (5, 1.5), "noyau": (15, 2.0), "bloc_vide": (0, 1.2)}
    dump(RP / "textures/terrain_texture.json", {"resource_pack_name": NS, "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4,
         "texture_data": {f"{NS}_{n}": {"textures": f"textures/blocks/{NS}/{n}"} for n in names}})
    dump(RP / "textures/flipbook_textures.json", [{"flipbook_texture": f"textures/blocks/{NS}/bloc_statique", "atlas_tile": f"{NS}_bloc_statique",
         "ticks_per_frame": 2, "blend_frames": False}])
    dump(RP / "blocks.json", {"format_version": "1.21.40", **{f"{NS}:{n}": {"sound": "stone"} for n in names}})
    for n, (light, hard) in names.items():
        dump(BP / f"blocks/{n}.json", {"format_version": "1.21.90", "minecraft:block": {
            "description": {"identifier": f"{NS}:{n}", "menu_category": {"category": "construction"}},
            "components": {"minecraft:geometry": "minecraft:geometry.full_block",
                           "minecraft:material_instances": {"*": {"texture": f"{NS}_{n}", "render_method": "opaque", "face_dimming": n != "bloc_statique"}},
                           "minecraft:destructible_by_mining": {"seconds_to_destroy": hard}, "minecraft:destructible_by_explosion": {"explosion_resistance": 30},
                           "minecraft:light_emission": light, "minecraft:map_color": "#000000", **({f"{NS}:touche": {}} if n == "bloc_vide" else {})}}})


def build_armoire():
    """La cachette : une armoire a porte ajouree. On se tient dedans et on voit entre les lames."""
    bois = skin((74, 50, 34), 7, .1, 2, (38, 22, 16), 3)
    block_texture(bois).save(RP / f"textures/blocks/{NS}/armoire.png")
    def edit(name, fn):
        f = RP / name
        d = json.loads(f.read_text("utf-8")); fn(d); dump(f, d)
    edit("textures/terrain_texture.json", lambda d: d["texture_data"].update({f"{NS}_armoire": {"textures": f"textures/blocks/{NS}/armoire"}}))
    edit("blocks.json", lambda d: d.update({f"{NS}:armoire": {"sound": "wood"}}))

    def cube(o, s):
        t = lambda a, b: {"uv": [0, 0], "uv_size": [min(16, a), min(16, b)]}
        w, h, p = s
        return {"origin": o, "size": s, "uv": {"north": t(w, h), "south": t(w, h), "east": t(p, h), "west": t(p, h), "up": t(w, p), "down": t(w, p)}}
    cubes = [cube([-8, 0, 7], [16, 30, 1]), cube([-8, 0, -7], [1, 30, 14]), cube([7, 0, -7], [1, 30, 14]), cube([-7, 29, -7], [14, 1, 14]), cube([-7, 0, -7], [14, .5, 14]),
             # porte : un panneau en bas, des lames a hauteur des yeux (debout 26, accroupi 20)
             cube([-8, 0, -8], [2, 30, 1]), cube([6, 0, -8], [2, 30, 1]), cube([-6, 0, -8], [12, 15, 1]), cube([-6, 28, -8], [12, 2, 1]),
             *[cube([-6, y, -7.8], [12, 1, .6]) for y in (17, 19.2, 21.6, 24, 26.4)], cube([4.5, 12, -8.0], [1, 3, .2])]
    dump(RP / "models/blocks/armoire.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.{NS}.armoire", "texture_width": 16, "texture_height": 16,
                        "visible_bounds_width": 2, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1, 0]},
        "bones": [{"name": "armoire", "pivot": [0, 0, 0], "cubes": cubes}]}]})
    boite = {"origin": [-8, 0, -8], "size": [16, 16, 16]}
    face = "query.block_state('minecraft:cardinal_direction')"
    dump(BP / "blocks/armoire.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"{NS}:armoire", "menu_category": {"category": "construction"},
                        "states": {f"{NS}:occupe": [False, True]},
                        "traits": {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}},
        "components": {"minecraft:geometry": f"geometry.{NS}.armoire",
                       "minecraft:material_instances": {"*": {"texture": f"{NS}_armoire", "render_method": "alpha_test", "face_dimming": True, "ambient_occlusion": False}},
                       "minecraft:collision_box": boite, "minecraft:selection_box": boite, "minecraft:light_dampening": 0,
                       "minecraft:destructible_by_mining": {"seconds_to_destroy": 1.2}, "minecraft:destructible_by_explosion": {"explosion_resistance": 6},
                       "minecraft:map_color": "#4a3222", f"{NS}:touche": {}},
        "permutations": [*({"condition": f"{face} == '{d}'", "components": {"minecraft:transformation": {"rotation": [0, r, 0]}}} for d, r in (("west", 90), ("south", 180), ("east", -90))),
                         {"condition": f"query.block_state('{NS}:occupe')", "components": {"minecraft:collision_box": False}}]}})


def icon(draw_fn):
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(im))
    return im


def build_items():
    d = RP / f"textures/items/{NS}"
    d.mkdir(parents=True, exist_ok=True)

    def page(g):
        g.polygon([(7, 3), (24, 4), (26, 27), (18, 29), (15, 27), (6, 28)], (206, 194, 162, 255), (92, 78, 54, 255))
        for y in range(8, 25, 3):
            g.line([(10, y), (21 - (y * 7) % 5, y)], (50, 40, 34, 255))
        g.ellipse([15, 17, 23, 25], (92, 10, 10, 255))

    def book(g):
        g.rectangle([5, 4, 26, 28], (18, 16, 18, 255), (70, 62, 60, 255)); g.rectangle([24, 6, 27, 27], (196, 186, 160, 255))
        g.ellipse([10, 10, 20, 20], None, (200, 200, 200, 255), 2); g.line([(9, 21), (21, 9)], (200, 200, 200, 255), 2)

    def lamp(g):
        g.arc([10, 1, 21, 12], 180, 360, (120, 120, 126, 255), 2); g.rectangle([8, 8, 23, 11], (92, 92, 98, 255))
        g.rectangle([9, 12, 22, 25], (150, 206, 255, 255), (92, 92, 98, 255)); g.rectangle([13, 15, 18, 23], (240, 250, 255, 255))
        g.rectangle([7, 25, 24, 28], (92, 92, 98, 255))

    def disc(g):
        g.ellipse([3, 3, 28, 28], (10, 10, 12, 255), (62, 62, 68, 255)); g.ellipse([7, 7, 24, 24], None, (34, 34, 40, 255))
        g.ellipse([11, 11, 20, 20], (164, 10, 10, 255)); g.ellipse([14, 14, 17, 17], (0, 0, 0, 255))

    def badge(g):
        g.line([(12, 1), (16, 8), (20, 1)], (150, 10, 10, 255), 2); g.rectangle([6, 8, 25, 29], (222, 222, 218, 255), (90, 90, 94, 255))
        g.rectangle([9, 12, 16, 20], (6, 6, 8, 255)); g.point([(11, 15), (14, 15)], (255, 20, 20, 255)); g.line([(18, 13), (23, 13)], (60, 60, 60, 255)); g.rectangle([9, 23, 22, 26], (170, 14, 14, 255))

    def torch(g):
        g.polygon([(20, 3), (28, 11), (22, 15), (16, 9)], (206, 206, 196, 255), (40, 40, 44, 255)); g.polygon([(22, 3), (28, 9), (26, 11), (20, 5)], (255, 244, 186, 255))
        g.polygon([(17, 9), (22, 14), (9, 28), (3, 22)], (52, 54, 60, 255), (20, 20, 24, 255)); g.line([(16, 12), (6, 23)], (96, 98, 106, 255))
        g.rectangle([13, 15, 15, 17], (190, 22, 18, 255)); g.line([(10, 21), (13, 24)], (112, 20, 16, 255))

    def cell(g):
        g.rectangle([13, 3, 18, 6], (196, 196, 200, 255), (70, 70, 74, 255)); g.rectangle([9, 6, 22, 28], (34, 34, 38, 255), (12, 12, 14, 255))
        g.rectangle([10, 7, 21, 13], (186, 118, 48, 255)); g.line([(12, 8), (12, 27)], (92, 92, 98, 255)); g.line([(16, 17), (16, 23)], (220, 220, 214, 255), 2); g.line([(14, 20), (19, 20)], (220, 220, 214, 255), 2)
    def talkie(g):
        g.line([(11, 2), (11, 10)], (30, 30, 34, 255), 2); g.rectangle([8, 9, 23, 29], (58, 66, 56, 255), (20, 24, 20, 255))
        g.rectangle([11, 12, 20, 16], (120, 190, 120, 255), (24, 40, 24, 255))
        for y in (19, 21, 23, 25): g.line([(11, y), (20, y)], (22, 26, 22, 255))
        g.rectangle([24, 14, 25, 19], (170, 30, 24, 255))

    def scanner(g):
        g.rectangle([5, 9, 26, 24], (70, 72, 78, 255), (26, 27, 31, 255)); g.rectangle([8, 11, 19, 21], (8, 26, 12, 255), (20, 60, 28, 255))
        g.arc([9, 13, 18, 26], 200, 340, (60, 230, 90, 255)); g.point([(13, 15), (14, 15), (13, 16)], (255, 60, 50, 255))
        g.ellipse([21, 12, 24, 15], (220, 40, 30, 255)); g.rectangle([13, 25, 18, 30], (40, 40, 46, 255), (20, 20, 24, 255)); g.line([(23, 3), (23, 9)], (150, 150, 156, 255))

    def pills(g):
        g.rectangle([9, 3, 22, 8], (232, 232, 228, 255), (120, 120, 118, 255)); g.rectangle([8, 9, 23, 28], (206, 110, 34, 255), (96, 46, 12, 255))
        g.rectangle([9, 14, 22, 23], (236, 232, 218, 255)); g.line([(15, 16), (15, 21)], (180, 20, 20, 255), 2); g.line([(13, 18), (18, 18)], (180, 20, 20, 255), 2)

    def salt(g):
        g.polygon([(10, 9), (21, 9), (26, 26), (22, 29), (9, 29), (5, 26)], (176, 160, 128, 255), (84, 72, 50, 255)); g.rectangle([11, 6, 20, 9], (110, 60, 40, 255), (60, 30, 20, 255))
        g.ellipse([11, 15, 20, 24], None, (245, 245, 245, 255)); g.line([(12, 22), (19, 16)], (245, 245, 245, 255)); g.point([(3, 28), (28, 29), (26, 30), (4, 30)], (250, 250, 250, 255))

    def music(g):
        g.rectangle([4, 15, 27, 28], (96, 44, 34, 255), (44, 18, 14, 255)); g.polygon([(4, 14), (8, 5), (27, 5), (27, 14)], (120, 58, 44, 255), (44, 18, 14, 255))
        g.ellipse([14, 7, 18, 11], (236, 214, 190, 255)); g.polygon([(13, 14), (16, 10), (19, 14)], (222, 200, 210, 255)); g.rectangle([12, 19, 19, 22], (206, 170, 70, 255)); g.line([(28, 20), (31, 20)], (170, 170, 174, 255), 2)

    def blade(g):
        g.polygon([(27, 2), (30, 5), (14, 22), (10, 18)], (214, 224, 236, 255), (92, 104, 124, 255)); g.line([(27, 5), (13, 19)], (255, 255, 255, 255))
        g.line([(7, 16), (16, 25)], (30, 24, 40, 255), 3); g.line([(10, 22), (4, 28)], (74, 34, 24, 255), 3); g.ellipse([2, 26, 6, 30], (150, 20, 20, 255))
        g.point([(21, 9), (22, 11), (18, 13), (19, 15)], (150, 14, 14, 255))
    icons = {"talkie": talkie, "detecteur": scanner, "calmants": pills, "sel": salt, "leurre": music, "lame": blade, "lampe": torch, "pile": cell, "badge_303": badge, "fragment": page, "archive": book, "veilleuse": lamp, "disque_zero": disc}
    for n, fn in icons.items():
        icon(fn).save(d / f"{n}.png")
    dump(RP / "textures/item_texture.json", {"resource_pack_name": NS, "texture_name": "atlas.items",
         "texture_data": {f"{NS}_{n}": {"textures": f"textures/items/{NS}/{n}"} for n in icons}})
    for n in icons:
        comps = {"minecraft:icon": f"{NS}_{n}", "minecraft:max_stack_size": 16 if n in ("fragment", "pile", "calmants", "sel", "leurre") else 1,
                 "minecraft:display_name": {"value": f"item.{NS}:{n}.name"}}
        if n == "disque_zero":
            comps["minecraft:glint"] = True
        if n == "lampe":
            comps["minecraft:allow_off_hand"] = True
            comps["minecraft:hand_equipped"] = True
        if n == "lame":
            comps.update({"minecraft:damage": {"value": 8}, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 520},
                          "minecraft:enchantable": {"slot": "sword", "value": 14}})
        if n == "veilleuse":
            comps["minecraft:cooldown"] = {"category": f"{NS}_veilleuse", "duration": 120}
        dump(BP / f"items/{n}.json", {"format_version": "1.21.90", "minecraft:item": {
            "description": {"identifier": f"{NS}:{n}", "menu_category": {"category": "items"}}, "components": comps}})

    def recipe(n, pattern, key, unlock, count=1):
        dump(BP / f"recipes/{n}.json", {"format_version": "1.21.90", "minecraft:recipe_shaped": {
            "description": {"identifier": f"{NS}:{n}"}, "tags": ["crafting_table"], "pattern": pattern,
            "key": {k: {"tag": v[1:]} if v[0] == "#" else {"item": v} for k, v in key.items()}, "unlock": [{"item": unlock}], "result": {"item": f"{NS}:{n}", "count": count}}})
    fer, cuivre, rouge = "minecraft:iron_ingot", "minecraft:copper_ingot", "minecraft:redstone"
    recipe("armoire", ["PPP", "PIP", "PPP"], {"P": "#minecraft:planks", "I": fer}, fer)
    recipe("talkie", ["C  ", "IRI", "III"], {"C": cuivre, "I": fer, "R": rouge}, rouge)
    recipe("detecteur", ["C C", "IRI", " I "], {"C": cuivre, "I": fer, "R": rouge}, rouge)
    recipe("calmants", ["S", "F", "P"], {"S": "minecraft:sugar", "F": "minecraft:poppy", "P": "minecraft:paper"}, "minecraft:sugar", 2)
    recipe("sel", ["BBB", " G "], {"B": "minecraft:bone_meal", "G": "minecraft:gold_nugget"}, "minecraft:bone_meal", 2)
    recipe("leurre", ["PIP", "PRP"], {"P": "#minecraft:planks", "I": fer, "R": rouge}, rouge)
    recipe("lame", ["D", "E", "O"], {"D": "minecraft:diamond", "E": "minecraft:iron_sword", "O": "minecraft:obsidian"}, "minecraft:diamond")
    recipe("veilleuse", ["III", "GTG", "III"], {"I": "minecraft:iron_ingot", "G": "minecraft:gold_ingot", "T": "minecraft:torch"}, "minecraft:iron_ingot")
    recipe("lampe", [" GI", " RI", " I "], {"G": "minecraft:glass", "R": "minecraft:redstone", "I": "minecraft:iron_ingot"}, "minecraft:redstone")
    recipe("pile", ["C", "R", "C"], {"C": "minecraft:copper_ingot", "R": "minecraft:redstone"}, "minecraft:copper_ingot", 2)
    recipe("archive", [" P ", "PBP", " P "], {"P": "minecraft:paper", "B": "minecraft:book"}, "minecraft:book")


def build_fogs():
    fogs = {"brume": ("#c9ced1", 2, 34), "blanc": ("#f4f4f4", 0, 14), "sang": ("#4a0404", 4, 46), "noir": ("#000000", 0, 13),
            "statique": ("#2b2b30", 0, 22), "monde_zero": ("#0a0a0e", 6, 58), "crepuscule": ("#1b1c2b", 12, 72), "couloirs": ("#8f8142", 8, 34), "bureau": ("#14181a", 6, 40), "maison": ("#0d0b10", 3, 24)}
    for n, (c, a, b) in fogs.items():
        layer = {"fog_start": a, "fog_end": b, "fog_color": c, "render_distance_type": "fixed"}
        dump(RP / f"fogs/{n}.json", {"format_version": "1.16.100", "minecraft:fog_settings": {
            "description": {"identifier": f"{NS}:{n}"}, "distance": {"air": layer, "weather": layer, "water": {**layer, "fog_end": min(b, 20)}}}})


def visage(atlas, name):
    """La face avant de la tete, decoupee dans la texture."""
    hb = next(b for b in MODELS[name]["bones"] if b["name"] == "head")
    c = max(hb["cubes"], key=lambda c: (c["s"][0] * c["s"][1] if c["s"][2] != 1 and c["s"][2] != 2 else 0))
    (u, v), (w, h, d) = c["uv"], c["s"]
    return Image.fromarray(atlas[(v + d) * S:(v + d + h) * S, (u + d) * S:(u + d + w) * S])


# hauteur ou la machoire se decroche ; None : la bouche est deja grande ouverte, ou il n'y en a pas
SCREAMERS = {"null": .72, "herobrine": .78, "homme_blanc": .74, "copie": .86, "sourire": None, "erreur_404": None, "ecouteur": None, "enfant": .82, "dormeur": .72, "rampant": .66,
             "vache_creuse": .86, "entite_303": .72, "geant": None, "statique": None, "rake": .74, "entite_422": .84, "smile_dog": .74, "glas": None}
ZOOMS = (.16, .3, .5, .78, 1.0, 1.2, 1.32, 1.24)


def build_screamers(atlases, cells):
    """Planche U+ED00.. : une ligne de 8 images par visage, du fond du noir jusqu'a remplir la case."""
    C, r = 128, np.random.default_rng(1701)
    sheet = Image.new("RGBA", (16 * C, 16 * C), (0, 0, 0, 0))
    yy, xx = np.mgrid[-1:1:256j, -1:1:256j]
    for i, (name, jaw) in enumerate(SCREAMERS.items()):
        src = visage(atlases[name][0], name) if name == "glas" else cells[name].crop(cells[name].getbbox())
        src = src.convert("RGBA")
        k = 256 / max(src.size)
        w, h = int(src.width * k), int(src.height * k)
        im = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
        big = src.resize((w, h), Image.NEAREST)
        if name == "glas":
            # la cloche est sombre : on l'eclaire, et deux yeux s'ouvrent dans la felure
            b = np.array(big).astype(float)
            b[..., :3] = np.clip(b[..., :3] * 2.1, 0, 200)
            big = Image.fromarray(b.astype(np.uint8))
            g = ImageDraw.Draw(big)
            g.ellipse((w * .08, h * .2, w * .92, h * .86), fill=(6, 2, 0, 255))
            for ex in (.31, .69):
                g.ellipse((w * (ex - .13), h * .33, w * (ex + .13), h * .54), fill=(255, 196, 70, 255))
                g.ellipse((w * (ex - .03), h * .39, w * (ex + .03), h * .48), fill=(10, 0, 0, 255))
            for j in range(8):
                x0 = w * (.2 + j * .075)
                g.polygon([(x0, h * .66), (x0 + w * .07, h * .66), (x0 + w * .035, h * r.uniform(.74, .82))], fill=(206, 190, 150, 255))
        if jaw:
            # la machoire tombe : bouche noire au milieu, dents en haut et en bas
            cut, gap = int(h * jaw * .8), int(h * .3)
            top = big.crop((0, 0, w, int(h * jaw))).resize((w, cut), Image.NEAREST)
            low = big.crop((0, int(h * jaw), w, h)).resize((w, h - cut - gap), Image.NEAREST) if h - cut - gap > 4 else None
            corps = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            corps.paste(top, (0, 0))
            g = ImageDraw.Draw(corps)
            m = int(w * .1)
            if low:
                corps.paste(low, (0, cut + gap))
                g.rectangle((0, cut, m, cut + gap), fill=top.getpixel((3, cut - 4)))
                g.rectangle((w - m, cut, w, cut + gap), fill=top.getpixel((w - 4, cut - 4)))
            g.rectangle((m, cut, w - m, cut + gap), fill=(8, 0, 0, 255))
            n = 9
            pas = (w - 2 * m) / n
            for j in range(n):
                x0 = m + j * pas
                for sens in (1, -1):
                    base = cut if sens > 0 else cut + gap
                    long = gap * r.uniform(.24, .46)
                    ton = int(r.integers(176, 226))
                    g.polygon([(x0 + 1, base), (x0 + pas - 1, base), (x0 + pas / 2 + r.uniform(-3, 3), base + sens * long)], fill=(ton, ton - 14, ton - 48, 255))
                    g.line([(x0, base), (x0 + r.uniform(-4, 4), base + sens * long * .8)], fill=(92, 4, 6, 255), width=3)
            big = corps
        im.paste(big, ((256 - w) // 2, (256 - h) // 2))
        a = np.array(im).astype(float)
        lum = a[..., :3].max(-1) * (a[..., 3] > 0)
        # ombres ecrasees, bords noyes dans le noir, ce qui brille deborde
        a[..., :3] = 255 * (a[..., :3] / 255) ** 1.45 * 1.12
        a[..., 1:3] *= .86
        bord = np.clip(1.25 - (xx ** 2 + yy ** 2) * .85, 0, 1)
        a[..., :3] *= bord[..., None]
        halo = np.array(Image.fromarray(np.where(lum > 214, 255, 0).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))).astype(float)
        a[..., :3] += halo[..., None] * .4 * (a[..., 3:] > 0)
        a[..., :3] += r.normal(0, 15, (256, 256, 1))
        a = np.clip(a, 0, 255).astype(np.uint8)
        for f, z in enumerate(ZOOMS):
            t = a.copy()
            # l'image se dechire de plus en plus a mesure qu'elle arrive
            for _ in range(min(f * 2, 7)):
                y = int(r.integers(0, 244))
                n = int(r.integers(3, 14))
                t[y:y + n] = np.roll(t[y:y + n], int(r.integers(-6, 7)) * (f + 1), 1)
            fr = Image.fromarray(t)
            if f:
                fr = fr.rotate(float(r.uniform(-7, 7)) if f < 5 else (-6, 7, 3)[f - 5], Image.BICUBIC)
            n = max(4, int(C * z))
            fr = fr.resize((n, n), Image.LANCZOS)
            case = Image.new("RGBA", (C, C), (0, 0, 0, 0))
            case.paste(fr, ((C - n) // 2, (C - n) // 2 + (int(r.integers(-6, 7)) if z > 1.2 else 0)))
            c = i * 8 + f
            sheet.paste(case, ((c % 16) * C, (c // 16) * C))
    sheet.save(RP / "font/glyph_ED.png")


def build_glyphs(atlases):
    """Planche de caracteres U+EB00.. : grandes images affichables dans un titre."""
    C = 128
    sheet = Image.new("RGBA", (16 * C, 16 * C), (0, 0, 0, 0))

    def head(name):
        crop = visage(atlases[name][0], name)
        k = (C - 8) / max(crop.size)
        crop = crop.resize((int(crop.width * k), int(crop.height * k)), Image.NEAREST)
        a = np.array(crop).astype(int)
        a[..., 3] = np.where(a[..., 3] > 0, 255, 0)
        a[..., :3] = np.clip(a[..., :3] + rng.normal(0, 14, a.shape[:2] + (1,)), 0, 255)
        out = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        out.paste(Image.fromarray(a.astype(np.uint8)), ((C - crop.width) // 2, (C - crop.height) // 2))
        return out
    cells = [head(n) for n in ("null", "herobrine", "homme_blanc", "copie", "sourire", "erreur_404", "ecouteur", "enfant", "dormeur", "rampant", "vache_creuse", "entite_303", "geant")]
    a = np.repeat(np.repeat(static(32, 32, "front"), 4, 0), 4, 1)
    a[..., 3] = 255
    cells.append(Image.fromarray(a.astype(np.uint8)))
    cells += [head("rake"), head("entite_422"), dog_face(atlases["smile_dog"][0], head)]
    for i, im in enumerate(cells):
        sheet.paste(im, ((i % 16) * C, (i // 16) * C))
    (RP / "font").mkdir(exist_ok=True)
    sheet.save(RP / "font/glyph_EB.png")
    noms = ("null", "herobrine", "homme_blanc", "copie", "sourire", "erreur_404", "ecouteur", "enfant", "dormeur", "rampant", "vache_creuse", "entite_303", "geant", "statique", "rake", "entite_422", "smile_dog")
    build_screamers(atlases, dict(zip(noms, cells)))

    # planche U+EC00 : petites icones de la jauge, dessinees en 4x puis reduites
    small = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    for i in range(5):
        im = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        g = ImageDraw.Draw(im)
        white = [(236, 236, 228), (228, 216, 200), (222, 178, 160), (196, 96, 84), (12, 8, 10)][i]
        iris = [(74, 128, 116), (96, 118, 74), (132, 96, 40), (150, 20, 14), (190, 8, 8)][i]
        lid = [20, 24, 28, 14, 10][i]
        g.polygon([(4, 64), (34, 64 - 44 + lid), (64, 64 - 52 + lid), (94, 64 - 44 + lid), (124, 64), (94, 100), (64, 108), (34, 100)], (*white, 255), (16, 12, 14, 255), 7)
        r = [22, 20, 17, 13, 9][i]
        g.ellipse([64 - 24, 64 - 22, 64 + 24, 64 + 26], (*iris, 255))
        g.ellipse([64 - r / 1.6, 66 - r / 1.6, 64 + r / 1.6, 66 + r / 1.6], (4, 4, 6, 255) if i < 4 else (255, 60, 40, 255))
        for k in range([0, 0, 3, 7, 0][i]):
            t = k * 2 * math.pi / 7 + .4
            g.line([(64 + 54 * math.cos(t), 66 + 34 * math.sin(t)), (64 + 30 * math.cos(t + .2), 66 + 26 * math.sin(t + .2))], (170, 16, 14, 255), 4)
        if i >= 3:
            g.rectangle([44, 100, 50, 124], (150, 10, 10, 255)); g.rectangle([78, 100, 84, 116], (150, 10, 10, 255))
        small.paste(im.resize((32, 32), Image.LANCZOS), (i * 32, 0))
        im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        g = ImageDraw.Draw(im)
        g.rectangle([2, 9, 26, 23], (18, 18, 22, 235), (190, 190, 190, 255) if i < 4 else (170, 20, 16, 255), 2); g.rectangle([27, 13, 29, 19], (190, 190, 190, 255) if i < 4 else (170, 20, 16, 255))
        for k in range(4 - i):
            g.rectangle([5 + k * 5, 12, 8 + k * 5, 20], [(120, 200, 110, 255), (206, 196, 90, 255), (222, 138, 40, 255), (214, 40, 28, 255)][i])
        small.paste(im, ((5 + i) * 32, 0))
    small.save(RP / "font/glyph_EC.png")


def dog_face(atlas, head):
    """Le museau est un cube separe : on le recolle sur la tete."""
    im = head("smile_dog")
    (u, v), (w, h, d) = (lambda c: (c["uv"], c["s"]))(next(b for b in MODELS["smile_dog"]["bones"] if b["name"] == "head")["cubes"][1])
    m = Image.fromarray(atlas[(v + d) * S:(v + d + h) * S, (u + d) * S:(u + d + w) * S].copy()).convert("RGB").resize((104, 66), Image.NEAREST)
    im.paste(m, (12, 58))
    return im


def pack_icon(atlases):
    im = render("null", atlases["null"][0], 256).convert("RGB")
    a = np.array(im).astype(float)
    a[(abs(a - (44, 46, 54)) < 1).all(-1)] = (150, 6, 6)
    a += rng.normal(0, 14, a.shape[:2] + (1,))
    for y in range(0, 256, 3):
        a[y] *= .72
    for _ in range(12):
        y = rng.integers(0, 240)
        a[y:y + rng.integers(2, 10)] = np.roll(a[y:y + 1], rng.integers(-40, 40), 1)
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    for p in (BP, RP):
        im.save(p / "pack_icon.png")


def main():
    for p in (RP / "entity", RP / "models", RP / "textures", BP / "entities", BP / "blocks"):
        shutil.rmtree(p, ignore_errors=True)
    atlases = {n: build_entity(n) for n in MOBS}
    dump(RP / f"animations/{NS}.animation.json", {"format_version": "1.8.0", "animations": {
        f"animation.{NS}.{k}": {"loop": True, "bones": v} for k, v in {**ANIMS, **{f"{k}_joueur": {VANILLE[o]: m for o, m in ANIMS[k].items()} for k in ("marche", "bras_tendus")}, "accroupi_joueur": ACCROUPI}.items()} | {f"animation.{NS}.coup_joueur": COUP}})
    dump(RP / f"render_controllers/{NS}.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {
        f"controller.render.{NS}": {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}}})
    build_copie()
    dump(RP / "sounds.json", {"entity_sounds": {"entities": {f"{NS}:{n}": {"volume": 1.0, "pitch": [.85, 1.05],
         "events": {"ambient": f"{NS}.{a[3]['ambient']}", "hurt": f"{NS}.{a[3]['hurt']}", "death": f"{NS}.{a[3]['death']}"}} for n, a in atlases.items()}}})
    build_blocks(); build_places(); build_armoire(); build_items(); build_fogs(); build_glyphs(atlases); pack_icon(atlases)

    names = {n: MOBS[n][0] for n in MOBS}
    anglais = {"homme_blanc": "The White Man", "rampant": "The Crawler", "copie": "The Copy", "sourire": "The Smile", "dormeur": "The Sleeper", "ecouteur": "The Listener",
               "vache_creuse": "The Hollow Cow", "enfant": "The Child", "rake": "The Rake", "glas": "The Knell", "geant": "The Colossus"}
    items = {"talkie": ("Talkie-walkie", "Walkie-Talkie"), "detecteur": ("Détecteur", "Detector"), "calmants": ("Calmants", "Pills"), "sel": ("Sel consacré", "Blessed Salt"), "leurre": ("Boîte à musique", "Music Box"), "lame": ("Lame d'Elias", "Elias' Blade"), "lampe": ("Lampe torche d'Elias", "Elias' Flashlight"), "pile": ("Pile", "Battery"), "badge_303": ("Badge 303", "Badge 303"), "fragment": ("Page arrachée", "Torn Page"), "archive": ("Archive d'Elias", "Elias' Archive"),
             "veilleuse": ("Veilleuse", "Nightlight"), "disque_zero": ("Disque Zéro", "Disc Zero")}
    blocks = {"armoire": ("Armoire", "Wardrobe"), "bloc_corrompu": ("Secteur corrompu", "Corrupted Sector"), "bloc_statique": ("Neige statique", "Static"),
              "noyau": ("Noyau mémoire", "Memory Core"), "bloc_vide": ("Rien", "Nothing"),
              **{n: (v[2], v[3]) for n, v in PLACES.items()}}
    for i, lang in enumerate(("fr_FR", "en_US")):
        L = [f"pack.name=MONDE 0", ("pack.description=Ce monde existait avant toi.", "pack.description=This world was here before you.")[i]]
        egg = ("Œuf : {}", "{} Spawn Egg")[i]
        for n, v in names.items():
            v = anglais.get(n, v) if i else v
            L += [f"entity.{NS}:{n}.name={v}", f"item.spawn_egg.entity.{NS}:{n}.name={egg.format(v)}"]
        L += [f"item.{NS}:{n}.name={v[i]}" for n, v in items.items()] + [f"tile.{NS}:{n}.name={v[i]}" for n, v in blocks.items()]
        for p in (RP, BP):
            (p / "texts").mkdir(parents=True, exist_ok=True)
            (p / f"texts/{lang}.lang").write_text("\n".join(L if p is RP else L[:2]) + "\n", encoding="utf-8")
            dump(p / "texts/languages.json", ["fr_FR", "en_US"])

    if len(sys.argv) > 1:
        poses = {"vache_creuse": {"root": [-82, 0, 0], "head": [78, 0, 0], "leg_r": [82, 0, 0], "leg_l": [82, 0, 0], "arm_r": [20, 0, 0], "arm_l": [20, 0, 0]},
                 "enfant": {"head": [0, 0, 35]}, "copie": {"arm_r": [-85, 0, 0], "arm_l": [-85, 0, 0], "head": [0, 0, 24]}}
        cw = 300
        sheet = Image.new("RGB", (cw * 6, cw * 3), (44, 46, 54))
        font = ImageFont.truetype("arial.ttf", 18)
        for i, n in enumerate(MOBS):
            im = render(n, atlases[n][0], cw, poses.get(n))
            ImageDraw.Draw(im).text((cw / 2, cw - 14), names[n], (230, 230, 230), font, "mm")
            sheet.paste(im, ((i % 6) * cw, (i // 6) * cw))
        sheet.save(sys.argv[1])


main()
