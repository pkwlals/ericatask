"""Agent B — code-drawn 16x16 pixel sprites for 모찌의 털실 숲 탈출.

Run: python3 tools/make_sprites.py   -> writes assets/*.png and assets/preview.png
"""
from pathlib import Path
import random
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(exist_ok=True)

PAL = {
    ".": None,
    "o": "#4a3550",  # outline
    "w": "#fff8f0",  # fur
    "s": "#ead9e6",  # fur shade
    "i": "#ffb3cc",  # inner ear
    "p": "#ff9ec0",  # cheek
    "n": "#ff6f9c",  # nose
    "e": "#2e2240",  # eye
    "h": "#ffffff",  # eye highlight
    "g": "#c3bccb",  # dust
    "d": "#9a92a8",  # dust dark
    "y": "#ffd45c",  # gold
    "Y": "#d49a2a",  # gold dark
    "f": "#f4b26b",  # cookie
    "F": "#c97f3a",  # cookie dark
    "r": "#ff5c7a",  # heart
    "R": "#d63d5e",  # heart dark
    "x": "#d8cfdc",  # empty heart
    "b": "#c98b5a",  # wood
    "B": "#8a5a3a",  # wood dark
    "l": "#fff1b8",  # warm light
    "c": "#ffffff",  # clock face
    "w": "#fffbe0",  # sparkle
    "a": "#ff6b6b",  # angry dust (red)
    "A": "#c43a4a",  # angry dust dark
}


