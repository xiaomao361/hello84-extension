// Shared DOM inspection & composer interaction helpers for Site Adapters.

const IGNORE_TEXT_SELECTORS = [
  'button',
  '[role="toolbar"]',
  'style',
  'script',
  'noscript',
  'svg',
  '.sr-only',
  '[hidden]',
  '[aria-hidden="true"]',
]

export function isInsideHello84(el) {
  return Boolean(el?.closest?.('#dsh-hello84-host'))
}

export function isElementVisible(el, win) {
  if (!el || isInsideHello84(el)) return false
  if (el.hidden) return false
  if (el.classList?.contains?.('sr-only')) return false
  if (el.closest?.('[hidden], [aria-hidden="true"]')) return false
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false
  try {
    const cs = win?.getComputedStyle?.(el)
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return false
  } catch {
    // ignore computedStyle failures on detached/mock nodes
  }
  return true
}

export function queryVisible(root, win, selectors = []) {
  if (!root) return null
  for (const sel of selectors) {
    let list
    try { list = root.querySelectorAll(sel) } catch { continue }
    for (const el of list) {
      if (isElementVisible(el, win)) return el
    }
  }
  return null
}

export function queryAllVisible(root, win, selectors = []) {
  if (!root) return []
  const out = []
  const seen = new Set()
  for (const sel of selectors) {
    let list
    try { list = root.querySelectorAll(sel) } catch { continue }
    for (const el of list) {
      if (seen.has(el) || !isElementVisible(el, win)) continue
      seen.add(el)
      out.push(el)
    }
  }
  return out
}

export function dedupeTopLevelElements(elements) {
  const unique = []
  const set = new Set()
  for (const el of elements) {
    if (!el || set.has(el) || isInsideHello84(el)) continue
    set.add(el)
    unique.push(el)
  }
  return unique.filter(el => {
    let cur = el.parentElement
    while (cur) {
      if (set.has(cur)) return false
      cur = cur.parentElement
    }
    return true
  })
}

export function extractCleanText(node, extraIgnore = []) {
  if (!node) return ''
  let target = node
  if (typeof node.cloneNode === 'function') {
    target = node.cloneNode(true)
    const ignoreSel = [...IGNORE_TEXT_SELECTORS, ...extraIgnore].join(',')
    try {
      for (const trash of target.querySelectorAll(ignoreSel)) {
        trash.remove()
      }
    } catch {
      // ignore selector errors
    }
  }
  return String(target.textContent || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function readInputText(el) {
  if (!el) return ''
  if (typeof el.value === 'string') return el.value
  return String(el.textContent || '')
}

function dispatchInputEvents(el, win, insertedText) {
  const InputEv = typeof win?.InputEvent === 'function' ? win.InputEvent : win?.Event
  if (InputEv) {
    try {
      el.dispatchEvent(new InputEv('input', { bubbles: true, inputType: 'insertText', data: insertedText }))
    } catch {
      el.dispatchEvent(new win.Event('input', { bubbles: true }))
    }
  }
  if (win?.Event) {
    el.dispatchEvent(new win.Event('change', { bubbles: true }))
  }
}

export function writeInputText(el, win, text, { replace = false } = {}) {
  if (!el) return false
  const value = String(text ?? '')
  if (!value) return false

  if ('value' in el && typeof el.value === 'string') {
    const current = el.value || ''
    const next = replace ? value : (current ? `${current}\n${value}` : value)
    const proto = el.tagName === 'INPUT'
      ? Object.getOwnPropertyDescriptor(win?.HTMLInputElement?.prototype || {}, 'value')
      : Object.getOwnPropertyDescriptor(win?.HTMLTextAreaElement?.prototype || {}, 'value')
    if (proto?.set) proto.set.call(el, next)
    else el.value = next
    dispatchInputEvents(el, win, value)
    el.focus?.()
    return true
  }

  if (el.isContentEditable || el.getAttribute?.('contenteditable') === 'true') {
    const doc = win?.document || el.ownerDocument
    const current = (el.textContent || '').trim()
    const next = replace ? value : (current ? `${current}\n${value}` : value)
    el.focus?.()

    // Prefer execCommand when supported by real Chromium editors (ProseMirror / Quill)
    let insertedByCommand = false
    if (doc && typeof doc.execCommand === 'function' && typeof win?.getSelection === 'function') {
      try {
        const sel = win.getSelection()
        const range = doc.createRange()
        range.selectNodeContents(el)
        if (!replace) range.collapse(false)
        sel.removeAllRanges()
        sel.addRange(range)
        const payload = !replace && current ? `\n${value}` : value
        if (doc.execCommand('insertText', false, payload) && (el.textContent || '').includes(value)) {
          insertedByCommand = true
        }
      } catch {
        insertedByCommand = false
      }
    }

    if (!insertedByCommand) {
      const usesParagraphs = Boolean(el.querySelector?.('p') || el.classList?.contains('ProseMirror') || el.classList?.contains('ql-editor'))
      if (usesParagraphs && doc) {
        el.replaceChildren()
        for (const line of next.split('\n')) {
          const p = doc.createElement('p')
          p.textContent = line
          el.append(p)
        }
      } else {
        el.textContent = next
      }
    }

    dispatchInputEvents(el, win, value)
    return true
  }

  return false
}

export function clickSendOrSubmit(inputEl, doc, win, sendSelectors = []) {
  if (!doc) return false
  const scope = inputEl?.closest?.('form') || inputEl?.parentElement?.parentElement || doc
  const findBtn = () => queryVisible(scope, win, sendSelectors) || queryVisible(doc, win, sendSelectors)

  const btn = findBtn()
  const isBtnEnabled = b => b && !b.disabled && b.getAttribute?.('aria-disabled') !== 'true'

  if (isBtnEnabled(btn)) {
    btn.click()
    return true
  }

  if (btn && win?.setTimeout) {
    // React/ProseMirror composers often clear button[disabled] on the next render tick after input event
    win.setTimeout(() => {
      const retryBtn = findBtn()
      if (isBtnEnabled(retryBtn)) {
        retryBtn.click()
        return
      }
      if (inputEl && win?.KeyboardEvent) {
        inputEl.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }))
      }
    }, 50)
    return true
  }

  const form = inputEl?.closest?.('form')
  if (form) {
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit()
      return true
    }
    if (win?.Event) {
      form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }))
      return true
    }
  }

  if (inputEl && win?.KeyboardEvent) {
    inputEl.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }))
    return true
  }

  return false
}

