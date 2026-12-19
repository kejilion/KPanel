import type { FileEntry } from '@/types/api'
import { fileAPIForHost } from './fileHostContext'

export const MUSIC_ROOT = '/home/docker/navidrome/music'
export const MUSIC_LIMIT = 2000
const extensions = new Set(['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'aiff', 'aif', 'ape', 'alac', 'wma', 'dsf', 'dff'])
export function musicExtension(name: string): string { return name.split('.').pop()?.toLowerCase() ?? '' }
export function isMusic(entry: FileEntry): boolean { return entry.kind === 'file' && extensions.has(musicExtension(entry.name)) }
export interface Track { entry: FileEntry; hostId: string; title: string; artist: string; cover?: string; lyrics?: string; needsRefresh?: boolean }
/** Queue references survive offline hosts; resolve file metadata only when selected. */
export function musicQueueTrack(path: string, hostId: string): Track {
  const name = path.slice(path.lastIndexOf('/') + 1), stem = name.replace(/\.[^.]+$/, ''), split = stem.indexOf(' - ')
  return { hostId, needsRefresh: true, title: split > 0 ? stem.slice(split + 3) : stem, artist: split > 0 ? stem.slice(0, split) : '', entry: { path, name, kind: 'file', sizeBytes: 0, mode: '', owner: '', group: '', modifiedAt: '', resourceVersion: '', editable: false, previewable: true } }
}
/** Lyrics are media sidecars, including .lrc files not classified by the text editor. */
export async function readMusicLyrics(track: Track, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted()
  if (!track.lyrics) return ''
  const limit = 256 * 1024
  const response = await fetch(fileAPIForHost(track.hostId).contentUrl(track.lyrics), { headers: { Range: `bytes=0-${limit}` }, signal })
  if (response.status === 416) return '' // Empty file; online fallback remains available.
  if (!response.ok || !response.body) throw new Error('Lyrics unavailable')
  const reader = response.body.getReader(), parts: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      signal.throwIfAborted()
      const next = await reader.read()
      if (next.done) break
      size += next.value.length
      if (size > limit) throw new Error('Lyrics exceed the read limit')
      parts.push(next.value)
    }
  } finally { await reader.cancel() }
  const bytes = new Uint8Array(size); let offset = 0
  for (const part of parts) { bytes.set(part, offset); offset += part.length }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (text.includes('\0')) throw new Error('Invalid lyrics text')
  return text
}
export function tracksFromEntries(entries: FileEntry[], hostId: string): Track[] {
  const covers = new Map<string, string>()
  const lyrics = new Map<string, string>()
  for (const entry of entries) {
    if (entry.kind !== 'file') continue
    const name = entry.name.toLowerCase()
    if (entry.sizeBytes <= 256 * 1024 && name.endsWith('.lrc') && !lyrics.has(name)) {
      lyrics.set(name, entry.path)
    }
    if (entry.sizeBytes <= 8 * 1024 * 1024 && ['jpg', 'jpeg', 'png', 'webp'].includes(musicExtension(name))) {
      const stem = entry.name.replace(/\.[^.]+$/, '').toLowerCase()
      if (!covers.has(stem)) covers.set(stem, entry.path)
    }
  }
  const fallback = covers.get('cover') ?? covers.get('folder') ?? covers.get('front')
  return entries.filter(isMusic).map(entry => {
    const stem = entry.name.replace(/\.[^.]+$/, '')
    const split = stem.indexOf(' - ')
    return {
      entry, hostId, title: split > 0 ? stem.slice(split + 3) : stem, artist: split > 0 ? stem.slice(0, split) : '',
      cover: covers.get(stem.toLowerCase()) ?? fallback, lyrics: lyrics.get(`${stem}.lrc`.toLowerCase()),
    }
  })
}
/** Restore a single song without scanning its directory or forgetting saved sidecars. */
export async function readMusicTrack(entry: FileEntry, hostId: string, signal: AbortSignal): Promise<Track | undefined> {
  const slash = entry.path.lastIndexOf('/'), prefix = entry.path.slice(0, slash)
  const stem = entry.path.slice(slash + 1).replace(/\.[^.]+$/, '')
  const paths = [...new Set([`${prefix}/${stem}.lrc`, ...[stem, 'cover', 'folder', 'front'].flatMap(name => ['jpg', 'jpeg', 'png', 'webp'].map(extension => `${prefix}/${name}.${extension}`))])]
  let companions: FileEntry[] = []
  try {
    const result = await fileAPIForHost(hostId).entries(paths, signal)
    companions = result.entries.filter(item => paths.includes(item.path) && item.name === item.path.slice(item.path.lastIndexOf('/') + 1))
  } catch { signal.throwIfAborted() } // Older/offline optional lookup must not discard the audio.
  return tracksFromEntries([entry, ...companions], hostId)[0]
}
export async function readMusicFolder(path: string, hostId: string, signal: AbortSignal) {
  const entries: FileEntry[] = []
  let offset = 0
  let truncated = false
  while (entries.length < MUSIC_LIMIT) {
    const page = await fileAPIForHost(hostId).list(path, { offset, limit: 500 }, signal)
    signal.throwIfAborted()
    entries.push(...page.entries)
    truncated ||= Boolean(page.scanTruncated)
    if (page.nextOffset === undefined || page.nextOffset <= offset) return { entries, truncated }
    offset = page.nextOffset
  }
  return { entries, truncated: true }
}
export interface LyricLine { time: number; text: string }
export function parseLyrics(source: string): LyricLine[] {
  const lines: LyricLine[] = []
  const offset = Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0) / 1000
  for (const line of source.slice(0, 256 * 1024).split(/\r?\n/)) {
    const text = line.replace(/\[[^\]]*\]/g, '').trim()
    for (const match of line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)) {
      lines.push({ time: Math.max(0, Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] ?? 0}`) + offset), text })
    }
  }
  return lines.sort((a, b) => a.time - b.time).slice(0, 5000)
}
export function musicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}
export function trackKey(track: Track): string { return JSON.stringify([track.hostId, track.entry.path]) }
