import { createSiteAdapter } from './base.js'
import { dedupeTopLevelElements, extractCleanText, isElementVisible } from './dom-helpers.js'
import { extractDomMessages } from '../host-bridge.js'

export const genericAdapter = createSiteAdapter({
  id: 'generic',
  name: '通用网页适配器',
  workspaceName: (_doc, win) => win?.location?.hostname || 'Web AI',
  match: () => true,
  inputSelectors: [
    '[data-composer-input]',
    'textarea#chat-input',
    'textarea#prompt-textarea',
    '#chat-textarea[contenteditable="true"]',
    'main textarea',
    'form textarea',
    'textarea',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]',
  ],
  sendSelectors: [
    'button[data-testid*="send" i]',
    'button[aria-label*="Send" i]',
    'button[aria-label*="发送"]',
    'button#send',
    'button#send-message-button',
    'form button[type="submit"]',
  ],
  stopSelectors: [
    'button[data-testid*="stop" i]',
    'button[aria-label*="Stop generating" i]',
    'button[aria-label*="Stop responding" i]',
    'button[aria-label*="Stop response" i]',
    'button[aria-label*="停止生成"]',
    'button[aria-label*="停止回答"]',
  ],
  streamingSelectors: [
    '[data-is-streaming="true"]',
    'main .streaming',
    '[role="log"] [aria-busy="true"]',
  ],
  errorSelectors: [
    '[data-testid="error-message"]',
    '[data-testid="error-turn"]',
  ],
  extractSessionId(pathname, href) {
    try {
      const u = new URL(href)
      return u.pathname + u.search
    } catch {
      return pathname || '/'
    }
  },
  getMessages(doc, win) {
    if (!doc) return []
    // 1. DSH / preview DOM
    const dshRows = extractDomMessages(doc)
    if (dshRows.length) return dshRows

    // 2. Semantic role attributes (Open WebUI / LobeChat / LibreChat / standard AI UIs)
    const semanticNodes = dedupeTopLevelElements(
      doc.querySelectorAll('[data-message-author-role], [data-role="user"], [data-role="assistant"], [data-message-role]')
    )
    if (semanticNodes.length) {
      const rows = []
      for (const el of semanticNodes) {
        if (!isElementVisible(el, win)) continue
        const rawRole = (
          el.getAttribute('data-message-author-role') ||
          el.getAttribute('data-role') ||
          el.getAttribute('data-message-role') ||
          ''
        ).toLowerCase()
        if (rawRole !== 'user' && rawRole !== 'assistant' && rawRole !== 'model' && rawRole !== 'bot') continue
        const text = extractCleanText(el)
        if (text) rows.push({ role: rawRole === 'user' ? 'user' : 'assistant', text })
      }
      if (rows.length) return rows
    }

    // 3. Common chat message blocks (Open WebUI #messages-container / LobeChat / generic articles)
    const fallbackNodes = dedupeTopLevelElements(
      doc.querySelectorAll('#messages-container [id^="message-"], [class*="chat-message"], [data-testid="chat-item"], main article')
    )
    const rows = []
    for (const el of fallbackNodes) {
      if (!isElementVisible(el, win)) continue
      const hint = `${el.id || ''} ${el.className || ''} ${el.getAttribute('data-testid') || ''}`
      const isUser = /\b(user|human|prompt)\b/i.test(hint) || Boolean(el.querySelector('.user-message, [class*="user-message"]'))
      const text = extractCleanText(el)
      if (text) rows.push({ role: isUser ? 'user' : 'assistant', text })
    }
    return rows
  },
})
