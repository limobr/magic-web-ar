"""Draws the 'Moss and the Rumbly Storm' magic page.

The same code renders the printed page (render_page) and every frame of the
"come alive" video (render_frame), so frame 0 matches the print exactly.
Logical canvas is 1200x1600; we draw at SS x scale and downsample for anti-aliasing.
"""
import math
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1200, 1600
SS = 2  # supersampling

FONT_STORY = "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/CrimsonText-Regular.ttf"
FONT_STORY_IT = "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/CrimsonText-Italic.ttf"
FONT_TITLE = "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/CrimsonText-Bold.ttf"
FONT_BUBBLE = "/usr/share/fonts/truetype/google-fonts/ofl/comicrelief/ComicRelief-Bold.ttf"

# palette
INK = (58, 40, 32)
CREAM = (252, 244, 226)
PAPER = (247, 236, 212)
SKY_TOP = (150, 200, 235)
SKY_BOTTOM = (255, 222, 190)
HILL_BACK = (150, 196, 120)
HILL_FRONT = (104, 164, 92)
GRASS_DARK = (62, 120, 62)
BARK = (110, 76, 50)
LEAF = (70, 140, 80)
MOSS_SPINE = (96, 64, 42)
MOSS_SPINE2 = (130, 88, 56)
MOSS_FACE = (236, 200, 160)
OWL = (150, 110, 80)
OWL_BELLY = (226, 198, 160)

MOSS_C = (760, 900)     # hedgehog body centre (logical)
CLOUD_C = (720, 640)    # storm cloud centre
OWL_C = (250, 470)      # owl centre


def s(v):
    """scale logical -> supersampled"""
    return int(round(v * SS))


def pts(seq):
    return [(s(x), s(y)) for x, y in seq]


def font(path, size):
    return ImageFont.truetype(path, s(size))


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_col(c1, c2, t):
    return tuple(int(round(lerp(a, b, t))) for a, b in zip(c1, c2))


def ellipse(d, cx, cy, rx, ry, fill, outline=None, width=0):
    d.ellipse([s(cx - rx), s(cy - ry), s(cx + rx), s(cy + ry)], fill=fill,
              outline=outline, width=s(width) if width else 0)


def rot_rect(cx, cy, w, h, ang):
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    out = []
    for dx, dy in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]:
        out.append((cx + dx * ca - dy * sa, cy + dx * sa + dy * ca))
    return out


# ---------------------------------------------------------------- background

