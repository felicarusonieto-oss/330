// Trabajador de la app 330 (permite instalarla en el celular y abrirla aunque no haya señal).
// Siempre intenta traer lo último de internet; si no hay conexión, usa la última copia guardada.
// Los datos (Supabase) no se guardan acá: siempre van directo al servidor.
const CACHE = '330-app-v1';
const BASE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Solo archivos de la propia app y la librería de Supabase (cdn.jsdelivr.net); nunca los datos
  const propio = url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net';
  if (req.method !== 'GET' || !propio) return;
  // version.json siempre fresco (para el aviso de versión nueva)
  if (url.pathname.endsWith('/version.json')) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
