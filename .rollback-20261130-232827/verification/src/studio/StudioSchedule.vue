<script setup>
import Accordion from 'primevue/accordion';
import AccordionPanel from 'primevue/accordionpanel';
import AccordionHeader from 'primevue/accordionheader';
import AccordionContent from 'primevue/accordioncontent';
import Badge from 'primevue/badge';
import AnimeCard from '../AnimeCard.vue';

defineProps({ days: Array, dayName: Function, episodeLabel: Function });
</script>

<template>
  <Accordion :key="days[0]?.[0]" :value="[String(days[0]?.[0])]" multiple class="studio-schedule">
    <AccordionPanel v-for="[date, items] in days" :key="date" :value="String(date)">
      <AccordionHeader>
        <span>{{ dayName(date) }}</span>
        <Badge :value="items.length" severity="secondary" />
      </AccordionHeader>
      <AccordionContent>
        <div class="studio-schedule-items">
          <AnimeCard v-for="item in items" :key="item.anime.id" :anime="item.anime" :meta="episodeLabel(item)" />
        </div>
      </AccordionContent>
    </AccordionPanel>
  </Accordion>
</template>
