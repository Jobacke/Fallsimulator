// Service Worker – Cache-Name enthält die Version, damit jede neue Version sauber übernommen wird.
// Die Zeile CACHE wird von version-erhoehen.sh automatisch angepasst.
const CACHE = "fallsimulator-1.0.3-b12";
const SHELL = [
  "./", "index.html", "css/style.css", "manifest.webmanifest",
  "js/version.js", "js/app.js", "js/text.js", "js/sync.js", "js/diktat.js", "js/firebase-config.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "daten/faelle/index.json",
  "daten/faelle/hypo-001.json", "daten/faelle/trauma-001.json", "daten/faelle/ana-001.json", "daten/faelle/sepsis-001.json", "daten/faelle/opiat-001.json", "daten/faelle/krampf-001.json", "daten/faelle/sht-001.json", "daten/faelle/brady-001.json", "daten/faelle/asthma-001.json", "daten/faelle/krupp-001.json", "daten/faelle/abdomen-001.json", "daten/faelle/copd-001.json"
];
const SDK = ["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"]
  .map(f => "https://www.gstatic.com/firebasejs/10.12.4/" + f);

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL);
    await Promise.all(SDK.map(u => c.add(u).catch(() => {})));
  }));
});

self.addEventListener("activate", ev => {
  ev.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("message", ev => { if (ev.data === "skipWaiting") self.skipWaiting(); });

self.addEventListener("fetch", ev => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET") return;
  if (url.hostname.includes("googleapis.com") || url.hostname.includes("firebaseapp.com")) return;

  if (url.hostname === "www.gstatic.com") {
    ev.respondWith(caches.match(ev.request).then(r => r || fetch(ev.request).then(res => {
      const kopie = res.clone();
      caches.open(CACHE).then(c => c.put(ev.request, kopie));
      return res;
    })));
    return;
  }

  // Changelog immer frisch, sonst Cache
  if (url.pathname.endsWith("CHANGELOG.md")) {
    ev.respondWith(fetch(ev.request).catch(() => caches.match(ev.request)));
    return;
  }

  if (url.origin === location.origin) {
    ev.respondWith(caches.match(ev.request, { ignoreSearch: true }).then(r => r || fetch(ev.request)));
  }
});
