<script setup>
import { ref, computed, useTemplateRef, watch, onBeforeUnmount } from 'vue';
import { animeHash } from './routes.js';
import { listAnimes } from '../public/js/shiki.js';
import { imgSrc, store } from '../public/js/core.js';

const emit = defineEmits(['search']);
const dialog = useTemplateRef('dialog');
const input = useTemplateRef('input');
const draft = ref('');
const active = ref(0);
const visible = ref(false);
const matches = ref([]);
const recent = ref([]);
const term = computed(() => draft.value.trim());
const options = computed(() => term.value ? matches.value : recent.value.map(title => ({ title })));

function open(value) {
  draft.value = value;
  active.value = 0;
  const history = store.get('recentQueries', []);
  recent.value = Array.isArray(history) ? history.filter(item => typeof item === 'string').slice(0, 5) : [];
  visible.value = true;
  if (!dialog.value.open) dialog.value.showModal();
  input.value.focus();
  input.value.select();
}
defineExpose({ open });
function close() {
  visible.value = false;
  dialog.value.close();
}
function submit(index = active.value) {
  const item = options.value[index - 1];
  const value = item?.title || term.value;
  if (value) store.set('recentQueries', [value, ...recent.value.filter(item => item !== value)].slice(0, 5));
  close();
  if (item?.id) location.hash = animeHash(item.id);
  else emit('search', value);
}
function move(step) {
  const count = options.value.length + 1;
  active.value = (active.value + step + count) % count;
  document.getElementById('suggest-' + active.value)?.scrollIntoView({ block: 'nearest' });
}
watch([term, visible], ([search, shown], _, cleanup) => {
  matches.value = [];
  active.value = 0;
  if (!shown || search.length < 2) return;
  let cancelled = false;
  const controller = new AbortController();
  const timer = setTimeout(async () => {
    try {
      const results = await listAnimes({ search, limit: 5, signal:controller.signal });
      if (!cancelled) matches.value = results.slice(0, 5);
    } catch { /* Full search remains available. */ }
  }, 280);
  cleanup(() => { cancelled = true; controller.abort(); clearTimeout(timer); });
});
watch(visible, shown => {
  if (shown) window.addEventListener('hashchange', close);
  else window.removeEventListener('hashchange', close);
});
onBeforeUnmount(() => window.removeEventListener('hashchange', close));
</script>

