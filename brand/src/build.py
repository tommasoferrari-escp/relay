"""Builds brand/relay-brand-guide.html (self-contained) and brand/src/og.html. Run build_logos.py first, render.sh after.

    python build_logos.py && python build.py && ./render.sh
"""
import base64, re
from string import Template
from brandlib import *

tokens, _ = read_tokens()
L, D = tokens["light"], tokens["dark"]
slug = NAME.lower()
LOGO = BRAND / "logo"


def inline(name):
    s = (LOGO / name).read_text()
    s = re.sub(r' width="[\d.]+" height="[\d.]+"', "", s, count=1)
    return re.sub(r"<title>.*?</title>", "", s).strip()


LOCK_D, LOCK_L = inline(f"{slug}-lockup-dark-on-light.svg"), inline(f"{slug}-lockup-light-on-dark.svg")
MARK_D, MARK_L = inline(f"{slug}-mark-dark-on-light.svg"), inline(f"{slug}-mark-light-on-dark.svg")
MARKS_D = inline(f"{slug}-mark-small-dark-on-light.svg")
WORD_D, WORD_L = inline(f"{slug}-wordmark-dark-on-light.svg"), inline(f"{slug}-wordmark-light-on-dark.svg")
APP, APP_SQ, FAV = inline(f"{slug}-app-icon.svg"), inline(f"{slug}-app-icon-square.svg"), inline("favicon.svg")
INK, PAPER, AMBER = L["ink"]["hex"], L["paper"]["hex"], L["accent"]["hex"]

# icons, read from the app so the guide never drifts from the set
ICON_SRC = (REPO / "app" / "components" / "Icon.tsx").read_text()
ICONS = dict(re.findall(r'^\s+(\w+): "([^"]+)",', ICON_SRC, re.M))


def icon(name, cls=""):
    return f'<svg class="icon {cls}" viewBox="0 0 20 20" aria-hidden="true"><path d="{ICONS[name]}"/></svg>'


def fonts_css():
    out = []
    for fam, f in (("Host Grotesk", FONT_SANS), ("Atkinson Hyperlegible Mono", FONT_MONO)):
        b = base64.b64encode(f.read_bytes()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:300 800;font-display:block;src:url(data:font/woff2;base64,{b}) format('woff2');}}")
    return "\n".join(out)


def line(rows, src, src_icon, app, answer, caps=True, small=False):
    held = "".join(f'<span class="held">{r}</span>' for r in rows)
    cap = '<span class="cap l">Raw data. Stays private.</span><span class="cap r">The answer. All the app gets.</span>' if caps else ""
    return (f'<div class="line"><div class="raw"><span class="label row" style="gap:6px">{icon(src_icon, "s")}{src}</span>{held}</div>'
            f'<div class="ans"><span class="label">{app} gets</span><span class="answer"{' style="font-size:20px"' if small else ''}>{answer}</span></div>'
            f'<span class="badge">{MARK_D}{NAME}</span>{cap}</div>')


CAL = ["Mon 10:00 Physio appointment", "Tue 13:00 Lunch with Sam, Café Lindt", "Wed 18:00 Therapy session", "Thu 11:00 Job interview at Acme"]
LINE_CAL = line(CAL, "Lea's calendar", "calendar", "A tutoring site", "Tuesday 15:00 or Thursday 09:00")

# ---------- colour ----------
NAMES = {
    "paper": ("Paper", "The page"), "paper-3": ("Tray", "Holds the product"), "rule": ("Rule", "Hairlines"), "rule-2": ("Rule strong", "Control borders"),
    "muted": ("Muted", "Labels, secondary text"), "ink-2": ("Ink soft", "Body text"), "ink": ("Ink", "Headings, the main action"),
    "accent": ("Amber", "The answer. The person's side. Fills only"), "accent-soft": ("Amber soft", "The answer chip"), "accent-text": ("Amber text", "Amber as text or icon"),
    "accent-ink": ("Amber ink", "Text on an amber fill"), "cool": ("Blue", "What the system measured or wrote"), "cool-soft": ("Blue soft", "Behind measured values"),
    "ok": ("Green", "Released, yes. Status only"), "ok-soft": ("Green soft", "Behind released"), "bad": ("Red", "Refused, no. Status only"), "bad-soft": ("Red soft", "Behind refused"),
    "violet": ("Violet", "Only the changing headline word"), "violet-soft": ("Violet soft", "Only the changing headline word"),
}


def sw(key):
    n, m = NAMES[key]; c = L[key]
    edge = " edge" if key in ("paper", "paper-3", "rule") or key.endswith("soft") else ""
    return f'<div class="sw"><i class="{edge.strip()}" style="background:{c["oklch"]}"></i><b>{n}</b><span>{m}</span><code>{c["hex"]}<br>{c["oklch"]}</code></div>'


ROW1 = ["paper", "paper-3", "rule", "rule-2", "muted", "ink-2", "ink"]
ROW2 = ["accent", "accent-soft", "accent-text", "accent-ink", "cool", "cool-soft"]
ROW3 = ["ok", "ok-soft", "bad", "bad-soft", "violet", "violet-soft"]
SWATCHES = "".join(sw(k) for k in ROW1) + "".join(sw(k) for k in ROW2) + "<div></div>" + "".join(sw(k) for k in ROW3) + "<div></div>"

