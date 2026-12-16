<script setup>
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { bindMultiSelect, closePopover, filterIcon } from '../public/js/ui.js';

const props = defineProps({
  icons: String,
  items: { type: Array, required: true },
  modelValue: { type: Array, required: true },
  label: { type: String, required: true },
  placeholder: { type: String, required: true },
  width: { type: Number, default: 220 },
  cols: { type: Number, default: 1 },
});
const emit = defineEmits(['update:modelValue']);
const trigger = useTemplateRef('trigger');
const summary = computed(() => {
  if (!props.modelValue.length) return props.placeholder;
  if (props.modelValue.length === 1) return props.items.find(([value]) => value === props.modelValue[0])?.[1] || props.label;
  return `${props.label} · ${props.modelValue.length}`;
});

onMounted(() => bindMultiSelect(trigger.value, () => ({
  ...props,
  values: props.modelValue,
  onChange: (values) => emit('update:modelValue', values),
})));
onBeforeUnmount(() => {
  if (trigger.value?.getAttribute('aria-expanded') === 'true') closePopover();
});
</script>

<template>
  <button ref="trigger" class="dd dd-sel" :class="{ 'is-set': modelValue.length }" type="button" :aria-label="`${label}: ${summary}`">
    <span v-if="icons && modelValue.length === 1" v-html="filterIcon(icons, modelValue[0])"></span>
    <span>{{ summary }}</span>
    <svg class="yl dd-chev" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#chevron-down"/></svg>
  </button>
</template>
