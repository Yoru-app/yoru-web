<script setup>
import { vContentMotion } from './motion.js';
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { prepareSettings, sectionHTML, bindSettings } from '../public/js/views/settings.js';
import { state } from '../public/js/core.js';
import { errorBlock } from '../public/js/core.js';
import ThemePicker from './ThemePicker.vue';
import YoruDashboard from './YoruDashboard.vue';
import YoruDevices from './YoruDevices.vue';
import PwaInstall from './PwaInstall.vue';

const ShikimoriDashboard = defineAsyncComponent(() => import('./ShikimoriDashboard.vue'));
const props = defineProps({ section: { type: String, required: true } });
const content = shallowRef(sectionHTML(props.section));
const error = shallowRef(null);
const busy = shallowRef(false);
const panel = ref(null);
const devices = ref(null);
const dashboard = ref(null);
const loggedIn = ref(false);
let sequence = 0;
let mounted = true;

async function refresh() {
  if (!mounted) return;
  const request = ++sequence;
  busy.value = true;
  error.value = null;
  try {
    await prepareSettings(props.section);
    if (!mounted || request !== sequence) return;
    const anime365Open = panel.value?.querySelector('#set365')?.open || false;
    if (props.section === 'account') loggedIn.value = !!state.me && !state.me.guest;
    content.value = sectionHTML(props.section);
    await nextTick();
    const anime365 = panel.value?.querySelector('#set365');
    if (anime365) anime365.open = anime365Open;
    devices.value?.restoreOpen();
    if (mounted && request === sequence) bindSettings(props.section, refresh);
  } catch (cause) {
    if (mounted && request === sequence) error.value = cause;
  } finally {
    if (mounted && request === sequence) busy.value = false;
  }
}

function retry(event) {
  if (event.target.closest('[data-retry-route]')) refresh();
}

function onDeviceRevoked() {
  dashboard.value?.reload();
}

onMounted(() => {
  bindSettings(props.section, refresh);
  refresh();
});
onBeforeUnmount(() => { mounted = false; sequence++; });
</script>

<template>
  <div v-content-motion ref="panel" class="settings settings-panel" :aria-busy="busy" @click="retry">
    <template v-if="section === 'account'">
      <ShikimoriDashboard />
      <YoruDashboard ref="dashboard" />
      <YoruDevices ref="devices" :logged-in="loggedIn" @revoked="onDeviceRevoked" />
    </template>
    <template v-if="section === 'appearance'">
      <ThemePicker />
      <PwaInstall variant="row" />
    </template>
    <div v-if="error" role="alert" v-html="errorBlock(error)"></div>
    <div id="setBody" class="settings-content" v-html="content"></div>
  </div>
</template>

<style scoped>
.settings-content { display: contents; }
</style>
