import { api, ApiError } from '@/lib/api'
import { pendingIDs, retryInBatches } from './pendingCleanup'

const { readPending, writePending, forgetPending } = pendingIDs('kpanel:pending-app-job-stops', /^[a-zA-Z0-9_-]{1,128}$/)
const active = new Set<string>()
const scanning = new Set<string>()

// Cancel is idempotent. A successful response means the Agent has persisted
// the cancellation intent; on network failure keep the identity for retry.
export function requestQuietAppJobStop(id: string, owner: string, currentOwner: () => string): void {
  const key = `${owner}\0${id}`
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id) || active.has(key)) return
  writePending(owner, id)
  active.add(key)
  const attempt = async (remaining: number, missingRemaining: number): Promise<void> => {
    if (owner && currentOwner() !== owner) { active.delete(key); return }
    try {
      await api.apps.cancelJob(id, AbortSignal.timeout(10_000))
      if (owner && currentOwner() !== owner) { active.delete(key); return }
      forgetPending(owner, id)
      active.delete(key)
    } catch (reason) {
      if (owner && currentOwner() !== owner) { active.delete(key); return }
      if (reason instanceof ApiError && reason.code === 'app_job_not_active') {
        forgetPending(owner, id)
        active.delete(key)
      } else if (reason instanceof ApiError && reason.code === 'app_job_not_found' && missingRemaining > 1 && owner) {
        // A submitted launch may still be reaching the Agent. Its fixed ID
        // lets us retry without stopping a later, unrelated task.
        window.setTimeout(() => void attempt(remaining, missingRemaining - 1), 5000)
      } else if (remaining > 1 && owner) {
        window.setTimeout(() => void attempt(remaining - 1, missingRemaining), 2000)
      } else {
        active.delete(key)
      }
    }
  }
  void attempt(3, 36)
}

export function retryPendingAppJobStops(owner: string, currentOwner: () => string, keys?: readonly string[]): void {
  if (!owner || scanning.has(owner)) return
  retryInBatches(scanning, owner, currentOwner, readPending(owner, keys), id => requestQuietAppJobStop(id, owner, currentOwner))
}
