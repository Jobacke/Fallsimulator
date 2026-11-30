#!/usr/bin/env python3
"""Erzeugt die Icon-Vorschläge im Stil der App-Familie (Anthrazit-Metallic, Silber, Neon-Material).
Aufruf: python3 icons/gen_icons.py  → icons/vorschlag-a.svg, -b.svg, -c.svg
"""
import pathlib

HIER = pathlib.Path(__file__).parent

BASIS = """<linearGradient id="paint" x1="0" y1="0" x2="1" y2="1">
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
<filter id="neon" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>"""

# Neon-Materialien: (hell, kräftig, dunkel, glanz, kern)
MATERIAL = {
    "saphir":   ("#9fd2ff", "#1f8bff", "#0040a8", "#5cb0ff", "#e3f2ff"),
    "bernstein": ("#ffd79a", "#ff9a1f", "#a85200", "#ffb44a", "#fff1dc"),
    "smaragd":  ("#a6ffd6", "#19e08c", "#00804a", "#4cf0a8", "#e0fff1"),
}

def neon_defs(m):
    h, k, d, g, _ = MATERIAL[m]
    return f"""<linearGradient id="neonG" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="{h}"/><stop offset="0.3" stop-color="{k}"/><stop offset="0.52" stop-color="{d}"/><stop offset="0.72" stop-color="{g}"/><stop offset="1" stop-color="{d}"/></linearGradient>
<linearGradient id="neonU" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="820">
  <stop offset="0" stop-color="{h}"/><stop offset="0.3" stop-color="{k}"/><stop offset="0.52" stop-color="{d}"/><stop offset="0.72" stop-color="{g}"/><stop offset="1" stop-color="{d}"/></linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="{k}" stop-opacity="0.32"/><stop offset="1" stop-color="{k}" stop-opacity="0"/></radialGradient>"""

def neonstrich(pfad, m, breite=36):
    """Dreischichtiger Neonstrich wie bei Wissen RD: Glühen, Material, heller Kern."""
    _, k, _, _, kern = MATERIAL[m]
    return (f'<path d="{pfad}" fill="none" stroke="{k}" stroke-width="{breite+14}" stroke-linecap="round" stroke-linejoin="round" filter="url(#neon)" opacity="0.9"/>'
            f'<path d="{pfad}" fill="none" stroke="url(#neonU)" stroke-width="{breite}" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{pfad}" fill="none" stroke="{kern}" stroke-width="{max(8, breite//3.6):.0f}" stroke-linecap="round" stroke-linejoin="round"/>')

def svg(titel, m, motiv, glow_cy=512):
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="{titel}">
<defs>{BASIS}
{neon_defs(m)}</defs>
<rect width="1024" height="1024" fill="url(#paint)"/>
<rect width="1024" height="1024" fill="#fff" filter="url(#flake)" opacity="0.10"/>
<rect width="1024" height="1024" fill="url(#sheen)"/>
<circle cx="512" cy="{glow_cy}" r="420" fill="url(#glow)"/>
{motiv}
</svg>
"""

# A – Blaulicht (Neon-Saphir): Silbersockel, leuchtende Kuppel, Lichtstrahlen
_, kA, _, _, kernA = MATERIAL["saphir"]
A = f"""<g filter="url(#drop)">
  <path d="M300 690 H724 L748 770 H276 Z" fill="#000" fill-opacity="0.30" stroke="url(#silver)" stroke-width="28" stroke-linejoin="round"/>
  <path d="M352 690 V560 A160 160 0 0 1 672 560 V690" fill="#000" fill-opacity="0.25" stroke="url(#silver)" stroke-width="28" stroke-linejoin="round"/>
</g>
<path d="M392 680 V566 A120 120 0 0 1 632 566 V680 Z" fill="url(#neonG)" opacity="0.95"/>
<path d="M392 680 V566 A120 120 0 0 1 632 566 V680 Z" fill="{kA}" filter="url(#neon)" opacity="0.7"/>
<path d="M452 520 Q470 486 512 476" fill="none" stroke="{kernA}" stroke-width="22" stroke-linecap="round" opacity="0.9"/>
{neonstrich("M512 250 V330", "saphir", 34)}
{neonstrich("M300 330 L352 390", "saphir", 34)}
{neonstrich("M724 330 L672 390", "saphir", 34)}
{neonstrich("M200 520 H262", "saphir", 34)}
{neonstrich("M762 520 H824", "saphir", 34)}"""

# B – Einsatzprotokoll (Neon-Bernstein): Silber-Klemmbrett, Haken + Fragezeichen
B = f"""<g filter="url(#drop)">
  <rect x="290" y="250" width="444" height="560" rx="46" fill="#000" fill-opacity="0.30" stroke="url(#silver)" stroke-width="30"/>
  <rect x="420" y="214" width="184" height="84" rx="26" fill="#2a2d31" stroke="url(#silverD)" stroke-width="22"/>
  <path d="M360 400 H520 M360 470 H500" stroke="url(#silverD)" stroke-width="20" stroke-linecap="round"/>
</g>
{neonstrich("M362 620 L430 688 L560 540", "bernstein", 38)}
{neonstrich("M600 410 Q600 360 646 360 Q690 360 690 404 Q690 440 650 456 Q636 462 636 490", "bernstein", 30)}
<circle cx="636" cy="548" r="20" fill="{MATERIAL['bernstein'][4]}"/>"""

# C – Fall des Tages (Neon-Smaragd): Silber-Kalenderblatt mit Ringen, Fragezeichen
C = f"""<g filter="url(#drop)">
  <rect x="250" y="270" width="524" height="520" rx="54" fill="#000" fill-opacity="0.30" stroke="url(#silver)" stroke-width="30"/>
  <path d="M265 400 H759" stroke="url(#silverD)" stroke-width="22"/>
  <path d="M380 220 V320 M644 220 V320" stroke="url(#silver)" stroke-width="40" stroke-linecap="round"/>
</g>
{neonstrich("M428 530 Q428 456 512 456 Q596 456 596 526 Q596 578 540 600 Q512 612 512 650", "smaragd", 40)}
<circle cx="512" cy="724" r="28" fill="{MATERIAL['smaragd'][4]}"/>
<circle cx="512" cy="724" r="40" fill="{MATERIAL['smaragd'][1]}" filter="url(#neon)" opacity="0.7"/>"""

for name, titel, m, motiv, cy in [("a", "Fallsimulator – Blaulicht", "saphir", A, 560),
                                  ("b", "Fallsimulator – Einsatzprotokoll", "bernstein", B, 520),
                                  ("c", "Fallsimulator – Fall des Tages", "smaragd", C, 560)]:
    (HIER / f"vorschlag-{name}.svg").write_text(svg(titel, m, motiv, cy), encoding="utf-8")
    print("→", HIER / f"vorschlag-{name}.svg")
