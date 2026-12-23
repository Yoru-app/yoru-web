<script setup>
defineProps({ name: String, active: Boolean, horizontal: Boolean, unread: Number, fullLabel: Boolean });

const links = {
  history: { href: '#library/history', label: 'История', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/list-status-icons.svg#history"/></svg>' },
  downloads: { href: '#downloads', label: 'Скачать Yoru', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#download"/></svg>' },
  home: { href: '#', label: 'Главная', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#home"/></svg>' },
  catalog: { href: '#catalog', label: 'Каталог', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#layout-grid"/></svg>' },
  schedule: { href: '#schedule', label: 'Расписание', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#calendar"/></svg>' },
  library: { href: '#library', label: 'Моё', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#bookmark"/></svg>' },
  notifications: { href: '#notifications', label: 'Уведомления', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#bell"/></svg>' },
  settings: { href: '#settings', label: 'Настройки', icon: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#settings"/></svg>' },
};
</script>

<template>
  <component :is="name === 'notifications' ? 'button' : 'a'" :type="name === 'notifications' ? 'button' : undefined" class="nav-a" :class="{ 'nav-bell': name === 'notifications' }" :href="name === 'notifications' ? undefined : links[name].href"
    :data-nav="name" :aria-current="active ? 'page' : undefined"
    :aria-label="links[name].label"
    :title="links[name].label">
    <span class="nav-icon" aria-hidden="true" v-html="links[name].icon"></span>
    <span v-if="name !== 'downloads' && name !== 'notifications' && (name !== 'settings' || fullLabel)" class="nav-l">{{ links[name].label }}</span>
    <b v-if="name === 'notifications'" class="dot" id="bellCount" :hidden="!unread">{{ unread > 99 ? '99+' : unread }}</b>
  </component>
</template>

<style scoped>
.nav-icon { display: contents; }
</style>
