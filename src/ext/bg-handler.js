import { EXT_SETTINGS_KEY, normalizeExtSettings, shouldEnableOnUrl } from './settings.js'
import { requestChatCompletion } from '../llm-client.js'

export const PENDING_PERM_KEY = 'dsh-hello84.ext.pendingPerm.v1'
const ALLOWED_METHODS = new Set(['GET', 'POST'])

export function validateExtensionFetchUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(String(rawUrl || ''))
  } catch {
    return { ok: false, error: 'Invalid target URL' }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http/https URLs are allowed' }
  }
  return { ok: true, url: parsed.toString(), originPattern: `${parsed.origin}/*` }
}

export function createBackgroundHandler({
  fetchImpl = globalThis.fetch,
  permissionsApi = null,
  scriptingApi = null,
  storageArea = null,
  actionApi = null,
  tabsApi = null,
  runtimeId = '',
} = {}) {
  let pendingPermMem = null

  function isAuthorizedSender(sender) {
    if (!runtimeId || !sender?.id) return true
    return sender.id === runtimeId
  }

  function handlePort(port) {
    if (port?.name !== 'hello84:fetch') return false
    if (!isAuthorizedSender(port.sender)) {
      port.postMessage({ type: 'error', name: 'SecurityError', message: 'Unauthorized extension sender' })
      port.disconnect?.()
      return false
    }

    let abortCtrl = null
    let closed = false

    const safePost = msg => {
      if (closed) return
      try { port.postMessage(msg) } catch {}
    }

    port.onDisconnect.addListener(() => {
      closed = true
      abortCtrl?.abort()
    })

    port.onMessage.addListener(async msg => {
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'abort') {
        abortCtrl?.abort()
        return
      }
      if (msg.type !== 'request') return

      const check = validateExtensionFetchUrl(msg.url)
      if (!check.ok) {
        safePost({ type: 'error', name: 'TypeError', message: check.error })
        return
      }
      const method = String(msg.method || 'POST').toUpperCase()
      if (!ALLOWED_METHODS.has(method)) {
        safePost({ type: 'error', name: 'TypeError', message: `Unsupported HTTP method: ${method}` })
        return
      }

      abortCtrl = new AbortController()
      try {
        const res = await fetchImpl(check.url, {
          method,
          headers: msg.headers || {},
          ...(method !== 'GET' && msg.body !== undefined ? { body: msg.body } : {}),
          signal: abortCtrl.signal,
        })

        const headerPairs = typeof res.headers?.entries === 'function'
          ? [...res.headers.entries()]
          : []
        safePost({
          type: 'head',
          ok: Boolean(res.ok),
          status: res.status,
          statusText: res.statusText || '',
          headers: headerPairs,
        })

        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader()
          while (!closed) {
            const { done, value } = await reader.read()
            if (done) break
            if (value?.byteLength) {
              safePost({ type: 'chunk', data: Array.from(value) })
            }
          }
        } else if (typeof res.text === 'function') {
          const txt = await res.text()
          if (txt) {
            const bytes = new TextEncoder().encode(txt)
            safePost({ type: 'chunk', data: Array.from(bytes) })
          }
        }
        safePost({ type: 'end' })
      } catch (err) {
        if (err?.name === 'AbortError') {
          safePost({ type: 'error', name: 'AbortError', message: 'Aborted' })
          return
        }
        // Check if failure happened because user configured a custom Base URL lacking host permission
        let hasPerm = true
        if (typeof permissionsApi?.contains === 'function') {
          try {
            hasPerm = await permissionsApi.contains({ origins: [check.originPattern] })
          } catch {
            hasPerm = true
          }
        }
        if (!hasPerm) {
          safePost({
            type: 'error',
            name: 'PermissionError',
            message: `域名 ${new URL(check.url).origin} 未授权扩展访问，请点击扩展图标授权后再试。`,
          })
          return
        }
        safePost({
          type: 'error',
          name: err?.name || 'Error',
          message: String(err?.message || err),
        })
      }
    })
    return true
  }

  async function handleMessage(msg, sender) {
    if (!isAuthorizedSender(sender)) return { ok: false, error: 'Unauthorized' }
    if (!msg || typeof msg !== 'object') return null

    if (msg.type === 'hello84:test-api') {
      try {
        const { msg: reply } = await requestChatCompletion({
          config: msg.config || {},
          messages: [{ role: 'user', content: 'Reply with OK.' }],
          temperature: 0,
          maxTokens: 16,
          stream: false,
          fetchImpl,
        })
        return { ok: true, preview: String(reply?.content || 'OK').slice(0, 60) }
      } catch (err) {
        const check = validateExtensionFetchUrl(msg.config?.baseUrl)
        if (check.ok && typeof permissionsApi?.contains === 'function') {
          try {
            const granted = await permissionsApi.contains({ origins: [check.originPattern] })
            if (!granted) {
              return {
                ok: false,
                error: `域名 ${new URL(check.url).origin} 未授权扩展访问，请点击下方「授权此 API 域名跨域」后再试。`,
              }
            }
          } catch {}
        }
        return { ok: false, error: String(err?.message || err) }
      }
    }

    if (msg.type === 'hello84:prepare-perm') {
      pendingPermMem = {
        tabId: msg.tabId || null,
        origin: msg.origin || '',
        allSites: Boolean(msg.allSites),
        at: Date.now(),
      }
      if (storageArea?.set) {
        storageArea.set({ [PENDING_PERM_KEY]: pendingPermMem }).catch?.(() => {})
      }
      return { ok: true }
    }

    if (msg.type === 'hello84:inject-tab' && msg.tabId && scriptingApi?.executeScript) {
      try {
        await scriptingApi.executeScript({
          target: { tabId: msg.tabId },
          files: ['content.js'],
        })
        return { ok: true }
      } catch (err) {
        return { ok: false, error: String(err?.message || err) }
      }
    }

    if (msg.type === 'hello84:task-done' && sender?.tab?.id && actionApi?.setBadgeText) {
      try {
        await actionApi.setBadgeText({ text: '✓', tabId: sender.tab.id })
        await actionApi.setBadgeBackgroundColor?.({ color: '#111111', tabId: sender.tab.id })
        return { ok: true }
      } catch {
        return { ok: false }
      }
    }

    if (msg.type === 'hello84:task-clear' && sender?.tab?.id && actionApi?.setBadgeText) {
      try {
        await actionApi.setBadgeText({ text: '', tabId: sender.tab.id })
        return { ok: true }
      } catch {
        return { ok: false }
      }
    }

    return null
  }

  async function handleContextMenuClick(info, tab) {
    if (!tab?.id) return false
    const action = info?.menuItemId
    if (!action || !String(action).startsWith('hello84:')) return false
    try {
      await tabsApi?.sendMessage?.(tab.id, {
        type: 'hello84:context-action',
        action,
        selectionText: info.selectionText || '',
      })
      return true
    } catch {
      // Inject content script first on non-builtin pages (activeTab grants permission on context click)
      if (!scriptingApi?.executeScript) return false
      try {
        await scriptingApi.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
        await tabsApi?.sendMessage?.(tab.id, {
          type: 'hello84:context-action',
          action,
          selectionText: info.selectionText || '',
        })
        return true
      } catch {
        return false
      }
    }
  }

  async function handleTabUpdated(tabId, changeInfo, tab) {
    if (changeInfo?.status !== 'complete' || !tab?.url || !scriptingApi?.executeScript || !storageArea?.get) {
      return false
    }
    let settings
    try {
      const got = await storageArea.get(EXT_SETTINGS_KEY)
      settings = got?.[EXT_SETTINGS_KEY]
    } catch {
      return false
    }
    const check = shouldEnableOnUrl(tab.url, settings)
    // Built-in AI sites are injected declaratively via manifest content_scripts
    if (!check.enabled || check.builtin) return false

    if (typeof permissionsApi?.contains === 'function') {
      try {
        const granted = await permissionsApi.contains({ origins: [`${check.origin}/*`] })
        if (!granted) return false
      } catch {
        return false
      }
    }

    try {
      await scriptingApi.executeScript({
        target: { tabId },
        files: ['content.js'],
      })
      return true
    } catch {
      return false
    }
  }

  async function handlePermissionsAdded(perms) {
    const origins = Array.isArray(perms?.origins) ? perms.origins : []
    if (!origins.length) return false

    let pending = pendingPermMem
    if (!pending && storageArea?.get) {
      try {
        const got = await storageArea.get(PENDING_PERM_KEY)
        pending = got?.[PENDING_PERM_KEY] || null
      } catch {
        pending = null
      }
    }
    pendingPermMem = null
    if (storageArea?.remove) {
      storageArea.remove(PENDING_PERM_KEY).catch?.(() => {})
    }
    if (!pending || Date.now() - (pending.at || 0) > 120000) return false

    const grantedAll = origins.some(o => o === 'https://*/*' || o === 'http://*/*' || o === '<all_urls>')
    const grantedOrigin = pending.origin && origins.some(o => o === `${pending.origin}/*` || o.startsWith(pending.origin))
    if (pending.allSites && !grantedAll) return false
    if (!pending.allSites && !grantedOrigin && !grantedAll) return false

    if (storageArea?.get && storageArea?.set) {
      const got = await storageArea.get(EXT_SETTINGS_KEY)
      const cur = normalizeExtSettings(got?.[EXT_SETTINGS_KEY])
      const next = {
        ...cur,
        allSites: pending.allSites ? true : cur.allSites,
        disabledOrigins: pending.origin ? cur.disabledOrigins.filter(o => o !== pending.origin) : cur.disabledOrigins,
        enabledOrigins: pending.origin && !pending.allSites
          ? [...new Set([...cur.enabledOrigins, pending.origin])]
          : cur.enabledOrigins,
      }
      await storageArea.set({ [EXT_SETTINGS_KEY]: next })
    }

    if (pending.tabId && scriptingApi?.executeScript) {
      try {
        await scriptingApi.executeScript({
          target: { tabId: pending.tabId },
          files: ['content.js'],
        })
        await tabsApi?.sendMessage?.(pending.tabId, { type: 'hello84:mount' }).catch?.(() => {})
      } catch {
        // ignore restricted/closed tab
      }
    }
    return true
  }

  return {
    handlePort,
    handleMessage,
    handleTabUpdated,
    handleContextMenuClick,
    handlePermissionsAdded,
  }
}
