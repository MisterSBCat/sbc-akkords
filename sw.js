self.addEventListener('fetch', (event) => {
    // Для главной страницы и HTML всегда сначала идём в сеть
    if (event.request.mode === 'navigate' || event.request.url.endsWith('.html')) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    // Для остальных файлов (CSS, JS, картинки) — стандартный кеш
    event.respondWith(
        caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
});
