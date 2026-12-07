<script setup>
import { useInstall } from './pwa-install.js';

defineProps({ variant: { type: String, default: 'nav' } });

const { visible, sheet, manualHint, install } = useInstall();
</script>

<template>
  <template v-if="visible">
    <template v-if="variant === 'row'">
      <div class="row-line setting-install" data-install="row">
        <span>
          <b>Установить Yoru</b>
          <small>Приложение на главный экран — открывается без адресной строки</small>
        </span>
        <button type="button" class="install-btn" @click="install">Установить</button>
      </div>
    </template>
    <button v-else type="button" class="nav-a nav-install" data-nav="install"
      title="Установить Yoru как приложение" aria-label="Установить Yoru как приложение"
      @click="install">
      <span class="nav-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3v11"/><path d="m7.5 9.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14a1 1 0 0 0 1-1v-3"/>
        </svg>
      </span>
      <span class="nav-l">Установить</span>
    </button>
    <div v-if="sheet" class="install-sheet" role="dialog" aria-label="Как установить Yoru">
      <button type="button" class="install-close" aria-label="Закрыть" @click="sheet = false">×</button>
      <b>Установить Yoru</b>
      <p>{{ manualHint }}</p>
    </div>
  </template>
</template>

<style scoped>
.nav-icon { display: contents; }
.install-btn {
  flex: none; min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px;
  background: #f2b544; color: #2a1a00; font-weight: 700; font-size: 14px; cursor: pointer;
}
.install-btn:hover { background: #ffc75e; }
.install-sheet {
  position: fixed; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  z-index: 60; width: min(340px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 8px;
  padding: 16px 40px 16px 16px; border: 1px solid #322a52; border-radius: 16px; background: #1b1630;
  color: #ece7f7; box-shadow: 0 12px 40px rgba(0,0,0,.5); font: 15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;
}
.install-sheet b { font-size: 16px; }
.install-sheet p { margin: 0; color: #a59cc2; }
.install-close {
  position: absolute; top: 8px; right: 10px; width: 28px; height: 28px; border: 0; border-radius: 8px;
  background: transparent; color: #a59cc2; font-size: 20px; line-height: 1; cursor: pointer;
}
.install-close:hover { background: #141020; color: #ece7f7; }
@media (max-width: 400px) {
  .nav-install .nav-l { display: none; }
  .nav-install { padding: 8px 0; }
}
:focus-visible { outline: 2px solid #f2b544; outline-offset: 2px; }
</style>