def grid(rows):
    assert len(rows) == 16, len(rows)
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        assert len(row) == 16, (y, row, len(row))
        for x, ch in enumerate(row):
            col = PAL[ch]
            if col:
                px[x, y] = tuple(int(col[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    return img


def swap_rows(base, changes):
    rows = list(base)
    for i, r in changes.items():
        rows[i] = r
    return rows


# ---------- 모찌 (cat) ----------
HEAD_FRONT = [
    "................",
    "..oo........oo..",
    ".owio......oiwo.",
    ".owiio....oiiwo.",
    ".owwwoooooowwwo.",
    "owwwwwwwwwwwwwwo",
    "owweewwwwwweewwo",
    "owweewwwwwweewwo",
    "owweewwwwwweewwo",
    "owpwwwwnnwwwwpwo",
    ".owwwwwoowwwwwo.",
]
BODY = [
    "..oowwwwwwwwoo..",
    "..owsswwwwsswo..",
    "..owwwwwwwwwwo..",
]
FEET_IDLE = ["...owwoooowwo...", "...oooo..oooo..."]
FEET_W1 = ["...owwooooooo...", "...oooo........."]
FEET_W2 = ["...oooooooowwo...", ".........oooo..."]
FEET_W2 = ["...oooooooowwo..", ".........oooo..."]


def cat(head, body, feet, bob=0):
    rows = head + body + feet
    if bob:  # lift whole sprite 1px (walk bounce)
        rows = rows[1:] + ["................"]
    return grid(rows)


down = [cat(HEAD_FRONT, BODY, FEET_IDLE), cat(HEAD_FRONT, BODY, FEET_W1, 1),
        cat(HEAD_FRONT, BODY, FEET_IDLE), cat(HEAD_FRONT, BODY, FEET_W2, 1)]

HEAD_BACK = swap_rows(HEAD_FRONT, {
    6: "owwwwwwwwwwwwwwo",
    2: ".owwo......owwo.",
    3: ".owwwo....owwwo.",
    7: "owwwwwwwwwwwwwwo",
    8: "owwwwwwwwwwwwwwo",
    9: "owwwwwwwwwwwwwwo",
    10: ".owwwwwwwwwwwwo.",
})
BODY_BACK = [
    "..oowwwwwwwwoo.o",
    "..owwwwwwwwwwoso",
    "..owsswwwwsswoo.",
]
up = [cat(HEAD_BACK, BODY_BACK, FEET_IDLE), cat(HEAD_BACK, BODY_BACK, FEET_W1, 1),
      cat(HEAD_BACK, BODY_BACK, FEET_IDLE), cat(HEAD_BACK, BODY_BACK, FEET_W2, 1)]

HEAD_RIGHT = swap_rows(HEAD_FRONT, {
    6: "owwwweewwwwweewo",
    7: "owwwweewwwwweewo",
    8: "owwwweewwwwweewo",
    9: "owwwpwwwwnnwwwpo",
    10: ".owwwwwwwoowwwo.",
})
BODY_RIGHT = [
    "o.oowwwwwwwwoo..",
    "osowsswwwwsswo..",
    ".oowwwwwwwwwwo..",
]
right = [cat(HEAD_RIGHT, BODY_RIGHT, FEET_IDLE), cat(HEAD_RIGHT, BODY_RIGHT, FEET_W1, 1),
         cat(HEAD_RIGHT, BODY_RIGHT, FEET_IDLE), cat(HEAD_RIGHT, BODY_RIGHT, FEET_W2, 1)]
left = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in right]

# sheet: rows = down, left, right, up ; cols = 4 frames
sheet = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
for r, frames in enumerate([down, left, right, up]):
    for c, f in enumerate(frames):
        sheet.paste(f, (c * 16, r * 16))
sheet.save(OUT / "mochi.png")

# ---------- 콜록이 (dust bunny) ----------
DUST_A = [
    "................",
    "......o..o......",
    "....o.oooo.o....",
    "...oogggggggoo..",
    "..ogggggggggggo.",
    ".ogggggggggggggo",
    ".oggegggggggeggo",
    ".oggegggggggeggo",
    "oogggggggggggggo",
    ".ogggggoogggggo.",
    "ogggggggggggggo.",
    ".ogddgggggggddgo",
    "..ogddddddddgo..",
    "...ooddddddoo...",
    ".....oooooo.....",
    "................",
]
DUST_A = [r if len(r) == 16 else (r + "." * 16)[:16] for r in DUST_A]
DUST_B = ["................"] + [
    "....o.o..o.o....",
    "...oooooooooo...",
    "..oggggggggggoo.",
    ".ogggggggggggggo",
    "oggegggggggegggo",
    "oggegggggggegggo",
    "ogggggggggggggoo",
    ".ogggggoogggggo.",
    "oggggggggggggggo",
    "oggddgggggggddgo",
    ".oggddddddddggo.",
    "..oooddddddooo..",
    "....oooooooo....",
    "................",
]
DUST_B = (DUST_B + ["................"] * 16)[:16]
dust = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
dust.paste(grid(DUST_A), (0, 0))
dust.paste(grid(DUST_B), (16, 0))
dust.save(OUT / "kollok.png")

# ---------- 화난 콜록이 (chaser, red + angry face) ----------
ANGRY_A = [
    "................",
    "......o..o......",
    "....o.oooo.o....",
    "...ooaaaaaaaoo..",
    "..oaaaaaaaaaaao.",
    ".oaooaaaaaaooaao",
    ".oaaeoaaaaoeaaao",
    ".oaaeaaaaaaeaaao",
    "ooaaaaaaaaaaaaao",
    ".oaaaaoooaaaaao.",
    "oaaaaoaaaoaaaao.",
    ".oaAAaaaaaaaAAao",
    "..oaAAAAAAAAao..",
    "...ooAAAAAAoo...",
    ".....oooooo.....",
    "................",
]
ANGRY_B = ["................"] + ANGRY_A[:15]  # bounce: squashed one pixel down
angry = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
angry.paste(grid(ANGRY_A), (0, 0))
angry.paste(grid(ANGRY_B), (16, 0))
angry.save(OUT / "angry.png")

# ---------- items ----------
KEY = [
    "................",
    "................",
    "................",
    "..oooo..........",
    ".oyyyyo.........",
    "oyyooyyo........",
    "oyo..oyoooooooo.",
    "oyo..oyyyyyyyyyo",
    "oyyooyyoooyoyyo.",
    ".oyyyyo...oooYo.",
    "..oooo......oo..",
    "................",
    "................",
    "................",
    "................",
    "................",
]
COOKIE = [
    "................",
    "................",
    "................",
    "................",
    "......oooo......",
    "....ooffffoo..o.",
    "...offffffffoofo",
    "..offeffffFffffo",
    "..offffffFfffoo.",
    "...offfFffffoofo",
    "....ooffffoo..o.",
    "......oooo......",
    "................",
    "................",
    "................",
    "................",
]
HEART = [
    "................",
    "................",
    "...ooo...ooo....",
    "..orrro.orrro...",
    ".orhrrrorrrrRo..",
    ".orhrrrrrrrrRo..",
    ".orrrrrrrrrrRo..",
    "..orrrrrrrrRo...",
    "...orrrrrrRo....",
    "....orrrrRo.....",
    ".....orrRo......",
    "......oRo.......",
    ".......o........",
    "................",
    "................",
    "................",
]
HEART_EMPTY = [r.replace("r", "x").replace("R", "x").replace("h", "x") for r in HEART]
CLOCK = [
    "................",
    "................",
    "......oooo......",
    "....oocccco.....",
    "...occccccoo....",
    "...occcoccco....",
    "..occccocccco...",
    "..occccooocco...",
    "..occcccccccco..",
    "...occcccccco...",
    "...oocccccoo....",
    ".....oooooo.....",
    "................",
    "................",
    "................",
    "................",
]
for name, g in [("key", KEY), ("cookie", COOKIE), ("heart", HEART),
                ("heart_empty", HEART_EMPTY), ("clock", CLOCK)]:
    g = [(r + "." * 16)[:16] for r in g]
    grid(g).save(OUT / f"{name}.png")
# grey (locked) key for HUD
k = grid([(r + "." * 16)[:16] for r in KEY]).convert("LA").convert("RGBA")
k.save(OUT / "key_grey.png")

# ---------- tiles ----------
def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def floor_tile(seed):
    rnd = random.Random(seed)
    img = Image.new("RGBA", (16, 16), hexrgb("#f6ecd8") + (255,))
    px = img.load()
    for _ in range(4):
        x, y = rnd.randrange(1, 15), rnd.randrange(1, 15)
        px[x, y] = hexrgb("#e8d9bb") + (255,)
    return img


def hedge_tile(seed, flower=False):
    rnd = random.Random(seed)
    base, dark, light = hexrgb("#8fd19e"), hexrgb("#5aa66f"), hexrgb("#c4efc9")
    img = Image.new("RGBA", (16, 16), base + (255,))
    px = img.load()
    for x in range(16):
        px[x, 15] = dark + (255,)
        px[x, 14] = dark + (255,)
    for _ in range(9):  # leaf bumps
        x, y = rnd.randrange(1, 14), rnd.randrange(1, 12)
        px[x, y] = light + (255,)
        px[x + 1, y] = light + (255,)
        px[x, y + 1] = dark + (255,)
    if flower:
        x, y = rnd.randrange(3, 12), rnd.randrange(3, 10)
        for dx, dy in [(0, -1), (-1, 0), (1, 0), (0, 1)]:
            px[x + dx, y + dy] = hexrgb("#ff9ec0") + (255,)
        px[x, y] = hexrgb("#ffd45c") + (255,)
    return img


tiles = Image.new("RGBA", (16 * 6, 16), (0, 0, 0, 0))
tiles.paste(floor_tile(1), (0, 0))
tiles.paste(floor_tile(2), (16, 0))
tiles.paste(hedge_tile(3), (32, 0))
tiles.paste(hedge_tile(4), (48, 0))
tiles.paste(hedge_tile(5, flower=True), (64, 0))


def shade_floor_tile(seed):
    rnd = random.Random(seed)
    img = Image.new("RGBA", (16, 16), hexrgb("#6b5a82") + (255,))
    px = img.load()
    for _ in range(5):
        x, y = rnd.randrange(1, 15), rnd.randrange(1, 15)
        px[x, y] = hexrgb("#7d6b96") + (255,)
    return img


tiles.paste(shade_floor_tile(6), (80, 0))
tiles.save(OUT / "tiles.png")  # 0-1 floor, 2-4 hedge wall, 5 shade-forest floor

DOOR_CLOSED = [
    "....oooooooo....",
    "...obbbbbbbbo...",
    "..obbBbbbbBbbo..",
    "..obbBbbbbBbbo..",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbyYo.",
    ".obbbBbbbbBbYbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".obbbBbbbbBbbbo.",
    ".oBBBBBBBBBBBBo.",
    ".oooooooooooooo.",
]
DOOR_OPEN = [
    "....oooooooo....",
    "...ollllllllo...",
    "..olllllllllbo..",
    "..ollllllllllbo.",
    ".olllllllllllbo.",
    ".olllllllyllllbo",
    ".ollllllyyylllbo",
    ".olllllllyllllbo",
    ".ollllllllllllbo",
    ".ollllllllllllbo",
    ".ollllllllllllbo",
    ".ollllllllllllbo",
    ".ollllllllllllbo",
    ".ollllllllllllbo",
    ".oBBBBBBBBBBBBBo",
    ".ooooooooooooooo",
]
door = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
door.paste(grid([(r + "." * 16)[:16] for r in DOOR_CLOSED]), (0, 0))
door.paste(grid([(r + "." * 16)[:16] for r in DOOR_OPEN]), (16, 0))
door.save(OUT / "door.png")

# ---------- 황금 털실 공 (invincibility item), 2 frames: sparkle on / off ----------
YARN = [
    "................",
    "................",
    "........w.......",
    ".....ooooo......",
    "....oyyYyyo.....",
    "...oyYyyyYyo....",
    "...oyyYYyyyo....",
    "..oyYyyyYyyyo...",
    "..oyyYyyyYyyo...",
    "..oyyyYYyyYyo...",
    "...oYyyyYyyo....",
    "...oyyYyyyYo....",
    "....oyyyYyo.YY..",
    ".....ooooo...Y..",
    "..............Y.",
    "................",
]
YARN_B = [r.replace("w", ".") for r in YARN]
YARN_B[3] = ".....ooooo....w."
YARN_B[2] = "..............w."[:16]
yarn = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
yarn.paste(grid(YARN), (0, 0))
yarn.paste(grid([(r + "." * 16)[:16] for r in YARN_B]), (16, 0))
yarn.save(OUT / "yarn.png")

# ---------- traps: spike plate (down / warning / up), trap door (closed / cracking / open) ----------
def trap_frames():
    cream, ink = hexrgb("#f6ecd8"), hexrgb("#4a3550")
    metal, metal_d, steel = hexrgb("#b9b3c2"), hexrgb("#7f7790"), hexrgb("#eeeaf4")
    wood, wood_d, hole = hexrgb("#c98b5a"), hexrgb("#8a5a3a"), hexrgb("#160f22")
    frames = []

    def plate():
        im = Image.new("RGBA", (16, 16), cream + (255,))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, 14, 14], fill=metal + (255,), outline=ink + (255,))
        return im, d

    holes = [(4, 4), (8, 4), (12, 4), (4, 8), (8, 8), (12, 8), (4, 12), (8, 12), (12, 12)]
    # 0: spikes down
    im, d = plate()
    for x, y in holes:
        d.point((x, y), fill=metal_d + (255,))
    frames.append(im)
    # 1: warning — tips peeking out
    im, d = plate()
    for x, y in holes:
        d.point((x, y), fill=steel + (255,))
        d.point((x, y + 1), fill=metal_d + (255,))
    frames.append(im)
    # 2: spikes up
    im, d = plate()
    SPIKE = ["..o..", ".oho.", ".oso.", "ossso", "ooooo"]  # h = shine, s = steel
    col = {"o": ink, "s": steel, "h": (255, 255, 255)}
    px = im.load()
    for by in (2, 8):
        for bx in (2, 6, 10):
            if by == 8:
                bx += 0
            for yy, row in enumerate(SPIKE):
                for xx, ch in enumerate(row):
                    if ch != ".":
                        px[bx + xx, by + yy + 1] = col[ch] + (255,)
    frames.append(im)

    def hatch(cracks):
        im = Image.new("RGBA", (16, 16), cream + (255,))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, 14, 14], fill=wood + (255,), outline=ink + (255,))
        for x in (5, 10):
            d.line([(x, 2), (x, 13)], fill=wood_d + (255,))
        for x, y in [(2, 2), (13, 2), (2, 13), (13, 13)]:
            d.point((x, y), fill=metal + (255,))
        if cracks:
            d.line([(3, 6), (6, 8), (8, 7), (12, 10)], fill=ink + (255,))
            d.line([(7, 3), (8, 6)], fill=ink + (255,))
        return im
    # 3: closed, 4: cracking (warning)
    frames.append(hatch(False))
    frames.append(hatch(True))
    # 5: open hole
    im = Image.new("RGBA", (16, 16), cream + (255,))
    d = ImageDraw.Draw(im)
    d.rectangle([1, 1, 14, 14], fill=hole + (255,), outline=ink + (255,))
    d.line([(2, 2), (13, 2)], fill=wood_d + (255,))  # hatch edge
    d.rectangle([3, 4, 12, 12], fill=(5, 3, 10, 255))
    frames.append(im)
    out = Image.new("RGBA", (96, 16), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        out.paste(f, (i * 16, 0))
    return out


traps = trap_frames()
traps.save(OUT / "traps.png")  # 0-2 spike down/warn/up, 3-5 trap door closed/warn/open

# ---------- preview sheet (x6) ----------
S = 6
W, H = 16 * 8 * S, 16 * 7 * S
prev = Image.new("RGBA", (W, H), hexrgb("#f6ecd8") + (255,))
d = ImageDraw.Draw(prev)


def put(img, cx, cy):
    big = img.resize((img.width * S, img.height * S), Image.NEAREST)
    prev.alpha_composite(big, (cx * 16 * S, cy * 16 * S))


labels = ["down", "left", "right", "up"]
for r, frames in enumerate([down, left, right, up]):
    for c, f in enumerate(frames):
        put(f, c, r)
put(grid(DUST_A), 5, 0); put(grid(DUST_B), 6, 0)
for i, name in enumerate(["key", "cookie", "heart", "heart_empty"]):
    put(Image.open(OUT / f"{name}.png"), 4 + i, 2)
put(Image.open(OUT / "clock.png"), 5, 1); put(Image.open(OUT / "key_grey.png"), 6, 1)
# a little maze strip
for i in range(5):
    put(tiles.crop((32 + 16 * (i % 3), 0, 48 + 16 * (i % 3), 16)), i, 5)
    put(tiles.crop((16 * (i % 2), 0, 16 + 16 * (i % 2), 16)), i, 6)
put(right[1], 1, 6); put(grid(DUST_A), 3, 6)
put(door.crop((0, 0, 16, 16)), 5, 5); put(door.crop((16, 0, 32, 16)), 6, 5)
put(grid(ANGRY_A), 7, 0); put(grid(ANGRY_B), 7, 1)
for i in range(6):
    put(traps.crop((i * 16, 0, i * 16 + 16, 16)), 7 if i < 3 else 6, 2 + i if i < 3 else -1 + i)
put(Image.open(OUT / "cookie.png"), 2, 6); put(Image.open(OUT / "key.png"), 4, 6)
prev.save(OUT / "preview.png")
print("ok", sorted(p.name for p in OUT.iterdir()))
