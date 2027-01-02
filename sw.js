const CACHE = "trainingsplan-v46bb6b0aaaea";
const ASSETS = [
  "./", "./index.html", "./firebase-config.js?v=08e680b643dd", "./vendor/firebase.js?v=b8512360fd75",
  "./manifest.webmanifest", "./icon.svg", "./icon-maskable.svg",
  "./studio-data.js",
  "./glitter.js?v=45a53cec6e92",
  "./vendor/number-flow.js?v=0f80aebc1345",
  "./assets/minmax-vorlage-beispiel.txt",
  "./assets/carbon.jpg",
  "./assets/spiegelung.webp",
  "./assets/studio/abs.webp",
  "./assets/studio/band.webp",
  "./assets/studio/barbell.webp",
  "./assets/studio/bodyweight.webp",
  "./assets/studio/cable.webp",
  "./assets/studio/calf.webp",
  "./assets/studio/chest.webp",
  "./assets/studio/curl.webp",
  "./assets/studio/dumbbell.webp",
  "./assets/studio/equipment.webp",
  "./assets/studio/extension.webp",
  "./assets/studio/hip.webp",
  "./assets/studio/kettlebell.webp",
  "./assets/studio/legpress.webp",
  "./assets/studio/pecdeck.webp",
  "./assets/studio/pulldown.webp",
  "./assets/studio/row.webp",
  "./assets/studio/shoulder.webp"
];

// Keep the previous worker active unless the whole application shell is usable.
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async url => {
      try {
        const response = await fetch(url, {cache:"reload"});
        if (!response.ok) throw new Error("HTTP " + response.status + " " + url);
        await cache.put(url, response);
      } catch (error) {
        if (!url.startsWith("./assets/") && !url.endsWith(".svg")) throw error;
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("trainingsplan-v") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Firestore/Auth sprechen ihr eigenes Protokoll (Long-Polling, Token-Refresh)
  // und dürfen nicht abgefangen werden. Ebenso alles andere von fremden Hosts.
  if (url.origin !== self.location.origin) return;

  // Eigene Dateien: network-first, damit ein Deploy ankommt — Cache als Rückfall.
  // fetch(event.request) allein bleibt "network-first" nur dem Namen nach: der
  // Cache-Modus einer normalen Anfrage ist "default" und darf vom gewoehnlichen
  // HTTP-Cache des Browsers bedient werden, ganz ohne Roundtrip zum Server —
  // GitHub Pages' Cache-Control-Header reichen dafuer aus. cache:"no-store"
  // erzwingt echtes Netzwerk. Ueber die URL (statt event.request) neu
  // angefragt, weil sich aus einer Navigations-Request (mode:"navigate") kein
  // neues Request-Objekt mit geaendertem init konstruieren laesst.
  const network = fetch(event.request.url, {cache:"no-store"});
  const update = network.then(res => {
    if (res.ok) {
      const copy = res.clone();
      return caches.open(CACHE).then(c => c.put(event.request, copy));
    }
  }).catch(() => {});
  event.waitUntil?.(update);
  event.respondWith((async () => {
    let response;
    try {
      response = await network;
      if (response.status < 500) return response;
    } catch { /* Offline */ }
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    if (event.request.mode === "navigate") {
      const page = await cache.match("./index.html");
      if (page) return page;
    }
    return response || Response.error();
  })());
});
