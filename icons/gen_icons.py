#!/usr/bin/env python3
"""Icon-Vorschläge im Stil der App-Familie (Schichtbuch, ZNA-Navi, Wissen RD, Board):
Anthrazit-Metallic mit Flocken und Glanz, Chrom/Silber, Neon-Rubin-Puls als Familienzeichen,
ein kleiner Akzent (Gold wie Schichtbuch/Wissen RD, Blau wie ZNA-Navi).

Aufruf: python3 icons/gen_icons.py  → icons/vorschlag-1.svg … -3.svg
"""
import math, pathlib

HIER = pathlib.Path(__file__).parent

# Gemeinsame Definitionen – Werte übernommen aus Schichtbuch- und ZNA-Navi-Icon
DEFS = """<linearGradient id="paint" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#4a4f56"/><stop offset="0.38" stop-color="#2a2d31"/><stop offset="0.62" stop-color="#1b1d20"/><stop offset="1" stop-color="#33373c"/></linearGradient>
<linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0.30" stop-color="#fff" stop-opacity="0"/><stop offset="0.46" stop-color="#fff" stop-opacity="0.16"/><stop offset="0.52" stop-color="#fff" stop-opacity="0.04"/><stop offset="0.62" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="silver" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#d9dde2"/><stop offset="0.55" stop-color="#aab1b9"/><stop offset="1" stop-color="#eef1f4"/></linearGradient>
<linearGradient id="silverD" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#f4f6f8"/><stop offset="0.5" stop-color="#9aa1a9"/><stop offset="1" stop-color="#e6e9ec"/></linearGradient>
<filter id="flake" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7"/>
  <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 3 -1.55"/>
  <feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity="0.55"/></filter>
<filter id="neon" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="gb" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b1"/><feGaussianBlur in="SourceGraphic" stdDeviation="24" result="b2"/>
  <feMerge><feMergeNode in="b2"/><feMergeNode in="b2"/><feMergeNode in="b1"/><feMergeNode in="b1"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<radialGradient id="rubyGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ff3a64" stop-opacity="0.34"/><stop offset="1" stop-color="#ff3a64" stop-opacity="0"/></radialGradient>
<linearGradient id="ruby" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#ff9aae"/><stop offset="0.30" stop-color="#ff2f5f"/><stop offset="0.52" stop-color="#a8002c"/>
  <stop offset="0.72" stop-color="#ff4a70"/><stop offset="1" stop-color="#6b0620"/></linearGradient>
<linearGradient id="rubyU" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="700">
  <stop offset="0" stop-color="#ff9aae"/><stop offset="0.30" stop-color="#ff2f5f"/><stop offset="0.52" stop-color="#a8002c"/>
  <stop offset="0.72" stop-color="#ff4a70"/><stop offset="1" stop-color="#6b0620"/></linearGradient>
<radialGradient id="sun" cx="0.38" cy="0.32" r="0.7"><stop offset="0" stop-color="#fff6c8"/><stop offset="0.45" stop-color="#ffcf3d"/><stop offset="1" stop-color="#b87800"/></radialGradient>
<linearGradient id="goldL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset="0.5" stop-color="#ffcf3d"/><stop offset="1" stop-color="#b87800"/></linearGradient>
<radialGradient id="knob" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#e8f6ff"/><stop offset=".35" stop-color="#5fc0ff"/><stop offset="1" stop-color="#0b4f9e"/></radialGradient>"""

HINTERGRUND = """<rect width="1024" height="1024" fill="url(#paint)"/>
<rect width="1024" height="1024" fill="#fff" filter="url(#flake)" opacity="0.10"/>
<rect width="1024" height="1024" fill="url(#sheen)"/>
<circle cx="512" cy="512" r="420" fill="url(#rubyGlow)"/>"""


def puls(d, w=40):
    """Neon-Rubin-Puls in drei Schichten wie Schichtbuch/Wissen RD/Board."""
    return (f'<path d="{d}" fill="none" stroke="#ff2a5c" stroke-width="{w + 14}" stroke-linecap="round" stroke-linejoin="round" filter="url(#neon)" opacity="0.9"/>\n'
            f'<path d="{d}" fill="none" stroke="url(#rubyU)" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>\n'
            f'<path d="{d}" fill="none" stroke="#ffe3ea" stroke-width="{round(w * 0.3)}" stroke-linecap="round" stroke-linejoin="round"/>')


def svg(titel, motiv):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" role="img" aria-label="{titel}">\n'
            f'<defs>\n{DEFS}\n</defs>\n{HINTERGRUND}\n{motiv}\n</svg>\n')


