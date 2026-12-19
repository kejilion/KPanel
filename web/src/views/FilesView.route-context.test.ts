// @vitest-environment jsdom
import { shallowMount, flushPromises } from '@vue/test-utils'
import { beforeEach, afterEach, afterAll, expect, it, vi } from 'vitest'
import FilesView from './FilesView.vue'
import FileArchiveTools from '@/components/files/FileArchiveTools.vue'
import { createWindowRouter, reactiveRouteFor, synchronizeWindowRoute } from '@/lib/desktopWindowRoute'
import { desktopWindowCloseKey, windowRouterKey, windowRouteKey } from '@/lib/desktopRouteKeys'
import { useFileClipboard, resetFileWindowTransferForTest } from '@/lib/fileWindowTransfer'
import { resetApiSecurityState } from '@/lib/api'
import { beginDesktopFileDrag } from '@/lib/desktopFileShortcuts'
import type { FileEntry } from '@/types/api'

vi.mock('@/stores/toast', () => ({ useToast: () => ({show: vi.fn(),success: vi.fn(),danger: vi.fn()}) }))
const hosts = ['local', 'a', 'b'].map(id => ({id,name:id,isLocal:id==='local',kind:'panel',state:'online',fileManagementAvailable:true,remoteNodeId:id.repeat(32)}))
const entry = {name:'test.txt',path:'/test.txt',kind:'file',editable:true,resourceVersion:'v1'}
let wrapper: ReturnType<typeof shallowMount> | undefined
let finishAction: (response:Response)=>void
const writes:string[]=[]
let transferStream: ReadableStream<Uint8Array> | undefined
beforeEach(()=>{
 window.scrollTo = vi.fn()
 resetApiSecurityState(); resetFileWindowTransferForTest(); writes.length=0
 transferStream = undefined
 vi.stubGlobal('fetch',vi.fn(async(input:string)=>{
  const url=new URL(input,'http://localhost')
  if (url.pathname.endsWith('/transfers')) {
   writes.push(url.searchParams.get('hostId') || '')
   return new Response(transferStream, { headers: { 'content-type': 'application/x-ndjson' } })
  }
  if(url.pathname.endsWith('/actions')) {writes.push(url.searchParams.get('hostId')||''); return new Promise<Response>(resolve=>{finishAction=resolve})}
  let body:unknown={}
  if(url.pathname.endsWith('/cluster/hosts')) body={nodeId:'c'.repeat(32),items:hosts}
  if(url.pathname.endsWith('/files')) body={path:url.searchParams.get('path'),entries:[entry]}
  if(url.pathname.endsWith('/remote-downloads')) body={items:[]}
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}})
 }))
})
afterEach(()=>{wrapper?.unmount();wrapper=undefined;vi.unstubAllGlobals();vi.useRealTimers()})
// Vue resolves async editor components even for shallow mounts.
afterAll(() => vi.dynamicImportSettled())

it.each([false, true])('preserves archive close and directory reuse semantics (desktop=%s)', async (desktop) => {
 const closeWindow = vi.fn().mockResolvedValue(undefined)
 const source = { ...entry, name: 'site.zip', path: '/home/site.zip', kind: 'file', editable: false, sizeBytes: 10, mime: 'application/zip' }
 vi.stubGlobal('fetch', vi.fn(async (input: string) => {
  const url = new URL(input, 'http://localhost')
  let body: unknown = { items: [] }
  if (url.pathname.endsWith('/cluster/hosts')) body = { nodeId: 'c'.repeat(32), items: hosts }
  if (url.pathname.endsWith('/files/entry')) body = source
  if (url.pathname.endsWith('/files')) body = { path: '/home', entries: [source], archiveManagementAvailable: true }
  if (url.pathname.endsWith('/archive-contents')) body = { path: source.path, entries: [], total: 0 }
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
 }))
 const router = createWindowRouter('/files?path=/home&file=/home/site.zip')
 await router.isReady()
 wrapper = shallowMount(FilesView, { global: {
  stubs: { FileArchiveTools: false },
  provide: { [windowRouterKey as symbol]: router, [windowRouteKey as symbol]: reactiveRouteFor(router), ...(desktop ? { [desktopWindowCloseKey as symbol]: closeWindow } : {}) },
 } })
 await flushPromises()
 const tools = wrapper.getComponent(FileArchiveTools)
 const browser = () => tools.findAllComponents({ name: 'ModalDialog' })[0]!
 expect(browser().props('open')).toBe(true)
 browser().vm.$emit('close')
 await flushPromises()
 expect(closeWindow).toHaveBeenCalledTimes(desktop ? 1 : 0)
 expect(router.currentRoute.value.query.file).toBe(desktop ? source.path : undefined)
 await router.replace('/files?path=/home&file=/home/site.zip')
 await flushPromises()
 await router.replace('/files?path=/home')
 await flushPromises()
 expect(browser().props('open')).toBe(false)
 await router.replace('/files?path=/home&file=/home/site.zip')
 await flushPromises()
 expect(browser().props('open')).toBe(true)
})

