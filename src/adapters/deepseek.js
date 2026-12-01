import { createSiteAdapter } from './base.js'
import { dedupeTopLevelElements, extractCleanText, isElementVisible } from './dom-helpers.js'

export const deepseekAdapter = createSiteAdapter({
  id: 'deepseek',
  name: 'DeepSeek Web',
  workspaceName: 'DeepSeek Web',
  hosts: ['chat.deepseek.com'],
  titleSuffixes: [' - DeepSeek', 'DeepSeek'],
  inputSelectors: [
    'textarea#chat-input',
    'textarea[placeholder*="DeepSeek" i]',
    'textarea[placeholder*="发送"]',
    'main textarea',
    'textarea',
    '[contenteditable="true"]',
  ],
  sendSelectors: [
    '[data-testid="send-button"]',
    'button[aria-label*="发送"]',
    'button[aria-label*="Send" i]',
    '.ds-send-btn',
    'button[type="submit"]',
  ],
  stopSelectors: [
    '[data-testid="stop-button"]',
    'button[aria-label*="停止"]',
    'button[aria-label*="Stop" i]',
    '.ds-icon-stop',
  ],
  thinkingSelectors: [
    '.ds-think-content--streaming',
    '[data-testid="thinking-indicator"]',
    '[class*="thinking"][class*="loading"]',
  ],
  streamingSelectors: [
    '.ds-markdown--streaming',
    '[data-is-streaming="true"]',
  ],
  errorSelectors: [
    '.ds-message-error',
    '[data-testid="error-message"]',
  ],
  sessionLinkSelectors: [
    'aside a[href*="/chat/"]',
    'nav a[href*="/chat/"]',
    'a[href*="/a/chat/s/"]',
  ],
  sessionTitleSelectors: [
    'nav a[aria-current="page"]',
    'aside [class*="active"]',
    '[data-testid="chat-title"]',
  ],
  extractSessionId(pathname) {
    const m = String(pathname || '').match(/\/(?:a\/)?chat\/(?:s\/)?([^/?#]+)/)
    return m ? m[1] : pathname || '/'
  },
  getMessages(doc, win) {
    if (!doc) return []
    const rows = []
    const explicit = dedupeTopLevelElements(
      doc.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"], [data-role="user"], [data-role="assistant"]')
    )
    if (explicit.length) {
      for (const el of explicit) {
        if (!isElementVisible(el, win)) continue
        const isUser = el.getAttribute('data-testid') === 'user-message' || el.getAttribute('data-role') === 'user'
        const contentNode = !isUser ? (el.querySelector('.ds-markdown') || el) : el
        const text = extractCleanText(contentNode)
        if (text) rows.push({ role: isUser ? 'user' : 'assistant', text })
      }
      return rows
    }

    const dsNodes = dedupeTopLevelElements(doc.querySelectorAll('.ds-message, [class*="ds-message"]'))
    for (const el of dsNodes) {
      if (!isElementVisible(el, win)) continue
      const md = el.querySelector('.ds-markdown, [class*="ds-markdown"]')
      const isAssistant = Boolean(md || el.querySelector('.ds-think-content') || el.className?.includes?.('assistant'))
      const text = extractCleanText(md || el)
      if (text) rows.push({ role: isAssistant ? 'assistant' : 'user', text })
    }
    return rows
  },
})
