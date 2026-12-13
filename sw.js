const CACHE_NAME = 'timber-layer-v4.4.1-v47-yolox';
const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './yolox_s_log.onnx.part1',
    './yolox_s_log.onnx.part2',
    './ort/ort.wasm.min.js',
    './ort/ort-wasm-simd.wasm'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.allSettled(
                PRECACHE_URLS.map((url) => cache.add(url))
            );
        })
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys
                    // 同じGitHub Pages上の他アプリ(丸太本数・AI検知等)のキャッシュを保護
                    .filter((key) => key !== CACHE_NAME && key.startsWith('timber-layer-'))
                    .map((key) => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    // GA4など外部ドメインへの通信はスルー（オフライン時でも本体に影響させない）
    if (url.origin !== self.location.origin) return;

    // ページ遷移はネット優先・オフライン時はキャッシュ返却
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                    }
                    return response;
                })
                .catch(() => caches.match('./index.html', { ignoreSearch: true }))
        );
        return;
    }

    // 同一オリジン（分割ONNX・ローカル同梱ort/等）はキャッシュ優先
    event.respondWith(
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            return fetch(event.request).then((response) => {
                if (response && response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return response;
            });
        })
    );
});
