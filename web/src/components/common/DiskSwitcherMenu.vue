<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { Check, ChevronDown, HardDrive } from '@lucide/vue'
import { phrase } from '@/i18n/phrase'
import {
  diskMetaText,
  diskShortLabel,
  diskUsageTone,
  diskVolumeKey,
} from '@/lib/diskVolumes'
import { clampPercent, formatBytes, formatPercent } from '@/lib/format'
import type { DiskVolume } from '@/types/api'

const props = withDefaults(defineProps<{
  disks: DiskVolume[]
  modelValue?: string
  systemLabel?: string
  variant?: 'card' | 'compact' | 'inline'
  triggerTitle?: string
}>(), {
  modelValue: '',
  systemLabel: '系统盘',
  variant: 'card',
  triggerTitle: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const panelStyle = ref<Record<string, string>>({})
const menuId = `disk-switcher-${useId()}`

const activeIndex = computed(() => {
  if (!props.disks.length) return 0
  if (props.modelValue) {
    const index = props.disks.findIndex((disk) => diskVolumeKey(disk) === props.modelValue)
    if (index >= 0) return index
  }
  return 0
})

const activeKey = computed(() => {
  const current = props.disks[activeIndex.value]
  return current ? diskVolumeKey(current) : ''
})

const triggerLabel = computed(() => `${activeIndex.value + 1}/${props.disks.length}`)
const systemTitle = computed(() => phrase(props.systemLabel))
const triggerAriaLabel = computed(() => phrase(`切换磁盘（当前第 ${activeIndex.value + 1} 块，共 ${props.disks.length} 块）`))
const headerCountLabel = computed(() => phrase(`共 ${props.disks.length} 块磁盘`))

function optionButtons(): HTMLButtonElement[] {
  return Array.from(panel.value?.querySelectorAll<HTMLButtonElement>('.disk-switcher__option') || [])
}

function positionPanel(): void {
  const button = trigger.value
  if (!button) return
  const rect = button.getBoundingClientRect()
  const viewportWidth = window.innerWidth || 1024
  const viewportHeight = window.innerHeight || 768
  const margin = 8
  const gap = 6
  const measuredWidth = panel.value?.offsetWidth || Math.min(300, viewportWidth - margin * 2)
  const measuredHeight = panel.value?.offsetHeight || Math.min(320, viewportHeight - margin * 2)

  let left = rect.right - measuredWidth
  if (left < margin) left = Math.max(margin, rect.left)
  if (left + measuredWidth > viewportWidth - margin) {
    left = Math.max(margin, viewportWidth - margin - measuredWidth)
  }

  let top = rect.bottom + gap
  if (top + measuredHeight > viewportHeight - margin && rect.top - gap - measuredHeight >= margin) {
    top = rect.top - gap - measuredHeight
  } else if (top + measuredHeight > viewportHeight - margin) {
    top = Math.max(margin, viewportHeight - margin - measuredHeight)
  }

  panelStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
  }
}

function focusSelected(): void {
  const buttons = optionButtons()
  const selectedButton = buttons.find((button) => button.dataset.key === activeKey.value)
  ;(selectedButton || buttons[0])?.focus()
}

function show(): void {
  if (open.value || props.disks.length <= 1) return
  open.value = true
  void nextTick(() => {
    positionPanel()
    focusSelected()
  })
}

function close(restoreFocus = false): void {
  if (!open.value) return
  open.value = false
  if (restoreFocus) void nextTick(() => trigger.value?.focus())
}

function toggle(): void {
  if (open.value) close()
  else show()
}

function choose(disk: DiskVolume): void {
  emit('update:modelValue', diskVolumeKey(disk))
  close(true)
}

function moveFocus(direction: number): void {
  const buttons = optionButtons()
  if (!buttons.length) return
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  buttons[(current + direction + buttons.length) % buttons.length]?.focus()
}

function onTriggerKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    show()
    void nextTick(() => {
      focusSelected()
      if (event.key === 'ArrowUp') moveFocus(-1)
    })
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    toggle()
  } else if (event.key === 'Escape') {
    close()
  }
}

function onMenuKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveFocus(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveFocus(-1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    optionButtons()[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    optionButtons().at(-1)?.focus()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    close(true)
  } else if (event.key === 'Tab') {
    close()
  }
}

function closeOnOutsidePointer(event: PointerEvent): void {
  if (!open.value || !(event.target instanceof Node)) return
  if (root.value?.contains(event.target) || panel.value?.contains(event.target)) return
  close()
}

function syncPosition(): void {
  if (open.value) positionPanel()
}

watch(() => props.disks.length, (count) => {
  if (count <= 1) close()
  else if (open.value) void nextTick(positionPanel)
})

onMounted(() => {
  document.addEventListener('pointerdown', closeOnOutsidePointer, true)
  window.addEventListener('resize', syncPosition)
  window.addEventListener('scroll', syncPosition, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeOnOutsidePointer, true)
  window.removeEventListener('resize', syncPosition)
  window.removeEventListener('scroll', syncPosition, true)
})
</script>

<template>
  <div v-if="disks.length > 1" ref="root" class="disk-switcher" :class="[`disk-switcher--${variant}`, { 'is-open': open }]">
    <button
      ref="trigger"
      type="button"
      class="disk-switcher__trigger"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="menuId"
      :aria-label="triggerAriaLabel"
      :title="triggerTitle || triggerAriaLabel"
      @click.stop.prevent="toggle"
      @keydown.stop="onTriggerKeydown"
    >
      <span>{{ triggerLabel }}</span>
      <ChevronDown :size="13" aria-hidden="true" />
    </button>

    <Teleport to="body">
      <Transition name="disk-switcher-popover">
        <div
          v-if="open"
          :id="menuId"
          ref="panel"
          class="disk-switcher__panel"
          :style="panelStyle"
          role="listbox"
          :aria-label="phrase('切换磁盘')"
          @keydown="onMenuKeydown"
        >
          <div class="disk-switcher__header">
            <span>{{ phrase('切换磁盘') }}</span>
            <small>{{ headerCountLabel }}</small>
          </div>
          <div class="disk-switcher__list">
            <button
              v-for="disk in disks"
              :key="diskVolumeKey(disk)"
              type="button"
              role="option"
              class="disk-switcher__option"
              :class="{ 'is-selected': diskVolumeKey(disk) === activeKey }"
              :data-key="diskVolumeKey(disk)"
              :aria-selected="diskVolumeKey(disk) === activeKey"
              :title="diskMetaText(disk)"
              @click.stop="choose(disk)"
            >
              <span class="disk-switcher__option-head">
                <span class="disk-switcher__option-name">
                  <HardDrive :size="14" aria-hidden="true" />
                  <strong>{{ diskShortLabel(disk, systemTitle) }}</strong>
                </span>
                <span class="disk-switcher__option-percent">
                  {{ formatPercent(disk.usagePercent) }}
                  <Check v-if="diskVolumeKey(disk) === activeKey" :size="14" aria-hidden="true" />
                </span>
              </span>
              <span class="disk-switcher__track" aria-hidden="true">
                <span
                  :class="`is-${diskUsageTone(disk.usagePercent)}`"
                  :style="{ width: `${clampPercent(disk.usagePercent)}%` }"
                />
              </span>
              <span class="disk-switcher__option-meta">
                <span class="disk-switcher__option-path">{{ diskMetaText(disk) }}</span>
                <span class="disk-switcher__option-size">{{ `${formatBytes(disk.usedBytes)} / ${formatBytes(disk.totalBytes)}` }}</span>
              </span>
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.disk-switcher {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
}

.disk-switcher__trigger {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 24px;
  padding: 2px 7px;
  color: var(--muted);
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  letter-spacing: 0;
  text-transform: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color var(--motion-duration-fast) var(--motion-ease-fade),
    border-color var(--motion-duration-fast) var(--motion-ease-fade),
    background var(--motion-duration-fast) var(--motion-ease-fade);
}

.disk-switcher--inline .disk-switcher__trigger {
  min-height: 20px;
  padding: 1px 6px;
  background: color-mix(in srgb, var(--surface-subtle) 84%, transparent);
}

.disk-switcher--compact .disk-switcher__trigger {
  min-height: 22px;
  padding: 1px 6px;
}

.disk-switcher__trigger:hover,
.disk-switcher.is-open .disk-switcher__trigger {
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 42%, var(--border));
  background: var(--brand-soft);
}

.disk-switcher__trigger:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.disk-switcher__trigger > svg {
  flex: 0 0 auto;
  transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
}

.disk-switcher.is-open .disk-switcher__trigger > svg {
  transform: rotate(180deg);
}
</style>

<style>
.disk-switcher__panel {
  position: fixed;
  z-index: 1400;
  width: min(300px, calc(100vw - 16px));
  max-height: min(360px, calc(100dvh - 24px));
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 4px;
  padding: 6px;
  color: var(--text);
  background: var(--surface-raised);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
}

.disk-switcher__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px 5px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  border-bottom: 1px solid var(--border);
}

.disk-switcher__header small {
  font-size: 12px;
  font-weight: 500;
}

.disk-switcher__list {
  display: grid;
  gap: 4px;
  overflow-y: auto;
  padding: 2px 0;
}

.disk-switcher__option {
  display: grid;
  gap: 5px;
  width: 100%;
  padding: 8px 9px;
  color: inherit;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font: inherit;
  cursor: pointer;
  transition:
    background var(--motion-duration-fast) var(--motion-ease-fade),
    border-color var(--motion-duration-fast) var(--motion-ease-fade);
}

.disk-switcher__option:hover {
  background: var(--interaction-hover-subtle);
}

.disk-switcher__option.is-selected {
  background: color-mix(in srgb, var(--brand-soft) 72%, var(--surface-raised));
  border-color: color-mix(in srgb, var(--brand) 32%, var(--border));
}

.disk-switcher__option:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: -2px;
}

.disk-switcher__option-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.disk-switcher__option-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--text);
  font-size: 13px;
}

.disk-switcher__option-name svg {
  flex: 0 0 auto;
  color: var(--brand);
}

.disk-switcher__option-name strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.disk-switcher__option-percent {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.disk-switcher__option-percent svg {
  color: var(--brand);
}

.disk-switcher__track {
  display: block;
  height: 4px;
  overflow: hidden;
  background: color-mix(in srgb, var(--text-soft) 14%, transparent);
  border-radius: 999px;
}

.disk-switcher__track > span {
  display: block;
  height: 100%;
  background: var(--brand);
  border-radius: inherit;
}

.disk-switcher__track > span.is-warning {
  background: var(--warning);
}

.disk-switcher__track > span.is-danger {
  background: var(--danger);
}

.disk-switcher__option-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.35;
}

.disk-switcher__option-path {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.disk-switcher__option-size {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.disk-switcher-popover-enter-active {
  transition:
    opacity var(--motion-duration-fast) var(--motion-ease-fade),
    transform var(--motion-duration-fast) var(--motion-ease-standard);
}

.disk-switcher-popover-leave-active {
  transition:
    opacity var(--motion-duration-instant) var(--motion-ease-exit),
    transform var(--motion-duration-instant) var(--motion-ease-exit);
}

.disk-switcher-popover-enter-from,
.disk-switcher-popover-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