def draw_background():
    img = Image.new("RGB", (s(W), s(H)), CREAM)
    d = ImageDraw.Draw(img)
    rnd = random.Random(7)

    # sky gradient (inside border)
    top, bottom = 40, 1060
    for y in range(s(top), s(bottom)):
        t = (y - s(top)) / (s(bottom) - s(top))
        d.line([(s(40), y), (s(W - 40), y)], fill=lerp_col(SKY_TOP, SKY_BOTTOM, t))

    # soft background clouds
    for cx, cy, sc in [(180, 170, 1.0), (560, 120, 0.8), (1010, 210, 1.1), (900, 420, 0.7)]:
        for dx, dy, r in [(-60, 10, 45), (-20, -15, 60), (35, -5, 55), (80, 15, 40), (0, 20, 50)]:
            ellipse(d, cx + dx * sc, cy + dy * sc, r * sc, r * sc * 0.8, (255, 252, 246))

    # birds
    for bx, by in [(420, 250), (470, 280), (980, 330)]:
        d.arc([s(bx - 18), s(by - 10), s(bx), s(by + 10)], 200, 340, fill=INK, width=s(3))
        d.arc([s(bx), s(by - 10), s(bx + 18), s(by + 10)], 200, 340, fill=INK, width=s(3))

    # hills
    d.polygon(pts([(40, 820)] + [(x, 760 - 70 * math.sin((x - 40) / 260)) for x in range(40, W - 39, 10)]
                  + [(W - 40, 1060), (40, 1060)]), fill=HILL_BACK)
    d.polygon(pts([(40, 900)] + [(x, 880 - 40 * math.sin((x + 300) / 200)) for x in range(40, W - 39, 10)]
                  + [(W - 40, 1060), (40, 1060)]), fill=HILL_FRONT)

    # distant fence on back hill
    for x in range(820, 1150, 38):
        y = 760 - 70 * math.sin((x - 40) / 260)
        d.line(pts([(x, y - 4), (x, y - 34)]), fill=(150, 110, 80), width=s(4))
    d.line(pts([(820, 760 - 70 * math.sin(780 / 260) - 22), (1150, 760 - 70 * math.sin(1110 / 260) - 22)]),
           fill=(150, 110, 80), width=s(3))

    # oak tree (left)
    d.polygon(pts([(150, 1060), (180, 600), (240, 420), (300, 600), (320, 1060)]), fill=BARK)
    d.polygon(pts([(235, 520), (440, 540), (445, 560), (240, 570)]), fill=BARK)  # branch for owl
    for i in range(14):  # bark lines
        x = 190 + i * 9
        d.line(pts([(x, 1050), (x + rnd.randint(-8, 8), 640)]), fill=(90, 60, 40), width=s(2))
    for cx, cy, r in [(130, 300, 120), (260, 200, 140), (380, 300, 110), (220, 360, 110), (60, 420, 80),
                      (420, 410, 70)]:
        ellipse(d, cx, cy, r, r * 0.85, LEAF)
    for _ in range(260):  # leaf texture
        x, y = rnd.randint(45, 480), rnd.randint(80, 470)
        if (x - 240) ** 2 / 260 ** 2 + (y - 300) ** 2 / 200 ** 2 < 1:
            c = rnd.choice([(52, 116, 66), (96, 168, 96), (40, 100, 58)])
            ellipse(d, x, y, 9, 6, c)
    for _ in range(10):  # acorns
        x, y = rnd.randint(80, 440), rnd.randint(180, 450)
        ellipse(d, x, y + 5, 8, 10, (170, 120, 60))
        ellipse(d, x, y - 3, 10, 6, (100, 70, 40))

    # owl body (eyes drawn per frame)
    ox, oy = OWL_C
    ellipse(d, ox, oy, 62, 78, OWL)
    ellipse(d, ox, oy + 18, 42, 52, OWL_BELLY)
    for i in range(3):  # belly feathers
        for j in range(3):
            fx, fy = ox - 22 + j * 22, oy + 4 + i * 20
            d.arc([s(fx - 9), s(fy - 6), s(fx + 9), s(fy + 8)], 20, 160, fill=(170, 130, 90), width=s(2))
    d.polygon(pts([(ox - 48, oy - 60), (ox - 62, oy - 98), (ox - 24, oy - 70)]), fill=OWL)  # ear tufts
    d.polygon(pts([(ox + 48, oy - 60), (ox + 62, oy - 98), (ox + 24, oy - 70)]), fill=OWL)
    d.polygon(pts([(ox - 8, oy - 22), (ox + 8, oy - 22), (ox, oy - 6)]), fill=(232, 150, 50))
    for fx in (ox - 18, ox + 18):  # feet
        for k in (-6, 0, 6):
            d.line(pts([(fx, oy + 70), (fx + k, oy + 84)]), fill=(232, 150, 50), width=s(4))
    # spectacles
    d.line(pts([(ox - 14, oy - 40), (ox + 14, oy - 40)]), fill=INK, width=s(3))

    # meadow foreground
    d.rectangle([s(40), s(960), s(W - 40), s(1060)], fill=HILL_FRONT)
    for _ in range(1400):  # grass blades
        x = rnd.uniform(42, W - 42)
        y = rnd.uniform(900, 1058)
        if y < 880 - 40 * math.sin((x + 300) / 200) + 10:
            continue
        h = rnd.uniform(10, 26)
        c = rnd.choice([GRASS_DARK, (84, 146, 74), (124, 184, 100)])
        d.line(pts([(x, y), (x + rnd.uniform(-6, 6), y - h)]), fill=c, width=s(2))

    # flowers
    for _ in range(46):
        x = rnd.uniform(60, W - 60)
        y = rnd.uniform(930, 1045)
        if 600 < x < 940 and y < 1030:
            continue
        petal = rnd.choice([(250, 140, 170), (255, 220, 90), (255, 255, 255), (180, 150, 240), (255, 160, 110)])
        r = rnd.uniform(6, 11)
        for k in range(5):
            a = k * 2 * math.pi / 5
            ellipse(d, x + math.cos(a) * r, y + math.sin(a) * r, r * 0.7, r * 0.7, petal)
        ellipse(d, x, y, r * 0.55, r * 0.55, (240, 180, 40))

    # toadstools
    for tx, ty, sc in [(1080, 1010, 1.0), (1130, 1035, 0.6), (540, 1030, 0.7)]:
        d.rectangle([s(tx - 10 * sc), s(ty - 30 * sc), s(tx + 10 * sc), s(ty)], fill=(250, 240, 220))
        d.pieslice([s(tx - 40 * sc), s(ty - 62 * sc), s(tx + 40 * sc), s(ty - 2 * sc)], 180, 360, fill=(220, 60, 60))
        for dx, dy in [(-20, -42), (6, -50), (22, -38)]:
            ellipse(d, tx + dx * sc, ty + dy * sc, 6 * sc, 5 * sc, (255, 255, 255))

    # tumbled blocks
    block_font = font(FONT_TITLE, 34)
    blocks = [(420, 1012, -12, (232, 92, 80), "A"), (488, 1022, 8, (90, 150, 220), "B"),
              (560, 975, 28, (250, 196, 70), "C"), (395, 958, -38, (130, 196, 110), "D"),
              (470, 952, 15, (190, 120, 210), "E"), (620, 1030, -5, (255, 150, 90), "F")]
    for bx, by, ang, col, letter in blocks:
        poly = rot_rect(bx, by, 62, 62, ang)
        d.polygon(pts(poly), fill=col, outline=INK, width=s(3))
        inner = rot_rect(bx, by, 44, 44, ang)
        d.polygon(pts(inner), outline=(255, 255, 255), width=s(2))
        tw = d.textlength(letter, font=block_font)
        d.text((s(bx) - tw / 2, s(by) - s(22)), letter, font=block_font, fill=INK)

    # clip anything that spilled outside the picture frame
    d.rectangle([0, 0, s(W), s(40) - 1], fill=CREAM)
    d.rectangle([0, 0, s(40) - 1, s(H)], fill=CREAM)
    d.rectangle([s(W - 40) + 1, 0, s(W), s(H)], fill=CREAM)
    d.rectangle([0, s(1060) + 1, s(W), s(H)], fill=CREAM)

    # ink outline of the picture area
    d.rectangle([s(40), s(40), s(W - 40), s(1060)], outline=INK, width=s(4))

    # decorative border dots and leaves
    for x in range(60, W - 40, 40):
        for y in (20, H - 20):
            ellipse(d, x, y, 5, 5, (196, 140, 110))
    for y in range(60, H - 40, 40):
        for x in (20, W - 20):
            ellipse(d, x, y, 5, 5, (196, 140, 110))
    for cx, cy in [(20, 20), (W - 20, 20), (20, H - 20), (W - 20, H - 20)]:
        for a in range(0, 360, 60):
            r = math.radians(a)
            ellipse(d, cx + math.cos(r) * 9, cy + math.sin(r) * 9, 6, 6, (110, 160, 100))

    # text panel
    d.rectangle([s(40), s(1080), s(W - 40), s(H - 40)], fill=PAPER, outline=INK, width=s(3))
    f = font(FONT_STORY, 40)
    fi = font(FONT_STORY_IT, 40)
    lines = [
        (f, "When Moss's tall block tower tumbled down, a rumbly"),
        (f, "storm grew inside his tummy. It grumbled. It thundered."),
        (f, "It wanted to stomp!"),
        (fi, "“Grandmother Owl,” whispered Moss, “how do I make"),
        (fi, "the storm go quiet?”"),
        (f, "Grandmother Owl fluffed her feathers and smiled."),
        (f, "“Let's try my breathing trick,” she said."),
    ]
    y = 1102
    for i, (ff, line) in enumerate(lines):
        if i in (3, 5):
            y += 12
        d.text((s(90), s(y)), line, font=ff, fill=INK)
        y += 51
    pf = font(FONT_STORY, 30)
    d.text((s(W / 2) - d.textlength("7", font=pf) / 2, s(H - 92)), "7", font=pf, fill=INK)
    # small swirl ornaments
    for ox_ in (W / 2 - 60, W / 2 + 60):
        d.arc([s(ox_ - 22), s(H - 86), s(ox_ + 22), s(H - 62)], 0, 300, fill=(196, 140, 110), width=s(3))
    return img


