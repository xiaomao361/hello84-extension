<p align="center">
  <img src="./icon.png" alt="Hello '84 Icon" width="112" height="112">
</p>

<h1 align="center">Hello '84 Chrome Extension（你好 84 · 1984 复古桌面 AI 伴生助手）</h1>

<p align="center">
  <a href="./README.en.md">English README</a> · 中文文档 · <a href="./PRIVACY.md">隐私政策</a> · <a href="./docs/CHROME_WEB_STORE.md">商店上架指南</a>
</p>

<p align="center">
  在 <strong>ChatGPT / Claude / DeepSeek / Gemini</strong> 及任意网页角落养一台活着的 1984 复古像素小电脑。<br>
  <strong>Shadow DOM 样式严格隔离</strong> · <strong>Manifest V3</strong> · <strong>中 / 英双语</strong> · <strong>OpenAI + Anthropic 双协议</strong> · <strong>跨站共享持久化</strong>
</p>

---

## 核心能力

1. **可插拔 Site Adapter 架构**
   - 自动识别当前 AI 网页，通过 `MutationObserver` 实时映射 **思考 / 生成 / 报错 / 空闲** 状态到迷你小电脑，后台标签页生成完成自动给扩展图标打 `✓` 徽标提醒：
     - **DeepSeek Web** (`chat.deepseek.com`)
     - **ChatGPT** (`chatgpt.com` / `chat.openai.com`)
     - **Claude** (`claude.ai`)
     - **Gemini** (`gemini.google.com`)
     - **通用兜底适配器**（支持 Open WebUI、LobeChat、LibreChat 及任意网页正文读取与剪藏）
2. **双协议 + 多厂商模型的 Chat 与 InnerLife**
   - 原生支持 **OpenAI 协议**（`/chat/completions` + SSE）与 **Anthropic Messages 协议**（`/v1/messages` + `x-api-key` + SSE + `tool_use`）。
   - 内置 **DeepSeek / OpenAI / Anthropic (Claude) / Google Gemini / OpenRouter / 自定义端点** 预设。
   - **Chat** 支持一键读当前页、抓选区、翻译、润色挑刺与 `/tldr`、`/tr`、`/chill`、`/fix`、`/explain` 快捷指令。
   - **InnerLife（内心剧场）** 默认采用轻松不催促的 **松弛搭档（chill）** 性格，可跟随 Chat 配置或单独指定模型与协议。
3. **松弛与复古伴生体验**
   - **齿轮图标 `Control Panel`（控制面板）**：统一管理语言、CRT 三色屏、复古按键音、开机动画、模型与协议、InnerLife 策略。
   - **纯 Web Audio 松弛背景音**：零外链音频，内置 **细雨 Rain / 磁带底噪 Tape / 深夜 CRT 轻嗡**。
   - **Alarm「深呼吸 60s」** 与 **待机小电脑新日常**：冒热气咖啡杯（`COFFEE`）、深夜打盹（`ZZZ…`）、右键「摸摸头 · 放空一下」。
4. **Chrome 原生能力与跨站漫游**
   - **右键划词直达**：任意网页选中文字右键 → `Hello '84` → 问 Chat / 翻译 / 存便签 / 总结当前页。
   - **Background Service Worker 跨域直连**：通过 MV3 `chrome.runtime.connect` Port 流式直连上游 API，彻底免 CORS 代理。
   - **跨站点无缝漫游**：通过 `chrome.storage.local` 同步 Note Pad、Chat 配置、InnerLife、CRT 偏好与语言，API Key 不写入网站 `localStorage`。
5. **9 款内置 1-bit 复古小应用**
   - `Chat` / `InnerLife` / `Control Panel` / `Note Pad` / `Floppy`（对话与任意网页 2x Retina 复古长图 + 脱敏 Markdown 剪藏） / `Alarm`（番茄钟 + 深呼吸 60s） / `Terminal` / `PixelPaint` / `Minesweeper`

---

## 构建、打包与测试

```bash
npm install
npm run build:ext   # 构建 Chrome MV3 解压目录 dist/extension/
npm run zip:ext     # 生成可直接上传 Chrome Web Store 的 dist/hello84-extension-v0.3.0.zip
npm run preview     # 生成离线交互沙盒 dist/preview.html
npm test            # 运行全部构建与 30 项单元测试
```

---

## 本地加载测试

1. 执行 `npm run build:ext`，产物位于 `dist/extension/`。
2. 打开 `chrome://extensions/`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择 `dist/extension`。
4. 打开 `chatgpt.com`、`claude.ai`、`chat.deepseek.com` 或 `gemini.google.com`，右下角自动挂载小电脑（`Alt+8` 展开/收起，`Esc` 逐层关闭）；其他网站点击工具栏图标选 **在此站点注入 Hello '84** 或开启 **全网自动常驻** 即可。

## 许可证

[MIT](./LICENSE)
