/* 离线优先：安装时把外壳 + 全部动作动图都缓存下来，
   之后电脑关机、手机没网也能用（只要一次性联网打开过）。
   index.html / data.json 走「网络优先」，保证改了内容能马上生效。 */
const VER = 'gym-v6';
const SHELL = ['./', './index.html', './data.json', './schedule.json', './manifest.webmanifest',
               './icons/icon-192.png', './icons/icon-512.png'];

async function precacheAll(){
  const c = await caches.open(VER);
  await c.addAll(SHELL);

  let urls = [];
  try {
    const res = await fetch('./data.json', {cache: 'no-store'});
    const data = await res.json();
    urls = data.exercises.map(e => './' + e.gif);
    data.exercises.forEach(e => { if (e.photo) urls.push('./' + e.photo); });
    Object.values(data.warmups || {}).forEach(list => list.forEach(w => urls.push('./' + w.gif)));
    urls = [...new Set(urls)];
  } catch (e) { return; }

  for (const u of urls){
    try { if (!(await c.match(u))) await c.add(u); } catch (e) {}
  }
}

self.addEventListener('install', e => {
  e.waitUntil(precacheAll().then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks =>
    Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

const isShell = p => p.endsWith('/') || p.endsWith('index.html') || p.endsWith('data.json')
                 || p.endsWith('schedule.json') || p.endsWith('sw.js') || p.endsWith('.webmanifest');

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  // 外壳：网络优先，拿不到再用缓存（离线时）
  if (isShell(url.pathname)){
    e.respondWith(
      fetch(e.request).then(r => {
        if (r && r.status === 200){
          const copy = r.clone();
          caches.open(VER).then(c => c.put(e.request, copy));
        }
        return r;
      }).catch(() => caches.match(e.request, {ignoreSearch: true})
                     .then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  // 图片等：缓存优先
  e.respondWith(
    caches.match(e.request, {ignoreSearch: true}).then(hit => {
      if (hit) return hit;
      return fetch(e.request).then(r => {
        if (r && r.status === 200){
          const copy = r.clone();
          caches.open(VER).then(c => c.put(e.request, copy));
        }
        return r;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
