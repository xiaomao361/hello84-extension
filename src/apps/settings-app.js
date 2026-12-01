import { getPrefs } from '../prefs.js'
import { sound, ambient } from '../sound.js'
import { getLang, t } from '../i18n.js'
import { DEFAULT_SIDECAR_CONFIG, LLM_PROVIDERS, requestChatCompletion, resolveProtocol } from '../llm-client.js'

const CONFIG_KEY = 'minidsh.config.v1'

export function renderSettingsApp(doc, { win, innerLife, desktopApi, fetchImpl, getScreenMode, notify }) {
  const prefs = getPrefs(win)
  const lang = getLang(win)
  const tr = (key, ...args) => t(lang, 'settings', key, ...args)
  const mtr = key => t(lang, 'miniDsh', key)
  const iltr = key => t(lang, 'innerlife', key)

  const cfg = { ...DEFAULT_SIDECAR_CONFIG, ...(prefs.get(CONFIG_KEY) || {}) }
  cfg.protocol = resolveProtocol(cfg)
  const ilSnap = innerLife.getSnapshot()
  let activeTab = 'general'
  let curMode = getScreenMode?.() || prefs.get('screenMode', 'classic')
  let curAmbient = ambient.getMode(win) || prefs.get('ambientMode', 'off')

  const providerOptions = Object.values(LLM_PROVIDERS)
    .map(p => `<option value="${p.id}" ${cfg.provider === p.id ? 'selected' : ''}>${p.label[lang] || p.label.zh}</option>`)
    .join('')

  const root = doc.createElement('div')
  root.className = 'h84-settings'
  root.innerHTML = `
    <div class="h84-tabs">
      <button type="button" class="h84-tab is-active" data-stab="general">${tr('tabGeneral')}</button>
      <button type="button" class="h84-tab" data-stab="model">${tr('tabModel')}</button>
      <button type="button" class="h84-tab" data-stab="innerlife">${tr('tabInnerLife')}</button>
    </div>

    <div class="h84-set-pane" data-spane="general">
      <div class="h84-set-group">
        <div class="h84-set-label">${tr('langLabel')}</div>
        <div class="h84-app-bar">
          <button type="button" class="h84-btn ${lang === 'zh' ? 'is-active' : ''}" data-set-lang="zh">中文</button>
          <button type="button" class="h84-btn ${lang === 'en' ? 'is-active' : ''}" data-set-lang="en">English</button>
        </div>
      </div>

      <div class="h84-set-group">
        <div class="h84-set-label">${tr('crtLabel')}</div>
        <div class="h84-app-bar">
          <button type="button" class="h84-btn ${curMode === 'classic' ? 'is-active' : ''}" data-set-mode="classic">Classic</button>
          <button type="button" class="h84-btn ${curMode === 'green' ? 'is-active' : ''}" data-set-mode="green">CRT Green</button>
          <button type="button" class="h84-btn ${curMode === 'amber' ? 'is-active' : ''}" data-set-mode="amber">CRT Amber</button>
        </div>
      </div>

      <div class="h84-set-group">
        <div class="h84-set-label">${tr('ambientLabel')}</div>
        <div class="h84-app-bar">
          <button type="button" class="h84-btn ${curAmbient === 'off' ? 'is-active' : ''}" data-set-amb="off">${tr('ambientOff')}</button>
          <button type="button" class="h84-btn ${curAmbient === 'rain' ? 'is-active' : ''}" data-set-amb="rain">${tr('ambientRain')}</button>
          <button type="button" class="h84-btn ${curAmbient === 'tape' ? 'is-active' : ''}" data-set-amb="tape">${tr('ambientTape')}</button>
          <button type="button" class="h84-btn ${curAmbient === 'crt' ? 'is-active' : ''}" data-set-amb="crt">${tr('ambientCrt')}</button>
        </div>
        <div class="h84-set-hint">${tr('ambientHint')}</div>
      </div>

      <div class="h84-set-checks">
        <label class="h84-check"><input type="checkbox" data-set-sound ${prefs.get('sound', false) === true ? 'checked' : ''}> ${tr('soundLabel')}</label>
        <label class="h84-check"><input type="checkbox" data-set-skipboot ${prefs.get('skipBoot', false) === true ? 'checked' : ''}> ${tr('skipBootLabel')}</label>
      </div>

      <div class="h84-app-bar">
        <button type="button" class="h84-btn" data-set-act="reset-pos">${tr('resetPosBtn')}</button>
      </div>
    </div>

    <div class="h84-set-pane" data-spane="model" hidden>
      <div class="h84-set-hint">${tr('modelHint')}</div>
      <div class="h84-sidecar-cfg" data-set-model-form>
        <label>${mtr('providerLabel')}<select data-mfield="provider">${providerOptions}</select></label>
        <label>${mtr('protocolLabel')}<select data-mfield="protocol">
          <option value="openai" ${cfg.protocol === 'openai' ? 'selected' : ''}>${mtr('protoOpenai')}</option>
          <option value="anthropic" ${cfg.protocol === 'anthropic' ? 'selected' : ''}>${mtr('protoAnthropic')}</option>
        </select></label>
        <label>${mtr('baseUrlLabel')}<input type="text" data-mfield="baseUrl"></label>
        <label>${mtr('apiKeyLabel')}<input type="password" data-mfield="apiKey" placeholder="sk-..."></label>
        <label>${mtr('modelLabel')}<input type="text" data-mfield="model"></label>
        <label>${mtr('proxyLabel')}<input type="text" data-mfield="proxyUrl" placeholder="${mtr('proxyPlaceholder')}"></label>
      </div>
      <div class="h84-app-bar">
        <button type="button" class="h84-btn" data-set-act="save-model">${mtr('saveCfg')}</button>
        <button type="button" class="h84-btn" data-set-act="test-model">${tr('testBtn')}</button>
      </div>
      <div class="h84-set-hint" data-test-status></div>
    </div>

    <div class="h84-set-pane" data-spane="innerlife" hidden>
      <div class="h84-set-checks">
        <label class="h84-check"><input type="checkbox" data-il-enabled ${ilSnap.enabled ? 'checked' : ''}> ${tr('ilAuto')}</label>
        <label class="h84-check"><input type="checkbox" data-il-dnd ${ilSnap.dnd ? 'checked' : ''}> ${tr('ilDnd')}</label>
      </div>
      <div class="h84-sidecar-cfg">
        <label>${tr('ilPersona')}<select data-il-persona>
          <option value="chill" ${ilSnap.persona === 'chill' ? 'selected' : ''}>${iltr('personaChill')}</option>
          <option value="sharp" ${ilSnap.persona === 'sharp' ? 'selected' : ''}>${iltr('personaSharp')}</option>
          <option value="calm" ${ilSnap.persona === 'calm' ? 'selected' : ''}>${iltr('personaCalm')}</option>
          <option value="playful" ${ilSnap.persona === 'playful' ? 'selected' : ''}>${iltr('personaPlayful')}</option>
        </select></label>
        <label>${tr('ilCooldown')}<input type="number" min="1" max="120" data-il-cooldown value="${ilSnap.cooldownMinutes}"></label>
      </div>
      <div class="h84-app-bar">
        <button type="button" class="h84-btn" data-set-act="save-il">${mtr('saveCfg')}</button>
      </div>
    </div>
  `

  const formBox = root.querySelector('[data-set-model-form]')
  for (const key of ['baseUrl', 'apiKey', 'model', 'proxyUrl']) {
    const el = formBox.querySelector(`[data-mfield="${key}"]`)
    if (el) el.value = cfg[key] || ''
  }

  const testStatusEl = root.querySelector('[data-test-status]')
  const providerSel = formBox.querySelector('[data-mfield="provider"]')
  providerSel?.addEventListener('change', () => {
    const preset = LLM_PROVIDERS[providerSel.value]
    if (!preset) return
    formBox.querySelector('[data-mfield="protocol"]').value = preset.protocol
    formBox.querySelector('[data-mfield="baseUrl"]').value = preset.baseUrl
    formBox.querySelector('[data-mfield="model"]').value = preset.defaultModel
  })

  function readModelForm() {
    const next = { ...DEFAULT_SIDECAR_CONFIG }
    for (const key of ['provider', 'protocol', 'baseUrl', 'apiKey', 'model', 'proxyUrl']) {
      const el = formBox.querySelector(`[data-mfield="${key}"]`)
      if (el) next[key] = el.value.trim()
    }
    return next
  }

  root.querySelector('[data-set-sound]')?.addEventListener('change', e => {
    desktopApi?.applySound?.(e.target.checked)
    sound.click(win)
  })

  root.querySelector('[data-set-skipboot]')?.addEventListener('change', e => {
    sound.click(win)
    prefs.set('skipBoot', e.target.checked)
    notify?.(tr('saved'))
  })

  root.addEventListener('click', async e => {
    const tab = e.target.closest('[data-stab]')
    if (tab) {
      sound.click(win)
      activeTab = tab.dataset.stab
      for (const b of root.querySelectorAll('[data-stab]')) b.classList.toggle('is-active', b.dataset.stab === activeTab)
      for (const p of root.querySelectorAll('[data-spane]')) p.hidden = p.dataset.spane !== activeTab
      return
    }

    const langBtn = e.target.closest('[data-set-lang]')
    if (langBtn) {
      sound.click(win)
      desktopApi?.applyLang?.(langBtn.dataset.setLang)
      return
    }

    const modeBtn = e.target.closest('[data-set-mode]')
    if (modeBtn) {
      sound.click(win)
      curMode = modeBtn.dataset.setMode
      desktopApi?.applyScreenMode?.(curMode)
      for (const b of root.querySelectorAll('[data-set-mode]')) b.classList.toggle('is-active', b.dataset.setMode === curMode)
      return
    }

    const ambBtn = e.target.closest('[data-set-amb]')
    if (ambBtn) {
      sound.click(win)
      curAmbient = ambBtn.dataset.setAmb
      desktopApi?.applyAmbient?.(curAmbient)
      for (const b of root.querySelectorAll('[data-set-amb]')) b.classList.toggle('is-active', b.dataset.setAmb === curAmbient)
      return
    }

    const act = e.target.closest('[data-set-act]')?.dataset.setAct
    if (!act) return
    sound.click(win)

    if (act === 'reset-pos') {
      desktopApi?.resetPosition?.()
      notify?.(tr('resetDone'))
    } else if (act === 'save-model') {
      const next = readModelForm()
      prefs.set(CONFIG_KEY, next)
      notify?.(tr('saved'))
    } else if (act === 'test-model') {
      const next = readModelForm()
      testStatusEl.textContent = tr('testing')
      try {
        const { msg } = await requestChatCompletion({
          config: next,
          messages: [{ role: 'user', content: 'Reply OK.' }],
          temperature: 0,
          maxTokens: 16,
          stream: false,
          fetchImpl: fetchImpl || win.fetch?.bind(win) || globalThis.fetch,
        })
        testStatusEl.textContent = `${tr('testOk')} (${String(msg?.content || 'OK').slice(0, 40)})`
      } catch (err) {
        testStatusEl.textContent = `ERR: ${err?.message || err}`
      }
    } else if (act === 'save-il') {
      innerLife.setConfig({
        enabled: root.querySelector('[data-il-enabled]').checked,
        dnd: root.querySelector('[data-il-dnd]').checked,
        persona: root.querySelector('[data-il-persona]').value,
        cooldownMinutes: Number(root.querySelector('[data-il-cooldown]').value) || 8,
      })
      notify?.(tr('saved'))
    }
  })

  return { element: root, destroy() {} }
}