PAIRS = [
    ("Headings", "ink", "paper"), ("Body text", "ink-2", "paper"), ("Labels", "muted", "paper"), ("Labels in a tray", "muted", "paper-3"),
    ("Main button", "paper", "ink"), ("The answer chip", "ink", "accent-soft"), ("Amber label", "accent-text", "accent-soft"), ("Amber text on white", "accent-text", "paper"),
    ("Step marker", "accent-ink", "accent"), ("Measured value", "cool", "cool-soft"), ("Released", "ok", "ok-soft"), ("Refused", "bad", "bad-soft"),
    ("The dot on dark", "accent", "ink"), ("Amber on white", "accent", "paper"),
]


def pair(label, fg, bg):
    r = contrast(L[fg]["hex"], L[bg]["hex"])
    if r >= 7: v, c = "AAA", "ok"
    elif r >= 4.5: v, c = "AA", "ok"
    elif r >= 3: v, c = "Large text only", "person"
    else: v, c = "Fills only", "bad"
    return (f'<div class="pair"><i style="color:{L[fg]["oklch"]};background:{L[bg]["oklch"]}">Answer</i>'
            f'<span><b>{label}</b> <span class="muted">{NAMES[fg][0]} on {NAMES[bg][0]}</span></span><span class="ratio">{r:.1f} : 1</span><span class="chip {c}">{v}</span></div>')


PAIR_ROWS = "".join(pair(*p) for p in PAIRS)
DARK_SW = "".join(f'<div style="display:grid;gap:6px"><i style="display:block;height:44px;border-radius:8px;background:{D[k]["oklch"]};border:1px solid oklch(31% 0.01 250)"></i>'
                  f'<span class="xs" style="color:oklch(83% 0.008 250)">{NAMES[k][0]}</span><code class="mono" style="font-size:11px;color:oklch(71% 0.01 250)">{D[k]["hex"]}</code></div>'
                  for k in ("paper", "ink", "accent", "cool", "ok", "bad"))

# ---------- logo diagrams ----------
g = MARK
grid = "".join(f'<path d="M{i} 0v20M0 {i}h20" stroke="{L["rule-2"]["hex"]}" stroke-width="{0.06 if i % 5 else 0.1}"/>' for i in range(21))
CONSTRUCT = f'<svg viewBox="-1 -1 22 22" style="width:100%;height:100%">{grid}{mark_body(INK, AMBER)}</svg>'

LW = 75.78
X = MARK["rw"] + MARK["sw"]  # 8.5: the clear space unit
soft = L["accent-soft"]["hex"]; at = L["accent-text"]["hex"]
lock_inner = re.sub(r"^<svg[^>]*>|</svg>$", "", LOCK_D)
CLEAR = (f'<svg viewBox="{-X - 3} {-X - 3} {LW + 2 * X + 6} {20 + 2 * X + 6}" style="width:100%;height:auto">'
         f'<rect x="{-X}" y="{-X}" width="{LW + 2 * X}" height="{20 + 2 * X}" fill="{soft}" rx="1"/>'
         f'<rect x="0" y="0" width="{LW}" height="20" fill="{PAPER}"/>'
         f'<rect x="{-X}" y="{-X}" width="{LW + 2 * X}" height="{20 + 2 * X}" fill="none" stroke="{at}" stroke-width="0.15" stroke-dasharray="0.8 0.6" rx="1"/>'
         f'{lock_inner}'
         + "".join(f'<text x="{x}" y="{y}" font-family="Host Grotesk" font-size="3" font-weight="500" fill="{at}" text-anchor="middle">x</text>'
                   for x, y in ((-X / 2, 11), (LW + X / 2, 11), (LW / 2, -X / 2 + 1), (LW / 2, 20 + X / 2 + 1)))
         + f'<path d="M1 {-1.2}h{X}M1 {-2}v1.6M{1 + X} {-2}v1.6" stroke="{at}" stroke-width="0.2" fill="none"/>'
         f'<text x="{1 + X / 2}" y="-2.6" font-family="Host Grotesk" font-size="2.4" font-weight="500" fill="{at}" text-anchor="middle">x</text></svg>')


def lockup(dot=AMBER, ink=INK, with_line=True, swap=False, word=True, extra=""):
    b = f'<rect x="1.75" y="3.5" width="7" height="13" rx="2.25" stroke="{ink}" stroke-width="1.5" fill="none"/>'
    if with_line: b += f'<path d="M11.75 2v16" stroke="{ink}" stroke-width="1.5" stroke-linecap="round"/>'
    b += f'<circle cx="16.5" cy="10" r="2.5" fill="{dot}"/>'
    if swap: b = f'<g transform="translate(20 0) scale(-1 1)">{b}</g>'
    w = re.search(r'(<path transform="translate\(26[^>]*/>)', LOCK_D).group(1).replace(INK, ink) if word else ""
    return f'<svg viewBox="0 -2 {LW if word else 20} 24" {extra}>{b}{w}</svg>'


serif = lockup(word=False).replace("</svg>", "").replace('viewBox="0 -2 20 24"', f'viewBox="0 -2 {LW} 24"') + f'<text x="26" y="17.25" font-family="Georgia, serif" font-style="italic" font-size="19" fill="{INK}">{NAME}</text></svg>'
MISUSE = [
    (lockup(dot=L["cool"]["hex"]), "Don't recolour the dot. The answer is always amber."),
    (lockup(extra='style="transform:scaleX(1.5)"'), "Don't stretch or squeeze it."),
    (lockup(with_line=False), "Don't drop the line. Without the boundary there is no idea."),
    (lockup(swap=True), "Don't flip it. Data is on the left, the answer on the right."),
    (lockup(extra='style="transform:rotate(-12deg)"'), "Don't rotate it."),
    (serif, "Don't reset the name in another typeface."),
    (lockup(extra='style="filter:drop-shadow(0 4px 4px rgba(0,0,0,.45))"'), "Don't add shadows, outlines or gradients."),
    (lockup(), "Don't place it on amber, on photos or on busy backgrounds."),
]
MISUSE_HTML = "".join(
    f'<div><div class="art"{" style=" + chr(34) + "background:" + AMBER + chr(34) if i == 7 else ""}>{art}</div><p>{icon("x", "s bad")}<span>{txt}</span></p></div>'
    for i, (art, txt) in enumerate(MISUSE))

