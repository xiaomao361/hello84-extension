function normalizeHeaders(headers) {
  if (!headers) return {}
  if (typeof headers.entries === 'function') {
    const out = {}
    for (const [k, v] of headers.entries()) out[k] = v
    return out
  }
  return { ...headers }
}

function makeAbortError() {
  const err = new Error('The operation was aborted')
  err.name = 'AbortError'
  return err
}

export function createExtensionFetch(runtime) {
  return function extensionFetch(url, init = {}) {
    if (init?.signal?.aborted) {
      return Promise.reject(makeAbortError())
    }
    const targetUrl = String(url || '')
    if (!/^https?:\/\//i.test(targetUrl)) {
      return Promise.reject(new TypeError(`Unsupported URL for extension background fetch: ${targetUrl}`))
    }

    return new Promise((resolve, reject) => {
      let settled = false
      let streamController = null
      let closed = false
      let port

      try {
        port = runtime.connect({ name: 'hello84:fetch' })
      } catch (err) {
        reject(err)
        return
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        init?.signal?.removeEventListener?.('abort', onAbort)
        try { port.disconnect?.() } catch {}
      }

      const onAbort = () => {
        try { port.postMessage({ type: 'abort' }) } catch {}
        const err = makeAbortError()
        if (!settled) {
          settled = true
          reject(err)
        } else if (streamController) {
          try { streamController.error(err) } catch {}
        }
        cleanup()
      }

      init?.signal?.addEventListener?.('abort', onAbort, { once: true })

      port.onMessage.addListener(msg => {
        if (!msg || typeof msg !== 'object') return
        if (msg.type === 'head') {
          if (settled) return
          settled = true
          const stream = new ReadableStream({
            start(controller) {
              streamController = controller
            },
            cancel() {
              try { port.postMessage({ type: 'abort' }) } catch {}
              cleanup()
            },
          })
          const response = {
            ok: Boolean(msg.ok),
            status: Number(msg.status) || 200,
            statusText: msg.statusText || '',
            headers: new Headers(msg.headers || []),
            body: stream,
            async text() {
              const reader = stream.getReader()
              const decoder = new TextDecoder()
              let out = ''
              while (true) {
                const { done, value } = await reader.read()
                if (done) break
                out += decoder.decode(value, { stream: true })
              }
              out += decoder.decode()
              return out
            },
            async json() {
              return JSON.parse(await this.text())
            },
          }
          resolve(response)
        } else if (msg.type === 'chunk') {
          if (streamController && Array.isArray(msg.data)) {
            streamController.enqueue(new Uint8Array(msg.data))
          }
        } else if (msg.type === 'end') {
          if (streamController) {
            try { streamController.close() } catch {}
          }
          cleanup()
        } else if (msg.type === 'error') {
          const err = new Error(msg.message || 'Background fetch failed')
          err.name = msg.name || 'Error'
          if (!settled) {
            settled = true
            reject(err)
          } else if (streamController) {
            try { streamController.error(err) } catch {}
          }
          cleanup()
        }
      })

      port.onDisconnect.addListener(() => {
        if (closed) return
        const lastErr = runtime?.lastError?.message
        const err = new Error(lastErr || 'Extension background port disconnected')
        if (!settled) {
          settled = true
          reject(err)
        } else if (streamController) {
          try { streamController.error(err) } catch {}
        }
        cleanup()
      })

      port.postMessage({
        type: 'request',
        url: targetUrl,
        method: init.method || 'POST',
        headers: normalizeHeaders(init.headers),
        body: init.body ?? undefined,
      })
    })
  }
}
