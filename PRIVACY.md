# Privacy Policy — Hello '84 Chrome Extension

**Last Updated:** December 2, 2026

Hello '84 ("the Extension") is a local-first Chrome Extension. We do **not** operate any backend server, analytics service, telemetry pipeline, or advertising network.

---

## 1. Data Stored Locally
All user preferences and workspace data are stored strictly inside your browser's local extension storage (`chrome.storage.local`) and never leave your device unless you configure an AI API key and trigger an AI request (or explicitly opt in to background InnerLife AI calls):
- UI preferences (language, CRT display mode, sound/ambient settings, widget position, enabled/disabled site list)
- Note Pad pages, Alarm state, Terminal history, Chat history, and InnerLife thought pool
- Your optional AI API configuration (`baseUrl`, `apiKey`, `model`, `protocol`) — stored in `chrome.storage.local` and **never** written to website `localStorage`

## 2. Webpage Content & Third-Party AI Requests
- **Zero-Key Mode (Default):** Without an API key, the Extension makes **no** outbound network requests. DOM inspection on supported AI pages (to display busy/idle status, run local InnerLife heuristics, or export conversations via Floppy Disk) happens 100% locally in your browser.
- **Explicit AI Actions (API Key Mode):** When you enter an API key and explicitly trigger Chat, context-menu actions (Ask / Translate / Summarize), or click InnerLife **"Think Now"**, the Extension sends only the relevant prompt, selected text, or current context excerpt **directly from your browser's extension background service worker to the AI endpoint you configured** (e.g., DeepSeek, OpenAI, Anthropic, Google Gemini, OpenRouter, or your custom URL).
- **Optional Background InnerLife AI (Off by Default):** Local InnerLife heuristics run locally without making network requests. Background AI model calls are **disabled by default** (`Allow background AI calls` = unchecked), even if you have configured an API key for Sidecar Chat. Only when you explicitly check **"Allow background AI calls"** (and Do Not Disturb / DND is off) may background ticks send short excerpts of recent conversation turns, paused unsent host-input drafts, or Note Pad entries directly to your configured AI endpoint. Enabling DND suppresses both popup bubbles and background AI model requests.
- We never intercept, log, store, or sell your API keys, prompts, or browsing history.

## 3. Permissions Used
- `storage`: Persist preferences, Note Pad, and optional API configuration across browser tabs.
- `activeTab` & `scripting`: Mount the Hello '84 Shadow DOM widget on demand when you click the toolbar icon or context menu on a webpage.
- `contextMenus`: Provide right-click actions ("Ask Chat", "Translate", "Save to Note Pad", "Summarize Page").
- `host_permissions` / `optional_host_permissions`: Mount on supported AI chat sites and send direct HTTPS requests to your configured AI API provider without CORS failure. Custom websites and custom API endpoints are requested only on demand when you explicitly enable them.

## 4. Data Deletion
You can clear all locally stored data at any time by clearing extension storage or uninstalling the Extension from `chrome://extensions/`.

## 5. Contact
If you have questions about this privacy policy, please open an issue at:
https://github.com/xiaomao361/hello84-extension/issues

---

# 隐私政策 — Hello '84 Chrome 扩展

**最后更新：** 2026 年 12 月 2 日

Hello '84（以下简称“本扩展”）是一款完全本地优先的 Chrome 扩展。开发者**不搭建任何后端服务器、不接入任何埋点分析、不收集或出售任何用户数据**。

1. **本地存储**：所有偏好设置、便签、聊天记录、InnerLife 思绪池及可选的 API Key 均仅保存在您本机浏览器的 `chrome.storage.local` 中，不会写入网页 `localStorage`，也不会上传给开发者。
2. **网页内容与第三方模型请求**：
   - **默认零配置模式**：未配置 API Key 时，本扩展**不发起任何网络请求**，所有状态监听、InnerLife 本地启发与本地导出均在浏览器内完成。
   - **主动触发请求**：配置 API Key 后，当您主动使用 Chat、右键划词/总结或手动点击 InnerLife「现在琢磨一下」时，才会将对应文本由浏览器后台直连发往您**自行配置的模型接口**（如 DeepSeek、OpenAI、Anthropic 或自定义地址）。
   - **InnerLife 后台模型调用（默认关闭）**：即使您已为副脑 Chat 配置 API Key，InnerLife 默认仍**仅在本地运行启发式逻辑、不发起后台网络请求**。仅在您主动勾选「允许后台调用模型」且未开启安静模式（DND）时，后台周期任务才可能将最近对话片段、停顿未发送的草稿片段或 Note Pad 便签片段直连发往您配置的模型接口；开启安静模式会同时停止弹气泡和后台模型请求。
3. **数据清除**：您可随时在扩展内清空记录，或在 `chrome://extensions/` 卸载本扩展以彻底清除所有本地数据。