ICON_GRID = "".join(f'<div>{icon(n)}<span>{n}</span></div>' for n in ICONS) + f'<div><span style="width:30px;height:30px;display:block">{MARK_D}</span><span>the mark</span></div>'
igrid = "".join(f'<path d="M{i} 0v20M0 {i}h20" stroke="{L["rule-2"]["hex"]}" stroke-width="{0.05 if i % 5 else 0.1}"/>' for i in range(21))
ICON_BIG = f'<svg viewBox="-1 -1 22 22" style="width:100%;height:100%">{igrid}<path d="{ICONS["calendar"]}" fill="none" stroke="{INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'


def rot(word, ic, tone=""):
    return f'<span class="rot {tone}">{icon(ic)}{word}</span>'


OG = (f'<div class="og"><div class="row" style="justify-content:space-between"><span class="lock">{LOCK_D}</span><span class="label">{TAGLINE}</span></div>'
      f'<h1>Share the answer,<br>not your {rot("calendar", "calendar")}</h1>'
      + line(CAL[:2], "Lea's calendar", "calendar", "A tutoring site", "Tuesday 15:00 or Thursday 09:00", caps=False) + '</div>')

SLIDE = (f'<div class="slide"><div class="row" style="justify-content:space-between"><span class="lock">{LOCK_D}</span><span class="label" style="font-size:20px">Slide title</span></div>'
         f'<h1>One question.<br>One {rot("answer", "check")}</h1>'
         f'<div class="row" style="justify-content:space-between;font-size:20px;color:var(--muted)"><span>{TAGLINE}</span><span class="mono">01</span></div></div>')

N = [0]
def sheet(head, body, cls="", wide=False):
    N[0] += 1
    h = f'<h2 class="head{" wide" if wide else ""}">{head}</h2>' if head else "<div></div>"
    return (f'<section class="sheet {cls}">{h}{body}'
            f'<footer><span class="row" style="gap:8px">{MARKS_D}{NAME} brand guide</span><span class="mono">{N[0]:02d}</span></footer></section>')


S = []

# 1 cover
S.append(f'''<section class="sheet" style="grid-template-rows:auto 1fr auto;padding-bottom:60px">
<div class="row" style="justify-content:space-between"><span style="height:40px;display:block">{LOCK_D.replace("<svg ", '<svg style="height:40px;width:auto" ')}</span><span class="label">Brand guide 0.1, November 2026</span></div>
<h1 style="font-size:124px;line-height:1.0;align-self:center">Share the answer,<br>not your {rot("calendar", "calendar")}</h1>
<div style="height:280px;display:grid">{LINE_CAL}</div></section>''')
N[0] = 1

# 2 the idea
S.append(sheet(f'{TAGLINE} <span>An app that needs one answer should get one answer, not everything.</span>', f'''
<div class="cols c57">
 <div class="stack l">
  <div class="stack" style="font-size:18px;line-height:1.5;max-width:30em">
   <p>Apps ask for a whole calendar, a bank account or a customer database when all they need is one answer. When is this person free? Roughly how much do they spend on groceries? Can this order be refunded?</p>
   <p><b>{NAME} stands between the data and the app.</b> The app asks a question. {NAME} looks at the data privately, checks the answer against public rules, and sends back only the answer.</p>
   <p>Whoever owns the data stays in charge: a monthly limit on what any app can learn, a receipt for every answer, and a button to stop. A person approves in a small window, or a company sets the policy for its own data.</p>
  </div>
  <ul class="ruled tight">
   <li><b>Plain</b><span>Everyday words. "Question" and "answer".</span></li>
   <li><b>Exact</b><span>Colour and type carry meaning, never decoration.</span></li>
   <li><b>Calm</b><span>White page, few elements, no shadows, quiet motion.</span></li>
   <li><b>Open</b><span>Open source, public rules, and honest about what is not built yet.</span></li>
  </ul>
 </div>
 <div class="tray stack l" style="align-content:stretch;grid-template-rows:1fr auto">
  {LINE_CAL}
  <div class="cols c3" style="gap:20px">
   <div class="stack s"><span class="row" style="gap:8px">{icon("person", "amber")}<b>1. The person</b></span><span class="small muted">Whose data it is. We speak to them first.</span></div>
   <div class="stack s"><span class="row" style="gap:8px">{icon("database")}<b>2. The business</b></span><span class="small muted">Needs answers from data it should not hand over.</span></div>
   <div class="stack s"><span class="row" style="gap:8px">{icon("key")}<b>3. The developer</b></span><span class="small muted">One call, one checked answer. Not only for AI.</span></div>
  </div>
 </div>
</div>'''))