# 1 – Einsatzprotokoll: Chrom-Klemmbrett (wie das Buch bei Wissen RD), Gold-Klemme, Puls quer darüber
V1 = f"""<g filter="url(#drop)">
  <rect x="262" y="236" width="500" height="580" rx="64" fill="#000" fill-opacity="0.30" stroke="url(#silver)" stroke-width="30"/>
  <path d="M340 360 H560 M340 424 H500" stroke="#c9ced4" stroke-width="22" stroke-linecap="round"/>
  <path d="M340 712 H540" stroke="#c9ced4" stroke-width="22" stroke-linecap="round" opacity="0.75"/>
</g>
<g filter="url(#drop)">
  <rect x="404" y="196" width="216" height="92" rx="30" fill="url(#goldL)"/>
  <rect x="470" y="222" width="84" height="22" rx="11" fill="#7a5200" opacity="0.55"/>
</g>
{puls("M232 572 H384 L428 480 L484 668 L540 412 L584 572 H792")}"""

# 2 – Tagesring in sieben Schritten: Ring wie Schichtbuch/ZNA-Navi, aber in 7 Segmenten
#     (Meldebild … Übergabe); vier leuchten, der blaue Knopf (ZNA-Navi) markiert den aktuellen Schritt
def ring_segmente():
    r, cx, cy, n, luecke = 300, 512, 512, 7, 7.0   # Lücke in Grad
    teile = []
    for i in range(n):
        a0 = -90 + i * 360 / n + luecke / 2
        a1 = -90 + (i + 1) * 360 / n - luecke / 2
        p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
        p1 = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
        d = f"M{p0[0]:.1f} {p0[1]:.1f} A{r} {r} 0 0 1 {p1[0]:.1f} {p1[1]:.1f}"
        if i < 4:
            teile.append(f'<path d="{d}" fill="none" stroke="url(#ruby)" stroke-width="46" stroke-linecap="round"/>'
                         f'<path d="{d}" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="6" stroke-linecap="round" transform="translate(0 -10)"/>')
        else:
            teile.append(f'<path d="{d}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="46" stroke-linecap="round"/>'
                         f'<path d="{d}" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="30" stroke-linecap="round"/>')
    # Knopf am Anfang des 5. Segments
    a = math.radians(-90 + 4 * 360 / n)
    knopf = (cx + r * math.cos(a), cy + r * math.sin(a))
    return "\n".join(teile), knopf

_seg, _k = ring_segmente()
V2 = f"""<g filter="url(#drop)">
{_seg}
</g>
{puls("M300 524 H400 L448 412 L508 636 L568 344 L616 524 H724")}
<circle cx="{_k[0]:.1f}" cy="{_k[1]:.1f}" r="34" fill="url(#knob)" filter="url(#gb)"/>"""

# 3 – Blaulicht: Chrom-Rundumkennleuchte, Puls über der Glaskuppel, blaue Lichtstrahlen (ZNA-Navi-Blau)
V3 = f"""<g filter="url(#drop)">
  <path d="M226 716 H798 L826 800 H198 Z" fill="#000" fill-opacity="0.30" stroke="url(#silver)" stroke-width="30" stroke-linejoin="round"/>
  <path d="M296 716 V540 A216 216 0 0 1 728 540 V716" fill="#000" fill-opacity="0.32" stroke="url(#silver)" stroke-width="30" stroke-linejoin="round"/>
  <path d="M362 470 Q388 404 456 380" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="18" stroke-linecap="round"/>
</g>
{puls("M244 596 H384 L428 508 L484 684 L540 440 L584 596 H780", 38)}
<g filter="url(#gb)" stroke="#5fc0ff" stroke-width="18" stroke-linecap="round">
  <path d="M512 150 V214"/><path d="M290 228 L330 274"/><path d="M734 228 L694 274"/>
</g>
<g stroke="#e8f6ff" stroke-width="6" stroke-linecap="round">
  <path d="M512 150 V214"/><path d="M290 228 L330 274"/><path d="M734 228 L694 274"/>
</g>
<circle cx="512" cy="300" r="30" fill="url(#knob)" filter="url(#gb)"/>"""

for nr, titel, motiv in [(1, "Fallsimulator – Einsatzprotokoll", V1),
                         (2, "Fallsimulator – Sieben Schritte", V2),
                         (3, "Fallsimulator – Blaulicht", V3)]:
    (HIER / f"vorschlag-{nr}.svg").write_text(svg(titel, motiv), encoding="utf-8")
    print("→", HIER / f"vorschlag-{nr}.svg")
