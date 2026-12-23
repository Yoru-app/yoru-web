<script setup>
import { computed, ref } from 'vue';
import FilterSelect from './FilterSelect.vue';
import { themes } from './theme.js';
import { WIDTHS, WIDTH_MIN, WIDTH_MAX, BACKGROUND_PATTERNS } from '../public/js/menu.js';
import { FITS, ALIGNS } from '../public/js/fitart.js';
import { HOME_ROWS, ROW_MODES } from '../public/js/home-options.js';

const props = defineProps({ initial: Object, save: Function });
const draft = ref(structuredClone(props.initial));
const saving = ref(false);
const changed = computed(() => JSON.stringify(draft.value) !== JSON.stringify(props.initial));
const widths = [...WIDTHS, ['custom', 'Своя ширина']];
const customWidth = ref(!WIDTHS.some(([id]) => id === draft.value.contentWidth));
const width = computed({
  get: () => customWidth.value ? 'custom' : draft.value.contentWidth,
  set: value => {
    customWidth.value = value === 'custom';
    draft.value.contentWidth = customWidth.value ? '1440' : value;
  },
});
const controls = [
  ['colorScheme', 'Режим', [['dark', 'Тёмный'], ['light', 'Светлый']]],
  ['menu', 'Меню на компьютере', [['h', 'Остров'], ['full', 'Полное']]],
  ['animationMode', 'Анимации', [['full', 'Полные'], ['simple', 'Упрощённые']]],
  ['hoverMode', 'Наведение на постер', [['cards', 'Библиотека'], ['classic', 'Классическое']]],
];
const switches = [
  ['metadataIcons', 'Иконки в списках и у типа тайтла'],
  ['navLabels', 'Подписи в мобильном меню'],
  ['titleLogo', 'Логотип на странице тайтла'],
  ['patternBackground', 'Фоновый узор'],
];
const duplicate = key => draft.value.home.heroOn && draft.value.home.hero === key;
function reset() {
  draft.value = structuredClone(props.initial);
  customWidth.value = !WIDTHS.some(([id]) => id === draft.value.contentWidth);
}
async function submit() {
  saving.value = true;
  try { await props.save(draft.value); }
  finally { saving.value = false; }
}
</script>

<template>
  <form class="adm-appearance" :data-dirty="changed" @submit.prevent="submit">
    <p class="set-lead">Эти настройки получат новые пользователи. Каждый сможет изменить их у себя.</p>
    <fieldset :disabled="saving">
      <legend>Тема</legend>
      <div class="adm-pair">
        <button v-for="[id, title] in themes" :key="id" class="theme-preview adm-sample" type="button"
          :data-theme="id" :data-color-scheme="draft.colorScheme" :aria-pressed="draft.theme === id" @click="draft.theme = id">
          <span><i></i><i></i><i></i></span>{{ title }}
          <svg v-if="draft.theme === id" class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#check"/></svg>
        </button>
      </div>
      <div class="adm-pair">
        <label v-for="[key, label, options] in controls" :key="key">{{ label }}
          <FilterSelect v-model="draft[key]" :items="options" :label="label" />
        </label>
        <label>Ширина содержимого
          <FilterSelect v-model="width" :items="widths" label="Ширина содержимого" />
        </label>
        <label v-if="width === 'custom'">Ширина в пикселях
          <input class="input" type="number" :min="WIDTH_MIN" :max="WIDTH_MAX" required :value="draft.contentWidth"
            @input="draft.contentWidth = $event.target.value">
        </label>
      </div>
      <div class="adm-pair">
        <label v-for="[key, label] in switches" :key="key" class="adm-check">
          <input v-model="draft[key]" type="checkbox">{{ label }}
        </label>
      </div>
    </fieldset>
    <fieldset v-if="draft.patternBackground" :disabled="saving">
      <legend>Узор фона</legend>
      <div class="adm-patterns">
        <button v-for="[id, label] in BACKGROUND_PATTERNS" :key="id" type="button"
          :aria-pressed="draft.backgroundPattern === id" @click="draft.backgroundPattern = id">
          <span class="pattern-preview" :data-pattern="id"></span>{{ label }}
        </button>
      </div>
      <label v-if="draft.contentWidth !== 'full'" class="adm-check"><input v-model="draft.patternOutsideContent" type="checkbox">Узор только по краям страницы</label>
    </fieldset>
    <fieldset :disabled="saving">
      <legend>Главная</legend>
      <div class="adm-pair">
        <label class="adm-check"><input v-model="draft.home.heroOn" type="checkbox">Большой баннер наверху</label>
        <label class="adm-check"><input v-model="draft.home.titlesOnPoster" type="checkbox">Названия на постерах главной</label>
        <label class="adm-check"><input v-model="draft.home.metaOnHover" type="checkbox">Детали на постере при наведении</label>
        <label v-if="draft.home.heroOn">Что показывать в баннере
          <FilterSelect v-model="draft.home.hero" :items="HOME_ROWS" label="Источник баннера" />
        </label>
        <label v-if="draft.home.heroOn">Переключатель слайдов
          <FilterSelect v-model="draft.heroPicker" :items="[['dots', 'Индикаторы'], ['banners', 'Баннеры']]" label="Переключатель слайдов" />
        </label>
        <label>Отображение рядов<FilterSelect v-model="draft.rowsMode" :items="ROW_MODES" label="Отображение рядов" /></label>
        <label>Баннеры на компьютере<FilterSelect v-model="draft.bannerFit" :items="FITS" label="Баннеры на компьютере" /></label>
        <label v-if="draft.bannerFit === 'blur'">Положение картинки<FilterSelect v-model="draft.bannerAlign" :items="ALIGNS" label="Положение картинки" /></label>
        <label v-if="draft.home.heroOn" class="adm-check"><input v-model="draft.heroLogo" type="checkbox">Логотип в баннере</label>
      </div>
    </fieldset>
    <fieldset :disabled="saving">
      <legend>Видимые разделы</legend>
      <div class="adm-pair">
        <label v-for="[key, title] in HOME_ROWS" :key="key" class="adm-check">
          <input v-model="draft.home.rows[key]" type="checkbox" :disabled="duplicate(key)">
          {{ title }}{{ duplicate(key) ? ' · в баннере' : '' }}
        </label>
      </div>
    </fieldset>
    <div class="adm-save">
      <button type="submit" class="btn primary" :disabled="saving || !changed">Сохранить</button>
      <button v-if="changed" type="button" class="btn ghost" :disabled="saving" @click="reset">Отменить</button>
    </div>
  </form>
</template>

