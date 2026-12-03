import { createHostBridge } from '../host-bridge.js'
import { mountHello84 } from '../desktop.js'
import { resolveAdapter, createAdapterObserver } from '../adapters/index.js'
import { readPageContent } from '../adapters/dom-helpers.js'
import { getLang } from '../i18n.js'
import { EXT_SETTINGS_KEY, shouldEnableOnUrl } from './settings.js'
import { initChromePrefs } from './storage-bridge.js'
import { createExtensionFetch } from './fetch-bridge.js'

const CSS_TEXT = typeof __HELLO84_CSS__ === 'string' ? __HELLO84_CSS__ : ''

async function bootstrap() {
  if (globalThis.__HELLO84_EXT_CTRL__) {
    return globalThis.__HELLO84_EXT_CTRL__
  }

  const instanceId = `h84_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  // Signal any orphaned instances from previous extension reloads in other isolated worlds to tear down cleanly
  try {
    window.dispatchEvent(new CustomEvent('hello84:teardown', { detail: instanceId }))
  } catch {}

  let storageBridge = null
  let observer = null
  let widget = null
  let bridge = null
  let adapter = null
  let unsubBadge = null
  let mounted = false
  let tornDown = false
  let mountingPromise = null
  let currentSettings = null

  function isContextAlive() {
    try {
      return Boolean(chrome?.runtime?.id)
    } catch {
      return false
    }
  }

  async function readSettings() {
    try {
      const got = await chrome.storage.local.get(EXT_SETTINGS_KEY)
      return got?.[EXT_SETTINGS_KEY] || null
    } catch {
      return null
    }
  }

  async function doMountIfEnabled({ force = false } = {}) {
    if (mounted) return
    const check = shouldEnableOnUrl(window.location.href, currentSettings)
    if (!force && !check.enabled) return

    if (!storageBridge) {
      storageBridge = await initChromePrefs(window, chrome)
    }
    if (mounted) return
    if (!force) {
      const recheck = shouldEnableOnUrl(window.location.href, currentSettings)
      if (!recheck.enabled) return
    }

    // Remove any orphaned shadow host before mounting
    document.getElementById('dsh-hello84-host')?.remove()

    adapter = resolveAdapter(window.location)
    const initialInfo = adapter.getSessionInfo(document, window)
    const initialStatus = adapter.getStatus(document, window)
    const initialSessions = adapter.getSessions(document, window)

    const fetchImpl = createExtensionFetch(chrome.runtime)
    bridge = createHostBridge(window, {
      adapter,
      fetchImpl,
      initialState: {
        status: initialStatus,
        sessionId: initialInfo.sessionId,
        sessionTitle: initialInfo.sessionTitle,
        workspaceName: initialInfo.workspaceName,
        sessions: initialSessions,
      },
    })

    // Notify background badge when AI finishes in a background tab
    unsubBadge = bridge.onTransition((prev, next) => {
      const wasActive = ['thinking', 'working', 'tool', 'busy'].includes(prev)
      if (wasActive && next === 'idle' && document.hidden) {
        try {
          Promise.resolve(chrome.runtime.sendMessage({ type: 'hello84:task-done' })).catch(() => {})
        } catch {}
      }
    })

    observer = createAdapterObserver(window, bridge, adapter)
    widget = mountHello84(window, bridge, CSS_TEXT, {
      fetchImpl,
      bootSubtitle: `Welcome to Hello '84 · ${adapter.name}`,
    })
    mounted = true
  }

  function mountIfEnabled(opts = {}) {
    if (mounted) return Promise.resolve()
    if (!mountingPromise) {
      mountingPromise = doMountIfEnabled(opts).finally(() => {
        mountingPromise = null
      })
    }
    return mountingPromise
  }

  function unmount() {
    if (!mounted) return
    unsubBadge?.()
    unsubBadge = null
    observer?.destroy()
    observer = null
    widget?.destroy()
    widget = null
    bridge = null
    mounted = false
  }

  function teardown() {
    if (tornDown) return
    tornDown = true
    unmount()
    storageBridge?.destroy?.()
    storageBridge = null
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('hello84:teardown', onTeardownEvent)
    if (globalThis.__HELLO84_EXT_CTRL__ === ctrl) {
      delete globalThis.__HELLO84_EXT_CTRL__
    }
  }

  function onTeardownEvent(e) {
    if (e?.detail && e.detail !== instanceId) {
      teardown()
    }
  }
  window.addEventListener('hello84:teardown', onTeardownEvent)

  function onVisibilityChange() {
    if (tornDown) return
    if (!isContextAlive()) {
      teardown()
      return
    }
    if (!document.hidden) {
      try {
        Promise.resolve(chrome.runtime.sendMessage({ type: 'hello84:task-clear' })).catch(() => {})
      } catch {
        teardown()
      }
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange)

  function getStatusPayload() {
    const activeAdapter = adapter || resolveAdapter(window.location)
    const snap = bridge?.getSnapshot?.() || {}
    return {
      mounted,
      adapterId: activeAdapter.id,
      adapterName: activeAdapter.name,
      status: snap.status || 'idle',
      sessionTitle: snap.sessionTitle || '',
      expanded: Boolean(widget && !widget.shadow?.querySelector('.h84-mac-wrap')?.hidden),
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[EXT_SETTINGS_KEY]) return
    currentSettings = changes[EXT_SETTINGS_KEY].newValue || null
    const check = shouldEnableOnUrl(window.location.href, currentSettings)
    if (check.enabled && !mounted) {
      mountIfEnabled()
    } else if (!check.enabled && mounted) {
      unmount()
    }
  })

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false
    if (msg.type === 'hello84:get-status') {
      sendResponse(getStatusPayload())
      return false
    }
    if (msg.type === 'hello84:toggle-expand') {
      const toggle = async () => {
        if (!mounted) {
          currentSettings = await readSettings()
          await mountIfEnabled()
        }
        if (widget) {
          const macWrap = widget.shadow?.querySelector('.h84-mac-wrap')
          const next = typeof msg.expanded === 'boolean' ? msg.expanded : Boolean(macWrap?.hidden)
          widget.setExpanded(next)
        }
        return getStatusPayload()
      }
      toggle().then(sendResponse).catch(err => sendResponse({ ok: false, error: String(err?.message || err) }))
      return true
    }
    if (msg.type === 'hello84:mount') {
      readSettings()
        .then(s => { currentSettings = s; return mountIfEnabled() })
        .then(() => sendResponse(getStatusPayload()))
        .catch(err => sendResponse({ ok: false, error: String(err?.message || err) }))
      return true
    }
    if (msg.type === 'hello84:unmount') {
      unmount()
      sendResponse(getStatusPayload())
      return false
    }
    if (msg.type === 'hello84:open-app' && msg.appId) {
      const open = async () => {
        if (!mounted) {
          currentSettings = await readSettings()
          await mountIfEnabled({ force: true })
        }
        widget?.setExpanded(true)
        widget?.openApp(msg.appId)
        return getStatusPayload()
      }
      open().then(sendResponse).catch(err => sendResponse({ ok: false, error: String(err?.message || err) }))
      return true
    }
    if (msg.type === 'hello84:context-action') {
      const runAction = async () => {
        if (!mounted) {
          currentSettings = await readSettings()
          await mountIfEnabled({ force: true })
        }
        const lang = getLang(window)
        const en = lang === 'en'
        const sel = String(msg.selectionText || '').trim()
        if (msg.action === 'hello84:save-note' && sel) {
          widget?.noteStore?.appendNote?.(document.title || 'Web Clip', sel)
          widget?.setExpanded(true)
          widget?.openApp('notepad')
        } else if (msg.action === 'hello84:translate-selection' && sel) {
          widget?.openChatWithPrompt?.(
            en ? `Translate naturally (EN<->ZH):\n\n${sel}` : `请自然翻译以下内容：\n\n${sel}`,
            { autoSend: true, displayLabel: en ? `[Translate] ${sel.slice(0, 48)}` : `[翻译] ${sel.slice(0, 48)}` }
          )
        } else if (msg.action === 'hello84:ask-selection' && sel) {
          widget?.openChatWithPrompt?.(
            en ? `Explain or discuss this:\n\n${sel}` : `解释或聊聊这段内容：\n\n${sel}`,
            { autoSend: true, displayLabel: sel.slice(0, 56) }
          )
        } else if (msg.action === 'hello84:summarize-page') {
          const page = readPageContent(document, window, 3600)
          if (page.text) {
            widget?.openChatWithPrompt?.(
              en
                ? `Summarize this page concisely in 3-5 bullet points:\n\nTitle: ${page.title}\n\n${page.text}`
                : `请用 3-5 条轻松清晰的要点总结这个网页：\n\n标题：${page.title}\n\n${page.text}`,
              { autoSend: true, displayLabel: en ? `[Summarize] ${page.title}` : `[总结网页] ${page.title}` }
            )
          }
        }
        return getStatusPayload()
      }
      runAction().then(sendResponse).catch(err => sendResponse({ ok: false, error: String(err?.message || err) }))
      return true
    }
    return false
  })

  const ctrl = {
    mountIfEnabled,
    unmount,
    getStatusPayload,
  }
  globalThis.__HELLO84_EXT_CTRL__ = ctrl

  currentSettings = await readSettings()
  await mountIfEnabled()
  return ctrl
}

bootstrap()
