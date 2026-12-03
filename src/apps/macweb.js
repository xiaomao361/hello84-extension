import { sound } from '../sound.js'
import { getPrefs } from '../prefs.js'
import { getLang, t } from '../i18n.js'

const BOOKMARKS_KEY = 'macweb.bookmarks.v1'
const LAST_URL_KEY = 'macweb.lastUrl.v1'

const DEFAULT_BOOKMARKS = [
  { title: 'Hacker News', url: 'https://news.ycombinator.com/' },
  { title: 'Wikipedia (EN)', url: 'https://en.wikipedia.org/wiki/Macintosh_128K' },
  { title: 'Example Domain', url: 'https://example.com/' },
  { title: 'Current Tab (Mirror)', url: 'mac://current' },
]

export function normalizeBrowserUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return 'mac://home'
  if (/^mac:\/\//i.test(s)) return s.toLowerCase()
  if (/^https?:\/\//i.test(s)) return s
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(s)) return `http://${s}`
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(s) && !/\s/.test(s)) return `https://${s}`
  return `https://html.duckduckgo.com/html/?q=${encodeURIComponent(s)}`
}

function safeResolveUrl(href, baseUrl) {
  const raw = String(href || '').trim()
  if (!raw || raw.startsWith('#') || /^javascript:/i.test(raw) || /^data:/i.test(raw) || /^mailto:/i.test(raw)) {
    return ''
  }
  try {
    const resolved = new URL(raw, baseUrl || 'https://example.com/').href
    return /^https?:\/\//i.test(resolved) ? resolved : ''
  } catch {
    return ''
  }
}

export function extractReadablePage(html, baseUrl, win) {
  const Parser = win?.DOMParser || globalThis.DOMParser
  if (!Parser) {
    const stripped = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    return { title: baseUrl, url: baseUrl, blocks: [{ type: 'p', text: stripped.slice(0, 6000), links: [] }], topLinks: [], plainText: stripped.slice(0, 6000) }
  }
  const parsed = new Parser().parseFromString(String(html || ''), 'text/html')
  const title = (parsed.querySelector('title')?.textContent || '').trim() || baseUrl

  for (const sel of ['script', 'style', 'noscript', 'svg', 'iframe', 'template', 'nav', 'footer', 'header', 'aside']) {
    for (const el of parsed.querySelectorAll(sel)) el.remove()
  }

  const root = parsed.querySelector('article, main, [role="main"]') || parsed.body || parsed.documentElement
  const blocks = []
  const seenText = new Set()
  const topLinks = []
  const seenHref = new Set()

  if (root) {
    const nodes = root.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre')
    for (const node of nodes) {
      const tag = node.tagName.toLowerCase()
      const text = String(node.textContent || '').replace(/\s+/g, ' ').trim()
      if (!text || text.length < 2) continue
      if (tag === 'li' && text.length < 4) continue
      const key = text.slice(0, 120)
      if (seenText.has(key)) continue
      seenText.add(key)

      const links = []
      for (const a of node.querySelectorAll('a[href]')) {
        const href = safeResolveUrl(a.getAttribute('href'), baseUrl)
        const label = String(a.textContent || '').replace(/\s+/g, ' ').trim()
        if (href && label && label.length >= 2) {
          links.push({ text: label.slice(0, 80), href })
          if (!seenHref.has(href) && topLinks.length < 24) {
            seenHref.add(href)
            topLinks.push({ text: label.slice(0, 72), href })
          }
        }
      }

      const type = tag === 'h1' ? 'h1'
        : (tag === 'h2' ? 'h2'
          : (tag === 'h3' || tag === 'h4' ? 'h3'
            : (tag === 'blockquote' ? 'quote'
              : (tag === 'pre' ? 'pre'
                : (tag === 'li' ? 'li' : 'p')))))
      blocks.push({ type, text: text.slice(0, 1400), links: links.slice(0, 6) })
      if (blocks.length >= 90) break
    }

    if (topLinks.length < 8) {
      for (const a of root.querySelectorAll('a[href]')) {
        const href = safeResolveUrl(a.getAttribute('href'), baseUrl)
        const label = String(a.textContent || '').replace(/\s+/g, ' ').trim()
        if (href && label && label.length >= 3 && !seenHref.has(href)) {
          seenHref.add(href)
          topLinks.push({ text: label.slice(0, 72), href })
          if (topLinks.length >= 24) break
        }
      }
    }

    if (!blocks.length) {
      const fallback = String(root.textContent || '').replace(/\s+/g, ' ').trim()
      if (fallback) blocks.push({ type: 'p', text: fallback.slice(0, 4000), links: [] })
    }
  }

  const plainText = [title, ...blocks.map(b => b.text)].join('\n\n').slice(0, 8000)
  return { title, url: baseUrl, blocks, topLinks, plainText }
}

