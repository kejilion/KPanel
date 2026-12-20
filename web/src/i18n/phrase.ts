import { ref, watch, type WatchStopHandle } from 'vue'
import { restoreDefaultMessages, useI18n, type SupportedLocale } from '@/i18n'

export type PhraseEntry = readonly [source: string, translation: string]
export type PhraseCatalog = readonly PhraseEntry[]
export type PhraseCatalogLoader = (locale: SupportedLocale) => Promise<PhraseCatalog>

interface PatternTranslation {
  expression: RegExp
  translation: string
  literal: string
}

const catalogs: ReturnType<typeof indexCatalog>[] = []
const translated = new WeakMap<Text | Attr, PhraseEntry>()
const translatedElements = new WeakSet<Element>()
const translatedAttributeNames = ['placeholder', 'title', 'aria-label'] as const
const ignoredSelector = [
  '[data-i18n-ignore]',
  '.xterm',
  '.terminal-output',
  '.terminal-screen',
  '.code-editor-surface',
  '.cm-editor',
  'pre',
  'code',
].join(',')

let rootElement: HTMLElement | null = null
let observer: MutationObserver | null = null
let enabled = false
let refreshQueued = false
let patternTranslations: PatternTranslation[] = []
export const phraseCatalogVersion = ref(0)

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function compilePattern(source: string, translation: string): PatternTranslation | null {
  if (!source.includes('{')) return null
  const parts = source.split(/\{\d+\}/)
  if (parts.length === 1) return null
  const literal = parts.reduce((a, b) => a.length >= b.length ? a : b)
  const pattern = parts.map(escapeRegExp).join('([\\s\\S]*?)')
  return { expression: new RegExp('^' + pattern + '$'), translation, literal }
}

function indexCatalog(entries: PhraseCatalog) {
  const exact = new Map<string, string>()
  const patterns: PatternTranslation[] = []
  for (const [source, translation] of entries) {
    if (!source || !translation || source === translation) continue
    const compiled = compilePattern(source, translation)
    if (compiled) patterns.push(compiled)
    else exact.set(source, translation)
  }
  return { entries, exact, patterns }
}

function refreshPatterns(): void {
  // Stable ties prefer the first registration. Multiple windows can share the same patterns.
  const active = new Set(catalogs.map(catalog => catalog.patterns))
  patternTranslations = [...active].flat().sort((a, b) => b.expression.source.length - a.expression.source.length)
  phraseCatalogVersion.value += 1
}

function interpolatePattern(template: string, captures: readonly string[]): string {
  return template.replace(/\{(\d+)\}/g, (token, rawIndex: string) => {
    const value = captures[Number(rawIndex)]
    return value === undefined ? token : value
  })
}

// Component renders must update when a lazy catalog arrives or is released.
export function phrase(value: string): string {
  phraseCatalogVersion.value
  return translatePhrase(value)
}

export function translatePhrase(value: string): string {
  if (!value || !/[\u3400-\u9fff]/.test(value)) return value
  const content = value.trim()
  // Exact labels prefer the last registration, unlike equal-length patterns.
  for (let i = catalogs.length - 1; i >= 0; i--) {
    const exact = catalogs[i]!.exact.get(content)
    if (exact) return value.replace(content, () => exact)
  }
  for (const pattern of patternTranslations) {
    if (!content.includes(pattern.literal)) continue
    const match = pattern.expression.exec(content)
    if (match) return value.replace(content, () => interpolatePattern(pattern.translation, match.slice(1)))
  }
  return value
}

function isIgnored(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement
  return Boolean(element?.closest(ignoredSelector))
}

// Track only values we replaced. A later Vue update takes precedence over the saved source.
function localize(node: Text | Attr, restore: boolean): void {
  const previous = translated.get(node)
  if (restore && !previous) return
  const current = node.nodeValue
  if (current === null) return
  const source = previous?.[1] === current ? previous[0] : current
  const next = restore ? source : translatePhrase(source)
  if (source !== next) translated.set(node, [source, next])
  else if (previous) translated.delete(node)
  if (next !== current) node.nodeValue = next
}

