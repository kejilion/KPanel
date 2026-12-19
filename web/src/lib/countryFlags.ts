// Share one lazy asset index between host cards, maps and protocol-2 themes.
// Codes only select bundled modules. Unknown or unavailable flags keep the text fallback.
const flags = import.meta.glob<string>('../../node_modules/circle-flags/flags/*.svg', {
  query: '?raw',
  import: 'default',
})

export async function countryFlagURL(code: string): Promise<string> {
  const load = flags[`../../node_modules/circle-flags/flags/${code.trim().toLowerCase()}.svg`]
  if (!load) return ''
  try {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await load())}`
  } catch {
    return ''
  }
}