# 3 the mark
S.append(sheet('The mark is the product in three shapes. <span>Data, a line, one answer.</span>', f'''
<div class="cols c57">
 <div class="logo-stage" style="padding:40px"><div style="width:400px;height:400px">{CONSTRUCT}</div></div>
 <div class="stack l" style="align-content:center">
  <ul class="ruled" style="--a:center">
   <li><span class="row" style="gap:10px"><svg viewBox="0 0 20 20" width="28" height="28"><rect x="6" y="3.5" width="7" height="13" rx="2.25" stroke="{INK}" stroke-width="1.5" fill="none"/></svg><b>The data</b></span><span>A rounded rectangle. It stays where it is, on the left. Outline only: {NAME} never holds a copy to show.</span></li>
   <li><span class="row" style="gap:10px"><svg viewBox="0 0 20 20" width="28" height="28"><path d="M10 2v16" stroke="{INK}" stroke-width="1.5" stroke-linecap="round"/></svg><b>The line</b></span><span>The boundary, and {NAME} itself. Taller than the data on both ends: nothing goes around it.</span></li>
   <li><span class="row" style="gap:10px"><svg viewBox="0 0 20 20" width="28" height="28"><circle cx="10" cy="10" r="3.2" fill="{AMBER}"/></svg><b>The answer</b></span><span>One amber dot, the only thing that crosses. The only colour in the logo.</span></li>
  </ul>
  <div class="cols c2" style="gap:20px">
   <div class="card stack s"><div class="row" style="gap:18px;align-items:flex-end"><span style="width:72px">{MARK_D}</span><span style="width:40px">{MARK_D}</span><span style="width:24px">{MARK_D}</span></div><b>Standard</b><span class="small muted">24 px and up. 20 unit grid, 1.5 unit stroke, dot radius 2.5.</span></div>
   <div class="card stack s"><div class="row" style="gap:18px;align-items:flex-end;min-height:72px"><span style="width:24px">{MARKS_D}</span><span style="width:20px">{MARKS_D}</span><span style="width:16px">{MARKS_D}</span></div><b>Small</b><span class="small muted">16 to 24 px. Stroke 2, dot radius 2.75. Never below 16 px.</span></div>
  </div>
 </div>
</div>'''))

# 4 lockups
S.append(sheet('One lockup, two tones. <span>Mark on the left, name on the right, on white or on ink.</span>', f'''
<div class="cols c2" style="grid-template-rows:1fr auto;gap:24px 40px">
 <div class="logo-stage white"><span style="width:380px">{LOCK_D}</span></div>
 <div class="logo-stage ink"><span style="width:380px">{LOCK_L}</span></div>
 <div class="cols c2" style="gap:24px">
  <div class="stack s"><div class="logo-stage" style="padding:14px 24px;height:150px"><div style="width:100%;max-width:290px">{CLEAR}</div></div><b>Clear space</b><span class="small muted">Keep x free on every side. x is the width of the data rectangle.</span></div>
  <div class="stack s"><div class="logo-stage" style="height:150px"><div class="row" style="gap:28px;align-items:center"><span style="height:40px;display:block">{LOCK_D.replace("<svg ", '<svg style="height:40px;width:auto" ')}</span><span style="height:20px;display:block">{LOCK_D.replace("<svg ", '<svg style="height:20px;width:auto" ')}</span></div></div><b>Minimum size</b><span class="small muted">Lockup 20 px high. Below that, use the small mark alone.</span></div>
 </div>
 <div class="cols c2" style="gap:24px">
  <div class="stack s"><div class="logo-stage" style="height:150px"><span style="width:170px">{WORD_D}</span></div><b>Wordmark</b><span class="small muted">Host Grotesk 500, tracking -0.02em, outlined. Cap height equals the data rectangle.</span></div>
  <div class="stack s"><div class="logo-stage" style="height:150px"><div class="row" style="gap:20px"><span style="width:84px">{APP}</span><span style="width:48px">{APP}</span><span style="width:32px">{FAV}</span><span style="width:16px">{FAV}</span></div></div><b>App icon and favicon</b><span class="small muted">Ink square, paper mark, amber dot. The favicon uses the small mark.</span></div>
 </div>
</div>'''))

# 5 misuse
S.append(sheet('Keep it as drawn. <span>Eight things not to do.</span>', f'<div class="misuse" style="align-self:start">{MISUSE_HTML}</div>'))

# 6 palette
S.append(sheet('Colour carries meaning and nothing else. <span>White page, near-black type, one amber.</span>', f'''
<div class="stack" style="gap:14px"><div class="swgrid">{SWATCHES}</div>
<p class="xs muted">oklch is the source of truth (app/tokens.css). Hex is the nearest sRGB colour, for tools that need it.</p></div>''', wide=True))

# 7 pairings
S.append(sheet('Pairings that pass. <span>Amber is for fills; text uses Amber text.</span>', f'''
<div class="cols c75">
 <div>{PAIR_ROWS}</div>
 <div class="stack l">
  <div class="stack s"><b>How much of each</b>
   <div style="display:grid;grid-template-columns:62fr 20fr 12fr 4fr 2fr;height:64px;border-radius:12px;overflow:hidden;border:1px solid var(--rule)"><i style="background:var(--paper)"></i><i style="background:var(--tray)"></i><i style="background:var(--ink)"></i><i style="background:var(--amber)"></i><i style="background:var(--cool)"></i></div>
   <span class="small muted">Mostly white, grey trays for the product, ink for type and the main action, a little amber. Blue, green and red only where they mean something.</span></div>
  <ul class="ruled tight ic">
   <li><span style="padding-top:4px">{icon("check", "s ok")}</span><span>One accent. Amber marks the answer and the person's side.</span></li>
   <li><span style="padding-top:4px">{icon("x", "s bad")}</span><span>Never swap meanings, never add a colour. Violet lives only in the changing headline word.</span></li>
   <li><span style="padding-top:4px">{icon("x", "s bad")}</span><span>No gradients, no shadows, no tinted photos.</span></li>
  </ul>
  <div class="tray ink stack s" style="padding:20px"><b style="color:oklch(95% 0.005 250)">Dark variant</b><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px">{DARK_SW}</div><span class="xs" style="color:oklch(71% 0.01 250)">Optional, for a container that should stand apart, such as a screen in a dim room. Light is the default everywhere.</span></div>
 </div>
</div>'''))

