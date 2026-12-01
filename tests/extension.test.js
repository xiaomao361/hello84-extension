import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

import { resolveAdapter, createAdapterObserver } from '../src/adapters/index.js'
import { createHostBridge } from '../src/host-bridge.js'
import { createNotePadStore } from '../src/apps/notepad.js'
import { runSidecarTurn } from '../src/apps/mini-dsh.js'
import { createInnerLifeEngine } from '../src/innerlife.js'
import { createTerminalEngine } from '../src/apps/terminal.js'
import { mountHello84 } from '../src/desktop.js'
import {
  buildEndpoint,
  requestChatCompletion,
  resolveProtocol,
  toAnthropicPayload,
} from '../src/llm-client.js'
import { setLang } from '../src/i18n.js'
import { createChromeStorageBackend } from '../src/ext/storage-bridge.js'
import { createExtensionFetch } from '../src/ext/fetch-bridge.js'
import { createBackgroundHandler } from '../src/ext/bg-handler.js'
import { shouldEnableOnUrl } from '../src/ext/settings.js'

function createMockChromeStorage() {
  const data = new Map()
  const listeners = new Set()

  const storageArea = {
    async get(keys) {
      if (keys === null || keys === undefined) {
        return Object.fromEntries(data.entries())
      }
      if (typeof keys === 'string') {
        return data.has(keys) ? { [keys]: data.get(keys) } : {}
      }
      const out = {}
      for (const k of keys) {
        if (data.has(k)) out[k] = data.get(k)
      }
      return out
    },
    async set(items) {
      const changes = {}
      for (const [k, v] of Object.entries(items)) {
        const oldValue = data.get(k)
        data.set(k, v)
        changes[k] = { oldValue, newValue: v }
      }
      for (const fn of listeners) fn(changes, 'local')
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      const changes = {}
      for (const k of list) {
        const oldValue = data.get(k)
        data.delete(k)
        changes[k] = { oldValue, newValue: undefined }
      }
      for (const fn of listeners) fn(changes, 'local')
    },
  }

  const onChanged = {
    addListener(fn) { listeners.add(fn) },
    removeListener(fn) { listeners.delete(fn) },
  }

  return { data, storageArea, onChanged }
}

function createMockPortPair(handler, senderId = 'ext-test-id') {
  const clientListeners = new Set()
  const clientDisconnect = new Set()
  const serverListeners = new Set()
  const serverDisconnect = new Set()

  const serverPort = {
    name: 'hello84:fetch',
    sender: { id: senderId },
    postMessage(msg) {
      for (const fn of clientListeners) fn(msg)
    },
    disconnect() {
      for (const fn of clientDisconnect) fn()
    },
    onMessage: { addListener: fn => serverListeners.add(fn) },
    onDisconnect: { addListener: fn => serverDisconnect.add(fn) },
  }

  const clientPort = {
    name: 'hello84:fetch',
    postMessage(msg) {
      queueMicrotask(() => {
        for (const fn of serverListeners) fn(msg)
      })
    },
    disconnect() {
      for (const fn of serverDisconnect) fn()
    },
    onMessage: { addListener: fn => clientListeners.add(fn) },
    onDisconnect: { addListener: fn => clientDisconnect.add(fn) },
  }

  handler.handlePort(serverPort)
  return clientPort
}

test('resolveAdapter selects DeepSeek, ChatGPT, Claude, Gemini, and Generic fallback', () => {
  assert.equal(resolveAdapter('https://chat.deepseek.com/a/chat/s/123').id, 'deepseek')
  assert.equal(resolveAdapter('https://chatgpt.com/c/abc').id, 'chatgpt')
  assert.equal(resolveAdapter('https://chat.openai.com/').id, 'chatgpt')
  assert.equal(resolveAdapter('https://claude.ai/chat/xyz').id, 'claude')
  assert.equal(resolveAdapter('https://gemini.google.com/app/999').id, 'gemini')
  assert.equal(resolveAdapter('http://localhost:3000/').id, 'generic')
})

