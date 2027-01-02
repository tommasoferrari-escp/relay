"""Builds the brand assets beyond the guide: logo PNGs, social images, stickers, print items and ads, plus the overview board.

    python build_logos.py && python build_assets.py            # everything
    python build_assets.py ads/                                # only paths that contain "ads/"

Each asset is a small HTML page in src/assets/ (1rem = 1% of the asset's width), rendered to PNG and, for print, to a vector PDF
with the headless Chromium that Playwright caches. Sample data is the site's own demo data (app/components/scenes.ts).
"""
import re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from brandlib import *

CH = Path.home() / "Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"
OUT = SRC / "assets"
OUT.mkdir(exist_ok=True)
LOGO = BRAND / "logo"
slug = NAME.lower()
MM = 96 / 25.4


def inline(name):
    s = (LOGO / name).read_text()
    s = re.sub(r' width="[\d.]+" height="[\d.]+"', "", s, count=1)
    return re.sub(r"<title>.*?</title>", "", s).strip()


LOCK_D, LOCK_L = inline(f"{slug}-lockup-dark-on-light.svg"), inline(f"{slug}-lockup-light-on-dark.svg")
MARK_D, MARK_L = inline(f"{slug}-mark-dark-on-light.svg"), inline(f"{slug}-mark-light-on-dark.svg")
STACK_D, STACK_L = inline(f"{slug}-lockup-stacked-dark-on-light.svg"), inline(f"{slug}-lockup-stacked-light-on-dark.svg")
ICONS = dict(re.findall(r'^\s+(\w+): "([^"]+)",', (REPO / "app" / "components" / "Icon.tsx").read_text(), re.M))


def ic(name, cls="ic"):
    return f'<svg class="{cls}" viewBox="0 0 20 20" aria-hidden="true"><path d="{ICONS[name]}"/></svg>'


def rot(word, icon):
    return f'<span class="rot">{ic(icon, "icon")}{word}</span>'


ASSETS = []  # (section, path, w, h, k, html, png scale, pdf?, note)


def add(section, path, w, h, body, k=1.0, scale=1.0, pdf=False, note=""):
    if section == "Social" and scale == 1.0:
        scale = 2.0  # retina
    ASSETS.append(dict(section=section, path=path, w=w, h=h, k=k, body=body, scale=scale, pdf=pdf, note=note))


# ---------- shared pieces ----------
BANK = [("1 Nov", "Salary", "€2,850.00"), ("3 Nov", "Pharmacy", "€18.90"), ("5 Nov", "Dating app", "€29.99"), ("6 Nov", "Rent", "€950.00")]
KEBAB = ("9 Nov", "Kebab, 02:14", "€7.50")
CAL = ["Mon 10:00 Physio appointment", "Tue 13:00 Lunch with Sam, Café Lindt", "Wed 18:00 Therapy session", "Thu 11:00 Job interview at Acme"]
WALL = CAL + [f"{d} {t}, {a}" for d, t, a in BANK] + ["Wears glasses", "Two fillings last year", "Physio after a football injury", "Employer: Acme GmbH, permanent",
                                                     "Net pay €2,740 a month", "One car loan", "Home: Berlin", "No hospital stays"]
ANS_CAL, ANS_BANK = "Tuesday 15:00 or Thursday 09:00", "Income between €2,700 and €3,000"


def rows(items, hot=None):
    return '<div class="rows">' + "".join(f'<div class="rowh{" hot" if r is hot else ""}"><span>{r[0]}</span><span>{r[1]}</span><span>{r[2]}</span></div>' for r in items) + "</div>"


def rl(held, source, icon, app, answer, style="", chip=""):
    h = "".join(f'<span class="held2">{x}</span>' for x in held)
    return (f'<div class="rl" style="{style}"><div class="raw"><span class="lab">{ic(icon)} {source}</span>{h}</div>'
            f'<div class="ans"><span class="lab">{app} gets</span><span class="chipA" style="{chip}">{answer}</span></div></div>')


def top(dark, right=TAGLINE):
    return f'<div class="top"><span class="lk">{LOCK_L if dark else LOCK_D}</span><span>{right}</span></div>'


# ---------- ads ----------
FORMATS = {  # name: (w, h, k, png scale, pdf, extra class)
    "poster-a3": (297 * MM, 420 * MM, 1.0, 2.5, True, ""),
    "social-4x5": (1080, 1350, 1.0, 2.0, False, ""),
    "story-9x16": (1080, 1920, 1.0, 2.0, False, "story"),
    "square": (1200, 1200, 0.8, 2.0, False, ""),
}
EXAMPLE = "Example data"
FREE = "Free and open source"


def ad_kebab(fmt, tall):
    items = BANK[1:3] + [KEBAB] if tall < 1.1 else BANK + [KEBAB]
    return ("bg-ink", top(True, EXAMPLE) + f'<div class="mid"><h1>Your landlord knows about the kebab.</h1>{rows(items, KEBAB)}<div class="rule-amber"></div>'
            f'<div class="got"><span class="lab">All a rental site needs to know</span><span class="chipA">{ANS_BANK}</span></div></div>'
            f'<div class="foot"><span>{TAGLINE}</span><span>{FREE}</span></div>')


