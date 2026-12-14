// 層積検尺アプリ 専用 Service Worker（WebGPU + WASM 自動切替・完全オフライン対応）
const CACHE_NAME = 'timber-layer-v4.5.1-webgpu';
const MODEL_CACHE_NAME = 'timber-layer-yolox-v47';
const WASM_CACHE_NAME = 'timber-layer-ort-webgpu-v1.31.1-asyncify';

const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './ort-webgpu/ort.webgpu.min.js',
    './ort-webgpu/ort-wasm-simd-threaded.asyncify.mjs'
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
                    .filter((key) =>
                        key !== CACHE_NAME &&
                        key !== MODEL_CACHE_NAME &&
                        key !== WASM_CACHE_NAME &&
                        key.startsWith('timber-layer-')
                    )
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

    // 分割済みの大容量ファイル（ONNXモデル / WebGPU用WASM）はHTML側の専用キャッシュ制御へ任せる
    if (
        url.pathname.includes('yolox_s_log.onnx.part') ||
        url.pathname.includes('ort-wasm-simd-threaded.asyncify.wasm.part')
    ) {
        return;
    }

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

    // 同一オリジンの静的資産はキャッシュ優先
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
