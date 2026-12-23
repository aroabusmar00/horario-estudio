// Con conexión usa siempre la versión más nueva; sin conexión, la última guardada.
const CACHE = 'horario-estudio-v1';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'datos.js', 'logica.js', 'app.js', 'manifest.webmanifest',
  'iconos/figtree.woff2', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('horario-estudio-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    });
    if (!guardada) return red;
    // Si la red tarda más de 3 segundos, no hace esperar
    const espera = new Promise(ok => setTimeout(() => ok(guardada), 3000));
    return Promise.race([red.catch(() => guardada), espera]);
  })());
});