# 8 typography
S.append(sheet('Two typefaces. <span>One speaks, one reports.</span>', f'''
<div class="cols c57">
 <div class="stack" style="grid-template-rows:1fr auto;align-content:stretch">
  <div class="tray stack" style="align-content:space-between"><div class="spec">Aa</div>
   <div class="stack s"><b style="font-size:22px;letter-spacing:-0.025em">Host Grotesk</b><span class="small muted">Everything people read. Weights 400 and 500 only. Headings 500, sentence case, tracking -0.045em.</span>
   <span style="font-size:20px;color:var(--ink);letter-spacing:-0.01em">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 €?!</span></div></div>
  <div class="tray stack s"><div class="mono" style="font-size:34px;line-height:1.1;color:var(--cool);letter-spacing:-0.04em">{{ "answer": true }}</div>
   <b style="font-size:22px;letter-spacing:-0.025em">Atkinson Hyperlegible Mono</b><span class="small muted">Only what the system wrote: JSON, ids, hashes, numbers with units. Never a label, heading or button.</span></div>
 </div>
 <table class="scale">
  <tr><td style="font-size:72px;font-weight:500;letter-spacing:-0.045em;line-height:1.02">Share the answer</td><td>Display<br>44 to 84 / 1.02 / -0.045em / 500</td></tr>
  <tr><td style="font-size:48px;font-weight:500;letter-spacing:-0.045em;line-height:1.1">You stay in control</td><td>Section<br>32 to 56 / 1.1 / -0.045em / 500</td></tr>
  <tr><td style="font-size:34px;font-weight:500;letter-spacing:-0.045em;line-height:1.12">Now it's one question</td><td>Heading<br>26 to 42 / 1.12 / -0.045em / 500</td></tr>
  <tr><td style="font-size:19px;font-weight:500;letter-spacing:-0.025em">Stop any time</td><td>Title<br>19 / 1.25 / -0.025em / 500</td></tr>
  <tr><td style="font-size:21px;color:var(--ink-2)">Relay sends back only the answer.</td><td>Lead<br>18 to 22 / 1.45 / 0 / 400</td></tr>
  <tr><td style="font-size:16.5px;color:var(--ink-2)">One switch. The app gets nothing more.</td><td>Body<br>16.5 / 1.5 / 0 / 400</td></tr>
  <tr><td class="label">Allowed by</td><td>Label<br>14 / 1.5 / 0 / 500, muted</td></tr>
  <tr><td class="mono" style="color:var(--cool)">find_slots v1 sha256:9f2c…</td><td>Measured<br>0.875em mono / 400</td></tr>
 </table>
</div>'''))

# 9 type rules
def dd(yes, no, why_yes, why_no):
    return (f'<div><span class="tag yes">{icon("check", "s")}{why_yes}</span>{yes}</div>'
            f'<div class="no"><span class="tag no">{icon("x", "s")}{why_no}</span>{no}</div>')

S.append(sheet('Type rules. <span>Tight, medium weight, sentence case.</span>', '<div class="dd" style="align-self:start">'
 + dd('<span style="font-size:38px;font-weight:500;letter-spacing:-0.045em;line-height:1.05;color:var(--ink)">Share the answer</span>', '<span style="font-size:32px;font-weight:800;letter-spacing:0.02em;line-height:1.1;color:var(--ink)">SHARE THE ANSWER</span>', 'Sentence case, 500, tight', 'Uppercase, bold or loose')
 + dd('<span style="font-size:28px;font-weight:500;letter-spacing:-0.045em;color:var(--ink)">You stay in control</span>', '<span style="font-size:12px;letter-spacing:0.14em;font-weight:500;color:var(--amber-text)">PRIVACY PLATFORM</span><span style="font-size:28px;font-weight:500;letter-spacing:-0.045em;color:var(--ink);margin-top:-6px">You stay in control</span>', 'The heading speaks alone', 'An eyebrow above the heading')
 + dd('<span class="row" style="gap:28px"><span class="stack s" style="gap:2px"><span class="label">Allowed by</span><span>The person</span></span><span class="stack s" style="gap:2px"><span class="label">Limit</span><span>6 answers a month</span></span></span>', '<span class="row" style="gap:28px"><span class="stack s" style="gap:2px"><span style="font-size:11px;letter-spacing:0.12em;color:var(--muted)">ALLOWED BY</span><span>The person</span></span><span class="stack s" style="gap:2px"><span style="font-size:11px;letter-spacing:0.12em;color:var(--muted)">LIMIT</span><span>6 answers a month</span></span></span>', 'Labels in the body face, a step smaller', 'Uppercase, letter-spaced labels')
 + dd('<span class="row"><span class="btn primary">Allow for 30 days</span><span class="mono cool">receipt r_8f3a…</span></span>', '<span class="row"><span class="btn primary mono">Allow for 30 days</span><span class="mono" style="font-size:22px;color:var(--ink)">Stop any time</span></span>', 'Mono only for what the system wrote', 'Mono on buttons or headings')
 + dd('<span style="font-size:18px">Apps get <b>answers</b>, not your data.</span>', '<span style="font-size:18px">Apps get <i>answers</i>, <span style="font-weight:800;color:var(--ink)">not your data</span>.</span>', 'Emphasis with 500 and ink', 'Italics or 700 for emphasis')
 + '</div>'))

