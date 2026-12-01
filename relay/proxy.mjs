#!/usr/bin/env node
// BrowserBox relay: lets BrowserBox reach hosted model APIs that block web pages
// (ollama.com, for example). Run it, leave the window open, then set
// http://localhost:8787 as the Relay in BrowserBox → Settings → Model → API.
//
//   node relay/proxy.mjs
//   node relay/proxy.mjs llm.example.com      also forwards to this host (any number)
//
// Self-contained: nothing to install, Node.js 18 or later. It listens on this
// computer only (127.0.0.1), forwards only to ALLOWED_HOSTS, and serves only
// BrowserBox's pages (ALLOWED_ORIGINS). Your API key passes through, not stored.
//
// Settings, as environment variables (optional):
//   PORT=8787
//   ALLOWED_HOSTS=ollama.com,...        APIs it forwards to (exact hosts or subdomains)
//   ALLOWED_ORIGINS=https://...          pages that may use it (comma-separated)
import { createServer } from 'node:http';

const list = (value, fallback) => (value || fallback).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const PORT = Number(process.env.PORT || 8787);
const DEFAULT_HOSTS = list(process.env.ALLOWED_HOSTS, 'ollama.com,generativelanguage.googleapis.com,api.openai.com,api.anthropic.com,openrouter.ai,api.groq.com,api.together.xyz,api.mistral.ai,api.deepseek.com,api.x.ai');
// Hosts named on the command line are added to the list. Plain domain names only: no wildcards, ports or URLs.
const HOST_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const EXTRA_HOSTS = process.argv.slice(2).map((s) => s.trim().toLowerCase());
const invalid = EXTRA_HOSTS.find((h) => !HOST_NAME.test(h));
if (invalid) {
  console.error(`"${invalid}" is not a host name. Example: node proxy.mjs llm.example.com`);
  process.exit(1);
}
const ALLOWED_HOSTS = [...new Set([...DEFAULT_HOSTS, ...EXTRA_HOSTS])];
const ALLOWED_ORIGINS = list(process.env.ALLOWED_ORIGINS, 'https://jeevanandmaurya.github.io,http://localhost:5173,http://localhost:4173');
const FORWARD_HEADERS = ['authorization', 'content-type', 'accept', 'x-api-key', 'anthropic-version'];
// Headers that describe the upstream bytes after fetch() has already decoded them.
const DROP_REPLY_HEADERS = ['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie'];

createServer(async (req, res) => {
  try {
    const requestOrigin = req.headers.origin || '';
    const originOk = !ALLOWED_ORIGINS.length || ALLOWED_ORIGINS.includes(requestOrigin.toLowerCase());
    const cors = {
      'access-control-allow-origin': originOk && requestOrigin ? requestOrigin : 'null',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': FORWARD_HEADERS.join(', '),
      'access-control-max-age': '86400',
      vary: 'origin',
    };
    // Chrome asks a local relay for permission when a public page calls it.
    if (req.headers['access-control-request-private-network'] === 'true') cors['access-control-allow-private-network'] = 'true';
    if (req.method === 'OPTIONS') { res.writeHead(originOk ? 204 : 403, cors); return res.end(); }
    if (!originOk) { res.writeHead(403, { ...cors, 'content-type': 'text/plain' }); return res.end('This page may not use the relay (ALLOWED_ORIGINS).'); }

    // The path is the full API URL: http://localhost:8787/https://ollama.com/v1/chat/completions
    let target;
    try {
      target = new URL(req.url.slice(1).replace(/^(https?):\/+/i, '$1://'));
    } catch {
      res.writeHead(400, { ...cors, 'content-type': 'text/plain' });
      return res.end('Use http://localhost:8787/https://api.example.com/v1/...');
    }
    const host = target.hostname.toLowerCase();
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      res.writeHead(403, { ...cors, 'content-type': 'text/plain' });
      return res.end(`${target.hostname} is not in ALLOWED_HOSTS.`);
    }

    const headers = new Headers();
    for (const name of FORWARD_HEADERS) if (req.headers[name]) headers.set(name, req.headers[name]);
    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = Buffer.concat(chunks);
    }
    const upstream = await fetch(target, { method: req.method, headers, body });

    const reply = { ...Object.fromEntries(upstream.headers), ...cors };
    for (const name of DROP_REPLY_HEADERS) delete reply[name];
    res.writeHead(upstream.status, reply);
    if (!upstream.body) return res.end();
    // Streamed as it comes, so replies appear as the model writes them.
    for await (const chunk of upstream.body) res.write(chunk);
    res.end();
    console.log(`${new Date().toLocaleTimeString()}  ${req.method} ${host} → ${upstream.status}`);
  } catch (err) {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`relay: ${err.message}`);
    console.error(`relay error: ${err.message}`);
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`BrowserBox relay on http://localhost:${PORT}`);
  console.log(`  forwards to: ${ALLOWED_HOSTS.join(', ')}`);
  if (EXTRA_HOSTS.length) console.log(`  added by you: ${EXTRA_HOSTS.join(', ')}`);
  console.log(`  for pages:   ${ALLOWED_ORIGINS.join(', ')}`);
  console.log(`In BrowserBox: Settings → Model → API → Relay → http://localhost:${PORT}`);
});