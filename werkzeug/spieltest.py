#!/usr/bin/env python3
"""Spieltest (Prüfstufe 5): spielt jeden Fall mit der Musterlösung (Ziel 100 %) und mit typischen Fehlern
(jeder genannte Fehler muss als Nachfrage erscheinen) automatisch im Browser durch.

Voraussetzung: Python mit playwright und ein Chrome/Chromium.
Aufruf:  python3 werkzeug/spieltest.py [fall-id ...]      (ohne Angabe: alle Fälle mit Spieltest-Datei)
"""
import asyncio, json, pathlib, subprocess, sys
from playwright.async_api import async_playwright

WURZEL = pathlib.Path(__file__).resolve().parents[1]
FAKE_FS = (WURZEL / "werkzeug" / "fake_firestore.js").read_text()
APP = "export function initializeApp(){return {}}"
AUTH = """export function getAuth(){return {}}
export function onAuthStateChanged(a,cb){setTimeout(()=>cb(null),0)}
export async function signInWithEmailAndPassword(){}
export async function signOut(){}
export async function sendPasswordResetEmail(){}
export async function setPersistence(){}
export const browserLocalPersistence={};"""
CHROME = next((p for p in ["/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] if pathlib.Path(p).exists()), None)


async def spiele(b, fid, antworten, art):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    async def route(r):
        u = r.request.url
        await r.fulfill(status=200, content_type="application/javascript",
                        body=FAKE_FS if "firestore" in u else APP if "firebase-app" in u else AUTH)
    await ctx.route("https://www.gstatic.com/**", route)
    pg = await ctx.new_page()
    fehler_js = []
    pg.on("pageerror", lambda e: fehler_js.append(str(e)))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(f"http://localhost:8765/#/fall/{fid}"); await pg.wait_for_timeout(500)
    probleme = []
    for n, s in enumerate(antworten, 1):
        for e in s.get("erheben", []):
            await pg.fill("#erheben", e); await pg.click("#erheben-go"); await pg.wait_for_timeout(100)
        for q in s.get("fragen", []):
            await pg.fill("#fragen", q); await pg.click("#fragen-go"); await pg.wait_for_timeout(100)
        await pg.fill("#antwort", s["antwort"]); await pg.click("#festhalten"); await pg.wait_for_timeout(200)
        for fid_f, wert in s.get("fehler", {}).items():
            knopf = pg.locator(f'[data-fehler="{fid_f}"][data-wert="{wert}"]')
            if await knopf.count() == 0:
                probleme.append(f"Schritt {n}: Fehler-Nachfrage „{fid_f}“ erscheint nicht"); continue
            await knopf.click(); await pg.wait_for_timeout(120)
        # nicht vorgesehene Nachfragen mit „Nein“ beantworten
        for k in await pg.query_selector_all('.z-nachfrage [data-wert="nein"]'):
            name = await k.get_attribute("data-fehler")
            probleme.append(f"Schritt {n}: unerwartete Fehler-Nachfrage „{name}“")
            await k.click(); await pg.wait_for_timeout(120)
        if art == "muster":
            txt = await pg.inner_text(".aufloesung")
            if "fehlt" in txt:
                zeilen = [z for z in txt.split("\n") if z.strip()]
                for i, z in enumerate(zeilen):
                    if "⚠️ fehlt" in z: probleme.append(f"Schritt {n}: Pflicht nicht erkannt – {zeilen[i + 1][:80]}")
        await pg.click("#weiter"); await pg.wait_for_timeout(200)
    ergebnis = await pg.inner_text(".ergebnis")
    prozent = int(ergebnis.split("%")[0].split()[-1])
    await ctx.close()
    return prozent, probleme + [f"JS-Fehler: {x}" for x in fehler_js]


async def main():
    ids = sys.argv[1:] or sorted(p.stem for p in (WURZEL / "daten" / "spieltests").glob("*.json"))
    srv = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "-d", str(WURZEL)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(1)
    ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(**({"executable_path": CHROME} if CHROME else {}))
            for fid in ids:
                t = json.loads((WURZEL / "daten" / "spieltests" / f"{fid}.json").read_text())
                pm, prob_m = await spiele(b, fid, t["muster"], "muster")
                pf, prob_f = await spiele(b, fid, t["fehler"], "fehler")
                gut = pm == 100 and not prob_m and not prob_f and pf < 50
                ok &= gut
                print(f"{'✅' if gut else '❌'} {fid}: Musterlösung {pm} %, Fehlerlauf {pf} %")
                for x in prob_m + prob_f: print("   ·", x)
            await b.close()
    finally:
        srv.terminate()
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
