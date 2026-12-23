# Changelog: the BrowserBox app

The app (agent window, desktop, docs) is released on its own, as a site:
`app-v*` releases, served at https://jeevanandmaurya.github.io/agent-browserbox/.
Each section becomes the "What's new" part of the GitHub release notes. The
SDK and runtime have their own changelog in `packages/sdk/CHANGELOG.md`.

## 0.4.36 (not released yet: needs SDK 0.4.4)

- **Security**: the yaml, sheet, pdf and docx packages use newer libraries
  without known security problems (the old ones could hang, or at worst run
  code, on a malicious file). If you have any of them installed, update them:
  Settings → Packages → Update, or `pkg upgrade` in the terminal.

## 0.4.35

- Fixed: 0.4.34 did not start: it needed a runtime that was not published yet.
- Fixed: the agent could not submit a form or press keys in a page it was
  testing with the preview tool, on newer versions of Chrome (they no longer
  let a page in a frame take the keyboard focus by itself).

## 0.4.33

- **Updates no longer break the app** ("Files failed to start", "Failed to
  fetch dynamically imported module"). Each release is now cached whole, every
  page and file, so BrowserBox works offline including the parts you never
  opened, and a tab left open keeps its own files after an update. When you open
  BrowserBox and a newer release is out, it downloads it whole and reloads onto
  it by itself if that is the only window open; with other windows open it shows
  **Update now**, which moves all of them together. If a file is ever missing,
  the page reloads once to get the new release. The download is about 4.6 MB
  compressed, once per release.
- **Model lists are kept and searchable.** The models a service listed are saved
  and show up again without testing the connection, with a search box (every
  word must match) in Settings → Model.
- **Pick any model from the message box.** The model button under the message
  box opens the same search over every model of your API and local server, and
  the in-browser ones; Refresh asks the service again.
- Fixed: the "new version" check compared the wrong version number, so it could
  miss an app-only release.

## 0.4.32

- **Relay setup in Settings is clearer** (Settings → Model → API → Relay). The
  command to run a relay now includes the host of your Base URL, so a custom
  API works without editing anything; you can also name hosts yourself:
  `node proxy.mjs api.example.com` (a plain domain name, no wildcards). The new
  **Check relay** button tests the relay from the page, which is also what
  makes Chrome ask once to allow access to your computer (the agent itself
  runs in a background worker, which cannot trigger that question).

## 0.4.31

- **Run a relay on this computer** (Settings > Model > API > Relay): one command, no install, starts a relay for hosted models that block web pages, such as ollama.com. Pick Node.js (18 or later) or Python 3 (3.8 or later) and paste the command into a terminal. It serves only this app and only the hosts it is allowed to reach.
## 0.4.3

- **More packages** in the BrowserBox index (Settings → Packages, or
  `pkg install …`): **sheet** (Excel, OpenDocument, CSV, JSON), **pdf**
  (text out, merge, pick pages, rotate, pictures or text to PDF), **docx**
  (Word to text, HTML or Markdown), **ffmpeg** and **ffprobe** (video and
  audio), and **ocr** (text from pictures, English). Each was installed and
  run on real files before release.
- **New skills** for the agent: pdf, spreadsheets, documents, video-audio
  and ocr. They are added to existing setups too, once; a skill you deleted
  stays deleted.

- **Web search for every model**: `web_search` and `web_fetch` now work with
  Gemini, OpenAI-compatible, local and in-browser models too (Anthropic's API
  keeps its own). Search uses the service you choose in Settings → Model →
  Web search with your key (Tavily, Serper for Google results, or Jina
  Search), or Wikipedia without one, and says so. Pages that do not let web
  pages read them are read through Jina Reader, which you can turn off.

- **Interactive replies**: the agent can put UI in its answers (cards,
  figures, charts, sortable tables, progress, checklists, buttons, choices
  and forms), written as a ```ui block in a small line-based language (a
  subset of OpenUI Lang) and drawn by the chat as it streams in. A clicked
  choice or a sent form comes back to the agent as your reply; links open
  pages, files and apps. The renderer loads only when a reply has a block.
- **Update notices**: every BrowserBox window checks the site's
  `version.json` (never from a cache) when it starts, when you come back to
  it, and every few hours. When the app, kernel, SDK or agent is newer, a
  banner says which; **Update now** drops the cached pages and reloads every
  BrowserBox window together, so no old kernel keeps running. A system
  notification too when the window is in the background and notifications
  are allowed.

- **Background jobs**: the agent can start a long command (a watcher, a long
  build or test run) in the background and keep working; it reads the
  output, waits for it or stops it with the new `job` tool, and is told when
  one ends. Jobs stop when the chat ends.
- **Any app in a tab of its own**: "Open in new tab" on desktop windows, on
  the agent window's side panel, and on artifacts. The tab runs on the same
  kernel as every other window (files, dev servers, settings are shared),
  and its address follows what it shows (the page in Preview, the artifact
  and version), so a reload or a copied link opens the same thing
  (`app/?app=preview&args=…`).
- **Artifacts**: one slim bar (back, title, version when there is more than
  one, Edit, Open in new tab, and a menu with Copy, Download, Share and
  Delete) instead of two rows of labelled buttons.

- **Retries**: a model call that fails because the connection dropped, or
  the service is overloaded or rate-limited, is tried again by itself (after
  2, 5, 10 and 20 s, and once the browser is back online), with a countdown
  in the chat. A reply that still fails has a **Retry** button, which asks
  again without sending a new message.
- **Honest status**: the chat says "Waiting for the model…", "Loading …",
  "Trying again in 5 s…" instead of always "Thinking…"; "Thinking" shows only
  when the model really is. The second spinner in the header is gone.
- Fixed: deleting the chat that is open left it on screen (and a running chat
  could save itself again): it now ends, and a new chat opens.
- Fixed: the name you give at first boot (or in Appearance) did not update
  the greeting until a reload, and the profile kept the name "Default": both
  follow it now (a profile you renamed keeps its name).
- **Settings → Profile**: Switch profile, Sign out (which explains it needs a
  password when there is none) and **Delete this profile** (any profile but
  the first) are always there.
- Fixed: with developer tools open, Python logged a Content Security Policy
  error for `pyodide.js.map`.

## 0.4.2

- **Isolated chats**: a chat can work on its own copy of the project folder
  (`/isolate`, or "Work on a copy" in the chat menu). The agent's edits,
  shell commands and dev servers all use the copy; the folder itself is
  untouched until you review the changes (a chip above the message box) and
  apply them, all or file by file, or discard them. The copy costs nothing
  up front: only changed files are stored, with the chat, and it survives
  reloads.
- **The agent tests what it builds**: a new `preview` tool opens a page it
  made (a file or a dev server page) in the sandboxed preview, reads it with
  its buttons and fields numbered, clicks, types, chooses, presses keys,
  runs checks in the page, reads its console and errors, and takes
  screenshots it looks at.
- Fixed: apps in Preview that use `localStorage` stopped with "SecurityError:
  … sandboxed and lacks the allow-same-origin flag". Previewed apps now get
  `localStorage` (kept per app, between loads, in
  `~/.local/share/browserbox/preview-storage`), `sessionStorage` and cookies,
  while the preview stays sandboxed away from BrowserBox's own data.

## 0.4.1

- **Attachments belong to their chat**: files you attach, paste, share,
  record or capture are kept with the chat and deleted with it (they were
  all in one shared uploads folder).
- Fixed: Google Gemini failed after its first tool call ("missing a
  thought_signature"): its tool-call signatures are now kept and sent back.
- **Google Gemini** is a preset in Settings → Model → API, and the bare
  Google address is corrected to the right one. A failing request to a
  service that does accept web pages now says to check the address, not
  that CORS blocks it.
- **A relay on your own computer**: `node relay/local.mjs`, then
  `http://localhost:8787` as the Relay, for services that do not accept
  requests from web pages.
- The browser's built-in model streams its replies as it writes them, like
  the other models (it showed the whole reply only at the end).
- **`help` in sections** (Files, Text and data, Running code, Web projects,
  The agent, Packages, Devices, You and BrowserBox, System), with installed
  package commands and your own; `help <section>` and `help <command>`.
- **New terminal commands** for what was only in the sidebar and Settings:
  `project` (list, show, new, rename, use, knowledge, delete), `chats`
  (list, search, show, export, delete) and `theme` (list, set, wallpaper).
  The agent can use them too; deleting stays with you.
- The agent can delete an artifact (asking first in Ask mode) and bring back
  an earlier version of one.

- **Themes**: nine themes (Graphite, Midnight, Forest, Ember, Frost, Petal,
  Ink, Paper, Dune) colour the agent window, the desktop, terminal colours
  and the wallpaper together. Settings → Appearance shows each as a little
  picture.
- **New wallpapers**, drawn in the browser in the theme's colours instead of
  flat gradients: mountain ridges, topographic contours, dunes, a Bauhaus
  poster, a retro sunset, a pixel skyline and a starfield. Each theme has its
  own; they stay sharp at any size and download nothing.

Fixes for a chat open in more than one window (the agent window and the
desktop's Agent, or two tabs):

- Opening a chat that is working shows it working ("Thinking…", the text so
  far, tools running), not stopped.
- An approval or a question waiting in a chat appears in every window that
  opens it, also after closing and opening it again, and can be answered
  there.
- The desktop no longer asks a second time with its own dialog while a window
  shows the chat. If the window that was asked closes, the others ask.

## 0.4.0

- **Accept edits** mode (Shift+Tab or Settings → Permissions): file changes
  go through, commands and the network still ask.
- The agent reads a file before changing it, and never overwrites a change
  you made while it was working.
- **Hooks** (Settings → Hooks): your commands run before or after the
  agent's tools, when you send a message, when a chat starts and when the
  agent is done; exit 2 blocks or sends it back to work.
- **Projects**: separate workspaces with their own folder, chats, memory and
  instructions (sidebar → project picker). Your existing chats are in General.
- **Artifacts**: documents, pages, diagrams, tables and code the agent makes
  for you to keep, with versions, opened beside the chat (and in the
  Artifacts app); edit, copy, download.
- **Scheduled tasks** (Settings → Scheduled, `/schedule`): prompts the agent
  runs on a schedule while BrowserBox is open, each as a chat, with what it
  may do chosen up front and a notification when done.
- **Memory**: the agent remembers facts about you and each project between
  chats; `/remember`, `/forget`, and Settings → Memory to see and edit them.
- Sub-agents run several at once; open one's card to see what it did. Pick a
  faster model for them in Settings → Model, or per agent with `model:`.
- **More packages in the terminal**: `pkg search`, `pkg info`, and installs
  of WebAssembly, JavaScript and script packages from package indexes, each
  file checked; `pkg update`, `upgrade`, `verify`, `why`, and Tab completion.
  Put your own commands in `~/.local/bin`.
- The first packages to install that way: `qjs` (QuickJS), `rg` (ripgrep),
  `prettier`, `marked` (Markdown to HTML) and `yaml2json` / `json2yaml`.
- WebAssembly programs can read and write files in the folder they run in.
- **Notifications while you are away**: an approval or a question waiting,
  and a chat finished (with its last words); click one to open that chat.
- **Share a screen** (+ in the message box): one picture of a screen,
  window or tab, attached for the agent to see.
- **Passkeys**: sign in to a password-protected profile with your
  fingerprint, face, phone or security key (Settings → Profile).
- **Built into the browser**: Chrome's on-device model as a fourth model
  source (Settings → Model), where the browser has it.
- System → Capabilities says honestly what BrowserBox uses each feature for,
  and which are available but not used yet.
- **Settings → Packages**: search, install, remove, update and verify
  packages, and manage package sources, without the terminal.
- **Installed app**: open files from your computer with BrowserBox, share
  text, links and files to it from other apps, see how many chats wait for
  you on its icon, use its shortcuts, and get reminders of scheduled tasks
  due while it is closed.
- **Share** artifacts and files to other apps (Web Share).
- **Mini window** (⋯ → Mini window): follow the agent on top of other apps
  and answer approvals there.
- **Voice notes** (+ → Record a voice note), with a transcript.
- **Settings → Devices**: connect serial devices (Arduino, ESP32, …) for the
  new `serial` command, and send a folder straight to another device's
  BrowserBox with a pair of codes (WebRTC, no server).
- Fixed: a chat waiting for your approval now shows as waiting (amber) in
  the chat list.
- Fixed: the chat stops following new output only when you scroll up (a
  tall tool card or diff no longer stops it).
- Tool inputs show text as written (a file's content, code), not as escaped
  JSON.

## 0.3.2

Agent fixes (agent 0.3.1):

- Two edits of one file in the same step no longer undo each other.
- Downloads by the agent stay in its folder; deleting its whole folder,
  saved chats, skills or memory asks first; plan mode changes nothing.
- A model or instructions change applies to running chats.
- OpenAI-compatible APIs: token counts are shown, cut-off tool calls are
  not run, and no tool calls are lost.

## 0.3.1

- **Profiles in the Terminal**: `profile`, `profile list | new | switch |
  rename | delete`, `passwd`, `signout` (or `logout`), and `exit` to close
  the terminal. The prompt shows your profile (`jeevan@bbx`). Only you, typing
  in a terminal, can change profiles; the agent cannot.

## 0.3.0

- **Settings → Model** has three choices: **API** (Anthropic, OpenAI,
  OpenRouter, Groq and others, each with its own key), **Local server** and
  **In this browser**. The Claude-only settings (model list, effort, web
  search switch) are gone; your model and key carry over.
- **Images**: attach or paste images and the agent sees them (with a vision
  model); the chat shows thumbnails. The agent can also look at image files.
- **Permission rules** in Settings → Permissions: allow, always ask or never
  allow particular commands (`git *`, `rm -rf *`), paths, URLs or tools.
- Fixed: the service worker failed to install (it pre-cached kernel pages at
  their old address, now inside the runtime), so the app did not start
  offline or instantly from cache.
- **Profiles**: several people can use BrowserBox in one browser, each with
  their own files, settings, keys and chats (sidebar → your name, or Settings →
  Profile). Your existing data becomes the first profile. A profile can have
  a password: signing out locks its API keys until you sign in again.

## 0.2.0

The app now runs on the released packages instead of its own copy of the
system: the runtime (`@jeevanand/agent-browserbox-runtime` 0.2.0), driven
through the SDK, and the agent (`@jeevanand/agent-browserbox` 0.2.0) in a
shared agent worker. Nothing to do on your side: your files, settings, keys
and chats stay where they were.

- The agent keeps working while you switch or close windows; terminal
  commands it adds (`agent`, `setup`, `gh`, `deploy`) come back when it
  reconnects.
- The agent window loads less code up front.
- The site serves the runtime it was built with at `/runtime/0.2.0/`.

## 0.1.0

First release as a site.

- **Agent window**: chat with Claude, OpenAI-compatible servers (Ollama,
  LM Studio, …) or models running in the tab (WebLLM); plan mode, file diffs
  with undo, context compaction, MCP connectors, skills, custom agents and
  slash commands.
- **Desktop**: Terminal, Files, Editor, Browser, Preview, Task Manager,
  Settings, System Info, GPU Lab and Help, as windows on wide screens and a
  home screen on phones.
- **Shell and packages**: about 50 commands, JavaScript and WebAssembly, and
  installable Python, git, SQLite, zip and esbuild. A dev server for
  React/TypeScript projects, and deploys to Netlify, Vercel or GitHub Pages.
- Real Node.js through WebContainers was removed: BrowserBox is its own runtime.
