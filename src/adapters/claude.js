import { createSiteAdapter } from './base.js'
import { dedupeTopLevelElements, extractCleanText, isElementVisible } from './dom-helpers.js'

export const claudeAdapter = createSiteAdapter({
  id: 'claude',
  name: 'Claude',
  workspaceName: 'Claude',
  hosts: ['claude.ai'],
  titleSuffixes: [' - Claude', 'Claude'],
  inputSelectors: [
    'div[contenteditable="true"][data-testid="chat-input"]',
    'div.ProseMirror[contenteditable="true"]',
    'fieldset div[contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'textarea',
  ],
  sendSelectors: [
    'button[aria-label*="Send Message" i]',
    'button[aria-label*="Send message" i]',
    'button[data-testid="send-button"]',
    'button[aria-label*="发送"]',
  ],
  stopSelectors: [
    'button[aria-label*="Stop Response" i]',
    'button[aria-label*="Stop generating" i]',
    'button[data-testid="stop-button"]',
    'button[aria-label*="停止"]',
  ],
  thinkingSelectors: [
    '[data-testid*="thinking"][data-is-streaming="true"]',
    '[class*="thinking"][data-is-streaming="true"]',
  ],
  toolSelectors: [
    '[data-testid*="tool"][data-is-streaming="true"]',
  ],
  streamingSelectors: [
    '[data-is-streaming="true"]',
  ],
  errorSelectors: [
    '[data-testid="error-message"]',
    'main [role="alert"][class*="danger"]',
  ],
  sessionLinkSelectors: [
    'nav a[href*="/chat/"]',
    'aside a[href*="/chat/"]',
  ],
  sessionTitleSelectors: [
    '[data-testid="chat-title-button"]',
    'header button[data-testid*="title"]',
  ],
  extractSessionId(pathname) {
    const m = String(pathname || '').match(/\/chat\/([^/?#]+)/)
    return m ? m[1] : pathname || '/'
  },
  getMessages(doc, win) {
    if (!doc) return []
    const nodes = dedupeTopLevelElements(
      doc.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"], .font-claude-message, .font-claude-response, [data-is-streaming]')
    )
    const rows = []
    for (const el of nodes) {
      if (!isElementVisible(el, win)) continue
      const isUser = el.getAttribute('data-testid') === 'user-message'
      const text = extractCleanText(el)
      if (text) rows.push({ role: isUser ? 'user' : 'assistant', text })
    }
    return rows
  },
})
