<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { LIST_STATUS, cached, getAnime, loadRates, loggedIn, saveRate } from '../public/js/shiki.js';
import { toast } from '../public/js/core.js';
import { fullMotion } from '../public/js/motion-prefs.js';
import { posterRate, refreshPosterRate } from './quick-anime-rate.js';
import { closePopover, popoverIn } from '../public/js/ui.js';
import FilterSelect from './FilterSelect.vue';

const panel = useTemplateRef('panel');
const closeButton = useTemplateRef('close-button');
const card = shallowRef(null);
const shown = shallowRef(false);
const permission = shallowRef(false);
const loading = shallowRef(false);
const saving = shallowRef(false);
const feedback = shallowRef('');
const issue = shallowRef(false);
const rate = computed(() => card.value && posterRate(card.value.id));
const scores = Array.from({ length: 10 }, (_, index) => [String(index + 1), `${index + 1} из 10`]);
const scoreOptions = computed(() => rate.value?.score ? [['0', 'Без оценки'], ...scores] : scores);
const disabled = computed(() => loading.value || saving.value || issue.value);
let source;
let trigger;
let sequence = 0;

function releaseSource() {
  if (popoverIn(panel.value)) closePopover();
  source?.removeAttribute('data-poster-quick-open');
  source = null;
}

function close(restoreFocus = false) {
  if (!shown.value) return;
  if (popoverIn(panel.value)) closePopover();
  shown.value = false;
  sequence++;
  if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
}

async function prepareRate() {
  const opening = sequence;
  loading.value = true;
  feedback.value = '';
  issue.value = false;
  try {
    await loadRates();
    if (opening === sequence) refreshPosterRate(card.value.id);
  } catch {
    if (opening !== sequence) return;
    feedback.value = 'Не удалось загрузить список.';
    issue.value = true;
  } finally {
    if (opening === sequence) loading.value = false;
  }
}

function open(poster, opener) {
  const id = Number(poster.dataset.posterId);
  if (!Number.isSafeInteger(id) || id <= 0 || poster.closest('[inert]')) return false;
  if (shown.value && source === poster) { close(true); return true; }
  window.dispatchEvent(new Event('yoru:poster-quick'));
  const rect = poster.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;

  const width = Math.min(Math.max(rect.width, 184), document.documentElement.clientWidth - 24);
  const height = Math.min(Math.max(rect.height, 236), window.innerHeight - 24);
  const left = Math.max(12, Math.min(rect.left + (rect.width - width) / 2, document.documentElement.clientWidth - width - 12));
  const top = Math.max(12, Math.min(rect.top + (rect.height - height) / 2, innerHeight - height - 12));
  const image = poster.querySelector('img');

  releaseSource();
  source = poster;
  trigger = opener;
  source.setAttribute('data-poster-quick-open', '');
  const opening = ++sequence;
  permission.value = loggedIn();
  feedback.value = '';
  issue.value = false;
  loading.value = false;
  card.value = {
    id, title: poster.dataset.posterTitle || 'Аниме',
    image: image?.naturalWidth ? image.currentSrc || image.src : '',
    blurred: image?.classList.contains('blur'),
    style: {
      left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
      '--turn-start-x': `${rect.left + rect.width / 2 - left - width / 2}px`,
      '--turn-start-y': `${rect.top + rect.height / 2 - top - height / 2}px`,
      '--turn-start-width': rect.width / width, '--turn-start-height': rect.height / height,
    },
  };
  shown.value = true;
  if (permission.value) prepareRate();
  nextTick(() => { if (opening === sequence) closeButton.value?.focus({ preventScroll: true }); });
  return true;
}

async function change(key, value) {
  if (!permission.value || disabled.value) return;
  const opening = sequence;
  const selected = card.value;
  saving.value = true;
  feedback.value = '';
  try {
    const anime = rate.value?.anime || cached(selected.id) || await getAnime(selected.id);
    await saveRate(anime, { [key]: key === 'score' ? Number(value) : value });
    refreshPosterRate(selected.id);
    if (opening === sequence) {
      feedback.value = key === 'score' ? 'Оценка сохранена.' : 'Статус сохранён.';
      await nextTick();
      if (opening === sequence && !source?.isConnected) close();
    }
  } catch {
    if (opening === sequence) {
      feedback.value = 'Не удалось сохранить.';
    } else toast('Не удалось сохранить изменение в Shikimori');
  } finally {
    saving.value = false;
  }
}

function onContextMenu(event) {
  if (event.defaultPrevented || event.shiftKey) return;
  const poster = event.target.closest?.('[data-poster-id]');
  if (poster && open(poster, poster.closest('a') || poster)) event.preventDefault();
}

function onKeydown(event) {
  if (event.key === 'Escape' && shown.value && !event.defaultPrevented) {
    event.preventDefault();
    close(true);
  }
  if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
  const poster = event.target.closest?.('[data-poster-id]') ||
    event.target.closest?.('a.card')?.querySelector('[data-poster-id]');
  if (poster && open(poster, event.target)) event.preventDefault();
}

function onOutside(event) {
  if (shown.value && !panel.value?.contains(event.target) && !popoverIn(panel.value)?.contains(event.target)) close();
}
function onScroll(event) {
  onOutside(event);
}
const onLayoutChange = () => close();

