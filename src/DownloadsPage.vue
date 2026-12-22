<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { vContentMotion } from './motion.js';

const platforms = ref(null);
const failed = ref(false);
const controller = new AbortController();
async function load() {
  failed.value = false;
  try {
    const response = await fetch('/downloads', { signal:controller.signal, cache:'no-store' });
    if (!response.ok) throw new Error();
    platforms.value = await response.json();
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  }
}
onMounted(() => {
  window.scrollTo(0,0);
  load();
});
onUnmounted(() => controller.abort());
</script>

<template>
  <main v-content-motion id="view" data-page="downloads" tabindex="-1">
    <h1 class="page-title">Скачать Yoru</h1>
    <p v-if="failed" role="alert">Загрузки недоступны. <button class="btn ghost small" @click="load">Повторить</button></p>
    <div v-else-if="!platforms" class="loading"><span class="spin" aria-label="Загрузка"></span></div>
    <p v-else-if="!platforms.length" class="page-sub">Приложения пока недоступны.</p>
    <div v-else class="deck">
      <component v-for="p in platforms" :key="p.id" :is="p.status === 'ready' ? 'a' : 'article'"
        :href="p.status === 'ready' ? '/downloads/' + p.id : undefined"
        class="platform" :class="{soon:p.status === 'soon'}">
        <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
          <path v-if="p.id==='windows'" fill="currentColor" stroke="none" d="M5 11 28 8v22H5zm27-4 27-4v27H32zM5 34h23v22L5 53zm27 0h27v27l-27-4z"/>
          <g v-else-if="p.id==='android'">
            <path d="M19 23 13 13m32 10 6-10M5 46a27 27 0 0 1 54 0Z"/>
            <circle v-for="x in [20,44]" :key="x" :cx="x" cy="35" r="2" fill="currentColor"/>
          </g>
          <g v-else-if="p.id==='tv'"><rect x="4" y="10" width="56" height="38" rx="6"/><path d="M27 21v16l13-8zM21 55h22"/></g>
          <g v-else-if="p.id==='ios'"><rect x="16" y="4" width="32" height="56" rx="7"/><path d="M28 10h8m-8 43h8"/></g>
          <g v-else><rect x="9" y="11" width="46" height="34" rx="3"/><path d="M9 45 3 53h58l-6-8"/></g>
        </svg>
        <h2>{{ p.name }}</h2>
        <small v-if="p.version || p.bytes">{{ [p.version, p.bytes && Math.max(0.1,p.bytes/1048576).toFixed(1)+' МБ'].filter(Boolean).join(' · ') }}</small>
        <span v-if="p.status==='ready'" class="btn primary"><svg class="yl" aria-hidden="true"><use href="/yoru-icons.svg#download"/></svg> Скачать</span>
        <span v-else class="soon-label">Скоро</span>
      </component>
    </div>
  </main>
</template>

<style scoped>
.page-title { text-align:center; margin-bottom:32px }
.deck { display:flex; flex-wrap:wrap; justify-content:center; gap:24px; max-width:1100px; margin:auto }
.platform {
  width:min(310px,100%); aspect-ratio:2/3; border-radius:20px; border:1px solid #ecb866;
  background:url('/brand/frame-portrait.svg') center/100% 100% no-repeat, radial-gradient(ellipse at 50% 37%,#282015,#0d0b0b 68%);
  display:flex; flex-direction:column; gap:12px; align-items:center; justify-content:center;
  text-align:center; color:#ffda90; padding:0 12px; transition:transform .2s,box-shadow .2s;
}
.platform > svg { width:23%; filter:drop-shadow(0 3px 14px #efb65538) }
.platform h2 { font-size:26px; letter-spacing:-.03em; color:#fff6e6; margin:0; max-width:78%; overflow-wrap:anywhere }
.platform small { color:#d5c7b2 }
.platform .btn,.soon-label { margin-top:10px }
.soon { filter:brightness(.66) saturate(.72) }
.soon-label { border:1px solid #a87c44; padding:8px 24px; border-radius:30px }
a.platform:is(:hover,:focus-visible) { transform:translateY(-5px); box-shadow:0 10px 32px #dfab502e }
</style>
