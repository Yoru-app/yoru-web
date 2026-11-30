<script setup>
import NavItem from '../NavItem.vue';
defineProps({ activePage: String, unread: Number });
defineEmits(['navigate']);

const sections = ['home', 'catalog', 'schedule', 'library', 'favorites', 'notifications'];
</script>

<template>
  <nav class="studio-nav" aria-label="Разделы" @click="$emit('navigate')">
    <NavItem v-for="name in sections" :key="name" :name="name"
      :active="activePage === name" :unread="unread" />
    <NavItem name="settings" :active="activePage === 'settings'" full-label />
  </nav>
</template>