# ---------------------------------------------------------------- animated parts

def draw_owl_eyes(d, blink=0.0, look=0.0):
    ox, oy = OWL_C
    for ex in (ox - 24, ox + 24):
        ey = oy - 40
        ellipse(d, ex, ey, 22, 22, (255, 255, 255), outline=INK, width=3)
        if blink < 0.9:
            ellipse(d, ex + look * 6, ey + 2, 10, 10 * (1 - blink), INK)
            ellipse(d, ex + look * 6 + 3, ey - 2, 3, 3, (255, 255, 255))
        if blink > 0:
            d.pieslice([s(ex - 22), s(ey - 22), s(ex + 22), s(ey + 22)], 180, 360, fill=OWL)
            if blink > 0.5:
                d.rectangle([s(ex - 22), s(ey - 1), s(ex + 22), s(ey - 1 + 22 * (blink - 0.5) * 2)], fill=OWL)
            d.line(pts([(ex - 20, ey + 22 * max(0, blink - 0.5) * 2), (ex + 20, ey + 22 * max(0, blink - 0.5) * 2)]),
                   fill=INK, width=s(3))
    d.line(pts([(ox - 2, oy - 40), (ox + 2, oy - 40)]), fill=INK, width=s(3))


def draw_moss(d, blink=0.0, mouth="frown", talk=0.0, bob=0.0, cheeks=0.0):
    cx, cy = MOSS_C
    cy = cy + bob
    rx, ry = 150, 108
    # feet
    for fx in (cx - 70, cx + 60):
        ellipse(d, fx, cy + ry - 6, 26, 14, (90, 60, 40))
    # spines: layered triangles around the back
    rnd = random.Random(3)
    for layer, (scale, col) in enumerate([(1.38, MOSS_SPINE), (1.28, MOSS_SPINE2), (1.16, MOSS_SPINE)]):
        for a in range(150, 395, 9):
            a2 = a + rnd.uniform(-3, 3) + layer * 4
            r1, r2 = math.radians(a2 - 5), math.radians(a2 + 5)
            rm = math.radians(a2)
            b1 = (cx + rx * math.cos(r1), cy + ry * math.sin(r1))
            b2 = (cx + rx * math.cos(r2), cy + ry * math.sin(r2))
            tip = (cx + rx * scale * math.cos(rm), cy + ry * scale * math.sin(rm))
            d.polygon(pts([b1, tip, b2]), fill=col, outline=(70, 46, 30))
    ellipse(d, cx, cy, rx, ry, MOSS_SPINE2)
    # spine texture strokes on body
    for _ in range(40):
        a = math.radians(rnd.uniform(160, 380))
        rr = rnd.uniform(0.4, 0.95)
        x, y = cx + rx * rr * math.cos(a), cy + ry * rr * math.sin(a)
        if x > cx + 40:
            continue
        d.line(pts([(x, y), (x - 10 * math.cos(a) * -1, y - 10 * math.sin(a) * -1)]), fill=(80, 52, 34), width=s(3))
    # face / belly
    ellipse(d, cx + 70, cy + 20, 95, 82, MOSS_FACE)
    d.polygon(pts([(cx + 120, cy - 20), (cx + 205, cy + 18), (cx + 125, cy + 60)]), fill=MOSS_FACE)  # snout
    ellipse(d, cx + 205, cy + 18, 15, 13, INK)  # nose
    ellipse(d, cx + 200, cy + 13, 4, 3, (255, 255, 255))
    ellipse(d, cx + 40, cy - 52, 22, 20, MOSS_FACE, outline=(200, 160, 120), width=2)  # ear
    ellipse(d, cx + 40, cy - 52, 11, 10, (240, 170, 160))
    # eye
    ex, ey = cx + 112, cy - 8
    if blink < 0.85:
        ellipse(d, ex, ey, 15, 17 * (1 - blink), INK)
        ellipse(d, ex + 4, ey - 6 * (1 - blink), 5, 5 * (1 - blink), (255, 255, 255))
    else:
        d.arc([s(ex - 15), s(ey - 8), s(ex + 15), s(ey + 10)], 20, 160, fill=INK, width=s(4))
    # brow
    if mouth == "frown":
        d.line(pts([(ex - 20, ey - 30), (ex + 16, ey - 22)]), fill=INK, width=s(4))
    # cheek blush
    ellipse(d, cx + 135, cy + 34, 20, 12, lerp_col((240, 170, 150), (250, 130, 140), cheeks))
    # mouth
    mx, my = cx + 160, cy + 50
    if talk > 0.05:
        ellipse(d, mx, my + 2, 14, 4 + 12 * talk, (120, 40, 50), outline=INK, width=3)
        ellipse(d, mx, my + 4 + 6 * talk, 7, 3 + 4 * talk, (240, 120, 130))
    elif mouth == "frown":
        d.arc([s(mx - 18), s(my), s(mx + 18), s(my + 22)], 200, 340, fill=INK, width=s(4))
    else:
        d.arc([s(mx - 20), s(my - 18), s(mx + 20), s(my + 12)], 20, 160, fill=INK, width=s(4))


