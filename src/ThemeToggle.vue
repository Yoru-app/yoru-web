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
      <svg v-if="colorScheme === 'light'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>
      <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>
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
