// One synchronous scan per retry. Never retain a snapshot across logins or retries.
export function pendingCleanupKeys(): string[] {
  try {
    const storage = window.localStorage
    const keys: string[] = []
    for (let i = 0, count = storage.length; i < count; i++) {
      const key = storage.key(i)
      if (key?.startsWith('kpanel:pending-')) keys.push(key)
    }
    return keys
  } catch { return [] }
}

// Keep reading legacy arrays while writing separate records so other tabs can add work.
export function pendingIDs(name: string, valid: RegExp) {
  const base = (owner: string) => `${name}:${encodeURIComponent(owner)}`
  function readPending(owner: string, keys: readonly string[] = pendingCleanupKeys()): string[] {
    const ids = new Set<string>()
    try {
      const key = base(owner)
      try {
        const legacy: unknown = JSON.parse(window.localStorage.getItem(key) || '[]')
        if (Array.isArray(legacy)) for (const id of legacy) if (typeof id === 'string' && valid.test(id)) ids.add(id)
      } catch { /* Ignore an invalid legacy value. */ }
      const prefix = key + ':'
      for (const item of keys) {
        if (!item.startsWith(prefix)) continue
        const id = item.slice(prefix.length)
        if (valid.test(id)) ids.add(id)
      }
    } catch { return [] }
    return [...ids]
  }
  function writePending(owner: string, id: string): void {
    if (!owner) return
    try { window.localStorage.setItem(`${base(owner)}:${id}`, '1') } catch { /* best effort */ }
  }
  function forgetPending(owner: string, id: string): void {
    if (!owner) return
    try {
      const key = base(owner)
      window.localStorage.removeItem(`${key}:${id}`)
      const legacy: unknown = JSON.parse(window.localStorage.getItem(key) || '[]')
      if (Array.isArray(legacy) && legacy.includes(id)) window.localStorage.setItem(key, JSON.stringify(legacy.filter(value => value !== id)))
    } catch { /* best effort */ }
  }
  return { readPending, writePending, forgetPending }
}

export function retryInBatches<T>(
  scanning: Set<string>, owner: string, currentOwner: () => string, pending: T[], retry: (item: T) => void,
): void {
  if (!pending.length) return
  scanning.add(owner)
  let index = 0
  const batch = () => {
    if (currentOwner() !== owner) { scanning.delete(owner); return }
    for (const item of pending.slice(index, index + 64)) retry(item)
    index += 64
    if (index < pending.length) window.setTimeout(batch, 2000)
    else scanning.delete(owner)
  }
  batch()
}