# 10 icons
S.append(sheet('Icons are drawn, never typed. <span>One stroke weight on a 20 by 20 grid.</span>', f'''
<div class="cols c75">
 <div class="stack l"><div class="icons">{ICON_GRID}</div>
  <div class="tray row" style="gap:14px 24px;padding:24px 28px">
   <span class="row" style="gap:8px">{icon("check", "ok")}It gets up to 3 free times</span>
   <span class="row" style="gap:8px">{icon("x", "bad")}It never sees your calendar</span>
   <span class="chip person">{icon("person", "s")}The person</span><span class="chip cool">{icon("lock", "s")}Sealed</span><span class="chip ok">{icon("check", "s")}Released</span><span class="chip bad">{icon("x", "s")}Refused</span>
   <span class="btn">Read the contracts{icon("arrow", "s")}</span>
  </div></div>
 <div class="stack l"><div class="logo-stage" style="height:270px;padding:20px"><div style="width:230px;height:230px">{ICON_BIG}</div></div>
  <ul class="ruled tight one">
   <li>Stroke 1.6 units, round caps and joins, no fills.</li>
   <li>Inherits the text colour. Colour only by meaning: green yes, red no, amber the person, blue the system.</li>
   <li>Sizes 15, 18 and 26 px next to text; an icon never stands in for a label.</li>
   <li>No emoji, no arrows or check marks typed as text. If one is missing, draw it on the grid.</li>
  </ul></div>
</div>'''))

# 11 motifs
S.append(sheet('Four signatures. <span>If a layout uses these, it looks like us.</span>', f'''
<div class="cols c2" style="grid-template-rows:1fr 1fr;gap:24px 32px">
 <div class="stack s" style="grid-template-rows:1fr auto;align-content:stretch">{line(CAL[:3], "Lea's calendar", "calendar", "A tutoring site", "Tuesday 15:00 or Thursday 09:00", small=True)}<p class="small"><b>The {NAME} line.</b> <span class="muted">An amber vertical line. Raw data on the grey left, one answer on the white right. Never horizontal, never reversed.</span></p></div>
 <div class="stack s" style="grid-template-rows:1fr auto;align-content:stretch"><div class="tray row" style="gap:14px;align-content:center;background:var(--paper)"><span class="answer">Tuesday 15:00 or Thursday 09:00</span><span class="answer">Between €250 and €350</span><span class="answer s">Yes, refundable</span><span class="answer s">Vegetarian, flies from Berlin</span></div><p class="small"><b>The answer chip.</b> <span class="muted">Amber soft, ink text, 500, rounded. Reserved for what the app receives. Nothing else gets this fill.</span></p></div>
 <div class="stack s" style="grid-template-rows:1fr auto;align-content:stretch"><div class="tray center"><div class="card stack" style="width:320px;border-radius:20px;border-color:var(--rule-2)"><span class="row" style="gap:7px;font-weight:500;color:var(--ink)"><span style="width:18px">{MARK_D}</span>{NAME}</span><b style="font-size:19px;letter-spacing:-0.025em;line-height:1.2">Luma Tutoring wants to know when you're free</b><span class="btn primary" style="width:100%">Allow for 30 days</span></div></div><p class="small"><b>Grey trays.</b> <span class="muted">A soft grey rounded tray (radius 22) holds the working product. One level only: no tray inside a tray, no shadow.</span></p></div>
 <div class="stack s" style="grid-template-rows:1fr auto;align-content:stretch"><div class="tray" style="background:var(--paper);display:grid;grid-template-columns:auto auto;gap:10px 28px;align-content:center;justify-content:center;font-size:34px;font-weight:500;letter-spacing:-0.045em;color:var(--ink);line-height:1.2"><span>not your {rot("calendar", "calendar")}</span><span>not your {rot("bank account", "bank", "blue")}</span><span>not your {rot("documents", "file", "green")}</span><span>not your {rot("customer data", "database", "violet")}</span></div><p class="small"><b>The changing word.</b> <span class="muted">One word in the headline swaps every 2.6 seconds, each with its icon and tint. Still images use "calendar" in amber.</span></p></div>
</div>'''))

# 12 motion
curve = f'<svg viewBox="-6 -6 112 112" style="width:150px;height:150px"><path d="M0 100V0M0 100H100" stroke="{L["rule-2"]["hex"]}" stroke-width="1" fill="none"/><path d="M0 100C16 0 30 0 100 0" stroke="{INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="100" cy="0" r="5" fill="{AMBER}"/></svg>'
def frame(dotx, show, cap):
    a = '<span class="answer s" style="position:absolute;left:55%;top:66%;transform:translateY(-50%);white-space:nowrap;font-size:14px;padding:7px 10px">Tue 15:00</span>' if show else ""
    dot = f'<i style="position:absolute;left:{dotx}%;top:66%;width:14px;height:14px;margin:-7px;border-radius:50%;background:var(--amber)"></i>' if dotx else ""
    return (f'<div class="stack s"><div style="position:relative;height:220px;border-radius:14px;overflow:hidden;border:1px solid var(--rule);background:linear-gradient(90deg,var(--tray) 50%,var(--paper) 50%)">'
            f'<i style="position:absolute;left:50%;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--amber)"></i>'
            f'<span class="held" style="position:absolute;left:7%;top:22%">Mon 10:00</span><span class="held" style="position:absolute;left:7%;top:38%">Tue 13:00</span>{dot}{a}</div><span class="small">{cap}</span></div>')

