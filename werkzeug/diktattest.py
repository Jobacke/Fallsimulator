#!/usr/bin/env python3
"""Diktattest (v1.0.2): prüft die 🎙-Taste mit beiden Wegen im Browser.
Weg 1 Groq Whisper (Antwort von api.groq.com wird nachgestellt), Weg 2 Spracherkennung des Browsers (nachgestellt),
Rückfall nach Groq-Fehler, Einfügen an der Schreibstelle, Speichern des laufenden Falls.
Aufruf:  python3 werkzeug/diktattest.py [--bilder]"""
import asyncio, json, pathlib, subprocess, sys
from playwright.async_api import async_playwright
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from spieltest import FAKE_FS, APP, AUTH, CHROME, WURZEL

FAKE_SPRACHE = """
window.__sprache = { gestartet: 0, text: "Hypoglykämie, Notarzt nicht erforderlich" };
class FakeRec { constructor(){ this.lang=""; }
  start(){ window.__sprache.gestartet++; this._an=true;
    setTimeout(()=>this.onresult && this.onresult({resultIndex:0, results:[Object.assign([{transcript: window.__sprache.text}], {isFinal:true})]}), 50); }
  stop(){ if(!this._an) return; this._an=false; setTimeout(()=>this.onend && this.onend(), 20); } }
window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
"""