it('opens execution for the editor active tab and captured host rather than the initial preview file', async () => {
 const router = createWindowRouter('/files?path=/&hostId=a')
 await router.isReady()
 wrapper = shallowMount(FilesView, { global: {
  renderStubDefaultSlot: true,
  provide: { [windowRouterKey as symbol]: router, [windowRouteKey as symbol]: reactiveRouteFor(router) },
 } })
 await flushPromises()
 const vm = wrapper.vm as unknown as { previewEntry: FileEntry; previewContent: string; executionTarget?: { entry: FileEntry; hostId: string } }
 const initial: FileEntry = { ...entry, kind: 'file', mode: '-rw-r--r--', owner: 'root', group: 'root', modifiedAt: '', previewable: true, sizeBytes: 5 }
 vm.previewEntry = initial
 vm.previewContent = 'text'
 await flushPromises()
 const active = { ...initial, name: 'demo.sh', path: '/demo.sh', resourceVersion: 'saved-v2' }
 wrapper.findComponent({ name: 'FileEditorWorkspace' }).vm.$emit('execute', active, 'b')
 await flushPromises()
 expect(vm.executionTarget).toMatchObject({ entry: active, hostId: 'b' })
 expect(vm.previewEntry.path).toBe(initial.path)
})

it('editor directory navigation shares browser history and retains the open file and host', async () => {
 const router = createWindowRouter('/files?path=/&hostId=a')
 await router.isReady()
 wrapper = shallowMount(FilesView, { global: {
  renderStubDefaultSlot: true,
  provide: { [windowRouterKey as symbol]: router, [windowRouteKey as symbol]: reactiveRouteFor(router) },
 } })
 await flushPromises()
 const vm = wrapper.vm as unknown as Record<string, any>
 // Keep the file URL in place without triggering an API-based reopen.
 await router.replace('/files?path=/&hostId=a&file=/test.txt')
 await flushPromises()
 vm.previewEntry = entry
 vm.previewContent = 'draft'
 vm.previewDirty = true
 await flushPromises()
 const editor = wrapper.findComponent({ name: 'FileEditorWorkspace' })
 expect(editor.exists()).toBe(true)
 editor.vm.$emit('navigate', '/config')
 await flushPromises()
 expect(router.currentRoute.value.query).toEqual({ path: '/config', hostId: 'a', file: '/test.txt' })
 expect(editor.attributes('navigation-path')).toBe('/config')
 expect(vm.currentPath).toBe('/config')
 router.back()
 await flushPromises()
 expect(editor.attributes('navigation-path')).toBe('/')
 expect(vm.previewDirty).toBe(true)
 expect(vm.previewEntry.path).toBe('/test.txt')
 router.forward()
 await flushPromises()
 expect(editor.attributes('navigation-path')).toBe('/config')
 editor.vm.$emit('navigate', '/config')
 await flushPromises()
 router.back()
 await flushPromises()
 expect(editor.attributes('navigation-path')).toBe('/')
})

it('native window back must not display A copy completion inside B',async()=>{
 const router=createWindowRouter('/files?path=/&hostId=b')
 await router.isReady()
 await router.push('/files?path=/&hostId=a')
 wrapper=shallowMount(FilesView,{global:{provide:{[windowRouterKey as symbol]:router,[windowRouteKey as symbol]:reactiveRouteFor(router)}}})
 await flushPromises()
 const vm=wrapper.vm as unknown as Record<string,any>
 expect(vm.fileHostId).toBe('a')
 useFileClipboard().set('copy',[entry as any],'a')
 const pending=vm.pasteClipboard('/target-a')
 await flushPromises()
 expect(vm.pasteBusy).toBe(true)
 vm.handleFileHostSelection(hosts[2])
 expect(vm.fileHostId).toBe('a') // selector correctly refuses while busy
 router.back()
 await flushPromises()
 expect(router.currentRoute.value.query.hostId).toBe('b')
 expect(vm.fileHostId).toBe('b') // real router history bypasses selector
 expect(vm.fileTransferState).toBeUndefined()
 finishAction(new Response(JSON.stringify({action:'copy',succeeded:[{path:'/test.txt',destination:'/target-a/test.txt'}],failed:[]}),{headers:{'content-type':'application/json'}}))
 await pending
 await flushPromises()
 expect(writes).toEqual(['a']) // no backend write misrouting
 expect(vm.fileHostId).toBe('b')
 expect(vm.fileTransferState).toBeUndefined()
})

function response(action: string, status = 200): Response {
 return new Response(JSON.stringify(status === 200
  ? { action, succeeded: [{ path: entry.path, destination: '/done/test.txt' }], failed: [] }
  : { code: 'file_host_unavailable', detail: 'old operation failed' }),
 { status, headers: { 'content-type': 'application/json' } })
}

