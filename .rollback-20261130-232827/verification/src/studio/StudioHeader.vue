<script setup>
import { ref, watch } from 'vue';
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import Drawer from 'primevue/drawer';
import InputText from 'primevue/inputtext';
import Toolbar from 'primevue/toolbar';
import StudioNavigation from './StudioNavigation.vue';
import { imgSrc, state } from '../../public/js/core.js';
import './studio.css';

const props = defineProps({ activePage: String, account: Object, unread: Number });
const query = defineModel({ type: String, required: true });
defineEmits(['search', 'input']);
const open = ref(false);
watch(() => props.activePage, () => { open.value = false; });
</script>

<template>
  <aside class="studio-sidebar">
    <a class="studio-brand" href="#" aria-label="Yoru — главная">
      <img src="/logo.svg" alt="" width="30" height="33">
      <span>Yoru <small>Студия</small></span>
    </a>
    <StudioNavigation :active-page="activePage" :unread="unread" />
  </aside>
  <Toolbar class="studio-toolbar">
    <template #start>
      <Button class="studio-open-nav" severity="secondary" text aria-label="Открыть разделы" @click="open = true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </Button>
      <form class="studio-search" role="search" @submit.prevent="$emit('search')">
        <label class="sr" for="q">Поиск аниме</label>
        <InputText id="q" v-model="query" autocomplete="off" type="search" placeholder="Поиск аниме"
          @update:model-value="$emit('input')" />
        <Button type="submit" severity="secondary" text aria-label="Искать">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        </Button>
      </form>
    </template>
    <template #end>
      <Button as="a" :href="account ? '#settings' : '/auth/shikimori/login'" severity="secondary" text
        :aria-label="account ? 'Аккаунт' : 'Войти через Shikimori'" class="studio-account">
        <Avatar v-if="account" :image="account.avatar ? imgSrc(account.avatar, state.shikiOrigin) : undefined"
          :label="!account.avatar ? (account.nickname?.[0] || 'Y').toUpperCase() : undefined" shape="circle" />
        <span v-else>Войти</span>
      </Button>
    </template>
  </Toolbar>
  <Drawer v-model:visible="open" class="studio-drawer" header="Yoru Студия">
    <StudioNavigation :active-page="activePage" :unread="unread" @navigate="open = false" />
  </Drawer>
</template>
