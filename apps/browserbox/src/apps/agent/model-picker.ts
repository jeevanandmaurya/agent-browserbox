import { loadConfig, saveConfig, type AgentConfig } from '@jeevanand/agent-browserbox/ui';
import type { Kernel } from '@jeevanand/agent-browserbox-runtime/client';
import { agentsOf } from '@/app/agents';
import { closeMenu, type MenuEntry } from '@/ui/menu';
import { cachedModels, modelList, modelsStale, rememberModels, type ModelGroup } from '@/ui/model-list';

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const webgpuName = (id: string) => id.replace(/-q4f16_1-MLC$/, '');

/** Every model the user can switch to, by source: the API and the local server list all the models they offered, the in-browser ones are one each. */
function groupsOf(os: Kernel, cfg: AgentConfig, pick: (patch: Partial<AgentConfig>) => void): ModelGroup[] {
  const groups: ModelGroup[] = [];
  const served = (kind: 'api' | 'local', url: string, current: string, title: string, provider: 'api' | 'local', field: 'apiModel' | 'localModel') => {
    const ids = [...new Set([current, ...(cachedModels(os, kind, url)?.ids ?? [])].filter(Boolean))];
    if (ids.length) groups.push({ title: `${title} · ${host(url)}`, models: ids, active: cfg.provider === provider ? current : undefined, onPick: (id) => pick({ provider, [field]: id }) });
  };
  served('api', cfg.apiBaseUrl, cfg.apiModel, 'API', 'api', 'apiModel');
  served('local', cfg.localBaseUrl, cfg.localModel, 'Local server', 'local', 'localModel');
  const here = [{ name: webgpuName(cfg.webgpuModel), provider: 'webgpu' as const }, ...('LanguageModel' in globalThis ? [{ name: 'Built-in model', provider: 'builtin' as const }] : [])];
  groups.push({ title: 'In this browser', models: here.map((m) => m.name), active: here.find((m) => m.provider === cfg.provider)?.name, onPick: (name) => pick({ provider: here.find((m) => m.name === name)!.provider }) });
  return groups;
}

/** Short label for the composer button. */
export function modelLabel(cfg: AgentConfig): string {
  if (cfg.provider === 'api') return cfg.apiModel || 'API';
  if (cfg.provider === 'local') return cfg.localModel || 'Local server';
  if (cfg.provider === 'builtin') return 'Built-in model';
  return webgpuName(cfg.webgpuModel);
}

const lastTry = new Map<string, number>();

/** The entries of the model menu: a search box over every model, then Model settings. `refresh` runs after a change. */
export function modelMenuEntries(os: Kernel, openSettings: () => void, refresh: () => void): MenuEntry[] {
  const pick = (patch: Partial<AgentConfig>) => {
    saveConfig(os, patch);
    closeMenu();
    refresh();
  };
  const groups = () => groupsOf(os, loadConfig(os), pick);
  // The lists come from the cache at once; a missing or day-old one is asked for in the background (forced by Refresh).
  const load = (force: boolean) => {
    const cfg = loadConfig(os);
    for (const [kind, url] of [['api', cfg.apiBaseUrl], ['local', cfg.localBaseUrl]] as const) {
      const id = `${kind}:${url}`;
      if (!force && (!modelsStale(cachedModels(os, kind, url)) || Date.now() - (lastTry.get(id) ?? 0) < 60_000)) continue;
      lastTry.set(id, Date.now());
      agentsOf(os)
        .probeModels(url, kind)
        .then((ids) => {
          if (!ids.length) return;
          rememberModels(os, kind, url, ids);
          list.update(groups());
        })
        .catch(() => undefined); // no key yet, or the server is off: the cached list stays
    }
  };
  const list = modelList({ groups: groups(), onRefresh: () => load(true), focus: true });
  load(false);
  return [{ element: list.el }, { separator: true }, { label: 'Model settings…', icon: 'gear', onSelect: openSettings }];
}