test('DeepSeek Web adapter extracts status, clean messages, draft, and submit', () => {
  const dom = new JSDOM(`<!doctype html><html><title>代码优化 - DeepSeek</title><body>
    <aside><a href="/a/chat/s/ds-42" aria-current="page">代码优化</a></aside>
    <main>
      <div class="ds-message">帮我优化 SQL</div>
      <div class="ds-message">
        <div class="ds-think-content">内部推理过程</div>
        <div class="ds-markdown">建议加复合索引。<button>复制</button></div>
      </div>
      <form>
        <textarea id="chat-input"></textarea>
        <button data-testid="send-button" type="submit">发送</button>
      </form>
      <button data-testid="stop-button">停止生成</button>
    </main>
  </body></html>`, { url: 'https://chat.deepseek.com/a/chat/s/ds-42' })
  const win = dom.window
  const doc = win.document
  const adapter = resolveAdapter(win.location)

  assert.equal(adapter.getStatus(doc, win), 'working')
  doc.querySelector('[data-testid="stop-button"]').remove()
  assert.equal(adapter.getStatus(doc, win), 'idle')

  const info = adapter.getSessionInfo(doc, win)
  assert.equal(info.sessionId, 'ds-42')
  assert.equal(info.sessionTitle, '代码优化')

  const msgs = adapter.getMessages(doc, win)
  assert.equal(msgs.length, 2)
  assert.equal(msgs[0].role, 'user')
  assert.equal(msgs[1].role, 'assistant')
  assert.equal(msgs[1].text, '建议加复合索引。')

  let sentCount = 0
  doc.querySelector('[data-testid="send-button"]').addEventListener('click', e => { e.preventDefault(); sentCount++ })
  assert.equal(adapter.sendMessage(doc, win, '再补个 EXPLAIN 分析'), true)
  assert.equal(adapter.getDraft(doc, win), '再补个 EXPLAIN 分析')
  assert.equal(sentCount, 1)
})

test('ChatGPT adapter prefers visible ProseMirror over hidden textarea and reads turns', () => {
  const dom = new JSDOM(`<!doctype html><html><title>Deploy Check | ChatGPT</title><body>
    <nav><a href="/c/gpt-1" aria-current="page">Deploy Check</a><a href="/c/gpt-2">Older Thread</a></nav>
    <main>
      <div data-message-author-role="user">Check Dockerfile</div>
      <div data-message-author-role="assistant" class="result-streaming">
        <div class="markdown">Use multi-stage builds.<button>Copy</button></div>
      </div>
      <form>
        <textarea name="prompt-textarea" style="display:none">stale</textarea>
        <div id="prompt-textarea" class="ProseMirror" contenteditable="true"><p></p></div>
        <button data-testid="send-button" type="button">Send</button>
      </form>
    </main>
  </body></html>`, { url: 'https://chatgpt.com/c/gpt-1' })
  const win = dom.window
  const doc = win.document
  const adapter = resolveAdapter(win.location)

  assert.equal(adapter.getStatus(doc, win), 'working')
  doc.querySelector('.result-streaming').classList.remove('result-streaming')
  assert.equal(adapter.getStatus(doc, win), 'idle')

  assert.equal(adapter.fillDraft(doc, win, 'Line one'), true)
  assert.equal(adapter.getDraft(doc, win).trim(), 'Line one')
  assert.equal(doc.querySelector('textarea[name="prompt-textarea"]').value, 'stale')

  const msgs = adapter.getMessages(doc, win)
  assert.deepEqual(msgs, [
    { role: 'user', text: 'Check Dockerfile' },
    { role: 'assistant', text: 'Use multi-stage builds.' },
  ])

  const sessions = adapter.getSessions(doc, win)
  assert.equal(sessions.length, 2)
  let clickedSecond = false
  doc.querySelector('a[href="/c/gpt-2"]').addEventListener('click', e => { e.preventDefault(); clickedSecond = true })
  assert.equal(adapter.openSession(doc, win, 'gpt-2'), true)
  assert.equal(clickedSecond, true)
})

