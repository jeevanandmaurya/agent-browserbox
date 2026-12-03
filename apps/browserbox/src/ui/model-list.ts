import type { Kernel } from '@jeevanand/agent-browserbox-runtime/client';
import { h } from './dom';
import { icon } from './icons';

/** The model lists the services returned, kept so they show without asking again (Settings → Model, and the picker under the message box). */
const KEY = 'ui.models';
const FRESH_MS = 24 * 3600_000;
type Entry = { ids: string[]; at: number };
const key = (kind: 'api' | 'local', url: string) => `${kind}:${url.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase()}`;

export function cachedModels(os: Kernel, kind: 'api' | 'local', url: string): Entry | undefined {
  return os.settings.get<Record<string, Entry>>(KEY, {})[key(kind, url)];
}
export function rememberModels(os: Kernel, kind: 'api' | 'local', url: string, ids: string[]): void {
  os.settings.set(KEY, { ...os.settings.get<Record<string, Entry>>(KEY, {}), [key(kind, url)]: { ids, at: Date.now() } });
}
/** True when there is no list yet, or it is more than a day old. */
export const modelsStale = (entry: Entry | undefined): boolean => !entry || Date.now() - entry.at > FRESH_MS;

export interface ModelGroup {
  title: string;
  models: string[];
  /** The model in use (shown checked). */
  active?: string;
  onPick(id: string): void;
}

const SHOWN = 100; // per group: keep a list of hundreds light; typing narrows it

/** A search box over grouped models. Type to filter (every word must match); Enter picks the first match. */
export function modelList(opts: { groups: ModelGroup[]; onRefresh?: () => void; focus?: boolean }): { el: HTMLElement; update(groups: ModelGroup[]): void } {
  let groups = opts.groups;
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search models…', 'aria-label': 'Search models', autocomplete: 'off', spellcheck: false });
  const refresh = opts.onRefresh ? h('button', { class: 'btn small', type: 'button', title: 'Ask the service for its list again', onclick: opts.onRefresh }, 'Refresh') : null;
  const scroll = h('div', { class: 'ml-scroll', role: 'listbox', 'aria-label': 'Models' });
  const el = h('div', { class: 'ml' }, h('div', { class: 'ml-bar' }, search, refresh), scroll);

  const buttons = () => [...scroll.querySelectorAll<HTMLButtonElement>('.pop-item')];
  function render(): void {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const out: Node[] = [];
    for (const g of groups) {
      const hits = g.models.filter((m) => terms.every((t) => m.toLowerCase().includes(t)));
      if (!hits.length) continue;
      out.push(h('div', { class: 'pop-group' }, `${g.title}${terms.length ? ` · ${hits.length}` : ''}`));
      for (const id of hits.slice(0, SHOWN)) {
        const on = id === g.active;
        out.push(
          h(
            'button',
            { class: 'pop-item', type: 'button', role: 'option', 'aria-selected': String(on), title: id, onclick: () => g.onPick(id) },
            h('span', { class: 'ml-name' }, id),
            on ? h('span', { class: 'menu-check' }, icon('check', 16)) : null,
          ),
        );
      }
      if (hits.length > SHOWN) out.push(h('div', { class: 'ml-note' }, `${hits.length - SHOWN} more: keep typing to narrow the list.`));
    }
    scroll.replaceChildren(...(out.length ? out : [h('div', { class: 'ml-note' }, terms.length ? 'No model matches.' : 'No models yet.')]));
  }
  search.addEventListener('input', render);
  el.addEventListener('keydown', (e) => {
    const list = buttons();
    if (e.key === 'Enter' && e.target === search) {
      e.preventDefault();
      list[0]?.click();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = list.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowUp' && i <= 0) search.focus();
      else list[Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))]?.focus();
    }
  });
  render();
  // A keyboard is not summoned on a phone.
  if (opts.focus && matchMedia('(pointer: fine)').matches) setTimeout(() => search.focus(), 0);
  return {
    el,
    update(next) {
      groups = next;
      render();
    },
  };
}
