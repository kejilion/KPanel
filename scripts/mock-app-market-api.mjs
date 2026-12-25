import { mockMusic } from './mock-music.mjs'
import { handleMockVirtualMachines } from './mock-virtual-machines.mjs'
import { mockBrowserComponent } from './mock-browser-component.mjs'
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { mockSiteMonitoring } from './mock-site-monitoring.mjs'
import { mockMonitoringHistory } from './mock-monitoring-history.mjs'
import { mockBackups } from './mock-backups.mjs'
import { mockEditorFiles, handleMockEditor } from './mock-file-editor.mjs'
import { mockOfficeFiles, handleMockOffice } from './mock-office.mjs'
import { mockShareThemes, activeShareTheme } from './mock-share-themes.mjs'
import { mockScenePacks } from './mock-scene-packs.mjs'
import { mockDesktopWallpapers } from './mock-desktop-wallpapers.mjs'
import { mockGallery, mockGalleryRootEntries } from './mock-gallery.mjs'
import { mockOffers } from './mock-offers.mjs'
import { handleMockSystemServices } from './mock-system-services.mjs'
import { mockTutorials } from './mock-tutorials.mjs'
import { mockArchiveFiles, mockArchiveZIP } from './mock-archive-download.mjs'
import { handleMockSiteAccess, mockCreatedSiteAccess } from './mock-site-access.mjs'
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mockPort = Number.parseInt(process.env.KPANEL_MOCK_API_PORT || '8080', 10)
if (!Number.isInteger(mockPort) || mockPort < 1024 || mockPort > 65535) {
  throw new Error('KPANEL_MOCK_API_PORT must be an integer between 1024 and 65535')
}
const catalog = JSON.parse(await readFile(join(root, 'internal', 'appmarket', 'catalog.json'), 'utf8'))
const legacy = JSON.parse(await readFile(join(root, 'internal', 'appmarket', 'legacy-apps.json'), 'utf8'))
const mockNewApp = catalog.apps.find((app) => app.token === 'speedtest')
if (mockNewApp) mockNewApp.addedAt = new Date().toISOString().slice(0, 10)
// A user-authored ~/apps-local config, as the agent appends it after the official catalog.
catalog.categories.push({ key: 'local', zh: '本地应用', zh_tw: '本地應用', en: 'Local apps' })
catalog.apps.push({
  id: 'local-my-notes', source: 'local', token: 'my-notes', slug: 'my-notes',
  name_zh: '我的笔记服务', name_en: '我的笔记服务', desc_zh: '自建的 Markdown 笔记服务', desc_en: '自建的 Markdown 笔记服务',
  cat: 'local', url: 'https://example.com/my-notes', icon: '/app-icons/thirdparty-default.svg', iconSha256: '',
}, {
  id: 'local-my-blog', source: 'local', token: 'my-blog', slug: 'my-blog',
  name_zh: '我的博客', name_en: '我的博客', desc_zh: '已在本机安装验证的博客', desc_en: '已在本机安装验证的博客',
  cat: 'local', url: '', icon: '/app-icons/thirdparty-default.svg', iconSha256: '',
})
// Stateful ~/apps-local documents behind the app market editor.
function mockLocalConfig(token, name, port) {
  return `local app_id="${token}"
local app_name="${name}"
local docker_name="${token}"
local docker_port="${port}"

docker_app_install() {
	mkdir -p /home/docker/${token}
}

docker_app_update() {
	true
}

docker_app_uninstall() {
	rm -rf /home/docker/${token}
}

docker_app_plus
`
}
const mockLocalApps = new Map([
  ['my-notes', { content: mockLocalConfig('my-notes', '我的笔记服务', 8081), revision: 1, icon: null }],
  ['my-blog', { content: mockLocalConfig('my-blog', '我的博客', 8082), revision: 1, icon: null }],
])
const legacyByNumber = new Map(legacy.apps.map((item) => [item.num, item]))
const installed = new Map([
  ['speedtest', { state: 'running', direct: true }],
  ['it-tools', { state: 'running', direct: false }],
  ['openlist', { state: 'running', direct: true }],
  ['n8n', { state: 'exited', direct: false }],
  ['frps', { state: 'running', direct: true }],
  ['frpc', { state: 'exited', direct: true }],
  ['my-blog', { state: 'running', direct: true }],
])
// Opt-in so existing previews keep their installed-app baseline.
if (process.env.KPANEL_MOCK_SELF_APP === '1') installed.set('kpanel', { state: 'running', direct: true })
const mockCreatedSites = []
let mockPanelAccess = {
  allowIpHosts: true,
  requestTls: false,
  requestProxyHttps: false,
  requestIpHost: true,
  selfSignedTls: { enabled: false },
}
const appJobs = new Map()
const diagnosticJobs = new Map()
let mockAutomaticUpdateRevision = 1
let mockAutomaticUpdate = {
  available: true,
  enabled: false,
  state: 'disabled',
  channel: 'stable',
  canInstall: false,
  installRequested: false,
  schedule: 'daily-04:00-local',
  observationHours: 24,
  currentVersion: '1.17.0',
  candidateVersion: '',
  candidateImageDigest: '',
  resourceVersion: mockRevision(501),
}
let mockAppearanceRevision = 700
let mockAppearance = {
  configured: false,
  resourceVersion: mockRevision(mockAppearanceRevision),
  theme: 'system',
  colors: null,
  wallpaper: 'classic',
  classicLevel: 'off',
}
let domainSiteDeleted = false
let siteCertificateReplaced = false
const mockSharedImage = await readFile(join(root, 'web', 'public', 'wallpapers', 'kpanel-desktop.webp'))
const mockFileVersion = `sha256:${'a'.repeat(64)}`
const mockRemoteDownloadJobs = new Map()
const mockArchiveJobs = new Map()
let mockArchiveCounter = 0
// Explicitly simulated Docker update states for the local feature preview.
const mockDockerUpdateContainers = ['current', 'available', 'fixed', 'unavailable'].map((status, index) => ({
  id: String(index + 1).repeat(64), name: `mock-${status}`, image: status === 'fixed' ? `redis@sha256:${'f'.repeat(64)}` : `redis:${index + 5}`,
  state: 'running', status: 'Mock · running', access: 'managed', consistency: 'synced',
  ports: [], networks: ['bridge'], mounts: [], labels: {}, allowedActions: ['logs', 'stats'],
  resourceVersion: `sha256:${String(index + 5).repeat(64)}`, mockUpdateStatus: status,
  mockProfile: { cpu: 0.3 + index * 0.4, memory: 0.02 + index * 0.01, pids: 3 + index },
}))
// Explicitly simulated containers for the Docker management/monitoring view.
// Ids use only the digits 1-4 so the update-check route below also accepts them.
const mockRunningActions = ['logs', 'stats', 'exec', 'access', 'restart', 'pause', 'stop', 'remove']
const mockDockerMonitorContainers = [
  ['kejilion-panel', 'kpanel', 'kejilion-panel', 'ghcr.io/kjlion/kejilion-panel@sha256:b4e1', 'running', 'Up 3 days', 0.9, 0.12, 21],
  ['mysql', 'web', 'mysql', 'mysql:8.4', 'running', 'Up 6 days', 4.2, 0.46, 38],
  ['nginx', 'web', 'nginx', 'nginx:alpine', 'running', 'Up 6 days', 1.6, 0.04, 5],
  ['php', 'web', 'php', 'kjlion/php:fpm-alpine', 'running', 'Up 6 days', 12.4, 0.21, 9],
  ['php74', 'web', 'php74', 'kjlion/php:7.4-fpm-alpine', 'running', 'Up 6 days', 38.7, 0.33, 9],
  ['redis', 'web', 'redis', 'redis:7-alpine', 'running', 'Up 6 days', 0.4, 0.02, 4],
  ['legacy-worker', '', '', 'registry.example.com/legacy/worker:2.1', 'exited', 'Exited (0) 2 days ago', 0, 0, 0],
].map(([name, project, service, image, state, status, cpu, memory, pids], index) => ({
  id: `${'1234'.repeat(15)}${'1234'[index % 4]}${'1234'[Math.floor(index / 4)]}21`,
  name, image, state, status, access: 'managed', consistency: 'synced',
  composeProject: project || undefined, composeService: service || undefined,
  ports: [], networks: [project ? `${project}_default` : 'bridge'], mounts: [], labels: {},
  allowedActions: state === 'running' ? mockRunningActions : ['start', 'remove'],
  resourceVersion: `sha256:${String(index + 1).repeat(64)}`, mockUpdateStatus: 'current',
  mockProfile: { cpu, memory, pids },
}))
const mockDockerContainers = [...mockDockerUpdateContainers, ...mockDockerMonitorContainers]
const mockDockerComposeProjects = new Map([...new Set(mockDockerContainers.map(item => item.composeProject).filter(Boolean))].map(name => {
  const items = mockDockerContainers.filter(item => item.composeProject === name)
  const workingDirectory = name === 'web' ? '/home/web' : `/home/docker/${name}`
  return [name, { name, workingDirectory,
    configFiles: [{ path: `${workingDirectory}/docker-compose.yml`, name: 'docker-compose.yml',
      source: `services:\n${items.map(item => `  ${item.composeService}:\n    image: ${item.image}\n    restart: always\n`).join('')}` }],
    services: items.map(item => item.composeService), resourceVersion: `sha256:${'5'.repeat(64)}` }]
}))
const mockDockerJobs = new Map()
let mockDockerJobCounter = 0
// Named volumes the demo containers mount, so volume batch deletion has
// in-use entries to skip (mounted by a running and by a stopped container).
const mockDockerVolumeMounts = { mysql: 'web_mysql-data', redis: 'web_redis-data', 'legacy-worker': 'legacy-cache' }
for (const item of mockDockerMonitorContainers) {
  const volume = mockDockerVolumeMounts[item.name]
  if (volume) item.mounts = [{ type: 'volume', name: volume, source: `/var/lib/docker/volumes/${volume}/_data`, destination: '/data' }]
}
// One explicit failure per resource kind so a batch shows partial success.
const mockDockerContainerFailures = new Map([['legacy-worker', { action: 'start', title: 'Mock · 容器启动失败：宿主机端口 8080 已被占用' }]])
const mockDockerImageCreated = Math.floor(Date.parse('2026-09-20T08:00:00Z') / 1000)
let mockDockerResourceRevision = 900
const mockDockerImages = [
  ['ghcr.io/kjlion/kejilion-panel:1.25.0', 'ghcr.io/kjlion/kejilion-panel@sha256:b4e1', 41_943_040],
  ['mysql:8.4', '', 602_931_200], ['nginx:alpine', '', 52_428_800], ['kjlion/php:fpm-alpine', '', 141_557_760],
  ['kjlion/php:7.4-fpm-alpine', '', 133_169_152], ['redis:7-alpine', '', 41_943_040],
  ['registry.example.com/legacy/worker:2.1', '', 214_958_080], ['redis:5', '', 115_343_360], ['redis:6', '', 117_440_512],
  ['redis:7', '', 121_634_816], ['redis:8', '', 125_829_120], ['node:20-alpine', '', 136_314_880],
  ['postgres:16', '', 451_936_256], ['busybox:latest', '', 4_404_019], ['', '', 98_566_144],
].map(([tag, digest, sizeBytes], index) => ({
  id: `sha256:${(index + 10).toString(16).padStart(2, '0').repeat(32)}`,
  repoTags: tag ? [tag] : [], repoDigests: digest ? [digest] : [], createdAt: mockDockerImageCreated - index * 86_400,
  sizeBytes, containers: -1, resourceVersion: mockRevision(++mockDockerResourceRevision),
}))
const mockDockerNetworks = ['bridge', 'host', 'none', 'web_default', 'kpanel_default', 'old-app_default', 'staging_default', 'test-net']
  .map((name, index) => ({
    id: (index + 160).toString(16).repeat(22).slice(0, 64), name,
    driver: name === 'host' ? 'host' : name === 'none' ? 'null' : 'bridge', scope: 'local',
    createdAt: '2026-09-01T00:00:00Z', containerCount: 0, resourceVersion: mockRevision(++mockDockerResourceRevision),
  }))
const mockDockerVolumes = ['web_mysql-data', 'web_redis-data', 'legacy-cache', 'old-app_data', 'tmp-build-cache', 'n8n_data', '3f2a9c'.repeat(10) + '4e1d']
  .map(name => ({ name, driver: 'local', mountpoint: `/var/lib/docker/volumes/${name}/_data`, scope: 'local',
    createdAt: '2026-09-01T00:00:00Z', resourceVersion: mockRevision(++mockDockerResourceRevision) }))
function mockImageUsers(image, states = ['running', 'paused', 'restarting']) {
  return mockDockerContainers.filter(item => states.includes(item.state) &&
    (image.repoTags.includes(item.image) || image.repoDigests.includes(item.image)))
}
// Mirrors Docker's own refusals; anything else succeeds after a short delay.
function mockDockerTaskEffect(input) {
  if (input.action === 'image_remove') {
    const index = mockDockerImages.findIndex(item => item.id === input.target)
    const users = index >= 0 ? mockImageUsers(mockDockerImages[index]) : []
    if (users.length) return { failure: `Mock · conflict: unable to delete image (cannot be forced) - image is being used by running container ${users[0].name}` }
    if (index >= 0) mockDockerImages.splice(index, 1)
    return { message: 'Mock · 镜像已删除' }
  }
  if (input.action === 'image_pull') {
    if (input.image.startsWith('registry.example.com/')) return { failure: 'Mock · 拉取失败：registry.example.com 连接超时' }
    const image = mockDockerImages.find(item => item.repoTags.includes(input.image))
    if (image) Object.assign(image, { createdAt: Math.floor(Date.now() / 1000), resourceVersion: mockRevision(++mockDockerResourceRevision) })
    return { message: `Mock · 已拉取 ${input.image}` }
  }
  if (input.action === 'network_remove') {
    const index = mockDockerNetworks.findIndex(item => item.id === input.target)
    const network = mockDockerNetworks[index]
    if (network && ['bridge', 'host', 'none'].includes(network.name)) return { failure: `Mock · ${network.name} is a pre-defined network and cannot be removed` }
    if (network && mockDockerContainers.some(item => item.state === 'running' && item.networks.includes(network.name))) {
      return { failure: `Mock · error while removing network: network ${network.name} has active endpoints` }
    }
    if (index >= 0) mockDockerNetworks.splice(index, 1)
    return { message: 'Mock · 网络已删除' }
  }
  if (input.action === 'volume_remove') {
    const index = mockDockerVolumes.findIndex(item => item.name === input.target)
    if (mockDockerContainers.some(item => item.mounts.some(mount => mount.name === input.target))) return { failure: 'Mock · volume is in use' }
    if (index >= 0) mockDockerVolumes.splice(index, 1)
    return { message: 'Mock · 存储卷已删除' }
  }
  return { failure: 'Mock · 未模拟的 Docker 任务' }
}
function mockDockerTaskVersionMatches(input) {
  const list = input.action === 'image_remove' ? mockDockerImages : input.action === 'network_remove' ? mockDockerNetworks
    : input.action === 'volume_remove' ? mockDockerVolumes : undefined
  if (!list) return true
  const item = list.find(candidate => (candidate.id || candidate.name) === input.target || candidate.name === input.target)
  return Boolean(item) && item.resourceVersion === input.expectedResourceVersion
}
const mockContainerAllowedActions = {
  running: mockRunningActions,
  paused: ['logs', 'stats', 'access', 'unpause', 'restart', 'stop', 'remove'],
  exited: ['logs', 'start', 'remove'],
}
function materializeMockDockerJob(record) {
  if (record.job.status === 'queued' && Date.now() - record.created >= (record.delay || 600)) {
    const outcome = record.apply()
    Object.assign(record.job, outcome.failure
      ? { status: 'failed', stage: 'failed', progress: 100, message: outcome.failure, finishedAt: new Date().toISOString() }
      : { status: 'succeeded', stage: 'completed', progress: 100, message: outcome.message, finishedAt: new Date().toISOString() })
  }
  return record.job
}
const mockDockerStatsStartedAt = Date.now()
function mockDockerStats(item) {
  const profile = item.mockProfile
  if (!profile || item.state !== 'running') return undefined
  const now = Date.now()
  const seconds = (now - mockDockerStatsStartedAt) / 1000
  const wave = (period, phase) => 0.5 + 0.5 * Math.sin(seconds / period + phase)
  const limit = 2 * 1024 ** 3
  const memoryBytes = Math.round(profile.memory * 1024 ** 3 * (0.92 + 0.08 * wave(17, item.name.length)))
  const cpuPercent = Math.max(0, +(profile.cpu * (0.55 + 0.9 * wave(5, item.name.length * 2))).toFixed(2))
  return {
    containerId: item.id, cpuPercent, memoryBytes, memoryLimitBytes: limit,
    memoryPercent: +(memoryBytes / limit * 100).toFixed(2),
    networkRxBytes: Math.round(seconds * (3_000 + profile.cpu * 900)), networkTxBytes: Math.round(seconds * (1_400 + profile.cpu * 500)),
    blockReadBytes: Math.round(seconds * profile.memory * 40_000), blockWriteBytes: Math.round(seconds * (2_000 + profile.cpu * 7_000)),
    pids: profile.pids, collectedAt: new Date(now).toISOString(),
  }
}
// Equivalent `docker run` options per demo container, shaped like the Agent's
// run-command response: secrets, Compose membership, extra networks and
// settings docker run cannot express are all represented.
function mockDockerRunCommand(item) {
  const option = (flag, value) => value === undefined ? { flag } : { flag, value }
  const base = [option('-d'), option('--name', item.name)]
  const network = item.composeProject ? [option('--network', `${item.composeProject}_default`), option('--network-alias', item.composeService)] : []
  const byName = {
    mysql: { options: [...base, option('--restart', 'always'), ...network, option('-p', '127.0.0.1:3306:3306'),
      option('-v', '/home/web/mysql:/var/lib/mysql'), option('-e', 'TZ=Asia/Shanghai'),
      option('-e', 'MYSQL_ROOT_PASSWORD=kpanel-demo-root'), option('-e', 'MYSQL_DATABASE=wordpress'),
      option('--log-opt', 'max-size=20m')], command: ['--character-set-server=utf8mb4'] },
    nginx: { options: [...base, option('--restart', 'always'), ...network, option('-p', '80:80'), option('-p', '443:443'),
      option('-p', '443:443/udp'), option('-v', '/home/web/nginx.conf:/etc/nginx/nginx.conf:ro'),
      option('-v', '/home/web/conf.d:/etc/nginx/conf.d'), option('-v', '/home/web/certs:/etc/nginx/certs'),
      option('-v', '/home/web/html:/var/www/html'), option('-e', 'TZ=Asia/Shanghai')], command: [] },
    redis: { options: [...base, option('--restart', 'always'), ...network, option('-v', '/home/web/redis:/data'),
      option('--memory', '256m')], command: ['redis-server', '--appendonly', 'yes', '--requirepass', 'kpanel-demo-redis'] },
    'legacy-worker': { options: [...base, option('--hostname', 'worker'), option('--restart', 'on-failure:5'),
      option('-p', '9000-9002:9000-9002'), option('-v', 'worker-data:/srv/data'), option('--tmpfs', '/run:size=64m'),
      option('-e', 'DATABASE_URL=postgres://worker:kpanel-demo-db@db.internal:5432/jobs'), option('-e', 'WORKERS=4'),
      option('--label', 'com.example.team=ops'), option('--cap-add', 'NET_ADMIN'), option('--cpus', '1.5'),
      option('--memory', '1g'), option('--add-host', 'host.docker.internal:host-gateway'), option('--init')],
      command: ['--queue', 'default', '--concurrency', '4'],
      networks: [{ name: 'monitoring', aliases: ['worker-metrics'] }], unsupported: ['--mac-address'] },
  }
  const detail = byName[item.name] || { options: [...base, option('--restart', 'unless-stopped'), ...network], command: [] }
  return {
    containerId: item.id, name: item.name, image: item.image,
    composeProject: item.composeProject, composeService: item.composeService,
    options: detail.options, command: detail.command, networks: detail.networks || [], unsupported: detail.unsupported || [],
    imageDefaults: item.mockUpdateStatus !== 'unavailable', collectedAt: new Date().toISOString(),
  }
}
let mockRemoteDownloadJobCounter = 0
const mockFiles = [
  ...mockEditorFiles,
  ...mockOfficeFiles,
  ...[
    ['large-share-demo.iso', 2 * 1024 ** 3],
    ['share-limit-demo.iso', 10 * 1024 ** 3 + 1],
  ].map(([name, sizeBytes]) => ({ name, path: `/${name}`, kind: 'file', sizeBytes,
    mime: 'application/octet-stream', mode: '-rw-r--r--', owner: 'demo', group: 'demo',
    modifiedAt: '2026-10-13T00:00:00Z', resourceVersion: mockFileVersion,
    editable: false, previewable: false })),
  ...[
    ['settings.json', true], ['report.csv', true], ['data.sqlite', false],
    ['slides.pptx', false], ['installer.deb', false], ['certificate.pem', true],
    ['recording.mp4', false], ['artifact.bin', false],
  ].map(([name, editable]) => ({ name, path: `/${name}`, kind: 'file', sizeBytes: 2048,
    mode: '-rw-r--r--', owner: 'root', group: 'root', modifiedAt: '2026-09-09T08:30:00Z',
    resourceVersion: mockFileVersion, editable, previewable: editable })),
  ...['website.zip', 'logs.tar.gz'].map(name => ({ name, path: `/${name}`, kind: 'file', mime: 'application/octet-stream', sizeBytes: 1826048, mode: '-rw-r--r--', owner: 'root', group: 'root', modifiedAt: '2026-09-09T08:30:00Z', resourceVersion: mockFileVersion, editable: false, previewable: false })),
  {
    name: 'kpanel-desktop.webp', path: '/kpanel-desktop.webp', kind: 'file', mime: 'image/webp',
    sizeBytes: mockSharedImage.length, mode: '-rw-r--r--', owner: 'root', group: 'root',
    modifiedAt: '2026-08-20T08:30:00Z', resourceVersion: mockFileVersion,
    editable: false, previewable: true,
  },
  {
    name: 'release-notes.md', path: '/release-notes.md', kind: 'file', mime: 'text/markdown',
    sizeBytes: 2846, mode: '-rw-r--r--', owner: 'deploy', group: 'deploy',
    modifiedAt: '2026-08-21T12:10:00Z', resourceVersion: `sha256:${'b'.repeat(64)}`,
    editable: true, previewable: true,
  },
  ...mockGalleryRootEntries,
  {
    name: 'backups', path: '/backups', kind: 'directory', sizeBytes: 4096,
    mode: 'drwxr-xr-x', owner: 'root', group: 'root', modifiedAt: '2026-08-19T03:20:00Z',
    resourceVersion: `sha256:${'c'.repeat(64)}`, editable: false, previewable: false,
  },
]
let mockFileShareCounter = 0
let mockFileShares = [
  {
    id: 'o'.repeat(22), path: '/archive/retired-release.iso', createdAt: '2026-08-01T09:00:00Z',
    linksAvailable: false,
  },
]
const mockShareTokens = new Map()
const diagnosticCatalog = {
  categories: [
    { id: 'core', name: 'KPanel 核心体检' },
    { id: 'access', name: 'IP 与解锁' },
    { id: 'network', name: '网络线路' },
    { id: 'hardware', name: '硬件性能' },
    { id: 'comprehensive', name: '综合评测' },
  ],
  items: [
    {
      id: 'native-comprehensive',
      category: 'core',
      name: 'KPanel 核心综合体检',
      description: '由 KPanel 原生探针完成 CPU、内存、硬盘、路由、延迟、测速和 IP 基础质量检测',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 3,
      impact: 'network',
    },
    {
      id: 'native-cpu',
      category: 'core',
      name: 'CPU 原生跑分',
      description: '固定时长本地运算，回显实际 CPU 吞吐',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'light',
    },
    {
      id: 'native-memory',
      category: 'core',
      name: '内存原生跑分',
      description: '受控内存复制吞吐测试',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'light',
    },
    {
      id: 'native-disk',
      category: 'core',
      name: '硬盘原生跑分',
      description: '受控临时文件顺序读写测试',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'intensive',
    },
    {
      id: 'native-route',
      category: 'core',
      name: '出口路由基础检测',
      description: '回显出口 ASN、地区和边缘节点',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'network',
    },
    {
      id: 'native-latency',
      category: 'core',
      name: '延迟原生检测',
      description: '多探测点回显平均延迟、抖动和失败率',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'network',
    },
    {
      id: 'native-speed',
      category: 'core',
      name: '网速原生测速',
      description: '固定体积下载与上传吞吐测试',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'network',
    },
    {
      id: 'native-ip-quality',
      category: 'core',
      name: 'IP 基础质量检测',
      description: '回显公网 IP、ASN、IPv4/IPv6 和反向解析',
      sourceUrl: '',
      provider: 'native',
      estimatedMinutes: 1,
      impact: 'network',
    },
    {
      id: 'chatgpt',
      category: 'access',
      name: 'ChatGPT 解锁检测',
      description: '检测当前出口 IP 的 ChatGPT 可用性',
      sourceUrl: 'https://cdn.jsdelivr.net/gh/missuo/OpenAI-Checker/openai.sh',
      estimatedMinutes: 2,
      impact: 'light',
    },
    {
      id: 'ip-quality',
      category: 'access',
      name: 'IP 质量体检',
      description: '检测 IP 风险、信誉、邮件与流媒体质量',
      sourceUrl: 'https://IP.Check.Place',
      estimatedMinutes: 8,
      impact: 'network',
    },
    {
      id: 'superspeed',
      category: 'network',
      name: 'SuperSpeed 三网测速',
      description: '执行国内三网节点带宽测试',
      sourceUrl: 'https://git.io/superspeed_uxh',
      estimatedMinutes: 15,
      impact: 'intensive',
    },
    {
      id: 'net-quality',
      category: 'network',
      name: '网络质量体检',
      description: '检测延迟、抖动、丢包和网络质量',
      sourceUrl: 'https://Net.Check.Place',
      estimatedMinutes: 10,
      impact: 'network',
    },
    {
      id: 'tcp-quality',
      category: 'network',
      name: 'TCP 重传探测',
      description: '检测 TCP 重传和连接质量',
      sourceUrl: 'https://raw.githubusercontent.com/ibsgss/TcpQuality/main/runTcpQuality.sh',
      estimatedMinutes: 10,
      impact: 'network',
    },
    {
      id: 'yabs',
      category: 'hardware',
      name: 'YABS 性能测试',
      description: '测试 CPU、磁盘与网络；无 Swap 时按脚本创建 1 GiB /swapfile',
      sourceUrl: 'https://yabs.sh',
      estimatedMinutes: 30,
      impact: 'intensive',
    },
    {
      id: 'nodequality',
      category: 'comprehensive',
      name: 'NodeQuality 综合测评',
      description: '运行 NodeQuality 节点质量综合测试',
      sourceUrl: 'https://run.NodeQuality.com',
      estimatedMinutes: 30,
      impact: 'intensive',
    },
  ],
}

