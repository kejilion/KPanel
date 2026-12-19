import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'
import english from '@/i18n/pages/shared/phrases.json?locale=en-US'
import { registerPhraseCatalog } from '@/i18n/phrase'
import DnsResolutionGuide from './DnsResolutionGuide.vue'

describe('DnsResolutionGuide', () => {
  it('renders copyable A and AAAA targets with official console links', async () => {
    const html = await renderToString(
      createSSRApp(DnsResolutionGuide, {
        ipv4: '203.0.113.10',
        ipv6: '2001:db8::10',
        compact: true,
      }),
    )

    expect(html).toContain('203.0.113.10')
    expect(html).toContain('2001:db8::10')
    expect(html).toContain('https://dash.cloudflare.com/')
    expect(html).toContain('https://dns.console.aliyun.com/')
    expect(html).toContain('https://console.cloud.tencent.com/cns')
    expect(html).toContain('https://console.huaweicloud.com/dns/')
  })

  it('identifies the English DNS providers next to their own console links', async () => {
    const release = registerPhraseCatalog(english)
    try {
      const html = await renderToString(createSSRApp(DnsResolutionGuide))
      const links = html.split('</a>')
      expect(links.find(link => link.includes('https://console.cloud.tencent.com/cns'))).toContain('Tencent Cloud')
      expect(links.find(link => link.includes('https://console.huaweicloud.com/dns/'))).toContain('Huawei Cloud')
    } finally {
      release()
    }
  })

  it('explains how to recover when the public address is unavailable', async () => {
    const html = await renderToString(createSSRApp(DnsResolutionGuide))
    expect(html).toContain('暂未识别本机公网 IP')
  })
})
