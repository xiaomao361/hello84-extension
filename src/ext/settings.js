import { isBuiltinAiHost } from '../adapters/index.js'

export const EXT_SETTINGS_KEY = 'dsh-hello84.ext.settings.v1'

export const DEFAULT_EXT_SETTINGS = {
  globalEnabled: true,
  allSites: false,
  disabledOrigins: [],
  enabledOrigins: [],
}

const RESTRICTED_HOSTS = new Set([
  'chromewebstore.google.com',
  'chrome.google.com',
])

export function normalizeOrigin(rawUrl) {
  if (!rawUrl) return ''
  try {
    const u = new URL(String(rawUrl))
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (RESTRICTED_HOSTS.has(u.hostname.toLowerCase())) return ''
    return u.origin
  } catch {
    return ''
  }
}

export function normalizeExtSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return {
    globalEnabled: s.globalEnabled !== false,
    allSites: Boolean(s.allSites),
    disabledOrigins: Array.isArray(s.disabledOrigins) ? [...new Set(s.disabledOrigins.filter(Boolean))] : [],
    enabledOrigins: Array.isArray(s.enabledOrigins) ? [...new Set(s.enabledOrigins.filter(Boolean))] : [],
  }
}

export function shouldEnableOnUrl(rawUrl, rawSettings) {
  const origin = normalizeOrigin(rawUrl)
  if (!origin) {
    return { supported: false, origin: '', builtin: false, enabled: false, reason: 'restricted' }
  }
  const hostname = new URL(origin).hostname
  const builtin = isBuiltinAiHost(hostname)
  const settings = normalizeExtSettings(rawSettings)

  if (!settings.globalEnabled) {
    return { supported: true, origin, builtin, enabled: false, reason: 'global_disabled' }
  }
  if (settings.disabledOrigins.includes(origin)) {
    return { supported: true, origin, builtin, enabled: false, reason: 'site_disabled' }
  }
  if (builtin) {
    return { supported: true, origin, builtin: true, enabled: true, reason: 'builtin' }
  }
  if (settings.allSites) {
    return { supported: true, origin, builtin: false, enabled: true, reason: 'all_sites' }
  }
  if (settings.enabledOrigins.includes(origin)) {
    return { supported: true, origin, builtin: false, enabled: true, reason: 'custom_enabled' }
  }
  return { supported: true, origin, builtin: false, enabled: false, reason: 'custom_not_enabled' }
}
