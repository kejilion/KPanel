import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { compileTemplate, parse } from 'vue/compiler-sfc'

const webRoot = path.resolve(import.meta.dirname, '..')
const sourceRoot = path.join(webRoot, 'src')
const catalogRoot = path.join(sourceRoot, 'i18n', 'pages')
const chinesePattern = /[\u3400-\u9fff]/
const placeholderPattern = /\{(\d+)\}/g
const forbiddenTranslationPatterns = [
  /KPX[A-Z]+/,
  /Docker Engineering/,
  /Officer Network/,
  /medical (?:checkup|protocol|record)/i,
  /KPX/,
  /%s/,
  /Evolution's mail/,
  /Alexander!/,
  /Could not close temporary folder/,
  /Can not get folder/,
  /\bUnmount/i,
  /reverse agent/i,
  /Domainname/,
  /bullet window/i,
  /\bmission\b/i,
]

const viewFiles = fs.readdirSync(path.join(sourceRoot, 'views'))
  .filter((name) => name.endsWith('.vue') && !['LoginView.vue', 'SetupView.vue'].includes(name))
  .sort()

const sharedFiles = []
for (const directory of ['components']) {
  const root = path.join(sourceRoot, directory)
  for (const relative of fs.readdirSync(root, { recursive: true })) {
    if (relative.endsWith('.vue')) sharedFiles.push(path.join(directory, relative).replaceAll('\\', '/'))
  }
}

function normalizePhrase(value) {
  return value.replace(/\\r/g, '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim()
}

function shouldInclude(value) {
  if (!value || !chinesePattern.test(value)) return false
  if (/[\u0000-\u001f]/.test(value) || value.includes('\\x1b') || value.includes('KPANEL_')) return false
  return value.length <= 600
}

function addPhrase(target, value) {
  const normalized = normalizePhrase(value)
  if (shouldInclude(normalized)) target.add(normalized)
}

function templateExpression(node) {
  let value = node.head.text
  node.templateSpans.forEach((span, index) => {
    value += `{${index}}${span.literal.text}`
  })
  return value
}

function extractScriptPhrases(source, fileName, target) {
  // Directives without CJK or Unicode escapes cannot contribute a translatable literal.
  if (!source || (!chinesePattern.test(source) && !source.includes('\\u'))) return
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
  function visit(node) {
    if (ts.isStringLiteralLike(node)) addPhrase(target, node.text)
    else if (ts.isTemplateExpression(node)) addPhrase(target, templateExpression(node))
    ts.forEachChild(node, visit)
  }
  visit(file)
}

// Text and interpolations inside one element compile into a compound node and
// render as a single DOM text node, so the runtime translator only matches
// the combined `{n}` pattern, never the static fragments on their own.
function compoundPhrase(node) {
  let value = ''
  let index = 0
  for (const child of node.children) {
    if (typeof child === 'string') continue
    if (child.type === 2) value += child.content
    else if (child.type === 5) value += `{${index++}}`
    else return ''
  }
  return index ? value : ''
}

let readExpressionSource = false

function expressionSource(expression) {
  if (!expression) return ''
  if (typeof expression.content === 'string') return expression.content
  return readExpressionSource ? expression.loc?.source || '' : ''
}

function walkTemplate(node, target) {
  if (!node || typeof node !== 'object') return
  if (node.type === 8) addPhrase(target, compoundPhrase(node))
  if (node.type === 2) addPhrase(target, node.content)
  if (node.type === 6 && node.value?.content) addPhrase(target, node.value.content)
  // Expressions that reference component state compile into compound nodes
  // without a flat `content`; for views the original source keeps string and
  // template literals intact. Shared components keep their phrases in the
  // catalogs of the views that host them, so they stay on the flat reading.
  if (node.type === 5) extractScriptPhrases(expressionSource(node.content), 'template-expression.ts', target)
  if (node.type === 7) extractScriptPhrases(expressionSource(node.exp), 'template-directive.ts', target)
  if (Array.isArray(node.children)) node.children.forEach((child) => walkTemplate(child, target))
  if (Array.isArray(node.props)) node.props.forEach((child) => walkTemplate(child, target))
  if (node.branches) node.branches.forEach((child) => walkTemplate(child, target))
}

function extractFile(relativeFile) {
  const source = fs.readFileSync(path.join(sourceRoot, relativeFile), 'utf8')
  const phrases = new Set()
  if (!chinesePattern.test(source) && !source.includes('\\u') && !source.includes('&#')) return phrases
  const { descriptor } = parse(source, { filename: relativeFile, sourceMap: false })
  extractScriptPhrases(descriptor.script?.content, relativeFile, phrases)
  extractScriptPhrases(descriptor.scriptSetup?.content, relativeFile, phrases)
  if (descriptor.template?.content) {
    const result = compileTemplate({
      source: descriptor.template.content, filename: relativeFile, id: relativeFile,
      compilerOptions: { sourceMap: false },
    })
    walkTemplate(result.ast, phrases)
  }
  return phrases
}

function validRow(row) {
  return Array.isArray(row) && row.length === 3 && row.every(value => typeof value === 'string' && value.trim())
}

function checkMessages() {
  const file = path.join(sourceRoot, 'i18n', 'messages', 'labels.json')
  const source = fs.readFileSync(file, 'utf8')
  const labels = JSON.parse(source)
  const object = ts.parseJsonText(file, source).statements[0]?.expression
  if (!object || !ts.isObjectLiteralExpression(object) || !object.properties.length ||
      object.properties.length !== Object.keys(labels).length) {
    throw new Error('Expected a non-empty message catalog with unique keys')
  }
  const params = value => [...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]).sort().join(',')
  for (const [key, row] of Object.entries(labels)) {
    if (!key.trim() || !validRow(row) || new Set(row.map(params)).size !== 1) {
      throw new Error(`Invalid message ${key}, expected [zh-CN, en-US, zh-TW] with matching parameters`)
    }
  }
  return labels
}

