<script setup>
import Button from 'primevue/button';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import CardSize from '../CardSize.vue';

defineProps({ orders: Array, search: String, canReset: Boolean });
const order = defineModel('order', { type: String });
const layout = defineModel('layout', { type: String });
defineEmits(['reset']);
const layouts = [['grid', 'Постеры'], ['list', 'Список']];
</script>

<template>
  <div class="studio-field" v-if="!search">
    <label for="studio-sort">Сортировка</label>
    <Select v-model="order" input-id="studio-sort" :options="orders" :option-label="option => option[1]"
      :option-value="option => option[0]" fluid />
  </div>
  <SelectButton v-model="layout" :options="layouts" :option-label="option => option[1]"
    :option-value="option => option[0]" :allow-empty="false" aria-label="Вид каталога" size="small" />
  <CardSize />
  <Button v-if="canReset" type="button" label="Сбросить фильтры" severity="secondary" outlined size="small" @click="$emit('reset')" />
</template>