def ad_yes(fmt, tall):
    return ("bg-paper", top(False) + '<div class="mid" style="justify-content:flex-start"><h1 style="font-size:8.6rem">This is a bank statement.</h1><div class="yes">Yes.</div>'
            '<p class="sub">The rental site asked one question: does the income cover the rent? It got the answer, not the statement.</p></div>'
            f'<div class="foot"><span>{EXAMPLE}</span><span>{FREE}</span></div>')


def ad_redacted(fmt, tall):
    n = 6 if tall < 1.1 else 8 if tall < 1.3 else 16 if tall > 1.6 else 10
    wd = [(70, 62), (100, 88), (60, 45), (85, 74), (100, 53), (75, 81), (90, 66), (65, 92), (100, 48), (80, 71), (70, 58), (95, 84), (60, 69), (88, 51), (100, 77), (72, 63)]
    bars = [f'<div class="r"><i style="width:{a}%"></i><i style="width:{b}%"></i><i></i></div>' for a, b in wd[:n]]
    bars.insert(n // 2, f'<div class="r keep"><span class="chipA" style="font-size:3.5rem">{ANS_BANK}</span></div>')
    return ("bg-tray", top(False, EXAMPLE) + f'<div class="mid"><div class="doc">{"".join(bars)}</div><h1>None of their business.</h1>'
            '<p class="sub">An app gets one answer. Everything else stays with you.</p></div>'
            f'<div class="foot"><span>{TAGLINE}</span><span>{FREE}</span></div>')


def ad_agent(fmt, tall):
    log = (f'<div class="log"><div><span class="who">agent</span><span class="said">Give me Lea\'s whole calendar.</span></div>'
           f'<div><span class="who">{NAME}</span><span class="no">{ic("x")}Refused. Ask a question.</span></div>'
           f'<div><span class="who">agent</span><span class="said">When is Lea free for an hour?</span></div>'
           f'<div><span class="who">{NAME}</span><span class="chipA" style="font-size:3.3rem;justify-self:start">{ANS_CAL}</span></div></div>')
    return ("bg-ink", top(True, EXAMPLE) + f'<div class="mid"><h1 style="font-size:{16 if tall >= 1.2 else 13}rem">Say no to your AI.</h1>{log}'
            '<p class="sub">AI agents ask a question. They get the answer, not the data.</p></div>'
            f'<div class="foot"><span>{TAGLINE}</span><span>{FREE}</span></div>')


def ad_wall(fmt, tall):
    wall = "".join(f'<span class="held2">{x}</span>' for x in (WALL * 12)[: int(150 * max(tall, 1))])
    return ("bg-paper", f'<div class="wall">{wall}</div><div class="wallcard"><span class="lk">{LOCK_D}</span><h1 style="font-size:10.5rem">They asked for everything.</h1>'
            f'<div class="got"><span class="lab">They got</span><span class="chipA">{ANS_CAL}</span></div>'
            f'<div style="display:flex;justify-content:space-between" class="lab"><span>{TAGLINE}</span><span>{EXAMPLE}</span></div></div>')


ADS = {"kebab": ad_kebab, "yes": ad_yes, "none-of-their-business": ad_redacted, "say-no-to-your-ai": ad_agent, "asked-for-everything": ad_wall}
for name, fn in ADS.items():
    for fmt, (w, h, k, sc, pdf, cls) in FORMATS.items():
        bg, body = fn(fmt, h / w)
        add("Ads", f"ads/{fmt}/{slug}-ad-{name}.png", w, h, f'<div class="art ad {bg} {cls}" style="width:{w:.2f}px;height:{h:.2f}px">{body}</div>', k=k, scale=sc, pdf=pdf)

# Billboards, 2:1
bb_k = (f'<div class="art bb bg-ink" style="width:2400px;height:1200px"><h1 style="align-self:start;margin-top:3rem">Your landlord knows about the kebab.</h1>'
        f'<div style="display:grid;gap:1.8rem;margin-bottom:5.5rem">{rows(BANK + [KEBAB], KEBAB)}<div class="rule-amber"></div><div class="got" style="display:grid;gap:.8rem;justify-items:start">'
        f'<span class="lab">All a rental site needs to know</span><span class="chipA" style="white-space:nowrap;font-size:2.5rem">{ANS_BANK}</span></div></div>'
        f'<div class="corner" style="color:oklch(70% 0.008 250)">{LOCK_L}<span>{TAGLINE} {EXAMPLE}.</span></div></div>')
bb_y = (f'<div class="art bb bg-paper" style="width:2400px;height:1200px"><div style="display:grid;gap:3rem;align-self:start;margin-top:3rem"><h1>This is a bank statement.</h1>'
        f'<p class="sub" style="font-size:2.6rem">The rental site asked one question. It got the answer, not the statement.</p></div>'
        f'<div class="yes">Yes.</div><div class="corner" style="right:auto">{LOCK_D}</div></div>')
add("Ads", f"ads/billboard-2x1/{slug}-ad-kebab.png", 2400, 1200, bb_k, pdf=True, scale=2)
add("Ads", f"ads/billboard-2x1/{slug}-ad-yes.png", 2400, 1200, bb_y, pdf=True, scale=2)

# ---------- social ----------
def cover(w, h, hsize, split=63):
    H = h / w * 100
    return (f'<div class="art bg-paper" style="width:{w}px;height:{h}px"><div class="abs bg-tray" style="inset:0 {100 - split}% 0 0"></div>'
            f'<div class="abs" style="left:{split}%;top:0;bottom:0;width:.26rem;margin-left:-.13rem;background:var(--amber)"></div>'
            f'<span class="lk abs" style="left:3.4rem;top:3rem"><span style="display:block;height:3rem">{LOCK_D.replace("<svg ", "<svg style=height:3rem ")}</span></span>'
            f'<h1 class="abs" style="left:21.5rem;top:50%;transform:translateY(-50%);font-size:{hsize}rem;line-height:1">Share the answer,<br>not your {rot("calendar", "calendar")}</h1>'
            f'<div class="abs" style="left:{split + 3.2}%;top:50%;transform:translateY(-50%);display:grid;gap:.9rem;justify-items:start">'
            f'<span class="lab" style="font-size:1.35rem">A tutoring site gets</span><span class="chipA" style="font-size:2.05rem">{ANS_CAL}</span>'
            f'<span class="lab" style="font-size:1.35rem;color:var(--amber-text)">The answer. Not the calendar.</span></div></div>')


add("Social", "social/linkedin-cover-personal-1584x396.png", 1584, 396, cover(1584, 396, 4.4), scale=2, note="Profile photo covers the lower left; kept empty")
add("Social", "social/x-header-1500x500.png", 1500, 500, cover(1500, 500, 4.4, 64), scale=2)
add("Social", "social/linkedin-cover-company-1128x191.png", 1128, 191,
    f'<div class="art bg-ink" style="width:1128px;height:191px"><h1 class="abs" style="left:19rem;top:50%;transform:translateY(-52%);font-size:3.5rem;letter-spacing:-.04em;line-height:1.05">'
    f'Give AI agents and apps<br>answers, not access<span style="color:var(--amber)">.</span></h1>'
    f'<div class="abs" style="right:21.5rem;top:0;bottom:0;width:.2rem;background:var(--amber)"></div>'
    f'<span class="abs" style="right:3rem;top:50%;transform:translateY(-50%)">{LOCK_L.replace("<svg ", "<svg style=height:3.2rem;width:auto ")}</span></div>',
    scale=4, note="Page logo covers the lower left; kept empty")
add("Social", "social/linkedin-logo-800.png", 800, 800,
    f'<div class="art bg-ink" style="width:800px;height:800px;display:grid;place-items:center">{MARK_L.replace("<svg ", "<svg style=width:56rem ")}</div>', note="Company page logo and avatar")
add("Social", "social/avatar-light-800.png", 800, 800,
    f'<div class="art bg-tray" style="width:800px;height:800px;display:grid;place-items:center">{MARK_D.replace("<svg ", "<svg style=width:56rem ")}</div>')

post1 = (f'<div class="art ad bg-paper" style="width:1200px;height:1200px">{top(False)}<div class="mid"><h1 style="font-size:12.5rem">Share the answer,<br>not your {rot("calendar", "calendar")}</h1>'
         + rl(CAL[:3], "Lea's calendar", "calendar", "A tutoring site", ANS_CAL, style="--split:44%", chip="font-size:2.5rem;white-space:nowrap") + f'</div><div class="foot"><span>{EXAMPLE}</span><span>{FREE}</span></div></div>')
post2 = (f'<div class="art ad bg-ink" style="width:1200px;height:1200px">{top(True, FREE)}<div class="mid"><h1 style="font-size:19rem;line-height:.9">Answers,<br>not<br>access<span style="color:var(--amber)">.</span></h1></div>'
         f'<div class="foot"><span>Apps and AI assistants ask a question about your data.</span></div></div>')
steps = [("person", "An app asks a question", "Not for the file. A question it is allowed to ask."), ("lock", f"{NAME} works it out in private", "It reads only what the question needs."),
         ("arrow", "Only the answer leaves", "In a fixed shape. The records stay where they are.")]
post3 = (f'<div class="art ad bg-paper" style="width:1200px;height:1200px">{top(False)}<div class="mid" style="gap:5rem"><h1 style="font-size:12.2rem;white-space:nowrap">How {NAME} works</h1><div style="display:grid;gap:0;border-top:.14rem solid var(--rule)">'
         + "".join(f'<div style="display:grid;grid-template-columns:7rem 1fr;gap:2rem;padding:3.2rem 0;border-bottom:.14rem solid var(--rule);align-items:start">'
                   f'<span style="font-size:5rem;color:var(--ink);line-height:1.15">{ic(i)}</span><span><b style="font-size:5rem;letter-spacing:-.035em;line-height:1.15;display:block;margin-bottom:.6rem">{a}</b><span style="font-size:3.3rem">{b}</span></span></div>'
                   for i, a, b in steps)
         + f'</div></div><div class="foot"><span>{FREE}</span></div></div>')
add("Social", "social/linkedin-post-headline-1200.png", 1200, 1200, post1)
add("Social", "social/linkedin-post-tagline-1200.png", 1200, 1200, post2)
add("Social", "social/linkedin-post-how-it-works-1200.png", 1200, 1200, post3)
add("Social", "social/github-social-preview-1280x640.png", 1280, 640,
    f'<div class="art ad bg-ink" style="width:1280px;height:640px;padding:5rem 6rem;gap:2rem">{top(True, "Open source")}<div class="mid" style="gap:2.4rem"><h1 style="font-size:9.4rem">Answers, not access<span style="color:var(--amber)">.</span></h1>'
    f'<p class="sub" style="font-size:2.7rem">A boundary between personal data and the apps and AI agents that want to use it.</p></div>'
    f'<div class="foot" style="font-size:1.7rem"><span class="mono">AGPL-3.0 core · Apache-2.0 SDK</span></div></div>')
add("Social", "social/video-call-background-1920x1080.png", 1920, 1080,
    f'<div class="art bg-tray" style="width:1920px;height:1080px"><span class="abs" style="left:4rem;top:3.6rem">{LOCK_D.replace("<svg ", "<svg style=height:2.6rem;width:auto ")}</span>'
    f'<div class="abs bg-paper" style="inset:0 0 0 88%"></div><div class="abs" style="left:88%;top:0;bottom:0;width:.16rem;background:var(--amber)"></div>'
    f'<span class="abs lab" style="left:4rem;bottom:3.6rem;font-size:1.3rem">{TAGLINE}</span></div>', note="Corners only; the middle stays free for you")

# ---------- stickers (sizes in mm) ----------
# Each sticker has a 2.4 mm white die-cut border around the artwork, like a kiss-cut vinyl sticker.
def sticker(name, wmm, hmm, cls, body, radius="6rem", note="", clip=""):
    w, h = wmm * MM, hmm * MM
    pad = 2.4 / wmm * 100
    outer_r = "50%" if radius == "50%" else f"calc({radius.split(';')[0]} + {pad:.2f}rem)"
    add("Stickers", f"stickers/{slug}-sticker-{name}.png", w, h,
        f'<div class="art" style="width:{w:.2f}px;height:{h:.2f}px;background:var(--paper);padding:{pad:.2f}rem;border-radius:{outer_r};box-shadow:inset 0 0 0 .25rem var(--rule-2);{clip}">'
        f'<span style="position:absolute;opacity:0;font-weight:500">.</span><div class="st {cls}" style="width:100%;height:100%;border-radius:{radius};overflow:hidden;position:relative">{body}</div></div>',
        scale=600 / 96, pdf=True, note=f"{wmm} × {hmm} mm. {note}".strip())


def mark_svg(ink, x, y, sc):
    return mark_body(ink, "var(--amber)", MARK, x, y, sc)


ring = "Answers, not access"
sticker("mark", 64, 64, "bg-ink",
        f'<svg viewBox="0 0 100 100" style="width:100%;height:100%"><defs><path id="c" d="M50 50m-37.5 0a37.5 37.5 0 1 1 75 0a37.5 37.5 0 1 1 -75 0"/></defs>'
        f'<text style="font-family:var(--sans)" font-weight="500" font-size="10.4" fill="#fff"><textPath href="#c" textLength="234" lengthAdjust="spacing">'
        f'{ring} <tspan fill="var(--amber)">●</tspan> {ring} <tspan fill="var(--amber)">●</tspan> </textPath></text>{mark_svg("#fff", 31, 31, 1.9)}</svg>', "50%")
sticker("yes", 60, 60, "bg-amber",
        '<svg viewBox="0 0 100 100" style="width:100%;height:100%"><defs><path id="b" d="M12 50a38 38 0 0 0 76 0"/></defs>'
        '<text x="50" y="57" text-anchor="middle" style="font-family:var(--sans)" font-weight="500" font-size="40" letter-spacing="-3" fill="var(--amber-ink)">Yes.</text>'
        '<text style="font-family:var(--sans)" font-weight="500" font-size="7.2" fill="var(--amber-ink)"><textPath href="#b" startOffset="50%" text-anchor="middle">That is all the app gets</textPath></text></svg>', "50%")
sticker("lockup", 90, 34, "bg-paper", LOCK_D.replace("<svg ", "<svg style=height:16rem;width:auto "), "99rem")
sticker("tagline", 104, 30, "bg-ink", f'<span style="font-size:7.6rem;font-weight:500;letter-spacing:-.04em;color:var(--paper);display:flex;align-items:center;gap:2.2rem">'
        f'<i style="width:4.2rem;height:4.2rem;border-radius:50%;background:var(--amber);display:block"></i>{TAGLINE}</span>', "99rem")
sticker("refused", 84, 40, "", '<div style="position:absolute;inset:3rem;border:.9rem solid var(--bad);border-radius:3.4rem;display:grid;place-content:center;gap:.4rem;color:var(--bad)">'
        '<span style="font-size:20rem;font-weight:500;letter-spacing:-.055em;line-height:.9">Refused</span>'
        '<span class="mono" style="font-size:5.6rem">asked for the data</span></div>', "5.4rem;background:var(--bad-soft)")
sticker("ask-me", 70, 70, "bg-ink", '<div style="text-align:left;padding:0 8rem;display:grid;gap:6rem;justify-items:start"><span style="font-size:17rem;font-weight:500;letter-spacing:-.055em;line-height:.94;color:var(--paper)">Ask me a question.</span>'
        '<span class="chipA" style="font-size:9.4rem">Not for my data.</span></div>', "10rem")
sw = lambda on: (f'<i style="display:block;width:22rem;height:12.4rem;border-radius:99rem;position:relative;background:{"var(--amber)" if on else "var(--tray)"};box-shadow:inset 0 0 0 .5rem {"var(--amber)" if on else "var(--rule-2)"}">'
                 f'<b style="position:absolute;top:1.7rem;{"right" if on else "left"}:1.7rem;width:9rem;height:9rem;border-radius:50%;background:{"var(--amber-ink)" if on else "var(--paper)"};box-shadow:0 0 0 .5rem {"transparent" if on else "var(--rule-2)"}"></b></i>')
sticker("switch", 74, 50, "bg-paper", '<div style="width:100%;padding:0 9rem;display:grid;gap:5rem">'
        + "".join(f'<div style="display:flex;justify-content:space-between;align-items:center;font-size:12.4rem;font-weight:500;letter-spacing:-.05em;color:{"var(--ink)" if on else "var(--muted)"}">{t}{sw(on)}</div>' for t, on in (("Access", False), ("Answers", True)))
        + '</div>', "8rem")
sticker("stays-private", 88, 26, "bg-tray", f'<span style="font-size:8.4rem;font-weight:500;letter-spacing:-.04em;color:var(--ink);display:flex;align-items:center;gap:2.2rem"><span style="color:var(--amber-text);font-size:8rem;display:flex">{ic("lock")}</span>Raw data. Stays private.</span>', "4rem")
zig = "clip-path:polygon(0 0,100% 0,100% 97%," + ",".join(f"{100 - i * 5:.0f}% {100 if i % 2 else 97}%" for i in range(1, 20)) + ",0 97%);"
rrow = lambda a, b: f'<span>{a}</span><span style="text-align:right">{b}</span>'
sticker("receipt", 58, 96, "bg-paper", f'<div style="width:100%;height:100%;padding:9rem 8rem 12rem;display:grid;grid-template-rows:auto auto 1fr auto auto;gap:5rem;text-align:left">'
        f'{LOCK_D.replace("<svg ", "<svg style=height:12rem;width:auto ")}<div style="border-top:.6rem dashed var(--rule-2)"></div>'
        f'<div class="mono" style="font-size:8.4rem;line-height:1.25;color:var(--cool);display:grid;grid-template-columns:1fr auto;gap:3rem 3rem;align-content:start">'
        f'{rrow("Questions asked", "1")}{rrow("Answers given", "1")}{rrow("Records handed over", "0")}</div><div style="border-top:.6rem dashed var(--rule-2)"></div>'
        f'<span style="font-size:10.6rem;font-weight:500;letter-spacing:-.045em;line-height:1;color:var(--ink)">Thank you for not oversharing.</span></div>', "3rem", clip=zig)
sticker("none-of-your-business", 110, 26, "bg-ink", '<span style="font-size:7rem;font-weight:500;letter-spacing:-.045em;color:var(--paper)">None of your business<span style="color:var(--amber)">.</span></span>', "2rem")

# ---------- print and gifts ----------
def pr(name, wmm, hmm, cls, body, style="", note="", width_px=3000):
    w, h = wmm * MM, hmm * MM
    add("Print and gifts", f"print/{slug}-{name}.png", w, h, f'<div class="art {cls}" style="width:{w:.2f}px;height:{h:.2f}px;{style}">{body}</div>', scale=width_px / w, pdf=True, note=f"{wmm} × {hmm} mm. {note}".strip())


pr("business-card-front", 85, 55, "bg-paper", f'<span class="abs" style="left:8rem;top:8rem">{LOCK_D.replace("<svg ", "<svg style=height:8.6rem;width:auto ")}</span>'
   '<div class="abs" style="left:8rem;bottom:7.4rem;font-size:4rem;line-height:1.4"><b style="font-size:5rem;letter-spacing:-.02em">Your name</b><br>Role<br><span class="muted">email · phone</span></div>'
   '<div class="abs" style="left:84%;top:0;bottom:0;width:.6rem;background:var(--amber)"></div>', note="Placeholders; add 3 mm bleed at the printer", width_px=2400)
pr("business-card-back", 85, 55, "bg-ink", f'<div class="abs" style="inset:0;display:grid;place-items:center">{LOCK_L.replace("<svg ", "<svg style=height:13rem;width:auto ")}</div>'
   f'<span class="abs" style="left:0;right:0;bottom:7rem;text-align:center;font-size:3.8rem;color:oklch(70% 0.008 250)">{TAGLINE}</span>', width_px=2400)
pr("tshirt-front-chest", 100, 32, "", LOCK_L.replace("<svg ", "<svg style=width:100% "), note="For a black or dark shirt, left chest. Transparent")
pr("tshirt-back", 280, 300, "", '<div style="display:grid;gap:7rem;justify-items:start;padding:4rem 0"><h1 style="font-size:25rem;color:var(--paper);line-height:.92">Ask me<br>anything.</h1>'
   '<span class="chipA" style="font-size:9.6rem;background:var(--amber);color:var(--amber-ink)">You get the answer.<br>Not the data.</span></div>', note="For a black or dark shirt, back. Transparent")
pr("tote-bag", 280, 320, "", f'<div style="display:grid;gap:9rem;justify-items:center;padding-top:6rem">{MARK_D.replace("<svg ", "<svg style=width:62rem ")}'
   f'<h1 style="font-size:13rem;text-align:center">{TAGLINE}</h1></div>', note="For natural or white canvas. Transparent, two inks")
pr("mug-wrap", 200, 85, "bg-paper", f'<div class="abs" style="left:7rem;top:50%;transform:translateY(-50%);display:grid;gap:1.6rem;justify-items:start"><span class="lab mono" style="font-size:2.5rem;color:var(--cool)">Is there coffee in here?</span>'
   f'<span class="chipA" style="font-size:13rem;background:var(--amber);color:var(--amber-ink);letter-spacing:-.06em">Yes.</span><span class="lab" style="font-size:2.6rem">All this mug reveals.</span></div>'
   f'<div class="abs" style="left:50%;top:0;bottom:0;width:.3rem;background:var(--amber)"></div>'
   f'<div class="abs" style="left:50%;right:0;top:0;bottom:0;display:grid;place-items:center">{STACK_D.replace("<svg ", "<svg style=height:24rem;width:auto ")}</div>', note="White mug, full wrap")
pr("notebook-cover-a5", 148, 210, "bg-ink", f'<h1 class="abs" style="left:9rem;top:10rem;font-size:12.4rem;color:var(--paper)">Raw data.<br>Stays private.</h1>'
   f'<div class="abs" style="left:84%;top:0;bottom:0;width:.5rem;background:var(--amber)"></div><span class="abs" style="left:9rem;bottom:10rem">{LOCK_L.replace("<svg ", "<svg style=height:7rem;width:auto ")}</span>', width_px=2400)
pr("roll-up-banner", 850 / 4, 2000 / 4, "bg-paper", f'<div class="abs" style="left:8rem;right:8rem;top:12rem;display:grid;gap:6.5rem">{LOCK_D.replace("<svg ", "<svg style=height:9rem;width:auto ")}'
   f'<h1 style="font-size:15.5rem">Share the answer, not your {rot("data", "lock")}</h1><p class="sub" style="font-size:4.6rem">Apps and AI assistants ask a question about your data. They get the answer, not the data.</p>'
   f'<div style="display:grid;gap:3rem"><span class="lab" style="font-size:3.4rem">{ic("calendar")} Lea\'s calendar</span><div style="display:grid;gap:1.6rem;justify-items:start">'
   + "".join(f'<span class="held2" style="font-size:3.6rem">{x}</span>' for x in CAL[:3])
   + f'</div><div class="rule-amber" style="height:.6rem;margin:3rem 0"></div><span class="lab" style="font-size:3.4rem">A tutoring site gets</span><span class="chipA" style="font-size:5.5rem;justify-self:start;white-space:nowrap">{ANS_CAL}</span></div>'
   f'<span class="lab" style="font-size:3.2rem">{TAGLINE} {FREE}. {EXAMPLE}.</span></div>'
   '', note="Drawn at 1:4; print at 85 × 200 cm. The lowest 35 cm stay empty", width_px=2000)


# ---------- in use: mockups built from the rendered files ----------
def im(path, style):
    return f'<img src="file://{BRAND}/{path}" style="position:absolute;display:block;{style}">'


CANVAS, SHIRT, LID = "oklch(89% 0.025 85)", "var(--ink)", "oklch(80% 0.004 250)"
TEE = ('<svg viewBox="0 0 400 400" style="width:100%;display:block"><path d="M120 40L60 70L20 130L70 165L95 135V370H305V135L330 165L380 130L340 70L280 40C270 70 230 85 200 85C170 85 130 70 120 40Z" '
       f'fill="{SHIRT}" stroke="{SHIRT}" stroke-width="10" stroke-linejoin="round"/></svg>')


def mock(name, body, note, h=1100):
    add("In use", f"mockups/{slug}-mockup-{name}.png", 1600, h, f'<div class="art bg-tray" style="width:1600px;height:{h}px">{body}</div>', scale=2, note=note)


mock("merch",
     f'<div class="abs" style="left:4rem;top:14rem;width:33rem">{TEE}{im(f"print/{slug}-tshirt-front-chest.png", "left:55%;top:29%;width:17%")}</div>'
     f'<div class="abs" style="left:35rem;top:14rem;width:33rem">{TEE}{im(f"print/{slug}-tshirt-back.png", "left:31%;top:27%;width:40%")}</div>'
     f'<div class="abs" style="left:71rem;top:28rem;width:25rem;height:29rem;background:{CANVAS};border-radius:.5rem">'
     f'<svg viewBox="0 0 250 150" class="abs" style="left:0;top:-14.8rem;width:100%;overflow:visible"><path d="M70 150V70a55 55 0 0 1 110 0v80" fill="none" stroke="{CANVAS}" stroke-width="13"/></svg>'
     f'{im(f"print/{slug}-tote-bag.png", "left:16%;top:11%;width:68%")}</div>', "T-shirt front and back, tote bag")
mock("desk",
     f'<div class="abs" style="left:7rem;top:18rem;width:31rem;height:31rem"><i class="abs" style="right:0;top:22%;width:10rem;height:16rem;border:2rem solid var(--paper);border-left:0;border-radius:0 8rem 8rem 0"></i>'
     f'<div class="abs" style="inset:0 7rem 0 0;background:var(--paper);border-radius:1rem 1rem 2.6rem 2.6rem;overflow:hidden">{im(f"print/{slug}-mug-wrap.png", "height:58%;top:21%;left:-5%")}</div></div>'
     f'<div class="abs" style="left:42rem;top:10rem;width:27rem">{im(f"print/{slug}-notebook-cover-a5.png", "position:static;width:100%;border-radius:.4rem 1.2rem 1.2rem .4rem")}</div>'
     f'{im(f"print/{slug}-business-card-back.png", "left:73rem;top:17rem;width:22rem;border-radius:.5rem;transform:rotate(5deg)")}'
     f'{im(f"print/{slug}-business-card-front.png", "left:71rem;top:31rem;width:22rem;border-radius:.5rem;box-shadow:0 0 0 .08rem var(--rule-2);transform:rotate(-4deg)")}', "Mug, notebook, business cards", h=960)
ST = lambda n, x, y, wmm, r=0: im(f"stickers/{slug}-sticker-{n}.png", f"left:{x}rem;top:{y}rem;width:{wmm * .26:.1f}rem;transform:rotate({r}deg)")
mock("laptop-stickers",
     f'<div class="abs" style="left:8rem;top:7rem;right:8rem;bottom:7rem;background:{LID};border-radius:3rem">'
     + ST("mark", 5, 5, 64, -8) + ST("refused", 27, 4, 84, 4) + ST("yes", 56, 5, 60, 9) + ST("ask-me", 5, 27, 70, 5) + ST("switch", 28, 19, 74, -5) + ST("receipt", 63, 19, 58, -6)
     + ST("tagline", 26, 37, 104, -3) + ST("stays-private", 4, 47.5, 88, 2) + ST("none-of-your-business", 48, 46.5, 110, 3) + '</div>', "All ten stickers on a laptop lid")
mock("event",
     f'{im(f"print/{slug}-roll-up-banner.png", "left:9rem;top:6rem;height:54rem")}<i class="abs" style="left:6rem;top:60rem;width:29rem;height:.8rem;border-radius:1rem;background:var(--rule-2)"></i>'
     + "".join(im(f"ads/poster-a3/{slug}-ad-{n}.png", f"left:{36 + i * 21}rem;top:{12 + (i % 2) * 5}rem;width:19.5rem;box-shadow:0 0 0 .08rem var(--rule)") for i, n in enumerate(["kebab", "yes", "none-of-their-business"])), "Roll-up banner and A3 posters", h=1080)

# ---------- render ----------
def page(a):
    rem = a["w"] / 100 * a["k"]
    return (f'<!doctype html><html lang="en" style="font-size:{rem:.4f}px"><head><meta charset="utf-8"><link rel="stylesheet" href="../guide.css"><link rel="stylesheet" href="../assets.css">'
            f'<style>@page{{size:{a["w"]:.2f}px {a["h"]:.2f}px;margin:0}}@media print{{html,body{{width:{a["w"]:.2f}px;height:{a["h"]:.2f}px;overflow:hidden}}}}</style>'
            f'<title>{NAME}</title></head><body>{a["body"]}</body></html>')


def chrome(*args):
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([str(CH), "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", f"--user-data-dir={tmp}", "--virtual-time-budget=4000", *args],
                       capture_output=True, timeout=180)


def render(a):
    src = OUT / (a["path"].replace("/", "__").rsplit(".", 1)[0] + ".html")
    src.write_text(page(a))
    out = BRAND / a["path"]
    out.parent.mkdir(parents=True, exist_ok=True)
    chrome(f"--force-device-scale-factor={a['scale']:.4f}", "--default-background-color=00000000", f"--window-size={round(a['w'])},{round(a['h'])}", f"--screenshot={out}", f"file://{src}")
    if a["pdf"]:
        chrome("--no-pdf-header-footer", f"--print-to-pdf={out.with_suffix('.pdf')}", f"file://{src}")
    return a["path"]


def logo_png(svg_name, width, out_name):
    vb = [float(x) for x in re.search(r'viewBox="([^"]+)"', (LOGO / svg_name).read_text()).group(1).split()]
    h = round(width * vb[3] / vb[2])
    (LOGO / "png").mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(f"<body style='margin:0;background:transparent'><img src='file://{LOGO / svg_name}' style='display:block;width:{width}px;height:{h}px'>")
    chrome("--force-device-scale-factor=1", "--default-background-color=00000000", f"--window-size={width},{h}", f"--screenshot={LOGO / 'png' / out_name}", f"file://{f.name}")
    Path(f.name).unlink()
    return out_name


LOGO_PNGS = [(f"{slug}-{kind}-{tone}.svg", wpx, f"{slug}-{kind}-{tone}-{wpx}.png")
             for kind, wpx in (("lockup", 1600), ("lockup-stacked", 1000), ("mark", 1024), ("wordmark", 1200)) for tone in ("dark-on-light", "light-on-dark")]
LOGO_PNGS += [(f"{slug}-{kind}-mono-{tone}.svg", wpx, f"{slug}-{kind}-mono-{tone}-{wpx}.png") for kind, wpx in (("lockup", 1600), ("mark", 1024)) for tone in ("black", "white")]


def board():
    secs = {}
    for a in ASSETS:
        secs.setdefault(a["section"], []).append(a)
    hts = {"Ads": 300, "Social": 170, "Stickers": 120, "Print and gifts": 230, "In use": 330}
    secs = {"In use": secs.pop("In use"), **secs}
    intro = {"In use": "Pictures of the print files and stickers on products, to show the idea. Not print files.", "Ads": "Five ideas, each as an A3 poster (PDF), 4:5 and square for feeds, 9:16 for stories. Two also as a 2:1 billboard.",
             "Social": "LinkedIn covers, logo and three posts, plus X, GitHub and a video-call background.",
             "Stickers": "Ten die-cut stickers with a white border. Each as a 600 dpi PNG and a vector PDF at its real size.",
             "Print and gifts": "Each as a vector PDF at its real size and a large PNG."}

    def fig(src, cap, h, dark=False):
        return f'<figure><div class="{"dk" if dark else ""}" style="--h:{h}px"><img src="{src}" loading="lazy" alt=""></div><figcaption>{cap}</figcaption></figure>'

    out = [f'<h1>{NAME} brand assets</h1><p class="note" style="font-size:16px;margin-top:8px">Everything in <span class="mono">brand/</span>. The rules are in <a href="{slug}-brand-guide.html">{slug}-brand-guide.html</a>.</p>']
    out.append('<h2>Logos</h2><p class="note">SVG in <span class="mono">logo/</span>, transparent PNG in <span class="mono">logo/png/</span>. Colour, stacked and one-colour, each for light and dark.</p><div class="grid">')
    for s, _, png in LOGO_PNGS:
        out.append(fig(f"logo/png/{png}", s, 56, "light-on-dark" in s or "white" in s))
    out.append(fig(f"logo/{slug}-app-icon-512.png", f"{slug}-app-icon.svg", 56) + "</div>")
    for sec, items in secs.items():
        out.append(f'<h2>{sec}</h2><p class="note">{intro[sec]}</p><div class="grid">')
        for a in items:
            if sec == "Ads" and "/poster-a3/" not in a["path"] and "/billboard" not in a["path"] and "kebab" not in a["path"]:
                continue  # show every idea once, and one idea in every format
            dark = "tshirt" in a["path"]
            tone = "tr" if sec == "Stickers" else ""
            h = hts[sec] * (0.55 if "billboard" in a["path"] else 1)
            cap = a["path"] + (" + .pdf" if a["pdf"] else "") + (f'<br><span style="font-family:var(--sans)">{a["note"]}</span>' if a["note"] else "")
            out.append(fig(a["path"], cap, round(h), dark).replace('<div class="">', f'<div class="{tone}">') if tone else fig(a["path"], cap, round(h), dark))
        out.append("</div>")
    html = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="src/guide.css">'
            f'<link rel="stylesheet" href="src/assets.css"><title>{NAME} brand assets</title></head><body class="board">{"".join(out)}</body></html>')
    (BRAND / f"{slug}-assets.html").write_text(html)


if __name__ == "__main__":
    only = sys.argv[1:]
    todo = [a for a in ASSETS if not only or any(o in a["path"] for o in only)]
    with ThreadPoolExecutor(6) as ex:
        for p in ex.map(render, [a for a in todo if a["section"] != "In use"]):
            print("ok", p)
        for p in ex.map(render, [a for a in todo if a["section"] == "In use"]):  # these embed the files above
            print("ok", p)
        if not only or "logo" in only:
            for p in ex.map(lambda t: logo_png(*t), LOGO_PNGS):
                print("ok logo/png/" + p)
    board()
    print(len(todo), "assets,", len(ASSETS), "in the board")
