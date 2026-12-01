import { COPY, normalizeLang, t } from '../i18n.js'
import { resolveAdapter } from '../adapters/index.js'
import { DEFAULT_SIDECAR_CONFIG, LLM_PROVIDERS, resolveProtocol } from '../llm-client.js'
import { DEFAULT_EXT_SETTINGS, EXT_SETTINGS_KEY, normalizeExtSettings, normalizeOrigin, shouldEnableOnUrl } from './settings.js'

const LANG_KEY = 'dsh-hello84.lang'
const SCREEN_KEY = 'dsh-hello84.screenMode'
const SOUND_KEY = 'dsh-hello84.sound'
const SIDECAR_KEY = 'dsh-hello84.minidsh.config.v1'
const NOTEPAD_KEY = 'dsh-hello84.notepad.v1'
const INNERLIFE_KEY = 'dsh-hello84.innerlife.v1'

const root = document.getElementById('app')

let state = {
  lang: 'en',
  screenMode: 'classic',
  sound: false,
  settings: { ...DEFAULT_EXT_SETTINGS },
  sidecarConfig: { ...DEFAULT_SIDECAR_CONFIG },
  tab: null,
  tabStatus: null,
  sitePermGranted: false,
  allSitesPermGranted: false,
  notePagesCount: 0,
  ilPendingCount: 0,
  apiPermMissing: false,
  apiOriginPattern: '',
  banner: null,
  testing: false,
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
  return tabs?.[0] || null
}

async function queryTabStatus(tabId) {
  if (!tabId) return null
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'hello84:get-status' })
  } catch {
    return null
  }
}

async function checkApiPermission(baseUrl) {
  const origin = normalizeOrigin(baseUrl)
  if (!origin) return { missing: false, pattern: '' }
  const pattern = `${origin}/*`
  try {
    const ok = await chrome.permissions.contains({ origins: [pattern] })
    return { missing: !ok, pattern }
  } catch {
    return { missing: false, pattern }
  }
}

async function loadState() {
  const [all, tab] = await Promise.all([
    chrome.storage.local.get(null),
    getActiveTab(),
  ])
  state.lang = normalizeLang(all[LANG_KEY] || 'en')
  state.screenMode = all[SCREEN_KEY] || 'classic'
  state.sound = all[SOUND_KEY] === true
  state.settings = normalizeExtSettings(all[EXT_SETTINGS_KEY])
  state.sidecarConfig = {
    ...DEFAULT_SIDECAR_CONFIG,
    ...(all[SIDECAR_KEY] || {}),
  }
  state.sidecarConfig.protocol = resolveProtocol(state.sidecarConfig)

  const notes = all[NOTEPAD_KEY]?.pages
  state.notePagesCount = Array.isArray(notes) ? notes.filter(p => String(p || '').trim()).length : 0
  const cands = all[INNERLIFE_KEY]?.candidates
  state.ilPendingCount = Array.isArray(cands) ? cands.filter(c => c.status === 'pending').length : 0

  state.tab = tab
  state.tabStatus = tab?.id ? await queryTabStatus(tab.id) : null
  const tabOrigin = normalizeOrigin(tab?.url)
  try {
    state.sitePermGranted = tabOrigin ? await chrome.permissions.contains({ origins: [`${tabOrigin}/*`] }) : false
    state.allSitesPermGranted = await chrome.permissions.contains({ origins: ['https://*/*', 'http://*/*'] })
  } catch {
    state.sitePermGranted = false
    state.allSitesPermGranted = false
  }
  const perm = await checkApiPermission(state.sidecarConfig.baseUrl)
  state.apiPermMissing = perm.missing
  state.apiOriginPattern = perm.pattern
}

function setBanner(text, isErr = false) {
  state.banner = text ? { text, isErr } : null
  render()
}

