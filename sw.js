const CACHE_NAME = 'tatica-fc-v26';
const ASSETS = [
    './',
    './index.html',
    './css/styles.css',
    './css/styles.css?v=26',
    './js/config.js',
    './js/state.js',
    './js/profile.js',
    './js/firebase.js',
    './js/draw.js',
    './js/match.js',
    './js/export.js',
    './js/app.js',
    './js/app.js?v=26',
    './manifest.json',
    './icons/icon-192.png',
    './icons/icon-192.png?v=26',
    './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response && response.status === 200) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return response;
            })
            .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
});