async function mountAtA() {
 const router = createWindowRouter('/files?path=/&hostId=b')
 await router.isReady()
 await router.push('/files?path=/&hostId=a')
 wrapper = shallowMount(FilesView, { global: { provide: {
  [windowRouterKey as symbol]: router,
  [windowRouteKey as symbol]: reactiveRouteFor(router),
 } } })
 await flushPromises()
 return { router, vm: wrapper.vm as unknown as Record<string, any> }
}

it.each([
 { returnToA: false, status: 200 }, { returnToA: false, status: 503 },
 { returnToA: true, status: 200 }, { returnToA: true, status: 503 },
])('late paste result does not own a new operation: %j', async ({ returnToA, status }) => {
 const { router, vm } = await mountAtA()
 vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
 useFileClipboard().set('copy', [entry as any], 'a')
 const older = vm.pasteClipboard('/old-target')
 await flushPromises()
 const finishOlder = finishAction
 router.back()
 await flushPromises()
 if (returnToA) {
  router.forward()
  await flushPromises()
 }
 const newHost = returnToA ? 'a' : 'b'
 expect(vm.fileHostId).toBe(newHost)
 useFileClipboard().set('copy', [entry as any], newHost)
 const newer = vm.pasteClipboard('/new-target')
 await flushPromises()
 const finishNewer = finishAction
 finishOlder(response('copy', status))
 await older
 expect(vm.fileTransferState).toMatchObject({ phase: 'running', target: '/new-target' })
 expect(vm.pasteBusy).toBe(true)
 await vi.advanceTimersByTimeAsync(2400)
 expect(vm.fileTransferState).toMatchObject({ phase: 'running', target: '/new-target' })
 finishNewer(response('copy'))
 await newer
 expect(vm.fileTransferState).toMatchObject({ phase: 'success', target: '/new-target' })
 expect(vm.pasteBusy).toBe(false)
 expect(writes).toEqual(['a', newHost])
})

it('window path synchronization updates the host and ignores an old internal move result', async () => {
 const { router, vm } = await mountAtA()
 const data = new Map<string, string>()
 const event = { preventDefault: vi.fn(), ctrlKey: false, altKey: false, dataTransfer: {
  get types() { return [...data.keys()] },
  setData: (type: string, value: string) => data.set(type, value),
  getData: (type: string) => data.get(type) || '',
 } }
 vm.startEntryDrag(event, entry)
 const moving = vm.transferInternalFileDrop(event, '/target-a')
 await flushPromises()
 const finishMove = finishAction
 synchronizeWindowRoute(router, '/files?path=/&hostId=b')
 await flushPromises()
 expect(vm.fileHostId).toBe('b')
 finishMove(response('move'))
 await moving
 expect(vm.fileTransferState).toBeUndefined()
 expect(writes).toEqual(['a'])
})

it.each(['complete', 'error'])('late cross-host progress and %s cannot replace the new A operation after A-B-A', async (state) => {
 const { router, vm } = await mountAtA()
 vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
 let stream!: ReadableStreamDefaultController<Uint8Array>
 transferStream = new ReadableStream({ start(controller) { stream = controller } })
 const send = (event: unknown) => stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n'))
 const data = new Map<string, string>()
 const event = { dataTransfer: {
  get types() { return [...data.keys()] },
  setData: (type: string, value: string) => data.set(type, value),
  getData: (type: string) => data.get(type) || '',
 } } as unknown as DragEvent
 beginDesktopFileDrag(event, [entry as any], 'd'.repeat(32))
 const older = vm.transferCrossPanelFileDrop(event, '/old-target')
 await flushPromises()
 send({ state: 'connecting' })
 await flushPromises()
 router.back()
 await flushPromises()
 router.forward()
 await flushPromises()
 expect(vm.fileHostId).toBe('a')
 useFileClipboard().set('copy', [entry as any], 'a')
 const newer = vm.pasteClipboard('/new-target')
 await flushPromises()
 send({ state: 'transferring', loadedBytes: 1, totalBytes: 2 })
 await flushPromises()
 expect(vm.fileTransferState).toMatchObject({ phase: 'running', target: '/new-target' })
 send(state === 'complete' ? { state, entry } : { state, code: 'offline', detail: 'old source offline' })
 stream.close()
 await older
 await vi.advanceTimersByTimeAsync(2400)
 expect(vm.fileTransferState).toMatchObject({ phase: 'running', target: '/new-target' })
 expect(vm.pasteBusy).toBe(true)
 finishAction(response('copy'))
 await newer
 expect(vm.fileTransferState).toMatchObject({ phase: 'success', target: '/new-target' })
 expect(writes).toEqual(['a', 'a'])
})
