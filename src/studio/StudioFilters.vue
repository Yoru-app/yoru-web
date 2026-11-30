<script setup>
import MultiSelect from 'primevue/multiselect';
defineProps({ fields: { type: Array, required: true }, filters: { type: Object, required: true }, prefix: String });
defineEmits(['change']);
</script>

<template>
  <div class="studio-filter-fields">
    <div v-for="{ key, label, options } in fields" :key="key" class="studio-field">
      <label :for="prefix + '-' + key">{{ label }}</label>
      <MultiSelect :input-id="prefix + '-' + key" :options="options" :model-value="filters[key]"
        :option-label="option => option[1]" :option-value="option => option[0]" placeholder="Все"
        :filter="key === 'genres' || key === 'season'" :max-selected-labels="1"
        selected-items-label="Выбрано: {0}" empty-message="Нет вариантов"
        empty-filter-message="Нет совпадений" fluid @update:model-value="$emit('change', { [key]: $event || [] })" />
    </div>
    <slot />
  </div>
</template>