test('Claude and Gemini adapters parse messages, streaming states, and composers', () => {
  const claudeDom = new JSDOM(`<!doctype html><html><title>Arch - Claude</title><body>
    <header><button data-testid="chat-title-button">Arch Review</button></header>
    <main>
      <div data-testid="user-message">Review auth</div>
      <div data-is-streaming="true"><div data-testid="thinking" data-is-streaming="true">Thinking...</div></div>
      <div class="ProseMirror" contenteditable="true" data-testid="chat-input"></div>
    </main>
  </body></html>`, { url: 'https://claude.ai/chat/c-99' })
  const cWin = claudeDom.window
  const cAdapter = resolveAdapter(cWin.location)
  assert.equal(cAdapter.getStatus(cWin.document, cWin), 'thinking')
  cWin.document.querySelector('[data-testid="thinking"]').remove()
  assert.equal(cAdapter.getStatus(cWin.document, cWin), 'working')
  assert.equal(cAdapter.getSessionInfo(cWin.document, cWin).sessionId, 'c-99')
  assert.equal(cAdapter.fillDraft(cWin.document, cWin, 'Looks solid'), true)
  assert.equal(cAdapter.getDraft(cWin.document, cWin).trim(), 'Looks solid')

  const geminiDom = new JSDOM(`<!doctype html><html><title>Gemini</title><body>
    <main>
      <user-query><div class="query-text">Explain MV3</div></user-query>
      <model-response><message-content>Service workers replace background pages.</message-content></model-response>
      <rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>
      <button class="send-button stop" aria-label="Stop response"></button>
    </main>
  </body></html>`, { url: 'https://gemini.google.com/app/g-7' })
  const gWin = geminiDom.window
  const gAdapter = resolveAdapter(gWin.location)
  assert.equal(gAdapter.getStatus(gWin.document, gWin), 'working')
  assert.deepEqual(gAdapter.getMessages(gWin.document, gWin), [
    { role: 'user', text: 'Explain MV3' },
    { role: 'assistant', text: 'Service workers replace background pages.' },
  ])
  assert.equal(gAdapter.fillDraft(gWin.document, gWin, 'Add examples'), true)
  assert.equal(gAdapter.getDraft(gWin.document, gWin).trim(), 'Add examples')
})

test('Generic fallback adapter supports Open WebUI / LobeChat DOM and Enter submission', () => {
  const dom = new JSDOM(`<!doctype html><html><title>Open WebUI</title><body>
    <main>
      <div id="messages-container">
        <div id="message-1" class="user-message">Ping local model</div>
        <div id="message-2" class="assistant-message">Pong from Ollama.</div>
      </div>
      <textarea id="chat-input" placeholder="Send a message"></textarea>
    </main>
  </body></html>`, { url: 'http://localhost:3000/' })
  const win = dom.window
  const doc = win.document
  const adapter = resolveAdapter(win.location)

  assert.equal(adapter.id, 'generic')
  assert.equal(adapter.getMessages(doc, win).length, 2)
  let enterFired = false
  doc.querySelector('#chat-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') enterFired = true
  })
  assert.equal(adapter.sendMessage(doc, win, 'Next prompt'), true)
  assert.equal(enterFired, true)
})

test('createAdapterObserver updates HostBridge on DOM mutations while ignoring Hello 84 shadow host', async () => {
  const dom = new JSDOM(`<!doctype html><html><title>Chat - DeepSeek</title><body>
    <main>
      <div class="ds-message">Hi</div>
      <div id="dsh-hello84-host"></div>
    </main>
  </body></html>`, { url: 'https://chat.deepseek.com/a/chat/s/obs-1' })
  const win = dom.window
  const doc = win.document
  const adapter = resolveAdapter(win.location)
  const bridge = createHostBridge(win, { adapter })
  const transitions = []
  bridge.onTransition((prev, next) => transitions.push([prev, next]))

  const observer = createAdapterObserver(win, bridge, adapter, { debounceMs: 10, heartbeatMs: 0 })
  assert.equal(bridge.getSnapshot().status, 'idle')

  // Mutation inside Hello '84 host should be ignored
  const fakeChild = doc.createElement('div')
  doc.getElementById('dsh-hello84-host').append(fakeChild)
  await new Promise(r => setTimeout(r, 30))
  assert.equal(transitions.length, 0)

  // Real stop button appears -> working, then removed -> idle
  const stopBtn = doc.createElement('button')
  stopBtn.setAttribute('data-testid', 'stop-button')
  doc.querySelector('main').append(stopBtn)
  await new Promise(r => setTimeout(r, 40))
  assert.equal(bridge.getSnapshot().status, 'working')

  stopBtn.remove()
  await new Promise(r => setTimeout(r, 40))
  assert.equal(bridge.getSnapshot().status, 'idle')
  assert.deepEqual(transitions, [['idle', 'working'], ['working', 'idle']])

  observer.destroy()
})