S.append(sheet('Motion shows the product working. <span>It never decorates.</span>', f'''
<div class="cols c57">
 <ul class="ruled one" style="align-self:start">
  <li><span><b>Things cross the line, left to right.</b> <span class="muted">The one story we animate: a question goes in, an amber dot crosses, the answer appears.</span></span></li>
  <li><span><b>Only transform, opacity and colour.</b> <span class="muted">Nothing that reflows the page. Never "transition: all".</span></span></li>
  <li><span><b>Fast out, soft landing.</b> <span class="muted">Ease-out for everything that enters. 120 ms for presses, 220 ms for states, 420 ms for arrivals.</span></span></li>
  <li><span><b>One thing moves at a time.</b> <span class="muted">Loops are slow: the headline word every 2.6 s, steps every 6 s. They stop when someone takes over.</span></span></li>
  <li><span><b>Every effect has a still.</b> <span class="muted">With reduced motion the final state shows at once. Nothing is hidden behind an animation.</span></span></li>
 </ul>
 <div class="tray stack l" style="align-content:space-between">
  <div class="cols c3" style="gap:14px">{frame(24, False, "<b>1.</b> A question goes in")}{frame(50, False, "<b>2.</b> The dot crosses the line")}{frame(0, True, "<b>3.</b> The answer appears")}</div>
  <div class="row" style="gap:36px;align-items:flex-end;flex-wrap:nowrap">{curve}
   <div class="stack s" style="flex:1"><span class="label">Ease-out</span><span class="mono">cubic-bezier(0.16, 1, 0.3, 1)</span>
    <div class="stack s" style="margin-top:14px;gap:10px">
     <div class="row" style="gap:12px"><i style="width:48px;height:10px;border-radius:5px;background:var(--ink)"></i><span class="mono">120 ms</span><span class="small muted">press, hover</span></div>
     <div class="row" style="gap:12px"><i style="width:88px;height:10px;border-radius:5px;background:var(--ink)"></i><span class="mono">220 ms</span><span class="small muted">state change</span></div>
     <div class="row" style="gap:12px"><i style="width:168px;height:10px;border-radius:5px;background:var(--ink)"></i><span class="mono">420 ms</span><span class="small muted">something arrives</span></div>
    </div></div></div>
 </div>
</div>'''))

# 13 voice
def ba(before, after):
    return (f'<div class="no"><span class="tag no">{icon("x", "s")}Before</span><span>{before}</span></div>'
            f'<div><span class="tag yes">{icon("check", "s")}After</span><span style="color:var(--ink)">{after}</span></div>')

S.append(sheet('Say it plainly. <span>Question and answer, not operation and result.</span>', f'''
<div class="cols c48">
 <div class="stack l">
  <ul class="ruled tight one">
   <li><span><b>Plain words first.</b> <span class="muted">Short sentences. If a twelve-year-old would stumble, rewrite.</span></span></li>
   <li><span><b>The person, then the business, then the developer.</b> <span class="muted">Technical terms live in docs and the console.</span></span></li>
   <li><span><b>Show, then tell.</b> <span class="muted">A working example beats a paragraph.</span></span></li>
   <li><span><b>Honest about limits.</b> <span class="muted">Say what is not built yet. Never invent customers, numbers or quotes.</span></span></li>
  </ul>
  <div class="tray stack s" style="padding:20px"><span class="label">We say</span><div class="row" style="gap:8px"><span class="chip person">question</span><span class="chip person">answer</span><span class="chip person">limit</span><span class="chip person">approval window</span><span class="chip person">receipt</span><span class="chip person">stop sharing</span></div>
   <span class="label" style="margin-top:8px">Only in developer areas</span><div class="row" style="gap:8px"><span class="chip">operation</span><span class="chip">result</span><span class="chip">bits</span><span class="chip">consent widget</span><span class="chip">grant</span><span class="chip">revoke</span></div></div>
 </div>
 <div class="dd tightdd" style="align-self:start">
  {ba("An open-source boundary that lets apps run approved operations on personal data and receive only the result.", "Apps ask a question about your data. They get the answer, not the data.")}
  {ba("Grant the application scoped access via the consent widget.", "Luma Tutoring wants to know when you're free. It gets up to 3 free times.")}
  {ba("Disclosure budget: 12 bits per 30 days.", "A limit on how much any app can learn about you in a month.")}
  {ba("Operation completed. Result returned to client.", "Luma Tutoring got 3 free times. Today, 10:27.")}
  {ba("Revoke grant", "Stop sharing")}
  {ba("Military-grade, zero-trust privacy you can rely on.", "Relay can technically read the data it works on. Sealed servers are planned, not built.")}
 </div>
</div>'''))

