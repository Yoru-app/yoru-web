<script setup>
import { onMounted } from 'vue';
import { loggedIn } from '../public/js/shiki.js';
import ShikimoriDashboard from './ShikimoriDashboard.vue';
import YoruDashboard from './YoruDashboard.vue';
import ProfileCollection from './ProfileCollection.vue';

onMounted(() => {
  document.title = 'Профиль · Yoru';
  window.scrollTo({ top: 0, behavior: 'instant' });
});
</script>

<template>
  <main id="view" data-page="profile" tabindex="-1">
    <div class="profile-page">
      <header><h1 class="page-title">Профиль</h1>
        <a class="btn ghost small" href="#settings/account">Настройки аккаунта</a>
      </header>
      <ShikimoriDashboard detailed />
      <template v-if="loggedIn()">
        <YoruDashboard />
        <ProfileCollection />
      </template>
    </div>
  </main>
</template>

<style scoped>
.profile-page { width:min(100%,1120px); margin:24px auto; display:grid; grid-template-columns:minmax(0,1fr); gap:22px; }
header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
</style>