onMounted(() => {
  document.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('pointerdown', onOutside, true);
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', onLayoutChange);
  window.addEventListener('hashchange', onLayoutChange);
});
onBeforeUnmount(() => {
  sequence++;
  releaseSource();
  document.removeEventListener('contextmenu', onContextMenu);
  document.removeEventListener('keydown', onKeydown);
  document.removeEventListener('pointerdown', onOutside, true);
  window.removeEventListener('scroll', onScroll, true);
  window.removeEventListener('resize', onLayoutChange);
  window.removeEventListener('hashchange', onLayoutChange);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="poster-turn" @after-leave="!shown && releaseSource()">
      <section v-if="shown && card" ref="panel" class="poster-quick" :class="{ 'quick-motion': fullMotion() }"
        :aria-label="`Быстрые действия: ${card.title}`" :style="card.style" @contextmenu.prevent>
        <div class="quick-flip">
          <div class="quick-front" aria-hidden="true">
            <img v-if="card.image" :src="card.image" :class="{ 'is-blurred': card.blurred }" alt="">
          </div>
          <div class="quick-back">
            <header class="quick-head">
              <h2 :title="card.title">{{ card.title }}</h2>
              <button ref="close-button" type="button" class="quick-close icon-btn" aria-label="Повернуть обложку обратно" @click="close(true)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="m7 7 10 10M17 7 7 17" stroke-linecap="round" />
                </svg>
              </button>
            </header>
            <div v-if="permission" class="quick-fields">
              <div class="quick-field">
                <span>{{ rate ? 'Статус списка' : 'Добавить в список' }}</span>
                <FilterSelect :items="LIST_STATUS" :model-value="rate?.status || ''" empty-label="Выбрать статус"
                  label="Статус списка" :disabled="disabled" fit-viewport @update:model-value="change('status', $event)" />
              </div>
              <div class="quick-field">
                <span>Оценить</span>
                <FilterSelect :items="scoreOptions" :model-value="String(rate?.score || 0)" empty-label="Без оценки"
                  label="Оценка" default-value="0" :disabled="disabled" fit-viewport @update:model-value="change('score', $event)" />
              </div>
              <button v-if="issue" type="button" class="btn ghost small" @click="prepareRate">Повторить</button>
              <p class="quick-status" role="status">{{ loading ? 'Загрузка списка…' : saving ? 'Сохраняем…' : feedback || (!rate ? 'Оценка добавит тайтл в «Запланировано».' : '') }}</p>
            </div>
            <div v-else class="quick-guest">
              <p>Подключите Shikimori, чтобы менять список и оценку.</p>
              <a class="btn ghost small" href="/auth/shikimori/login">Войти</a>
            </div>
          </div>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped>
.poster-quick { position: fixed; z-index: 55; perspective: 850px; }
.quick-flip { position: relative; width: 100%; height: 100%; transform: rotateY(180deg); transform-style: preserve-3d; }
.quick-front, .quick-back {
  position: absolute;
  inset: 0;
  border-radius: var(--r-md);
  backface-visibility: hidden;
  overflow: hidden;
}
.quick-front { background: var(--night-2) url('../public/brand/cover-placeholder.png') center/cover no-repeat; }
.quick-front img { display: block; width: 100%; height: 100%; object-fit: cover; }
.quick-front .is-blurred { filter: blur(14px) saturate(1.2) brightness(.65); transform: scale(1.25); }
.quick-back {
  display: flex;
  flex-direction: column;
  gap: 8px;
  transform: rotateY(180deg);
  padding: 10px;
  background: linear-gradient(180deg, var(--night) 4%, color-mix(in srgb, var(--night) 68%, transparent) 66%, var(--night)),
    url('../public/brand/cover-placeholder.png') center/cover no-repeat;
  border: 1px solid var(--line);
  color: var(--text);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.quick-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px; }
.quick-head h2 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .875rem; font-weight: 700; }
.quick-close { width: 32px; height: 32px; }
.quick-close svg { width: 17px; height: 17px; }
.quick-fields { display: grid; gap: 7px; }
.quick-field { display: grid; gap: 3px; min-width: 0; font-size: .75rem; font-weight: 650; }
.quick-field .dd {
  width: 100%;
  height: 34px;
  padding-inline: 9px;
  justify-content: space-between;
  font-size: .8125rem;
}
.quick-status, .quick-guest p { margin: 0; min-height: 1em; font-size: .75rem; line-height: 1.25; }
.quick-guest .btn { margin-top: 9px; }
@media (prefers-reduced-motion: no-preference) {
  .poster-turn-enter-active.quick-motion, .poster-turn-leave-active.quick-motion { transition: transform .3s var(--motion-ease); }
  .poster-turn-enter-active.quick-motion .quick-flip, .poster-turn-leave-active.quick-motion .quick-flip {
    transition: transform .3s cubic-bezier(.3,.05,.2,1);
  }
  .poster-turn-enter-from.quick-motion, .poster-turn-leave-to.quick-motion {
    transform: translate(var(--turn-start-x), var(--turn-start-y)) scale(var(--turn-start-width), var(--turn-start-height));
  }
  .poster-turn-enter-from.quick-motion .quick-flip, .poster-turn-leave-to.quick-motion .quick-flip { transform: none; }
}
:global([data-poster-quick-open]) { opacity: 0 !important; }
</style>
