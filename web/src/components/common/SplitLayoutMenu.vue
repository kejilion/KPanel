<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Check, ChevronDown, Columns2, Grid2X2, RectangleHorizontal, Rows2 } from '@lucide/vue'
import type { TerminalLayout } from '@/composables/useTerminalWorkspace'
import { phrase } from '@/i18n/phrase'

const props = defineProps<{ modelValue: TerminalLayout; editor?: boolean; compact?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: TerminalLayout] }>()
const options = [
  { value: 'single', label: '单屏', icon: RectangleHorizontal },
  { value: 'columns', label: '左右分屏', icon: Columns2 },
  { value: 'rows', label: '上下分屏', icon: Rows2 },
  { value: 'grid', label: '四宫格', icon: Grid2X2 },
] as const
const selected = computed(() => options.find((option) => option.value === props.modelValue) ?? options[0])
const label = computed(() => props.editor ? phrase('编辑器分屏') : phrase('终端布局'))
const title = computed(() => {
  if (props.compact) return phrase('窗口较小，已显示当前窗格')
  return props.editor ? `${label.value} · ${phrase(selected.value.label)}` : label.value
})
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const open = ref(false)
function close(restoreFocus = false): void {
  open.value = false
  if (restoreFocus) trigger.value?.focus()
}
async function show(index = options.findIndex((option) => option.value === props.modelValue)): Promise<void> {
  open.value = true
  await nextTick()
  root.value?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')[index]?.focus()
}
function choose(value: TerminalLayout): void { emit('update:modelValue', value); close(true) }
function keydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && (open.value || !props.editor)) {
    event.preventDefault()
    // In the editor, Escape closes only the menu, not the whole editor.
    if (props.editor) event.stopPropagation()
    close(true)
    return
  }
  if (event.key === 'Tab') { close(); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const last = options.length - 1
  if (!open.value) { void show(event.key === 'ArrowUp' || event.key === 'End' ? last : 0); return }
  const buttons = [...root.value!.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = (index + (event.key === 'ArrowUp' ? last : 1)) % options.length
  buttons[event.key === 'Home' ? 0 : event.key === 'End' ? last : next]?.focus()
}
function outside(event: PointerEvent): void {
  if (event.target instanceof Node && !root.value?.contains(event.target)) close()
}
function focusout(event: FocusEvent): void {
  if (!(event.relatedTarget instanceof Node) || !root.value?.contains(event.relatedTarget)) close()
}
watch(open, (visible, _, onCleanup) => {
  if (!visible) return
  document.addEventListener('pointerdown', outside)
  onCleanup(() => document.removeEventListener('pointerdown', outside))
})
</script>

<template>
  <div ref="root" :class="editor ? 'editor-layout' : 'terminal-layout-controls'" @keydown="keydown" @focusout="focusout">
    <button
      ref="trigger" type="button" aria-haspopup="menu" :aria-expanded="open"
      :class="[editor ? 'editor-layout__trigger' : 'terminal-layout-trigger', { 'is-split': editor && modelValue !== 'single' }]"
      :aria-label="`${label}: ${phrase(selected.label)}`" :title="title" @click="open ? close() : show()"
    >
      <component :is="selected.icon" :size="editor ? 18 : 16" aria-hidden="true" />
      <template v-if="!editor">
        <span>{{ phrase(selected.label) }}</span>
        <ChevronDown class="terminal-layout-chevron" :size="14" aria-hidden="true" />
      </template>
    </button>
    <div v-if="open" :class="editor ? 'editor-layout__menu' : 'terminal-layout-menu'" role="menu" :aria-label="label">
      <button v-for="option in options" :key="option.value" type="button" role="menuitemradio"
        :data-layout="option.value" :aria-checked="modelValue === option.value" @click="choose(option.value)">
        <component :is="option.icon" :size="editor ? 17 : 16" aria-hidden="true" />
        <span>{{ phrase(option.label) }}</span>
        <Check v-if="modelValue === option.value" :size="editor ? 15 : 14" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.terminal-layout-controls,
.editor-layout {
  position: relative;
  flex: 0 0 auto;
}
.editor-layout__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--file-preview-muted);
  background: transparent;
  cursor: pointer;
  transition: color var(--motion-duration-fast) var(--motion-ease-fade), background-color var(--motion-duration-fast) var(--motion-ease-fade);
}
.editor-layout__trigger:hover,
.editor-layout__trigger[aria-expanded='true'] {
  color: var(--file-preview-text);
  background: var(--file-preview-panel-raised);
}
.editor-layout__trigger.is-split {
  color: var(--file-preview-accent);
}
.editor-layout__menu {
  position: absolute;
  z-index: 6;
  top: calc(100% + 6px);
  right: 0;
  display: grid;
  min-width: 168px;
  padding: 4px;
  border: 1px solid var(--file-preview-border);
  border-radius: var(--radius);
  color: var(--file-preview-text);
  background: var(--file-preview-panel);
  box-shadow: var(--shadow-md);
}
.editor-layout__menu button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.editor-layout__menu button span {
  flex: 1;
}
.editor-layout__menu button svg {
  flex: 0 0 auto;
  color: var(--file-preview-muted);
}
.editor-layout__menu button[aria-checked='true'] svg {
  color: var(--file-preview-accent);
}
.editor-layout__menu button:hover,
.editor-layout__menu button:focus-visible {
  background: var(--file-preview-panel-raised);
}
.editor-layout button:focus-visible {
  outline: 2px solid var(--file-preview-accent);
  outline-offset: -2px;
}

.terminal-layout-trigger, .terminal-layout-menu button { display:flex; align-items:center; gap:8px; min-height:34px; padding:6px 9px; color:var(--terminal-shell-text,#d8dddc); font:inherit; font-size:14px; cursor:pointer; }
.terminal-layout-trigger { border:1px solid var(--terminal-shell-border,#29383a); border-radius:var(--radius-sm); background:var(--terminal-shell-panel,#111a1d); }
.terminal-layout-trigger span { min-width:4em; text-align:left; white-space:nowrap; }
.terminal-layout-menu { position:absolute; z-index:21; top:calc(100% + 6px); right:0; min-width:160px; padding:4px; border:1px solid var(--terminal-shell-border,#29383a); border-radius:var(--radius-sm); background:var(--terminal-shell-panel,#111a1d); box-shadow:var(--shadow-md); }
.terminal-layout-menu button { width:100%; border:0; border-radius:var(--radius-sm); background:transparent; text-align:left; white-space:nowrap; }
.terminal-layout-menu button span { flex:1; }
.terminal-layout-menu button:hover, .terminal-layout-menu button:focus-visible { background:color-mix(in srgb,var(--brand) 15%,transparent); }
.terminal-layout-trigger:focus-visible, .terminal-layout-menu button:focus-visible { outline:2px solid var(--brand); outline-offset:1px; }
@media (max-width: 900px) {
  .terminal-layout-controls { display:none; }
}
</style>
