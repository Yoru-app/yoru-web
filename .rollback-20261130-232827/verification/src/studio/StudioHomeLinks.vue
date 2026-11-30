<script setup>
import Button from 'primevue/button';
const links = [
  ['#catalog', 'Каталог', 'Подобрать тайтл'],
  ['#schedule', 'Расписание', 'Когда выйдет серия'],
  ['#library/history', 'История', 'Вернуться к просмотру'],
];
</script>

<template>
  <nav class="studio-home-links" aria-label="Быстрый доступ">
    <Button v-for="[href, title, hint] in links" :key="href" as="a" :href="href" severity="secondary" outlined>
      <span><b>{{ title }}</b><small>{{ hint }}</small></span>
      <span aria-hidden="true">↗</span>
    </Button>
  </nav>
</template>