async def main(bilder):
    srv = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "-d", str(WURZEL)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(1)
    fehler = []
    def pruefe(bed, text):
        print(("✅ " if bed else "❌ ") + text); bed or fehler.append(text)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
                                        **({"executable_path": CHROME} if CHROME else {}))
            for schema in ["light", "dark"]:
                ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, service_workers="block",
                                          color_scheme=schema, permissions=["microphone"])
                async def gs(r):
                    u = r.request.url
                    await r.fulfill(status=200, content_type="application/javascript", body=FAKE_FS if "firestore" in u else APP if "firebase-app" in u else AUTH)
                await ctx.route("https://www.gstatic.com/**", gs)
                groq = {"modus": "ok", "anfragen": []}
                async def gq(r):
                    groq["anfragen"].append(r.request.post_data_buffer or b"")
                    if r.request.url.endswith("/models"):
                        return await r.fulfill(status=200, content_type="application/json", body='{"data":[]}')
                    if groq["modus"] == "kaputt":
                        return await r.abort()
                    await r.fulfill(status=200, content_type="application/json", body=json.dumps({"text": "x", "segments": [
                        {"text": " Patient mit SPO2 von 84 Prozent,", "no_speech_prob": 0.01, "compression_ratio": 1.2},
                        {"text": " Untertitel im Auftrag des ZDF", "no_speech_prob": 0.01},
                        {"text": " Sauerstoff über Maske.", "no_speech_prob": 0.02, "compression_ratio": 1.1}]}))
                await ctx.route("https://api.groq.com/**", gq)
                await ctx.add_init_script(FAKE_SPRACHE)
                pg = await ctx.new_page()
                js = []
                pg.on("pageerror", lambda e: js.append(str(e)))
                await pg.goto("http://localhost:8765/#/fall/hypo-001"); await pg.wait_for_timeout(600)
                knopf = ".diktat-feld:has(#antwort) .diktat-knopf"
                felder = await pg.locator("#antwort, #fragen, #erheben").count()
                pruefe(felder >= 1 and await pg.locator(".diktat-knopf").count() == felder, f"[{schema}] jedes Eingabefeld hat eine 🎙-Taste")

                # Weg 2 – ohne Schlüssel
                await pg.click(knopf); await pg.wait_for_timeout(200)
                pruefe(await pg.get_attribute(knopf, "data-zustand") == "aufnahme", f"[{schema}] Weg 2: Aufnahme läuft")
                if bilder: await pg.screenshot(path=f"/tmp/diktat-{schema}-aufnahme.png")
                await pg.click(knopf); await pg.wait_for_timeout(300)
                wert = await pg.input_value("#antwort")
                pruefe(wert == "Hypoglykämie, Notarzt nicht erforderlich", f"[{schema}] Weg 2: Text eingefügt → {wert!r}")
                gespeichert = await pg.evaluate("JSON.parse(localStorage.getItem('sim-lauf-hypo-001')).antworten[0]")
                pruefe(gespeichert == wert, f"[{schema}] Antwort im laufenden Fall gespeichert")

                # Weg 1 – mit Schlüssel, Einfügen an der Schreibstelle (Anfang)
                await pg.evaluate("localStorage.setItem('sim-groq', JSON.stringify({key:'gsk_test', stand: Date.now()}))")
                await pg.focus("#antwort"); await pg.evaluate("document.querySelector('#antwort').setSelectionRange(0,0)")
                await pg.click(knopf); await pg.wait_for_timeout(1500)
                pruefe(await pg.get_attribute(knopf, "data-zustand") == "aufnahme", f"[{schema}] Weg 1: Aufnahme läuft")
                await pg.click(knopf); await pg.wait_for_timeout(1200)
                wert = await pg.input_value("#antwort")
                pruefe(wert.startswith("Patient mit SpO2 von 84 Prozent, Sauerstoff über Maske. Hypoglykämie"),
                       f"[{schema}] Weg 1: Whisper-Text an der Schreibstelle, SpO2 korrigiert, Halluzination entfernt → {wert[:70]!r}")
                anfrage = groq["anfragen"][-1].decode("utf-8", "ignore")
                pruefe("whisper-large-v3" in anfrage and 'name="language"' in anfrage and "Notfallsanit" in anfrage, f"[{schema}] Weg 1: Modell, Sprache und Fachwortschatz gesendet")

                # Schritt mit Nachfragen öffnen
                await pg.evaluate("(()=>{const l=JSON.parse(localStorage.getItem('sim-lauf-hypo-001')); l.schritt=3; localStorage.setItem('sim-lauf-hypo-001', JSON.stringify(l));})()")
                await pg.reload(); await pg.wait_for_timeout(600)
                pruefe(await pg.locator(".diktat-feld:has(#fragen) .diktat-knopf").count() == 1, f"[{schema}] Fragefeld hat eine 🎙-Taste")
                # Rückfall – Groq nicht erreichbar
                groq["modus"] = "kaputt"
                await pg.click(".diktat-feld:has(#fragen) .diktat-knopf"); await pg.wait_for_timeout(1500)
                await pg.click(".diktat-feld:has(#fragen) .diktat-knopf"); await pg.wait_for_timeout(1200)
                toast = await pg.inner_text("#toast")
                pruefe("nicht erreichbar" in toast, f"[{schema}] Groq-Fehler gemeldet → {toast!r}")
                vorher = await pg.evaluate("window.__sprache.gestartet")
                await pg.evaluate("window.__sprache.text = 'Haben Sie Diabetes?'")
                await pg.click(".diktat-feld:has(#fragen) .diktat-knopf"); await pg.wait_for_timeout(200)
                await pg.click(".diktat-feld:has(#fragen) .diktat-knopf"); await pg.wait_for_timeout(300)
                pruefe(await pg.evaluate("window.__sprache.gestartet") == vorher + 1 and await pg.input_value("#fragen") == "Haben Sie Diabetes?",
                       f"[{schema}] Rückfall auf Weg 2 nach Groq-Fehler, Text im Fragefeld")
                if bilder:
                    await pg.screenshot(path=f"/tmp/diktat-{schema}-fertig.png")
                    await pg.goto("http://localhost:8765/#/einstellungen"); await pg.wait_for_timeout(500)
                    await pg.locator("text=Diktat 🎙").scroll_into_view_if_needed()
                    await pg.screenshot(path=f"/tmp/diktat-{schema}-einstellungen.png")
                pruefe(not js, f"[{schema}] keine JS-Fehler {js}")
                await ctx.close()
            # Mac-Breite
            ctx = await b.new_context(viewport={"width": 1280, "height": 860}, device_scale_factor=2, service_workers="block")
            await ctx.route("https://www.gstatic.com/**", lambda r: r.fulfill(status=200, content_type="application/javascript",
                body=FAKE_FS if "firestore" in r.request.url else APP if "firebase-app" in r.request.url else AUTH))
            pg = await ctx.new_page()
            await pg.goto("http://localhost:8765/#/fall/hypo-001"); await pg.wait_for_timeout(600)
            if bilder: await pg.screenshot(path="/tmp/diktat-mac.png")
            await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    print("ERGEBNIS:", "alles bestanden" if not fehler else f"{len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)

asyncio.run(main("--bilder" in sys.argv))
