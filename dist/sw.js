// One complete offline copy of the playable release. Bump this name with
// every change to the game, and version changed resources at their URLs.
const PREFIX = 'island-play-';
const CACHE = PREFIX + '24';
const ART = 'island-art';
const shell = ['/', '/manifest.webmanifest', '/icons/apple-touch-icon.png',
  '/icons/island-32.png', '/icons/island-192.png', '/icons/island-512.png',
  '/gap-v23.js?v=23', '/wing-v23.js?v=24', '/lab-window-v24.js?v=24', '/fall-renderer-v23.js?v=23',
  '/preload-v22.js?v=23', '/slide-renderer-v22.js?v=22', '/slide-motion-v22.js?v=22',
  '/offline-v20.js?v=20', '/door-prompt-v21.js?v=23', '/waterfall-v21.js?v=21',
  '/style.css?v=23', '/game.js?v=24', '/passage-renderer-v19.js?v=24', '/parallax-v20.js?v=21',
  '/exploration-v19.js?v=23', '/jump-renderer-v19.js?v=19', '/jump-motion-v19.js?v=19',
  '/screen-input.js?v=22', '/room-motion.js?v=18', '/stair-motion.js?v=18',
  '/ascent-renderer-v14.js?v=18', '/stair-run-renderer-v16.js?v=18', '/run-motion.js?v=16',
  '/descent-renderer-v15.js?v=15', '/run-renderer-v10.js?v=10', '/run-grade-v10.js',
  '/run-head-calibration-v10.js', '/sprite-motion.js?v=4', '/sprite-renderer.js?v=8',
  '/room-layout.js?v=8', '/face-grade.js?v=8', '/hair-grade.js?v=8',
  '/costume-grade.js?v=6', '/head-calibration.js?v=6', '/device-occlusion.js?v=6',
  '/stair-study/stair-standard.mjs', '/stair-study/display-grade.mjs', '/stair-study/support-locked-v13.mjs',
];
const artwork = [
  ...[
    'interior', 'walk-approved-v4', 'turn-painted-v4', 'walk-bridges-v4', 'walk-completion-v4',
    'walk-bridges-v5-arms', 'walk-completion-v5-arms', 'walk-start-v5-arms', 'device-hidden-v6',
    'run-painted-v10', 'run-device-hidden-v10', 'run-transitions-v9', 'run-transitions-device-hidden-v9',
    'stair-up-v14', 'stair-transitions-v14', 'stair-down-v15', 'stair-links-v15',
    'stair-run-up-v17', 'stair-run-down-v16', 'stair-run-stop-v17', 'stair-flight-v18',
    'tunnel-v19', 'threshold-v19', 'jump-v19', 'slide-v22', 'chemistry-v23', 'radio-v23', 'fall-v23', 'plant-v23',
  ].map(name => '/assets/' + name + '.png'),
  ...['stair-up-v14', 'stair-transitions-v14', 'stair-down-v15', 'stair-run-v17']
    .map(name => '/assets/' + name + '.json'),
  ...['valley-v20', 'canopy-v20', 'fronds-v20'].map(name => '/assets/' + name + '.webp'),
];

// The first visit saves the large, versioned drawings as the game requests
// them. On updates, finish any missing drawings before retiring the old app.
// Keep shared art in one cache so upgrading doesn't double the disk usage.
async function install() {
  const app = await caches.open(CACHE);
  await app.addAll(shell.map(url => new Request(url, {
    cache: url.includes('?v=') ? 'force-cache' : 'no-cache',
    mode: 'same-origin', redirect: 'error',
  })));
  if (self.registration.active) {
    const art = await caches.open(ART);
    const saved = new Set((await art.keys()).map(request => new URL(request.url).pathname));
    const missing = artwork.filter(name => !saved.has(name));
    if (missing.length) await art.addAll(missing.map(url => new Request(url, {
      cache: 'force-cache', mode: 'same-origin', redirect: 'error',
    })));
  }
}
self.addEventListener('install', event => event.waitUntil(install()));

// Never skip the waiting phase or reload a game in progress.
async function activate() {
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
  const art = await caches.open(ART);
  const stale = (await art.keys()).filter(request => !artwork.includes(new URL(request.url).pathname));
  await Promise.all(stale.map(request => art.delete(request)));
}
self.addEventListener('activate', event => event.waitUntil(activate()));

async function drawing(request, key) {
  const saved = await caches.match(key, { cacheName: ART }).catch(() => null);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.status === 200 && !response.redirected && response.type === 'basic') {
    // Finish this write before handing the image to the game. If the user
    // closes early or the device runs out of space, the next visit retries.
    await caches.open(ART).then(cache => cache.put(key, response.clone())).catch(() => {});
  }
  return response;
}

function gamePage(url) {
  if (url.pathname !== '/' && url.pathname !== '/index.html') return false;
  const allowed = { v: ['24'], start: ['scala', 'tunnel', 'lab'], passo: ['1', '2'] };
  for (const [key, value] of url.searchParams) {
    if (!Object.hasOwn(allowed, key) || !allowed[key].includes(value) || url.searchParams.getAll(key).length > 1) return false;
  }
  return true;
}

async function navigate(request) {
  let response;
  try {
    response = await fetch(request);
    if (response.status < 500) return response;
  } catch { /* No network connection. */ }
  // Serve the document from this release. A navigation already in flight
  // as the new worker activates may still run in the retiring worker.
  let saved = await caches.match('/', { cacheName: CACHE, ignoreVary: true });
  if (!saved) {
    for (const key of await caches.keys()) {
      if (key === CACHE || !key.startsWith(PREFIX)) continue;
      saved = await caches.match('/', { cacheName: key, ignoreVary: true });
      if (saved) break;
    }
  }
  return saved || response || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // All supported starts use the same document. The game reads the
    // requested starting position from location.search, including offline.
    if (!gamePage(url)) return;
    event.respondWith(navigate(request));
    return;
  }
  const key = url.pathname + url.search;
  if (artwork.includes(key)) event.respondWith(drawing(request, key));
  else if (key !== '/' && shell.includes(key)) {
    event.respondWith(caches.match(key, { cacheName: CACHE }).catch(() => null).then(saved => saved || fetch(request)));
  }
});