function render() {
  const lang = state.lang
  const tr = (key, ...args) => t(lang, 'popup', key, ...args)
  root.dataset.screenMode = state.screenMode

  const url = state.tab?.url || ''
  const urlCheck = shouldEnableOnUrl(url, state.settings)
  const adapter = urlCheck.supported ? resolveAdapter(url) : null

  let siteStatusText = tr('restrictedUrl')
  if (urlCheck.supported) {
    if (state.tabStatus?.mounted) {
      siteStatusText = `${tr('mountedRunning')} · ${(state.tabStatus.status || 'idle').toUpperCase()}`
    } else if (urlCheck.reason === 'global_disabled') {
      siteStatusText = tr('disabledGlobal')
    } else if (urlCheck.reason === 'site_disabled') {
      siteStatusText = tr('disabledOnSite')
    } else if (urlCheck.reason === 'custom_not_enabled') {
      siteStatusText = tr('notEnabledCustom')
    } else {
      siteStatusText = state.tabStatus?.mounted ? tr('mountedRunning') : (lang === 'en' ? 'Ready (refresh tab if needed)' : '就绪（若刚安装请刷新网页）')
    }
  }

  const providerOptions = Object.values(LLM_PROVIDERS)
    .map(p => `<option value="${p.id}" ${state.sidecarConfig.provider === p.id ? 'selected' : ''}>${p.label[lang] || p.label.zh}</option>`)
    .join('')

  const hasKey = Boolean(state.sidecarConfig.apiKey?.trim())
  const apiStatusLine = hasKey
    ? tr('apiConfigured', state.sidecarConfig.provider || 'custom', state.sidecarConfig.model || '-')
    : tr('apiUnconfigured')

  root.innerHTML = `
    <header class="pop-titlebar">
      <div class="pop-brand">
        <img src="icons/icon48.png" alt="Hello '84">
        <span>${tr('title')}</span>
      </div>
      <div class="pop-top-ctrls">
        <button type="button" class="pop-btn" data-act="toggle-lang">${lang === 'en' ? '中文' : 'EN'}</button>
        <label class="pop-check">
          <input type="checkbox" data-act="global-toggle" ${state.settings.globalEnabled ? 'checked' : ''}>
          <span>${tr('globalEnable')}</span>
        </label>
      </div>
    </header>

    <section class="pop-card">
      <div class="pop-card-head">
        <span>${tr('siteCardTitle')}</span>
        <span class="pop-muted">${urlCheck.supported ? new URL(urlCheck.origin).hostname : '—'}</span>
      </div>
      ${urlCheck.supported ? `
        <div class="pop-kv"><span>${tr('adapterLabel')}</span><strong>${adapter?.name || '-'}</strong></div>
        <div class="pop-kv"><span>${tr('statusLabel')}</span><strong>${siteStatusText}</strong></div>
        <div class="pop-row">
          ${urlCheck.enabled
            ? `<button type="button" class="pop-btn" data-act="site-disable">${tr('btnDisableSite')}</button>`
            : `<button type="button" class="pop-btn" data-act="site-enable">${urlCheck.builtin ? tr('btnEnableSite') : tr('btnEnableCustom')}</button>`
          }
          <button type="button" class="pop-btn" data-act="toggle-mac" ${!urlCheck.enabled ? 'disabled' : ''}>${tr('btnToggleExpand')}</button>
          <button type="button" class="pop-btn" data-act="open-settings" ${!urlCheck.enabled ? 'disabled' : ''}>⚙ ${lang === 'en' ? 'Control Panel' : '控制面板'}</button>
        </div>
        <label class="pop-check">
          <input type="checkbox" data-act="all-sites-toggle" ${state.settings.allSites ? 'checked' : ''}>
          <span>${lang === 'en' ? 'Auto-mount on all websites (cozy companion)' : '全网自动常驻（所有网页右下角伴生）'}</span>
        </label>
      ` : `<div class="pop-muted">${tr('restrictedUrl')}</div>`}
    </section>

    <section class="pop-card">
      <div class="pop-kv"><span>${tr('crtLabel')}</span></div>
      <div class="pop-row">
        <button type="button" class="pop-btn ${state.screenMode === 'classic' ? 'is-active' : ''}" data-mode="classic">Classic</button>
        <button type="button" class="pop-btn ${state.screenMode === 'green' ? 'is-active' : ''}" data-mode="green">CRT Green</button>
        <button type="button" class="pop-btn ${state.screenMode === 'amber' ? 'is-active' : ''}" data-mode="amber">CRT Amber</button>
        <button type="button" class="pop-btn ${state.sound ? 'is-active' : ''}" data-act="toggle-sound">${tr('soundLabel')}: ${state.sound ? tr('soundOn') : tr('soundOff')}</button>
      </div>
      <div class="pop-muted">${tr('syncSummary', state.notePagesCount, state.ilPendingCount)}</div>
    </section>

    <section class="pop-card">
      <div class="pop-card-head">
        <span>${tr('apiSectionTitle')}</span>
      </div>
      <div class="pop-muted">${apiStatusLine}</div>
      <form class="pop-form" data-api-form>
        <label class="pop-field"><span>${tr('provider')}</span>
          <select name="provider">${providerOptions}</select>
        </label>
        <label class="pop-field"><span>${tr('protocol')}</span>
          <select name="protocol">
            <option value="openai" ${state.sidecarConfig.protocol === 'openai' ? 'selected' : ''}>OpenAI (/chat/completions)</option>
            <option value="anthropic" ${state.sidecarConfig.protocol === 'anthropic' ? 'selected' : ''}>Anthropic (/messages)</option>
          </select>
        </label>
        <label class="pop-field"><span>${tr('baseUrl')}</span>
          <input type="text" name="baseUrl" value="${escapeAttr(state.sidecarConfig.baseUrl || '')}">
        </label>
        <label class="pop-field"><span>${tr('apiKey')}</span>
          <input type="password" name="apiKey" value="${escapeAttr(state.sidecarConfig.apiKey || '')}" placeholder="sk-...">
        </label>
        <label class="pop-field"><span>${tr('model')}</span>
          <input type="text" name="model" value="${escapeAttr(state.sidecarConfig.model || '')}">
        </label>
        <div class="pop-row">
          <button type="submit" class="pop-btn">${tr('saveApi')}</button>
          <button type="button" class="pop-btn" data-act="test-api" ${state.testing ? 'disabled' : ''}>${state.testing ? tr('testing') : tr('testApi')}</button>
          ${state.apiPermMissing ? `<button type="button" class="pop-btn" data-act="grant-api">${tr('grantOrigin')}</button>` : ''}
        </div>
      </form>
      <div class="pop-banner ${state.banner?.isErr ? 'is-err' : ''}" ${state.banner ? '' : 'hidden'}>${escapeHtml(state.banner?.text || '')}</div>
    </section>
  `

  bindEvents(urlCheck)
}

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function readApiForm() {
  const form = root.querySelector('[data-api-form]')
  if (!form) return { ...state.sidecarConfig }
  return {
    ...state.sidecarConfig,
    provider: form.elements.provider.value,
    protocol: form.elements.protocol.value,
    baseUrl: form.elements.baseUrl.value.trim(),
    apiKey: form.elements.apiKey.value.trim(),
    model: form.elements.model.value.trim(),
  }
}

