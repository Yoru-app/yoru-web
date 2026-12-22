<script setup>
import { vActiveIndicator } from './motion.js';
import { imgSrc, state } from '../public/js/core.js';
import BrandLogo from './BrandLogo.vue';
import NavItem from './NavItem.vue';
import PwaInstall from './PwaInstall.vue';
import ThemeToggle from './ThemeToggle.vue';

defineProps({ account: Object, activePage: String, horizontal: Boolean, compact: Boolean, unread: Number, guest: Boolean, downloads: Boolean });
const pages = ['home', 'catalog', 'schedule', 'library'];
</script>

<template>
  <nav v-active-indicator :id="horizontal ? 'hnav' : undefined" :class="horizontal ? 'hnav' : 'rail'" aria-label="Навигация">
    <BrandLogo v-if="!horizontal" />
    <NavItem v-for="name in pages" :key="name" :name="name" :active="activePage === name" :horizontal="horizontal" />
    <NavItem v-if="!guest" name="history" :active="activePage === 'history'" :horizontal="horizontal" />
    <NavItem v-if="!compact" name="notifications" :active="activePage === 'notifications'" :horizontal="horizontal" :unread="unread" />
    <NavItem v-if="downloads" name="downloads" :active="activePage === 'downloads'" :horizontal="horizontal" />
    <PwaInstall v-if="guest" />
    <span v-if="!horizontal" class="spacer"></span>
    <ThemeToggle v-if="!horizontal && !compact" />
    <a v-if="compact" class="nav-a mobile-profile" data-nav="profile" :href="account ? '#profile' : '/login'"
      :aria-current="['profile','settings'].includes(activePage) ? 'page' : undefined" :aria-label="account ? 'Профиль' : 'Войти'">
      <img v-if="account?.avatar" :src="imgSrc(account.avatar, state.shikiOrigin)" alt="">
      <svg v-else class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#user-round"/></svg>
      <span class="nav-l">{{ account ? 'Профиль' : 'Войти' }}</span>
    </a>
    <NavItem v-else-if="!horizontal" name="settings" :active="activePage === 'settings'" />
  </nav>
</template>