def draw_storm(d, calm=0.0, rumble=0.0, t=0.0):
    cx, cy = CLOUD_C
    sc = lerp(1.0, 0.45, calm)
    jx = math.sin(t * 40) * 4 * rumble
    jy = math.cos(t * 33) * 3 * rumble
    cx, cy = cx + jx, cy + jy
    col = lerp_col((130, 130, 150), (255, 255, 255), calm)
    if calm < 0.95:
        # lightning + rain fade out with calm
        a = 1 - calm
        if a > 0.05:
            bolt = [(cx - 10, cy + 40), (cx + 12, cy + 40), (cx - 2, cy + 80), (cx + 18, cy + 80),
                    (cx - 18, cy + 140), (cx - 4, cy + 92), (cx - 22, cy + 92)]
            bolt = [(x, cy + 40 + (y - cy - 40) * a) for x, y in bolt]
            d.polygon(pts(bolt), fill=(255, 214, 70), outline=INK)
            for k, dx in enumerate((-70, -40, 40, 70)):
                y0 = cy + 50
                d.line(pts([(cx + dx * sc, y0), (cx + dx * sc - 6, y0 + 30 * a)]), fill=(90, 140, 210), width=s(4))
    for dx, dy, r in [(-70, 10, 42), (-30, -20, 55), (25, -28, 58), (72, 0, 44), (0, 18, 50)]:
        ellipse(d, cx + dx * sc, cy + dy * sc, r * sc, r * sc * 0.85, col, outline=INK if calm < 0.6 else None,
                width=3)
    for dx, dy, r in [(-70, 10, 40), (-30, -20, 53), (25, -28, 56), (72, 0, 42), (0, 18, 48)]:
        ellipse(d, cx + dx * sc, cy + dy * sc, r * sc, r * sc * 0.85, col)
    if calm < 0.5:  # grumpy face on cloud
        f = 1 - calm * 2
        d.arc([s(cx - 22), s(cy + 2), s(cx + 22), s(cy + 26)], 200, 340, fill=INK, width=s(3))
        d.line(pts([(cx - 30, cy - 18 - 4 * f), (cx - 12, cy - 12)]), fill=INK, width=s(3))
        d.line(pts([(cx + 30, cy - 18 - 4 * f), (cx + 12, cy - 12)]), fill=INK, width=s(3))
    # rumble marks
    if rumble > 0.05:
        for side in (-1, 1):
            x0 = cx + side * 120 * sc
            for k in range(3):
                d.arc([s(x0 - 10 + side * k * 12), s(cy - 30 + k * 20), s(x0 + 10 + side * k * 12),
                       s(cy - 10 + k * 20)], 270 if side > 0 else 90, 90 if side > 0 else 270, fill=INK, width=s(3))


