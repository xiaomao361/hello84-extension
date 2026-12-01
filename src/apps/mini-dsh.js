import { getPrefs } from '../prefs.js'
import { sound } from '../sound.js'
import { getLang, t } from '../i18n.js'
import { getPageSelection, readPageContent } from '../adapters/dom-helpers.js'
import {
  DEFAULT_SIDECAR_CONFIG,
  LLM_PROVIDERS,
  fetchWithProxyFallback,
  requestChatCompletion,
  resolveProtocol,
} from '../llm-client.js'

export { DEFAULT_SIDECAR_CONFIG, LLM_PROVIDERS, fetchWithProxyFallback }

const CONFIG_KEY = 'minidsh.config.v1'
const HISTORY_KEY = 'minidsh.history.v1'
const MAX_HISTORY = 24

export const SIDECAR_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'write_note',
      description: 'Write a snippet or summary into the Note Pad app.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short note title' },
          content: { type: 'string', description: 'Note body text' },
        },
        required: ['content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_alarm',
      description: 'Start a countdown timer in the Alarm Clock app.',
      parameters: {
        type: 'object',
        properties: {
          minutes: { type: 'number', description: 'Countdown duration in minutes' },
          label: { type: 'string', description: 'Short label for the alarm' },
        },
        required: ['minutes'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fill_host_draft',
      description: 'Insert or replace text in the active webpage input box.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Text to place into the webpage input' },
          replace: { type: 'boolean', description: 'Whether to replace existing draft' },
        },
        required: ['text'],
      },
    },
  },
]

export async function runSidecarTurn({
  config,
  messages,
  toolHandlers = {},
  fetchImpl = globalThis.fetch,
  stream = false,
  onDelta,
  signal,
  lang = 'zh',
}) {
  if (!config?.apiKey?.trim()) {
    throw new Error(
      lang === 'en'
        ? 'Please set an API Key in Control Panel first (DeepSeek / OpenAI / Anthropic)'
        : '请先点齿轮「控制面板」填写 API Key（支持 DeepSeek / OpenAI / Anthropic）'
    )
  }

  const history = [
    {
      role: 'system',
      content: t(lang, 'miniDsh', 'systemPrompt'),
    },
    ...messages,
  ]

  const toolLogs = []
  let finalReply = ''

  for (let step = 0; step < 3; step++) {
    let result
    try {
      result = await requestChatCompletion({
        config,
        messages: history,
        tools: SIDECAR_TOOLS,
        temperature: 0.4,
        maxTokens: 1024,
        stream,
        onDelta,
        fetchImpl,
        signal,
      })
    } catch (err) {
      if (err?.name === 'AbortError') throw err
      if (String(err?.message || '').startsWith('HTTP ')) {
        throw new Error(lang === 'en' ? `API returned ${err.message}` : `接口返回 ${err.message}`)
      }
      throw new Error(
        lang === 'en'
          ? `Network/CORS request failed: ${err?.message || err}`
          : `网络/CORS 请求失败：${err?.message || err}`
      )
    }

    const msg = result?.msg
    if (!msg) {
      throw new Error(lang === 'en' ? 'Invalid model response format' : '模型返回格式异常（缺少回复内容）')
    }

    const calls = msg.tool_calls || []
    if (!calls.length) {
      finalReply = msg.content || ''
      break
    }

    history.push(msg)
    for (const call of calls) {
      const name = call.function?.name
      let args = {}
      try { args = JSON.parse(call.function?.arguments || '{}') } catch {}
      let toolRes = { ok: false, error: `Unknown tool: ${name}` }
      if (typeof toolHandlers[name] === 'function') {
        try {
          toolRes = await toolHandlers[name](args)
        } catch (err) {
          toolRes = { ok: false, error: String(err?.message || err) }
        }
      }
      toolLogs.push({ name, args, result: toolRes })
      history.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(toolRes),
      })
    }
  }

  return {
    reply: finalReply || (lang === 'en' ? '(Tools completed)' : '（工具已执行完毕）'),
    toolLogs,
  }
}

