const CACHE_NAME = 'muslim-libya-v6.0';
const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './manifest.json',
    './icon.png',
    'https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Cairo:wght@200;300;400;500;600;700;800;900&family=Outfit:wght@100;300;400;500;600;700;800&display=swap'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);

    // Audio Caching
    if (url.pathname.endsWith('.mp3') || url.hostname.includes('cdn.islamic.network')) {
        e.respondWith(caches.open('muslim-libya-audio-v1').then(async cache => {
            const cached = await cache.match(e.request);
            if (cached) return cached;
            try {
                const res = await fetch(e.request);
                if (res && res.status === 200) cache.put(e.request, res.clone());
                return res;
            } catch (err) { return cached || Response.error(); }
        }));
        return;
    }

    // Network-first for APIs
    if (url.hostname.includes('api.aladhan.com') || url.hostname.includes('alquran.cloud')) {
        e.respondWith((async () => {
            try {
                const networkResponse = await fetch(e.request);
                const cache = await caches.open(CACHE_NAME);
                if (networkResponse && networkResponse.status === 200) cache.put(e.request, networkResponse.clone());
                return networkResponse;
            } catch (err) {
                return await caches.match(e.request) || new Response('[]', { headers: { 'Content-Type': 'application/json' } });
            }
        })());
        return;
    }

    // App shell
    e.respondWith(caches.match(e.request).then((res) => res || fetch(e.request)));
});