const items = catalog.apps.map((app, index) => {
  const mapping = legacyByNumber.get(app.num) || {}
  const runtime = installed.get(app.token)
  const isStandard = app.source === 'thirdparty' || app.source === 'local' || mapping.usesDockerApp
  const isRunning = runtime?.state === 'running'
  const port = mapping.defaultPort || (app.token === 'kpanel' && runtime ? 8080 : 0)
  return {
    ...app,
    defaultPort: port,
    installPortConfigurable: Boolean(port && mapping.usesDockerApp),
    installer: 'kejilion',
    runtime: runtime
      ? {
          installed: true,
          state: runtime.state,
          status: isRunning ? 'Up 3 hours' : 'Exited (0) 20 minutes ago',
          containerId: (index + 1).toString(16).padStart(64, '0'),
          containerName: mapping.container || app.slug,
          image: mapping.image || `${app.slug}:latest`,
          ports: port
            ? [
                {
                  privatePort: app.token === 'it-tools' ? 80 : 8080,
                  publicPort: port,
                  ip: '0.0.0.0',
                  type: 'tcp',
                },
              ]
            : [],
          accessMode: runtime.direct ? 'direct' : 'domain_only',
          updateStatus: 'check_required',
          resourceVersion: `sha256:${'b'.repeat(64)}`,
          detectedBy: ['docker', 'appno'],
        }
      : {
          installed: false,
          state: 'not_installed',
          ports: [],
          accessMode: 'not_applicable',
          updateStatus: 'not_installed',
          detectedBy: [],
        },
    capabilities: {
      install: {
        enabled: !runtime,
        reason: runtime ? '应用已安装' : '',
      },
      start: { enabled: Boolean(runtime && !isRunning), reason: '当前状态不允许启动' },
      stop: { enabled: Boolean(runtime && isRunning), reason: '当前状态不允许停止' },
      restart: { enabled: Boolean(runtime && isRunning), reason: '当前状态不允许重启' },
      check_update: { enabled: Boolean(runtime) },
      update: { enabled: Boolean(runtime && isStandard) },
      uninstall: { enabled: Boolean(runtime && isStandard) },
      add_domain: { enabled: Boolean(runtime && port) },
      direct_access: { enabled: Boolean(runtime && isStandard) },
      manage: { enabled: Boolean(runtime && !isStandard) },
    },
  }
})

const inventory = {
  schemaVersion: 1,
  source: catalog.source,
  scriptSha256: legacy.scriptSha256,
  catalogMode: 'live',
  categories: catalog.categories,
  items,
  installed: installed.size,
  running: [...installed.values()].filter((item) => item.state === 'running').length,
  updateAvailable: 0,
  collectedAt: new Date().toISOString(),
}

function materializeJob(job) {
  if (job.native) return job.native
  const elapsed = Date.now() - job.created
  const progress = Math.min(100, Math.max(5, Math.floor(elapsed / 80)))
  return {
    id: job.id,
    appId: job.app.id,
    appName: job.app.name_zh,
    action: 'install',
    status: progress >= 100 ? 'succeeded' : 'running',
    stage: progress >= 100 ? 'completed' : progress < 30 ? 'runtime' : 'installing',
    progress,
    message: progress >= 100 ? '应用安装完成' : '正在执行 kejilion.sh 应用安装函数',
    logs: [
      'KPANEL_PROGRESS 5 正在校验端口与宿主机环境',
      progress >= 30 ? 'KPANEL_PROGRESS 30 正在执行 kejilion.sh 应用安装函数' : '',
    ].filter(Boolean),
    createdAt: new Date(job.created).toISOString(),
    startedAt: new Date(job.created + 100).toISOString(),
    ...(progress >= 100 ? { finishedAt: new Date().toISOString() } : {}),
  }
}

function materializeDiagnosticJob(job) {
  const elapsed = Date.now() - job.created
  const progress = Math.min(100, Math.max(10, Math.floor(elapsed / 80)))
  const native = job.check.provider === 'native'
  return {
    id: job.id,
    checkId: job.check.id,
    checkName: job.check.name,
    category: job.check.category,
    sourceUrl: job.check.sourceUrl,
    ...(job.check.provider ? { provider: job.check.provider } : {}),
    estimatedMinutes: job.check.estimatedMinutes,
    impact: job.check.impact,
    status: progress >= 100 ? 'succeeded' : 'running',
    stage: progress >= 100 ? 'completed' : 'running',
    progress,
    message: progress >= 100
      ? (native ? '原生体检完成，真实结果已汇总' : '体检完成，完整跑分结果已保存在任务日志')
      : (native ? 'KPanel 原生探针正在运行，结果将持续回显' : '第三方体检脚本正在运行，结果将持续写入日志'),
    logs: [
      `KPanel 体检：${job.check.name}`,
      ...(native ? ['检测引擎：KPanel Native Diagnostics v1'] : [`来源：${job.check.sourceUrl}`]),
      '',
      native ? '正在执行原生探针…' : '正在检测系统与网络环境…',
      progress >= 20 && native ? 'CPU：AMD EPYC 7B12 · 原生运算吞吐：1842 K ops/s' : '',
      progress >= 35 && native ? '内存复制吞吐：18.42 GiB/s · 测试块：32.00 MiB' : '',
      progress >= 50 && native ? '顺序写入：486.00 MiB/s · 顺序读取：1.12 GiB/s' : '',
      progress >= 65 && native ? '延迟：平均 38.24 ms · 抖动 7.81 ms · 丢包 0.0%' : '',
      progress >= 80 && native ? '测速：↓ 682.40 Mbps · ↑ 94.70 Mbps' : '',
      progress >= 90 && native ? '公网 IP：203.0.113.10 · ASN：AS64500 · IPv4 已连接 · IPv6 已连接' : '',
      progress >= 40 && !native ? '模拟数据：未执行第三方脚本或公网探测' : '',
      progress >= 100 && !native ? 'KPANEL_TEST_RESULT succeeded ' + job.check.id : '',
    ].filter((line) => line !== ''),
    ...(progress >= 100 && native
      ? {
          summary: {
            parser: 'kpanel-native-v1',
            dimensions: {
              performance: { metrics: [
                { key: 'cpu_model', value: 'AMD EPYC 7B12' },
                { key: 'cpu_cores', value: '4' },
                { key: 'cpu_score', value: '1842 KPS' },
                { key: 'memory_score', value: '18.42 GiB/s' },
                { key: 'disk_write', value: '486.00 MiB/s' },
                { key: 'disk_read', value: '1.12 GiB/s' },
              ] },
              route: { metrics: [{ key: 'path', value: 'AS64500 · SIN' }, { key: 'edge', value: 'SIN' }] },
              latency: { metrics: [
                { key: 'average', value: '38.24 ms' },
                { key: 'jitter', value: '7.81 ms' },
                { key: 'loss', value: '0.0%' },
              ] },
              speed: { metrics: [{ key: 'download', value: '682.40 Mbps' }, { key: 'upload', value: '94.70 Mbps' }] },
              ip: { metrics: [
                { key: 'public_ip', value: '203.0.113.10' },
                { key: 'asn', value: 'AS64500' },
                { key: 'country', value: 'CN' },
                { key: 'ipv4_ipv6', value: 'IPv4 已连接 · IPv6 已连接' },
                { key: 'quality', value: '基础信息已采集；未接入第三方信誉库' },
              ] },
            },
          },
        }
      : {}),
    createdAt: new Date(job.created).toISOString(),
    startedAt: new Date(job.created + 100).toISOString(),
    ...(progress >= 100 ? { finishedAt: new Date().toISOString() } : {}),
  }
}

const systemSummary = {
  hostname: 'kpanel-demo',
  os: 'Debian GNU/Linux 13',
  kernel: '6.12.0-amd64',
  architecture: 'amd64',
  uptimeSeconds: 864000,
  load: { one: 0.38, five: 0.42, fifteen: 0.36 },
  cpu: { model: 'AMD EPYC', cores: 4, frequencyMHz: 2445, usagePercent: 18.6 },
  memory: {
    totalBytes: 8 * 1024 ** 3,
    availableBytes: 5.1 * 1024 ** 3,
    usedBytes: 2.9 * 1024 ** 3,
    usagePercent: 36.25,
    swapTotalBytes: 2 * 1024 ** 3,
    swapUsedBytes: 128 * 1024 ** 2,
  },
  disks: [
    {
      device: '/dev/vda1',
      mountPoint: '/',
      fileSystem: 'ext4',
      totalBytes: 80 * 1024 ** 3,
      usedBytes: 27 * 1024 ** 3,
      usagePercent: 33.75,
    },
    {
      device: '/dev/mapper/trim_nas-0',
      mountPoint: '/vol1',
      fileSystem: 'btrfs',
      totalBytes: 8 * 1024 ** 4,
      usedBytes: Math.round(5.48 * 1024 ** 4),
      usagePercent: 68.5,
    },
    {
      device: '/dev/mapper/cachedev_1',
      mountPoint: '/volume2',
      fileSystem: 'btrfs',
      totalBytes: 16 * 1024 ** 4,
      usedBytes: Math.round(13.18 * 1024 ** 4),
      usagePercent: 82.4,
    },
    {
      device: 'tank',
      mountPoint: '/mnt/tank',
      fileSystem: 'zfs',
      totalBytes: 24 * 1024 ** 4,
      usedBytes: Math.round(21.89 * 1024 ** 4),
      usagePercent: 91.2,
    },
  ],
  network: {
    receivedBytes: 24 * 1024 ** 3,
    sentBytes: 11 * 1024 ** 3,
    tcpConnections: 96,
    udpConnections: 18,
  },
  publicNetwork: {
    ipv4: '203.0.113.10',
    ipv6: '2001:db8::10',
    isp: 'KPanel Visual Test',
    country: 'China',
    region: 'Shanghai',
    city: 'Shanghai',
    timezone: 'Asia/Shanghai',
  },
  management: {
    ssh: { ports: [22, 2222], source: 'configured', defense: { available: true, installed: true, running: true, enabled: true, autostart: true, jail: 'sshd', banned: 2 } },
    dns: { servers: ['1.1.1.1', '2606:4700:4700::1111'], manager: 'systemd-resolved' },
    timezone: 'Asia/Shanghai',
    swap: {
      activeDevices: 1,
      path: '/swapfile',
      fileExists: true,
      fileActive: true,
      fileSizeBytes: 2 * 1024 ** 3,
      fileUsedBytes: 128 * 1024 ** 2,
      legacyExists: false,
      legacyActive: false,
      legacySizeBytes: 0,
      otherActiveDevices: 0,
      otherSwapTotalBytes: 0,
      otherSwapUsedBytes: 0,
    },
    packageManager: 'apt',
    packageSources: ['https://deb.debian.org/debian'],
    maintenance: { state: 'idle', progress: 0, rebootRequired: true },
    ipPreference: 'ipv4',
    kernelOptimization: { enabled: true, profile: '均衡优化模式', source: 'kejilion' },
    bbrv3: { available: true, supported: true, installed: false, active: false, rebootRequired: false, architecture: 'x86_64', os: 'debian', codename: 'trixie', runningKernel: '6.12.0-amd64' },
    bbr: {
      supported: true,
      enabled: true,
      congestionControl: 'bbr',
      defaultQDisc: 'fq',
      available: ['reno', 'cubic', 'bbr'],
    },
  },
  collectedAt: new Date().toISOString(),
}

// The visual preview also covers the cluster notification and cumulative
// traffic journeys. These values deliberately remain explicit mock data; they
// are never presented as a real Agent or Telegram connection.
const visualClusterShareToken = 'a'.repeat(64)

function visualClusterTelemetry({ hostname, os, osId, uptimeSeconds, receivedBytes, sentBytes, usagePercent, city, country, countryCode }) {
  const collectedAt = new Date().toISOString()
  return {
    agentVersion: '0.100.0',
    agentProtocolVersion: 'v1',
    hostname,
    os,
    osId,
    osLike: ['linux'],
    architecture: 'amd64',
    uptimeSeconds,
    load: { one: 0.38, five: 0.42, fifteen: 0.36 },
    cpu: { model: 'AMD EPYC', cores: 4, usagePercent: usagePercent || 18.6 },
    memory: { totalBytes: 8 * 1024 ** 3, availableBytes: 5 * 1024 ** 3, usedBytes: 3 * 1024 ** 3, usagePercent: 37.5 },
    disk: { totalBytes: 80 * 1024 ** 3, usedBytes: 27 * 1024 ** 3, usagePercent: 33.75 },
    network: { receivedBytes, sentBytes, tcpConnections: 96, udpConnections: 18 },
    publicNetwork: { country, countryCode, region: city, city, isp: 'KPanel Visual Test' },
    collectedAt,
  }
}

function visualClusterHost({ id, name, isLocal, state, hostname, os, osId, uptimeSeconds, receivedBytes, sentBytes, usagePercent, city, country, countryCode, kind = isLocal ? 'panel' : 'light_node', federationProtocol = 'v1', scope = 'cluster.summary.read', fileTransferAvailable = false, securityEntrancePath = '', disks = undefined }) {
  const telemetry = visualClusterTelemetry({ hostname, os, osId, uptimeSeconds, receivedBytes, sentBytes, usagePercent, city, country, countryCode })
  return {
    ...(disks ? { disks } : {}),
    id,
    isLocal,
    name,
    kind,
    origin: isLocal ? 'https://panel.example.com' : 'https://edge.example.com',
    transportSecurity: 'tls',
    remoteNodeId: isLocal ? 'local-node' : 'remote-node',
    federationProtocol,
    scope,
    terminalAvailable: isLocal || scope.split(/\s+/).includes('cluster.terminal.open'),
    fileTransferAvailable,
    mutualFileTransferAvailable: false,
    securityEntrancePath,
    state,
    consecutiveFailures: state === 'degraded' ? 1 : 0,
    polling: true,
    resourceVersion: `sha256:${id.slice(0, 1).repeat(64)}`,
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
    updatedAt: new Date().toISOString(),
    lastAttemptAt: new Date().toISOString(),
    lastSuccessAt: new Date().toISOString(),
    lastSnapshot: {
      telemetry,
      receivedAt: telemetry.collectedAt,
      latencyMilliseconds: isLocal ? 0 : 42,
      receiveBytesPerSecond: isLocal ? 2.5 * 1024 ** 2 : 1.2 * 1024 ** 2,
      transmitBytesPerSecond: isLocal ? 640 * 1024 : 420 * 1024,
    },
  }
}

const visualClusterHosts = [
  visualClusterHost({
    id: 'e'.repeat(32), name: 'kpanel-demo', isLocal: true, state: 'online', hostname: 'kpanel-demo',
    os: 'Debian GNU/Linux 13', osId: 'debian', uptimeSeconds: 864000,
    receivedBytes: 24 * 1024 ** 3, sentBytes: 11 * 1024 ** 3,
    city: 'Shanghai', country: 'China', countryCode: 'CN',
    disks: systemSummary.disks,
  }),
  visualClusterHost({
    id: 'b'.repeat(32), name: 'edge-melbourne', isLocal: false, state: 'degraded', hostname: 'edge-melbourne',
    os: 'Ubuntu 24.04 LTS', osId: 'ubuntu', uptimeSeconds: 432000,
    receivedBytes: 8 * 1024 ** 3, sentBytes: 3 * 1024 ** 3, usagePercent: 63.2,
    city: 'Melbourne', country: 'Australia', countryCode: 'AU',
    kind: 'panel', federationProtocol: 'v2', scope: 'cluster.summary.read cluster.terminal.open', securityEntrancePath: 'panel-secure1',
  }),
]

let mockTerminalSessionCounter = 0
const mockTerminalSessions = new Map()

let mockLightBatchEnrollmentCounter = 1
let mockLightBatchEnrollments = [
  {
    id: '9'.repeat(32),
    namePrefix: '新加坡',
    maxUses: 100,
    usedCount: 23,
    remainingCount: 77,
    createdAt: new Date(Date.now() - 3_600_000).toISOString(),
    expiresAt: new Date(Date.now() + 82_800_000).toISOString(),
  },
]

if (process.env.KPANEL_MOCK_MONITORING === '1') {
  for (const [letter, name, state] of [['a', '轻量节点 · 东京', 'online'], ['c', '轻量节点 · 离线示例', 'offline'], ['d', '轻量节点 · 等待首次采样', 'online'], ['f', '旧版节点 · 升级示例', 'online']]) {
    visualClusterHosts.push(visualClusterHost({ id: letter.repeat(32), name, isLocal: false, state,
      kind: 'light_node', federationProtocol: 'v2',
      hostname: `mock-${letter}`, os: 'Debian GNU/Linux 13', osId: 'debian', uptimeSeconds: 86400,
      receivedBytes: 1024 ** 3, sentBytes: 1024 ** 3, usagePercent: 25, city: 'Tokyo', country: 'Japan', countryCode: 'JP' }))
  }
}

// Optional local-only inventory for reviewing dense cluster/share layouts.
if (process.env.KPANEL_MOCK_CLUSTER_FIXTURE) {
  const hosts = JSON.parse(await readFile(process.env.KPANEL_MOCK_CLUSTER_FIXTURE, 'utf8'))
  if (!Array.isArray(hosts) || hosts.length > 100) throw new Error('Mock cluster fixture must contain at most 100 hosts')
  visualClusterHosts.splice(0, visualClusterHosts.length, ...hosts)
}

// Match notification/service.go message bodies; names explicitly identify preview data.
const mockNotificationHosts = [
  { id: 'local', name: '本机（演示）', isLocal: true },
  { id: 'preview-es', name: '西班牙（演示）', isLocal: false },
  { id: 'preview-production', name: '生产环境（演示）', isLocal: false },
]
// Give notification preview hosts matching inventory entries for their OS marks.
visualClusterHosts.push(
  visualClusterHost({ id: 'preview-es', name: '西班牙（演示）', hostname: 'preview-es', isLocal: false, state: 'online',
    os: 'Windows Server 2025', osId: 'windows', uptimeSeconds: 432000, receivedBytes: 8 * 1024 ** 3, sentBytes: 3 * 1024 ** 3,
    city: 'Madrid', country: 'Spain', countryCode: 'ES',
    disks: [
      { device: 'C:\\', mountPoint: '/C', fileSystem: 'NTFS', totalBytes: 256 * 1024 ** 3, usedBytes: 64 * 1024 ** 3, usagePercent: 25 },
      { device: 'D:\\', mountPoint: '/D', fileSystem: 'NTFS', totalBytes: 2 * 1024 ** 4, usedBytes: Math.round(1.4 * 1024 ** 4), usagePercent: 70 },
    ] }),
  visualClusterHost({ id: 'preview-production', name: '生产环境（演示）', hostname: 'preview-production', isLocal: false, state: 'online',
    os: 'Rocky Linux 9', osId: 'rocky', uptimeSeconds: 864000, receivedBytes: 24 * 1024 ** 3, sentBytes: 11 * 1024 ** 3,
    city: 'Singapore', country: 'Singapore', countryCode: 'SG',
    disks: [
      { device: '/dev/nvme0n1p2', mountPoint: '/', fileSystem: 'ext4', totalBytes: 120 * 1024 ** 3, usedBytes: 36 * 1024 ** 3, usagePercent: 30 },
      { device: '/dev/mapper/cachedev1', mountPoint: '/share/CACHEDEV1_DATA', fileSystem: 'ext4', totalBytes: 12 * 1024 ** 4, usedBytes: Math.round(9.4 * 1024 ** 4), usagePercent: 78.3 },
      { device: '/dev/sdb1', mountPoint: '/srv/dev-disk-by-uuid-nas01', fileSystem: 'xfs', totalBytes: 4 * 1024 ** 4, usedBytes: Math.round(3.72 * 1024 ** 4), usagePercent: 93 },
    ] }),
)
const mockNotificationScenarios = [
  { host: 0, rule: 'server-expiry', kind: 'info', body: `到期日期：${new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}\n剩余天数：7`, delivery: 'local_only' },
  { host: 1, rule: 'cpu', kind: 'recovery', body: '已恢复：CPU 使用率 当前 6.2%', delivery: 'local_only' },
  { host: 1, rule: 'cpu', kind: 'alert', body: 'CPU 使用率达到 100.0%\n阈值：90.0%', delivery: 'local_only' },
  { host: 2, rule: 'availability', kind: 'recovery', body: '连接已恢复，当前状态：在线', delivery: 'sent' },
  { host: 2, rule: 'availability', kind: 'alert', body: '主机暂时失联，当前状态：离线', delivery: 'sent' },
  { host: 0, rule: 'memory', kind: 'recovery', body: '已恢复：内存使用率 当前 64.8%', delivery: 'local_only' },
  { host: 0, rule: 'memory', kind: 'alert', body: '内存使用率达到 92.6%\n阈值：90.0%', delivery: 'local_only' },
  { host: 2, rule: 'ssh', kind: 'info', body: '用户：deploy\n来源：203.0.113.24\n方式：publickey', delivery: 'sent' },
  { host: 2, rule: 'disk', kind: 'alert', body: '磁盘使用率达到 91.7%\n阈值：90.0%', delivery: 'failed' },
  { host: 2, rule: 'traffic', kind: 'recovery', body: '已恢复：网络吞吐 当前 12.4 MiB/s', delivery: 'sent' },
  { host: 2, rule: 'traffic', kind: 'alert', body: '网络吞吐达到 160.0 MiB/s\n阈值：100.0 MiB/s', delivery: 'sent' },
  { host: 0, rule: 'traffic-total-received', kind: 'alert', body: '累计接收达到 108.6 GB\n阈值：100.0 GB', delivery: 'local_only' },
  { host: 0, rule: 'traffic-total-sent', kind: 'alert', body: '累计传送达到 102.4 GB\n阈值：100.0 GB', delivery: 'local_only' },
  { host: 1, rule: 'disk', kind: 'recovery', body: '已恢复：磁盘使用率 当前 72.3%', delivery: 'local_only' },
  { host: 1, rule: 'disk', kind: 'alert', body: '磁盘使用率达到 93.1%\n阈值：90.0%', delivery: 'local_only' },
  { host: 2, rule: 'cpu', kind: 'alert', body: 'CPU 使用率达到 98.2%\n阈值：90.0%', delivery: 'pending' },
  { host: 0, rule: 'disk', kind: 'alert', body: '磁盘使用率达到 94.3%\n阈值：90.0%', delivery: 'cancelled' },
]
const mockNotificationStartedAt = Date.now()
const mockNotificationEvents = Array.from({ length: 64 }, (_, index) => {
  const scenario = mockNotificationScenarios[index % mockNotificationScenarios.length]
  const host = mockNotificationHosts[scenario.host]
  const timestamp = mockNotificationStartedAt - Math.floor(index / mockNotificationScenarios.length) * 86400000 - (index % mockNotificationScenarios.length + 1) * 600000
  const createdAt = new Date(timestamp).toISOString()
  const when = `${new Date(timestamp + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')} (UTC+08:00)`
  const title = scenario.rule === 'server-expiry' ? '⏰ [KPanel 集群通知]' : scenario.kind === 'alert' ? '⚠️ [KPanel 集群告警]' : scenario.kind === 'recovery' ? '✅ [KPanel 集群通知]' : '🔐 [KPanel 集群通知]'
  const message = scenario.rule === 'ssh'
    ? `${title}\n\n主机：${host.name}\nSSH 登录：${when}\n${scenario.body}\n\n发送时间：${when}`
    : `${title}\n\n主机：${host.name}\n${scenario.body}\n\n时间：${when}`
  const attempts = scenario.delivery === 'local_only' || scenario.delivery === 'pending' ? 0 : scenario.delivery === 'failed' ? 2 : 1
  return {
    id: String(64 - index), createdAt, hostId: host.id, hostName: host.name, isLocal: host.isLocal,
    rule: scenario.rule, kind: scenario.kind, message,
    relatedEventId: scenario.kind === 'recovery' ? String(63 - index) : undefined,
    delivery: scenario.delivery, attempts, provider: scenario.delivery === 'local_only' ? undefined : 'telegram',
    lastAttemptAt: attempts ? new Date(timestamp + 30000).toISOString() : undefined,
  }
})
let mockHostDetailsRevision = 1
let mockHostNameRevision = 1
const mockHostDetails = Object.fromEntries(visualClusterHosts.map((host, index) => [host.id, {
  ...(index === 0 ? { expiresOn: '2027-09-28', price: '¥99/年', trafficResetDay: 15, trafficMonthlyQuotaGiB: 100, trafficCalculation: 'received' } : {}),
  ...(index === 1 ? { expiresOn: '2026-12-31', price: '¥12/月', trafficResetDay: 1, trafficMonthlyQuotaGiB: 100, trafficCalculation: 'total' } : {}),
  ...(index === 2 ? { expiresOn: '2027-03-15', price: '$5/月' } : {}),
  ...(index === 3 ? { trafficResetDay: 1, trafficMonthlyQuotaGiB: 100, trafficCalculation: 'total' } : {}),
  ...(index === 4 ? { trafficResetDay: 1 } : {}),
  resourceVersion: mockRevision(900),
}]))

