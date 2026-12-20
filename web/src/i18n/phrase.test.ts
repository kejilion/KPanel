import { beforeEach, describe, expect, it } from 'vitest'
import {
  registerPhraseCatalog,
  resetPhraseLocalizationForTest,
  translatePhrase,
} from './phrase'

describe('route phrase localization', () => {
  beforeEach(() => {
    resetPhraseLocalizationForTest()
  })

  it('translates exact and parameterized phrases', () => {
    const unregister = registerPhraseCatalog([
      ['应用市场', 'App marketplace'],
      ['已选择 {0} 项', '{0} selected'],
    ])
    expect(translatePhrase('应用市场')).toBe('App marketplace')
    expect(translatePhrase('  已选择 3 项 ')).toBe('  3 selected ')
    unregister()
    expect(translatePhrase('应用市场')).toBe('应用市场')
  })

  it('keeps literal punctuation, dollar signs, repeated registrations and pattern precedence', () => {
    const entries = [['清理', '$&'], ['{0} 项', 'total: {0}'], ['[已选] {0} 项', 'picked {0}']] as const
    const remove = registerPhraseCatalog(entries)
    const removeAgain = registerPhraseCatalog(entries)
    remove()
    remove()
    expect(translatePhrase('\t清理\u3000')).toBe('\t$&\u3000')
    expect(translatePhrase('[已选] $& 项')).toBe('picked $&')
    removeAgain()
    expect(translatePhrase('[已选] 3 项')).toBe('[已选] 3 项')
  })

  it('keeps overlapping windows independent when registrations close out of order', () => {
    const first = [['设置', 'First'], ['选择 {0}', 'pick {0}']] as const
    const close = registerPhraseCatalog(first)
    const middle = registerPhraseCatalog([['设置', 'Second'], ['选择 {0}', 'select {0}']])
    const last = registerPhraseCatalog(first)
    expect(translatePhrase('设置')).toBe('First')
    expect(translatePhrase('选择 5')).toBe('pick 5')
    close()
    expect(translatePhrase('设置')).toBe('First')
    expect(translatePhrase('选择 5')).toBe('select 5')
    last()
    expect(translatePhrase('设置')).toBe('Second')
    middle()
    expect(translatePhrase('设置')).toBe('设置')
    expect(translatePhrase('选择 5')).toBe('选择 5')
  })

  it('keeps unknown business and third-party text unchanged', () => {
    expect(translatePhrase('container exited: 权限不足')).toBe('container exited: 权限不足')
  })

  it('keeps command examples unchanged even when a catalog documents them', () => {
    registerPhraseCatalog([
      ['k typecho <域名>', 'k typecho <域名>'],
    ])
    expect(translatePhrase('k typecho <域名>')).toBe('k typecho <域名>')
  })
})