function expandSlashCommand(raw, { doc, win, bridge, lang }) {
  const trimmed = String(raw || '').trim()
  const en = lang === 'en'
  if (trimmed === '/tldr') {
    const page = readPageContent(doc, win, 3600)
    if (!page.text) return trimmed
    return en
      ? `Summarize this webpage in 3-5 relaxed bullet points:\n\nTitle: ${page.title}\n\n${page.text}`
      : `请用 3-5 条轻松清晰的要点总结这个网页：\n\n标题：${page.title}\n\n${page.text}`
  }
  if (trimmed === '/tr') {
    const src = getPageSelection(win) || bridge.getHostDraft().trim() || bridge.getLatestAssistantMessage().trim()
    if (!src) return trimmed
    return en
      ? `Translate naturally (EN<->ZH):\n\n${src.slice(0, 3000)}`
      : `请自然地翻译以下内容（中译英或英译中）：\n\n${src.slice(0, 3000)}`
  }
  if (trimmed === '/chill') {
    return en
      ? 'Give me a calm 2-sentence pep talk and a 30-second micro-break idea.'
      : '用两句轻松不焦虑的话陪我放松一下，顺便给个 30 秒小歇建议。'
  }
  if (trimmed.startsWith('/fix ')) {
    const body = trimmed.slice(5).trim()
    return en ? `Spot bugs and suggest a clean fix:\n\n${body}` : `帮我看看这段的问题并给个简洁修法：\n\n${body}`
  }
  if (trimmed.startsWith('/explain ')) {
    const body = trimmed.slice(9).trim()
    return en ? `Explain this simply and clearly:\n\n${body}` : `用通俗直白的话解释一下：\n\n${body}`
  }
  return trimmed
}