test('Dual-protocol LLM client supports Anthropic Messages API, SSE streaming, tool use, and InnerLife', async () => {
  assert.equal(resolveProtocol({ provider: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-5' }), 'anthropic')
  assert.equal(resolveProtocol({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-4' }), 'openai')
  assert.equal(buildEndpoint({ baseUrl: 'https://api.anthropic.com' }, 'anthropic'), 'https://api.anthropic.com/v1/messages')
  assert.equal(buildEndpoint({ baseUrl: 'https://api.openai.com/v1' }, 'openai'), 'https://api.openai.com/v1/chat/completions')

  const anthropicPayload = toAnthropicPayload({
    model: 'claude-sonnet-4-5',
    messages: [
      { role: 'system', content: 'Be terse.' },
      { role: 'user', content: 'Save a note' },
    ],
    tools: [{ type: 'function', function: { name: 'write_note', description: 'Write', parameters: { type: 'object' } } }],
  })
  assert.equal(anthropicPayload.system, 'Be terse.')
  assert.equal(anthropicPayload.tools[0].input_schema.type, 'object')

  // Test Anthropic SSE streaming + tool_use round-trip in runSidecarTurn
  let step = 0
  let capturedHeaders = null
  const encoder = new TextEncoder()
  const sseStream = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(encoder.encode('event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n'))
      ctrl.enqueue(encoder.encode('event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Claude "}}\n\n'))
      ctrl.enqueue(encoder.encode('event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ready!"}}\n\n'))
      ctrl.enqueue(encoder.encode('event: message_stop\ndata: {"type":"message_stop"}\n\n'))
      ctrl.close()
    },
  })

  const fakeFetch = async (url, init) => {
    step++
    capturedHeaders = init.headers
    assert.equal(url, 'https://api.anthropic.com/v1/messages')
    assert.equal(init.headers['x-api-key'], 'sk-ant-test')
    assert.equal(init.headers['anthropic-version'], '2023-06-01')
    if (step === 1) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        async json() {
          return {
            content: [{ type: 'tool_use', id: 'toolu_1', name: 'write_note', input: { title: 'Anth', content: 'From Claude' } }],
          }
        },
      }
    }
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: sseStream,
    }
  }

  let noted = null
  const streamedChunks = []
  const sidecarRes = await runSidecarTurn({
    config: { provider: 'anthropic', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', apiKey: 'sk-ant-test', model: 'claude-sonnet-4-5' },
    messages: [{ role: 'user', content: 'Note it' }],
    toolHandlers: {
      write_note: args => { noted = args; return { ok: true, page: 1 } },
    },
    stream: true,
    onDelta: chunk => streamedChunks.push(chunk),
    fetchImpl: fakeFetch,
  })
  assert.deepEqual(noted, { title: 'Anth', content: 'From Claude' })
  assert.deepEqual(streamedChunks, ['Claude ', 'ready!'])
  assert.equal(sidecarRes.reply, 'Claude ready!')
  assert.equal(capturedHeaders['x-api-key'], 'sk-ant-test')

  // Test InnerLife with its own Anthropic modelConfig & OpenAI fallback
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://chatgpt.com/' })
  const win = dom.window
  const bridge = createHostBridge(win, { initialState: { status: 'idle', sessionTitle: 'Anthropic IL' } })
  const ilFetch = async (url, init) => {
    assert.equal(url, 'https://api.anthropic.com/v1/messages')
    const body = JSON.parse(init.body)
    assert.ok(body.system)
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      async json() {
        return { content: [{ type: 'text', text: 'Consider testing retry backoff under 429.' }] }
      },
    }
  }
  setLang(win, 'en')
  const il = createInnerLifeEngine(win, bridge, { fetchImpl: ilFetch })
  il.setModelConfig({
    followSidecar: false,
    provider: 'anthropic',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKey: 'sk-ant-il',
    model: 'claude-haiku-4-5',
  })
  il.pushInbox('afterthought', 'Finished rate limiter logic')
  const r = await il.tick({ manual: true })
  assert.equal(r.outcome, 'shared')
  assert.equal(r.candidate.generationSource, 'model')
  assert.match(r.candidate.text, /429/)
  il.destroy()
})

