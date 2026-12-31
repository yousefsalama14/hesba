const VER = 'hesba-eda00bb4', CORE = ['./', 'index.html', 'app.css', 'login.css', 'splash.js', 'fonts.css', 'icons.js', 'core.js', 'app.js', 'cloud.js', 'manifest.webmanifest', 'readex-ar.woff2', 'readex-la.woff2', 'icon-192.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
/* على نفس الدومين فيه تطبيقات تانية: بنمسح نسخ حِسبة القديمة بس */
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('hesba-') && x !== VER).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  const lib = u.host === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/'); if (u.origin !== location.origin && !lib) return;
  const store = x => { if (x.ok) { const c = x.clone(); caches.open(VER).then(k => k.put(r, c)); } return x; };
  /* الصفحة من النسخة المحفوظة على طول، والنسخة الجديدة بتنزل كلها مع بعض مع sw.js */
  if (r.mode === 'navigate') return e.respondWith(caches.open(VER).then(c => c.match('./')).then(m => m || fetch(r).then(x => { if (x.ok) { const c = x.clone(); caches.open(VER).then(k => k.put('./', c)); } return x; })));
  e.respondWith(caches.open(VER).then(c => c.match(r, { ignoreSearch: u.origin === location.origin })).then(m => m || fetch(r).then(store))); });
