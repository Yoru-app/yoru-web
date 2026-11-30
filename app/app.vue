<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <NuxtPage />
  <ClientOnly>
    <LegacyAdmin v-if="route.path.startsWith('/admin_panel')" />
    <LegacySite v-else />
  </ClientOnly>
</template>
