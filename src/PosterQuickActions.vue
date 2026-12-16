<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { LIST_STATUS, cached, getAnime, loadRates, loggedIn, saveRate } from '../public/js/shiki.js';
import { state, toast } from '../public/js/core.js';
import { fullMotion } from '../public/js/motion-prefs.js';
import { posterRate, refreshPosterRate } from './quick-anime-rate.js';

const panel = useTemplateRef('panel');
const card = shallowRef(null);
const shown = shallowRef(false);
const permission = shallowRef(false);
const loading = shallowRef(false);
const saving = shallowRef(false);
const feedback = shallowRef('');
const issue = shallowRef(false);
const rate = computed(() => card.value && posterRate(card.value.id));
const disabled = computed(() => loading.value || saving.value || issue.value);
const isYoruAccount = () => Boolean(state.me?.account?.login);
const linkHref = () => (isYoruAccount() ? '#settings' : '/login');
let source;
let trigger;
let sequence = 0;

function releaseSource() {
  source?.removeAttribute('data-poster-quick-open');
  source = null;
}

function close(restoreFocus = false) {
  if (!shown.value) return;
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
    if (opening === sequence) {
      loading.value = false;
      await nextTick();
      if (panel.value && document.activeElement === panel.value) {
        const first = panel.value.querySelector('[aria-pressed="true"]:enabled') || panel.value.querySelector('button:enabled');
        first?.focus({ preventScroll: true });
      }
    }
  }
}

function open(poster, opener) {
  if (!poster.matches(':is([data-page="home"], [data-page="catalog"]) .card > .poster, [data-page="home"] .hero-poster')) return false;
  const id = Number(poster.dataset.posterId);
  if (!Number.isSafeInteger(id) || id <= 0 || poster.closest('[inert]')) return false;
  if (shown.value && source === poster) { close(true); return true; }
  window.dispatchEvent(new Event('yoru:poster-quick'));
  const rect = poster.getBoundingClientRect();
  if (!rect.width || rect.height <= rect.width) return false;

  const width = Math.min(Math.max(rect.width, 252), document.documentElement.clientWidth - 24);
  const height = Math.min(Math.max(rect.height, width * 1.52), window.innerHeight - 24);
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
    image: image?.naturalWidth && image.hasAttribute('data-art-ready') ? image.currentSrc || image.src : '',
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
  nextTick(() => {
    if (opening !== sequence) return;
    const first = panel.value?.querySelector('.quick-choice[aria-pressed="true"]:enabled, a[href]')
      || panel.value?.querySelector('.quick-choice:enabled');
    (first || panel.value)?.focus({ preventScroll: true });
  });
  return true;
}

async function changeStatus(status) {
  if (!permission.value || disabled.value || rate.value?.status === status) return;
  const opening = sequence;
  const selected = card.value;
  saving.value = true;
  feedback.value = '';
  try {
    const anime = rate.value?.anime || cached(selected.id) || await getAnime(selected.id);
    await saveRate(anime, { status });
    refreshPosterRate(selected.id);
    if (opening === sequence) {
      feedback.value = 'Статус сохранён.';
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
  if (shown.value && !panel.value?.contains(event.target)) close();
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
      <section v-if="shown && card" ref="panel" tabindex="-1" class="poster-quick" :class="{ 'quick-motion': fullMotion() }"
        :aria-label="`Быстрые действия: ${card.title}`" :style="card.style" @contextmenu.prevent
        @pointerleave="$event.pointerType === 'mouse' && close()">
        <div class="quick-flip">
          <div :class="{ 'yoru-card': !card.image }" class="quick-front" aria-hidden="true">
            <img v-if="card.image" :src="card.image" :class="{ 'is-blurred': card.blurred }" alt="">
          </div>
          <div class="quick-back">
            <div v-if="permission" class="quick-fields">
              <div class="quick-choices" role="group" :aria-label="rate ? 'Статус списка' : 'Добавить в список'">
                <button v-for="[status, label] in LIST_STATUS" :key="status" type="button"
                  class="quick-choice" :class="`st-${status}`" :aria-pressed="rate?.status === status"
                  :disabled="disabled" @click="changeStatus(status)">
                  <svg class="st-icon" viewBox="0 0 24 24" aria-hidden="true"><use :href="`/list-status-icons.svg#${status}`" /></svg>
                  <span>{{ label }}</span>
                  <svg v-if="rate?.status === status" class="yl quick-check" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#check"/></svg>
                </button>
              </div>
              <button v-if="issue" type="button" class="btn ghost small" @click="prepareRate">Повторить</button>
              <p class="quick-status" role="status">{{ loading ? 'Загрузка списка…' : saving ? 'Сохраняем…' : feedback }}</p>
            </div>
            <div v-else class="quick-guest">
              <template v-if="isYoruAccount()">
                <p>Shikimori пока не подключён к аккаунту Yoru.</p>
                <a class="btn ghost small" :href="linkHref()">Подключить в настройках</a>
              </template>
              <template v-else>
                <p>Войдите в Yoru, чтобы менять свой список.</p>
                <a class="btn ghost small" :href="linkHref()">Войти</a>
              </template>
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
.quick-front:not(.yoru-card) { background: var(--night-2); }
.quick-front img { display: block; width: 100%; height: 100%; object-fit: cover; }
.quick-front .is-blurred { filter: blur(14px) saturate(1.2) brightness(.65); transform: scale(1.25); }
.quick-back {
  transform: rotateY(180deg);
  container-type: size;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  border: 2px solid #f0bf70;
  background: url('../public/brand/frame-portrait.svg') center / 100% 100% no-repeat,
    linear-gradient(130deg, #171310, #0c0b0c 46%, #120f0e);
  color: #fff7eb;
  --text: #fff7eb;
  --accent-text: #eabe77;
  --rose: #ff829c;
  --muted: #c3b6e6;
  --score-high: #8fd9a8;
  border-radius: 6% / 4%;
}
.quick-fields, .quick-guest {
  position: relative;
  width: 78%;
  height: 62%;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.quick-choices {
  display: grid;
  grid-template-rows: repeat(6, minmax(30px, 1fr));
  height: 100%;
  gap: 1cqh;
}
.quick-choice {
  display: grid;
  grid-template-columns: 8cqw minmax(0, 1fr) 6cqw;
  align-items: center;
  gap: 2.4cqw;
  padding: 0 3cqw;
  border-radius: 3.5cqw;
  text-align: start;
  font-size: clamp(12px, 5.65cqw, 18px);
  font-weight: 500;
  color: inherit;
  transition: background-color .16s, color .16s;
}
.quick-choice .st-icon { width: 8cqw; height: 8cqw; }
.quick-back .quick-choice.st-planned .st-icon { color: #a9b8ff; }
.quick-choice span { overflow-wrap: anywhere; }
.quick-choice[aria-pressed="true"] { background: #eabe7726; color: #ffda92; }
.quick-choice:is(:hover,:focus-visible):not(:disabled) { background: #ffdc992e; color: white; }
.quick-check { width: 6cqw; height: 6cqw; color: #ffcf77; --icon-ink: currentColor; }
.quick-status, .quick-guest p { margin: 0; font-size: .75rem; line-height: 1.25; text-align: center; }
.quick-status:empty { display: none; }
.quick-guest .btn { margin-top: 9px; white-space: normal; text-align: center; }
@media (forced-colors: active) {
  .quick-choice:focus-visible { outline: 2px solid Highlight; outline-offset: -2px; }
}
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
