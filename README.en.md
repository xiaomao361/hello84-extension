<p align="center">
  <img src="./icon.png" alt="Hello '84 Icon" width="112" height="112">
</p>

<h1 align="center">Hello '84 Chrome Extension</h1>

<p align="center">
  English README · <a href="./README.md">中文文档</a> · <a href="./PRIVACY.md">Privacy Policy</a> · <a href="./docs/CHROME_WEB_STORE.md">Web Store Guide</a>
</p>

<p align="center">
  Keep a cozy, living 1984 retro pixel computer in the corner of <strong>ChatGPT, Claude, DeepSeek, Gemini</strong>, and any webpage.<br>
  <strong>Shadow DOM Isolated</strong> · <strong>Manifest V3</strong> · <strong>English &amp; Chinese</strong> · <strong>OpenAI + Anthropic Protocols</strong> · <strong>Cross-Site Sync</strong>
</p>

---

## Features

1. **Pluggable Site Adapter Architecture**
   - Uses `MutationObserver` + SPA navigation tracking to reflect host generation states (`thinking` / `working` / `error` / `idle`) onto the mini computer, with a `✓` extension badge when a background tab finishes generating:
     - **DeepSeek Web** (`chat.deepseek.com`)
     - **ChatGPT** (`chatgpt.com` / `chat.openai.com`)
     - **Claude** (`claude.ai`)
     - **Gemini** (`gemini.google.com`)
     - **Generic Fallback Adapter** (supports Open WebUI, LobeChat, LibreChat, and arbitrary webpage reading/clipping)
2. **Dual-Protocol Chat & InnerLife (OpenAI + Anthropic)**
   - Native support for both **OpenAI Chat Completions** (`/chat/completions` + SSE) and **Anthropic Messages API** (`/v1/messages` + `x-api-key` + SSE + `tool_use`).
   - Presets for **DeepSeek, OpenAI, Anthropic (Claude), Google Gemini, OpenRouter, and Custom Endpoints**.
   - **Chat** supports Read Page, Selection grab, Translate, Polish/Critique, and slash commands (`/tldr`, `/tr`, `/chill`, `/fix`, `/explain`).
   - **InnerLife** defaults to the relaxed **Cozy Buddy (`chill`)** persona and supports its own dedicated model/protocol override.
3. **Cozy & Unhurried Retro Desk Feel**
   - **Control Panel (`⚙`)**: unified settings for Language (`zh`/`en`), CRT display modes, retro clicks/chimes, Lo-Fi Ambient Sound, API config + test, and InnerLife tuning.
   - **Pure Web Audio Ambient Sound**: zero external audio files — **Soft Rain**, **Cassette Tape**, and **Late-Night CRT Hum**.
   - **Alarm 60s Breathe Mode** + cozy idle scenes (steaming `COFFEE`, late-night `ZZZ…`, and right-click `Pet Mac`).
4. **Chrome-Native Features & Cross-Site Roaming**
   - **Right-click Context Menus**: Ask Chat, Translate, Save to Note Pad, or Summarize Page from any selection.
   - **CORS-Free Background Streaming**: MV3 `chrome.runtime.connect` Port streaming with `AbortController` support.
   - **Cross-Site Sync via `chrome.storage.local`**: Note Pad, Chat config, InnerLife, CRT mode, and language roam seamlessly across tabs without leaking API keys into webpage `localStorage`.
5. **9 Built-in 1-bit Desktop Apps**
   - `Chat` / `InnerLife` / `Control Panel` / `Note Pad` / `Floppy` (2x Retina retro PNG card + redacted Markdown for chats & webpage clips) / `Alarm` / `Terminal` / `PixelPaint` / `Minesweeper`

---

## Build, Package & Test

```bash
npm install
npm run build:ext   # Build unpacked Chrome MV3 extension into dist/extension/
npm run zip:ext     # Build Chrome Web Store upload archive dist/hello84-extension-v0.3.0.zip
npm run preview     # Build offline interactive sandbox dist/preview.html
npm test            # Run all builds and 30 unit tests
```

---

## Load Unpacked in Chrome

1. Run `npm run build:ext` (output: `dist/extension/`).
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select `dist/extension`.
4. Visit `chatgpt.com`, `claude.ai`, `chat.deepseek.com`, or `gemini.google.com` (`Alt+8` to toggle, `Esc` to close/collapse), or click the toolbar icon on any webpage to inject on demand or enable **All Websites Mode**.

## License

[MIT](./LICENSE)
