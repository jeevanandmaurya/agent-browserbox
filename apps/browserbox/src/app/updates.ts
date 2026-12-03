import type { RemoteKernel } from '@jeevanand/agent-browserbox-runtime/client';

/**
 * Keeps BrowserBox on the newest release. The service worker keeps each release
 * as a complete set of files, so a page keeps working offline and a tab left
 * open keeps its own files after an update. Every page reads version.json
 * (never cached) when it opens and now and then:
 *  - on opening, if the release is newer and this is the only BrowserBox window,
 *    it switches to it at once: the new release is downloaded whole, then every
 *    window reloads onto it;
 *  - otherwise it says which parts are newer, and "Update now" does the same
 *    for every window, so none keeps an old kernel running.
 */
const PARTS = [
  ['app', 'app'],
  ['runtime', 'kernel'],
  ['sdk', 'SDK'],
  ['agent', 'agent'],
] as const;
type Build = Record<(typeof PARTS)[number][0], string>;
const TRIED = 'bbx-update-tried';
const DISMISSED = 'bbx-update-dismissed';
const EVERY = 3 * 3600_000;

let banner: HTMLElement | null = null;
let last = 0;

/** "agent 0.4.3 → 0.4.4": the parts that differ. */
export function changedParts(mine: Build, live: Partial<Build>): string[] {
  return PARTS.filter(([k]) => live[k] && live[k] !== mine[k]).map(([k, name]) => `${name} ${mine[k]} → ${live[k]}`);
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  try {
    return await navigator.serviceWorker?.getRegistration();
  } catch {
    return undefined;
  }
}

/** How many BrowserBox windows are open, as the service worker sees them (a worker that cannot say: "many"). */
async function windowCount(reg: ServiceWorkerRegistration | undefined): Promise<number> {
  const sw = reg?.active;
  if (!sw) return 1;
  return new Promise((done) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => done(Number(e.data));
    sw.postMessage({ type: 'count' }, [ch.port2]);
    setTimeout(() => done(99), 1000);
  });
}

async function check(os: RemoteKernel, opening = false): Promise<void> {
  last = Date.now();
  let live: Partial<Build>;
  try {
    const res = await fetch(`${new URL('../version.json', location.href).href}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return; // a development server, or offline
    live = (await res.json()) as Partial<Build>;
  } catch {
    return;
  }
  const changed = changedParts(__BBX_BUILD__, live);
  // The kernel this window talks to is older than the page expects (another window started it).
  const kernel = os.version && os.version !== __BBX_BUILD__.runtime && !changed.some((c) => c.startsWith('kernel')) ? [`kernel ${os.version} running, ${__BBX_BUILD__.runtime} expected`] : [];
  const parts = [...changed, ...kernel];
  const reg = await registration();
  // A release is out, or one is already downloaded and waiting: start fetching it now, so "Update now" is quick.
  const waiting = !!reg?.waiting;
  if (changed.length) void reg?.update().catch(() => undefined);
  if (opening && (changed.length || waiting) && (await windowCount(reg)) <= 1) {
    // At most once in five minutes, so a release that cannot be installed never makes a loop.
    try {
      const at = Number(sessionStorage.getItem(TRIED) ?? 0);
      if (Date.now() - at > 300_000) {
        sessionStorage.setItem(TRIED, String(Date.now()));
        return void updateNow();
      }
    } catch {
      /* storage blocked */
    }
  }
  if (!parts.length) return;
  const key = JSON.stringify(live);
  try {
    if (localStorage.getItem(DISMISSED) === key) return;
  } catch {
    /* storage blocked */
  }
  show(parts, key);
  // Out of sight (the installed app in the background): a system notification too, if allowed.
  if (document.hidden && 'Notification' in globalThis && Notification.permission === 'granted') {
    void reg?.showNotification('A new version of BrowserBox is available', { body: parts.join(', '), tag: 'bbx-update', icon: new URL('../icon.svg', location.href).href }).catch(() => undefined);
  }
}

function show(parts: string[], key: string): void {
  banner?.remove();
  const el = document.createElement('div');
  el.className = 'bbx-update';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="bbx-update-text"><strong>A new version of BrowserBox is available</strong><span></span></span><button type="button" class="btn small primary">Update now</button><button type="button" class="btn small ghost">Later</button>';
  el.querySelector('.bbx-update-text span')!.textContent = parts.join(' · ');
  const [now, later] = el.querySelectorAll('button');
  now!.onclick = () => {
    now!.disabled = true;
    now!.textContent = 'Updating…';
    void updateNow();
  };
  later!.onclick = () => {
    try {
      localStorage.setItem(DISMISSED, key);
    } catch {
      /* storage blocked */
    }
    el.remove();
  };
  Object.assign(el.style, {
    position: 'fixed', left: '50%', top: '10px', transform: 'translateX(-50%)', zIndex: '10000', display: 'flex', alignItems: 'center', gap: '10px',
    maxWidth: 'calc(100vw - 24px)', padding: '8px 10px 8px 14px', borderRadius: '12px', border: '1px solid var(--border, #444)',
    background: 'var(--panel, #222)', color: 'var(--text, #eee)', boxShadow: '0 8px 30px rgb(0 0 0 / 0.3)', font: '13px system-ui, sans-serif',
  });
  Object.assign((el.querySelector('.bbx-update-text') as HTMLElement).style, { display: 'grid', gap: '2px', minWidth: '0' });
  (el.querySelector('.bbx-update-text span') as HTMLElement).style.opacity = '0.75';
  document.body.append(el);
  banner = el;
}

/** Fetches the new release whole, then hands over to it: every BrowserBox window reloads onto it (see watchUpdates). */
export async function updateNow(): Promise<void> {
  const reg = await registration();
  await reg?.update().catch(() => undefined);
  const next = reg?.installing ?? reg?.waiting;
  if (next) {
    if (next.state !== 'installed' && next.state !== 'activated') {
      await Promise.race([
        new Promise<void>((done) => next.addEventListener('statechange', () => ['installed', 'activated', 'redundant'].includes(next.state) && done())),
        new Promise<void>((done) => setTimeout(done, 90_000)),
      ]);
    }
    reg?.waiting?.postMessage({ type: 'skip' });
    setTimeout(() => location.reload(), 8000); // if the hand-over does not come
    return;
  }
  location.reload();
}

/** Checks now, when the page comes back into view (at most every few hours), and every few hours. */
export function watchUpdates(os: RemoteKernel): void {
  // A new release takes over: reload onto it (not on the first install, when nothing was running yet).
  const had = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.addEventListener('controllerchange', () => had && location.reload());
  setTimeout(() => void check(os, true), 1500);
  document.addEventListener('visibilitychange', () => !document.hidden && Date.now() - last > EVERY && void check(os));
  setInterval(() => void check(os), EVERY);
}
