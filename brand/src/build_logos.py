"""Writes the logo SVGs into brand/logo/ and brand/tokens.json. PNGs are made by render.sh."""
import json
from brandlib import *

tokens, root_css = read_tokens()
L, D = tokens["light"], tokens["dark"]
INK, PAPER, AMBER = L["ink"]["hex"], L["paper"]["hex"], L["accent"]["hex"]
LOGO = BRAND / "logo"
LOGO.mkdir(exist_ok=True)
slug = NAME.lower()


def svg(w, h, body, title, pad=0):
    # pad adds room above and below for the descender of the wordmark
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {-pad:g} {w:.2f} {h + 2 * pad:g}" width="{w * 8:.0f}" height="{(h + 2 * pad) * 8:g}" role="img" aria-label="{title}">'
            f'<title>{title}</title>{body}</svg>\n')


# Wordmark: cap height equals the outer height of the data rectangle (14.5 units), so both sit on one baseline.
CAP = MARK["rh"] + MARK["sw"]
d1, adv1, cap1 = wordmark_path(size=1.0)
EM = CAP / cap1
d, adv, cap = wordmark_path(size=EM)
BASE = MARK["ry"] + MARK["rh"] + MARK["sw"] / 2  # 17.25
GAP = 6.0  # between mark and word

for tone, ink in (("dark-on-light", INK), ("light-on-dark", PAPER)):
    (LOGO / f"{slug}-mark-{tone}.svg").write_text(svg(20, 20, mark_body(ink, AMBER), f"{NAME} mark"))
    (LOGO / f"{slug}-mark-small-{tone}.svg").write_text(svg(20, 20, mark_body(ink, AMBER, MARK_SMALL), f"{NAME} mark, small sizes"))
    # wordmark alone: 1 unit of side bearing trimmed to the advance, height 20 to match the mark's box
    (LOGO / f"{slug}-wordmark-{tone}.svg").write_text(
        svg(adv, 20, f'<path transform="translate(0 {BASE})" d="{d}" fill="{ink}"/>', NAME, pad=2))
    w = 20 + GAP + adv
    (LOGO / f"{slug}-lockup-{tone}.svg").write_text(
        svg(w, 20, mark_body(ink, AMBER) + f'<path transform="translate({20 + GAP} {BASE})" d="{d}" fill="{ink}"/>', NAME, pad=2))

# Stacked lockup: the mark above the name, for square and narrow spaces.
SM = 1.6  # mark scale
sw_, sh_ = max(adv, 20 * SM), 20 * SM + 5 + CAP + 4.5
for tone, ink in (("dark-on-light", INK), ("light-on-dark", PAPER)):
    (LOGO / f"{slug}-lockup-stacked-{tone}.svg").write_text(
        svg(sw_, sh_, mark_body(ink, AMBER, MARK, (sw_ - 20 * SM) / 2, 0, SM) + f'<path transform="translate({(sw_ - adv) / 2:.3f} {20 * SM + 5 + CAP})" d="{d}" fill="{ink}"/>', NAME))

# One-colour versions, for engraving, embossing, stamps and one-ink print. The dot takes the same colour.
for tone, ink in (("black", "#000000"), ("white", "#FFFFFF")):
    (LOGO / f"{slug}-mark-mono-{tone}.svg").write_text(svg(20, 20, mark_body(ink, ink), f"{NAME} mark, one colour"))
    (LOGO / f"{slug}-lockup-mono-{tone}.svg").write_text(
        svg(20 + GAP + adv, 20, mark_body(ink, ink) + f'<path transform="translate({20 + GAP} {BASE})" d="{d}" fill="{ink}"/>', f"{NAME}, one colour", pad=2))

# App icon: an ink square, the mark in paper, the amber dot. Rounded for the web; full-bleed for platforms that mask it themselves.
def app(rounded, g, scale):
    off = (512 - 20 * scale) / 2
    bg = f'<rect width="512" height="512" rx="{116 if rounded else 0}" fill="{INK}"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="{NAME}">'
            f'<title>{NAME}</title>{bg}{mark_body(PAPER, AMBER, g, off, off, scale)}</svg>\n')

