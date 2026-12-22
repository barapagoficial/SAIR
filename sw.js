importScripts("./version.js");
const CACHE_NAME = self.SAIR_VERSION.cache;
const NAV_TIMEOUT_MS = 4e3;
const REVISION_MS = 12e5;
const MARCA_INSTALADO = "./__instalado";
const EN_DESARROLLO = self.location.port === "5500";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./ERROR.mp4",
  "./supabase.js",
  "./version.js",
  "./Changelog.txt",
  "./css/app.css",
  "./js/main.js",
  "./js/estado.js",
  "./js/nucleo.js",
  "./js/personajes.js",
  "./js/comunidad.js",
  "./js/chat.js",
  "./js/extras.js",
  "./js/arranque.js",
  "./js/herramientas.js",
  "./js/diario.js",
  "./js/creditos.js",
  "./js/biblioteca.js",
  "./js/grupos.js",
  "./js/modos.js",
  "./js/sugerencias.js",
  "./js/papelera.js",
  "./js/historia.js"
];
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const pedir = (asset) => new Request(asset, { cache: "reload" });
      await cache.addAll(STATIC_ASSETS.filter((asset) => asset !== "./ERROR.mp4").map(pedir));
      await cache.add(pedir("./ERROR.mp4")).catch(() => {
      });
      await cache.put(MARCA_INSTALADO, new Response(String(Date.now())));
    }).then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});
async function revisarCopia() {
  const cache = await caches.open(CACHE_NAME);
  const marca = await cache.match(MARCA_INSTALADO);
  if (!marca || Date.now() - Number(await marca.text()) < REVISION_MS) return;
  const version = await fetch("./version.js", { cache: "no-cache" });
  if (!version.ok || !(await version.text()).includes(`"${self.SAIR_VERSION.numero}"`)) return;
  const nuevos = await Promise.all(STATIC_ASSETS.map(async (asset) => [asset, await fetch(asset, { cache: "no-cache" })]));
  if (nuevos.some(([, r]) => !r.ok)) return;
  await Promise.all(nuevos.map(([asset, r]) => cache.put(asset, r)));
  await cache.delete(MARCA_INSTALADO);
}
async function primeroRed(request) {
  const copia = async () => await caches.match(request, { ignoreSearch: true }) || (request.mode === "navigate" ? await caches.match("./index.html") : null);
  const red = fetch(request, { cache: "no-cache" });
  red.catch(() => {
  });
  try {
    const response = await Promise.race([red, new Promise((resolve) => setTimeout(resolve, NAV_TIMEOUT_MS, null))]);
    if (response && response.ok) return response;
    return await copia() || response || await red;
  } catch (err) {
    const cached = await copia();
    if (cached) return cached;
    throw err;
  }
}
async function primeroCopia(request, clave = request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(clave, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.status === 200 && response.type === "basic") {
    const copia = response.clone();
    cache.put(clave, copia).catch(() => {
    });
  }
  return response;
}
const RAIZ = new URL("./", self.location).pathname;
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  const navega = e.request.mode === "navigate";
  const esApp = navega && (url.pathname === RAIZ || url.pathname === RAIZ + "index.html");
  if (EN_DESARROLLO || navega && !esApp || /\/(Changelog\.txt|version\.js|sw\.js)$/.test(url.pathname)) {
    e.respondWith(primeroRed(e.request));
    return;
  }
  e.respondWith(primeroCopia(e.request, esApp ? "./index.html" : e.request));
  if (esApp) e.waitUntil(revisarCopia().catch(() => {
  }));
});