export function renderMacWebApp(doc, { win, noteStore, openSidecarWithPrompt, fetchImpl, notify }) {
  const prefs = getPrefs(win)
  const lang = getLang(win)
  const tr = (key, ...args) => t(lang, 'macweb', key, ...args)

  function loadBookmarks() {
    const saved = prefs.get(BOOKMARKS_KEY)
    if (Array.isArray(saved) && saved.length) return saved
    return [...DEFAULT_BOOKMARKS]
  }

  let bookmarks = loadBookmarks()
  const history = []
  let histIndex = -1
  let viewMode = 'reader' // 'reader' | 'frame'
  let currentPage = { title: 'MacWeb Home', url: 'mac://home', plainText: '' }
  let activeAbort = null

  function saveBookmarks() {
    prefs.set(BOOKMARKS_KEY, bookmarks)
  }

  const root = doc.createElement('div')
  root.className = 'h84-web'
  root.innerHTML = `
    <div class="h84-web-nav">
      <button type="button" class="h84-btn-sm" data-act="back" title="${tr('back')}" disabled>&larr;</button>
      <button type="button" class="h84-btn-sm" data-act="fwd" title="${tr('forward')}" disabled>&rarr;</button>
      <button type="button" class="h84-btn-sm" data-act="reload" title="${tr('reload')}">&#x21bb;</button>
      <button type="button" class="h84-btn-sm" data-act="home" title="${tr('home')}">&#x2302;</button>
      <input type="text" class="h84-input h84-web-url" data-url placeholder="${tr('urlPlaceholder')}" spellcheck="false">
      <button type="button" class="h84-btn-sm" data-act="go">${tr('go')}</button>
      <button type="button" class="h84-btn-sm" data-act="star" title="${tr('bookmark')}">&#x2606;</button>
      <button type="button" class="h84-btn-sm" data-act="mode" title="${tr('modeTitle')}">Reader</button>
      <button type="button" class="h84-btn-sm" data-act="ext" title="${tr('openExternal')}">&#x2197;</button>
    </div>
    <div class="h84-web-status" data-status>MacWeb '84 · Ready</div>
    <div class="h84-web-view" data-reader></div>
    <div class="h84-web-frame-wrap" data-frame-wrap hidden>
      <div class="h84-web-frame-note">${tr('frameNote')}</div>
      <iframe class="h84-web-iframe" data-iframe sandbox="allow-scripts allow-forms allow-same-origin" referrerpolicy="no-referrer"></iframe>
    </div>
    <div class="h84-web-foot">
      <button type="button" class="h84-btn-sm" data-act="mirror">${tr('mirrorTab')}</button>
      <button type="button" class="h84-btn-sm" data-act="clip">${tr('clipNote')}</button>
      <button type="button" class="h84-btn-sm" data-act="ask">${tr('askChat')}</button>
    </div>
  `

  const backBtn = root.querySelector('[data-act="back"]')
  const fwdBtn = root.querySelector('[data-act="fwd"]')
  const starBtn = root.querySelector('[data-act="star"]')
  const modeBtn = root.querySelector('[data-act="mode"]')
  const urlIn = root.querySelector('[data-url]')
  const statusEl = root.querySelector('[data-status]')
  const readerEl = root.querySelector('[data-reader]')
  const frameWrap = root.querySelector('[data-frame-wrap]')
  const iframeEl = root.querySelector('[data-iframe]')

  function syncToolbar() {
    backBtn.disabled = histIndex <= 0
    fwdBtn.disabled = histIndex >= history.length - 1
    const isStarred = bookmarks.some(b => b.url === currentPage.url)
    starBtn.textContent = isStarred ? '★' : '☆'
    modeBtn.textContent = viewMode === 'reader' ? 'Reader' : 'Frame'
    modeBtn.classList.toggle('is-active', viewMode === 'frame')
  }

  function renderHome() {
    readerEl.replaceChildren()
    const banner = doc.createElement('pre')
    banner.className = 'h84-web-ascii'
    banner.textContent = [
      ' __  __         __        __   _     ',
      '|  \\/  | __ _  _\\ \\      / /__| |__  ',
      '| |\\/| |/ _` |/ _\\ \\ /\\ / / _ \\ \'_ \\ ',
      '| |  | | (_| | (__\\ V  V /  __/ |_) |',
      '|_|  |_|\\__,_|\\___|\\_/\\_/ \\___|_.__/  \'84',
    ].join('\n')

    const intro = doc.createElement('p')
    intro.className = 'h84-web-p'
    intro.textContent = tr('homeIntro')

    const h2 = doc.createElement('h3')
    h2.className = 'h84-web-h3'
    h2.textContent = tr('bookmarksTitle')

    const list = doc.createElement('div')
    list.className = 'h84-web-bmlist'
    for (const bm of bookmarks) {
      const row = doc.createElement('div')
      row.className = 'h84-web-bmrow'
      const linkBtn = doc.createElement('button')
      linkBtn.type = 'button'
      linkBtn.className = 'h84-web-link'
      linkBtn.dataset.navUrl = bm.url
      linkBtn.textContent = `▪ ${bm.title}`
      const urlSpan = doc.createElement('span')
      urlSpan.className = 'h84-web-bmurl'
      urlSpan.textContent = bm.url
      const delBtn = doc.createElement('button')
      delBtn.type = 'button'
      delBtn.className = 'h84-btn-sm'
      delBtn.dataset.delBm = bm.url
      delBtn.textContent = '×'
      row.append(linkBtn, urlSpan, delBtn)
      list.append(row)
    }

    readerEl.append(banner, intro, h2, list)
    currentPage = {
      title: "MacWeb '84 Home",
      url: 'mac://home',
      plainText: bookmarks.map(b => `- ${b.title}: ${b.url}`).join('\n'),
    }
    statusEl.textContent = "MacWeb '84 · mac://home"
    syncToolbar()
  }

  function renderReadable(page) {
    readerEl.replaceChildren()
    const head = doc.createElement('div')
    head.className = 'h84-web-doc-head'
    const h1 = doc.createElement('div')
    h1.className = 'h84-web-h1'
    h1.textContent = page.title
    const meta = doc.createElement('div')
    meta.className = 'h84-web-meta'
    meta.textContent = page.url
    head.append(h1, meta)
    readerEl.append(head)

    for (const blk of page.blocks) {
      const el = doc.createElement(blk.type === 'pre' ? 'pre' : 'div')
      el.className = `h84-web-${blk.type}`
      el.textContent = blk.type === 'li' ? `• ${blk.text}` : blk.text
      readerEl.append(el)

      if (blk.links?.length) {
        const linkBar = doc.createElement('div')
        linkBar.className = 'h84-web-inline-links'
        for (const lk of blk.links) {
          const btn = doc.createElement('button')
          btn.type = 'button'
          btn.className = 'h84-web-link'
          btn.dataset.navUrl = lk.href
          btn.textContent = `[${lk.text}]`
          linkBar.append(btn)
        }
        readerEl.append(linkBar)
      }
    }

    if (page.topLinks?.length) {
      const sec = doc.createElement('div')
      sec.className = 'h84-web-links-sec'
      const title = doc.createElement('div')
      title.className = 'h84-web-h3'
      title.textContent = tr('linksTitle', page.topLinks.length)
      sec.append(title)
      for (const lk of page.topLinks) {
        const btn = doc.createElement('button')
        btn.type = 'button'
        btn.className = 'h84-web-link is-block'
        btn.dataset.navUrl = lk.href
        btn.textContent = `→ ${lk.text}`
        sec.append(btn)
      }
      readerEl.append(sec)
    }
    readerEl.scrollTop = 0
  }

  function renderError(url, err) {
    readerEl.replaceChildren()
    const box = doc.createElement('div')
    box.className = 'h84-web-err'
    const title = doc.createElement('div')
    title.className = 'h84-web-h2'
    title.textContent = tr('loadFailed')
    const msg = doc.createElement('p')
    msg.className = 'h84-web-p'
    msg.textContent = err?.name === 'PermissionError'
      ? tr('permHint')
      : String(err?.message || err)
    const acts = doc.createElement('div')
    acts.className = 'h84-app-bar'
    const extBtn = doc.createElement('button')
    extBtn.type = 'button'
    extBtn.className = 'h84-btn'
    extBtn.dataset.act = 'ext'
    extBtn.textContent = tr('openExternal')
    const frameBtn = doc.createElement('button')
    frameBtn.type = 'button'
    frameBtn.className = 'h84-btn'
    frameBtn.dataset.act = 'try-frame'
    frameBtn.textContent = tr('tryFrame')
    acts.append(extBtn, frameBtn)
    box.append(title, msg, acts)
    readerEl.append(box)
  }

  async function navigate(rawTarget, { push = true } = {}) {
    const url = normalizeBrowserUrl(rawTarget)
    urlIn.value = url
    if (push && history[histIndex] !== url) {
      history.splice(histIndex + 1)
      history.push(url)
      histIndex = history.length - 1
    }
    prefs.set(LAST_URL_KEY, url)
    activeAbort?.abort()
    activeAbort = null

    if (url === 'mac://home' || url === 'mac://bookmarks') {
      viewMode = 'reader'
      readerEl.hidden = false
      frameWrap.hidden = true
      renderHome()
      return
    }

    if (url === 'mac://current') {
      viewMode = 'reader'
      readerEl.hidden = false
      frameWrap.hidden = true
      const hostUrl = String(win?.location?.href || 'mac://current')
      const html = win?.document?.documentElement?.outerHTML || ''
      const page = extractReadablePage(html, hostUrl, win)
      page.url = hostUrl
      currentPage = page
      renderReadable(page)
      statusEl.textContent = `Reader · ${page.title.slice(0, 40)}`
      syncToolbar()
      return
    }

    currentPage = { title: url, url, plainText: '' }
    syncToolbar()

    if (viewMode === 'frame') {
      readerEl.hidden = true
      frameWrap.hidden = false
      iframeEl.src = url
      statusEl.textContent = `Frame · ${url}`
      return
    }

    readerEl.hidden = false
    frameWrap.hidden = true
    statusEl.textContent = `${tr('loading')} ${url}`
    readerEl.replaceChildren()
    const loadingEl = doc.createElement('div')
    loadingEl.className = 'h84-empty'
    loadingEl.textContent = `${tr('loading')} ${url} …`
    readerEl.append(loadingEl)

    activeAbort = new AbortController()
    try {
      const doFetch = fetchImpl || win.fetch?.bind(win) || globalThis.fetch
      const resp = await doFetch(url, { method: 'GET', signal: activeAbort.signal })
      if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText || ''}`)
      const ct = resp.headers?.get?.('content-type') || ''
      const rawText = await resp.text()
      const page = ct.includes('text/plain') || ct.includes('application/json')
        ? {
            title: url,
            url,
            blocks: [{ type: 'pre', text: rawText.slice(0, 8000), links: [] }],
            topLinks: [],
            plainText: rawText.slice(0, 8000),
          }
        : extractReadablePage(rawText, url, win)
      currentPage = page
      renderReadable(page)
      statusEl.textContent = `Reader · ${page.title.slice(0, 42)} (${page.blocks.length} blocks)`
      syncToolbar()
    } catch (err) {
      if (err?.name === 'AbortError') return
      statusEl.textContent = `ERR · ${url}`
      renderError(url, err)
      syncToolbar()
    } finally {
      activeAbort = null
    }
  }

  urlIn.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      sound.click(win)
      navigate(urlIn.value)
    }
  })

  root.addEventListener('click', e => {
    const delBm = e.target.closest('[data-del-bm]')
    if (delBm) {
      sound.click(win)
      bookmarks = bookmarks.filter(b => b.url !== delBm.dataset.delBm)
      saveBookmarks()
      renderHome()
      return
    }
    const navLink = e.target.closest('[data-nav-url]')
    if (navLink) {
      sound.click(win)
      navigate(navLink.dataset.navUrl)
      return
    }
    const act = e.target.closest('[data-act]')?.dataset.act
    if (!act) return
    sound.click(win)

    if (act === 'go') {
      navigate(urlIn.value)
    } else if (act === 'back' && histIndex > 0) {
      histIndex--
      navigate(history[histIndex], { push: false })
    } else if (act === 'fwd' && histIndex < history.length - 1) {
      histIndex++
      navigate(history[histIndex], { push: false })
    } else if (act === 'reload') {
      navigate(urlIn.value || currentPage.url, { push: false })
    } else if (act === 'home') {
      navigate('mac://home')
    } else if (act === 'mirror') {
      navigate('mac://current')
    } else if (act === 'star') {
      if (!currentPage.url || currentPage.url === 'mac://home') return
      const exists = bookmarks.some(b => b.url === currentPage.url)
      if (exists) {
        bookmarks = bookmarks.filter(b => b.url !== currentPage.url)
        notify?.(tr('removedBm'))
      } else {
        bookmarks.unshift({ title: currentPage.title.slice(0, 42) || currentPage.url, url: currentPage.url })
        notify?.(tr('addedBm'))
      }
      saveBookmarks()
      syncToolbar()
    } else if (act === 'mode') {
      viewMode = viewMode === 'reader' ? 'frame' : 'reader'
      navigate(currentPage.url, { push: false })
    } else if (act === 'try-frame') {
      viewMode = 'frame'
      navigate(currentPage.url, { push: false })
    } else if (act === 'ext') {
      if (/^https?:\/\//i.test(currentPage.url)) {
        win.open?.(currentPage.url, '_blank', 'noopener,noreferrer')
      }
    } else if (act === 'clip') {
      const body = currentPage.plainText?.trim()
      if (!body) {
        notify?.(tr('nothingToClip'))
        return
      }
      noteStore.appendNote(`MacWeb: ${currentPage.title}`, `${currentPage.url}\n\n${body.slice(0, 1200)}`)
      notify?.(tr('clipped'))
    } else if (act === 'ask') {
      const body = currentPage.plainText?.trim()
      if (!body) {
        notify?.(tr('nothingToClip'))
        return
      }
      const prompt = lang === 'en'
        ? `Summarize this webpage concisely:\nTitle: ${currentPage.title}\nURL: ${currentPage.url}\n\n${body.slice(0, 3200)}`
        : `请简洁总结这篇网页的核心内容：\n标题：${currentPage.title}\n链接：${currentPage.url}\n\n${body.slice(0, 3200)}`
      openSidecarWithPrompt?.(prompt, { autoSend: true })
    }
  })

  // Open home initially (safe, instant, zero network request)
  navigate('mac://home')

  return {
    element: root,
    navigate,
    destroy() {
      activeAbort?.abort()
    },
  }
}
