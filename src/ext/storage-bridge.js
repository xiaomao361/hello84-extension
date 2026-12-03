import { getPrefs } from '../prefs.js'

const PREFIX = 'dsh-hello84.'

function cloneValue(val) {
  if (val === undefined || val === null || typeof val !== 'object') return val
  try {
    return JSON.parse(JSON.stringify(val))
  } catch {
    return val
  }
}

export function createChromeStorageBackend(win, storageArea, onChangedEvent) {
  const prefs = getPrefs(win)
  const cache = new Map()
  const pendingWrites = new Map()
  let destroyed = false

  const backend = {
    has(fullKey) {
      return cache.has(fullKey)
    },
    get(fullKey) {
      return cloneValue(cache.get(fullKey))
    },
    set(fullKey, value) {
      const cloned = cloneValue(value)
      cache.set(fullKey, cloned)
      let serialized = ''
      try { serialized = JSON.stringify(cloned) } catch {}
      pendingWrites.set(fullKey, serialized)
      if (storageArea?.set) {
        try {
          Promise.resolve(storageArea.set({ [fullKey]: cloned })).catch(() => {})
        } catch {}
      }
      return true
    },
    remove(fullKey) {
      cache.delete(fullKey)
      pendingWrites.set(fullKey, '__REMOVED__')
      if (storageArea?.remove) {
        try {
          Promise.resolve(storageArea.remove(fullKey)).catch(() => {})
        } catch {}
      }
      return true
    },
  }

  function handleStorageChange(changes, areaName) {
    if (destroyed || (areaName && areaName !== 'local') || !changes) return
    for (const [fullKey, change] of Object.entries(changes)) {
      if (!fullKey.startsWith(PREFIX)) continue
      const removed = change.newValue === undefined
      const serialized = removed ? '__REMOVED__' : (() => { try { return JSON.stringify(change.newValue) } catch { return '' } })()
      if (pendingWrites.get(fullKey) === serialized) {
        pendingWrites.delete(fullKey)
        continue
      }
      pendingWrites.delete(fullKey)
      if (removed) {
        cache.delete(fullKey)
      } else {
        cache.set(fullKey, cloneValue(change.newValue))
      }
      prefs.applyExternalChange(fullKey, cloneValue(change.newValue), removed)
    }
  }

  onChangedEvent?.addListener?.(handleStorageChange)

  const ready = (async () => {
    if (storageArea?.get) {
      try {
        const all = await storageArea.get(null)
        if (all && typeof all === 'object') {
          for (const [fullKey, val] of Object.entries(all)) {
            if (fullKey.startsWith(PREFIX) && val !== undefined) {
              cache.set(fullKey, cloneValue(val))
            }
          }
        }
      } catch {
        // fallback cleanly if storageArea unavailable
      }
    }
    prefs.setBackend(backend)
    return prefs
  })()

  return {
    ready,
    prefs,
    destroy() {
      destroyed = true
      onChangedEvent?.removeListener?.(handleStorageChange)
    },
  }
}

export async function initChromePrefs(win, chromeApi) {
  const bridge = createChromeStorageBackend(win, chromeApi?.storage?.local, chromeApi?.storage?.onChanged)
  await bridge.ready
  return bridge
}
