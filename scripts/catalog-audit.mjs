#!/usr/bin/env node
// Looks up every library of the package catalog in the OSV database
// (https://osv.dev) and fails if the pinned version has a known advisory.
// One that does not apply is listed in catalog.json, on the package, with why:
//   "advisories": { "GHSA-…": "reason" }
//   node scripts/catalog-audit.mjs
import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL('../packages/runtime/catalog/catalog.json', import.meta.url), 'utf8'));

/** The npm package and version a file comes from. */
function source(url) {
  const npm = /^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/@]+\/)?[^/@]+)@([^/]+)\//.exec(url);
  if (npm) return { name: npm[1], version: npm[2] };
  const sheetjs = /^https:\/\/cdn\.sheetjs\.com\/xlsx-([\d.]+)\//.exec(url);
  if (sheetjs) return { name: 'xlsx', version: sheetjs[1] };
  return null;
}

let problems = 0;
for (const p of catalog.packages) {
  const libs = new Map();
  for (const f of p.files) {
    if (!f.url) continue;
    const s = source(f.url);
    // Never pass over a file silently: teach source() about a new host first.
    if (!s) (problems++, console.error(`UNKNOWN ${p.id}: cannot tell which library ${f.url} is`));
    else libs.set(`${s.name}@${s.version}`, s);
  }
  const seen = new Set();
  for (const { name, version } of libs.values()) {
    const res = await fetch('https://api.osv.dev/v1/query', { method: 'POST', body: JSON.stringify({ package: { name, ecosystem: 'npm' }, version }) });
    if (!res.ok) throw new Error(`OSV answered HTTP ${res.status} for ${name}@${version}`);
    for (const v of (await res.json()).vulns ?? []) {
      seen.add(v.id);
      const why = p.advisories?.[v.id];
      if (why) console.log(`accepted ${p.id}: ${name}@${version} ${v.id} — ${why}`);
      else (problems++, console.error(`VULNERABLE ${p.id}: ${name}@${version} ${v.id} — ${v.summary ?? ''} https://osv.dev/${v.id}`));
    }
  }
  for (const id of Object.keys(p.advisories ?? {})) if (!seen.has(id)) console.warn(`note ${p.id}: ${id} no longer applies; remove it from catalog.json`);
  console.log(`checked ${p.id}: ${[...libs.keys()].join(', ')}`);
}
console.log(problems ? `${problems} problem(s)` : 'no known advisories');
process.exit(problems ? 1 : 0);
