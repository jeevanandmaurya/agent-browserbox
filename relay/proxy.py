#!/usr/bin/env python3
"""BrowserBox relay, in Python 3.8+ with the standard library only (nothing to install).

  python3 proxy.py          (Windows: py -3 proxy.py)
  python3 proxy.py llm.example.com      also forwards to this host (any number)

Then in BrowserBox, Settings > Model > API > Relay: http://localhost:8787
It listens on this computer only (127.0.0.1), forwards only to ALLOWED_HOSTS,
and serves only BrowserBox's pages (ALLOWED_ORIGINS). Your API key passes
through and is not stored.

Optional environment variables: PORT, ALLOWED_HOSTS, ALLOWED_ORIGINS
(comma-separated). Same behaviour as relay/proxy.mjs.
"""
import os
import re
import sys
import time
import http.server
import urllib.error
import urllib.parse
import urllib.request


def _list(value, fallback):
    return [s.strip().lower() for s in (value or fallback).split(",") if s.strip()]


PORT = int(os.environ.get("PORT", "8787"))
DEFAULT_HOSTS = _list(
    os.environ.get("ALLOWED_HOSTS"),
    "ollama.com,generativelanguage.googleapis.com,api.openai.com,api.anthropic.com,"
    "openrouter.ai,api.groq.com,api.together.xyz,api.mistral.ai,api.deepseek.com,api.x.ai",
)
# Hosts named on the command line are added to the list. Plain domain names only: no wildcards, ports or URLs.
HOST_NAME = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$")
EXTRA_HOSTS = [a.strip().lower() for a in sys.argv[1:]]
for _h in EXTRA_HOSTS:
    if not HOST_NAME.match(_h):
        sys.exit(f'"{_h}" is not a host name. Example: python3 proxy.py llm.example.com')
ALLOWED_HOSTS = list(dict.fromkeys(DEFAULT_HOSTS + EXTRA_HOSTS))
ALLOWED_ORIGINS = _list(
    os.environ.get("ALLOWED_ORIGINS"),
    "https://jeevanandmaurya.github.io,http://localhost:5173,http://localhost:4173",
)
FORWARD_HEADERS = ["authorization", "content-type", "accept", "x-api-key", "anthropic-version"]
# Headers that describe the upstream bytes after urllib has already decoded them.
DROP_REPLY_HEADERS = {"content-encoding", "content-length", "transfer-encoding", "set-cookie", "connection"}


class Relay(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # the one-line log is printed by _forward

    def _cors(self):
        origin = self.headers.get("Origin", "")
        ok = not ALLOWED_ORIGINS or origin.lower() in ALLOWED_ORIGINS
        cors = {
            "Access-Control-Allow-Origin": origin if (ok and origin) else "null",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": ", ".join(FORWARD_HEADERS),
            "Access-Control-Max-Age": "86400",
            "Vary": "origin",
        }
        # Chrome asks a local relay for permission when a public page calls it.
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            cors["Access-Control-Allow-Private-Network"] = "true"
        return ok, cors

    def _reply(self, status, headers, body=b""):
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        ok, cors = self._cors()
        self._reply(204 if ok else 403, cors)

    def do_GET(self):
        self._forward()

    do_POST = do_GET
    do_HEAD = do_GET

    def _forward(self):
        ok, cors = self._cors()
        text = {**cors, "Content-Type": "text/plain"}
        if not ok:
            return self._reply(403, text, b"This page may not use the relay (ALLOWED_ORIGINS).")

        # The path is the full API URL: http://localhost:8787/https://ollama.com/v1/chat/completions
        raw = re.sub(r"^(https?):/+", r"\1://", self.path[1:], flags=re.IGNORECASE)
        target = urllib.parse.urlsplit(raw)
        host = (target.hostname or "").lower()
        if target.scheme != "https" or not any(host == h or host.endswith("." + h) for h in ALLOWED_HOSTS):
            return self._reply(403, text, f"{host or raw} is not in ALLOWED_HOSTS.".encode())

        headers = {}
        for name in FORWARD_HEADERS:
            value = self.headers.get(name)
            if value:
                headers[name] = value
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length and self.command != "HEAD" else None

        try:
            upstream = urllib.request.urlopen(urllib.request.Request(raw, data=body, headers=headers, method=self.command), timeout=300)
        except urllib.error.HTTPError as err:
            upstream = err  # an answer from the API (such as 401): pass it on
        except Exception as err:  # noqa: BLE001 - network failures are reported to the page
            self.log_error("relay error: %s", err)
            return self._reply(502, text, f"relay: {err}".encode())

        reply = {k: v for k, v in upstream.headers.items() if k.lower() not in DROP_REPLY_HEADERS}
        reply.update(cors)
        status = upstream.getcode()
        self.send_response(status)
        for name, value in reply.items():
            self.send_header(name, value)
        self.end_headers()
        # Streamed as it comes, so replies appear as the model writes them.
        read = getattr(upstream, "read1", upstream.read)
        while True:
            chunk = read(65536)
            if not chunk:
                break
            self.wfile.write(chunk)
            self.wfile.flush()
        print(f"{time.strftime('%H:%M:%S')}  {self.command} {host} -> {status}", flush=True)


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Relay)
    print(f"BrowserBox relay on http://localhost:{PORT}")
    print(f"  forwards to: {', '.join(ALLOWED_HOSTS)}")
    if EXTRA_HOSTS:
        print(f"  added by you: {', '.join(EXTRA_HOSTS)}")
    print(f"  for pages:   {', '.join(ALLOWED_ORIGINS)}")
    print(f"In BrowserBox: Settings > Model > API > Relay > http://localhost:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    sys.exit(main())