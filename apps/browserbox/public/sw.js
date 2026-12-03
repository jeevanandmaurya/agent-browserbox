// BrowserBox service worker: makes the OS start at once and work offline.
//
// A release is one complete set of files (the build lists them in FILES).
// Installing downloads every one into that release's own cache, so the app
// works offline, including the parts you never opened. An update keeps the old
// release's cache until the page switches over (app/updates.ts), so a tab that
// is still open keeps finding all of its files even after the site has deleted
// them. A file that is in no cache is fetched from the network.
//
// It can also make every page cross-origin isolated (Settings → Environment):
// static hosts such as GitHub Pages cannot send the COOP/COEP headers that
// SharedArrayBuffer, WebAssembly threads and in-browser Node.js need, so the
// worker adds them to the responses it serves.
const ID = '__BBX_ID__'; // the build writes these two in
const FILES = JSON.parse('__BBX_FILES__');
const CACHE = `bbx-b${ID}`;
// Only the app's own caches are cleared on update. Installed packages
// (bbx-packs), npm modules (bbx-npm), in-browser models (webllm/*) and flags stay.
const OWN = /^bbx-(v\d+|b[0-9a-f]+)$/;
const FLAGS = 'bbx-flags';
// The same absolute key from every page and from here (relative keys resolve differently).
const COI_KEY = 'https://flags.browserbox.local/coi';

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Eight at a time, from the network (not the browser's own cache). One failure fails the install:
      // the release in charge stays in charge, and the next visit tries again.
      for (let i = 0; i < FILES.length; i += 8) {
        await Promise.all(
          FILES.slice(i, i + 8).map(async (f) => {
            const res = await fetch(new Request(`./${f}`, { cache: 'reload' }));
            if (!res.ok) throw new Error(`${f}: ${res.status}`);
            // A folder's page answers for the folder too: /agent/ is agent/index.html.
            if (f.endsWith('index.html')) await cache.put(`./${f.slice(0, -'index.html'.length)}`, res.clone());
            await cache.put(`./${f}`, res);
          }),
        );
      }
      // The first install, or one replacing the earlier kind of worker, takes over at once.
      // A new release waits for the page to switch (a "skip" message).
      const first = !self.registration.active || (await caches.keys()).some((k) => /^bbx-v\d+$/.test(k));
      if (first) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => OWN.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'skip') void self.skipWaiting();
  // How many BrowserBox windows are open, not counting the frames inside them (a page updates itself only when it is the only one).
  else if (e.data?.type === 'count') e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => e.ports[0]?.postMessage(list.filter((c) => c.frameType !== 'nested').length)));
});

// Whether to isolate, re-read at most every few seconds (the setting writes it to Cache Storage).
let isolate = false;
let checked = 0;
async function isolated() {
  if (Date.now() - checked > 3000) {
    checked = Date.now();
    isolate = !!(await caches.open(FLAGS).then((c) => c.match(COI_KEY)).catch(() => null));
  }
  return isolate;
}

/** Adds the cross-origin isolation headers to a same-origin response. */
function withIsolation(res) {
  if (!res || res.status === 0 || res.type === 'opaque' || res.type === 'opaqueredirect') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  // credentialless: cross-origin resources (CDNs, esm.sh, model weights) load without needing CORP headers.
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// Installed as an app, Chromium may wake this worker now and then (Periodic
// Background Sync). It cannot run the agent (that needs a window), but it can
// say that a scheduled task is due while no BrowserBox window is open. Windows
// keep the summary it reads (app/background.ts).
self.addEventListener('periodicsync', (e) => {
  if (e.tag !== 'bbx-scheduled-tasks') return;
  e.waitUntil(remindDue());
});
async function remindDue() {
  const open = await self.clients.matchAll({ type: 'window' });
  if (open.length) return; // an open window runs them itself
  const cache = await caches.open(FLAGS);
  const now = Date.now();
  const due = [];
  for (const req of await cache.keys()) {
    if (!req.url.startsWith('https://flags.browserbox.local/schedules/')) continue;
    const s = await (await cache.match(req)).json().catch(() => null);
    for (const t of s?.tasks ?? []) if (t.nextRun <= now) due.push({ ...t, profile: s.profile });
  }
  if (!due.length) return;
  const names = due.map((t) => t.name);
  await self.registration.showNotification(due.length === 1 ? `Scheduled task due: ${names[0]}` : `${due.length} scheduled tasks are due`, {
    body: `${due.length === 1 ? '' : `${names.slice(0, 3).join(', ')}${due.length > 3 ? '…' : ''}. `}Open BrowserBox to run ${due.length === 1 ? 'it' : 'them'}.`,
    tag: 'bbx-scheduled-due',
    icon: './icon.svg',
    data: { url: new URL(`./agent/?profile=${encodeURIComponent(due[0].profile)}`, self.registration.scope).href },
  });
}
self.addEventListener('notificationclick', (e) => {
  const url = e.notification.data?.url;
  e.notification.close();
  if (!url) return;
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((list) => {
      const w = list.find((c) => c.url.startsWith(new URL('./agent/', self.registration.scope).href));
      return w ? w.focus() : self.clients.openWindow(url);
    }),
  );
});

// Shared to BrowserBox from another app (the manifest's share_target): keep what
// was shared for the agent page, then open it. Kept in Cache Storage under a
// one-off id; the page takes it and deletes it.
const SHARE = 'bbx-share';
async function receiveShare(req) {
  const form = await req.formData();
  const id = crypto.randomUUID();
  const cache = await caches.open(SHARE);
  const files = form.getAll('files').filter((f) => typeof f !== 'string');
  const meta = { title: String(form.get('title') ?? ''), text: String(form.get('text') ?? ''), url: String(form.get('url') ?? ''), files: files.map((f, i) => ({ key: `https://share.browserbox.local/${id}/${i}`, name: f.name || `shared-${i}`, type: f.type })) };
  for (const [i, f] of files.entries()) await cache.put(meta.files[i].key, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream' } }));
  await cache.put(`https://share.browserbox.local/${id}`, new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }));
  return Response.redirect(new URL(`./?shared=${id}`, req.url).href, 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/agent/share-target')) return e.respondWith(receiveShare(req));
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // never touch LLM / network calls
  if (url.pathname.endsWith('/version.json')) return; // always the network: it says whether there is a newer version
  const page = req.mode === 'navigate'; // /agent/?profile=x is the page /agent/
  e.respondWith(
    (async () => {
      const hit = (await caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: page }))) ?? (await caches.open('bbx-packs').then((c) => c.match(req)));
      const res = hit ?? (await fetch(req).catch(() => Response.error()));
      return (await isolated()) ? withIsolation(res) : res;
    })(),
  );
});
