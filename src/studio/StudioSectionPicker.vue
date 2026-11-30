<script setup>
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
defineProps({ items: Array, label: String });
const selected = defineModel({ type: String, required: true });
</script>

<template>
  <div class="studio-section-picker">
    <SelectButton v-model="selected" class="studio-picker-wide" :options="items"
      option-label="name" option-value="id" :allow-empty="false" :aria-label="label" size="small">
      <template #option="{ option }">
        <span class="studio-option" :class="option.className">
          <svg v-if="option.icon" class="st-icon" viewBox="0 0 24 24" aria-hidden="true"><use :href="option.icon" /></svg>
          {{ option.name }} <small v-if="option.count">{{ option.count }}</small>
        </span>
      </template>
    </SelectButton>
    <Select v-model="selected" class="studio-picker-compact" :options="items" option-label="name"
      option-value="id" :aria-label="label" fluid />
  </div>
</template>