let mockNotificationRevision = 1
// Presentation fixtures only; durable accounting is exercised by backend tests.
const mockTrafficPeriods = new Map()
function mockTrafficPeriod(host) {
  const day = mockHostDetails[host.id]?.trafficResetDay
  if (!day) return undefined
  if (mockTrafficPeriods.has(host.id)) return mockTrafficPeriods.get(host.id)
  const now = new Date()
  const boundary = offset => {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
    return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, last)))
  }
  const offset = now < boundary(0) ? -1 : 0
  const period = {
    receivedBytes: [29, 60, 0, 80, 10][visualClusterHosts.indexOf(host)] * 1024 ** 3 || 0,
    sentBytes: [68, 20, 0, 40, 10][visualClusterHosts.indexOf(host)] * 1024 ** 3 || 0,
    available: Boolean(host.lastSnapshot),
    startedAt: boundary(offset).toISOString(), endsAt: boundary(offset + 1).toISOString(),
    partial: true, estimated: false,
  }
  mockTrafficPeriods.set(host.id, period)
  return period
}
let mockNotificationSnapshot = {
  channels: [],
  multiChannel: false,
  localRecording: true,
  enabled: false,
  locale: 'zh-CN',
  timezone: 'Asia/Shanghai',
  provider: 'telegram',
  channel: { provider: 'telegram', configured: false, ready: false, status: 'not_configured' },
  rules: {
    resourceAlerts: { certificatesEnabled: false, containers: [] },
    cpuEnabled: true, cpuThresholdPercent: 90,
    memoryEnabled: true, memoryThresholdPercent: 90,
    diskEnabled: true, diskThresholdPercent: 90,
    trafficEnabled: false, trafficThresholdMiBPerSecond: 100,
    trafficTotalReceivedEnabled: true, trafficTotalReceivedThresholdGiB: 100,
    trafficTotalSentEnabled: true, trafficTotalSentThresholdGiB: 100,
    sshLoginEnabled: true, hostOfflineEnabled: true, serviceChecksEnabled: false, hostExpiryEnabled: false,
  },
  resources: {
    certificateStatus: 'ready', containerStatus: 'ready', observedAt: new Date().toISOString(), stateCapacityReached: false,
    certificates: [
      { id: 'a'.repeat(64), name: 'custom.example.test', fingerprint: 'b'.repeat(64), expiresAt: new Date(Date.now() + 6 * 86400000).toISOString(), maintenance: 'custom', known: true },
      { id: 'b'.repeat(64), name: 'expired.example.test', fingerprint: 'c'.repeat(64), expiresAt: new Date(Date.now() - 86400000).toISOString(), maintenance: 'automatic', known: true },
      { id: 'c'.repeat(64), name: 'unknown.example.test', maintenance: 'unknown', known: false },
    ],
    containers: [
      { id: 'd'.repeat(64), name: 'important-web', state: 'running', health: 'healthy', restartCount: 0, resourceVersion: mockRevision(40), known: true },
      { id: 'e'.repeat(64), name: 'important-worker', state: 'running', health: 'unhealthy', restartCount: 4, resourceVersion: mockRevision(41), known: true },
      { id: 'f'.repeat(64), name: 'unavailable-container', state: '', resourceVersion: '', known: false },
    ],
  },
  telegram: { configured: false, ready: false, status: 'not_configured' },
  resourceVersion: `sha256:${'1'.repeat(64)}`,
  updatedAt: new Date().toISOString(),
}

let mockClusterRemoteAccess = { terminalEnabled: true, filesEnabled: true, available: true, resourceVersion: 'mock-remote-1' }
const mockHostRemotePreferences = new Map()
function mockHostRemoteAccess(id) {
  const own = mockHostRemotePreferences.get(id) || { terminalEnabled: true, filesEnabled: true }
  return { ...mockClusterRemoteAccess, ...own, hostId: id, globalTerminalEnabled: mockClusterRemoteAccess.terminalEnabled,
    globalFilesEnabled: mockClusterRemoteAccess.filesEnabled, effectiveTerminalEnabled: mockClusterRemoteAccess.terminalEnabled && own.terminalEnabled,
    effectiveFilesEnabled: mockClusterRemoteAccess.filesEnabled && own.filesEnabled, pendingTerminalCleanup: 0 }
}
let mockClusterShareSettings = {
  enabled: true,
  title: 'KPanel Visual Fleet',
  description: `${visualClusterHosts.length} 台模拟主机的公开状态预览。`,
  sharePath: `/share/${visualClusterShareToken}`,
  resourceVersion: `sha256:${'2'.repeat(64)}`,
  updatedAt: new Date().toISOString(),
}

function mockRevision(seed) {
  return `sha256:${String(seed).padStart(64, '0').slice(-64)}`
}

let mockTerminalCommandRevision = 1
let mockTerminalCommands = [
  { id: '1'.repeat(32), name: '查看容器', command: "docker ps --format '{{.Names}}'" },
  { id: '2'.repeat(32), name: '系统负载', command: 'uptime' },
  { id: '3'.repeat(32), name: '磁盘占用', command: 'df -h' },
]

function mockTerminalCommandSnapshot() {
  return {
    schemaVersion: 1,
    resourceVersion: mockRevision(800 + mockTerminalCommandRevision),
    available: true,
    items: mockTerminalCommands,
  }
}

// One shared terminal history, newest first, mirroring the panel store limits.
const mockHistoryStart = Date.now()
let mockTerminalHistory = [
  { command: 'docker compose logs -f --tail=200 web', hostId: 'e'.repeat(32), at: mockHistoryStart - 2 * 60 * 1000 },
  { command: 'systemctl status nginx --no-pager', hostId: 'b'.repeat(32), at: mockHistoryStart - 25 * 60 * 1000 },
  { command: 'apt update && apt list --upgradable', hostId: '', at: mockHistoryStart - 3 * 60 * 60 * 1000 },
  { command: 'find /var/log -name "*.gz" -mtime +30 -print -delete', hostId: 'e'.repeat(32), at: mockHistoryStart - 26 * 60 * 60 * 1000 },
  { command: 'df -h', hostId: 'c'.repeat(32), at: mockHistoryStart - 3 * 24 * 60 * 60 * 1000 },
]

function mockTerminalHistorySnapshot() {
  return { schemaVersion: 1, available: true, items: mockTerminalHistory }
}

function validMockHistoryCommand(command) {
  return typeof command === 'string' && command !== '' && command.trim() === command &&
    new TextEncoder().encode(command).byteLength <= 8192 && !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(command)
}

function visualClusterPublicSnapshot() {
  const generatedAt = new Date().toISOString()
  const items = visualClusterHosts.map((host) => {
    const telemetry = host.lastSnapshot?.telemetry
    return {
      id: host.id,
      name: host.name,
      state: ['online', 'offline', 'pending'].includes(host.state) ? host.state : 'degraded',
      expiresOn: mockHostDetails[host.id]?.expiresOn,
      price: mockHostDetails[host.id]?.price,
      trafficResetDay: mockHostDetails[host.id]?.trafficResetDay,
      trafficMonthlyQuotaGiB: mockHostDetails[host.id]?.trafficMonthlyQuotaGiB,
      trafficCalculation: mockHostDetails[host.id]?.trafficCalculation,
      trafficPeriod: mockTrafficPeriod(host),
      os: telemetry?.os,
      architecture: telemetry?.architecture,
      uptimeSeconds: telemetry?.uptimeSeconds,
      load: telemetry?.load || { one: 0, five: 0, fifteen: 0 },
      cpu: { cores: telemetry?.cpu.cores || 0, usagePercent: telemetry?.cpu.usagePercent || 0 },
      memory: telemetry?.memory || { totalBytes: 0, usedBytes: 0, usagePercent: 0 },
      disk: telemetry?.disk || { totalBytes: 0, usedBytes: 0, usagePercent: 0 },
      network: {
        receivedBytes: telemetry?.network.receivedBytes || 0,
        sentBytes: telemetry?.network.sentBytes || 0,
        receiveBytesPerSecond: host.lastSnapshot?.receiveBytesPerSecond || 0,
        transmitBytesPerSecond: host.lastSnapshot?.transmitBytesPerSecond || 0,
      },
      location: {
        isp: telemetry?.publicNetwork.isp,
        country: telemetry?.publicNetwork.country,
        countryCode: telemetry?.publicNetwork.countryCode,
        region: telemetry?.publicNetwork.region,
        city: telemetry?.publicNetwork.city,
      },
      collectedAt: telemetry?.collectedAt,
    }
  })
  return { title: mockClusterShareSettings.title, description: mockClusterShareSettings.description, generatedAt, total: items.length, online: items.filter((item) => item.state === 'online').length, attention: items.filter((item) => item.state !== 'online').length, items }
}

let systemLogCleanupJob
let virusScanJob
let systemPackagesRevision = 1
let systemPackagesJob
let systemPackages = [
  ['curl', 'network', true, false], ['wget', 'network', true, false],
  ['sudo', 'system', true, false], ['socat', 'network', false, false],
  ['htop', 'monitor', true, true], ['iftop', 'monitor', false, true],
  ['unzip', 'archive', true, false], ['tar', 'archive', true, false],
  ['tmux', 'terminal', true, true], ['ffmpeg', 'media', false, false],
  ['btop', 'monitor', false, true], ['ranger', 'terminal', false, true],
  ['ncdu', 'monitor', true, true], ['fzf', 'terminal', false, true],
  ['vim', 'editor', true, false], ['nano', 'editor', true, false],
  ['git', 'developer', true, false],
].map(([id, category, installed, launchable]) => ({ id, category, installed, launchable }))

function systemPackagesResourceVersion() {
  return String(900 + systemPackagesRevision).padStart(64, '0')
}

function materializeSystemPackagesSnapshot() {
  if (systemPackagesJob && Date.now() - systemPackagesJob.created >= 2_400 && !systemPackagesJob.applied) {
    const selected = new Set(systemPackagesJob.items)
    systemPackages = systemPackages.map((item) => selected.has(item.id)
      ? { ...item, installed: systemPackagesJob.action === 'install' }
      : item)
    systemPackagesRevision += 1
    systemPackagesJob.applied = true
  }
  const running = Boolean(systemPackagesJob && !systemPackagesJob.applied)
  return {
    manager: 'APT',
    items: systemPackages,
    runtimes: [
      { id: 'python', installed: true, version: '3.13.7', path: '/usr/bin/python3' },
      { id: 'node', installed: true, version: '24.8.0', path: '/usr/bin/node' },
      { id: 'java', installed: false },
      { id: 'go', installed: true, path: '/usr/local/go/bin/go' },
    ],
    maintenance: running
      ? {
          id: systemPackagesJob.id,
          state: 'running',
          action: 'packages',
          policy: systemPackagesJob.action,
          stage: `packages_${systemPackagesJob.action}`,
          progress: 55,
          message: systemPackagesJob.action === 'install' ? '正在安装所选软件包' : '正在卸载所选软件包',
          startedAt: systemPackagesJob.startedAt,
          rebootRequired: false,
        }
      : { state: 'idle', progress: 0, rebootRequired: false },
    resourceVersion: systemPackagesResourceVersion(),
    observedAt: new Date().toISOString(),
  }
}

function materializeVirusScanSnapshot() {
  const now = Date.now()
  const elapsed = virusScanJob ? now - virusScanJob.created : Number.POSITIVE_INFINITY
  const running = elapsed < 3_000
  const maintenance = running
    ? {
        id: virusScanJob.id,
        state: 'running',
        action: 'virus-scan',
        policy: virusScanJob.mode,
        stage: elapsed < 1_200 ? 'virus_database_update' : `virus_scan_${virusScanJob.mode}`,
        progress: elapsed < 1_200 ? 15 : 58,
        message: elapsed < 1_200 ? '正在更新 ClamAV 病毒库' : '正在扫描所选目录，关闭窗口不会中断任务',
        startedAt: virusScanJob.startedAt,
        rebootRequired: false,
      }
    : { state: 'idle', progress: 0, rebootRequired: false }
  const completedAt = virusScanJob && !running
    ? new Date(virusScanJob.created + 3_000).toISOString()
    : '2026-09-20T04:00:00Z'
  return {
    reportAvailable: true,
    reportPath: '/home/docker/clamav/log/scan.log',
    source: 'kpanel',
    status: running ? 'running' : 'clean',
    mode: virusScanJob?.mode || 'important',
    paths: virusScanJob?.paths || ['/etc', '/var', '/usr', '/home', '/root'],
    scannedFiles: running ? 4821 : 12842,
    infectedFiles: 0,
    errors: 0,
    findings: [],
    truncated: false,
    completedAt: running ? undefined : completedAt,
    observedAt: new Date().toISOString(),
    maintenance,
  }
}

function materializeSystemLogMaintenance() {
  if (!systemLogCleanupJob) return systemSummary.management.maintenance
  const elapsed = Date.now() - systemLogCleanupJob.created
  if (elapsed < 900) {
    return {
      id: systemLogCleanupJob.id,
      state: 'running',
      action: 'log-cleanup',
      policy: systemLogCleanupJob.policy,
      stage: 'log_journal_rotate',
      progress: 35,
      message: '正在轮转 systemd journal',
      startedAt: systemLogCleanupJob.startedAt,
      rebootRequired: false,
    }
  }
  if (elapsed < 2_500) {
    return {
      id: systemLogCleanupJob.id,
      state: 'running',
      action: 'log-cleanup',
      policy: systemLogCleanupJob.policy,
      stage: `log_journal_${systemLogCleanupJob.policy.replaceAll('-', '_')}`,
      progress: 75,
      message: systemLogCleanupJob.policy === 'retain-3d'
        ? '正在保留最近 3 天 journal'
        : systemLogCleanupJob.policy === 'max-500m'
          ? '正在限制 journal 最大 500 MiB'
          : '正在保留最近 7 天 journal',
      startedAt: systemLogCleanupJob.startedAt,
      rebootRequired: false,
    }
  }
  const messages = {
    'retain-7d': 'journal 已轮转并仅保留最近 7 天归档',
    'retain-3d': 'journal 已轮转并仅保留最近 3 天归档',
    'max-500m': 'journal 已轮转并限制归档最大 500 MiB',
  }
  return {
    id: systemLogCleanupJob.id,
    state: 'succeeded',
    action: 'log-cleanup',
    policy: systemLogCleanupJob.policy,
    stage: 'completed',
    progress: 100,
    message: messages[systemLogCleanupJob.policy],
    startedAt: systemLogCleanupJob.startedAt,
    finishedAt: new Date(systemLogCleanupJob.created + 2_500).toISOString(),
    rebootRequired: false,
  }
}

function materializeSystemLogSummary() {
  const maintenance = materializeSystemLogMaintenance()
  const cleaned = maintenance.action === 'log-cleanup' && maintenance.state === 'succeeded'
  return {
    observedAt: new Date().toISOString(),
    varLog: { available: true, bytes: cleaned ? 928 * 1024 ** 2 : 1.34 * 1024 ** 3 },
    journal: { available: true, bytes: cleaned ? 86 * 1024 ** 2 : 384 * 1024 ** 2 },
    sources: {
      journal: { available: true },
      security: { available: true },
      login: { available: true },
    },
    authSource: 'journal',
    maintenance,
  }
}

function materializeSystemLogEntries(url) {
  const source = url.searchParams.get('source')
  const limit = Number.parseInt(url.searchParams.get('limit') || '100', 10)
  const priority = url.searchParams.get('priority') || 'all'
  const observedAt = new Date().toISOString()
  const recentTimestamp = new Date(Date.now() - 2_000).toISOString()
  const sourceEntries = {
    system: [
      { timestamp: '2026-08-24T01:00:00Z', cursor: 'visual-system-1', priority: 'info', identifier: 'systemd', pid: 1, message: 'Started KPanel host services.' },
      { timestamp: '2026-08-24T01:02:10Z', cursor: 'visual-system-2', priority: 'warning', unit: 'ssh.service', identifier: 'sshd', pid: 742, message: 'Connection closed before authentication.' },
      { timestamp: recentTimestamp, cursor: `visual-system-${Date.now()}`, priority: 'info', unit: 'kejilion-agent.service', identifier: 'kejilion-agent', pid: 1052, message: 'System summary refreshed successfully.' },
    ],
    service: [
      { timestamp: '2026-08-24T01:00:04Z', cursor: 'visual-service-1', priority: 'info', unit: 'nginx.service', identifier: 'nginx', pid: 908, message: 'Service entered the running state.' },
      { timestamp: '2026-08-24T01:01:30Z', cursor: 'visual-service-2', priority: 'error', unit: 'docker.service', identifier: 'dockerd', pid: 611, message: 'Container start failed after the configured retry limit.' },
      { timestamp: recentTimestamp, cursor: `visual-service-${Date.now()}`, priority: 'warning', unit: 'kejilion-agent.service', identifier: 'kejilion-agent', pid: 1052, message: 'A slow request completed within the configured timeout.' },
    ],
    security: [
      { timestamp: '2026-08-24T00:58:21Z', cursor: 'visual-security-1', priority: 'warning', unit: 'ssh.service', identifier: 'sshd', pid: 742, message: 'Failed publickey for invalid user demo from 203.0.113.28 port 52114 ssh2' },
      { timestamp: '2026-08-24T01:01:32Z', cursor: 'visual-security-2', priority: 'info', unit: 'ssh.service', identifier: 'sshd', pid: 742, message: 'Accepted publickey for deploy from 198.51.100.18 port 49312 ssh2' },
    ],
    login: [
      { identifier: 'last', message: 'deploy   pts/0        198.51.100.18   Mon Aug 24 09:01   still logged in' },
      { identifier: 'last', message: 'root     pts/1        203.0.113.28    Mon Aug 24 09:04 - 09:08  (00:04)' },
    ],
  }
  let entries = Object.hasOwn(sourceEntries, source) ? sourceEntries[source] : []
  if (source === 'system' || source === 'service') {
    const maximumPriority = priority === 'error' ? 3 : priority === 'warning' ? 4 : 7
    const values = { emergency: 0, alert: 1, critical: 2, error: 3, warning: 4, notice: 5, info: 6, debug: 7 }
    entries = entries.filter((entry) => (values[entry.priority] ?? 7) <= maximumPriority)
  }
  entries = entries.slice(-Math.max(0, Number.isInteger(limit) ? limit : 100))
  return {
    source,
    ...(source === 'security' ? { authSource: 'journal' } : {}),
    entries,
    truncated: false,
    observedAt,
  }
}

let diskRevision = 1
let diskVisualJob
let diskVisualJobInput
const diskVisualIDs = {
  systemDisk: '1'.repeat(64),
  systemRoot: '2'.repeat(64),
  dataDisk: '3'.repeat(64),
  dataPartition: '4'.repeat(64),
  raid: '5'.repeat(64),
}
const diskBaseOperations = {
  mount: { enabled: false, reason: '当前设备状态不支持挂载' },
  unmount: { enabled: false, reason: '当前设备尚未挂载' },
  format: { enabled: false, reason: '设备正在使用' },
  check: { enabled: false, reason: '设备正在使用' },
  repair: { enabled: false, reason: '设备正在使用' },
}
const diskDevices = [
  {
    id: diskVisualIDs.systemDisk, path: '/dev/vda', name: 'vda', type: 'disk', sizeBytes: 80 * 1024 ** 3,
    readOnly: false, removable: false, virtual: false, model: 'QEMU Virtual Disk', serial: 'visual-system-disk', transport: 'virtio',
    mounts: [], protected: true, protectionReasons: ['承载系统根目录'], operations: { ...diskBaseOperations },
  },
  {
    id: diskVisualIDs.systemRoot, parentId: diskVisualIDs.systemDisk, path: '/dev/vda1', name: 'vda1', type: 'part', sizeBytes: 80 * 1024 ** 3,
    readOnly: false, removable: false, virtual: false, filesystem: { type: 'ext4', version: '1.0', label: 'system', uuid: 'visual-root-uuid', partUuid: 'visual-root-partuuid' },
    mounts: [{ path: '/', persistent: true, totalBytes: 80 * 1024 ** 3, usedBytes: 27 * 1024 ** 3, availableBytes: 53 * 1024 ** 3, usagePercent: 34 }],
    protected: true, protectionReasons: ['承载系统根目录', '开机挂载配置正在使用'], operations: { ...diskBaseOperations },
  },
  {
    id: diskVisualIDs.dataDisk, path: '/dev/nvme1n1', name: 'nvme1n1', type: 'disk', sizeBytes: 512 * 1024 ** 3,
    readOnly: false, removable: false, virtual: false, model: 'KPanel NVMe Data Volume with a deliberately long model name', serial: 'visual-nvme-data', transport: 'nvme',
    mounts: [], protected: false, protectionReasons: [], operations: { ...diskBaseOperations },
  },
  {
    id: diskVisualIDs.dataPartition, parentId: diskVisualIDs.dataDisk, path: '/dev/nvme1n1p1', name: 'nvme1n1p1', type: 'part', sizeBytes: 480 * 1024 ** 3,
    readOnly: false, removable: false, virtual: false, filesystem: { type: 'ext4', version: '1.0', label: 'archive', uuid: 'visual-data-uuid', partUuid: 'visual-data-partuuid' },
    mounts: [], protected: false, protectionReasons: [],
    operations: {
      mount: { enabled: true }, unmount: { enabled: false, reason: '当前设备尚未挂载' },
      format: { enabled: true }, check: { enabled: true }, repair: { enabled: true },
    },
  },
  {
    id: diskVisualIDs.raid, path: '/dev/md0', name: 'md0', type: 'raid1', sizeBytes: 200 * 1024 ** 3,
    readOnly: false, removable: false, virtual: true, model: 'Linux software RAID', filesystem: { type: 'xfs', label: 'backups', uuid: 'visual-raid-uuid' },
    mounts: [{ path: '/srv/backups', persistent: true, totalBytes: 200 * 1024 ** 3, usedBytes: 91 * 1024 ** 3, availableBytes: 109 * 1024 ** 3, usagePercent: 46 }],
    protected: false, protectionReasons: [],
    operations: {
      mount: { enabled: false, reason: '文件系统已经挂载' }, unmount: { enabled: true },
      format: { enabled: false, reason: '设备正在使用' }, check: { enabled: false, reason: '请先卸载文件系统' }, repair: { enabled: false, reason: '请先卸载文件系统' },
    },
  },
]

function currentDiskVersion() {
  return String(diskRevision).padStart(64, 'd').slice(-64)
}

function materializeDiskSnapshot() {
  if (diskVisualJob) {
    const elapsed = Date.now() - diskVisualJob.created
    if (elapsed > 1_600 && diskVisualJob.status !== 'succeeded') {
      diskVisualJob.status = 'succeeded'
      diskVisualJob.stage = 'verified'
      diskVisualJob.progress = 100
      diskVisualJob.finishedAt = new Date().toISOString()
      const device = diskDevices.find((item) => item.id === diskVisualJobInput?.deviceId)
      if (diskVisualJobInput?.action === 'mount') {
        if (device) {
          device.mounts = [{ path: diskVisualJobInput.mountPoint, persistent: Boolean(diskVisualJobInput.persist), usagePercent: 0 }]
          device.operations = {
            mount: { enabled: false, reason: '设备已挂载' }, unmount: { enabled: true },
            format: { enabled: false, reason: '请先卸载设备' }, check: { enabled: false, reason: '请先卸载设备' }, repair: { enabled: false, reason: '请先卸载设备' },
          }
        }
        diskVisualJob.message = '设备已挂载并完成状态回读'
      } else if (diskVisualJobInput?.action === 'unmount') {
        if (device) {
          device.mounts = device.mounts.filter((mount) => mount.path !== diskVisualJobInput.mountPoint)
          device.operations = {
            mount: { enabled: true }, unmount: { enabled: false, reason: '设备尚未挂载' },
            format: { enabled: true }, check: { enabled: true }, repair: { enabled: true },
          }
        }
        diskVisualJob.message = '设备已从指定目标卸载'
      } else if (diskVisualJobInput?.action === 'format') {
        if (device) {
          device.filesystem = {
            type: diskVisualJobInput.filesystem,
            version: '1.0',
            label: '',
            uuid: `visual-formatted-${diskRevision}`,
          }
          device.operations = {
            mount: { enabled: true }, unmount: { enabled: false, reason: '设备尚未挂载' },
            format: { enabled: true }, check: { enabled: true }, repair: { enabled: true },
          }
        }
        diskVisualJob.message = '格式化已完成并通过文件系统类型回读'
      } else if (diskVisualJobInput?.action === 'check') {
        diskVisualJob.message = '只读文件系统检查完成，未执行修复'
      } else if (diskVisualJobInput?.action === 'repair') {
        diskVisualJob.message = '文件系统修复命令已成功完成'
      } else {
        diskVisualJob.message = '模拟任务已完成并回读真实状态'
      }
      diskRevision += 1
    } else if (elapsed > 350 && diskVisualJob.status === 'queued') {
      diskVisualJob.status = 'running'
      diskVisualJob.stage = 'applying'
      diskVisualJob.progress = 58
      diskVisualJob.message = '正在通过受限 worker 执行并回读'
      diskVisualJob.startedAt = new Date().toISOString()
    }
  }
  return {
    resourceVersion: currentDiskVersion(),
    platform: { kind: 'linux', label: 'Linux · visual mock', writable: true },
    devices: diskDevices,
    ...(diskVisualJob ? { job: diskVisualJob } : {}),
    observedAt: new Date().toISOString(),
  }
}