test('Bilingual zh/en switching updates Desktop, Apps, and Terminal cleanly', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://claude.ai/' })
  const win = dom.window
  const bridge = createHostBridge(win)
  const widget = mountHello84(win, bridge, '.h84-stage{}')
  widget.setExpanded(true)
  widget.openApp('notepad')
  assert.match(widget.shadow.querySelector('[data-act="inject"]').textContent, /Fill Host Input/)

  widget.applyLang('zh')
  assert.equal(widget.getLang(), 'zh')
  assert.match(widget.shadow.querySelector('[data-act="inject"]').textContent, /注入/)

  const noteStore = createNotePadStore(win)
  const term = createTerminalEngine({
    win,
    bridge,
    noteStore,
    alarmStore: { start() {}, reset() {} },
    desktopApi: { applyLang: l => widget.applyLang(l) },
  })
  const res = await term.execute('lang en')
  assert.match(res.output, /English/)
  assert.equal(widget.getLang(), 'en')

  widget.destroy()
})

test('Cross-site chrome.storage.local bridge syncs Note Pad, CRT mode, and API config across origins without localStorage leaks', async () => {
  const { storageArea, onChanged } = createMockChromeStorage()
  const domA = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://chatgpt.com/' })
  const domB = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://claude.ai/' })

  const bridgeA = createChromeStorageBackend(domA.window, storageArea, onChanged)
  const bridgeB = createChromeStorageBackend(domB.window, storageArea, onChanged)
  await Promise.all([bridgeA.ready, bridgeB.ready])

  const notesA = createNotePadStore(domA.window)
  const notesB = createNotePadStore(domB.window)

  notesA.setPageText('Shared prompt across ChatGPT & Claude')
  bridgeA.prefs.set('screenMode', 'amber')
  bridgeA.prefs.set('minidsh.config.v1', {
    provider: 'openai',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'sk-cross-site-secret',
    model: 'gpt-4o-mini',
  })

  await new Promise(r => setTimeout(r, 20))

  // Tab B automatically reflects Tab A's writes
  assert.equal(notesB.getSnapshot().pages[0], 'Shared prompt across ChatGPT & Claude')
  assert.equal(bridgeB.prefs.get('screenMode'), 'amber')
  assert.equal(bridgeB.prefs.get('minidsh.config.v1').apiKey, 'sk-cross-site-secret')

  // API key never leaks into website window.localStorage
  assert.equal(domA.window.localStorage.getItem('dsh-hello84.minidsh.config.v1'), null)
  assert.equal(domB.window.localStorage.getItem('dsh-hello84.minidsh.config.v1'), null)

  bridgeA.destroy()
  bridgeB.destroy()
})

test('Background fetch proxy streams SSE via Port, honors AbortController, checks permissions, and enforces site policy', async () => {
  // 1. Site enablement policy
  assert.equal(shouldEnableOnUrl('chrome://extensions', { globalEnabled: true }).supported, false)
  assert.equal(shouldEnableOnUrl('https://chatgpt.com/c/1', { globalEnabled: true }).enabled, true)
  assert.equal(shouldEnableOnUrl('https://chatgpt.com/c/1', { globalEnabled: false }).enabled, false)
  assert.equal(shouldEnableOnUrl('https://chatgpt.com/c/1', { globalEnabled: true, disabledOrigins: ['https://chatgpt.com'] }).enabled, false)
  assert.equal(shouldEnableOnUrl('http://localhost:3000/', { globalEnabled: true }).enabled, false)
  assert.equal(shouldEnableOnUrl('http://localhost:3000/', { globalEnabled: true, enabledOrigins: ['http://localhost:3000'] }).enabled, true)

  // 2. Port SSE streaming & abort & permission error
  const encoder = new TextEncoder()
  let permGranted = true
  const handler = createBackgroundHandler({
    runtimeId: 'ext-test-id',
    permissionsApi: {
      async contains() { return permGranted },
    },
    async fetchImpl(url, init) {
      if (url.includes('blocked-perm')) {
        throw new TypeError('Failed to fetch')
      }
      if (url.includes('slow')) {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const err = new Error('Aborted')
            err.name = 'AbortError'
            reject(err)
          })
        })
      }
      const stream = new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hi "}}]}\n\n'))
          ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"MV3"}}]}\n\n'))
          ctrl.enqueue(encoder.encode('data: [DONE]\n\n'))
          ctrl.close()
        },
      })
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: stream,
      }
    },
  })

  const mockRuntime = {
    connect() { return createMockPortPair(handler, 'ext-test-id') },
  }
  const extFetch = createExtensionFetch(mockRuntime)

  const { msg } = await requestChatCompletion({
    config: { provider: 'openai', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-ok', model: 'gpt-4o-mini' },
    messages: [{ role: 'user', content: 'hi' }],
    stream: true,
    fetchImpl: extFetch,
  })
  assert.equal(msg.content, 'Hi MV3')

  // Abort test
  const ac = new AbortController()
  const slowPromise = extFetch('https://api.openai.com/v1/chat/completions/slow', { method: 'POST', signal: ac.signal })
  setTimeout(() => ac.abort(), 15)
  await assert.rejects(slowPromise, err => err.name === 'AbortError')

  // Missing host permission error surfacing
  permGranted = false
  await assert.rejects(
    extFetch('https://custom.example.com/blocked-perm/v1/chat/completions', { method: 'POST' }),
    err => err.name === 'PermissionError'
  )

  // File URL rejection
  await assert.rejects(extFetch('file:///etc/passwd', { method: 'GET' }), TypeError)

  // 3. handleTabUpdated auto-injects custom enabled sites only
  const { storageArea } = createMockChromeStorage()
  await storageArea.set({
    'dsh-hello84.ext.settings.v1': {
      globalEnabled: true,
      disabledOrigins: [],
      enabledOrigins: ['http://localhost:3000'],
    },
  })
  const injected = []
  permGranted = true
  const tabHandler = createBackgroundHandler({
    storageArea,
    permissionsApi: { async contains() { return permGranted } },
    scriptingApi: { async executeScript(arg) { injected.push(arg) } },
  })
  assert.equal(await tabHandler.handleTabUpdated(10, { status: 'complete' }, { url: 'https://chatgpt.com/' }), false)
  assert.equal(await tabHandler.handleTabUpdated(11, { status: 'complete' }, { url: 'http://localhost:3000/chat' }), true)
  assert.equal(injected[0].target.tabId, 11)
})

