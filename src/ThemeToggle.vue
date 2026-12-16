<script setup>
import { colorScheme, toggleColorScheme } from './color-scheme.js';

defineProps({ horizontal: Boolean });
</script>

<template>
  <button class="theme-toggle" type="button" :class="{ 'theme-toggle-h': horizontal }"
    :aria-pressed="colorScheme === 'light'" aria-label="Переключить светлую или тёмную тему"
    :title="colorScheme === 'light' ? 'Светлая тема: включить тёмную' : 'Тёмная тема: включить светлую'"
    @click="toggleColorScheme">
    <span class="theme-icon" aria-hidden="true">
      <svg v-if="colorScheme === 'light'" class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#moon-star"/></svg>
      <svg v-else class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#sun"/></svg>
    </span>
  </button>
</template>

<style scoped>
.theme-toggle {
  width: 68px;
  padding: 10px 0 8px;
  border-radius: var(--r-md);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  transition: background .15s, color .15s;
}
.theme-toggle:hover { color: var(--text); background: var(--night-2); }
.theme-icon { display: contents; }
.theme-toggle svg { width: 22px; height: 22px; }
.theme-toggle-h { width: 44px; height: 44px; padding: 0; border-radius: 14px; flex: none; }
.theme-toggle-h svg { width: 20px; height: 20px; }
@media (max-width: 760px) {
  .theme-toggle { flex: 1; width: auto; min-width: 36px; min-height: 44px; padding: 0; }
}
</style>