const desktopSiteIcons = new Map()
const desktopShortcutIcons = new Map()
const mockShortcutIcon = await readFile(join(root, 'web', 'public', 'icons', 'favicon-96.png'))

function desktopWorkspaceWithIcons() {
  return { ...desktopWorkspace,
    shortcuts: desktopWorkspace.shortcuts.map(item => {
      const icon = desktopShortcutIcons.get(item.id)
      return icon ? { ...item, iconVersion: icon.version, iconURL: `/api/v1/desktop/shortcuts/${item.id}/icon?v=${icon.version}` } : item
    }),
    siteIcons: Object.fromEntries([...desktopSiteIcons].map(([id, icon]) => [id, icon.version])),
  }
}
let desktopWorkspaceRevision = 1
let desktopWorkspace = {
  schemaVersion: 5,
  groups: [],
  resourceVersion: `sha256:${'1'.repeat(64)}`,
  available: true,
  hiddenEntryKeys: [],
  hiddenWidgetKeys: [],
  positions: {},
  widgetPositions: {
    'widget:clock': { x: 0.82, y: 0 },
    'widget:monitor': { x: 0.82, y: 0.32 },
  },
  labels: {},
  shortcuts: [],
}

function commitDesktopWorkspace(input) {
  desktopWorkspaceRevision += 1
  desktopWorkspace = {
    schemaVersion: 5,
    groups: Array.isArray(input.groups) ? structuredClone(input.groups) : desktopWorkspace.groups,
    resourceVersion: `sha256:${String(desktopWorkspaceRevision).padStart(64, '0')}`,
    available: true,
    hiddenEntryKeys: Array.isArray(input.hiddenEntryKeys) ? input.hiddenEntryKeys : [],
    hiddenWidgetKeys: Array.isArray(input.hiddenWidgetKeys) ? input.hiddenWidgetKeys : [],
    positions: input.positions && typeof input.positions === 'object' ? input.positions : {},
    widgetPositions: input.widgetPositions && typeof input.widgetPositions === 'object' ? input.widgetPositions : {},
    labels: input.labels && typeof input.labels === 'object' ? input.labels : {},
    shortcuts: Array.isArray(input.shortcuts) ? input.shortcuts : [],
  }
  return desktopWorkspace
}

const systemCapabilities = [
  ...[
    'hostname',
    'ssh-port',
    'dns',
    'timezone',
    'swap',
    'mirror',
    'ip-preference',
    'kernel-tuning',
    'bbr',
    'update',
    'cleanup',
    'reboot',
  ].map((action) => ({ id: `system.${action}.write`, enabled: true, methods: ['POST'] })),
  { id: 'system.logs.read', enabled: true, methods: ['GET'] },
  { id: 'system.services.read', enabled: true, methods: ['GET'] },
  { id: 'system.services.write', enabled: true, methods: ['POST'] },
  { id: 'system.logs.write', enabled: true, methods: ['POST'] },
  { id: 'system.virus-scan.read', enabled: true, methods: ['GET'] },
  { id: 'system.virus-scan.write', enabled: true, methods: ['POST'] },
  { id: 'system.packages.read', enabled: true, methods: ['GET'] },
  { id: 'system.packages.write', enabled: true, methods: ['POST'] },
]

const portUsageEntries = [
  {
    protocol: 'tcp', state: 'LISTEN', localAddress: '127.0.0.1', localPort: '3000',
    peerAddress: '0.0.0.0', peerPort: '*', process: 'node', pid: 2038,
    raw: 'tcp LISTEN 0 511 127.0.0.1:3000 0.0.0.0:* users:(("node",pid=2038,fd=21))',
  },
  {
    protocol: 'tcp', state: 'LISTEN', localAddress: '0.0.0.0', localPort: '8088',
    peerAddress: '0.0.0.0', peerPort: '*', process: 'nginx', pid: 1271,
    raw: 'tcp LISTEN 0 511 0.0.0.0:8088 0.0.0.0:* users:(("nginx",pid=1271,fd=8))',
  },
  {
    protocol: 'tcp', state: 'LISTEN', localAddress: '0.0.0.0', localPort: '9000',
    peerAddress: '0.0.0.0', peerPort: '*', process: 'docker-proxy', pid: 1320,
    raw: 'tcp LISTEN 0 511 0.0.0.0:9000 0.0.0.0:* users:(("docker-proxy",pid=1320,fd=8))',
    container: { id: 'b'.repeat(64), name: 'kpanel-demo', image: 'demo-web:latest', containerPort: 8080, composeProject: 'kpanel', composeService: 'demo' },
  },
  {
    protocol: 'tcp6', state: 'LISTEN', localAddress: '::1', localPort: '5173',
    peerAddress: '::', peerPort: '*', process: 'vite', pid: 2240,
    raw: 'tcp6 LISTEN 0 511 [::1]:5173 [::]:* users:(("vite",pid=2240,fd=18))',
  },
  {
    protocol: 'udp', state: 'UNCONN', localAddress: '127.0.0.1', localPort: '5353',
    peerAddress: '0.0.0.0', peerPort: '*', process: 'mdnsd', pid: 611,
    raw: 'udp UNCONN 0 0 127.0.0.1:5353 0.0.0.0:* users:(("mdnsd",pid=611,fd=7))',
  },
]

const environmentResourceVersion = `sha256:${'f'.repeat(64)}`
const environmentSummary = {
  protocolVersion: '1',
  state: 'installed',
  profile: 'full',
  health: 'healthy',
  webRoot: '/home/web',
  diskBytes: 8.4 * 1024 ** 3,
  siteCount: 6,
  databaseCount: 4,
  certificateCount: 6,
  composeValid: true,
  nginxValid: true,
  resourceVersion: environmentResourceVersion,
  scriptVersion: '2026.07.28',
  latestBackup: 'web_20260728103000.tar.gz',
  portConflicts: [],
  components: [
    {
      name: 'nginx',
      required: true,
      exists: true,
      running: true,
      state: 'running',
      image: 'nginx:alpine',
      version: '1.31.3',
      repoDigest: 'sha256:visual-nginx',
      updateStatus: 'current',
      updateReason: '',
    },
    {
      name: 'mysql',
      required: true,
      exists: true,
      running: true,
      state: 'running',
      image: 'mysql:8.4',
      version: '8.4',
      repoDigest: 'sha256:visual-mysql',
      updateStatus: 'unknown',
      updateReason: 'Registry 暂时不可访问，无法判断最新版本',
    },
    {
      name: 'php',
      required: true,
      exists: true,
      running: true,
      state: 'running',
      image: 'php:8.4-fpm',
      version: '8.4',
      repoDigest: 'sha256:visual-php',
      updateStatus: 'available',
      updateReason: '',
    },
    {
      name: 'php74',
      required: false,
      exists: true,
      running: false,
      state: 'exited',
      image: 'php:7.4-fpm',
      version: '7.4',
      repoDigest: 'sha256:visual-php74',
      updateStatus: 'unknown',
      updateReason: '兼容容器按需启动',
    },
    {
      name: 'redis',
      required: true,
      exists: true,
      running: true,
      state: 'running',
      image: 'redis:alpine',
      version: '8.2',
      repoDigest: 'sha256:visual-redis',
      updateStatus: 'current',
      updateReason: '',
    },
  ],
  protection: { fail2ban: true, waf: true, cloudflare: false, ddos: true },
  optimization: { mode: 'standard', gzip: true, brotli: true, zstd: false },
  observedAt: new Date().toISOString(),
}

const environmentCatalog = {
  protocolVersion: '1',
  installProfiles: [
    { id: 'full', label: '完整 LDNMP' },
    { id: 'nginx', label: '仅 Nginx' },
  ],
  protectionActions: [
    'fail2ban-install',
    'fail2ban-uninstall',
    'unban-all',
    'waf-on',
    'waf-off',
    'ddos-on',
    'ddos-off',
    'cloudflare-fail2ban',
    'cloudflare-shield',
  ],
  optimizationActions: ['standard', 'high', 'gzip-on', 'gzip-off', 'brotli-on', 'brotli-off', 'zstd-on', 'zstd-off'],
  updateComponents: [
    { id: 'nginx', versions: ['latest', '1.31'] },
    { id: 'mysql', versions: ['latest', '8.4', '8.0'] },
    { id: 'php', versions: ['latest', '8.4', '8.3'] },
    { id: 'redis', versions: ['latest', '8.2'] },
    { id: 'all', versions: ['latest'] },
  ],
}

const environmentVisualJob = {
  id: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  action: 'backup.create',
  target: 'web',
  status: 'succeeded',
  stage: 'complete',
  progress: 100,
  message: '冷备已完成并通过 SHA-256 校验',
  createdAt: new Date(Date.now() - 180_000).toISOString(),
  startedAt: new Date(Date.now() - 178_000).toISOString(),
  finishedAt: new Date(Date.now() - 32_000).toISOString(),
}

const environmentVisualTerminal = [
  '\u001b[36mKPANEL_LDNMP_PROTOCOL 1\u001b[0m',
  'KPANEL_LDNMP_EVENT {"stage":"backup","progress":35,"message":"正在停止原先运行的组件"}',
  '\u001b[33m正在创建 /home/web 冷备归档...\u001b[0m',
  '\u001b[32mSHA-256 校验通过，原运行状态已恢复。\u001b[0m',
  'KPANEL_LDNMP_RESULT {"status":"succeeded","message":"冷备创建成功"}',
  '',
].join('\n')

function send(response, status, body) {
  const data = JSON.stringify(body)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  })
  response.end(data)
}

function hasOnlyObjectKeys(value, keys) {
  if (value === null) return true
  if (typeof value !== 'object' || Array.isArray(value)) return false
  return Object.keys(value).every((key) => keys.has(key))
}

function sendBinary(response, status, body, contentType, disposition = 'inline') {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': body.length,
    'Content-Disposition': disposition,
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(body)
}

function wait(milliseconds) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds))
}

function mockTerminalPrompt(host) {
  return `root@${host.lastSnapshot?.telemetry?.hostname || host.name}:~# `
}

function mockTerminalCommandResult(host, command) {
  const lines = command.split('\n').map((line) => line.trim()).filter(Boolean)
  const failed = lines.some((line) => line === 'false' || /^exit\s+[1-9]\d*$/.test(line) || line.includes('mock-fail'))
  if (failed) return { output: '[UI Mock] 命令返回非零状态。', exitError: 'Process exited with status 1' }
  if (lines.some((line) => /(^|\s)uname(?:\s|$)/.test(line))) {
    const release = host.lastSnapshot?.telemetry?.osId === 'ubuntu' ? '6.8.0-45-generic' : '6.12.0-amd64'
    return { output: `Linux ${host.lastSnapshot?.telemetry?.hostname || host.name} ${release} #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`, exitError: '' }
  }
  if (lines.some((line) => line === 'hostname')) {
    return { output: host.lastSnapshot?.telemetry?.hostname || host.name, exitError: '' }
  }
  return { output: `[UI Mock] ${host.name} 已完成自定义命令。`, exitError: '' }
}

function mockFileParent(filePath) {
  const separator = filePath.lastIndexOf('/')
  return separator <= 0 ? '/' : filePath.slice(0, separator)
}

function mockFilePath(directory, name) {
  return `${directory === '/' ? '' : directory}/${name}`
}

function mockRemoteDownloadName(directory, requestedName) {
  let name = String(requestedName || '').trim()
  if (!name || name === '.' || name === '..' || name.length > 255 || /[/\\\u0000-\u001f\u007f]/.test(name)) {
    name = 'download'
  }
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let candidate = name
  for (let attempt = 1; mockFiles.some((entry) => entry.path === mockFilePath(directory, candidate)); attempt += 1) {
    candidate = `${stem} (${attempt})${extension}`
  }
  return candidate
}

function mockRemoteDownloadJobActive(job) {
  return ['queued', 'connecting', 'transferring', 'confirming'].includes(job?.state)
}

function updateMockRemoteDownloadJob(id, changes) {
  const current = mockRemoteDownloadJobs.get(id)
  if (!current) return undefined
  const now = new Date().toISOString()
  const updated = { ...current, ...changes, updatedAt: now }
  if (!mockRemoteDownloadJobActive(updated) && !updated.finishedAt) updated.finishedAt = now
  mockRemoteDownloadJobs.set(id, updated)
  return updated
}

function startMockRemoteDownloadJob(id, input, rawURL) {
  void (async () => {
    await wait(280)
    if (!mockRemoteDownloadJobActive(mockRemoteDownloadJobs.get(id))) return
    updateMockRemoteDownloadJob(id, { state: 'connecting' })
    if (rawURL.includes('blocked') || rawURL.includes('fail')) {
      await wait(420)
      if (!mockRemoteDownloadJobActive(mockRemoteDownloadJobs.get(id))) return
      updateMockRemoteDownloadJob(id, { state: 'error', code: 'remote_download_address_blocked' })
      return
    }
    const directory = typeof input.targetDirectory === 'string' ? input.targetDirectory : '/home'
    const name = mockRemoteDownloadName(directory, input.name)
    const totalBytes = 8 * 1024 * 1024
    const isTorrent = mockRemoteDownloadJobs.get(id)?.sourceKind === 'bittorrent'
    const transferMode = isTorrent ? (input.acceleration === 'off' ? 'bt-standard' : 'bt-adaptive') : 'single'
    updateMockRemoteDownloadJob(id, { state: 'transferring', name, totalBytes, transferMode })
    for (const loadedBytes of [512 * 1024, 2 * 1024 * 1024, 5 * 1024 * 1024, totalBytes]) {
      await wait(520)
      if (!mockRemoteDownloadJobActive(mockRemoteDownloadJobs.get(id))) return
      updateMockRemoteDownloadJob(id, {
        state: 'transferring', name, totalBytes,
        ...(isTorrent ? { sourceBytes: loadedBytes, loadedBytes: 0, peers: 4, speedBytes: 2 * 1024 * 1024 } : { loadedBytes }),
      })
    }
    if (isTorrent) {
      updateMockRemoteDownloadJob(id, { transferMode: 'bt-publish', peers: 0, speedBytes: 0 })
      await wait(520)
      if (!mockRemoteDownloadJobActive(mockRemoteDownloadJobs.get(id))) return
    }
    updateMockRemoteDownloadJob(id, { state: 'confirming', name, loadedBytes: totalBytes, totalBytes })
    await wait(620)
    if (!mockRemoteDownloadJobActive(mockRemoteDownloadJobs.get(id))) return
    const entry = {
      name, path: mockFilePath(directory, name), kind: 'file',
      mime: 'application/octet-stream', sizeBytes: totalBytes, mode: '-rw-r--r--',
      owner: 'root', group: 'root', modifiedAt: new Date().toISOString(),
      resourceVersion: `sha256:${'d'.repeat(64)}`, editable: false, previewable: false,
    }
    mockFiles.push(entry)
    updateMockRemoteDownloadJob(id, {
      state: 'complete', code: undefined, name, loadedBytes: totalBytes, totalBytes, entry,
    })
  })()
}

function fileShareAdminView(record, token = '') {
  return {
    id: record.id,
    ...(record.path ? { path: record.path } : {}),
    createdAt: record.createdAt,
    ...(record.expiresAt ? { expiresAt: record.expiresAt } : {}),
    linksAvailable: Boolean(token),
    ...(token ? { sharePath: `/share/file/${token}`, directPath: `/f/${token}` } : {}),
  }
}

function mockLocalDocument(token) {
  const entry = mockLocalApps.get(token)
  const item = items.find(value => value.id === `local-${token}`)
  return {
    token, content: entry.content, resourceVersion: `sha256:${String(entry.revision).padStart(64, '0')}`,
    ...(entry.icon ? { iconUrl: `/api/v1/apps/local/${token}/icon/${String(entry.revision).padStart(12, '0')}` } : {}),
    installed: Boolean(item?.runtime.installed), containerName: token,
  }
}

function mockLocalProblem(content, token) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(token)) return '名称只能使用字母、数字、下划线和短横线，且以字母或数字开头'
  if (items.some(item => item.source !== 'local' && item.token.toLowerCase() === token.toLowerCase())) return `${token} 与应用市场已有应用同名，请换一个名称`
  if (!new RegExp(`^\\s*(local\\s+)?app_id="${token}"`, 'm').test(content)) return `需要 local app_id="${token}"，与名称保持一致，否则无法记录安装状态`
  if (!/^\s*(local\s+)?docker_name="[A-Za-z0-9][A-Za-z0-9_.-]*"/m.test(content)) return '需要静态的 local docker_name="容器名"，并以 docker_app_plus 结尾'
  for (const name of ['docker_app_install', 'docker_app_update', 'docker_app_uninstall']) {
    if (!new RegExp(`^\\s*${name}\\s*\\(\\)`, 'm').test(content)) return `缺少 ${name}() 函数`
  }
  if (!/^\s*docker_app_plus\s*$/m.test(content)) return '本地应用需以 docker_app_plus 注册'
  return ''
}

function syncMockLocalItem(token) {
  const entry = mockLocalApps.get(token)
  const name = entry.content.match(/app_name="([^"]*)"/)?.[1] || token
  const text = entry.content.match(/app_text="([^"]*)"/)?.[1] || ''
  const icon = entry.icon ? mockLocalDocument(token).iconUrl : '/app-icons/thirdparty-default.svg'
  let item = items.find(value => value.id === `local-${token}`)
  if (!item) {
    const template = items.find(value => value.id === 'local-my-notes')
    item = structuredClone(template)
    item.id = `local-${token}`
    item.token = token
    item.slug = token
    item.runtime = { installed: false, state: 'not_installed', ports: [], accessMode: 'not_applicable', updateStatus: 'not_installed', detectedBy: [] }
    items.push(item)
  }
  Object.assign(item, { name_zh: name, name_en: name, desc_zh: text, desc_en: text, icon })
}

async function handleMockLocalApps(request, response, url) {
  const iconMatch = url.pathname.match(/^\/api\/v1\/apps\/local\/([^/]+)\/icon\/[a-f0-9]{12}$/)
  if (iconMatch) {
    const icon = mockLocalApps.get(iconMatch[1])?.icon
    if (request.method !== 'GET' || !icon) { response.writeHead(307, { Location: '/app-icons/thirdparty-default.svg' }); response.end(); return true }
    sendBinary(response, 200, Buffer.from(icon.data, 'base64'), icon.contentType)
    return true
  }
  const itemMatch = url.pathname.match(/^\/api\/v1\/apps\/local(?:\/([^/]+))?$/)
  if (!itemMatch) return false
  const token = itemMatch[1]
  if (!token && request.method === 'POST') {
    const body = await readJSON(request, 600_000)
    const problem = mockLocalProblem(body.content || '', body.token || '')
    if (problem) { send(response, 422, { code: 'local_app_invalid', title: '本地应用配置未通过校验', detail: problem }); return true }
    if (mockLocalApps.has(body.token)) { send(response, 409, { code: 'local_app_exists', title: '同名本地应用已存在', detail: '请换一个名称，或编辑已有应用' }); return true }
    mockLocalApps.set(body.token, { content: body.content, revision: 1, icon: body.icon || null })
    syncMockLocalItem(body.token)
    send(response, 201, mockLocalDocument(body.token))
    return true
  }
  if (!token || !mockLocalApps.has(token)) { send(response, 404, { code: 'app_not_found', title: '本地应用不存在' }); return true }
  const entry = mockLocalApps.get(token)
  if (request.method === 'GET') { send(response, 200, mockLocalDocument(token)); return true }
  const body = await readJSON(request, 600_000)
  if (body.resourceVersion !== mockLocalDocument(token).resourceVersion) {
    send(response, 409, { code: 'resource_conflict', title: '配置已在别处被修改', detail: '请重新加载后再保存' })
    return true
  }
  const installedNow = Boolean(items.find(value => value.id === `local-${token}`)?.runtime.installed)
  if (request.method === 'DELETE') {
    if (installedNow) { send(response, 422, { code: 'local_app_installed', title: '应用已安装', detail: '应用已安装，请先在应用市场卸载后再删除配置' }); return true }
    mockLocalApps.delete(token)
    items.splice(items.findIndex(value => value.id === `local-${token}`), 1)
    response.writeHead(204)
    response.end()
    return true
  }
  if (request.method === 'PUT') {
    const problem = mockLocalProblem(body.content || '', token)
    if (problem) { send(response, 422, { code: 'local_app_invalid', title: '本地应用配置未通过校验', detail: problem }); return true }
    const previous = entry.content.match(/docker_name="([^"]*)"/)?.[1]
    if (installedNow && body.content.match(/docker_name="([^"]*)"/)?.[1] !== previous) {
      send(response, 422, { code: 'local_app_invalid', title: '本地应用配置未通过校验', detail: `应用已安装，docker_name 与 docker_app_service 不能修改（当前为 ${previous}）；如需更换请先卸载` })
      return true
    }
    entry.content = body.content
    entry.revision += 1
    if (body.icon) entry.icon = body.icon
    if (body.removeIcon) entry.icon = null
    syncMockLocalItem(token)
    send(response, 200, mockLocalDocument(token))
    return true
  }
  send(response, 405, { code: 'method_not_allowed' })
  return true
}

const jsonBodies = new WeakMap()
async function readJSON(request, maxBytes = 65_536) {
  const cached = jsonBodies.get(request)
  if (cached) {
    if (cached.length > maxBytes) throw new RangeError('request body exceeds visual mock limit')
    return JSON.parse(cached.toString('utf8') || '{}')
  }
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > maxBytes) throw new RangeError('request body exceeds visual mock limit')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  jsonBodies.set(request, bytes)
  return JSON.parse(bytes.toString('utf8') || '{}')
}

let mockMonitoringCheckRevision = 1
let mockChecksDistributionEnabled = false
// Same node ids the monitoring fixture adds with KPANEL_MOCK_MONITORING=1.
const mockChecksDistributionStates = {
  ['a'.repeat(32)]: 'synced', ['c'.repeat(32)]: 'waiting', ['d'.repeat(32)]: 'pending', ['f'.repeat(32)]: 'unsupported',
}
function mockChecksDistribution() {
  return {
    enabled: mockChecksDistributionEnabled,
    centerChecksAvailable: mockChecksDistributionEnabled,
    desiredResourceVersion: mockChecksDistributionEnabled ? mockMonitoringCheckSnapshot().resourceVersion : undefined,
    nodes: mockChecksDistributionEnabled
      ? visualClusterHosts.filter((host) => mockChecksDistributionStates[host.id]).map((host) => ({
        hostId: host.id, name: host.name, state: mockChecksDistributionStates[host.id],
      }))
      : [],
  }
}
let mockMonitoringChecks = [
  ...['telecom', 'unicom', 'mobile'].flatMap((operator, operatorIndex) =>
    ['beijing', 'shanghai', 'guangzhou'].map((region, regionIndex) => ({
      id: `${operator}-${region}`, kind: 'ping',
      name: `${{ telecom: '电信', unicom: '联通', mobile: '移动' }[operator]} · ${{ beijing: '北京', shanghai: '上海', guangzhou: '广州' }[region]}`,
      target: `192.0.2.${operatorIndex * 3 + regionIndex + 1}`, operator, region,
    }))),
  { id: 'tcp-panel', kind: 'tcp', name: 'KPanel HTTPS', target: 'panel.example.test:443' },
  { id: 'tcp-database', kind: 'tcp', name: '数据库端口', target: 'db.example.test:5432' },
  { id: 'http-home', kind: 'http', name: '官网首页', target: 'https://example.test/' },
  { id: 'http-api', kind: 'http', name: 'API 健康检查', target: 'https://api.example.test/health' },
]

function mockMonitoringCheckSnapshot() {
  return {
    schemaVersion: 1,
    resourceVersion: `sha256:${String(mockMonitoringCheckRevision).padStart(64, '0')}`,
    available: true,
    maxItems: 16,
    items: mockMonitoringChecks,
  }
}

// Mirrors the Agent's classification closely enough to review the dialog.
let mockTrafficRevision = 1
let mockTrafficSelection = { include: [], exclude: [] }
const mockTrafficCounters = [
  { name: 'docker0', receivedBytes: 7_340_032, sentBytes: 52_428_800, defaultRoute: false, virtual: true },
  { name: 'eth0', receivedBytes: 1_288_490_188_800, sentBytes: 322_122_547_200, defaultRoute: true, virtual: false },
  { name: 'lo', receivedBytes: 1_048_576, sentBytes: 1_048_576, defaultRoute: false, virtual: false },
  { name: 'warp', receivedBytes: 85_899_345_920, sentBytes: 12_884_901_888, defaultRoute: false, virtual: false },
  ...['3f2a1c9', '8b04d6e', 'c71e5a2', 'e9d3b40'].map((id, index) => ({
    name: `veth${id}`, receivedBytes: (index + 1) * 524_288_000, sentBytes: (index + 2) * 104_857_600, defaultRoute: false, virtual: true,
  })),
]

function mockTrafficInterfacesSnapshot() {
  const { include, exclude } = mockTrafficSelection
  const present = new Set(mockTrafficCounters.map((entry) => entry.name))
  const chosen = include.filter((name) => present.has(name))
  const interfaces = mockTrafficCounters.map(({ defaultRoute, ...entry }) => {
    let reason = defaultRoute ? 'default-route' : 'not-default-route'
    if (entry.name === 'lo') reason = 'loopback'
    else if (exclude.includes(entry.name)) reason = 'excluded'
    else if (chosen.length) reason = chosen.includes(entry.name) ? 'selected' : 'not-selected'
    return { ...entry, counted: ['default-route', 'selected'].includes(reason), reason }
  })
  for (const name of include) {
    if (!present.has(name)) interfaces.push({ name, receivedBytes: 0, sentBytes: 0, counted: false, reason: 'missing' })
  }
  interfaces.sort((left, right) => left.name.localeCompare(right.name))
  return {
    selection: { include: [...include], exclude: [...exclude] },
    interfaces,
    resourceVersion: `sha256:${String(mockTrafficRevision).padStart(64, '0')}`,
  }
}

