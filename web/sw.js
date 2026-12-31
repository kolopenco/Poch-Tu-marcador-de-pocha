/* Poch! · funciona sin Internet: guarda la app en el móvil la primera vez que se abre. */
const CACHE = 'poch-1.2.7';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/engine.js', 'js/ui.js', 'js/game.js', 'js/screens.js', 'js/sync.js', 'js/groups.js', 'js/main.js',
  'fonts/Inter-Regular.woff', 'fonts/Inter-Medium.woff', 'fonts/Inter-SemiBold.woff', 'fonts/Inter-Bold.woff', 'fonts/Inter-ExtraBold.woff',
  'icons/poch-256.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
];
const WAIT = 3000;       // con mala cobertura no se espera más: se abre lo guardado
let slowUntil = 0;       // si la red ha tardado, el resto de archivos sale directamente de lo guardado

// Lo guardado es siempre una versión completa: solo se escribe aquí, al instalar cada versión nueva.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Primero la red (para recibir las novedades); si no hay o tarda, lo guardado.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // Firebase va siempre directo
  if (url.searchParams.has('v')) return;                                      // comprobación de versión nueva
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const saved = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('index.html') : null);
    if (saved && Date.now() < slowUntil) return saved;
    const net = fetch(e.request, { cache: 'no-cache' });
    if (!saved) return net;
    let timer;
    const late = new Promise((ok) => { timer = setTimeout(() => { slowUntil = Date.now() + 20000; ok(saved); }, WAIT); });
    try { return await Promise.race([net.then((r) => (r.ok || r.status === 304 ? r : saved)), late]); } catch (err) { return saved; } finally { clearTimeout(timer); net.catch(() => {}); }
  })());
});
