import { createBackgroundHandler } from './bg-handler.js'

const handler = createBackgroundHandler({
  fetchImpl: globalThis.fetch.bind(globalThis),
  permissionsApi: chrome.permissions,
  scriptingApi: chrome.scripting,
  storageArea: chrome.storage.local,
  actionApi: chrome.action,
  tabsApi: chrome.tabs,
  runtimeId: chrome.runtime.id,
})

function registerContextMenus() {
  if (!chrome.contextMenus?.create) return
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'hello84:root', title: "Hello '84", contexts: ['selection', 'page'] })
    chrome.contextMenus.create({ id: 'hello84:ask-selection', parentId: 'hello84:root', title: '问 Hello \'84 / Ask Chat', contexts: ['selection'] })
    chrome.contextMenus.create({ id: 'hello84:translate-selection', parentId: 'hello84:root', title: '翻译选中内容 / Translate', contexts: ['selection'] })
    chrome.contextMenus.create({ id: 'hello84:save-note', parentId: 'hello84:root', title: '存入便签 / Save to Note Pad', contexts: ['selection'] })
    chrome.contextMenus.create({ id: 'hello84:summarize-page', parentId: 'hello84:root', title: '总结当前网页 / Summarize Page', contexts: ['page', 'selection'] })
  })
}

chrome.runtime.onInstalled.addListener(registerContextMenus)

chrome.contextMenus?.onClicked?.addListener((info, tab) => {
  handler.handleContextMenuClick(info, tab)
})

chrome.runtime.onConnect.addListener(port => {
  handler.handlePort(port)
})

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const result = handler.handleMessage(msg, sender)
  if (!result || typeof result.then !== 'function') return false
  result.then(res => sendResponse(res)).catch(err => sendResponse({ ok: false, error: String(err?.message || err) }))
  return true
})

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  handler.handleTabUpdated(tabId, changeInfo, tab)
})

chrome.permissions?.onAdded?.addListener(perms => {
  handler.handlePermissionsAdded(perms)
})
