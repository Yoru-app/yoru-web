<script setup>
import { onMounted } from 'vue';
import bored from '../public/brand/bored.svg';

const props = defineProps({ title: { type: String, default: 'Страница не найдена' } });
onMounted(() => { document.title = '404 · ' + props.title + ' — Yoru'; });
</script>

<template>
  <section class="missing">
    <div class="missing-emblem" aria-hidden="true">
      <span>4</span>
      <div class="missing-orbit">
        <svg viewBox="-110 -110 220 220" fill="none" stroke="currentColor">
          <circle r="80" opacity=".54"/>
          <circle r="84" opacity=".3"/>
          <path v-for="i in 60" :key="i" :transform="'rotate(' + i * 6 + ')'"
            :d="i % 5 ? 'M0 -88V-93' : 'M0 -88V-104'" :opacity="i % 5 ? .45 : .9" />
          <path v-for="i in 4" :key="'star' + i" :transform="'rotate(' + i * 90 + ')'"
            fill="currentColor" stroke="none" d="M0 -110Q1 -98 9 -97Q1 -96 0 -84Q-1 -96 -9 -97Q-1 -98 0 -110"/>
        </svg>
        <img :src="bored" alt="" width="256" height="256">
      </div>
      <span>4</span>
    </div>
    <h1><span class="sr">404. </span>{{ title }}</h1>
    <p>Похоже, ссылка устарела или в адресе есть ошибка.</p>
    <div class="missing-actions">
      <a class="btn primary" href="#"><svg class="yl" aria-hidden="true"><use href="/yoru-icons.svg#home"/></svg>На главную</a>
      <a class="btn ghost" href="#catalog">В каталог</a>
    </div>
  </section>
</template>

<style scoped>
.missing {
  min-height: 68svh;
  display: grid;
  place-items: center;
  align-content: center;
  text-align: center;
  padding: clamp(36px, 7vh, 84px) 12px;
  --ink: #e7b666;
  background: radial-gradient(ellipse closest-side, #dfaa4c0d, transparent),
    radial-gradient(ellipse 75% 64%, var(--night) 22%, transparent 88%);
}
.missing-emblem {
  display: flex;
  align-items: center;
  gap: .06em;
  color: var(--ink);
  font: 700 clamp(66px, 16vw, 164px)/1 var(--display);
  margin-bottom: .2em;
}
.missing-emblem span {
  background: linear-gradient(137deg, #ab7235 10%, #ffdf97 50%, #ce9045 84%);
  background-clip: text;
  color: transparent;
}
.missing-orbit { position: relative; width: 1.34em; aspect-ratio: 1; display: grid; place-items: center; }
.missing-orbit svg { position: absolute; width: 100%; height: 100%; }
.missing-orbit img { width: 62%; height: auto; }
.missing h1 { font: 650 clamp(20px, 3vw, 36px)/1.3 var(--display); margin: 0; }
.missing p { color: var(--muted); margin: 12px 0 26px; max-width: 46ch; }
.missing-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; }
.missing-actions .yl { width: 18px; height: 18px; }
[data-color-scheme="light"] .missing { --ink: #995d14; }
[data-color-scheme="light"] .missing-emblem span { color: var(--ink); }
[data-color-scheme="light"] .missing-orbit img { filter: brightness(.63) saturate(1.45); }
</style>