(LOGO / f"{slug}-app-icon.svg").write_text(app(True, MARK, 15.5))
(LOGO / f"{slug}-app-icon-square.svg").write_text(app(False, MARK, 14))
(LOGO / "favicon.svg").write_text(app(True, MARK_SMALL, 18))

# ---------- tokens.json ----------
def grab(pattern):
    import re
    return dict(re.findall(pattern, root_css))

space = grab(r"--space-([\w]+):\s*([\d.]+px)")
text = grab(r"--text-([\w-]+):\s*([^;]+);")
MEANING = {
    "paper": "The page", "paper-3": "Trays and wells that hold the product", "ink": "Headings and the main action", "ink-2": "Body text",
    "muted": "Labels and secondary text", "rule": "Hairlines", "rule-2": "Stronger hairlines, control borders",
    "accent": "The answer and the person's side. Fills only, never text on white", "accent-soft": "The answer chip background",
    "accent-text": "Amber as text or icon", "accent-ink": "Text on an amber fill",
    "cool": "What the system measured or wrote; also the focus ring", "cool-soft": "Background for measured values",
    "ok": "Released / yes. Status only", "ok-soft": "Released background", "bad": "Refused / no. Status only", "bad-soft": "Refused background",
    "violet": "Only the changing headline word", "violet-soft": "Only the changing headline word",
}
skip = {"paper-2", "focus", "error", "success"}
def colours(d):
    return {k: {"$value": v["hex"], "oklch": v["oklch"], **({"$description": MEANING[k]} if k in MEANING else {})} for k, v in d.items() if k not in skip}

out = {
    "$description": f"{NAME} design tokens. Colours are read from app/tokens.css (the source of truth); hex values are the sRGB equivalents of the oklch values.",
    "brand": {"name": NAME, "tagline": TAGLINE},
    "color": {"light": colours(L), "dark": colours(D)},
    "font": {
        "family": {"sans": {"$value": "Host Grotesk, ui-sans-serif, system-ui, sans-serif"}, "mono": {"$value": "Atkinson Hyperlegible Mono, ui-monospace, monospace"}},
        "weight": {"regular": {"$value": 400}, "medium": {"$value": 500}},
        "tracking": {"display": {"$value": "-0.045em"}, "heading-small": {"$value": "-0.025em"}, "wordmark": {"$value": "-0.02em"}, "body": {"$value": "0"}},
        "lineHeight": {"display": {"$value": 1.02}, "heading": {"$value": 1.12}, "body": {"$value": 1.5}},
        "size": {k: {"$value": v.strip()} for k, v in text.items()},
    },
    "radius": {"chip": {"$value": "4px"}, "control": {"$value": "10px"}, "card": {"$value": "16px"}, "tile": {"$value": "20px"}, "tray": {"$value": "22px"}, "pill": {"$value": "999px"}},
    "space": {k: {"$value": v} for k, v in space.items()},
    "border": {"hairline": {"$value": "1px"}},
    "shadow": {"none": {"$value": "none", "$description": "No shadows anywhere"}},
    "motion": {
        "duration": {"micro": {"$value": "120ms"}, "short": {"$value": "220ms"}, "long": {"$value": "420ms"}},
        "easing": {"out": {"$value": "cubic-bezier(0.16, 1, 0.3, 1)"}, "in": {"$value": "cubic-bezier(0.7, 0, 0.84, 0)"}, "in-out": {"$value": "cubic-bezier(0.65, 0, 0.35, 1)"}},
    },
    "logo": {"grid": 20, "clearSpace": "the width of the data rectangle (8.5 of 20 units)", "minSize": {"mark": "16px (use the small variant below 24px)", "lockup": "20px high"}},
}
(BRAND / "tokens.json").write_text(json.dumps(out, indent=2) + "\n")
print("wordmark em", round(EM, 3), "advance", round(adv, 2), "lockup w", round(20 + GAP + adv, 2))
for k, v in L.items(): print(f"{k:12} {v['oklch']:26} {v['hex']} {'clipped' if v['clipped'] else ''}")
print("amber on white", round(contrast(AMBER, PAPER), 2), "amber on ink", round(contrast(AMBER, INK), 2))