function localizeAttributes(element: Element, restore: boolean): void {
  if (restore ? !translatedElements.delete(element) : !element.hasAttributes()) return
  for (const name of translatedAttributeNames) {
    const attr = element.getAttributeNode(name)
    if (!attr) continue
    localize(attr, restore)
    if (!restore && translated.has(attr)) translatedElements.add(element)
  }
}

const skipIgnored: NodeFilter = {
  acceptNode: node => node instanceof Element && node.matches(ignoredSelector)
    ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
}

function walkAndTranslate(root: Node, restore = false): void {
  if (!restore && isIgnored(root)) return
  if (root instanceof Text) return localize(root, restore)
  if (!(root instanceof Element)) return
  localizeAttributes(root, restore)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, restore ? null : skipIgnored)
  let node: Node | null
  while ((node = walker.nextNode())) {
    if (node instanceof Text) localize(node, restore)
    else if (node instanceof Element) localizeAttributes(node, restore)
  }
}

function scheduleRefresh(): void {
  if (!enabled || !rootElement || refreshQueued) return
  refreshQueued = true
  queueMicrotask(() => {
    refreshQueued = false
    if (enabled && rootElement) walkAndTranslate(rootElement)
  })
}

function startObserver(): void {
  if (!rootElement || observer) return
  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        if (mutation.target instanceof Text && !isIgnored(mutation.target)) localize(mutation.target, false)
        continue
      }
      if (mutation.type === 'attributes' && mutation.target instanceof Element) {
        if (!isIgnored(mutation.target)) localizeAttributes(mutation.target, false)
        continue
      }
      for (const node of mutation.addedNodes) walkAndTranslate(node)
    }
  })
  observer.observe(rootElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...translatedAttributeNames],
  })
}

function stopObserver(): void {
  observer?.disconnect()
  observer = null
}

export function installPhraseLocalization(root: HTMLElement): WatchStopHandle {
  rootElement = root
  const { locale } = useI18n()
  return watch(
    locale,
    (nextLocale) => {
      const wasEnabled = enabled
      enabled = nextLocale !== 'zh-CN'
      if (enabled) {
        startObserver()
        scheduleRefresh()
      } else {
        stopObserver()
        if (wasEnabled) walkAndTranslate(root, true)
      }
    },
    { immediate: true },
  )
}

export function registerPhraseCatalog(entries: PhraseCatalog): () => void {
  const active = catalogs.find(catalog => catalog.entries === entries)
  const catalog = active ? { ...active } : indexCatalog(entries)
  catalogs.push(catalog)
  refreshPatterns()
  scheduleRefresh()
  return () => {
    const index = catalogs.indexOf(catalog)
    if (index < 0) return
    catalogs.splice(index, 1)
    refreshPatterns()
  }
}

const pageCatalogs = {
  'en-US': import.meta.glob<PhraseCatalog>('./pages/*/phrases.json', { query: '?locale=en-US', import: 'default' }),
  'zh-TW': import.meta.glob<PhraseCatalog>('./pages/*/phrases.json', { query: '?locale=zh-TW', import: 'default' }),
}

export function usePhraseCatalog(group: string | PhraseCatalogLoader): void {
  const { locale } = useI18n()
  watch(locale, async (next, _, onCleanup) => {
    if (next === 'zh-CN') return
    let active = true
    let unregister: (() => void) | undefined
    onCleanup(() => {
      active = false
      unregister?.()
    })
    const load = typeof group === 'string' ? pageCatalogs[next][`./pages/${group}/phrases.json`] : group
    if (!load) return
    let entries: PhraseCatalog
    try {
      entries = await load(next)
    } catch {
      if (active && locale.value === next) restoreDefaultMessages()
      return
    }
    if (active) unregister = registerPhraseCatalog(entries)
  }, { immediate: true })
}

export function resetPhraseLocalizationForTest(): void {
  stopObserver()
  catalogs.length = 0
  refreshPatterns()
  rootElement = null
  enabled = false
  refreshQueued = false
  phraseCatalogVersion.value += 1
}
