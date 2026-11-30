<script setup lang="ts">
const route = useRoute()
definePageMeta({ key: route => route.fullPath })
</script>
<template><PageMetadata :id="String(route.params.aid)" :episode="String(route.params.eid)" /></template>
