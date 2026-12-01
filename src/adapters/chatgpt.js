import { createSiteAdapter } from './base.js'
import { dedupeTopLevelElements, extractCleanText, isElementVisible } from './dom-helpers.js'

export const chatgptAdapter = createSiteAdapter({
  id: 'chatgpt',
  name: 'ChatGPT',
  workspaceName: 'ChatGPT',
  hosts: ['chatgpt.com', 'chat.openai.com'],
  titleSuffixes: [' | ChatGPT', ' - ChatGPT', 'ChatGPT'],
  inputSelectors: [
    '#prompt-textarea[contenteditable="true"]',
    'div.ProseMirror[contenteditable="true"]',
    'textarea#prompt-textarea',
    'form textarea',
    'div[contenteditable="true"][role="textbox"]',
  ],
  sendSelectors: [
    'button[data-testid="send-button"]',
    'button[aria-label*="Send prompt" i]',
    'button[aria-label*="发送"]',
    'form button[type="submit"]',
  ],
  stopSelectors: [
    'button[data-testid="stop-button"]',
    'button[aria-label*="Stop streaming" i]',
    'button[aria-label*="Stop generating" i]',
    'button[aria-label*="停止"]',
  ],
  thinkingSelectors: [
    '[data-testid*="thinking"]',
    '[aria-label*="Thinking" i]',
    '.result-thinking',
  ],
  toolSelectors: [
    '[data-testid*="tool"]',
    '[class*="tool-call"]',
  ],
  streamingSelectors: [
    '[data-message-author-role="assistant"].result-streaming',
    '.result-streaming',
    '[data-testid*="streaming"]',
  ],
  errorSelectors: [
    '[data-testid="error-turn"]',
    'button[data-testid="regenerate-thread-error-button"]',
    'main .text-token-text-error',
  ],
  sessionLinkSelectors: [
    'nav a[href*="/c/"]',
    'aside a[href*="/c/"]',
  ],
  sessionTitleSelectors: [
    'nav a[aria-current="page"]',
    'header [data-testid="conversation-title"]',
  ],
  extractSessionId(pathname) {
    const m = String(pathname || '').match(/\/c\/([^/?#]+)/)
    return m ? m[1] : pathname || '/'
  },
  getMessages(doc, win) {
    if (!doc) return []
    const rows = []
    const roleNodes = dedupeTopLevelElements(doc.querySelectorAll('[data-message-author-role]'))
    if (roleNodes.length) {
      for (const el of roleNodes) {
        if (!isElementVisible(el, win)) continue
        const author = el.getAttribute('data-message-author-role')
        if (author !== 'user' && author !== 'assistant') continue
        const contentNode = author === 'assistant' ? (el.querySelector('.markdown, .prose') || el) : el
        const text = extractCleanText(contentNode)
        if (text) rows.push({ role: author, text })
      }
      return rows
    }

    const turns = dedupeTopLevelElements(doc.querySelectorAll('article[data-testid^="conversation-turn-"]'))
    for (const turn of turns) {
      if (!isElementVisible(turn, win)) continue
      const isUser = Boolean(turn.querySelector('[data-testid="user-message"], .whitespace-pre-wrap'))
      const text = extractCleanText(turn)
      if (text) rows.push({ role: isUser ? 'user' : 'assistant', text })
    }
    return rows
  },
})
