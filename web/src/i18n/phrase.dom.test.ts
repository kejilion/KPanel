// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { getLocale, resetLocaleForTest, setLocale, t } from './index'
import {
  installPhraseLocalization, registerPhraseCatalog, resetPhraseLocalizationForTest,
  phrase, translatePhrase, usePhraseCatalog, type PhraseCatalog,
} from './phrase'

afterEach(() => {
  resetPhraseLocalizationForTest()
  resetLocaleForTest()
})

it('restores only translated values and leaves editor, terminal and business data alone', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<button title="打开" aria-label="打开"> 打开 </button><input placeholder="打开" value="打开">'
    + '<pre>打开</pre><i data-i18n-ignore><span title="打开">打开</span></i><div class="xterm">打开</div>'
  const stop = installPhraseLocalization(root)
  const button = root.querySelector('button')!
  const input = root.querySelector('input')!
  try {
    await setLocale('en-US', false)
    registerPhraseCatalog([['打开', 'Open'], ['已选 {0} 项', '{0} selected']])
    await flushPromises()
    expect(button.textContent).toBe(' Open ')
    expect([button.title, button.getAttribute('aria-label'), input.placeholder]).toEqual(['Open', 'Open', 'Open'])
    expect(input.value).toBe('打开')
    expect(root.querySelector('span')!.title).toBe('打开')
    expect(root.querySelector('pre')!.textContent).toBe('打开')
    expect(root.querySelector('.xterm')!.textContent).toBe('打开')
    button.firstChild!.nodeValue = '已选 3 项'
    button.title = '自定义'
    input.removeAttribute('placeholder')
    root.querySelector('span')!.append('打开')
    const added = root.appendChild(document.createElement('strong'))
    added.textContent = '打开'
    await flushPromises()
    expect([button.textContent, added.textContent]).toEqual(['3 selected', 'Open'])
    expect(root.querySelector('span')!.textContent).toBe('打开打开')
    // Already translated content still needs restoring when moved into an ignored container.
    root.querySelector('pre')!.append(added)
    await setLocale('zh-CN', false)
    expect([button.textContent, button.title, button.getAttribute('aria-label')]).toEqual(['已选 3 项', '自定义', '打开'])
    expect(input.hasAttribute('placeholder')).toBe(false)
    expect(added.textContent).toBe('打开')
  } finally {
    stop()
  }
})

it.each(['active', 'switched', 'closed'])('handles a failed page catalog when %s', async state => {
  const preference = 'kejilion-panel-locale'
  const previous = localStorage.getItem(preference)
  let fail!: (error: Error) => void
  const delayed = new Promise<PhraseCatalog>((_, reject) => { fail = reject })
  const wrapper = mount({
    setup() {
      usePhraseCatalog(async locale => locale === 'en-US' ? delayed : [['打开', '打開']])
      return () => null
    },
  })
  try {
    await setLocale('en-US', false)
    await flushPromises()
    if (state === 'switched') await setLocale('zh-TW', false)
    if (state === 'closed') wrapper.unmount()
    fail(new Error('offline'))
    await flushPromises()
    const expected = state === 'active' ? 'zh-CN' : state === 'switched' ? 'zh-TW' : 'en-US'
    expect(getLocale()).toBe(expected)
    expect(document.documentElement.lang).toBe(expected)
    expect(localStorage.getItem(preference)).toBe(previous)
    if (state === 'active') expect(t('route.overview')).toBe('概览')
    if (state === 'switched') expect(translatePhrase('打开')).toBe('打開')
  } finally {
    if (state !== 'closed') wrapper.unmount()
  }
})

it('discards a stale catalog after a language switch and releases the active one on unmount', async () => {
  let resolve!: (entries: PhraseCatalog) => void
  const delayed = new Promise<PhraseCatalog>(done => { resolve = done })
  const wrapper = mount({
    setup() {
      usePhraseCatalog(async locale => locale === 'en-US' ? delayed : [['打开', '打開']])
      return () => null
    },
  })
  await setLocale('en-US', false)
  await setLocale('zh-TW', false)
  await flushPromises()
  resolve([['打开', 'Open']])
  await flushPromises()
  expect(translatePhrase('打开')).toBe('打開')
  wrapper.unmount()
  expect(translatePhrase('打开')).toBe('打开')
})

it('updates rendered phrases when a catalog arrives and when the last copy leaves', async () => {
  const view = mount({ setup: () => () => phrase('打开') })
  const first = registerPhraseCatalog([['打开', 'Open']])
  const second = registerPhraseCatalog([['打开', 'Open']])
  first()
  await flushPromises()
  expect(view.text()).toBe('Open')
  second()
  await flushPromises()
  expect(view.text()).toBe('打开')
  view.unmount()
})

it('loads only the selected column for an active page, then restores its source text', async () => {
  const view = mount({
    setup() {
      usePhraseCatalog('SettingsView')
      return () => phrase('全部设置')
    },
  })
  expect(view.text()).toBe('全部设置')
  await setLocale('en-US', false)
  await vi.waitFor(() => expect(view.text()).toBe('All settings'))
  expect(translatePhrase('全部应用')).toBe('全部应用')
  await setLocale('zh-TW', false)
  await vi.waitFor(() => expect(view.text()).toBe('全部設定'))
  await setLocale('zh-CN', false)
  expect(view.text()).toBe('全部设置')
  view.unmount()
})
