import { onBeforeUnmount, type Ref } from 'vue'
import { ApiError } from '@/lib/api'

interface JobPollingOptions {
  windowActive: Readonly<Ref<boolean>>
  activeDelay: number
  storageKey: string
  read: (id: string, signal: AbortSignal) => Promise<void>
  missing: (id: string) => void
}

export function useJobPolling(options: JobPollingOptions) {
  const restoration = new AbortController()
  const { storageKey } = options
  let disposed = false
  const backgroundDelay = 15_000
  let timer: number | undefined
  let pending: AbortController | undefined
  let selected = ''

  function forget(id?: string) {
    try {
      if (id && window.localStorage.getItem(storageKey) === id) window.localStorage.removeItem(storageKey)
    } catch { /* Storage is optional. */ }
  }

  // The initial read may finish after the user selects (or dismisses) a different job.
  async function restore<T>(read: (id: string, signal: AbortSignal) => Promise<T>) {
    const { signal } = restoration
    if (signal.aborted) return
    let id: string | null
    try { id = window.localStorage.getItem(storageKey) } catch { return }
    if (!id) return
    try {
      return await read(id, signal)
    } catch (reason) {
      if (signal.aborted) return
      if (reason instanceof ApiError && reason.status === 404) forget(id)
      else start(id)
    }
  }

  function stop() {
    restoration.abort()
    selected = ''
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    pending?.abort()
    pending = undefined
  }

  function schedule(id: string, delay: number) {
    if (timer !== undefined) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      timer = undefined
      void refresh(id)
    }, delay)
  }

  async function refresh(id: string) {
    if (pending || disposed || (selected && selected !== id)) return
    const controller = new AbortController()
    pending = controller
    try {
      await options.read(id, controller.signal)
    } catch (reason) {
      if (!controller.signal.aborted && reason instanceof ApiError && reason.status === 404) {
        stop()
        forget(id)
        options.missing(id)
      }
    } finally {
      if (pending === controller) {
        pending = undefined
        if (selected === id) schedule(id, options.windowActive.value ? options.activeDelay : backgroundDelay)
      }
    }
  }

  function start(id: string, immediate = options.windowActive.value) {
    if (disposed) return
    const changed = selected !== id
    stop()
    if (changed) {
      try { window.localStorage.setItem(storageKey, id) } catch { /* Keep polling in memory. */ }
    }
    selected = id
    if (immediate) void refresh(id)
    else schedule(id, backgroundDelay)
  }

  onBeforeUnmount(() => {
    disposed = true
    stop()
  })
  return {
    start, stop, refresh, restore, forget, restoreSignal: restoration.signal,
    get id() { return selected },
    get disposed() { return disposed },
  }
}