<template>
  <dialog ref="dialog" class="palette" role="dialog" aria-label="Быстрый поиск"
    @cancel.prevent="close" @click.self="close" @keydown.stop>
    <form @submit.prevent="submit()">
      <div class="entry">
        <svg class="yl" aria-hidden="true"><use href="/yoru-icons.svg#search"/></svg>
        <input ref="input" v-model="draft" placeholder="Поиск аниме" aria-label="Название аниме"
          autocomplete="off" role="combobox" aria-expanded="true" aria-controls="suggestions"
          :aria-activedescendant="'suggest-' + active"
          @keydown.enter.prevent="!$event.isComposing && submit()" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)">
        <button type="button" aria-label="Закрыть" @click="close"><kbd>Esc</kbd></button>
      </div>
      <div id="suggestions" role="listbox" aria-label="Подсказки">
        <button id="suggest-0" type="submit" role="option" tabindex="-1" :aria-selected="active === 0" @mousemove="active = 0" @click.prevent="submit(0)">
          <svg class="yl" aria-hidden="true"><use href="/yoru-icons.svg#layout-grid"/></svg>
          <span>{{ term ? 'Искать «' + term + '» в каталоге' : 'Открыть каталог' }}</span><kbd v-if="active === 0">Enter</kbd>
        </button>
        <p v-if="options.length">{{ term ? 'Тайтлы' : 'Недавние запросы' }}</p>
        <button v-for="(item,i) in options" :id="'suggest-' + (i+1)" :key="item.id || item.title"
          type="button" role="option" tabindex="-1" :aria-selected="active === i+1"
          @mousemove="active=i+1" @click="submit(i+1)">
          <img v-if="item.poster" :src="imgSrc(item.poster)" alt="" @error.once="$event.target.src = '/brand/cover-placeholder.png'">
          <svg v-else class="yl" aria-hidden="true"><use href="/yoru-icons.svg#search"/></svg>
          <span>{{ item.title }}<small v-if="item.name && item.name !== item.title">{{ item.name }}</small></span>
          <kbd v-if="active === i+1">Enter</kbd>
          <small v-if="item.year">{{ item.year }}</small>
        </button>
      </div>
      <footer class="keys" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> Выбрать</span>
        <span><kbd>Enter</kbd> {{ options[active - 1]?.id ? 'Открыть тайтл' : 'Найти' }}</span>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.palette { position: fixed; inset: min(18vh,180px) 0 auto; margin: auto; width: min(610px,94vw); max-height: 76dvh; padding: 0; border: 1px solid var(--line); border-radius: 18px; background: var(--night-2); color: var(--text); box-shadow: 0 18px 70px #0006; }
.palette::backdrop { background: #08060866; backdrop-filter: blur(4px); }
.entry, [role=option] { display: flex; align-items: center; gap: 14px; }
.entry { padding: 17px 20px; border-bottom: 1px solid var(--line); color: var(--accent-text); }
input { flex: 1; min-width: 0; background: transparent; border: 0; outline: none; font: inherit; font-size: 18px; color: var(--text); }
svg { width: 21px; height: 21px; flex: none; }
kbd { font: 12px var(--body); border: 1px solid var(--line); border-radius: 6px; padding: 3px 6px; color: var(--muted); }
[role=listbox] { padding: 8px; }
[role=option] { padding: 10px 12px; text-align: left; width: 100%; border-radius: 10px; color: var(--text); }
[aria-selected=true] { background: color-mix(in srgb,var(--lantern) 13%,transparent); box-shadow: inset 3px 0 var(--lantern); }
img { width: 32px; height: 44px; object-fit: cover; border-radius: 5px; }
span { flex: 1; min-width: 0; }
span, small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
small, p { display: block; color: var(--muted); font-size: 13px; }
p { margin: 14px 12px 4px; }

.palette {
  width:min(660px,94vw); border-radius:var(--r-lg);
  border-color:color-mix(in srgb,var(--lantern) 40%,var(--line));
  box-shadow:0 24px 80px #0007,0 0 32px color-mix(in srgb,var(--lantern) 6%,transparent);
}
.palette::backdrop { background:#09060996; backdrop-filter:blur(8px); }
.entry {
  margin:16px 16px 0; padding:14px 16px; border:1px solid var(--line); border-radius:var(--r-md);
  background:var(--night); color:var(--accent-text);
}
.entry:focus-within { border-color:var(--lantern); }
.entry input { font:500 17px var(--body); }
.entry input::placeholder { color:var(--faint); }
kbd { background:var(--night-3); color:var(--muted); font-weight:600; }
[role=listbox] { padding:12px 16px 16px; max-height:50dvh; overflow:auto; }
[role=option] { min-height:48px; font-weight:600; border-radius:var(--r-md); }
[role=option] svg, [aria-selected=true] { color:var(--accent-text); }
[aria-selected=true] { box-shadow:none; background:color-mix(in srgb,var(--lantern) 13%,var(--night-2)); }
img { width:38px; height:54px; border-radius:8px; }
small { font-weight:400; margin-top:3px; }
p { font:600 14px var(--display); margin:18px 12px 8px; }
.keys { display:flex; gap:20px; align-items:center; padding:14px 20px; border-top:1px solid var(--line); position:relative; isolation:isolate; }
.keys::before { content:""; position:absolute; inset:0; z-index:-1; background:var(--accent-text); opacity:.12; mask:url('/brand/pattern-fans.svg') right center / 100px auto repeat; }
.keys span { flex:none; display:flex; align-items:center; gap:5px; font-size:12px; color:var(--muted); }
@media (max-width:480px) { .keys { display:none; } }
</style>
