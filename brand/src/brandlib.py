"""Shared pieces for the brand build: the name, colours read from app/tokens.css, the mark geometry and the outlined wordmark.

Rename the product by changing NAME (and TAGLINE if needed) and running build.py again.
Needs: fonttools, brotli, uharfbuzz (pip install fonttools brotli uharfbuzz).
"""
import io, math, re
from pathlib import Path

NAME = "Relay"
TAGLINE = "Answers, not access."

SRC = Path(__file__).resolve().parent
BRAND = SRC.parent
REPO = BRAND.parent
FONT_SANS = SRC / "fonts" / "HostGrotesk-latin.woff2"
FONT_MONO = SRC / "fonts" / "AtkinsonHyperlegibleMono-latin.woff2"


# ---------- colour ----------
def oklch_to_srgb(L, C, h):
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s_ = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    lin = (4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
           -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
           -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_)
    return lin


def _gamma(v):
    v = min(1.0, max(0.0, v))
    return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


def to_hex(L, C, h):
    """oklch to sRGB hex. Out-of-gamut colours are brought in by lowering chroma, keeping lightness and hue."""
    c = C
    for _ in range(60):
        lin = oklch_to_srgb(L, c, h)
        if all(-0.0005 <= v <= 1.0005 for v in lin):
            break
        c *= 0.98
    return "#" + "".join(f"{round(_gamma(v) * 255):02X}" for v in lin), abs(c - C) > 1e-9


def luminance(hexv):
    def lin(u):
        u /= 255
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4
    r, g, b = (int(hexv[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast(fg, bg):
    a, b = luminance(fg), luminance(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def read_tokens():
    """Colours from app/tokens.css: {'light': {name: (oklch string, hex)}, 'dark': {...}}."""
    css = (REPO / "app" / "tokens.css").read_text()
    root = css[css.index(":root"):css.index(".paper")]
    dark = css[css.index(".graphite {"):]
    out = {}
    for key, block in (("light", root), ("dark", dark)):
        d = {}
        for name, L, C, h in re.findall(r"--color-([\w-]+):\s*oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)", block):
            hx, clipped = to_hex(float(L) / 100, float(C), float(h))
            d[name] = {"oklch": f"oklch({L}% {C} {h})", "hex": hx, "clipped": clipped}
        out[key] = d
    return out, root


# ---------- the mark ----------
# Drawn on a 20 by 20 grid, like the icons. A rounded rectangle (the data), a vertical line (the boundary), a dot (the answer).
MARK = dict(rx=1.75, ry=3.5, rw=7, rh=13, rr=2.25, lx=11.75, ly1=2, ly2=18, cx=16.5, cy=10, cr=2.5, sw=1.5)
# For 16 to 24 px: heavier strokes, a bigger dot.
MARK_SMALL = dict(rx=2, ry=4, rw=6.5, rh=12, rr=2, lx=11.75, ly1=2.5, ly2=17.5, cx=16.5, cy=10, cr=2.75, sw=2)


def mark_body(ink, amber, g=MARK, dx=0, dy=0, scale=1):
    t = f' transform="translate({dx} {dy}) scale({scale})"' if (dx or dy or scale != 1) else ""
    return (f'<g{t} fill="none">'
            f'<rect x="{g["rx"]}" y="{g["ry"]}" width="{g["rw"]}" height="{g["rh"]}" rx="{g["rr"]}" stroke="{ink}" stroke-width="{g["sw"]}"/>'
            f'<path d="M{g["lx"]} {g["ly1"]}v{g["ly2"] - g["ly1"]}" stroke="{ink}" stroke-width="{g["sw"]}" stroke-linecap="round"/>'
            f'<circle cx="{g["cx"]}" cy="{g["cy"]}" r="{g["cr"]}" fill="{amber}"/></g>')


# ---------- the wordmark ----------
def wordmark_path(text=NAME, weight=500, tracking=-0.02, size=1.0):
    """Outline `text` in Host Grotesk. Returns (svg path data, advance width, cap height), baseline at y=0, y down, scaled so 1em = size."""
    import uharfbuzz as hb
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen

    font = instantiateVariableFont(TTFont(FONT_SANS), {"wght": weight})
    buf = io.BytesIO(); font.flavor = None; font.save(buf)
    face = hb.Face(buf.getvalue()); hbfont = hb.Font(face)
    b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
    hb.shape(hbfont, b, {"kern": True, "liga": True})
    upm = font["head"].unitsPerEm
    k = size / upm
    glyphs = font.getGlyphSet(); order = font.getGlyphOrder()
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.3f}".rstrip("0").rstrip("."))
    x = 0.0
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        tp = TransformPen(pen, (k, 0, 0, -k, (x + pos.x_offset) * k, -pos.y_offset * k))
        glyphs[order[info.codepoint]].draw(tp)
        x += pos.x_advance + tracking * upm
    x -= tracking * upm
    return pen.getCommands(), x * k, font["OS/2"].sCapHeight * k