function bindEvents(urlCheck) {
  const tr = (key, ...args) => t(state.lang, 'popup', key, ...args)

  root.querySelector('[data-act="toggle-lang"]')?.addEventListener('click', async () => {
    const next = state.lang === 'en' ? 'zh' : 'en'
    state.lang = next
    await chrome.storage.local.set({ [LANG_KEY]: next })
    render()
  })

  root.querySelector('[data-act="global-toggle"]')?.addEventListener('change', async e => {
    state.settings = { ...state.settings, globalEnabled: e.target.checked }
    await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: state.settings })
    state.tabStatus = state.tab?.id ? await queryTabStatus(state.tab.id) : null
    render()
  })

  root.querySelector('[data-act="site-disable"]')?.addEventListener('click', async () => {
    if (!urlCheck.origin) return
    const nextDisabled = [...new Set([...state.settings.disabledOrigins, urlCheck.origin])]
    const nextEnabled = state.settings.enabledOrigins.filter(o => o !== urlCheck.origin)
    state.settings = { ...state.settings, disabledOrigins: nextDisabled, enabledOrigins: nextEnabled }
    await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: state.settings })
    if (state.tab?.id) {
      try { await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:unmount' }) } catch {}
    }
    state.tabStatus = state.tab?.id ? await queryTabStatus(state.tab.id) : null
    render()
  })

  root.querySelector('[data-act="site-enable"]')?.addEventListener('click', async () => {
    if (!urlCheck.origin || !state.tab?.id) return
    if (!urlCheck.builtin && !state.sitePermGranted) {
      const originPattern = `${urlCheck.origin}/*`
      // Notify background before requesting permission because Chrome closes Popup when the native permission dialog opens
      chrome.runtime.sendMessage({
        type: 'hello84:prepare-perm',
        tabId: state.tab.id,
        origin: urlCheck.origin,
        allSites: false,
      }).catch?.(() => {})
      let granted = false
      try {
        granted = await chrome.permissions.request({ origins: [originPattern] })
      } catch {
        granted = false
      }
      if (!granted) {
        setBanner(tr('grantFail'), true)
        return
      }
      state.sitePermGranted = true
    }
    const nextDisabled = state.settings.disabledOrigins.filter(o => o !== urlCheck.origin)
    const nextEnabled = urlCheck.builtin
      ? state.settings.enabledOrigins
      : [...new Set([...state.settings.enabledOrigins, urlCheck.origin])]
    state.settings = { ...state.settings, disabledOrigins: nextDisabled, enabledOrigins: nextEnabled }
    await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: state.settings })

    // Try mounting existing content script or inject fresh
    let status = await queryTabStatus(state.tab.id)
    if (!status) {
      await chrome.runtime.sendMessage({ type: 'hello84:inject-tab', tabId: state.tab.id })
      status = await queryTabStatus(state.tab.id)
    } else {
      try { status = await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:mount' }) } catch {}
    }
    state.tabStatus = status
    setBanner(tr('grantedMsg'), false)
  })

  root.querySelector('[data-act="toggle-mac"]')?.addEventListener('click', async () => {
    if (!state.tab?.id) return
    try {
      state.tabStatus = await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:toggle-expand' })
      render()
    } catch {
      await chrome.runtime.sendMessage({ type: 'hello84:inject-tab', tabId: state.tab.id })
      try {
        state.tabStatus = await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:toggle-expand', expanded: true })
        render()
      } catch {}
    }
  })

  root.querySelector('[data-act="open-settings"]')?.addEventListener('click', async () => {
    if (!state.tab?.id) return
    try {
      state.tabStatus = await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:open-app', appId: 'settings' })
      window.close?.()
    } catch {
      await chrome.runtime.sendMessage({ type: 'hello84:inject-tab', tabId: state.tab.id })
      try {
        await chrome.tabs.sendMessage(state.tab.id, { type: 'hello84:open-app', appId: 'settings' })
        window.close?.()
      } catch {}
    }
  })

  root.querySelector('[data-act="all-sites-toggle"]')?.addEventListener('change', async e => {
    const want = e.target.checked
    if (want && !state.allSitesPermGranted) {
      chrome.runtime.sendMessage({
        type: 'hello84:prepare-perm',
        tabId: state.tab?.id || null,
        origin: urlCheck.origin || '',
        allSites: true,
      }).catch?.(() => {})
      let granted = false
      try {
        granted = await chrome.permissions.request({ origins: ['https://*/*', 'http://*/*'] })
      } catch {
        granted = false
      }
      if (!granted) {
        e.target.checked = false
        setBanner(tr('grantFail'), true)
        return
      }
      state.allSitesPermGranted = true
    }
    state.settings = { ...state.settings, allSites: want }
    await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: state.settings })
    if (want && state.tab?.id && urlCheck.supported && !state.tabStatus?.mounted) {
      await chrome.runtime.sendMessage({ type: 'hello84:inject-tab', tabId: state.tab.id })
      state.tabStatus = await queryTabStatus(state.tab.id)
    }
    render()
  })

  for (const btn of root.querySelectorAll('[data-mode]')) {
    btn.addEventListener('click', async () => {
      state.screenMode = btn.dataset.mode
      await chrome.storage.local.set({ [SCREEN_KEY]: state.screenMode })
      render()
    })
  }

  root.querySelector('[data-act="toggle-sound"]')?.addEventListener('click', async () => {
    state.sound = !state.sound
    await chrome.storage.local.set({ [SOUND_KEY]: state.sound })
    render()
  })

  const form = root.querySelector('[data-api-form]')
  form?.elements.provider.addEventListener('change', async () => {
    const preset = LLM_PROVIDERS[form.elements.provider.value]
    if (!preset) return
    form.elements.protocol.value = preset.protocol
    form.elements.baseUrl.value = preset.baseUrl
    form.elements.model.value = preset.defaultModel
    state.sidecarConfig = readApiForm()
    const perm = await checkApiPermission(preset.baseUrl)
    state.apiPermMissing = perm.missing
    state.apiOriginPattern = perm.pattern
    render()
  })

  form?.elements.baseUrl.addEventListener('change', async () => {
    const perm = await checkApiPermission(form.elements.baseUrl.value.trim())
    state.apiPermMissing = perm.missing
    state.apiOriginPattern = perm.pattern
    state.sidecarConfig = readApiForm()
    render()
  })

  form?.addEventListener('submit', async e => {
    e.preventDefault()
    state.sidecarConfig = readApiForm()
    await chrome.storage.local.set({ [SIDECAR_KEY]: state.sidecarConfig })
    const perm = await checkApiPermission(state.sidecarConfig.baseUrl)
    state.apiPermMissing = perm.missing
    state.apiOriginPattern = perm.pattern
    setBanner(tr('savedMsg'), false)
  })

  root.querySelector('[data-act="grant-api"]')?.addEventListener('click', async () => {
    if (!state.apiOriginPattern) return
    try {
      const ok = await chrome.permissions.request({ origins: [state.apiOriginPattern] })
      state.apiPermMissing = !ok
      setBanner(ok ? tr('grantedMsg') : tr('grantFail'), !ok)
    } catch {
      setBanner(tr('grantFail'), true)
    }
  })

  root.querySelector('[data-act="test-api"]')?.addEventListener('click', async () => {
    state.sidecarConfig = readApiForm()
    state.testing = true
    state.banner = { text: tr('testing'), isErr: false }
    render()
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'hello84:test-api',
        config: state.sidecarConfig,
      })
      state.testing = false
      if (res?.ok) {
        setBanner(`${tr('testOk')} (${res.preview})`, false)
      } else {
        setBanner(res?.error || 'Request failed', true)
      }
    } catch (err) {
      state.testing = false
      setBanner(String(err?.message || err), true)
    }
  })
}

loadState().then(render)
