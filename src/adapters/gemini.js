import { createSiteAdapter } from './base.js'
import { dedupeTopLevelElements, extractCleanText, isElementVisible } from './dom-helpers.js'

export const geminiAdapter = createSiteAdapter({
  id: 'gemini',
  name: 'Gemini',
  workspaceName: 'Gemini',
  hosts: ['gemini.google.com'],
  titleSuffixes: [' - Gemini', ' - Google Gemini', 'Gemini'],
  inputSelectors: [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '.ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'textarea',
  ],
  sendSelectors: [
    'button.send-button:not(.stop)',
    'button[data-test-id="send-button"]',
    'button[aria-label*="Send message" i]',
    'button[aria-label*="发送"]',
  ],
  stopSelectors: [
    'button.send-button.stop',
    'button[aria-label*="Stop response" i]',
    'button[aria-label*="停止回答"]',
    'button[data-test-id="stop-button"]',
    'button[aria-label*="Stop" i]',
  ],
  thinkingSelectors: [
    'model-response .loading',
    'bard-avatar[is-loading="true"]',
    '.avatar_spinner',
  ],
  streamingSelectors: [
    'chat-window [aria-busy="true"]',
    'model-response[aria-busy="true"]',
    'model-response.streaming',
  ],
  errorSelectors: [
    'model-response .error-message',
    '[data-test-id="error-response"]',
  ],
  sessionLinkSelectors: [
    'a[href*="/app/"]',
    '.conversation-items-container a',
  ],
  sessionTitleSelectors: [
    '.conversation-title',
    '[data-test-id="conversation-title"]',
  ],
  extractSessionId(pathname) {
    const m = String(pathname || '').match(/\/app\/([^/?#]+)/)
    return m ? m[1] : pathname || '/'
  },
  getMessages(doc, win) {
    if (!doc) return []
    const nodes = dedupeTopLevelElements(
      doc.querySelectorAll('user-query, model-response, [data-message-author-role]')
    )
    const rows = []
    for (const el of nodes) {
      if (!isElementVisible(el, win)) continue
      const tag = String(el.tagName || '').toLowerCase()
      const attrRole = el.getAttribute('data-message-author-role')
      const isUser = tag === 'user-query' || attrRole === 'user'
      const contentNode = isUser
        ? (el.querySelector('.query-text, .user-query-container') || el)
        : (el.querySelector('message-content, .model-response-text, .markdown') || el)
      const text = extractCleanText(contentNode)
      if (text) rows.push({ role: isUser ? 'user' : 'assistant', text })
    }
    return rows
  },
})
