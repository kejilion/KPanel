import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = readFileSync(new URL('./OverviewView.vue', import.meta.url), 'utf8')
const systemCenterSource = readFileSync(new URL('./SystemCenterView.vue', import.meta.url), 'utf8')
const systemLogsSource = readFileSync(new URL('../components/overview/SystemLogsDialog.vue', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8')
const desktopStyles = readFileSync(new URL('../styles/desktop.css', import.meta.url), 'utf8')

describe('OverviewView service status layout', () => {
  it('preserves title, status and detail card rows with script descriptions only in the dialog', () => {
    expect(styles).toMatch(/\.system-center-grid \.system-tool small\s*\{[^}]*white-space:\s*normal;[^}]*overflow:\s*visible;/)
    expect(source).not.toContain('<small>{{ phrase(tool.description) }}</small>')
    expect(source).not.toContain('<small v-if="toolObservedAt(tool)">')
    expect(source).toContain(':description="selectedTool ? phrase(selectedTool.description) : \'\'"')
    expect(source.match(/:title="toolObservedAt\(tool\)"/g)).toHaveLength(2)
    expect(source.match(/:aria-busy="loadingDialog === tool.id \|\| toolReadState\(tool\) === 'loading'"/g)).toHaveLength(2)
  })
  it('gates the complete overview body together, keeping its original section order', () => {
    expect(source).toContain('<template v-if="contentReady">')
    const selectors = ['class="realtime-monitoring"', 'class="overview-grid"', 'class="panel-card panel-card--resource-overview"', 'class="panel-card overview-system-management"']
    const positions = selectors.map((selector) => source.indexOf(selector))
    expect(positions.every((position) => position > source.indexOf('<template v-if="contentReady">'))).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })
  it('uses an explicit details wrapper instead of styling every service item span', () => {
    expect(source).toContain('<span class="service-item__details">')
    expect(styles).toMatch(/\.service-item__details\s*\{[^}]*display:\s*grid;/)
    expect(styles).not.toContain('.service-item > span:not(.service-item__icon)')
  })

  it('places the process manager beside monitoring history without adding sidebar navigation', () => {
    expect(source).toContain('class="realtime-monitoring__actions"')
    expect(source).toContain('to="/processes"')
    expect(source.indexOf('to="/processes"')).toBeLessThan(source.indexOf('to="/monitoring"'))
    expect(styles).toMatch(/\.realtime-monitoring__actions\s*\{[^}]*display:\s*flex;/)
  })

  it('keeps the real-time monitoring icon square when the header row is constrained', () => {
    expect(styles).toMatch(/\.realtime-monitoring__icon\s*\{[^}]*width:\s*36px;[^}]*height:\s*36px;[^}]*flex:\s*0 0 36px;/)
  })

  it('keeps resource dialogs on the overview route and preserves the read-only DNS fact', () => {
    expect(source).toContain("title: '网络与流量'")
    expect(source).toContain('<dt>DNS 地址</dt>')
    expect(source).toContain('v-for="[id, dialog] in openedDialogs"')
    expect(source).toContain(':open="selectedResourceDialog === id"')
    expect(source).toContain("id === 'port-usage' ? {} : { writable: resourceCapability(id, 'write').enabled }")
    for (const name of [
      'HostsManager', 'CronManager', 'NetworkInterfaces', 'FirewallManager', 'PortUsage',
      'TrafficShutdown', 'AccountManagement', 'SSHDefense', 'SystemTuning', 'SystemPackages',
      'DiskPartition', 'SystemServices', 'SystemLogs', 'VirusScan',
    ]) {
      expect(source).toContain(`import('@/components/overview/${name}Dialog.vue')`)
    }
  })

  it('gives the longer application summary its own full-width detail row', () => {
    expect(source).toContain('class="resource-summary__item resource-summary__item--stacked"')
    expect(styles).toMatch(
      /\.resource-summary__item--stacked\s*\{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\);/,
    )
    expect(styles).toMatch(
      /\.resource-summary__item--stacked > \.resource-summary__icon\s*\{[^}]*grid-row:\s*1 \/ span 2;/,
    )
    expect(styles).toMatch(
      /\.resource-summary__item--stacked > em\s*\{[^}]*grid-column:\s*2;[^}]*word-break:\s*keep-all;/,
    )
  })

  it('replaces overview management with six common tools while preserving the full system center', () => {
    expect(source).toContain("const overviewSystemToolIDs = ['swap', 'ssh-port', 'dns', 'ip-preference', 'bbr', 'system-tuning']")
    expect(source).toContain('<template v-if="props.systemCenterOnly">')
    expect(source).toContain('v-else')
    expect(source).toContain('class="panel-card overview-system-management"')
    expect(source).toContain('class="overview-system-grid"')
    expect(source).toContain('class="button button--secondary button--small overview-system-management__more"')
    expect(source).toContain('to="/system"')
    expect(source).toContain('@click="rememberViewportBeforeSystemCenter"')
    expect(source).toContain('ref="overviewSystemSection"')
    expect(source).toContain("overviewSystemSection.value?.scrollIntoView({ block: 'start' })")
    expect(source).not.toContain('class="system-center-entry"')
    expect(source).toContain('v-for="section in systemCenterSections"')
    expect(source).toContain("title: '日常维护'")
    expect(source).toContain("title: '基础配置'")
    expect(source).toContain("title: '登录与安全'")
    expect(source).toContain("title: '网络与流量'")
    expect(source).toContain("title: '性能优化'")
    expect(source).toContain('<h2 id="system-center-danger-title">危险操作</h2>')
    expect(source).toContain('v-if="tool.recommended" class="system-tool__recommend">推荐</span>')
    expect(source).not.toContain('<h2>基础系统设置</h2>')
    expect(source).not.toContain('<h2>网络工具</h2>')
    expect(source).toContain("id: 'system-logs'")
    expect(source).toContain("capability: 'system.logs.read'")
    expect(source).toContain("capability: 'system.packages.read'")
    expect(systemCenterSource).toContain('<OverviewView system-center-only />')
    expect(styles).toMatch(/\.overview-system-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/)
    expect(styles).toMatch(/\.system-center-grid\s*\{[^}]*grid-template-columns:\s*repeat\(4,/)
    expect(desktopStyles).toMatch(
      /@container desktop-window \(max-width: 980px\)[\s\S]*?\.desktop-window__body \.system-center-grid\s*\{[^}]*repeat\(3,/,
    )
  })

  it('keeps port addresses readable and confines long raw output to its details panel', () => {
    const dialog = readFileSync(new URL('../components/overview/PortUsageDialog.vue', import.meta.url), 'utf8')
    const sizes = [...dialog.matchAll(/font-size:\s*(\d+)px/g)].map((match) => Number(match[1]))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12)
    expect(dialog).toMatch(/\.port-usage-item code\s*\{[^}]*font-size: 13px/)
    expect(dialog).toMatch(/\.port-usage-list\s*\{[^}]*overflow-wrap: anywhere/)
    expect(dialog).toMatch(/\.port-usage-item__details code\s*\{[^}]*overflow: auto/)
  })

  it('keeps system logs readable and responsive at tablet and narrow mobile widths', () => {
    const fontSizes = [...systemLogsSource.matchAll(/font-size:\s*(\d+)px/g)].map((match) => Number(match[1]))
    expect(Math.min(...fontSizes)).toBeGreaterThanOrEqual(12)
    expect(systemLogsSource).toMatch(/@media \(max-width: 768px\)/)
    expect(systemLogsSource).toMatch(/@media \(max-width: 520px\)/)
    expect(systemLogsSource).toMatch(/\.system-log-source-switch\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,/)
    expect(systemLogsSource).toMatch(/@media \(max-width: 768px\)[\s\S]*?\.system-log-source-switch\s*\{[^}]*repeat\(2,/)
    expect(systemLogsSource).toContain('tabindex="0"')
    expect(systemLogsSource).toContain('var(--surface-subtle)')
    expect(systemLogsSource).toContain('var(--text-soft)')
    expect(styles).toMatch(/\.system-center-grid \.system-tool > strong\s*\{[^}]*font-size:\s*14px/)
    expect(styles).toMatch(/\.system-center-grid \.system-tool small\s*\{[^}]*font-size:\s*13px/)
    expect(styles).toMatch(/\.system-tool__state\s*\{[^}]*font-size:\s*12px/)
  })
})
