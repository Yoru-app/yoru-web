<script setup lang="ts">
const route = useRoute()
if (!/^\/(?:search|library|settings|notifications|history|favorites|schedule|row-\w+|cont-\d+-\d+|admin_panel)(?:\/\w+)?$/.test(route.path)) {
  throw createError({ statusCode: 404, statusMessage: 'Страница не найдена' })
}
</script>
<template><span /></template>