let mockPreferences = { resourceVersion: mockRevision(1) }
let mockPreferencesRevision = 1

// Explicit UI-only approval fixture: no provider or host operation is invoked.
const mockAISession = {
  id: 'mock-security', title: 'Mock · 文件内容授权', providerId: 'mock-provider', modelId: 'mock-model',
  providerName: 'Mock', modelName: 'Mock', modelAvailable: true, approvalMode: 'auto', thinkingLevel: 'medium',
  pinned: false, archived: false, running: true, activeRunId: 'mock-security-run',
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), lastMessageAt: new Date().toISOString(),
}
const mockAIRead = {
  id: 'mock-security-read', runId: 'mock-security-run', sessionId: mockAISession.id, name: 'host_file_read',
  status: 'pending_approval', requiresApproval: true, argumentsPreview: '{"path":"/root/.docker/config.json"}',
  approvalPreview: '{"path":"/root/.docker/config.json"}', createdAt: new Date().toISOString(),
}
async function mockAIApproval(request, response, url) {
  const prefix = '/api/v1/ai/'
  if (!url.pathname.startsWith(prefix)) return false
  const route = url.pathname.slice(prefix.length)
  const run = { id: mockAIRead.runId, sessionId: mockAISession.id, status: mockAISession.running ? 'pending_approval' : 'completed', providerId: mockAISession.providerId, modelId: mockAISession.modelId, approvalMode: 'auto' }
  if (request.method === 'GET' && route === 'providers') send(response, 200, [{ id: mockAISession.providerId, name: 'Mock · 无外部服务', enabled: true }])
  else if (request.method === 'GET' && route === 'models') send(response, 200, [{ id: mockAISession.modelId, providerId: mockAISession.providerId, modelId: 'mock', displayName: 'Mock', contextWindow: 8192, enabled: true, isDefault: true, toolCalling: true }])
  else if (request.method === 'GET' && route === 'sessions') send(response, 200, [mockAISession])
  else if (request.method === 'GET' && route === `sessions/${mockAISession.id}/messages`) send(response, 200, { items: [], toolCalls: [mockAIRead] })
  else if (request.method === 'GET' && route === `runs/${run.id}/events`) {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    response.write(`event: run.snapshot\ndata: ${JSON.stringify({ run, toolCalls: [mockAIRead], messages: [] })}\n\n`)
    if (!mockAISession.running) response.write(`event: run.completed\ndata: ${JSON.stringify(run)}\n\n`)
    response.end()
  } else if (request.method === 'POST' && route === `runs/${run.id}/decision`) {
    const input = await readJSON(request)
    if (input.toolCallId !== mockAIRead.id || typeof input.approve !== 'boolean') send(response, 400, { code: 'mock_approval_invalid', title: 'Mock · 请检查授权请求' })
    else {
      mockAIRead.status = input.approve ? 'completed' : 'rejected'
      mockAIRead.resultPreview = 'Mock · 仅演示授权状态，没有读取文件或请求模型。'
      mockAISession.running = false
      send(response, 200, { accepted: true })
    }
  } else send(response, 422, { code: 'mock_ai_unsupported', title: 'Mock · 此预览只演示文件内容授权' })
  return true
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:8080')
  if (await mockMusic(request, response, url, send, readJSON)) return
  if (await mockBrowserComponent(request, response, url, send, readJSON)) return
  if (await mockAIApproval(request, response, url)) return
  if (await mockSiteMonitoring(request, response, url, send, readJSON)) return
  if (mockTutorials(request, response, url, send)) return
  if (await mockBackups(request, response, url, send, readJSON)) return
  if (await mockShareThemes(request, response, url, send, readJSON)) return
  if (await mockScenePacks(request, response, url, send, readJSON)) return
  if (await mockDesktopWallpapers(request, response, url, send)) return
  if (await mockGallery(request, response, url, send, readJSON)) return
  if (await mockOffers(request, response, url, send)) return
  if (url.pathname === '/api/v1/settings/preferences' && request.method === 'GET') {
    send(response, 200, mockPreferences)
    return
  }
  if (url.pathname === '/api/v1/settings/preferences' && request.method === 'PUT') {
    let input
    try {
      input = await readJSON(request, 1 << 20)
    } catch (error) {
      if (error instanceof RangeError) return send(response, 413, { title: 'Request body too large', code: 'request_too_large' })
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return send(response, 400, { title: 'Invalid JSON', code: 'invalid_json' })
    }
    if (input.expectedResourceVersion !== mockPreferences.resourceVersion) {
      send(response, 409, { title: 'Preferences changed', code: 'resource_version_changed' })
      return
    }
    const changes = {}
    if (input.browser && typeof input.browser.startURL === 'string') changes.browser = input.browser
    if (['zh-CN', 'zh-TW', 'en-US'].includes(input.locale)) changes.locale = input.locale
    if (input.cinemaPlayback !== undefined) {
      const entries = input.cinemaPlayback?.entries
      const keys = new Set()
      const valid = Array.isArray(entries) && entries.length <= 50 && entries.every(item => {
        if (!item || typeof item.path !== 'string' || !item.path.startsWith('/') || Buffer.byteLength(item.path) > 4096 || /[\u0000-\u001f\u007f\\]/u.test(item.path) || item.path.slice(1).split('/').some(p => !p || p === '.' || p === '..') || typeof item.hostId !== 'string' || !/^[A-Za-z0-9_-]{0,128}$/.test(item.hostId) || typeof item.fileVersion !== 'string' || !item.fileVersion || Buffer.byteLength(item.fileVersion) > 256 || /[\u0000-\u001f\u007f]/u.test(item.fileVersion) || typeof item.completed !== 'boolean' || !Number.isFinite(item.position) || !Number.isFinite(item.duration) || item.position < 0 || item.duration <= 0 || item.duration > 31536000 || item.position > item.duration) return false
        const key = JSON.stringify([item.hostId, item.path]); if (keys.has(key)) return false; keys.add(key); return true
      })
      if (!valid) { send(response, 422, { title: 'Preferences are invalid', code: 'preferences_invalid' }); return }
      changes.cinemaPlayback = { entries: [...entries.map(({path,hostId,fileVersion,position,duration,completed})=>({path,hostId,fileVersion,position,duration,completed})), ...(mockPreferences.cinemaPlayback?.entries ?? []).filter(item => !keys.has(JSON.stringify([item.hostId,item.path])))].slice(0,50) }
    }
    if (input.desktop && Array.isArray(input.desktop.windows) && input.desktop.windows.length <= 8
      && Array.isArray(input.desktop.windowSizes) && input.desktop.windowSizes.length <= 32) changes.desktop = input.desktop
    for (const key of ['galleryLocation', 'musicLocation', 'cinemaLocation']) {
      const location = input[key]
      if (!location) continue
      const path = location.path
      const host = location.hostId
      const validPath = typeof path === 'string' && path.length <= 1024 && path === path.trim() && path.startsWith('/')
        && !/[\u0000-\u001f\u007f\\]/u.test(path) && (path === '/' ? key !== 'galleryLocation' : path.slice(1).split('/').every(part => part && part !== '.' && part !== '..'))
      if (!validPath || typeof host !== 'string' || !/^[A-Za-z0-9_-]{0,128}$/.test(host) || (key === 'galleryLocation' && host)) {
        send(response, 422, { title: 'Preferences are invalid', code: 'preferences_invalid' })
        return
      }
      changes[key] = { path, hostId: host }
    }
    if (input.musicPlayback != null) {
      const value = input.musicPlayback
      const validPath = typeof value.path === 'string' && Buffer.byteLength(value.path, 'utf8') <= 4096
        && (value.path === '' || (value.path.startsWith('/') && !/[\u0000-\u001f\u007f\\]/u.test(value.path)
          && value.path.slice(1).split('/').every(part => part && part !== '.' && part !== '..')))
      if (!validPath || typeof value.hostId !== 'string' || !/^[A-Za-z0-9_-]{0,128}$/.test(value.hostId)
        || typeof value.position !== 'number' || !Number.isFinite(value.position) || value.position < 0 || value.position > 31536000
        || typeof value.playing !== 'boolean' || typeof value.shuffle !== 'boolean' || !['off', 'all', 'one'].includes(value.repeat)
        || (value.path === '' && (value.hostId || value.position || value.playing))) {
        send(response, 422, { title: 'Preferences are invalid', code: 'preferences_invalid' })
        return
      }
      let queue
      if (value.queue != null) {
        const seen = new Set(); let bytes = 0
        if (!Array.isArray(value.queue) || value.queue.length > 2000 || value.queue.some(item => {
          if (!item || typeof item.path !== 'string' || !item.path.startsWith('/') || Buffer.byteLength(item.path) > 4096 || /[\u0000-\u001f\u007f\\]/u.test(item.path) || item.path.slice(1).split('/').some(part => !part || part === '.' || part === '..') || typeof item.hostId !== 'string' || !/^[A-Za-z0-9_-]{0,128}$/.test(item.hostId)) return true
          const key = JSON.stringify([item.hostId, item.path]); bytes += Buffer.byteLength(item.path) + item.hostId.length
          if (seen.has(key) || bytes > 256 * 1024) return true
          seen.add(key); return false
        })) { send(response, 422, { title: 'Preferences are invalid', code: 'preferences_invalid' }); return }
        queue = value.queue.map(item => ({ path: item.path, hostId: item.hostId }))
      }
      changes.musicPlayback = { path: value.path, hostId: value.hostId, position: value.position, playing: value.playing, repeat: value.repeat, shuffle: value.shuffle, ...(queue ? { queue } : {}) }
    }
    if (!Object.keys(changes).length) {
      send(response, 422, { title: 'Preferences are invalid', code: 'preferences_invalid' })
      return
    }
    mockPreferences = { ...mockPreferences, ...changes, resourceVersion: mockRevision(++mockPreferencesRevision) }
    send(response, 200, mockPreferences)
    return
  }
  // Appearance sync reads this on every page; without it previews show a load failure toast.
  if (url.pathname === '/api/v1/settings/appearance' && request.method === 'GET') {
    send(response, 200, mockAppearance)
    return
  }
  if (url.pathname === '/api/v1/settings/appearance' && request.method === 'PUT') {
    const input = await readJSON(request)
    const { expectedResourceVersion: _expected, ...changes } = input
    mockAppearanceRevision += 1
    mockAppearance = { ...mockAppearance, ...changes, configured: true, resourceVersion: mockRevision(mockAppearanceRevision) }
    send(response, 200, mockAppearance)
    return
  }
  if (url.pathname === '/api/v1/system/traffic-interfaces' && request.method === 'GET') {
    send(response, 200, mockTrafficInterfacesSnapshot())
    return
  }
  if (url.pathname === '/api/v1/system/traffic-interfaces' && request.method === 'PUT') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockTrafficInterfacesSnapshot().resourceVersion) {
      send(response, 409, { title: '流量统计网卡已被修改', code: 'traffic_interfaces_changed' })
      return
    }
    mockTrafficSelection = {
      include: Array.isArray(input.include) ? input.include : [],
      exclude: Array.isArray(input.exclude) ? input.exclude : [],
    }
    mockTrafficRevision += 1
    send(response, 200, mockTrafficInterfacesSnapshot())
    return
  }
  if (url.pathname === '/api/v1/monitoring/checks/distribution') {
    if (request.method === 'PUT') {
      const input = await readJSON(request)
      mockChecksDistributionEnabled = input.enabled === true
    }
    send(response, 200, mockChecksDistribution())
    return
  }
  if (url.pathname === '/api/v1/monitoring/checks' && request.method === 'GET') {
    send(response, 200, mockMonitoringCheckSnapshot())
    return
  }
  if (url.pathname === '/api/v1/monitoring/checks' && request.method === 'PUT') {
    const input = await readJSON(request)
    const current = mockMonitoringCheckSnapshot()
    if (input.expectedResourceVersion !== current.resourceVersion) {
      send(response, 409, { title: '监控检测项已被修改', code: 'monitoring_checks_changed' })
      return
    }
    mockMonitoringChecks = Array.isArray(input.items) ? input.items : mockMonitoringChecks
    mockMonitoringCheckRevision += 1
    send(response, 200, mockMonitoringCheckSnapshot())
    return
  }
  if (request.method === 'GET' && ['/api/v1/monitoring/history', '/api/v1/monitoring/cluster-history'].includes(url.pathname)) {
    const remote = url.pathname.endsWith('/cluster-history')
    const id = url.searchParams.get('hostId')
    if (remote && !visualClusterHosts.some((host) => !host.isLocal && host.id === id)) {
      send(response, 404, { title: '所选主机已移除或不存在，请重新选择主机。', code: 'cluster_host_not_found' })
    } else if (remote && id === 'c'.repeat(32)) {
      send(response, 503, { title: '节点当前离线，连接恢复后可查询历史。', code: 'cluster_history_unavailable' })
    } else if (remote && id === 'f'.repeat(32)) {
      send(response, 426, { title: '当前节点版本尚不支持远程历史，请升级节点后重试。', code: 'monitoring_upgrade_required' })
    } else {
      const history = mockMonitoringHistory(url, remote)
      send(response, 200, history)
    }
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/auth/bootstrap') {
    send(response, 200, { required: false })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/auth/session') {
    send(response, 200, {
      user: { id: 'visual-test', username: 'admin', displayName: 'Admin', role: 'owner' },
      csrfToken: 'visual-test-csrf',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/settings/panel-access') {
    send(response, 200, mockPanelAccess)
    return
  }
  if (request.method === 'PUT' && url.pathname === '/api/v1/settings/panel-access/self-signed-tls') {
    const body = await readJSON(request)
    const previous = mockPanelAccess.selfSignedTls
    const reissue = !previous.fingerprintSha256 || body.regenerate === true
    const seed = Date.now()
    const fingerprint = reissue
      ? Array.from({ length: 32 }, (_, index) => ((index * 37 + seed) % 256).toString(16).padStart(2, '0').toUpperCase()).join(':')
      : previous.fingerprintSha256
    mockPanelAccess = {
      ...mockPanelAccess,
      selfSignedTls: body.enabled === true
        ? {
            enabled: true,
            fingerprintSha256: fingerprint,
            notBefore: new Date().toISOString(),
            notAfter: new Date(Date.now() + 825 * 86_400_000).toISOString(),
            hosts: ['127.0.0.1', '::1', 'localhost'],
          }
        : { ...previous, enabled: false },
    }
    send(response, 200, mockPanelAccess)
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/settings/panel-access/self-signed-tls/certificate') {
    response.writeHead(200, { 'Content-Type': 'application/x-pem-file', 'Content-Disposition': 'attachment; filename="kpanel-self-signed.crt"' })
    response.end('-----BEGIN CERTIFICATE-----\nTU9DSw==\n-----END CERTIFICATE-----\n')
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/settings/panel-access/domain-check') {
    const body = await readJSON(request)
    const domain = String(body.domain || '').toLowerCase()
    send(response, 200, domain.startsWith('fail')
      ? { domain, reachable: false, matched: false, problem: 'certificate_invalid' }
      : { domain, reachable: true, matched: true })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/sites') {
    const body = await readJSON(request)
    const domain = String(body.primaryDomain || '')
    const site = {
      id: (mockCreatedSites.length + 1).toString(16).padStart(32, 'f'),
      primaryDomain: domain,
      domains: [domain],
      kind: 'reverse_proxy',
      enabled: true,
      health: 'healthy',
      consistency: 'in_sync',
      origin: 'web',
      target: String(body.upstream || ''),
      resourceVersion: 'sha256:' + 'a'.repeat(64),
      tls: { enabled: true, status: 'valid', expiresAt: '2027-01-14T00:00:00Z' },
      allowedActions: ['update', 'delete'],
    }
    mockCreatedSites.push(site)
    mockCreatedSiteAccess(site.id, body.accessPassword)
    send(response, 201, site)
    return
  }
  const appAccessMatch = url.pathname.match(/^\/api\/v1\/apps\/([^/]+)\/direct_access$/)
  if (request.method === 'POST' && appAccessMatch) {
    const body = await readJSON(request)
    const app = items.find((item) => item.id === appAccessMatch[1] && item.runtime.installed)
    if (!app) { send(response, 404, { code: 'app_not_found' }); return }
    app.runtime.accessMode = body.accessMode === 'domain_only' ? 'domain_only' : 'direct'
    send(response, 200, { ok: true, resourceVersion: app.runtime.resourceVersion })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/settings/security-entry') {
    send(response, 200, { enabled: false, resourceVersion: mockRevision(520) })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/settings/totp') {
    send(response, 200, { enabled: false, recoveryCodesRemaining: 0 })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/settings/automatic-update') {
    send(response, 200, mockAutomaticUpdate)
    return
  }
  if (request.method === 'PUT' && url.pathname === '/api/v1/settings/automatic-update') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockAutomaticUpdate.resourceVersion) {
      send(response, 409, { title: '自动更新设置已变化，请刷新后重试', status: 409, code: 'resource_version_changed' })
      return
    }
    if (typeof input.enabled !== 'boolean' || !['stable', 'preview'].includes(input.channel)) {
      send(response, 422, { title: '自动更新策略无效', status: 422, code: 'validation_failed' })
      return
    }
    mockAutomaticUpdateRevision += 1
    mockAutomaticUpdate = {
      ...mockAutomaticUpdate,
      enabled: input.enabled,
      state: input.enabled ? 'idle' : 'disabled',
      channel: input.channel,
      canInstall: false,
      installRequested: false,
      candidateVersion: '',
      candidateImageDigest: '',
      candidateFirstSeenAt: undefined,
      resourceVersion: mockRevision(501 + mockAutomaticUpdateRevision),
    }
    send(response, 200, mockAutomaticUpdate)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/settings/automatic-update/check') {
    mockAutomaticUpdateRevision += 1
    const preview = mockAutomaticUpdate.channel === 'preview'
    mockAutomaticUpdate = {
      ...mockAutomaticUpdate,
      state: preview ? 'waiting' : (mockAutomaticUpdate.enabled ? 'idle' : 'disabled'),
      canInstall: preview,
      installRequested: false,
      candidateVersion: preview ? '1.18.0-rc.1' : '',
      candidateImageDigest: preview ? `sha256:${'b'.repeat(64)}` : '',
      candidateFirstSeenAt: preview ? new Date().toISOString() : undefined,
      lastCheckedAt: new Date().toISOString(),
      resourceVersion: mockRevision(501 + mockAutomaticUpdateRevision),
    }
    send(response, 200, mockAutomaticUpdate)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/settings/automatic-update/install') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockAutomaticUpdate.resourceVersion) {
      send(response, 409, { title: '自动更新设置已变化，请刷新后重试', status: 409, code: 'resource_version_changed' })
      return
    }
    if (!mockAutomaticUpdate.canInstall || !mockAutomaticUpdate.candidateVersion) {
      send(response, 409, { title: '当前没有可安装的更新', status: 409, code: 'automatic_update_not_available' })
      return
    }
    mockAutomaticUpdateRevision += 1
    mockAutomaticUpdate = {
      ...mockAutomaticUpdate,
      state: 'queued',
      canInstall: false,
      installRequested: true,
      resourceVersion: mockRevision(501 + mockAutomaticUpdateRevision),
    }
    send(response, 202, mockAutomaticUpdate)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/desktop/icon-preview') {
    const input = await readJSON(request)
    if (input.source === 'image' ? input.url === 'https://example.com/icon.png' : input.url === 'https://github.com/' || input.url === 'https://example.com/') {
      sendBinary(response, 200, mockShortcutIcon, 'image/png')
    } else send(response, 404, { title: 'Mock icon not found', code: 'desktop_icon_preview_not_found' })
    return
  }
  const desktopSiteIcon = url.pathname.match(/^\/api\/v1\/desktop\/(sites|shortcuts)\/([a-f0-9]{32})\/icon$/)
  if (desktopSiteIcon) {
    const id = desktopSiteIcon[2]
    const icons = desktopSiteIcon[1] === 'sites' ? desktopSiteIcons : desktopShortcutIcons
    if (request.method === 'PUT') {
      const chunks = []; let size = 0
      for await (const chunk of request) {
        size += chunk.length
        if (size > 256 * 1024) { send(response, 413, { title: 'Icon exceeds 256 KiB' }); return }
        chunks.push(chunk)
      }
      const data = Buffer.concat(chunks)
      const contentType = request.headers['content-type']
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType) || !size) { send(response, 422, { title: 'Invalid icon' }); return }
      if (!icons.has(id) && icons.size >= 512) { send(response, 507, { title: 'Icon limit reached' }); return }
      const version = createHash('sha256').update(data).digest('hex')
      icons.set(id, { data, contentType, version })
      send(response, 200, { iconVersion: version, iconURL: url.pathname + '?v=' + version })
    } else if (request.method === 'DELETE') {
      icons.delete(id); response.writeHead(204); response.end()
    } else if (request.method === 'GET' && icons.has(id)) {
      const icon = icons.get(id)
      sendBinary(response, 200, icon.data, icon.contentType)
    } else send(response, 404, { title: 'Icon not found' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/desktop/workspace') {
    send(response, 200, desktopWorkspaceWithIcons())
    return
  }
  if (request.method === 'PUT' && url.pathname === '/api/v1/desktop/workspace') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== desktopWorkspace.resourceVersion) {
      send(response, 409, { title: 'Desktop workspace changed', code: 'desktop_workspace_changed' })
      return
    }
    commitDesktopWorkspace(input)
    send(response, 200, desktopWorkspaceWithIcons())
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/agent/health') {
    send(response, 200, {
      status: 'ok',
      version: '0.16.0',
      protocolVersion: 'v1',
      readOnly: false,
      checkedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/port-usage') {
    send(response, 200, {
      resourceVersion: `sha256:${'e'.repeat(64)}`,
      entries: portUsageEntries,
      total: portUsageEntries.length,
      truncated: false,
      observedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/cluster/notifications/history') {
    const hosts = mockNotificationHosts
    const events = [...mockNotificationEvents]
    if (process.env.KPANEL_MOCK_NOTIFICATION_EVENTS) {
      const injected = JSON.parse(await readFile(process.env.KPANEL_MOCK_NOTIFICATION_EVENTS, 'utf8'))
      if (!Array.isArray(injected) || injected.length > 100) throw new Error('Mock notification fixture must contain at most 100 events')
      events.unshift(...injected)
      events.sort((a, b) => Number(b.id) - Number(a.id))
    }
    const q = url.searchParams
    const filtered = events.filter(event => (!q.get('host') || event.hostId === q.get('host')) && (!q.get('rule') || event.rule === q.get('rule')) &&
      (!q.get('kind') || event.kind === q.get('kind')) && (!q.get('delivery') || event.delivery === q.get('delivery')) &&
      (!q.get('since') || event.createdAt >= q.get('since')) && (!q.get('until') || event.createdAt <= q.get('until')) &&
      (!q.get('cursor') || Number(event.id) < Number(q.get('cursor'))) &&
      (!q.get('search') || (event.hostName + event.message).toLowerCase().includes(q.get('search').toLowerCase())))
    const limit = Math.min(100, Math.max(1, Number(q.get('limit')) || 50))
    const items = filtered.slice(0, limit)
    send(response, 200, { items, hosts, nextCursor: filtered.length > limit ? items.at(-1).id : undefined, retentionDays: 30, maxEvents: 2000, maxBytes: 4194304 })
    return
  }
  if ((request.method === 'PUT' && url.pathname === '/api/v1/cluster/notifications/channels') || (request.method === 'POST' && ['/api/v1/cluster/notifications/channels/test', '/api/v1/cluster/notifications/channels/discover'].includes(url.pathname))) {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockNotificationSnapshot.resourceVersion) {
      send(response, 409, { code: 'cluster_notifications_changed', title: 'Mock revision conflict' }); return
    }
    const providers = new Set(['telegram', 'feishu', 'dingtalk', 'wecom', 'smtp', 'bark', 'ntfy', 'gotify', 'discord', 'slack'])
    if (!providers.has(input.provider)) { send(response, 422, { code: 'cluster_notifications_unsupported_provider' }); return }
    const channels = [...mockNotificationSnapshot.channels]
    const index = channels.findIndex(item => item.provider === input.provider)
    if (request.method === 'PUT') {
      if (input.remove) {
        if (index >= 0) channels.splice(index, 1)
        if (input.provider === 'telegram') delete mockNotificationSnapshot.telegramBinding
      }
      else {
        if (index < 0 && !input.credential) { send(response, 422, { code: 'cluster_notifications_credential_required' }); return }
        if (input.credential?.includes('fail.example')) { send(response, 502, { code: 'cluster_notifications_channel_unavailable' }); return }
        const waiting = input.provider === 'telegram' && (Boolean(input.credential) || !channels[index]?.ready)
        const channel = { provider: input.provider, enabled: Boolean(input.enabled), configured: true, ready: !waiting, status: waiting ? 'waiting_for_chat' : 'ready', lastCheckedAt: new Date().toISOString() }
        if (waiting) mockNotificationSnapshot.telegramBinding = { command: `/start mock-${randomBytes(12).toString('hex')}`, expiresAt: new Date(Date.now() + 300_000).toISOString() }
        if (index < 0) channels.push(channel); else channels[index] = channel
      }
    } else if (index < 0) { send(response, 422, { code: 'cluster_notifications_channel_not_configured' }); return }
    else if (input.provider === 'telegram' && url.pathname.endsWith('/discover')) {
      if (!mockNotificationSnapshot.telegramBinding) {
        mockNotificationSnapshot.telegramBinding = { command: `/start mock-${randomBytes(12).toString('hex')}`, expiresAt: new Date(Date.now() + 300_000).toISOString() }
      } else {
        // Simulate receipt of the displayed proof; this fixture never contacts Telegram.
        channels[index] = { ...channels[index], ready: true, status: 'ready' }
        delete mockNotificationSnapshot.telegramBinding
      }
    } else if (!channels[index].ready) { send(response, 422, { code: 'cluster_notifications_channel_not_ready' }); return }
    mockNotificationRevision += 1
    mockNotificationSnapshot = { ...mockNotificationSnapshot, multiChannel: true, channels, resourceVersion: mockRevision(mockNotificationRevision) }
    send(response, 200, mockNotificationSnapshot); return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/cluster/notifications') {
    mockNotificationSnapshot.resources.observedAt = new Date().toISOString()
    send(response, 200, mockNotificationSnapshot)
    return
  }
  if (request.method === 'PUT' && url.pathname === '/api/v1/cluster/notifications') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockNotificationSnapshot.resourceVersion) {
      send(response, 409, { title: '通知设置已发生变化', status: 409, code: 'cluster_notifications_changed' })
      return
    }
    const supportedProviders = new Set(['telegram', 'feishu', 'dingtalk', 'wecom'])
    const provider = supportedProviders.has(input.provider) ? input.provider : mockNotificationSnapshot.provider
    const credentialProvided = typeof input.channelCredential === 'string' && input.channelCredential.trim() !== ''
    if (!mockNotificationSnapshot.multiChannel && provider !== mockNotificationSnapshot.provider && !credentialProvided) {
      send(response, 422, { title: '请先输入所选通知渠道的凭据', status: 422, code: 'cluster_notifications_credential_required' })
      return
    }
    const channel = credentialProvided
      ? { provider, configured: true, ready: true, status: 'ready', lastCheckedAt: new Date().toISOString(), lastSuccessAt: new Date().toISOString() }
      : mockNotificationSnapshot.channel
    mockNotificationRevision += 1
    mockNotificationSnapshot = {
      ...mockNotificationSnapshot,
      enabled: Boolean(input.enabled),
      locale: ['zh-CN', 'zh-TW', 'en-US'].includes(input.locale) ? input.locale : 'zh-CN',
      rules: input.rules ? { ...input.rules, resourceAlerts: input.rules.resourceAlerts ?? mockNotificationSnapshot.rules.resourceAlerts } : mockNotificationSnapshot.rules,
      provider,
      channel,
      telegram: provider === 'telegram'
        ? { configured: channel.configured, ready: channel.ready, status: channel.status, lastCheckedAt: channel.lastCheckedAt, lastSuccessAt: channel.lastSuccessAt }
        : { configured: false, ready: false, status: 'not_configured' },
      resourceVersion: mockRevision(mockNotificationRevision),
      updatedAt: new Date().toISOString(),
    }
    send(response, 200, mockNotificationSnapshot)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/cluster/notifications/discover') {
    if (mockNotificationSnapshot.provider !== 'telegram' || !mockNotificationSnapshot.channel.configured) {
      send(response, 422, { title: '通知渠道尚未就绪', status: 422, code: 'cluster_notifications_not_ready' })
      return
    }
    const now = new Date().toISOString()
    mockNotificationSnapshot.channel = { ...mockNotificationSnapshot.channel, ready: true, status: 'ready', botUsername: 'kpanel_preview_bot', lastCheckedAt: now, lastSuccessAt: now }
    mockNotificationSnapshot.telegram = { ...mockNotificationSnapshot.channel }
    send(response, 200, mockNotificationSnapshot)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/cluster/notifications/test') {
    if (!mockNotificationSnapshot.channel.ready) {
      send(response, 422, { title: '通知渠道尚未就绪', status: 422, code: 'cluster_notifications_channel_not_ready' })
      return
    }
    const now = new Date().toISOString()
    mockNotificationSnapshot.channel = { ...mockNotificationSnapshot.channel, lastCheckedAt: now, lastSuccessAt: now }
    if (mockNotificationSnapshot.provider === 'telegram') mockNotificationSnapshot.telegram = { ...mockNotificationSnapshot.channel }
    send(response, 200, mockNotificationSnapshot)
    return
  }
  const hostRemoteAccessMatch = url.pathname.match(/^\/api\/v1\/cluster\/hosts\/([^/]+)\/remote-access$/)
  if (hostRemoteAccessMatch) {
    const id = decodeURIComponent(hostRemoteAccessMatch[1])
    if (request.method === 'GET') { send(response, 200, mockHostRemoteAccess(id)); return }
    if (request.method === 'PUT') {
      const input = await readJSON(request)
      if (input.expectedResourceVersion !== mockClusterRemoteAccess.resourceVersion) { send(response, 409, { code: 'remote_access_changed', title: 'Mock revision conflict' }); return }
      if (typeof input.terminalEnabled !== 'boolean' || typeof input.filesEnabled !== 'boolean') { send(response, 422, { code: 'remote_access_invalid' }); return }
      mockHostRemotePreferences.set(id, { terminalEnabled: input.terminalEnabled, filesEnabled: input.filesEnabled })
      mockClusterRemoteAccess.resourceVersion = randomBytes(16).toString('hex')
      send(response, 200, mockHostRemoteAccess(id)); return
    }
  }
  if (url.pathname === '/api/v1/cluster/remote-access') {
    if (request.method === 'GET') { send(response, 200, mockClusterRemoteAccess); return }
    if (request.method === 'PUT') {
      const input = await readJSON(request)
      if (input.expectedResourceVersion !== mockClusterRemoteAccess.resourceVersion) { send(response, 409, { code: 'remote_access_changed', title: 'Mock revision conflict' }); return }
      if (typeof input.terminalEnabled !== 'boolean' || typeof input.filesEnabled !== 'boolean') { send(response, 422, { code: 'remote_access_invalid' }); return }
      mockClusterRemoteAccess = { terminalEnabled: input.terminalEnabled, filesEnabled: input.filesEnabled, available: true, resourceVersion: randomBytes(16).toString('hex') }
      send(response, 200, { ...mockClusterRemoteAccess, pendingTerminalCleanup: 0 }); return
    }
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/cluster/share') {
    send(response, 200, mockClusterShareSettings)
    return
  }
  const publicClusterShareMatch = url.pathname.match(/^\/api\/v1\/public\/cluster-share\/([a-f0-9]{64})$/)
  if (request.method === 'GET' && publicClusterShareMatch) {
    send(response, publicClusterShareMatch[1] === visualClusterShareToken ? 200 : 404, publicClusterShareMatch[1] === visualClusterShareToken ? { ...visualClusterPublicSnapshot(), theme: activeShareTheme() } : { title: '分享不存在', status: 404, code: 'not_found' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/files') {
    const requestedPath = url.searchParams.get('path') || '/'
    const search = (url.searchParams.get('search') || '').trim().toLowerCase()
    const entries = mockFiles.filter((entry) => (
      mockFileParent(entry.path) === requestedPath
      && (!search || entry.name.toLowerCase().includes(search))
    ))
    send(response, 200, {
      path: requestedPath, entries, offset: 0, total: entries.length, totalKnown: true,
      truncated: false, scanTruncated: false, archiveManagementAvailable: true, archiveMemberDownloadAvailable: true, readAt: new Date().toISOString(),
    })
    return
  }
  // Archive preview is explicitly simulated; no files or host tasks are written.
  if (request.method === 'POST' && url.pathname === '/api/v1/files/archive-contents') {
    const input = await readJSON(request)
    const source = mockFiles.find(item => item.path === input.path)
    if (!source || source.resourceVersion !== input.resourceVersion) { send(response, 409, { title: '文件状态已变化，请刷新后重试', code: 'file_conflict' }); return }
    const members = [
      { path: 'assets', name: 'assets', kind: 'directory', sizeBytes: 0 },
      { path: 'assets/app.js', name: 'app.js', kind: 'file', sizeBytes: 384012 },
      { path: 'assets/main.css', name: 'main.css', kind: 'file', sizeBytes: 28910 },
      { path: 'index.html', name: 'index.html', kind: 'file', sizeBytes: 4852 },
      { path: 'README.md', name: 'README.md', kind: 'file', sizeBytes: 1208 },
    ].map(item => ({ ...item, modifiedAt: source.modifiedAt }))
    const directory = input.directory || ''
    const entries = members.filter(item => input.search ? (!directory || item.path.startsWith(`${directory}/`)) && item.path.toLowerCase().includes(input.search.toLowerCase()) : mockFileParent(`/${item.path}`) === `/${directory}`)
    send(response, 200, { path: input.path, resourceVersion: input.resourceVersion, directory, entries, total: entries.length, truncated: false }); return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/files/entries') {
    const { paths = [] } = await readJSON(request)
    send(response, 200, { entries: mockFiles.filter(item => paths.includes(item.path)), unavailable: paths.filter(path => !mockFiles.some(item => item.path === path)) }); return
  }
  if (url.pathname === '/api/v1/files/archive-jobs') {
    if (request.method === 'GET') {
      const id = url.searchParams.get('id')
      send(response, id && !mockArchiveJobs.has(id) ? 404 : 200, id ? mockArchiveJobs.get(id) || { title: '任务不存在' } : { items: [...mockArchiveJobs.values()].reverse() }); return
    }
    if (request.method === 'POST') {
      const requestBody = await readJSON(request)
      if (requestBody.operation === 'create') {
        const input = requestBody.input
        const id = (++mockArchiveCounter).toString(16).padStart(32, '0')
        const now = new Date().toISOString()
        const extractFormat = input.sources.length === 1 ? input.sources[0]?.match(/\.(tar\.gz|tgz|zip|tar)$/i)?.[1]?.toLowerCase().replace('tgz', 'tar.gz') : undefined
        const job = { id, action: input.action, name: input.sources.length > 1 && input.action === 'extract' ? `${input.sources.length} 个压缩包` : input.name, target: input.target, sources: input.sources, archiveEntries: input.archiveEntries, format: input.action === 'compress' ? input.format : extractFormat, state: 'queued', entries: 0, processedBytes: 0, createdAt: now, updatedAt: now, result: { action: input.action, succeeded: [], failed: [] } }
        mockArchiveJobs.set(id, job)
        void (async () => {
          await wait(500); if (job.state !== 'queued') return
          job.state = 'running'
          for (let index = 1; index <= 3; index++) { await wait(900); if (job.state !== 'running') return; job.entries = index; job.processedBytes = index * 1048576; job.updatedAt = new Date().toISOString() }
          const sources = input.action === 'compress' ? input.sources.slice(0, 1) : input.sources
          for (const source of sources) {
            const name = input.action === 'extract' && sources.length > 1 ? source.split('/').at(-1).replace(/\.(tar\.gz|tgz|zip|tar)$/i, '') : input.name
            const destination = mockFilePath(input.target, name)
            if (mockFiles.some(item => item.path === destination)) { job.result.failed.push({ path: source, detail: '目标已存在，请修改名称后重试' }); continue }
            job.result.succeeded.push({ path: source, destination })
            mockFiles.push({ name, path: destination, kind: input.action === 'extract' ? 'directory' : 'file', sizeBytes: 3145728, mode: 'drwxr-xr-x', owner: 'root', group: 'root', modifiedAt: job.updatedAt, resourceVersion: mockFileVersion, editable: false, previewable: false })
          }
          job.state = job.result.failed.length ? (job.result.succeeded.length ? 'partial' : 'error') : 'complete'
        })()
        send(response, 202, job); return
      }
      const job = mockArchiveJobs.get(requestBody.id)
      if (!job) { send(response, 404, { title: '任务不存在' }); return }
      if (requestBody.operation === 'cancel') { job.state = 'cancelled'; job.updatedAt = new Date().toISOString() }
      else if (requestBody.operation === 'clear') mockArchiveJobs.delete(job.id)
      send(response, 200, { ok: true }); return
    }
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/files/entry') {
    // Opt-in latency for preview loading journeys; normal fixtures stay immediate.
    const delay = Math.min(10_000, Math.max(0, Number(process.env.KPANEL_MOCK_FILE_ENTRY_DELAY_MS) || 0))
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    const entry = mockFiles.find((item) => item.path === url.searchParams.get('path'))
    send(response, entry ? 200 : 404, entry || { title: '文件不存在', status: 404, code: 'not_found' })
    return
  }
  if (await handleMockOffice(request, response, url, { send, readJSON })) return
  if (await handleMockVirtualMachines(request, response, url, { send, readJSON })) return
  if (await handleMockSystemServices(request, response, url, { send, readJSON })) return
  if (await handleMockEditor(request, response, url, { send, readJSON })) return
  if (request.method === 'GET' && url.pathname === '/api/v1/files/archive' && url.searchParams.has('members')) {
    let input, members
    try {
      const selection = url.searchParams.get('selection') || '{}'
      const memberSelection = url.searchParams.get('members') || '{}'
      if (selection.length > 8192 || memberSelection.length > 8192) throw new Error('oversized selection')
      input = JSON.parse(selection)
      members = JSON.parse(memberSelection)
      if (!input || !Array.isArray(input.sources) || input.sources.length !== 1 || typeof input.sources[0] !== 'string'
        || !input.expectedResourceVersions || typeof input.expectedResourceVersions !== 'object'
        || !members || !Array.isArray(members.entries) || !members.entries.length || members.entries.length > 100
        || members.entries.some(entry => typeof entry !== 'string' || !entry || entry.length > 1024)
        || (members.raw !== undefined && typeof members.raw !== 'boolean')
        || (members.raw && (members.entries.length !== 1 || !mockArchiveFiles.has(members.entries[0])))) throw new Error('invalid selection')
    } catch {
      send(response, 400, { title: '压缩下载参数无效', code: 'invalid_archive_download' })
      return
    }
    const name = url.searchParams.get('name') || 'selected.zip'
    if (name.length > 1024 || /[\\/\x00\r\n]/.test(name) || name === '.' || name === '..') {
      send(response, 400, { title: '压缩下载参数无效', code: 'invalid_archive_download' })
      return
    }
    const source = mockFiles.find(item => item.path === input.sources?.[0])
    if (!source || source.resourceVersion !== input.expectedResourceVersions?.[source.path]) { send(response, 409, { title: '文件状态已变化，请刷新后重试', code: 'file_conflict' }); return }
    const selected = new Map([...mockArchiveFiles].filter(([name]) => members.entries?.some(member => name === member || name.startsWith(`${member}/`))))
    if (!selected.size) { send(response, 409, { title: '文件状态已变化，请刷新后重试', code: 'file_conflict' }); return }
    const data = members.raw ? Buffer.from(selected.values().next().value) : mockArchiveZIP(selected)
    sendBinary(response, 200, data, members.raw ? 'application/octet-stream' : 'application/zip', `attachment; filename="${name}"`)
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/files/content') {
    if (url.searchParams.get('path') === '/website.zip') {
      sendBinary(response, 200, mockArchiveZIP(), 'application/zip', 'attachment; filename="website.zip"')
      return
    }
    if (url.searchParams.get('path') === '/kpanel-desktop.webp') {
      sendBinary(response, 200, mockSharedImage, 'image/webp', 'inline; filename="kpanel-desktop.webp"')
    } else {
      send(response, 404, { title: '文件不存在', status: 404, code: 'not_found' })
    }
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/files/remote-downloads') {
    const items = [...mockRemoteDownloadJobs.values()]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    send(response, 200, { items })
    return
  }
  const remoteDownloadJobMatch = url.pathname.match(/^\/api\/v1\/files\/remote-downloads\/([a-f0-9]{32})$/)
  if (request.method === 'GET' && remoteDownloadJobMatch) {
    const job = mockRemoteDownloadJobs.get(remoteDownloadJobMatch[1])
    send(response, job ? 200 : 404, job || { title: '离线下载任务不存在', status: 404, code: 'remote_download_job_not_found' })
    return
  }
  const remoteDownloadCancelMatch = url.pathname.match(/^\/api\/v1\/files\/remote-downloads\/([a-f0-9]{32})\/cancel$/)
  if (request.method === 'POST' && remoteDownloadCancelMatch) {
    const job = mockRemoteDownloadJobs.get(remoteDownloadCancelMatch[1])
    if (!job) {
      send(response, 404, { title: '离线下载任务不存在', status: 404, code: 'remote_download_job_not_found' })
    } else if (!mockRemoteDownloadJobActive(job)) {
      send(response, 409, { title: '离线下载任务已经结束', status: 409, code: 'remote_download_job_finished' })
    } else {
      send(response, 202, updateMockRemoteDownloadJob(job.id, {
        state: 'cancelled', code: 'remote_download_cancelled',
      }))
    }
    return
  }
  if (request.method === 'DELETE' && remoteDownloadJobMatch) {
    const job = mockRemoteDownloadJobs.get(remoteDownloadJobMatch[1])
    if (!job) {
      send(response, 404, { title: '离线下载任务不存在', status: 404, code: 'remote_download_job_not_found' })
    } else if (mockRemoteDownloadJobActive(job)) {
      send(response, 409, { title: '请先停止离线下载任务', status: 409, code: 'remote_download_job_active' })
    } else {
      mockRemoteDownloadJobs.delete(job.id)
      response.writeHead(204, { 'Cache-Control': 'no-store' })
      response.end()
    }
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/files/remote-downloads') {
    const input = await readJSON(request, 768 * 1024)
    if (input.background === true) {
      let source
      let sourceKind = 'http'
      try {
        const isTorrent = typeof input.torrent === 'string' && input.torrent.length > 0
          || input.sourceKind === 'torrent' || String(input.url || '').startsWith('magnet:')
        sourceKind = isTorrent ? 'bittorrent' : 'http'
        source = isTorrent ? 'bittorrent' : new URL(String(input.url || '')).origin
      } catch {
        send(response, 422, { title: '请检查下载地址', status: 422, code: 'remote_download_invalid' })
        return
      }
      mockRemoteDownloadJobCounter += 1
      const id = mockRemoteDownloadJobCounter.toString(16).padStart(32, '0')
      const now = new Date().toISOString()
      const job = {
        id, state: 'queued', source, sourceKind,
        targetDirectory: typeof input.targetDirectory === 'string' ? input.targetDirectory : '/home',
        ...(typeof input.name === 'string' && input.name.trim() ? { name: input.name.trim() } : {}),
        createdAt: now, updatedAt: now,
      }
      mockRemoteDownloadJobs.set(id, job)
      send(response, 202, job)
      startMockRemoteDownloadJob(id, input, String(input.url || ''))
      return
    }
    response.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    const writeEvent = (event) => {
      if (!response.destroyed && !response.writableEnded) response.write(`${JSON.stringify(event)}\n`)
    }
    writeEvent({ state: 'connecting' })
    await wait(280)
    if (String(input.url || '').includes('blocked') || String(input.url || '').includes('fail')) {
      writeEvent({
        state: 'error', code: 'remote_download_address_blocked',
        detail: '模拟失败：该地址不符合公开网络下载策略。',
      })
      response.end()
      return
    }
    const directory = typeof input.targetDirectory === 'string' ? input.targetDirectory : '/home'
    const name = mockRemoteDownloadName(directory, input.name)
    const totalBytes = 8 * 1024 * 1024
    for (const loadedBytes of [512 * 1024, 2 * 1024 * 1024, 5 * 1024 * 1024, totalBytes]) {
      if (response.destroyed || response.writableEnded) return
      writeEvent({ state: 'transferring', loadedBytes, totalBytes, name })
      await wait(320)
    }
    writeEvent({ state: 'confirming', loadedBytes: totalBytes, totalBytes, name })
    await wait(240)
    if (response.destroyed || response.writableEnded) return
    const entry = {
      name, path: mockFilePath(directory, name), kind: 'file',
      mime: 'application/octet-stream', sizeBytes: totalBytes, mode: '-rw-r--r--',
      owner: 'root', group: 'root', modifiedAt: new Date().toISOString(),
      resourceVersion: `sha256:${'d'.repeat(64)}`, editable: false, previewable: false,
    }
    mockFiles.push(entry)
    writeEvent({ state: 'complete', loadedBytes: totalBytes, totalBytes, name, entry })
    response.end()
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/files/shares') {
    const filePath = url.searchParams.get('path')
    if (filePath) {
      const record = mockFileShares.find((item) => item.path === filePath)
      send(response, 200, { share: record ? fileShareAdminView(record) : null })
    } else {
      send(response, 200, { shares: mockFileShares.map((record) => fileShareAdminView(record)) })
    }
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/files/shares') {
    const input = await readJSON(request)
    const entry = mockFiles.find((item) => item.path === input.path && item.kind === 'file')
    if (!entry || entry.resourceVersion !== input.expectedResourceVersion) {
      send(response, 409, { title: '文件已发生变化，请刷新后重试', status: 409, code: 'file_share_changed' })
      return
    }
    if (entry.sizeBytes > 10 * 1024 ** 3) {
      send(response, 413, { title: '文件超过 10 GiB', status: 413, code: 'file_share_too_large' })
      return
    }
    const currentShare = mockFileShares.find((item) => item.path === input.path)
    if ((currentShare && input.expectedShareID !== currentShare.id)
      || (!currentShare && input.expectedShareID)) {
      send(response, 409, { title: '分享状态已发生变化，请刷新后重试', status: 409, code: 'file_share_changed' })
      return
    }
    mockFileShareCounter += 1
    const id = mockFileShareCounter.toString(36).padStart(22, 's').slice(-22)
    const token = mockFileShareCounter.toString(36).padStart(43, 'v').slice(-43)
    const createdAt = new Date().toISOString()
    const expiresAt = input.expiresIn === 'never'
      ? undefined
      : new Date(Date.now() + (input.expiresIn === '30d' ? 30 : 7) * 86_400_000).toISOString()
    for (const [existingToken, record] of mockShareTokens) {
      if (record.path === input.path) mockShareTokens.delete(existingToken)
    }
    const record = { id, path: input.path, createdAt, expiresAt, linksAvailable: false }
    mockFileShares = [...mockFileShares.filter((item) => item.path !== input.path), record]
    mockShareTokens.set(token, record)
    send(response, 201, fileShareAdminView(record, token))
    return
  }
  const fileShareDeleteMatch = url.pathname.match(/^\/api\/v1\/files\/shares\/([A-Za-z0-9_-]{22})$/)
  if (request.method === 'DELETE' && fileShareDeleteMatch) {
    const index = mockFileShares.findIndex((item) => item.id === fileShareDeleteMatch[1])
    if (index < 0) {
      send(response, 404, { title: '分享不存在', status: 404, code: 'not_found' })
      return
    }
    const [deleted] = mockFileShares.splice(index, 1)
    for (const [token, record] of mockShareTokens) {
      if (record.id === deleted.id) mockShareTokens.delete(token)
    }
    response.writeHead(204, { 'Cache-Control': 'no-store' })
    response.end()
    return
  }
  const publicFileShareMatch = url.pathname.match(/^\/api\/v1\/public\/file-shares\/([A-Za-z0-9_-]{43})$/)
  if (request.method === 'GET' && publicFileShareMatch) {
    const record = mockShareTokens.get(publicFileShareMatch[1])
    if (!record) {
      send(response, 404, { title: 'Not found', status: 404, code: 'not_found' })
      return
    }
    const sharedEntry = mockFiles.find((entry) => entry.path === record.path)
    send(response, 200, {
      name: sharedEntry?.name || 'kpanel-desktop.webp', mime: sharedEntry?.mime || 'image/webp',
      sizeBytes: sharedEntry?.sizeBytes ?? mockSharedImage.length,
      ...(record.expiresAt ? { expiresAt: record.expiresAt } : {}),
      directPath: `/f/${publicFileShareMatch[1]}`,
      downloadPath: `/f/${publicFileShareMatch[1]}?download=1`,
    })
    return
  }
  const publicFileContentMatch = url.pathname.match(/^\/f\/([A-Za-z0-9_-]{43})$/)
  if ((request.method === 'GET' || request.method === 'HEAD') && publicFileContentMatch) {
    if (!mockShareTokens.has(publicFileContentMatch[1])) {
      send(response, 404, { title: 'Not found', status: 404, code: 'not_found' })
      return
    }
    const sharedRecord = mockShareTokens.get(publicFileContentMatch[1])
    if (sharedRecord.path.endsWith('-demo.iso')) {
      send(response, 501, { title: '模拟预览不提供大型文件内容', status: 501, code: 'mock_content_unavailable' })
      return
    }
    if (request.method === 'HEAD') {
      response.writeHead(200, {
        'Content-Type': 'image/webp', 'Content-Length': mockSharedImage.length,
        'Content-Disposition': url.searchParams.get('download') === '1'
          ? 'attachment; filename="kpanel-desktop.webp"'
          : 'inline; filename="kpanel-desktop.webp"',
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      })
      response.end()
      return
    }
    sendBinary(
      response, 200, mockSharedImage, 'image/webp',
      url.searchParams.get('download') === '1'
        ? 'attachment; filename="kpanel-desktop.webp"'
        : 'inline; filename="kpanel-desktop.webp"',
    )
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/apps') {
    send(response, 200, inventory)
    return
  }
  if (await handleMockLocalApps(request, response, url)) return
  const appUpdateMatch = url.pathname.match(/^\/api\/v1\/apps\/([^/]+)\/check_update$/)
  if (request.method === 'POST' && appUpdateMatch) {
    const app = items.find(item => item.id === appUpdateMatch[1] && item.capabilities.check_update.enabled)
    if (!app) { send(response, 404, { code: 'app_not_found' }); return }
    const status = { speedtest: 'available', 'it-tools': 'current', openlist: 'fixed', n8n: 'unavailable' }[app.token] || 'current'
    if (status === 'unavailable') {
      send(response, 502, { code: 'docker_update_registry_auth', title: 'Simulated registry access failure' })
      return
    }
    send(response, 200, { containerId: app.runtime.containerId, image: app.runtime.image,
      resourceVersion: app.runtime.resourceVersion, checkedAt: new Date().toISOString(), status, updateAvailable: status === 'available' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/app-jobs') {
    send(response, 200, { items: [...appJobs.values()].map(materializeJob) })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/jobs') {
    const items = Array.from({ length: 60 }, (_, index) => ({
      id: `docker:${(index + 1).toString(16).padStart(32, '0')}`,
      action: 'docker.image_pull', origin: 'web', state: index === 0 ? 'running' : 'succeeded',
      stage: index === 0 ? 'running' : 'completed', progress: index === 0 ? 35 : 100,
      targetKind: 'docker', targetLabel: `mock-image-${index + 1}`, createdAt: '2026-09-06T00:00:00Z',
    }))
    send(response, 200, { items: items.slice(0, Number(url.searchParams.get('limit') || 50)), partial: true,
      sources: [{ source: 'audit', state: 'available' }, { source: 'docker', state: 'available' },
        { source: 'app', state: 'unavailable' }, { source: 'webenv', state: 'available' }] })
    return
  }
  const managementJobMatch = url.pathname.match(/^\/api\/v1\/jobs\/(docker|app|webenv)\/([a-f0-9]{32})$/)
  if (request.method === 'GET' && managementJobMatch) {
    const [, owner, id] = managementJobMatch
    if (owner === 'app') {
      send(response, 503, { code: 'job_source_unavailable', title: '模拟任务来源不可用' })
    } else if (owner === 'docker' && (Number.parseInt(id, 16) <= 60 || id === 'a'.repeat(32))) {
      const running = id === 'a'.repeat(32) || Number.parseInt(id, 16) === 1
      send(response, 200, { id: `docker:${id}`, action: 'docker.image_pull', origin: 'web',
        state: running ? 'running' : 'succeeded', stage: running ? 'running' : 'completed', progress: running ? 35 : 100, targetKind: 'docker',
        targetLabel: id === 'a'.repeat(32) ? 'mock-outside-latest50' : `mock-image-${Number.parseInt(id, 16)}`,
        createdAt: '2026-09-05T00:00:00Z' })
    } else {
      send(response, 404, { code: 'job_not_found', title: '任务不存在或已超出来源保留期' })
    }
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/diagnostics') {
    send(response, 200, diagnosticCatalog)
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/diagnostic-jobs') {
    send(response, 200, { items: [...diagnosticJobs.values()].map(materializeDiagnosticJob) })
    return
  }
  const diagnosticJobMatch = url.pathname.match(/^\/api\/v1\/diagnostic-jobs\/([a-f0-9]{32})$/)
  if (request.method === 'GET' && diagnosticJobMatch) {
    const job = diagnosticJobs.get(diagnosticJobMatch[1])
    send(response, job ? 200 : 404, job ? materializeDiagnosticJob(job) : { title: '任务不存在' })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/diagnostic-jobs') {
    const input = await readJSON(request)
    const check = diagnosticCatalog.items.find((item) => item.id === input.checkId)
    if (!check) return send(response, 400, { title: '体检项目不存在' })
    const id = `${Date.now().toString(16).padStart(16, '0')}${'d'.repeat(16)}`.slice(-32)
    const job = { id, check, created: Date.now() }
    diagnosticJobs.set(id, job)
    send(response, 202, materializeDiagnosticJob(job))
    return
  }
  const appJobMatch = url.pathname.match(/^\/api\/v1\/app-jobs\/([a-f0-9]{32})$/)
  if (request.method === 'GET' && appJobMatch) {
    const job = appJobs.get(appJobMatch[1])
    send(response, job ? 200 : 404, job ? materializeJob(job) : { title: '任务不存在' })
    return
  }
  const appManageMatch = url.pathname.match(/^\/api\/v1\/apps\/([^/]+)\/manage$/)
  if (request.method === 'POST' && appManageMatch) {
    const app = items.find((item) => item.id === appManageMatch[1])
    const input = await readJSON(request)
    if (!app?.capabilities.manage.enabled) return send(response, 409, { title: '应用没有可用的脚本管理入口' })
    if (input.resourceVersion !== app.runtime.resourceVersion) return send(response, 409, { title: '应用状态已变化，请刷新后重试' })
    if (input.jobId !== undefined && !/^[a-f0-9]{32}$/.test(input.jobId)) return send(response, 422, { title: '模拟任务身份无效' })
    const id = input.jobId || `${Date.now().toString(16).padStart(16, '0')}${'b'.repeat(16)}`
    if (appJobs.has(id)) return send(response, 409, { title: '模拟任务身份已存在' })
    const native = { id, appId: app.id, appName: app.name_zh, action: 'manage', interactive: true, inputOpen: true,
      status: 'running', stage: 'interactive', progress: 5, logs: ['模拟终端：未执行宿主机脚本'], createdAt: new Date().toISOString() }
    appJobs.set(id, { native, terminalOutput: `模拟数据 · ${app.name_zh}\r\n脚本管理终端已打开（未执行宿主机命令）\r\n1. 安装  2. 更新  3. 卸载  0. 返回\r\n请输入你的选择: ` })
    return send(response, 202, native)
  }
  const appTerminalMatch = url.pathname.match(/^\/api\/v1\/app-jobs\/([a-f0-9]{32})\/(terminal|input|resize|cancel)$/)
  if (appTerminalMatch) {
    const entry = appJobs.get(appTerminalMatch[1])
    const job = entry?.native
    if (!job) return send(response, 404, { title: '模拟任务不存在' })
    if (request.method === 'GET' && appTerminalMatch[2] === 'terminal') {
      const output = Buffer.from(entry.terminalOutput)
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0)
      return send(response, 200, { dataBase64: output.subarray(offset).toString('base64'), nextOffset: output.length, inputOpen: job.inputOpen, finished: !job.inputOpen })
    }
    if (request.method === 'POST' && appTerminalMatch[2] === 'resize') {
      const { rows, columns } = await readJSON(request)
      if (!job.inputOpen) return send(response, 409, { title: '模拟终端已关闭' })
      if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || rows > 500 || columns < 1 || columns > 1000) {
        return send(response, 422, { title: '终端尺寸无效' })
      }
      // Deliberately simulated cursor positioning: exposes clipping if the
      // viewport does not send its actual geometry. No host process runs here.
      const label = `MOCK PTY: ${rows} rows x ${columns} columns`
      const frame = `\x1b[2J\x1b[H${label.slice(0, columns)}\x1b[2;1H模拟终端尺寸同步（未执行 Codex）\x1b[${rows};1H>\x1b[${rows};${columns}H+\x1b[${rows};3H`
      if (Buffer.byteLength(entry.terminalOutput) + Buffer.byteLength(frame) <= 8 * 1024 * 1024) entry.terminalOutput += frame
      return send(response, 200, { accepted: true })
    }
    if (request.method === 'POST' && appTerminalMatch[2] === 'input') return send(response, 200, { accepted: true })
    if (request.method === 'POST' && appTerminalMatch[2] === 'cancel') {
      Object.assign(job, { status: 'cancelled', stage: 'cancelled', inputOpen: false, progress: 100, finishedAt: new Date().toISOString() })
      return send(response, 200, job)
    }
  }
  const appInstallMatch = url.pathname.match(/^\/api\/v1\/apps\/([^/]+)\/install$/)
  const appInstallPortMatch = url.pathname.match(/^\/api\/v1\/apps\/([^/]+)\/install-port$/)
  if (request.method === 'GET' && appInstallPortMatch) {
    const port = Number(url.searchParams.get('port'))
    send(response, 200, {
      port,
      available: port !== 8080,
      conflicts:
        port === 8080
          ? [{ source: 'listener', protocol: 'tcp' }]
          : [],
      checkedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'POST' && appInstallMatch) {
    const app = items.find((item) => item.id === appInstallMatch[1])
    if (!app) {
      send(response, 404, { title: '应用不存在' })
      return
    }
    const id = `${Date.now().toString(16).padStart(16, '0')}${'a'.repeat(16)}`.slice(-32)
    const job = { id, app, created: Date.now() }
    appJobs.set(id, job)
    send(response, 202, materializeJob(job))
    return
  }
  if (request.method === 'GET' && ['/api/v1/system/management/config', '/api/v1/system/management/ssh-defense', '/api/v1/system/management/bbrv3'].includes(url.pathname)) {
    const group = url.pathname.split('/').at(-1)
    const state = group === 'config' ? { ...systemSummary.management, maintenance: materializeSystemLogMaintenance() }
      : group === 'ssh-defense' ? systemSummary.management.ssh.defense : systemSummary.management.bbrv3
    send(response, 200, { state, observedAt: new Date().toISOString() })
    return
  }
  if (request.method === 'GET' && ['/api/v1/system/summary', '/api/v1/system/runtime'].includes(url.pathname)) {
    send(response, 200, {
      ...systemSummary,
      management: url.pathname.endsWith('/runtime') ? undefined : {
        ...systemSummary.management,
        maintenance: materializeSystemLogMaintenance(),
      },
      collectedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/logs/summary') {
    if (url.search) {
      send(response, 422, { title: '系统日志查询参数无效', code: 'invalid_system_log_query' })
      return
    }
    send(response, 200, materializeSystemLogSummary())
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/virus-scan') {
    if (url.search) {
      send(response, 422, { title: '病毒扫描查询参数无效', code: 'invalid_virus_scan_query' })
      return
    }
    send(response, 200, materializeVirusScanSnapshot())
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/packages') {
    if (url.search) {
      send(response, 422, { title: '软件包查询参数无效', code: 'invalid_system_packages_query' })
      return
    }
    send(response, 200, materializeSystemPackagesSnapshot())
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/system/packages/actions') {
    const input = await readJSON(request)
    const ids = new Set(systemPackages.map((item) => item.id))
    const selected = Array.isArray(input.items) ? input.items : []
    if (!['install', 'remove'].includes(input.action) || selected.length < 1 || selected.some((id) => !ids.has(id))) {
      send(response, 422, { title: '软件包操作无效', code: 'invalid_system_packages_action' })
      return
    }
    if (input.expectedResourceVersion !== systemPackagesResourceVersion()) {
      send(response, 409, { title: '软件包状态已变化，请刷新后重试', code: 'system_packages_changed' })
      return
    }
    const created = Date.now()
    systemPackagesJob = {
      id: `system-packages-${created}`,
      created,
      startedAt: new Date(created).toISOString(),
      action: input.action,
      items: selected,
      applied: false,
    }
    send(response, 202, {
      taskId: systemPackagesJob.id,
      action: input.action,
      items: selected,
      status: 'accepted',
      changed: true,
      message: input.action === 'install' ? '模拟软件包安装任务已提交' : '模拟软件包卸载任务已提交',
      resourceVersion: systemPackagesResourceVersion(),
      acceptedAt: systemPackagesJob.startedAt,
    })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/system/virus-scan/actions') {
    const input = await readJSON(request)
    const paths = Array.isArray(input.paths) ? input.paths : []
    if (!['full', 'important', 'custom'].includes(input.mode) || (input.mode === 'custom' && (paths.length < 1 || paths.length > 8))) {
      send(response, 422, { title: '病毒扫描选项无效', code: 'validation_failed' })
      return
    }
    if (paths.includes('/simulate-failure')) {
      send(response, 503, { title: '模拟：后台扫描任务启动失败', code: 'virus_scan_failed' })
      return
    }
    const created = Date.now()
    virusScanJob = {
      id: `virus-scan-${created}`,
      created,
      startedAt: new Date(created).toISOString(),
      mode: input.mode,
      paths: input.mode === 'custom' ? paths : input.mode === 'full' ? ['/'] : ['/etc', '/var', '/usr', '/home', '/root'],
    }
    send(response, 202, {
      status: 'accepted',
      taskId: virusScanJob.id,
      mode: virusScanJob.mode,
      paths: virusScanJob.paths,
      message: '模拟病毒扫描任务已提交',
      appliedAt: virusScanJob.startedAt,
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/logs') {
    const source = url.searchParams.get('source')
    const limit = url.searchParams.get('limit') || '100'
    const priority = url.searchParams.get('priority')
    const allowedKeys = new Set(['source', 'limit', 'priority'])
    const keysValid = [...url.searchParams.keys()].every((key) => allowedKeys.has(key))
    const sourceValid = ['system', 'service', 'security', 'login'].includes(source)
    const priorityValid = source === 'system' || source === 'service'
      ? !priority || ['all', 'warning', 'error'].includes(priority)
      : !priority
    if (!keysValid || !sourceValid || !['50', '100', '200'].includes(limit) || !priorityValid) {
      send(response, 422, { title: '系统日志查询参数无效', code: 'invalid_system_log_query' })
      return
    }
    send(response, 200, materializeSystemLogEntries(url))
    return
  }
  if (await handleMockSiteAccess(request, response, url, readJSON, send)) return
  if (request.method === 'GET' && url.pathname === '/api/v1/sites') {
    send(response, 200, {
      items: [...mockCreatedSites, ...(domainSiteDeleted ? [] : [
        {
          id: 'c'.repeat(32),
          primaryDomain: 'tools.example.com',
          domains: ['tools.example.com'],
          kind: 'reverse_proxy',
          enabled: true,
          health: 'healthy',
          consistency: 'in_sync',
          origin: 'web',
          target: 'http://127.0.0.1:9000',
          resourceVersion: `sha256:${(siteCertificateReplaced ? 'e' : 'd').repeat(64)}`,
          tls: { enabled: true, status: 'valid', expiresAt: siteCertificateReplaced ? '2027-09-06T00:00:00Z' : '2026-10-06T00:00:00Z' },
          allowedActions: ['update', 'delete'],
        },
      ])],
    })
    return
  }
  if (request.method === 'PATCH' && url.pathname === `/api/v1/sites/${'c'.repeat(32)}`) {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== `sha256:${(siteCertificateReplaced ? 'e' : 'd').repeat(64)}`) {
      send(response, 409, { title: '网站状态已变化，请刷新后重试', code: 'site_conflict' })
      return
    }
    if (!input.certificate?.includes('BEGIN CERTIFICATE') || !input.privateKey?.includes('PRIVATE KEY')) {
      send(response, 422, { title: '证书或私钥格式无效', code: 'invalid_certificate' })
      return
    }
    siteCertificateReplaced = true
    send(response, 200, { id: 'c'.repeat(32), primaryDomain: 'tools.example.com', domains: ['tools.example.com'], kind: 'reverse_proxy', enabled: true, health: 'healthy', consistency: 'in_sync', origin: 'web', target: 'http://127.0.0.1:9000', resourceVersion: `sha256:${'e'.repeat(64)}`, allowedActions: ['update', 'delete'], tls: { enabled: true, status: 'valid', expiresAt: '2027-09-06T00:00:00Z' } })
    return
  }
  if (request.method === 'DELETE' && url.pathname === `/api/v1/sites/${'c'.repeat(32)}`) {
    const input = await readJSON(request)
    if (input.primaryDomain !== 'tools.example.com' || Object.keys(input).length !== 1) {
      send(response, 422, { title: '站点域名无效', code: 'validation_failed' })
      return
    }
    domainSiteDeleted = true
    send(response, 200, {
      id: 'c'.repeat(32),
      primaryDomain: 'tools.example.com',
      status: 'deleted',
      mode: 'full',
      resourceVersion: `sha256:${'d'.repeat(64)}`,
      removed: ['nginx_config'],
      databaseDropped: false,
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/terminal-sessions') {
    send(response, 200, { items: [...mockTerminalSessions.values()].filter(session => !session.detached && (session.metadata?.retained || session.metadata?.closeRequested) && !session.exitedAt).map(session => session.metadata) })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/terminal-sessions') {
    const input = await readJSON(request)
    const siteManagement = input.purpose === 'site-management' && input.hostId === 'local'
    if (input.prepareOnly && (input.shortcutId || siteManagement)) {
      send(response, 201, { launchId: randomBytes(32).toString('hex'), expiresAt: new Date(Date.now() + 300_000).toISOString() })
      return
    }
    if (input.lookupOnly && (input.shortcutId || siteManagement)) {
      const existing = [...mockTerminalSessions.values()].find(session => session.metadata?.shortcutId === input.shortcutId && session.metadata?.purpose === input.purpose && session.metadata?.hostId === input.hostId && !session.exitedAt)
      if (existing) send(response, 200, existing.metadata)
      else send(response, 404, { title: 'Shortcut session not found', code: 'terminal_shortcut_session_not_found' })
      return
    }
    const host = input.hostId === 'local'
      ? visualClusterHosts.find((item) => item.isLocal)
      : visualClusterHosts.find((item) => item.id === input.hostId)
    if (!host?.terminalAvailable) {
      send(response, 409, { title: 'Terminal unavailable', code: 'terminal_unavailable' })
      return
    }
    if (input.retained && !input.shortcutId && input.hostId === process.env.KPANEL_MOCK_TERMINAL_LEGACY_HOST) {
      send(response, 409, { title: 'Legacy node does not support retention', code: 'terminal_retention_unavailable' })
      return
    }
    const shortcut = input.shortcutId && desktopWorkspace.shortcuts.find(item => item.id === input.shortcutId && item.command && (item.hostId || 'local') === input.hostId)
    if (siteManagement) {
      const existing = [...mockTerminalSessions.values()].find(session => session.metadata?.purpose === input.purpose && !session.exitedAt)
      if (existing) { send(response, 200, existing.metadata); return }
    }
    if (input.shortcutId) {
      const existing = [...mockTerminalSessions.values()].find(session => session.metadata?.shortcutId === input.shortcutId && session.metadata?.hostId === input.hostId && !session.exitedAt)
      if (existing) { send(response, 200, existing.metadata); return }
      if (!shortcut || input.shortcutVersion !== desktopWorkspace.resourceVersion) {
        send(response, 409, { title: 'Shortcut changed', code: 'resource_conflict' })
        return
      }
    }
    if ([...mockTerminalSessions.values()].filter(session => !session.detached).length >= 4) {
      send(response, 429, { title: 'Terminal session limit reached', code: 'terminal_limit' })
      return
    }
    mockTerminalSessionCounter += 1
    const sessionId = `visual-terminal-${mockTerminalSessionCounter}`
    const createdAt = new Date().toISOString()
    const metadata = { sessionId, hostId: input.hostId, offset: 0, createdAt, retained: input.retained === true, detachable: true, workspaceVisible: !input.containerId, ...(shortcut ? { shortcutId: shortcut.id, title: shortcut.name } : {}), ...(siteManagement ? { purpose: input.purpose, title: 'k web' } : {}) }
    const launchCommand = shortcut?.command || (siteManagement ? 'k web' : '')
    mockTerminalSessions.set(sessionId, {
      metadata,
      host,
      data: Buffer.from(`${mockTerminalPrompt(host)}${launchCommand ? `${launchCommand}\r\n[Mock: command started once]\r\n` : ''}`),
      atPrompt: !launchCommand,
      exitedAt: '',
      exitError: '',
    })
    send(response, 201, metadata)
    return
  }
  const terminalSessionMatch = url.pathname.match(/^\/api\/v1\/terminal-sessions\/([^/]+)\/(output|input-transport|input|resize|close|detach|launch-ack)$/)
  if (terminalSessionMatch) {
    const [, sessionId, action] = terminalSessionMatch
    const session = mockTerminalSessions.get(sessionId)
    if (!session) {
      send(response, 404, { title: 'Terminal session not found', code: 'terminal_not_found' })
      return
    }
    if (request.method === 'GET' && action === 'output') {
      const requestedOffset = Number.parseInt(url.searchParams.get('offset') || '0', 10)
      const offset = Number.isInteger(requestedOffset) ? Math.max(0, Math.min(requestedOffset, session.data.length)) : 0
      if (offset === session.data.length && !session.exitedAt) await wait(220)
      if (response.destroyed) return
      const data = session.data.subarray(offset)
      const nextOffset = offset + data.length
      const finished = Boolean(session.exitedAt)
      send(response, 200, {
        data: data.toString('base64'),
        offset,
        nextOffset,
        truncated: false,
        ...(session.exitedAt ? { exitedAt: session.exitedAt } : {}),
        ...(session.exitError ? { exitError: session.exitError } : {}),
        closed: finished,
      })
      if (finished && nextOffset >= session.data.length) mockTerminalSessions.delete(sessionId)
      return
    }
    if (request.method === 'POST' && action === 'input') {
      const input = await readJSON(request)
      const decoded = Buffer.from(String(input.data || ''), 'base64').toString('utf8')
      const prompt = mockTerminalPrompt(session.host)
      const echoed = []
      session.line ??= ''
      // Behave like a cooked TTY: echo typed text, edit on Backspace, run the line on Enter
      // and print a fresh prompt. Cursor keys and completion are not simulated.
      for (const token of decoded.split(/(\x1b\[[0-9;?]*[ -/]*[@-~]|\x1bO.|\r|\x03|\x7f|\x08|\t)/)) {
        if (!token || session.exitedAt) continue
        if (token === '\r') {
          const lines = session.line.split('\n')
          session.line = ''
          const exitIndex = lines.map((line) => line.trim()).lastIndexOf('exit')
          const command = (exitIndex >= 0 ? lines.slice(0, exitIndex) : lines).join('\n').trim()
          echoed.push('\r\n')
          if (command) {
            const result = mockTerminalCommandResult(session.host, command)
            // Simulate the generated startup boundary; never evaluate shell input.
            const startupToken = command.match(/^command printf '\\033\]kpanel-start;([a-zA-Z0-9-]+)\\007'; /)?.[1]
            const boundary = startupToken ? `\x1b]kpanel-start;${startupToken}\x07` : ''
            echoed.push(`${boundary}${result.output}\r\n`)
            session.exitError = result.exitError
          }
          if (exitIndex >= 0) session.exitedAt = new Date().toISOString()
          else echoed.push(prompt)
          session.atPrompt = exitIndex < 0
        } else if (token === '\x03') {
          session.line = ''
          session.atPrompt = true
          echoed.push(`^C\r\n${prompt}`)
        } else if (token === '\x7f' || token === '\x08') {
          if (session.line) {
            session.line = [...session.line].slice(0, -1).join('')
            echoed.push('\b \b')
          }
        } else if (!token.startsWith('\x1b') && token !== '\t') {
          session.line += token
          echoed.push(token)
        }
      }
      if (echoed.length) session.data = Buffer.concat([session.data, Buffer.from(echoed.join(''))])
      send(response, 200, { accepted: true })
      return
    }
    if (request.method === 'POST' && action === 'launch-ack') {
      await readJSON(request)
      send(response, 200, { acknowledged: true })
      return
    }
    if (request.method === 'POST' && action === 'input-transport') {
      // Answer like an Agent without terminal-input-v1: the page falls back to /input.
      await readJSON(request)
      send(response, 200, { protocol: '' })
      return
    }
    if (request.method === 'POST' && action === 'resize') {
      await readJSON(request)
      // Like readline after SIGWINCH: clear the row and redraw the prompt with any pending input.
      if (session.atPrompt && !session.exitedAt) {
        session.data = Buffer.concat([session.data, Buffer.from(`\r\x1b[K${mockTerminalPrompt(session.host)}${session.line ?? ''}`)])
      }
      send(response, 200, { accepted: true })
      return
    }
    if (request.method === 'POST' && action === 'close') {
      await readJSON(request)
      if (process.env.KPANEL_MOCK_TERMINAL_OFFLINE === '1' && !session.metadata.closeRequested) {
        session.metadata.closeRequested = true
        send(response, 502, { title: 'Mock terminal offline', code: 'terminal_close_failed' })
        return
      }
      mockTerminalSessions.delete(sessionId)
      send(response, 200, { closed: true })
      return
    }
    if (request.method === 'POST' && action === 'detach') {
      await readJSON(request)
      if (!session.metadata.closeRequested || (!session.detached && [...mockTerminalSessions.values()].filter(item => item.detached).length >= 4)) {
        send(response, 409, { title: 'Terminal cannot be detached', code: 'terminal_detach_unavailable' })
        return
      }
      session.detached = true
      send(response, 200, { detached: true })
      return
    }
    send(response, 405, { title: 'Request method not allowed', code: 'method_not_allowed' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/cluster/hosts') {
    send(response, 200, {
      items: visualClusterHosts.map(host => ({ ...host, trafficPeriod: mockTrafficPeriod(host),
        ...(!host.isLocal ? {
          terminalAvailable: host.terminalAvailable && mockHostRemoteAccess(host.id).effectiveTerminalEnabled,
          fileManagementAvailable: host.fileManagementAvailable && mockHostRemoteAccess(host.id).effectiveFilesEnabled,
          fileTransferAvailable: host.fileTransferAvailable && mockHostRemoteAccess(host.id).effectiveFilesEnabled,
          mutualFileTransferAvailable: host.mutualFileTransferAvailable && mockHostRemoteAccess(host.id).effectiveFilesEnabled,
          remoteTerminalDisabled: !mockHostRemoteAccess(host.id).effectiveTerminalEnabled, remoteFilesDisabled: !mockHostRemoteAccess(host.id).effectiveFilesEnabled,
        } : {}),
      })),
      hostDetails: mockHostDetails,
      total: visualClusterHosts.length,
      remoteTotal: visualClusterHosts.filter((host) => !host.isLocal).length,
      maxHosts: 100,
      pollIntervalSeconds: 30,
      nodeId: 'local-node',
    })
    return
  }
  const hostNameMatch = url.pathname.match(/^\/api\/v1\/cluster\/hosts\/([^/]+)$/)
  if (request.method === 'PATCH' && hostNameMatch) {
    const host = visualClusterHosts.find(item => item.id === hostNameMatch[1])
    const input = await readJSON(request)
    if (!host) {
      send(response, 404, { code: 'cluster_host_not_found' })
      return
    }
    if (input.expectedResourceVersion !== host.resourceVersion) {
      send(response, 409, { code: 'cluster_conflict' })
      return
    }
    if (typeof input.name !== 'string' || !input.name.trim() || [...input.name.trim()].length > 80) {
      send(response, 422, { code: 'validation_failed' })
      return
    }
    host.name = input.name.trim()
    host.resourceVersion = mockRevision(1000 + ++mockHostNameRevision)
    send(response, 200, host)
    return
  }
  const hostDetailsMatch = url.pathname.match(/^\/api\/v1\/cluster\/hosts\/([^/]+)\/details$/)
  if (request.method === 'PUT' && hostDetailsMatch) {
    const id = hostDetailsMatch[1]
    const input = await readJSON(request)
    if (!Object.hasOwn(mockHostDetails, id)) {
      send(response, 404, { code: 'cluster_host_not_found' })
      return
    }
    if (input.expectedResourceVersion !== mockHostDetails[id].resourceVersion) {
      send(response, 409, { code: 'cluster_host_details_changed' })
      return
    }
    const { expiresOn = '', expiryReminderEnabled = false, price = '', trafficResetDay = 0,
      trafficMonthlyQuotaGiB = 0, trafficCalculation = '',
      trafficTotalReceivedThresholdGiB = 0, trafficTotalSentThresholdGiB = 0 } = input
    if ([trafficMonthlyQuotaGiB, trafficTotalReceivedThresholdGiB, trafficTotalSentThresholdGiB].some(value => !Number.isInteger(value) || value < 0 || value > 1_048_576) ||
        !['', 'total', 'received', 'sent', 'max'].includes(trafficCalculation) ||
        typeof expiryReminderEnabled !== 'boolean' || (expiryReminderEnabled && !expiresOn) ||
        !Number.isInteger(trafficResetDay) || trafficResetDay < 0 || trafficResetDay > 31 ||
        typeof price !== 'string' || [...price].length > 40 || /[\u0000-\u001f\u007f]/.test(price) ||
        (expiresOn && (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) || !Number.isFinite(Date.parse(expiresOn)) || new Date(expiresOn).toISOString().slice(0, 10) !== expiresOn))) {
      send(response, 422, { code: 'cluster_host_details_invalid' })
      return
    }
    const resetChanged = trafficResetDay !== (mockHostDetails[id].trafficResetDay || 0)
    mockHostDetails[id] = { expiresOn, expiryReminderEnabled, price: price.trim(), trafficResetDay, trafficMonthlyQuotaGiB, trafficCalculation, trafficTotalReceivedThresholdGiB, trafficTotalSentThresholdGiB, resourceVersion: mockRevision(900 + ++mockHostDetailsRevision) }
    if (resetChanged) {
      mockTrafficPeriods.delete(id)
      const period = mockTrafficPeriod(visualClusterHosts.find(host => host.id === id))
      if (period) { period.receivedBytes = 0; period.sentBytes = 0 }
    }
    send(response, 200, mockHostDetails[id])
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/terminal-commands') {
    send(response, 200, mockTerminalCommandSnapshot())
    return
  }
  if (request.method === 'PUT' && url.pathname === '/api/v1/terminal-commands') {
    const input = await readJSON(request)
    if (input.expectedResourceVersion !== mockTerminalCommandSnapshot().resourceVersion) {
      send(response, 409, { title: '快捷命令已在其他页面更新', code: 'terminal_commands_changed' })
      return
    }
    if (!Array.isArray(input.items)) {
      send(response, 422, { title: '快捷命令格式无效', code: 'validation_failed' })
      return
    }
    mockTerminalCommands = input.items.map(({ id, name, command }) => ({ id, name, command }))
    mockTerminalCommandRevision += 1
    send(response, 200, mockTerminalCommandSnapshot())
    return
  }
  if (url.pathname === '/api/v1/terminal-history' && request.method === 'GET') {
    send(response, 200, mockTerminalHistorySnapshot())
    return
  }
  if (url.pathname === '/api/v1/terminal-history' && request.method === 'POST') {
    const input = (await readJSON(request)) ?? {}
    const items = Array.isArray(input.items) ? input.items : []
    if (!items.length || items.length > 32 || !items.every((item) => validMockHistoryCommand(item?.command) && typeof item.hostId === 'string')) {
      send(response, 422, { title: '历史命令格式无效', code: 'validation_failed' })
      return
    }
    const at = Date.now()
    for (const { command, hostId } of items) {
      mockTerminalHistory = [{ command, hostId, at }, ...mockTerminalHistory.filter((entry) => entry.command !== command)].slice(0, 200)
    }
    send(response, 200, mockTerminalHistorySnapshot())
    return
  }
  if (url.pathname === '/api/v1/terminal-history' && request.method === 'DELETE') {
    mockTerminalHistory = []
    send(response, 200, mockTerminalHistorySnapshot())
    return
  }
  if (url.pathname === '/api/v1/terminal-history/remove' && request.method === 'POST') {
    const input = (await readJSON(request)) ?? {}
    if (!validMockHistoryCommand(input.command)) {
      send(response, 422, { title: '历史命令格式无效', code: 'validation_failed' })
      return
    }
    mockTerminalHistory = mockTerminalHistory.filter((entry) => entry.command !== input.command)
    send(response, 200, mockTerminalHistorySnapshot())
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/cluster/light-enrollments') {
    const input = (await readJSON(request)) ?? {}
    if (!hasOnlyObjectKeys(input, new Set(['platform', 'token', 'name', 'nodeVersion', 'terminalPublicKey', 'attemptId']))) {
      send(response, 400, { title: '请求参数无效', code: 'invalid_json' })
      return
    }
    if (input.platform && input.platform !== 'linux') {
      send(response, 400, { title: '轻量节点平台不受支持', code: 'cluster_light_platform_unsupported' })
      return
    }
    send(response, 201, {
      id: '8'.repeat(32),
      command: "printf '%s\\n' 'KPanel mock preview only: generate an installation command from your real panel.'",
      windowsCommand: "Write-Output 'KPanel mock preview only: generate a verified Windows installation command from your real panel.'",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/cluster/light-batch-enrollments') {
    send(response, 200, { items: mockLightBatchEnrollments, total: mockLightBatchEnrollments.length })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/cluster/light-batch-enrollments') {
    const input = (await readJSON(request)) ?? {}
    if (!hasOnlyObjectKeys(input, new Set(['namePrefix', 'maxUses', 'expiresInSeconds']))) {
      send(response, 400, { title: '请求参数无效', code: 'invalid_json' })
      return
    }
    const maxUses = Number(input.maxUses || 100)
    const expiresInSeconds = Number(input.expiresInSeconds || 86_400)
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100 ||
      !Number.isInteger(expiresInSeconds) || expiresInSeconds < 300 || expiresInSeconds > 604_800) {
      send(response, 422, { title: '批量接入参数无效', code: 'light_batch_invalid' })
      return
    }
    mockLightBatchEnrollmentCounter += 1
    const id = mockLightBatchEnrollmentCounter.toString(16).padStart(32, '0')
    const now = new Date()
    const enrollment = {
      id,
      command: `bash <(curl -fsSL https://kejilion.sh) kpanel node join 'kpb1.preview-${mockLightBatchEnrollmentCounter}'`,
      windowsCommand: "Write-Output 'KPanel mock preview only: Windows batch enrollment is simulated.'",
      ...(String(input.namePrefix || '').trim() ? { namePrefix: String(input.namePrefix).trim() } : {}),
      maxUses,
      usedCount: 0,
      remainingCount: maxUses,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + expiresInSeconds * 1000).toISOString(),
    }
    const { command: _command, windowsCommand: _windowsCommand, ...storedEnrollment } = enrollment
    mockLightBatchEnrollments = [storedEnrollment, ...mockLightBatchEnrollments]
    send(response, 201, enrollment)
    return
  }
  const lightBatchEnrollmentDeleteMatch = url.pathname.match(/^\/api\/v1\/cluster\/light-batch-enrollments\/([0-9a-f]{32})$/)
  if (request.method === 'DELETE' && lightBatchEnrollmentDeleteMatch) {
    const id = lightBatchEnrollmentDeleteMatch[1]
    const previousLength = mockLightBatchEnrollments.length
    mockLightBatchEnrollments = mockLightBatchEnrollments.filter((item) => item.id !== id)
    if (mockLightBatchEnrollments.length === previousLength) {
      send(response, 404, { title: '批量接入授权不存在', code: 'not_found' })
      return
    }
    send(response, 200, { deleted: true })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/web-environment') {
    send(response, 200, { ...environmentSummary, observedAt: new Date().toISOString() })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/web-environment/catalog') {
    send(response, 200, environmentCatalog)
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/web-environment/backups') {
    send(response, 200, {
      items: [
        {
          id: 'web_20260728103000.tar.gz',
          sizeBytes: 3.2 * 1024 ** 3,
          createdAt: new Date(Date.now() - 4_200_000).toISOString(),
          verified: true,
          format: 'kejilion-ldnmp-v1',
        },
        {
          id: 'web_20260724181500.tar.gz',
          sizeBytes: 3.1 * 1024 ** 3,
          createdAt: new Date(Date.now() - 345_600_000).toISOString(),
          verified: false,
          format: 'legacy',
        },
      ],
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/web-environment/jobs') {
    send(response, 200, { items: [environmentVisualJob] })
    return
  }
  if (
    request.method === 'GET' &&
    url.pathname === `/api/v1/web-environment/jobs/${environmentVisualJob.id}`
  ) {
    send(response, 200, environmentVisualJob)
    return
  }
  if (
    request.method === 'GET' &&
    url.pathname === `/api/v1/web-environment/jobs/${environmentVisualJob.id}/terminal`
  ) {
    const offset = Math.max(0, Number(url.searchParams.get('offset') || 0))
    const data = Buffer.from(environmentVisualTerminal).subarray(offset)
    send(response, 200, {
      dataBase64: data.toString('base64'),
      nextOffset: offset + data.length,
      finished: true,
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/capabilities') {
    send(response, 200, {
      items: [
        { id: 'apps.install', enabled: true, methods: ['POST'] },
        { id: 'sites.write', enabled: true, methods: ['POST', 'PATCH'] },
        { id: 'sites.wordpress.install', enabled: true, methods: ['POST'] },
        { id: 'sites.proxy.install', enabled: true, methods: ['POST'] },
        { id: 'sites.recipes.install', enabled: true, methods: ['POST'] },
        { id: 'sites.templates.install', enabled: true, methods: ['POST'] },
        { id: 'sites.access-password.write', enabled: true, methods: ['POST'] },
        { id: 'sites.custom-certificate', enabled: true, methods: ['POST'] },
        { id: 'sites.certificate-replace', enabled: true, methods: ['PATCH'] },
        { id: 'sites.delete', enabled: true, methods: ['DELETE'] },
        { id: 'system.port-usage.read', enabled: true, methods: ['GET'] },
        { id: 'diagnostics.run', enabled: true, methods: ['GET', 'POST'] },
        { id: 'web.environment.read', enabled: true, methods: ['GET'] },
        { id: 'web.environment.install', enabled: true, methods: ['POST'] },
        { id: 'web.environment.protection.write', enabled: true, methods: ['POST'] },
        { id: 'web.environment.optimization.write', enabled: true, methods: ['POST'] },
        { id: 'web.environment.update', enabled: true, methods: ['POST'] },
        { id: 'web.environment.backup', enabled: true, methods: ['GET', 'POST'] },
        { id: 'web.environment.restore', enabled: true, methods: ['POST'] },
        { id: 'web.environment.uninstall', enabled: true, methods: ['POST'] },
        ...systemCapabilities,
        { id: 'system.disk-partitions.read', enabled: true, methods: ['GET'] },
        { id: 'system.disk-partitions.write', enabled: true, methods: ['POST'] },
        { id: 'system.reinstall', enabled: false, reason: '需要带外控制台' },
      ],
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/summary') {
    send(response, 200, {
      available: true,
      serverVersion: '28.3.2',
      containers: mockDockerContainers.length,
      running: mockDockerContainers.filter(item => item.state === 'running').length,
      paused: 0,
      stopped: mockDockerContainers.filter(item => item.state !== 'running').length,
      images: 0,
      collectedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/containers') {
    send(response, 200, { items: mockDockerContainers })
    return
  }
  const mockStatsMatch = request.method === 'GET' && url.pathname.match(/^\/api\/v1\/docker\/containers\/([1-4]{64})\/stats$/)
  if (mockStatsMatch) {
    const item = mockDockerContainers.find(candidate => candidate.id === mockStatsMatch[1])
    const stats = item && mockDockerStats(item)
    // Docker holds a non-streaming stats call for about a second while it takes two readings.
    await new Promise(resolve => setTimeout(resolve, 400 + Math.round(Math.random() * 400)))
    if (!stats) { send(response, 404, { code: 'mock_not_found' }); return }
    send(response, 200, stats)
    return
  }
  const mockRunCommandMatch = request.method === 'GET' && url.pathname.match(/^\/api\/v1\/docker\/containers\/([1-4]{64})\/run-command$/)
  if (mockRunCommandMatch) {
    const item = mockDockerContainers.find(candidate => candidate.id === mockRunCommandMatch[1])
    await new Promise(resolve => setTimeout(resolve, 250))
    if (!item) { send(response, 404, { code: 'docker_resource_not_found', title: 'Docker 资源不存在' }); return }
    send(response, 200, mockDockerRunCommand(item))
    return
  }
  const mockComposeProjectMatch = request.method === 'GET' && url.pathname.match(/^\/api\/v1\/docker\/compose-projects\/([a-z0-9][a-z0-9_-]*)$/)
  if (mockComposeProjectMatch) {
    const project = mockDockerComposeProjects.get(mockComposeProjectMatch[1])
    send(response, project ? 200 : 404, project || { code: 'docker_resource_not_found', title: 'Docker 资源不存在' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/compose-projects') {
    send(response, 200, { items: [...mockDockerComposeProjects.keys()].map(name => ({ name })) })
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/docker/tasks') {
    const input = await readJSON(request)
    // The Agent runs one Docker maintenance job at a time.
    if ([...mockDockerJobs.values()].some(record => materializeMockDockerJob(record).status === 'queued')) {
      send(response, 409, { code: 'docker_task_conflict', title: 'Mock · 另一个 Docker 后台任务正在执行' })
      return
    }
    const newJob = (target, message, apply, delay) => {
      const id = `d${(++mockDockerJobCounter).toString(16).padStart(31, '0')}`
      const job = { id, action: input.action, target, status: 'queued', stage: 'queued', progress: 0, message, createdAt: new Date().toISOString() }
      if (mockDockerJobs.size >= 50) mockDockerJobs.delete(mockDockerJobs.keys().next().value)
      mockDockerJobs.set(id, { job, created: Date.now(), apply, delay })
      send(response, 202, job)
    }
    if (['image_remove', 'image_pull', 'network_remove', 'volume_remove'].includes(input?.action)) {
      const subject = input.action === 'image_pull' ? input.image : input.target
      if (typeof subject !== 'string' || !subject) { send(response, 400, { code: 'invalid_docker_job', title: 'Mock · Docker 任务输入无效' }); return }
      if (!mockDockerTaskVersionMatches(input)) { send(response, 409, { code: 'resource_conflict', title: 'Mock · 资源已变化，请刷新后重试' }); return }
      newJob(input.target || input.image, 'Mock · Docker 任务已进入后台队列', () => mockDockerTaskEffect(input), input.action === 'image_pull' ? 1_600 : 700)
      return
    }
    if (input?.action === 'container_upgrade') {
      const container = mockDockerContainers.find(item => item.id === input.target && !item.composeProject)
      if (!container || container.resourceVersion !== input.expectedResourceVersion) {
        send(response, 409, { title: 'Mock · 容器已变化，请刷新后重试' })
        return
      }
      newJob(container.name, 'Mock · 正在拉取镜像并升级容器', () => container.name === 'legacy-worker'
        ? { failure: 'Mock · 镜像拉取失败，原容器保留' }
        : { message: 'Mock · Docker 容器已使用本次拉取的镜像' }, 1_600)
      return
    }
    const project = mockDockerComposeProjects.get(input?.name)
    if (!['compose_remove', 'compose_update', 'compose_update_service'].includes(input?.action) || !project) { send(response, 400, { title: 'Mock · Compose 项目任务输入无效' }); return }
    if (input.expectedResourceVersion !== project.resourceVersion) { send(response, 409, { title: 'Mock · 项目配置已变化，请刷新后重试' }); return }
    if (input.action === 'compose_update_service') {
      const container = mockDockerContainers.find(item => item.id === input.containerId && item.composeProject === input.name)
      if (!container?.composeService || container.resourceVersion !== input.containerResourceVersion) {
        send(response, 409, { title: 'Mock · 容器已变化，请刷新后重试' })
        return
      }
      newJob(container.composeService, 'Mock · 正在拉取镜像并升级 Compose 服务', () => ({
        message: 'Mock · Compose 服务已按拉取后的镜像部署',
      }), 1_600)
      return
    }
    if (input.action === 'compose_update') {
      newJob(input.name, 'Mock · 正在拉取镜像并升级 Compose 项目', () => ({
        message: 'Mock · Compose 项目已按拉取后的镜像部署',
      }), 1_600)
      return
    }
    newJob(input.name, 'Mock · 正在删除 Compose 项目', () => {
      for (let index = mockDockerContainers.length - 1; index >= 0; index--) {
        if (mockDockerContainers[index].composeProject === input.name) mockDockerContainers.splice(index, 1)
      }
      if (input.removeComposeFiles === true) mockDockerComposeProjects.delete(input.name)
      return { message: 'Mock · Compose 项目部署已删除；数据处理按确认选项模拟' }
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/jobs') {
    send(response, 200, { items: [...mockDockerJobs.values()].map(materializeMockDockerJob) })
    return
  }
  const mockDockerJobMatch = request.method === 'GET' && url.pathname.match(/^\/api\/v1\/docker\/jobs\/([a-f0-9]{32})$/)
  if (mockDockerJobMatch) {
    const record = mockDockerJobs.get(mockDockerJobMatch[1])
    send(response, record ? 200 : 404, record ? materializeMockDockerJob(record) : { title: 'Mock · Docker 任务不存在' })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/images') {
    send(response, 200, { items: mockDockerImages, total: mockDockerImages.length })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/networks') {
    send(response, 200, { items: mockDockerNetworks, total: mockDockerNetworks.length })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/volumes') {
    send(response, 200, { items: mockDockerVolumes, total: mockDockerVolumes.length })
    return
  }
  const mockContainerActionMatch = request.method === 'POST' &&
    url.pathname.match(/^\/api\/v1\/docker\/containers\/([1-4]{64})\/(start|stop|restart|pause|unpause|remove)$/)
  if (mockContainerActionMatch) {
    const [, id, action] = mockContainerActionMatch
    const input = await readJSON(request)
    // stop and restart wait for the process to exit in Docker; keep them visibly slower.
    await new Promise(resolve => setTimeout(resolve, (action === 'stop' || action === 'restart' ? 900 : 350) + Math.round(Math.random() * 400)))
    const index = mockDockerContainers.findIndex(item => item.id === id)
    const item = mockDockerContainers[index]
    if (!item) { send(response, 404, { code: 'docker_resource_not_found', title: 'Docker 资源不存在' }); return }
    if (!item.allowedActions.includes(action)) { send(response, 409, { code: 'docker_action_unsupported', title: 'Mock · 容器当前状态不支持该操作' }); return }
    if (input?.resourceVersion !== item.resourceVersion) { send(response, 409, { code: 'resource_conflict', title: 'Mock · 容器状态已变化，请刷新后重试' }); return }
    const failure = mockDockerContainerFailures.get(item.name)
    if (failure?.action === action) { send(response, 500, { code: 'docker_action_failed', title: failure.title }); return }
    if (action === 'remove') {
      mockDockerContainers.splice(index, 1)
      send(response, 200, { containerId: id, action, status: 'completed', resourceVersion: '' })
      return
    }
    const state = action === 'stop' ? 'exited' : action === 'pause' ? 'paused' : 'running'
    Object.assign(item, {
      state,
      status: state === 'exited' ? 'Exited (0) Less than a second ago' : state === 'paused' ? 'Up (Paused)' : 'Up Less than a second',
      allowedActions: mockContainerAllowedActions[state],
      resourceVersion: mockRevision(++mockDockerResourceRevision),
    })
    send(response, 200, { containerId: id, action, status: 'completed', resourceVersion: item.resourceVersion })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/backups') {
    send(response, 200, { items: [], total: 0 })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/docker/environment') {
    send(response, 200, { available: true, serverVersion: '28.3.2', containers: mockDockerContainers.length,
      images: 0, mirrorPreset: 'official', registryMirrors: [], ipv6Enabled: false,
      daemonConfig: 'valid', observedAt: new Date().toISOString() })
    return
  }
  if (request.method === 'POST' && /^\/api\/v1\/docker\/containers\/[1-4]{64}\/check_update$/.test(url.pathname)) {
    const item = mockDockerContainers.find(item => item.id === url.pathname.split('/')[5])
    if (!item) { send(response, 404, { code: 'mock_not_found' }); return }
    await new Promise(resolve => setTimeout(resolve, 600))
    if (item.mockUpdateStatus === 'unavailable') {
      send(response, 503, { title: 'Mock: registry connection timed out', code: 'docker_update_timeout' })
      return
    }
    send(response, 200, { containerId: item.id, image: item.image, resourceVersion: item.resourceVersion,
      status: item.mockUpdateStatus, updateAvailable: item.mockUpdateStatus === 'available', checkedAt: new Date().toISOString() })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/processes') {
    const processes = [
      ['paneld', 1824, 'kpanel', 13.8, 96_468_992, 18, 'R'],
      ['postgres', 948, 'postgres', 8.6, 334_102_528, 24, 'S'],
      ['nginx', 1271, 'www-data', 4.2, 28_921_856, 6, 'S'],
      ['dockerd', 721, 'root', 2.9, 151_519_232, 31, 'S'],
      ['redis-server', 1106, 'redis', 1.7, 41_943_040, 5, 'S'],
      ['node', 2038, 'deploy', 1.1, 187_695_104, 12, 'S'],
      ['systemd-journal', 312, 'root', 0.4, 50_331_648, 1, 'S'],
      ['sshd', 867, 'root', 0.2, 12_582_912, 1, 'S'],
      ['containerd', 655, 'root', 0.1, 73_400_320, 14, 'S'],
      ['bash', 2270, 'admin', 0, 5_242_880, 1, 'S'],
    ].map(([name, pid, user, cpuPercent, memoryBytes, threads, state]) => ({
      name, pid, user, cpuPercent, memoryBytes, threads, state,
      parentPid: pid === 1824 ? 1 : 1824,
      userId: user === 'root' ? 0 : 1000,
      nice: 0,
      startTimeTicks: Number(pid) * 1000 + 42,
    }))
    const query = (url.searchParams.get('q') || '').toLowerCase()
    const items = processes.filter((item) =>
      !query || item.name.toLowerCase().includes(query) || item.user.toLowerCase().includes(query) || String(item.pid).includes(query))
    send(response, 200, {
      items,
      total: items.length,
      summary: {
        cpuPercent: 33.6,
        memoryUsedBytes: 2_630_615_040,
        memoryTotalBytes: 8_589_934_592,
        total: processes.length,
        running: 1,
        sleeping: 9,
        stopped: 0,
        zombie: 0,
      },
      scanned: processes.length,
      truncated: false,
      sampleDuration: 302_000_000,
      collectedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'GET' && url.pathname === '/api/v1/system/disk-partitions') {
    send(response, 200, materializeDiskSnapshot())
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/system/disk-partition-actions') {
    const input = await readJSON(request)
    const device = diskDevices.find((item) => item.id === input.deviceId)
    if (!device || input.expectedResourceVersion !== currentDiskVersion()) {
      send(response, 409, { title: '磁盘状态已变化', status: 409, code: 'disk_partition_conflict', detail: '请刷新后重新确认操作。' })
      return
    }
    if (diskVisualJob && (diskVisualJob.status === 'queued' || diskVisualJob.status === 'running')) {
      send(response, 409, { title: '磁盘任务冲突', status: 409, code: 'disk_partition_conflict', detail: '已有磁盘任务正在执行。' })
      return
    }
    diskVisualJobInput = input
    diskVisualJob = {
      id: Date.now().toString(16).padStart(32, '0').slice(-32),
      action: input.action,
      deviceId: device.id,
      devicePath: device.path,
      status: 'queued',
      stage: 'queued',
      progress: 2,
      message: '模拟任务已进入受限 worker 队列',
      createdAt: new Date().toISOString(),
      created: Date.now(),
    }
    send(response, 202, diskVisualJob)
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/v1/system/actions') {
    const input = await readJSON(request)
    if (input.action === 'log-cleanup') {
      if (!['retain-7d', 'retain-3d', 'max-500m'].includes(input.maintenancePolicy)) {
        send(response, 422, { title: '系统操作参数无效', code: 'invalid_system_action' })
        return
      }
      systemLogCleanupJob = {
        id: Date.now().toString(16).padStart(32, '0').slice(-32),
        policy: input.maintenancePolicy,
        created: Date.now(),
        startedAt: new Date().toISOString(),
      }
      send(response, 200, {
        action: input.action,
        status: 'accepted',
        changed: true,
        taskId: systemLogCleanupJob.id,
        maintenancePolicy: systemLogCleanupJob.policy,
        message: '系统日志清理任务已提交，页面将自动刷新进度',
        appliedAt: new Date().toISOString(),
      })
      return
    }
    const isProcessSignal = input.action === 'process-signal'
    send(response, 200, {
      action: input.action || 'reboot',
      status: isProcessSignal ? 'completed' : 'accepted',
      changed: true,
      message: isProcessSignal
        ? `视觉测试：已向 PID ${input.pid} 发送 SIG${String(input.signal || '').toUpperCase()}`
        : '视觉测试：重启任务已模拟排队',
      appliedAt: new Date().toISOString(),
    })
    return
  }
  if (request.method === 'POST' || request.method === 'DELETE') {
    send(response, 200, {
      action: url.pathname.split('/').at(-1),
      status: 'completed',
      resourceVersion: `sha256:${'e'.repeat(64)}`,
    })
    return
  }
  send(response, 404, { title: 'Not found', status: 404, code: 'not_found' })
}).listen(mockPort, '127.0.0.1', () => {
  process.stdout.write(`KPanel visual mock API: http://127.0.0.1:${mockPort}\n`)
})