export function cleanPageTitle(rawTitle, suffixes = []) {
  let title = String(rawTitle || '').trim()
  for (const s of suffixes) {
    if (!s) continue
    if (title.endsWith(s)) {
      title = title.slice(0, -s.length).trim()
    } else if (title === s.trim()) {
      title = ''
    }
  }
  return title
}

export function scrapeSidebarSessions(doc, win, linkSelectors = [], extractId) {
  if (!doc || !linkSelectors.length) return []
  const links = queryAllVisible(doc, win, linkSelectors)
  const seen = new Set()
  const rows = []
  for (const link of links) {
    const href = link.getAttribute?.('href') || ''
    const id = extractId?.(href, link) || href
    const title = extractCleanText(link)
    if (!id || !title || seen.has(id)) continue
    seen.add(id)
    const active = link.getAttribute?.('aria-current') === 'page' || link.classList?.contains?.('active') || link.classList?.contains?.('is-active')
    rows.push({
      id,
      title: title.slice(0, 80),
      status: 'idle',
      running: false,
      waiting: false,
      pinned: Boolean(active),
      updatedAt: 0,
    })
    if (rows.length >= 25) break
  }
  return rows
}

export function openSidebarSession(doc, win, linkSelectors = [], extractId, targetId) {
  if (!doc || !targetId) return false
  const links = queryAllVisible(doc, win, linkSelectors)
  for (const link of links) {
    const href = link.getAttribute?.('href') || ''
    const id = extractId?.(href, link) || href
    if (id === targetId || href.endsWith(`/${targetId}`) || href === targetId) {
      link.click()
      return true
    }
  }
  return false
}

export function getPageSelection(win) {
  try {
    return String(win?.getSelection?.()?.toString?.() || '').trim()
  } catch {
    return ''
  }
}

export function readPageContent(doc, win, maxChars = 4500) {
  if (!doc) return { title: '', url: '', text: '' }
  const title = String(doc.title || '').trim()
  const url = String(win?.location?.href || doc.location?.href || '')
  const root = doc.querySelector('article, main, [role="main"]') || doc.body
  if (!root) return { title, url, text: '' }
  const text = extractCleanText(root, ['#dsh-hello84-host', 'nav', 'footer', 'aside', 'iframe']).slice(0, maxChars)
  return { title, url, text }
}
