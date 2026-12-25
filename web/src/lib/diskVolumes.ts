import type { DiskVolume } from '@/types/api'

export interface DiskFallbackMetrics {
  usedBytes: number
  totalBytes?: number
  usagePercent?: number
}

export interface ActiveDiskSelection {
  volumes: DiskVolume[]
  active?: DiskVolume
  activeKey: string
  index: number
  isPrimary: boolean
  usedBytes: number
  totalBytes?: number
  usagePercent?: number
}

export function diskVolumeKey(disk: Pick<DiskVolume, 'mountPoint' | 'device'>): string {
  return disk.mountPoint || disk.device
}

export function isWindowsDriveMount(mountPoint: string): boolean {
  return /^\/[A-Za-z]$/.test(mountPoint)
}

const MAX_NORMALIZED_DISK_VOLUMES = 32
const UNSAFE_DISPLAY_CHARS_RE = /[\u0000-\u001F\u007F\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g

function sanitizeDiskText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(UNSAFE_DISPLAY_CHARS_RE, '').trim()
}

export function normalizeDiskVolumes(disks: DiskVolume[] | undefined): DiskVolume[] {
  if (!Array.isArray(disks) || disks.length === 0) return []
  const seen = new Set<string>()
  const result: DiskVolume[] = []
  for (const item of disks) {
    if (result.length >= MAX_NORMALIZED_DISK_VOLUMES) break
    if (!item || typeof item !== 'object') continue
    const device = sanitizeDiskText(item.device)
    const mountPoint = sanitizeDiskText(item.mountPoint)
    const fileSystem = sanitizeDiskText(item.fileSystem)
    const key = diskVolumeKey({ mountPoint, device })
    if (!key || seen.has(key)) continue
    if (!Number.isFinite(item.totalBytes) || item.totalBytes <= 0) continue
    seen.add(key)
    result.push({
      device,
      mountPoint,
      fileSystem,
      totalBytes: item.totalBytes,
      usedBytes: Number.isFinite(item.usedBytes) ? Math.max(0, item.usedBytes) : 0,
      usagePercent: Number.isFinite(item.usagePercent) ? item.usagePercent : 0,
    })
  }
  const rootIndex = result.findIndex((item) => item.mountPoint === '/')
  if (rootIndex > 0) {
    const [root] = result.splice(rootIndex, 1)
    if (root) result.unshift(root)
  }
  return result
}

export function diskLocationText(disk: Pick<DiskVolume, 'mountPoint' | 'device'>): string {
  if (isWindowsDriveMount(disk.mountPoint)) {
    return `${disk.mountPoint.slice(1).toUpperCase()}:\\`
  }
  return disk.mountPoint || disk.device || '/'
}

export function diskShortLabel(disk: Pick<DiskVolume, 'mountPoint' | 'device'>, systemLabel: string): string {
  if (disk.mountPoint === '/') return systemLabel
  if (isWindowsDriveMount(disk.mountPoint)) {
    return `${disk.mountPoint.slice(1).toUpperCase()}:`
  }
  const trimmed = disk.mountPoint.replace(/\/+$/, '')
  if (!trimmed) return systemLabel
  const segments = trimmed.split('/').filter(Boolean)
  return segments.at(-1) || trimmed
}

export function diskMetaText(disk: Pick<DiskVolume, 'mountPoint' | 'device' | 'fileSystem'>): string {
  return [diskLocationText(disk), disk.fileSystem].filter(Boolean).join(' · ')
}

export function selectActiveDisk(
  disks: DiskVolume[] | undefined,
  selectedKey: string | undefined,
  fallback: DiskFallbackMetrics,
): ActiveDiskSelection {
  const volumes = normalizeDiskVolumes(disks)
  if (volumes.length === 0) {
    return {
      volumes,
      active: undefined,
      activeKey: '',
      index: 0,
      isPrimary: true,
      usedBytes: fallback.usedBytes,
      totalBytes: fallback.totalBytes,
      usagePercent: fallback.usagePercent,
    }
  }
  let index = 0
  if (selectedKey) {
    const matched = volumes.findIndex((item) => diskVolumeKey(item) === selectedKey)
    if (matched >= 0) index = matched
  }
  const active = volumes[index]!
  return {
    volumes,
    active,
    activeKey: diskVolumeKey(active),
    index,
    isPrimary: index === 0,
    usedBytes: active.usedBytes,
    totalBytes: active.totalBytes,
    usagePercent: active.usagePercent,
  }
}

export function diskUsageTone(percent?: number): 'normal' | 'warning' | 'danger' {
  if (percent === undefined || !Number.isFinite(percent)) return 'normal'
  if (percent >= 90) return 'danger'
  if (percent >= 75) return 'warning'
  return 'normal'
}

export function formatDiskHoverSummary(
  disks: DiskVolume[] | undefined,
  systemLabel: string,
  formatCapacity: (used: number, total: number) => string,
  formatPct: (percent: number) => string,
): string {
  const volumes = normalizeDiskVolumes(disks)
  if (volumes.length <= 1) return ''
  return volumes
    .map((disk) => {
      const label = disk.mountPoint === '/' ? `${systemLabel} (/)` : diskLocationText(disk)
      return `${label} · ${formatPct(disk.usagePercent)} (${formatCapacity(disk.usedBytes, disk.totalBytes)})`
    })
    .join('\n')
}