const coreMessages = checkMessages()

function readCatalog(group) {
  const fileName = path.join(catalogRoot, group, 'phrases.json')
  if (!fs.existsSync(fileName)) return []
  const rows = JSON.parse(fs.readFileSync(fileName, 'utf8'))
  if (!Array.isArray(rows) || !rows.every(validRow)) {
    throw new Error(`Invalid phrase row in ${group}, expected [source, en-US, zh-TW]`)
  }
  return rows
}

function placeholders(value) {
  return [...value.matchAll(placeholderPattern)].map((match) => match[1]).sort().join(',')
}

const rawRuntimeSources = fs.readdirSync(sourceRoot, { recursive: true })
  .filter((file) => /\.(?:ts|vue)$/.test(file))
  .filter((file) => !file.includes('i18n\\pages') && !file.includes('i18n/pages'))
  .filter((file) => !/\.test\.ts$/.test(file))
  .map((file) => normalizePhrase(fs.readFileSync(path.join(sourceRoot, file), 'utf8')))
// Core Chinese messages are also localized in shared components. Never count
// translated columns or the page dictionaries themselves as source text.
rawRuntimeSources.push(...Object.values(coreMessages).map(([source]) => normalizePhrase(source)))

// Index candidates by the first Chinese character. The ordered parts must still
// match within one source, even when a phrase contains multiple placeholders.
const byCharacter = new Map()
const chineseCharacters = new RegExp(chinesePattern, 'g')
for (const source of rawRuntimeSources) {
  for (const char of new Set(source.match(chineseCharacters))) {
    if (!byCharacter.has(char)) byCharacter.set(char, [])
    byCharacter.get(char).push(source)
  }
}

function phraseExistsInSource(phrase) {
  const parts = phrase.split(/\{\d+\}/).map(normalizePhrase).filter(Boolean)
  const char = phrase.match(chinesePattern)?.[0]
  const candidates = char ? byCharacter.get(char) ?? [] : rawRuntimeSources
  return parts.length > 0 && candidates.some((source) => {
    let cursor = 0
    for (const part of parts) {
      const index = source.indexOf(part, cursor)
      if (index < 0) return false
      cursor = index + part.length
    }
    return true
  })
}

