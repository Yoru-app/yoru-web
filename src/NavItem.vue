<script setup>
defineProps({ name: String, active: Boolean, horizontal: Boolean, unread: Number, fullLabel: Boolean });

const links = {
  home: { href: '#', label: 'Главная', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#home"/></svg>' },
  catalog: { href: '#catalog', label: 'Каталог', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#layout-grid"/></svg>' },
  schedule: { href: '#schedule', label: 'Расписание', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#calendar"/></svg>' },
  library: { href: '#library', label: 'Моё', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#bookmark"/></svg>' },
  notifications: { href: '#notifications', label: 'Уведомления', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#bell"/></svg>' },
  settings: { href: '#settings', label: 'Настройки', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#settings"/></svg>' },
};
</script>

<template>
  <a class="nav-a" :class="{ 'nav-bell': name === 'notifications' }" :href="links[name].href"
    :data-nav="name" :aria-current="active ? 'page' : undefined"
    :aria-label="links[name].label"
    :title="horizontal || name === 'settings' ? links[name].label : undefined">
    <span class="nav-icon" aria-hidden="true" v-html="links[name].icon"></span>
    <span v-if="name !== 'settings' || fullLabel" class="nav-l">{{ links[name].label }}</span>
    <b v-if="name === 'notifications'" class="dot" id="bellCount" :hidden="!unread">{{ unread > 99 ? '99+' : unread }}</b>
  </a>
</template>

<style scoped>
.nav-icon { display: contents; }
</style>
