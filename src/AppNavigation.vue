<script setup>
import { vActiveIndicator } from './motion.js';
import BrandLogo from './BrandLogo.vue';
import NavItem from './NavItem.vue';
import PwaInstall from './PwaInstall.vue';
import ThemeToggle from './ThemeToggle.vue';

defineProps({ activePage: String, horizontal: Boolean, compact: Boolean, unread: Number, guest: Boolean });
const pages = ['home', 'catalog', 'schedule', 'library'];
</script>

<template>
  <nav v-active-indicator :id="horizontal ? 'hnav' : undefined" :class="horizontal ? 'hnav' : 'rail'" aria-label="Навигация">
    <BrandLogo v-if="!horizontal" />
    <NavItem v-for="name in pages" :key="name" :name="name" :active="activePage === name" :horizontal="horizontal" />
    <NavItem v-if="!compact" name="notifications" :active="activePage === 'notifications'" :horizontal="horizontal" :unread="unread" />
    <PwaInstall v-if="guest" />
    <span v-if="!horizontal" class="spacer"></span>
    <ThemeToggle v-if="!horizontal && !compact" />
    <NavItem v-if="!horizontal" name="settings" :active="activePage === 'settings'" />
  </nav>
</template>