# 14 applications
S.append(sheet('In use. <span>The same few parts, wherever the brand shows up.</span>', f'''
<div style="display:grid;grid-template-columns:504px 486px 1fr;gap:20px 28px;align-content:start;align-items:start">
 <div class="stack s"><div class="frame" style="width:504px;height:265px"><div style="zoom:0.42">{OG}</div></div><span class="small"><b>Social card</b> <span class="muted">1200 by 630</span></span></div>
 <div class="stack s"><div class="frame" style="width:486px;height:274px"><div style="zoom:0.38">{SLIDE}</div></div><span class="small"><b>Slide title</b> <span class="muted">16 to 9</span></span></div>
 <div class="stack s" style="grid-row:span 2"><div class="badge-card" style="zoom:0.8"><span>{LOCK_L}</span><div style="align-self:end;display:grid;gap:4px"><span style="font-size:34px;font-weight:500;letter-spacing:-0.045em;line-height:1.05">Your name</span><span style="color:oklch(83% 0.008 250)">Your role</span></div><span class="answer s" style="justify-self:start;margin-top:22px">Ask me one question</span></div><span class="small"><b>Event badge</b> <span class="muted">on ink</span></span></div>
 <div class="row" style="gap:28px;align-items:flex-start;flex-wrap:nowrap">
  <div class="stack s"><div class="bizcard" style="zoom:0.92"><span>{LOCK_D}</span><div style="display:grid;gap:2px"><b>First Last</b><span class="small muted">Role</span><span class="mono" style="font-size:12px;color:var(--cool);margin-top:6px">name@your-domain</span></div><i style="position:absolute;top:0;bottom:0;right:64px;width:2px;background:var(--amber)"></i><i style="position:absolute;top:50%;right:26px;width:14px;height:14px;margin-top:-7px;border-radius:50%;background:var(--amber)"></i></div><span class="small"><b>Business card</b> <span class="muted">85 by 55 mm</span></span></div>
  <div class="stack s"><div class="tray" style="padding:14px 14px 0;width:150px;height:184px;display:grid;align-content:end"><span class="tab">{FAV}{NAME}</span></div><span class="small"><b>Favicon</b> <span class="muted">32 and 16 px</span></span></div>
 </div>
 <div class="row" style="gap:24px;align-items:flex-start;flex-wrap:nowrap">
  <div class="stack s"><div class="tray row" style="gap:20px;height:184px;padding:0 26px;flex-wrap:nowrap"><span style="width:96px">{APP}</span><span style="width:52px">{APP}</span></div><span class="small"><b>App icon</b> <span class="muted">512 and 180 px</span></span></div>
  <div class="stack s"><div class="tray center" style="height:184px;width:214px;background:var(--ink);border-color:var(--ink)"><span style="width:150px">{LOCK_L}</span></div><span class="small"><b>On ink</b> <span class="muted">stickers, merch</span></span></div>
 </div>
</div>''', wide=True))

# 15 files and decisions
S.append(sheet('What is in the box. <span>And five things for the owner to confirm.</span>', f'''
<div class="cols c2">
 <div class="tray" style="align-self:start"><pre class="mono" style="font-size:13px;line-height:1.75;color:var(--ink-2);white-space:pre">brand/
  {slug}-brand-guide.html     <span class="muted">this guide</span>
  {slug}-brand-guide.pdf      <span class="muted">the same, 15 pages</span>
  og-image.png               <span class="muted">1200 by 630 social card</span>
  tokens.json                <span class="muted">design tokens</span>
  NOTES.md                   <span class="muted">proposals for the live site</span>
  logo/
    {slug}-mark-*.svg          <span class="muted">mark, 24 px and up</span>
    {slug}-mark-small-*.svg    <span class="muted">mark, 16 to 24 px</span>
    {slug}-wordmark-*.svg      <span class="muted">the name alone</span>
    {slug}-lockup-*.svg        <span class="muted">mark and name</span>
    {slug}-app-icon*.svg       <span class="muted">rounded and full-bleed</span>
    favicon.svg, *-512.png, *-180.png, *-32.png
  src/                       <span class="muted">build scripts</span></pre>
  <p class="small muted" style="margin-top:14px">Each logo comes dark-on-light and light-on-dark. The name is set once, in <span class="mono">src/brandlib.py</span>; a rebuild redraws every file.</p></div>
 <ul class="ruled one" style="align-self:start">
  <li><span><b>1. The amber.</b> <span class="muted">{L["accent"]["oklch"]}, {AMBER}, the same on light and dark. It is the site's current value.</span></span></li>
  <li><span><b>2. The tagline.</b> <span class="muted">"{TAGLINE}" next to the logo; "Share the answer, not your…" stays the headline.</span></span></li>
  <li><span><b>3. The refined mark.</b> <span class="muted">Centred on its grid, a slightly larger dot, and a heavier version for 16 to 24 px. Otherwise unchanged.</span></span></li>
  <li><span><b>4. A dark app icon.</b> <span class="muted">Ink square with a paper mark. On white the amber dot is too faint at 16 px.</span></span></li>
  <li><span><b>5. The name.</b> <span class="muted">"{NAME}" may clash with existing trademarks. Nothing here depends on the letters; check before a public launch.</span></span></li>
 </ul>
</div>'''))

css = (SRC / "guide.css").read_text()
head = f'<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>{fonts_css()}\n{css}</style>'
script = "<script>(function(){function z(){document.documentElement.style.setProperty('--zoom',Math.min(1,(window.innerWidth-32)/1440))}z();addEventListener('resize',z)})()</script>"
html = f'<!doctype html><html lang="en"><head>{head}<title>{NAME} brand guide</title></head><body><main class="book">{"".join(S)}</main>{script}</body></html>'
(BRAND / f"{slug}-brand-guide.html").write_text(html)
(SRC / "og.html").write_text(f'<!doctype html><html lang="en"><head>{head}<title>{NAME}</title><style>html{{background:#fff}}body{{margin:0}}</style></head><body>{OG}</body></html>')
print("sheets", len(S), "bytes", len(html))
