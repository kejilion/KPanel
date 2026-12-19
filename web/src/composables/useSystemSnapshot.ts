import { ref, shallowRef, watch } from 'vue'
import { ApiError } from '@/lib/api'

export interface SystemReadDialogProps {
  open: boolean
  readable: boolean
  unavailableReason?: string
}

export interface SystemDialogProps extends SystemReadDialogProps {
  writable: boolean
}

export function reasonMessage(reason: unknown, fallback: string): string {
  return reason instanceof ApiError ? reason.message : fallback
}

/** A resource version belongs only to the current readable, open dialog. */
export function useSystemSnapshot<T>(
  props: SystemReadDialogProps,
  read: (signal: AbortSignal) => Promise<T>,
  fallback: string,
  apply?: (value: T) => void,
) {
  const snapshot = shallowRef<T>()
  const loading = ref(false)
  const refreshing = ref(false)
  const error = ref('')
  let controller: AbortController | undefined
  let active = false

  async function load(silent = false) {
    if (!active || !props.open || !props.readable) return
    controller?.abort()
    controller = new AbortController()
    const { signal } = controller
    loading.value = !silent
    refreshing.value = silent
    error.value = ''
    try {
      const value = await read(signal)
      if (signal.aborted) return
      snapshot.value = value
      apply?.(value)
    } catch (reason) {
      if (signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return
      error.value = reasonMessage(reason, fallback)
    } finally {
      if (!signal.aborted) {
        loading.value = refreshing.value = false
        controller = undefined
      }
    }
  }

  watch(() => props.open && props.readable, (enabled, _, onCleanup) => {
    if (!enabled) return
    active = true
    onCleanup(() => {
      active = false
      controller?.abort()
      loading.value = refreshing.value = false
      snapshot.value = undefined
    })
    void load()
  }, { immediate: true })

  return { snapshot, loading, refreshing, error, load }
}
