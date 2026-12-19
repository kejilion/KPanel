// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { countryFlagURL } from '@/lib/countryFlags'
import CountryFlagIcon from './CountryFlagIcon.vue'

it('uses a bundled flag and never restores an old source after the location changes', async () => {
  const wrapper = mount(CountryFlagIcon, { props: { countryCode: ' jp ', label: 'Japan' } })
  await wrapper.setProps({ countryCode: 'CN', label: 'China' })
  await vi.dynamicImportSettled()
  const image = wrapper.get('img')
  expect(image.attributes('alt')).toBe('China国旗')
  expect(image.attributes('src')).toBe(await countryFlagURL('cn'))
  expect(image.attributes('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/)
  await wrapper.setProps({ countryCode: '../jp' })
  expect(wrapper.find('img').exists()).toBe(false)
  wrapper.unmount()
})

it('preserves regional flags and ignores missing asset names', async () => {
  expect(await countryFlagURL('GB-SCT')).toContain('data:image/svg+xml')
  expect(await countryFlagURL('constructor')).toBe('')
})
