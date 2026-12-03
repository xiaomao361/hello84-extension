# Chrome Web Store 上架提交指南（Hello '84）

## 1. 一键生成上传包

```bash
npm run zip:ext
```

生成的上传包位于 `dist/hello84-extension-v0.4.0.zip`（`manifest.json` 已在压缩包根目录，且已排除 `.DS_Store`）。

---

## 2. Store Listing 文案（可直接复制）

### English
- **Name:** `Hello '84 — 1984 Retro Desktop Companion`
- **Short Description (≤132 chars):**
  `A cozy 1984 retro pixel desktop in your Chrome corner—with sidecar Chat, cross-tab Note Pad, webpage clipping, Lo-Fi rain & tools.`

### 中文
- **名称：** `Hello '84 — 1984 复古桌面 Chrome 伴生扩展`
- **简短说明：**
  `在 Chrome 角落养一台松弛的 1984 复古像素小电脑：内置旁路 Chat、InnerLife、跨页便签、网页复古卡片剪藏、白噪音背景音与经典小工具。`

---

## 3. Privacy Practices（后台审核表单逐项对照）

### Single Purpose Description（单一用途说明）
> Provide a cozy 1984-style floating retro desktop companion inside Chrome, offering a sidecar Chat (OpenAI & Anthropic API protocols), local-first InnerLife reflection notes (opt-in background AI), MacWeb 1-bit retro reader browser, cross-tab Note Pad & Scrapbook clips, webpage clipping/export, Lo-Fi Web Audio ambient sound, and lightweight retro utilities (Terminal 2.0 shell with virtual mounts, Alarm/Breathe timer, Calculator with Dec/Hex/Bin modes, PixelPaint, Minesweeper).

### Permission Justifications（权限用途说明）
- **`storage`**: Stores user preferences (CRT display mode, language, sound, site enablement rules), Note Pad pages, InnerLife thoughts, and optional user-supplied API configuration locally in `chrome.storage.local` so settings roam seamlessly across tabs without touching website `localStorage`.
- **`activeTab`**: Allows the user to inspect the active tab URL in the popup and inject the widget or run a right-click selection action on demand.
- **`scripting`**: Injects `content.js` on user-enabled custom websites (e.g., self-hosted Open WebUI / LobeChat or pages where the user triggers a right-click action).
- **`contextMenus`**: Adds right-click menu items ("Ask Chat", "Translate", "Save to Note Pad", "Summarize Page") for selected text or the current webpage.
- **`host_permissions`**:
  - AI chat sites (`chat.deepseek.com`, `chatgpt.com`, `chat.openai.com`, `claude.ai`, `gemini.google.com`): automatically mount the Shadow DOM companion widget and observe generation status locally.
  - LLM API hosts (`api.deepseek.com`, `api.openai.com`, `api.anthropic.com`, `openrouter.ai`, `generativelanguage.googleapis.com`, `api.groq.com`, `api.siliconflow.cn`): enable CORS-free streaming requests from the MV3 background service worker when the user configures their own API key.
- **`optional_host_permissions` (`https://*/*`, `http://*/*`)**: Requested strictly on user gesture when the user explicitly clicks "Inject on this site", enables "All Websites Mode", or authorizes a custom/self-hosted API endpoint (such as local Ollama or a private proxy).

### Are you using remote code?
- Select: **No, I am not using remote code.** (All JS/CSS/icons/audio synthesis are bundled locally via `esbuild`; zero external scripts or `eval`.)

### Data Usage Disclosures（与 CWS Privacy 表单保持一致）
- **Developer Collection:** We do **not** collect, log, transmit, or sell any user data to developer-owned servers.
- **Website Content (User-Configured BYOK AI Requests Only):**
  - By default (Zero-Key mode and when `Allow background AI calls` is unchecked), **no** webpage content, drafts, or notes leave the browser.
  - When the user enters their own AI API key and explicitly triggers Chat, context-menu actions (Ask / Translate / Summarize), or manual InnerLife "Think Now", the relevant prompt/selected text is sent directly from the extension service worker to the user's configured AI provider endpoint.
  - Background InnerLife AI calls are **opt-in and off by default**. Only if the user explicitly enables `Allow background AI calls` (and DND is off) may background ticks send short excerpts of recent conversation turns, paused unsent input drafts, or Note Pad excerpts directly to the user's configured AI provider.
  - In the Chrome Web Store Privacy Dashboard, disclose **Website content** as user-initiated/opt-in direct transmission to user-configured third-party AI endpoints (not sold, not used for ads/creditworthiness, strictly limited to the user-facing AI companion feature).
- **Homepage URL:** `https://github.com/xiaomao361/hello84-extension`
- **Support URL:** `https://github.com/xiaomao361/hello84-extension/issues`
- **Privacy Policy URL:** `https://github.com/xiaomao361/hello84-extension/blob/main/PRIVACY.md`

---

## 4. 商店图素清单（已自动生成在 `store-assets/`）
- **Extension Icon:** `128×128` PNG（已包含在 `dist/extension/icons/icon128.png`）
- **Screenshots (`1280×800`):**
  - `store-assets/screenshot-1-classic-1280x800.png`（Classic 1-bit + Chat / Control Panel / Note Pad）
  - `store-assets/screenshot-2-crt-green-1280x800.png`（CRT Green + InnerLife 松弛搭档 / 双协议 / 背景白噪）
  - `store-assets/screenshot-3-crt-amber-1280x800.png`（CRT Amber + Floppy 剪藏 / Alarm 呼吸 / 跨站同步）
- **Small Promo Tile (`440×280`):**
  - `store-assets/promo-small-440x280.png`