def draw_sun(d, amt, t):
    if amt <= 0:
        return
    cx, cy = CLOUD_C[0] + 40, CLOUD_C[1] - 30
    r = 46 * amt
    for k in range(12):
        a = k * math.pi / 6 + t * 0.6
        d.line(pts([(cx + math.cos(a) * (r + 10), cy + math.sin(a) * (r + 10)),
                    (cx + math.cos(a) * (r + 32 * amt), cy + math.sin(a) * (r + 32 * amt))]),
               fill=(255, 190, 40), width=s(6))
    ellipse(d, cx, cy, r, r, (255, 214, 70), outline=(230, 150, 30), width=4)
    if amt > 0.7:
        d.arc([s(cx - 16), s(cy - 4), s(cx + 16), s(cy + 18)], 20, 160, fill=INK, width=s(3))
        ellipse(d, cx - 13, cy - 10, 4, 5, INK)
        ellipse(d, cx + 13, cy - 10, 4, 5, INK)


def wrap(d, text, f, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if d.textlength(trial, font=f) <= s(maxw):
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_bubble(d, text, alpha, anchor_tail=(850, 770), box=(560, 80, 1140, 330)):
    if alpha <= 0 or not text:
        return
    x0, y0, x1, y1 = box
    pop = 0.85 + 0.15 * min(1, alpha)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    x0, x1 = cx - (cx - x0) * pop, cx + (x1 - cx) * pop
    y0, y1 = cy - (cy - y0) * pop, cy + (y1 - cy) * pop
    tx, ty = anchor_tail
    d.polygon(pts([(cx - 10, y1 - 10), (cx + 60, y1 - 10), (tx, ty)]), fill=(255, 255, 255), outline=INK,
              width=s(4))
    d.rounded_rectangle([s(x0), s(y0), s(x1), s(y1)], radius=s(40), fill=(255, 255, 255), outline=INK,
                        width=s(4))
    d.polygon(pts([(cx - 6, y1 - 14), (cx + 56, y1 - 14), (cx + 30, y1 + 6)]), fill=(255, 255, 255))
    f = font(FONT_BUBBLE, 40 * pop)
    lines = wrap(d, text, f, (x1 - x0) - 60)
    lh = 50 * pop
    ty0 = cy - lh * len(lines) / 2
    for i, line in enumerate(lines):
        tw = d.textlength(line, font=f)
        d.text((s(cx) - tw / 2, s(ty0 + i * lh)), line, font=f, fill=INK)


def draw_breath(d, phase, label, t):
    """phase 0..1 = size of the breathing circle; label shown underneath."""
    cx, cy = 600, 300
    r = lerp(50, 150, phase)
    for k in range(4, 0, -1):
        rr = r + k * 12
        ellipse(d, cx, cy, rr, rr, lerp_col((255, 240, 200), (255, 255, 255), k / 5))
    ellipse(d, cx, cy, r, r, (255, 236, 170), outline=(240, 170, 60), width=5)
    f = font(FONT_BUBBLE, 46)
    tw = d.textlength(label, font=f)
    d.text((s(cx) - tw / 2, s(cy) - s(28)), label, font=f, fill=INK)
    # flower (left) and candle (right)
    fx, fy = 300, 300
    glow_f = 1.0 if "flower" in label.lower() or "in" == label.lower().split()[-1] else 0.4
    for k in range(6):
        a = k * math.pi / 3 + t * 0.5 * glow_f
        ellipse(d, fx + math.cos(a) * 26, fy + math.sin(a) * 26, 20, 20, lerp_col((255, 255, 255), (250, 140, 170), glow_f))
    ellipse(d, fx, fy, 16, 16, (240, 180, 40))
    d.line(pts([(fx, fy + 40), (fx, fy + 110)]), fill=GRASS_DARK, width=s(6))
    ellipse(d, fx + 18, fy + 80, 16, 7, GRASS_DARK)
    kx, ky = 900, 300
    d.rectangle([s(kx - 18), s(ky - 10), s(kx + 18), s(ky + 110)], fill=(250, 250, 255), outline=INK, width=s(3))
    for k in range(4):
        d.line(pts([(kx - 18, ky + 10 + k * 25), (kx + 18, ky + 22 + k * 25)]), fill=(240, 120, 140), width=s(5))
    d.line(pts([(kx, ky - 10), (kx, ky - 24)]), fill=INK, width=s(3))
    blowing = "candle" in label.lower()
    flick = 1 - (phase if blowing else 0)  # flame shrinks as you blow
    lean = 14 * (1 - flick) if blowing else math.sin(t * 9) * 2
    if flick > 0.08:
        fh = 34 * flick + 4
        d.polygon(pts([(kx - 10 * flick, ky - 26), (kx + 10 * flick, ky - 26), (kx + lean, ky - 26 - fh)]),
                  fill=(255, 170, 40))
        ellipse(d, kx, ky - 30, 9 * flick, 10 * flick, (255, 220, 90))
    else:
        for k in range(3):  # little smoke curl
            d.arc([s(kx - 8 + k * 5), s(ky - 50 - k * 16), s(kx + 8 + k * 5), s(ky - 34 - k * 16)], 90, 270,
                  fill=(160, 160, 170), width=s(3))


def draw_sparkles(d, t, amt):
    if amt <= 0:
        return
    rnd = random.Random(11)
    for _ in range(14):
        x, y = rnd.uniform(560, 1120), rnd.uniform(480, 1000)
        ph = rnd.uniform(0, 6.28)
        r = (8 + 10 * (0.5 + 0.5 * math.sin(t * 5 + ph))) * amt
        c = (255, 230, 120)
        d.polygon(pts([(x, y - r), (x + r * 0.3, y - r * 0.3), (x + r, y), (x + r * 0.3, y + r * 0.3),
                       (x, y + r), (x - r * 0.3, y + r * 0.3), (x - r, y), (x - r * 0.3, y - r * 0.3)]), fill=c)


# ---------------------------------------------------------------- timeline

DURATION = 36.0

BUBBLES = [
    (4.0, 9.0, "Hi! I'm Moss. My tower fell down… and now I have a rumbly storm inside."),
    (9.0, 14.0, "Grandmother Owl taught me a trick. Will you try it with me?"),
    (28.5, 35.5, "My storm is all calm now. You can use this trick any time!"),
]
BREATH_START, BREATH_LEN, BREATHS = 14.0, 4.6, 3


def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def state_at(t):
    st = dict(moss_blink=0.0, owl_blink=0.0, owl_look=0.0, mouth="frown", talk=0.0, bob=0.0, cheeks=0.0,
              calm=0.0, rumble=0.0, sun=0.0, bubble=None, bubble_a=0.0, breath=None, sparkles=0.0)
    # blinks
    for bt in (3.0, 7.5, 12.6, 20.0, 30.0, 33.5):
        dt = abs(t - bt)
        if dt < 0.15:
            st["moss_blink"] = 1 - dt / 0.15
    for bt in (10.5, 11.0, 24.0, 32.0):
        dt = abs(t - bt)
        if dt < 0.18:
            st["owl_blink"] = 1 - dt / 0.18
    if 9 < t < 14:
        st["owl_look"] = smooth((t - 9) / 0.6)
    # rumble before breathing
    if 2 < t < 14:
        st["rumble"] = smooth((t - 2) / 0.5) * (1 - smooth((t - 13) / 1.0))
    # bubbles + talking
    for t0, t1, text in BUBBLES:
        if t0 <= t < t1:
            st["bubble"] = text
            st["bubble_a"] = min(smooth((t - t0) / 0.35), 1 - smooth((t - (t1 - 0.3)) / 0.3))
            if t < t1 - 1.2:
                st["talk"] = 0.5 + 0.5 * math.sin((t - t0) * 14) if (t - t0) > 0.3 else 0
    # breathing
    bend = BREATH_START + BREATH_LEN * BREATHS
    if BREATH_START <= t < bend:
        k = int((t - BREATH_START) // BREATH_LEN)
        u = ((t - BREATH_START) % BREATH_LEN) / BREATH_LEN
        if u < 0.5:
            phase, label = smooth(u / 0.5), "Smell the flower…"
        else:
            phase, label = 1 - smooth((u - 0.5) / 0.5), "…blow out the candle"
        st["breath"] = (phase if u < 0.5 else smooth((u - 0.5) / 0.5), label if u < 0.5 else label)
        if u >= 0.5:  # for candle, pass blow progress
            st["breath"] = (smooth((u - 0.5) / 0.5), label)
            st["breath_circle"] = 1 - smooth((u - 0.5) / 0.5)
        else:
            st["breath_circle"] = smooth(u / 0.5)
        st["calm"] = min(1.0, (k + smooth(u)) / BREATHS) * 0.85
        st["bob"] = -6 * st["breath_circle"]
        st["mouth"] = "neutral" if k >= 1 else "frown"
    elif t >= bend:
        st["calm"] = 0.85 + 0.15 * smooth((t - bend) / 1.0)
        st["sun"] = smooth((t - bend - 0.3) / 1.0)
        st["mouth"] = "smile"
        st["cheeks"] = smooth((t - bend) / 1.0)
        st["sparkles"] = smooth((t - bend) / 0.8)
    if t > 14 and t < BREATH_START + 0.5:
        st["breath_fade"] = smooth((t - 14) / 0.5)
    return st


def render_frame(bg, t):
    img = bg.copy()
    d = ImageDraw.Draw(img)
    st = state_at(t)
    draw_sun(d, st["sun"], t)
    draw_storm(d, st["calm"], st["rumble"], t)
    draw_owl_eyes(d, st["owl_blink"], st["owl_look"])
    draw_moss(d, st["moss_blink"], st["mouth"], st["talk"], st["bob"], st["cheeks"])
    draw_sparkles(d, t, st["sparkles"])
    if st["breath"]:
        prog, label = st["breath"]
        circle = st.get("breath_circle", 0.5)
        # draw_breath uses phase for circle size and candle blow progress
        draw_breath_combined(d, circle, prog, label, t)
    if st["bubble"]:
        draw_bubble(d, st["bubble"], st["bubble_a"])
    return img.resize((W, H), Image.LANCZOS)


def draw_breath_combined(d, circle, prog, label, t):
    cx, cy = 600, 300
    r = lerp(50, 150, circle)
    for k in range(4, 0, -1):
        rr = r + k * 12
        ellipse(d, cx, cy, rr, rr, lerp_col((214, 204, 250), (240, 236, 255), k / 5))
    ellipse(d, cx, cy, r, r, (190, 176, 245), outline=(120, 100, 200), width=5)
    ellipse(d, cx - r * 0.3, cy - r * 0.35, r * 0.18, r * 0.12, (236, 230, 255))
    # cards behind flower and candle
    for px in (300, 900):
        ellipse(d, px, 330, 95, 120, (255, 255, 255), outline=INK, width=4)
    # label box below circle
    f = font(FONT_BUBBLE, 46)
    tw = d.textlength(label, font=f)
    bx0, bx1 = s(cx) - tw / 2 - s(30), s(cx) + tw / 2 + s(30)
    d.rounded_rectangle([bx0, s(480), bx1, s(550)], radius=s(30), fill=(255, 255, 255), outline=INK, width=s(4))
    d.text((s(cx) - tw / 2, s(488)), label, font=f, fill=INK)
    inhale = label.startswith("Smell")
    # flower
    fx, fy = 300, 290
    g = 1.0 if inhale else 0.45
    for k in range(6):
        a = k * math.pi / 3 + t * 0.6
        rr = 26 + (8 * circle if inhale else 0)
        ellipse(d, fx + math.cos(a) * rr, fy + math.sin(a) * rr, 20, 20,
                lerp_col((235, 225, 230), (250, 140, 170), g))
    ellipse(d, fx, fy, 16, 16, (240, 180, 40))
    d.line(pts([(fx, fy + 40), (fx, fy + 120)]), fill=GRASS_DARK, width=s(6))
    ellipse(d, fx + 18, fy + 85, 16, 7, GRASS_DARK)
    # candle
    kx, ky = 900, 300
    d.rectangle([s(kx - 18), s(ky - 10), s(kx + 18), s(ky + 110)], fill=(250, 250, 255), outline=INK, width=s(3))
    for k in range(4):
        d.line(pts([(kx - 18, ky + 10 + k * 25), (kx + 18, ky + 22 + k * 25)]), fill=(240, 120, 140), width=s(5))
    d.line(pts([(kx, ky - 10), (kx, ky - 24)]), fill=INK, width=s(3))
    flick = 1.0 if inhale else 1 - prog
    lean = math.sin(t * 9) * 2 if inhale else 16 * prog
    if flick > 0.1:
        fh = 34 * flick + 6
        d.polygon(pts([(kx - 10 * flick, ky - 26), (kx + 10 * flick, ky - 26), (kx + lean, ky - 26 - fh)]),
                  fill=(255, 170, 40))
        ellipse(d, kx + lean * 0.3, ky - 32, 8 * flick, 9 * flick, (255, 220, 90))
    else:
        for k in range(3):
            d.arc([s(kx - 8 + k * 5), s(ky - 50 - k * 16), s(kx + 8 + k * 5), s(ky - 34 - k * 16)], 90, 270,
                  fill=(160, 160, 170), width=s(3))


def render_page(bg):
    return render_frame(bg, 0.0)