test('InnerLife also supports OpenAI modelConfig independently from Sidecar', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://claude.ai/' })
  const win = dom.window
  const bridge = createHostBridge(win, { initialState: { status: 'idle', sessionTitle: 'OpenAI IL' } })
  const seen = []
  const ilFetch = async (url, init) => {
    seen.push({ url, auth: init.headers.Authorization, body: JSON.parse(init.body) })
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      async json() {
        return { choices: [{ message: { content: 'Check error status mapping before merging.' } }] }
      },
    }
  }
  const il = createInnerLifeEngine(win, bridge, { fetchImpl: ilFetch })
  il.setModelConfig({
    followSidecar: false,
    provider: 'openai',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'sk-openai-il',
    model: 'gpt-4o-mini',
  })
  il.pushInbox('afterthought', 'Refactored error mapping')
  const res = await il.tick({ manual: true })
  assert.equal(res.outcome, 'shared')
  assert.equal(seen[0].url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(seen[0].auth, 'Bearer sk-openai-il')
  assert.equal(seen[0].body.model, 'gpt-4o-mini')
  il.destroy()
})

test('dist/extension build artifacts and MV3 manifest are complete and valid', async () => {
  const manifestRaw = await readFile(new URL('../dist/extension/manifest.json', import.meta.url), 'utf8')
  const manifest = JSON.parse(manifestRaw)
  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.default_locale, 'en')
  assert.ok(manifest.permissions.includes('storage'))
  assert.ok(manifest.permissions.includes('activeTab'))
  assert.ok(manifest.permissions.includes('scripting'))
  assert.equal(manifest.background.service_worker, 'background.js')
  assert.ok(manifest.content_scripts[0].matches.includes('https://chat.deepseek.com/*'))
  assert.ok(manifest.content_scripts[0].matches.includes('https://chatgpt.com/*'))
  assert.ok(manifest.content_scripts[0].matches.includes('https://claude.ai/*'))
  assert.ok(manifest.content_scripts[0].matches.includes('https://gemini.google.com/*'))

  const [contentJs, bgJs, popupJs, zhMsg, enMsg] = await Promise.all([
    readFile(new URL('../dist/extension/content.js', import.meta.url), 'utf8'),
    readFile(new URL('../dist/extension/background.js', import.meta.url), 'utf8'),
    readFile(new URL('../dist/extension/popup.js', import.meta.url), 'utf8'),
    readFile(new URL('../dist/extension/_locales/zh_CN/messages.json', import.meta.url), 'utf8'),
    readFile(new URL('../dist/extension/_locales/en/messages.json', import.meta.url), 'utf8'),
  ])
  assert.ok(contentJs.length > 50000)
  assert.ok(bgJs.includes('hello84:fetch'))
  assert.ok(popupJs.length > 10000)
  const zhLocale = JSON.parse(zhMsg)
  const enLocale = JSON.parse(enMsg)
  assert.ok(zhLocale.extName.message.length <= 45)
  assert.ok(enLocale.extName.message.length <= 45)
  assert.ok(zhLocale.extDesc.message.length <= 132)
  assert.ok(enLocale.extDesc.message.length <= 132)
})

