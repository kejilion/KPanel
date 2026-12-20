<script setup lang="ts">
import '@/styles/desktopForms.css'
import { Check } from '@lucide/vue'
import { useI18n } from '@/i18n'
import { desktopWallpaperImage } from '@/lib/desktopWallpapers'
import { useDesktopShellStyle } from '@/stores/desktopShellStyle'
import { moveRadioFocus } from '@/theme/radioGroup'

const { t } = useI18n()
const { preference, setStyle } = useDesktopShellStyle()
const options = [
  { id: 'modern', label: 'desktop.shellStyleModern', description: 'desktop.shellStyleModernDescription', image: desktopWallpaperImage('classic').url },
  { id: 'xp', label: 'desktop.shellStyleXP', description: 'desktop.shellStyleXPDescription', image: desktopWallpaperImage('xp').url },
  { id: 'win98', label: 'desktop.shellStyleWin98', description: 'desktop.shellStyleWin98Description', image: desktopWallpaperImage('win98-teal').url },
] as const
</script>

<template>
  <div class="desktop-shell-style-options" role="radiogroup" :aria-label="t('desktop.shellStyleTitle')">
    <button
      v-for="option in options"
      :key="option.id"
      type="button"
      role="radio"
      :tabindex="preference === option.id ? 0 : -1"
      :aria-checked="preference === option.id"
      :class="{ 'is-active': preference === option.id }"
      @keydown="moveRadioFocus"
      @click="setStyle(option.id)"
    >
      <span class="desktop-shell-style-options__preview" :class="`desktop-shell-style-options__preview--${option.id}`" aria-hidden="true">
        <img :src="option.image" loading="lazy" decoding="async" draggable="false" alt="" />
        <i class="desktop-shell-style-options__window">
          <b />
          <em />
        </i>
        <i class="desktop-shell-style-options__taskbar"><b /></i>
      </span>
      <span class="desktop-shell-style-options__copy">
        <strong>{{ t(option.label) }}</strong>
        <small>{{ t(option.description) }}</small>
      </span>
      <Check v-if="preference === option.id" class="theme-options__check" :size="17" aria-hidden="true" />
    </button>
  </div>
</template>
