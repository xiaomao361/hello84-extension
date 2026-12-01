import { deepseekAdapter } from './deepseek.js'
import { chatgptAdapter } from './chatgpt.js'
import { claudeAdapter } from './claude.js'
import { geminiAdapter } from './gemini.js'
import { genericAdapter } from './generic.js'

export const BUILTIN_ADAPTERS = [
  deepseekAdapter,
  chatgptAdapter,
  claudeAdapter,
  geminiAdapter,
]

export const ALL_ADAPTERS = [
  ...BUILTIN_ADAPTERS,
  genericAdapter,
]

export const BUILTIN_AI_ORIGINS = [
  'https://chat.deepseek.com',
  'https://chatgpt.com',
  'https://chat.openai.com',
  'https://claude.ai',
  'https://gemini.google.com',
]

export function isBuiltinAiHost(hostname) {
  const host = String(hostname || '').toLowerCase()
  return BUILTIN_ADAPTERS.some(a => a.match({ hostname: host }))
}

export function resolveAdapter(locationOrUrl) {
  let loc = locationOrUrl
  if (typeof locationOrUrl === 'string') {
    try {
      loc = new URL(locationOrUrl)
    } catch {
      loc = { hostname: locationOrUrl }
    }
  }
  for (const adapter of BUILTIN_ADAPTERS) {
    if (adapter.match(loc)) return adapter
  }
  return genericAdapter
}

function sessionsSignature(sessions) {
  return sessions.map(s => `${s.id}:${s.title}:${s.pinned ? 1 : 0}`).join('|')
}

export function createAdapterObserver(win, bridge, adapter, { debounceMs = 120, heartbeatMs = 900 } = {}) {
  const doc = win?.document
  let timer = null
  let heartbeat = null
  let observer = null
  let destroyed = false
  let lastSig = ''

  function syncNow() {
    if (destroyed || !doc) return
    const status = adapter.getStatus(doc, win) || 'idle'
    const info = adapter.getSessionInfo(doc, win) || {}
    const sessions = typeof adapter.getSessions === 'function' ? adapter.getSessions(doc, win) : []
    const sig = `${status}::${info.sessionId || ''}::${info.sessionTitle || ''}::${info.workspaceName || ''}::${sessionsSignature(sessions)}`
    if (sig === lastSig) return
    lastSig = sig
    bridge.update({
      status,
      sessionId: info.sessionId ?? null,
      sessionTitle: info.sessionTitle || '',
      workspaceName: info.workspaceName || adapter.name,
      sessions,
    })
  }

  function scheduleSync() {
    if (destroyed || timer) return
    timer = win.setTimeout(() => {
      timer = null
      syncNow()
    }, debounceMs)
  }

  function mutationTouchesOnlyHello84(mutations) {
    for (const m of mutations) {
      const target = m.target
      if (target && typeof target.closest === 'function' && target.closest('#dsh-hello84-host')) {
        continue
      }
      if (target?.id === 'dsh-hello84-host') continue
      return false
    }
    return true
  }

  const MutationObs = win?.MutationObserver || globalThis.MutationObserver
  if (MutationObs && (doc?.body || doc?.documentElement)) {
    observer = new MutationObs(mutations => {
      if (mutationTouchesOnlyHello84(mutations)) return
      scheduleSync()
    })
    observer.observe(doc.body || doc.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'aria-busy', 'data-is-streaming', 'class', 'hidden'],
    })
  }

  const onNav = () => scheduleSync()
  win?.addEventListener?.('popstate', onNav)
  win?.addEventListener?.('hashchange', onNav)

  if (heartbeatMs > 0 && win?.setInterval) {
    heartbeat = win.setInterval(() => {
      syncNow()
    }, heartbeatMs)
  }

  // Initial sync
  syncNow()

  return {
    syncNow,
    destroy() {
      destroyed = true
      if (timer) win?.clearTimeout?.(timer)
      if (heartbeat) win?.clearInterval?.(heartbeat)
      observer?.disconnect?.()
      win?.removeEventListener?.('popstate', onNav)
      win?.removeEventListener?.('hashchange', onNav)
    },
  }
}