test('Control Panel settings app, Chat page reading, chill persona, allSites policy, contextMenus, and background badge work cleanly', async () => {
  const dom = new JSDOM(`<!doctype html><html><title>Retro Computing Blog</title><body>
    <article><h1>1984 Macintosh</h1><p>Calm, unhurried computing with crisp 1-bit pixels.</p></article>
  </body></html>`, { url: 'https://blog.example.com/mac1984' })
  const win = dom.window
  const bridge = createHostBridge(win)
  const widget = mountHello84(win, bridge, '.h84-stage{}')
  widget.setExpanded(true)

  // Open Control Panel (gear settings app) and switch language + CRT mode
  widget.openApp('settings')
  const settingsWin = widget.shadow.querySelector('[data-app="settings"]')
  assert.ok(settingsWin)
  settingsWin.querySelector('[data-set-mode="amber"]').click()
  assert.equal(widget.getScreenMode(), 'amber')
  settingsWin.querySelector('[data-set-lang="zh"]').click()
  assert.equal(widget.getLang(), 'zh')

  // Default InnerLife persona is chill & empty manual tick does not pollute pending shares
  assert.equal(widget.innerLife.getSnapshot().persona, 'chill')
  const emptyTick = await widget.innerLife.tick({ manual: true })
  assert.equal(emptyTick.outcome, 'no_material')
  assert.equal(widget.innerLife.getSnapshot().pending.length, 0)

  // allSites policy
  assert.equal(shouldEnableOnUrl('https://www.baidu.com/', { globalEnabled: true, allSites: true }).enabled, true)
  assert.equal(shouldEnableOnUrl('https://www.baidu.com/', { globalEnabled: true, allSites: true, disabledOrigins: ['https://www.baidu.com'] }).enabled, false)
  assert.equal(shouldEnableOnUrl('chrome://settings', { globalEnabled: true, allSites: true }).supported, false)

  // Background task-done badge + context menu click injection
  const badges = []
  const sentMsgs = []
  const injected = []
  const bg = createBackgroundHandler({
    actionApi: {
      async setBadgeText(arg) { badges.push(arg) },
      async setBadgeBackgroundColor() {},
    },
    tabsApi: {
      async sendMessage(tabId, msg) {
        if (!injected.length) throw new Error('Receiving end does not exist')
        sentMsgs.push({ tabId, msg })
      },
    },
    scriptingApi: {
      async executeScript(arg) { injected.push(arg) },
    },
  })

  await bg.handleMessage({ type: 'hello84:task-done' }, { tab: { id: 7 } })
  assert.deepEqual(badges.at(-1), { text: '✓', tabId: 7 })
  await bg.handleMessage({ type: 'hello84:task-clear' }, { tab: { id: 7 } })
  assert.deepEqual(badges.at(-1), { text: '', tabId: 7 })

  const handled = await bg.handleContextMenuClick({ menuItemId: 'hello84:translate-selection', selectionText: 'hello world' }, { id: 9 })
  assert.equal(handled, true)
  assert.equal(injected[0].target.tabId, 9)
  assert.equal(sentMsgs[0].msg.action, 'hello84:translate-selection')

  // One-click permission grant injection even after Popup closes
  const { storageArea: permStorage } = createMockChromeStorage()
  const permInjected = []
  const permBg = createBackgroundHandler({
    storageArea: permStorage,
    scriptingApi: { async executeScript(arg) { permInjected.push(arg) } },
    tabsApi: { async sendMessage() {} },
  })
  await permBg.handleMessage({ type: 'hello84:prepare-perm', tabId: 42, origin: 'https://www.baidu.com', allSites: false })
  const permHandled = await permBg.handlePermissionsAdded({ origins: ['https://www.baidu.com/*'] })
  assert.equal(permHandled, true)
  assert.equal(permInjected[0].target.tabId, 42)
  const savedSettings = (await permStorage.get('dsh-hello84.ext.settings.v1'))['dsh-hello84.ext.settings.v1']
  assert.ok(savedSettings.enabledOrigins.includes('https://www.baidu.com'))

  widget.destroy()
})
