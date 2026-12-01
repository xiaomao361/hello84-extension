import {
  cleanPageTitle,
  clickSendOrSubmit,
  openSidebarSession,
  queryVisible,
  readInputText,
  scrapeSidebarSessions,
  writeInputText,
} from './dom-helpers.js'

export function createSiteAdapter(spec) {
  const {
    id,
    name,
    workspaceName,
    hosts = [],
    match: customMatch,
    titleSuffixes = [],
    inputSelectors = ['textarea', '[contenteditable="true"]'],
    sendSelectors = ['button[type="submit"]'],
    stopSelectors = [],
    thinkingSelectors = [],
    toolSelectors = [],
    streamingSelectors = [],
    errorSelectors = [],
    sessionLinkSelectors = [],
    sessionTitleSelectors = [],
    extractSessionId = pathname => pathname || '/',
    getMessages,
    getStatus: customGetStatus,
    getSessionInfo: customGetSessionInfo,
  } = spec

  function match(location) {
    if (typeof customMatch === 'function') return Boolean(customMatch(location))
    const host = String(location?.hostname || '').toLowerCase()
    return hosts.some(h => host === h || host.endsWith(`.${h}`))
  }

  function findInput(doc, win) {
    return queryVisible(doc, win, inputSelectors)
  }

  function getDraft(doc, win) {
    return readInputText(findInput(doc, win))
  }

  function fillDraft(doc, win, text, opts = {}) {
    const input = findInput(doc, win)
    if (!input) return false
    return writeInputText(input, win, text, opts)
  }

  function sendMessage(doc, win, text) {
    const content = String(text ?? '').trim()
    if (!content) return false
    const input = findInput(doc, win)
    if (!input) return false
    if (!writeInputText(input, win, content, { replace: true })) return false
    return clickSendOrSubmit(input, doc, win, sendSelectors)
  }

  function getStatus(doc, win) {
    if (typeof customGetStatus === 'function') {
      const s = customGetStatus(doc, win)
      if (s) return s
    }
    if (!doc) return 'idle'
    if (thinkingSelectors.length && queryVisible(doc, win, thinkingSelectors)) return 'thinking'
    if (toolSelectors.length && queryVisible(doc, win, toolSelectors)) return 'tool'
    if (stopSelectors.length && queryVisible(doc, win, stopSelectors)) return 'working'
    if (streamingSelectors.length && queryVisible(doc, win, streamingSelectors)) return 'working'
    if (errorSelectors.length && queryVisible(doc, win, errorSelectors)) return 'error'
    return 'idle'
  }

  function getSessionInfo(doc, win) {
    if (typeof customGetSessionInfo === 'function') {
      return customGetSessionInfo(doc, win)
    }
    const loc = win?.location || doc?.location
    const pathname = loc?.pathname || '/'
    const sessionId = extractSessionId(pathname, loc?.href || '') || pathname
    let sessionTitle = ''
    if (sessionTitleSelectors.length) {
      const titleEl = queryVisible(doc, win, sessionTitleSelectors)
      if (titleEl) sessionTitle = String(titleEl.textContent || '').trim()
    }
    if (!sessionTitle) {
      sessionTitle = cleanPageTitle(doc?.title || '', titleSuffixes)
    }
    const ws = typeof workspaceName === 'function' ? workspaceName(doc, win) : (workspaceName || name)
    return {
      sessionId,
      sessionTitle: sessionTitle || ws,
      workspaceName: ws,
    }
  }

  function getSessions(doc, win) {
    return scrapeSidebarSessions(doc, win, sessionLinkSelectors, href => extractSessionId(href, href))
  }

  function openSession(doc, win, targetId) {
    return openSidebarSession(doc, win, sessionLinkSelectors, href => extractSessionId(href, href), targetId)
  }

  return {
    id,
    name,
    match,
    findInput,
    getDraft,
    fillDraft,
    sendMessage,
    getStatus,
    getSessionInfo,
    getMessages: (doc, win) => (typeof getMessages === 'function' ? getMessages(doc, win) : []),
    getSessions,
    openSession,
  }
}
