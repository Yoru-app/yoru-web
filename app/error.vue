<script setup lang="ts">
defineProps<{ error: { statusCode: number; message: string } }>()
</script>
<template><main><h1>{{ error.statusCode }}</h1><p>{{ error.message }}</p><a href="/">На главную</a></main></template>
