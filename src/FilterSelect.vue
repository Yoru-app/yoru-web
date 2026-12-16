<script setup>
import { computed, onBeforeUnmount, useTemplateRef, watchPostEffect } from 'vue';
import { bindSelect, closePopover } from '../public/js/ui.js';

const props = defineProps({
  id: String, items: Array, modelValue: String, placeholder: { type: String, default: '' },
  defaultValue: { type: String, default: '' }, width: Number, cols: Number,
  disabled: Boolean, label: String, fitViewport: Boolean, emptyLabel: String,
});
const emit = defineEmits(['update:modelValue']);
const trigger = useTemplateRef('trigger');
const selected = computed(() => props.items.find(([value]) => value === props.modelValue)?.[1] ?? props.emptyLabel ?? props.placeholder);
watchPostEffect(() => {
  bindSelect(trigger.value, props.items, props.modelValue, (value) => emit('update:modelValue', value),
    { placeholder: props.placeholder, width: props.width, cols: props.cols, label: props.label, fitViewport: props.fitViewport });
});
onBeforeUnmount(() => {
  if (trigger.value?.getAttribute('aria-expanded') === 'true') closePopover();
});
</script>

<template>
  <button :id="id" ref="trigger" class="dd dd-sel" :class="{ 'is-set': modelValue && modelValue !== defaultValue }"
    type="button" :disabled="disabled" :aria-label="label ? `${label}: ${selected}` : undefined">
    <span>{{ selected }}</span>
    <svg class="yl dd-chev" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#chevron-down"/></svg>
  </button>
</template>
