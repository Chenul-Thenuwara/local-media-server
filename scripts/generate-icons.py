"""Renders the Cineora "Dawn" logo to the PNG and ICO files the app ships.

The vector sources are frontend/public/logo.svg (the mark) and favicon.svg (mark on its
tile); this draws the same geometry with Pillow, at 4x and downsampled, so no SVG renderer
is needed. Run from the repository root:  python scripts/generate-icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "frontend" / "public"
ASSETS = ROOT / "assets"

# Geometry in a 512-unit square (matches logo.svg)
BANDS = [(56, 126), (136, 198), (212, 266), (284, 332), (354, 396), (422, 456)]
SUN = (256, 256, 200)
PLAY = [(206, 166), (206, 346), (362, 256)]
PLAY_ROUND = 28
STOPS = [(0.0, (0x2E, 0x9B, 0xFF)), (0.5, (0x7B, 0x61, 0xFF)), (1.0, (0xE0, 0x4C, 0xF5))]
TILE_TOP, TILE_BOTTOM = (0x15, 0x13, 0x1F), (0x07, 0x07, 0x0B)
SS = 4  # supersampling


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient_color(t):
    for (t0, c0), (t1, c1) in zip(STOPS, STOPS[1:]):
        if t <= t1:
            return lerp(c0, c1, (t - t0) / (t1 - t0))
    return STOPS[-1][1]


def vertical_gradient(size, color_at):
    img = Image.new("RGB", (1, size))
    for y in range(size):
        img.putpixel((0, y), color_at(y / (size - 1)))
    return img.resize((size, size))


def render_mark(px):
    """The mark alone on transparency, px square."""
    s = px * SS
    k = s / 512
    alpha = Image.new("L", (s, s), 0)
    d = ImageDraw.Draw(alpha)
    for top, bottom in BANDS:
        d.rectangle([0, top * k, s, bottom * k], fill=255)
    sun = Image.new("L", (s, s), 0)
    cx, cy, r = SUN
    ImageDraw.Draw(sun).ellipse([(cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k], fill=255)
    alpha = Image.composite(alpha, Image.new("L", (s, s), 0), sun)
    # Cut the play button out, with rounded corners
    # (the triangle grown by PLAY_ROUND/2 with round corners, as the SVG's round-joined stroke)
    d = ImageDraw.Draw(alpha)
    pts = [(x * k, y * k) for x, y in PLAY]
    half = PLAY_ROUND * k / 2
    d.polygon(pts, fill=0)
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
        nx, ny = -(y2 - y1) / length * half, (x2 - x1) / length * half
        d.polygon([(x1 + nx, y1 + ny), (x2 + nx, y2 + ny), (x2 - nx, y2 - ny), (x1 - nx, y1 - ny)], fill=0)
    for x, y in pts:
        d.ellipse([x - half, y - half, x + half, y + half], fill=0)

    # Gradient spans the band area (y 56..456), like the SVG
    def color_at(t):
        y = t * 512
        return gradient_color(min(max((y - 56) / 400, 0), 1))

    mark = vertical_gradient(s, color_at).convert("RGBA")
    mark.putalpha(alpha)
    return mark.resize((px, px), Image.LANCZOS)


def render_tile(px, mark_scale=0.72, rounded=True):
    """App icon: the mark on a dark tile."""
    s = px * SS
    tile = vertical_gradient(s, lambda t: lerp(TILE_TOP, TILE_BOTTOM, t)).convert("RGBA")
    if rounded:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=round(s * 112 / 512), fill=255)
        tile.putalpha(mask)
    m = round(s * mark_scale)
    mark = render_mark(m // SS).resize((m, m), Image.LANCZOS)
    tile.alpha_composite(mark, ((s - m) // 2, (s - m) // 2))
    return tile.resize((px, px), Image.LANCZOS)


def main():
    ASSETS.mkdir(exist_ok=True)
    render_mark(512).save(PUBLIC / "logo.png")
    render_tile(64).save(PUBLIC / "favicon.png")
    render_tile(192).save(PUBLIC / "icon-192.png")
    render_tile(512).save(PUBLIC / "icon-512.png")
    # Home-screen icons are masked by the OS: full-bleed square, mark kept in the safe zone
    render_tile(180, mark_scale=0.66, rounded=False).convert("RGB").save(PUBLIC / "apple-touch-icon.png")
    render_tile(512, mark_scale=0.6, rounded=False).save(PUBLIC / "icon-maskable-512.png")
    big = render_tile(1024)
    big.save(ASSETS / "icon.png")
    big.save(ASSETS / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print("Icons written to frontend/public and assets/")


if __name__ == "__main__":
    main()