const groups = new Map()
const shared = new Set()
for (const file of sharedFiles) extractFile(file).forEach((phrase) => shared.add(phrase))
groups.set('shared', shared)
readExpressionSource = true
for (const file of viewFiles) groups.set(path.basename(file, '.vue'), extractFile(path.join('views', file)))

const notificationLabels = new Set()
const labelsFile = path.join(catalogRoot, 'ClusterNotifications', 'labels.ts')
extractScriptPhrases(fs.readFileSync(labelsFile, 'utf8'), labelsFile, notificationLabels)
groups.set('ClusterNotifications', notificationLabels)

const sharedRows = readCatalog('shared')
const sharedSources = new Set(sharedRows.map(([source]) => source))
const errors = []
let phraseCount = 0
for (const [group, expected] of groups) {
  const rows = group === 'shared' ? sharedRows : readCatalog(group)
  const actual = new Set(rows.map(([source]) => source))
  phraseCount += expected.size
  for (const phrase of expected) {
    // App.vue registers the shared catalog on every route.
    if (!actual.has(phrase) && !sharedSources.has(phrase)) {
      errors.push(`${group}: missing source phrase ${JSON.stringify(phrase)}`)
    }
  }
  for (const [source, english, traditional] of rows) {
    if (!expected.has(source) && !phraseExistsInSource(source)) {
      errors.push(`${group}: stale source phrase ${JSON.stringify(source)}`)
    }
    const preservedCommand = /^k\s/.test(source) && english === source
    if (chinesePattern.test(english) && !preservedCommand) {
      errors.push(`en-US ${group}: untranslated Chinese text for ${JSON.stringify(source)}`)
    }
    if (forbiddenTranslationPatterns.some(pattern => pattern.test(english))) {
      errors.push(`en-US ${group}: suspicious translation ${JSON.stringify(english)}`)
    }
    const required = placeholders(source)
    for (const [locale, translation] of [['en-US', english], ['zh-TW', traditional]]) {
      if (required !== placeholders(translation)) {
        errors.push(`${locale} ${group}: placeholder mismatch for ${JSON.stringify(source)}`)
      }
    }
  }
  const file = group === 'shared' ? 'App.vue'
    : group === 'ClusterNotifications' ? 'components/cluster/ClusterNotificationsDialog.vue'
    : `views/${group}.vue`
  const component = fs.readFileSync(path.join(sourceRoot, file), 'utf8')
  if (component.includes(`usePhraseCatalog('${group}')`)) {
    if (!rows.length) errors.push(`${group}: missing lazy catalog`)
  } else if (rows.length) {
    // Standalone views can register explicit per-language entry points.
    for (const locale of ['en-US', 'zh-TW']) {
      const entry = path.join(catalogRoot, group, `${locale}.ts`)
      if (!component.includes(`@/i18n/pages/${group}/${locale}`) ||
          !fs.existsSync(entry) || !fs.readFileSync(entry, 'utf8').includes(`./phrases.json?locale=${locale}`)) {
        errors.push(`${group}: missing ${locale} lazy catalog registration`)
      }
    }
  }
}

// Native dialogs bypass the DOM phrase observer. Keep confirmation flows on the
// core message path so changing the page language also changes prompts.
for (const relativeFile of [
  'views/AiView.vue',
  'components/ai/AiSettings.vue',
  'views/ClusterView.vue',
  'views/TerminalView.vue',
]) {
  const source = fs.readFileSync(path.join(sourceRoot, relativeFile), 'utf8')
  source.split(/\r?\n/).forEach((line, index) => {
    const usesCoreMessage = line.includes('i18n.t(') || /\bt\(/.test(line)
    if (/\b(?:window\.)?(?:confirm|prompt|alert)\s*\(/.test(line) && !usesCoreMessage) {
      errors.push(`${relativeFile}:${index + 1}: native dialogs must use core i18n`)
    }
  })
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Verified ${phraseCount} localized phrases across ${groups.size} lazy catalogs.`)
  console.log(`Verified ${Object.keys(coreMessages).length} core messages in three languages.`)
}
