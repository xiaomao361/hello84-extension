# Privacy Policy — Hello '84 Chrome Extension

**Last Updated:** December 1, 2026

Hello '84 ("the Extension") is a local-first Chrome Extension. We do **not** operate any backend server, analytics service, telemetry pipeline, or advertising network.

---

## 1. Data Stored Locally
All user preferences and workspace data are stored strictly inside your browser's local extension storage (`chrome.storage.local`) and never leave your device unless you explicitly send a prompt to an AI provider you configure:
- UI preferences (language, CRT display mode, sound/ambient settings, widget position, enabled/disabled site list)
- Note Pad pages, Alarm state, Terminal history, Chat history, and InnerLife thought pool
- Your optional AI API configuration (`baseUrl`, `apiKey`, `model`, `protocol`) — stored in `chrome.storage.local` and **never** written to website `localStorage`

## 2. Webpage Content & Third-Party AI Requests
- **Zero-Key Mode:** Without an API key, the Extension makes **no** outbound network requests. DOM inspection on supported AI pages (to display busy/idle status or export conversations via Floppy Disk) happens 100% locally in your browser.
- **API Key Mode (Optional):** When you explicitly enter an API key and trigger Chat, context-menu actions (Ask / Translate / Summarize), or InnerLife, the Extension sends the relevant prompt or selected webpage text **directly from your browser's extension background service worker to the AI endpoint you configured** (e.g., DeepSeek, OpenAI, Anthropic, Google Gemini, OpenRouter, or your custom URL).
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

**最后更新：** 2026 年 12 月 1 日

Hello '84（以下简称“本扩展”）是一款完全本地优先的 Chrome 扩展。开发者**不搭建任何后端服务器、不接入任何埋点分析、不收集或出售任何用户数据**。

1. **本地存储**：所有偏好设置、便签、聊天记录、InnerLife 思绪池及可选的 API Key 均仅保存在您本机浏览器的 `chrome.storage.local` 中，不会写入网页 `localStorage`，也不会上传给开发者。
2. **网页内容与第三方模型请求**：
   - 未配置 API Key 时，本扩展**不发起任何网络请求**，所有状态监听与本地导出均在浏览器内完成。
   - 配置 API Key 后，仅在您主动使用 Chat、右键划词/总结或开启 InnerLife 时，才会将对应文本由浏览器后台直连发往您**自行配置的模型接口**（如 DeepSeek、OpenAI、Anthropic 或自定义地址）。
3. **数据清除**：您可随时在扩展内清空记录，或在 `chrome://extensions/` 卸载本扩展以彻底清除所有本地数据。