export function renderMiniDsh(doc, { win, bridge, noteStore, alarmStore, desktopApi, fetchImpl, notify }) {
  const prefs = getPrefs(win)
  const lang = getLang(win)
  const tr = (key, ...args) => t(lang, 'miniDsh', key, ...args)
  const en = lang === 'en'

  const savedConfig = { ...DEFAULT_SIDECAR_CONFIG, ...(prefs.get(CONFIG_KEY) || {}) }
  savedConfig.protocol = resolveProtocol(savedConfig)

  let busy = false
  let abortCtrl = null
  const storedHistory = prefs.get(HISTORY_KEY)
  const chatMessages = Array.isArray(storedHistory)
    ? storedHistory.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-MAX_HISTORY)
    : []

  function saveHistory() {
    prefs.set(HISTORY_KEY, chatMessages.slice(-MAX_HISTORY))
  }

  const root = doc.createElement('div')
  root.className = 'h84-minidsh'
  root.innerHTML = `
    <div class="h84-app-bar">
      <button type="button" class="h84-btn" data-quick="page">${en ? 'Read Page' : '读当前页'}</button>
      <button type="button" class="h84-btn" data-quick="selection">${en ? 'Selection' : '抓选区'}</button>
      <button type="button" class="h84-btn" data-quick="translate">${tr('translate')}</button>
      <button type="button" class="h84-btn" data-quick="polish">${en ? 'Polish' : '润色/挑刺'}</button>
      <button type="button" class="h84-btn" data-act="open-settings" title="${en ? 'Control Panel' : '打开控制面板设置'}">⚙</button>
    </div>
    <div class="h84-sidecar-log" data-log>
      <div class="h84-msg h84-msg-sys" data-ready-msg></div>
    </div>
    <div class="h84-terminal-bar">
      <input type="text" class="h84-input" data-sidecar-input placeholder="${en ? 'Chat freely… (/tldr /tr /chill)' : '随便聊聊…（支持 /tldr /tr /chill）'}">
      <button type="button" class="h84-btn" data-act="ask">${tr('ask')}</button>
      <button type="button" class="h84-btn" data-act="clear-log">${tr('clear')}</button>
    </div>
  `

  const logEl = root.querySelector('[data-log]')
  const readyMsgEl = root.querySelector('[data-ready-msg]')
  const chatInput = root.querySelector('[data-sidecar-input]')
  const askBtn = root.querySelector('[data-act="ask"]')

  function refreshReadyBanner() {
    const hasKey = Boolean(savedConfig.apiKey?.trim())
    const proto = resolveProtocol(savedConfig) === 'anthropic' ? 'Anthropic' : 'OpenAI'
    readyMsgEl.textContent = hasKey
      ? (en
        ? `READY · ${savedConfig.model || 'model'} (${proto}). Tip: /tldr reads this page, /chill takes a breather.`
        : `READY · ${savedConfig.model || 'model'} (${proto})。试试点「读当前页」或输入 /chill 放空一下。`)
      : (en
        ? 'No API key yet — click ⚙ (Control Panel) to connect DeepSeek, OpenAI, or Anthropic.'
        : '还没配 API Key — 点右上角 ⚙ 打开控制面板，支持 DeepSeek / OpenAI / Anthropic 双协议。')
  }
  refreshReadyBanner()

  function attachAssistantActions(item, getText) {
    const bar = doc.createElement('div')
    bar.className = 'h84-msg-acts'
    bar.innerHTML = `
      <button type="button" class="h84-btn-sm" data-mact="copy">${tr('copy')}</button>
      <button type="button" class="h84-btn-sm" data-mact="fill">${tr('fillMain')}</button>
      <button type="button" class="h84-btn-sm" data-mact="note">${tr('saveNote')}</button>
    `
    bar.addEventListener('click', async e => {
      const b = e.target.closest('[data-mact]')
      if (!b) return
      sound.click(win)
      const txt = getText().trim()
      if (!txt) return
      const act = b.dataset.mact
      if (act === 'copy') {
        try {
          await win.navigator.clipboard.writeText(txt)
          notify?.(tr('copied'))
        } catch {
          notify?.(tr('noClip'))
        }
      } else if (act === 'fill') {
        const ok = bridge.fillHostDraft(txt, { replace: false })
        notify?.(ok ? tr('filled') : tr('noInput'))
      } else if (act === 'note') {
        const idx = noteStore.appendNote('Chat', txt)
        notify?.(en ? `Saved to Note Pad P${idx + 1}` : `已存入便签第 ${idx + 1} 页`)
      }
    })
    item.append(bar)
  }

  function appendLog(kind, text) {
    const item = doc.createElement('div')
    item.className = `h84-msg h84-msg-${kind}`
    const body = doc.createElement('div')
    body.className = 'h84-msg-body'
    body.textContent = text
    item.append(body)
    if (kind === 'assistant') {
      attachAssistantActions(item, () => body.textContent || '')
    }
    logEl.append(item)
    logEl.scrollTop = logEl.scrollHeight
    return { item, body }
  }

  if (chatMessages.length) {
    for (const m of chatMessages) {
      appendLog(m.role === 'user' ? 'user' : 'assistant', m.role === 'user' ? `> ${m.content}` : m.content)
    }
  }

  const toolHandlers = {
    write_note({ title, content }) {
      const idx = noteStore.appendNote(title || 'Chat', content || '')
      notify?.(en ? `Wrote Note Pad P${idx + 1}` : `已写入便签第 ${idx + 1} 页`)
      return { ok: true, page: idx + 1 }
    },
    set_alarm({ minutes, label }) {
      alarmStore.start(minutes || 5, label || (en ? 'Timer' : '提醒'))
      notify?.(en ? `Started ${minutes}m timer` : `已设定 ${minutes} 分钟闹钟`)
      return { ok: true, minutes }
    },
    fill_host_draft({ text, replace }) {
      const ok = bridge.fillHostDraft(text || '', { replace: Boolean(replace) })
      notify?.(ok ? tr('filled') : tr('noInput'))
      return { ok }
    },
  }

  function setBusyState(next) {
    busy = next
    askBtn.textContent = busy ? tr('stop') : tr('ask')
    askBtn.dataset.act = busy ? 'stop' : 'ask'
  }

  async function askChat(rawPrompt, displayLabel = '') {
    const expanded = expandSlashCommand(rawPrompt, { doc, win, bridge, lang })
    const text = String(expanded || '').trim()
    if (!text || busy) return
    setBusyState(true)
    abortCtrl = typeof win.AbortController === 'function' ? new win.AbortController() : new AbortController()
    chatMessages.push({ role: 'user', content: text })
    saveHistory()
    appendLog('user', `> ${displayLabel || rawPrompt.trim()}`)
    const streamSlot = appendLog('assistant', 'THINKING…')
    let streamed = false

    try {
      const { reply, toolLogs } = await runSidecarTurn({
        config: savedConfig,
        messages: chatMessages.slice(-10),
        toolHandlers,
        fetchImpl: fetchImpl || win.fetch?.bind(win) || globalThis.fetch,
        stream: true,
        signal: abortCtrl.signal,
        lang,
        onDelta(_chunk, full) {
          streamed = true
          streamSlot.body.textContent = full
          logEl.scrollTop = logEl.scrollHeight
        },
      })
      for (const tl of toolLogs) {
        const toolNode = doc.createElement('div')
        toolNode.className = 'h84-msg h84-msg-tool'
        toolNode.textContent = `[TOOL:${tl.name}] ${JSON.stringify(tl.result)}`
        logEl.insertBefore(toolNode, streamSlot.item)
      }
      streamSlot.body.textContent = reply
      chatMessages.push({ role: 'assistant', content: reply })
      saveHistory()
      logEl.scrollTop = logEl.scrollHeight
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (!streamed) streamSlot.item.remove()
        else {
          const partial = streamSlot.body.textContent
          if (partial && partial !== 'THINKING…') {
            chatMessages.push({ role: 'assistant', content: partial })
            saveHistory()
          }
        }
        appendLog('sys', tr('aborted'))
      } else {
        streamSlot.item.remove()
        appendLog('error', String(err?.message || err))
      }
    } finally {
      abortCtrl = null
      setBusyState(false)
    }
  }

  const unsubPrefs = prefs.subscribe((key, val) => {
    if (key === CONFIG_KEY && val && typeof val === 'object') {
      Object.assign(savedConfig, DEFAULT_SIDECAR_CONFIG, val)
      savedConfig.protocol = resolveProtocol(savedConfig)
      refreshReadyBanner()
    }
  })

  root.addEventListener('click', e => {
    const quick = e.target.closest('[data-quick]')
    if (quick) {
      sound.click(win)
      const kind = quick.dataset.quick
      const selection = getPageSelection(win)
      const draft = bridge.getHostDraft().trim()
      const last = bridge.getLatestAssistantMessage().trim()

      if (kind === 'page') {
        const page = readPageContent(doc, win, 3600)
        if (!page.text) return notify?.(en ? 'No readable text on this page' : '当前页面没抓到可读正文')
        const prompt = en
          ? `Summarize this page concisely in 3-5 bullet points:\n\nTitle: ${page.title}\nURL: ${page.url}\n\n${page.text}`
          : `请用 3-5 条简洁要点总结这个网页：\n\n标题：${page.title}\n链接：${page.url}\n\n${page.text}`
        askChat(prompt, en ? `[Read Page] ${page.title || page.url}` : `[读当前页] ${page.title || page.url}`)
      } else if (kind === 'selection') {
        const src = selection || draft || last
        if (!src) return notify?.(en ? 'Select some text on the page first' : '先在网页里选中一段文字')
        chatInput.value = en ? `Explain this:\n${src.slice(0, 1200)}` : `解释一下这段：\n${src.slice(0, 1200)}`
        chatInput.focus()
      } else if (kind === 'translate') {
        const src = selection || draft || last
        if (!src) return notify?.(tr('noTrans'))
        askChat(
          en ? `Translate naturally (EN<->ZH):\n\n${src.slice(0, 3000)}` : `请自然翻译以下内容（中译英或英译中）：\n\n${src.slice(0, 3000)}`,
          en ? `[Translate] ${src.slice(0, 48)}…` : `[翻译] ${src.slice(0, 48)}…`
        )
      } else if (kind === 'polish') {
        if (draft) {
          askChat(
            en ? `Polish this draft prompt to be clearer:\n\n${draft}` : `请帮我润色这段输入框草稿，使其更清晰自然：\n\n${draft}`,
            en ? '[Polish Draft]' : '[润色草稿]'
          )
        } else if (last) {
          askChat(
            en ? `Review this reply for gaps or edge cases:\n\n${last.slice(0, 3000)}` : `请帮我挑一下这段回复的漏项或边界风险：\n\n${last.slice(0, 3000)}`,
            en ? '[Critique Reply]' : '[挑刺回复]'
          )
        } else {
          notify?.(tr('noDraft'))
        }
      }
      return
    }

    const act = e.target.closest('[data-act]')?.dataset.act
    if (!act) return
    sound.click(win)
    if (act === 'open-settings') {
      desktopApi?.openApp?.('settings')
    } else if (act === 'ask') {
      const val = chatInput.value.trim()
      if (!val) return
      chatInput.value = ''
      askChat(val)
    } else if (act === 'stop') {
      abortCtrl?.abort()
    } else if (act === 'clear-log') {
      abortCtrl?.abort()
      chatMessages.length = 0
      prefs.remove(HISTORY_KEY)
      logEl.replaceChildren(readyMsgEl)
      appendLog('sys', tr('cleared'))
    }
  })

  chatInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!busy) root.querySelector('[data-act="ask"]')?.click()
    }
  })

  function switchToSidecar(promptText = '', { autoSend = false, displayLabel = '' } = {}) {
    if (promptText) {
      if (autoSend && savedConfig.apiKey?.trim()) {
        askChat(promptText, displayLabel)
      } else {
        chatInput.value = promptText
        chatInput.focus()
      }
    }
  }

  return {
    element: root,
    switchToSidecar,
    destroy() {
      abortCtrl?.abort()
      unsubPrefs()
    },
  }
}
