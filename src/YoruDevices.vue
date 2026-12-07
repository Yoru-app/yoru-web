<script setup>
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { toast } from '../public/js/core.js';

defineProps({
  loggedIn: { type: Boolean, default: true },
});
const emit = defineEmits(['revoked']);

const root = shallowRef(null);
const devices = shallowRef(null);
const loading = shallowRef(true);
const failed = shallowRef(false);
const empty = shallowRef(false);
const revoking = shallowRef('');
const confirming = shallowRef('');
const status = shallowRef('');
const countLabel = computed(() => devices.value
  ? devices.value.length ? `${devices.value.length} привязано` : 'Ни одного подключения'
  : loading.value ? 'Загружаем…' : 'Подключение телевизора');
let request;

function formatDate(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));
}

function formatSeen(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  const diff = Date.now() - value;
  if (diff < 5 * 60e3) return 'только что';
  if (diff < 60 * 60e3) return `${Math.max(1, Math.floor(diff / 60e3))} мин назад`;
  if (diff < 24 * 60 * 60e3) return `${Math.floor(diff / (60 * 60e3))} ч назад`;
  if (diff < 7 * 24 * 60 * 60e3) return `${Math.floor(diff / (24 * 60 * 60e3))} дн. назад`;
  return formatDate(value);
}

function describe(device) {
  const parts = [];
  const linked = formatDate(device.linkedAt);
  parts.push(linked ? `Привязано ${linked}` : 'Дата привязки неизвестна');
  if (device.current) parts.push('последнее подключение сейчас');
  else {
    const seen = formatSeen(device.lastSeenAt);
    if (seen) parts.push(`активность ${seen}`);
  }
  return parts.join(', ');
}

// Не-секретная подпись клиента и устройства: «Firefox · Windows · компьютер».
// Старые серверы могут не отдавать поля — тогда честно опускаем их.
function describeClient(device) {
  const client = typeof device.client === 'string' ? device.client.trim() : '';
  const kind = typeof device.device === 'string' ? device.device.trim() : '';
  if (client === device.name) return kind;
  return [client, kind].filter(Boolean).join(' · ');
}

function validDevice(device) {
  return device && typeof device.id === 'string' && device.id.length > 0
    && typeof device.name === 'string' && typeof device.current === 'boolean';
}

async function load() {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  loading.value = true;
  failed.value = false;
  empty.value = false;
  try {
    const response = await fetch('/me/devices', { signal: controller.signal, cache: 'no-store' });
    if (controller.signal.aborted) return;
    if (response.status === 404) { empty.value = true; return; }
    if (!response.ok) throw new Error();
    const data = await response.json();
    const list = Array.isArray(data?.devices) ? data.devices.filter(validDevice) : null;
    if (!list) throw new Error();
    if (!controller.signal.aborted) devices.value = list;
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  } finally {
    if (!controller.signal.aborted) loading.value = false;
  }
}

async function revoke(device) {
  if (revoking.value) return;
  if (confirming.value !== device.id) {
    confirming.value = device.id;
    status.value = `Нажмите ещё раз, чтобы отвязать «${device.name}».`;
    return;
  }
  confirming.value = '';
  revoking.value = device.id;
  status.value = `Отвязываем «${device.name}»…`;
  try {
    const response = await fetch('/me/devices/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Yoru': '1', Accept: 'application/json' },
      body: JSON.stringify({ id: device.id }),
    });
    if (response.status === 404) {
      devices.value = (devices.value || []).filter((item) => item.id !== device.id);
      status.value = 'Устройство уже не было привязано к аккаунту — список обновлён.';
      emit('revoked');
    } else if (!response.ok) {
      throw new Error();
    } else if (device.current) {
      // Отвязана текущая сессия браузера: сервер уже погасил cookie, уводим
      // из авторизованной области через штатный путь входа.
      devices.value = (devices.value || []).filter((item) => item.id !== device.id);
      status.value = 'Текущая сессия завершена. Перенаправляем на вход…';
      emit('revoked');
      window.location.assign('/login');
      return;
    } else {
      devices.value = (devices.value || []).filter((item) => item.id !== device.id);
      status.value = `«${device.name}» отвязано. Сессия устройства завершена.`;
      toast(`«${device.name}» отвязано`);
      emit('revoked');
    }
  } catch {
    status.value = `Не удалось отвязать «${device.name}». Устройство осталось в списке — попробуйте ещё раз.`;
  } finally {
    revoking.value = '';
  }
}

function onToggle() {
  if (!root.value) return;
  const panel = root.value.closest('.settings-panel');
  if (panel) panel.dataset.devicesOpen = root.value.open ? '1' : '0';
  if (!root.value.open && !revoking.value) {
    confirming.value = '';
    status.value = '';
  }
}

onMounted(load);
onBeforeUnmount(() => request?.abort());

defineExpose({
  restoreOpen() {
    const panel = root.value?.closest('.settings-panel');
    if (!panel) return;
    const saved = panel.dataset.devicesOpen;
    if (root.value) root.value.open = saved === '1';
  },
});
</script>

<template>
  <details ref="root" class="set-card yoru-devices" id="myDevices" @toggle="onToggle">
    <summary>
      <span>
        <b>Мои устройства</b>
        <small>{{ countLabel }}</small>
      </span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <div class="yoru-devices-body">
      <p class="set-lead">Подключите телевизор к аккаунту Yoru: введите код с экрана ТВ, сверьте устройство и подтвердите вход.</p>

      <h3>Привязанные устройства</h3>
      <p v-if="loading" class="status" role="status">Загружаем список устройств…</p>
      <div v-else-if="failed" class="yoru-devices-feedback" role="status">
        <p>Не удалось загрузить устройства.</p>
        <button class="btn ghost small" type="button" @click="load">Повторить</button>
      </div>
      <p v-else-if="!devices || !devices.length" class="status" role="status">
        {{ empty ? 'Список устройств недоступен на этой версии сервера.' : 'Пока ни одно устройство не привязано. Телевизор появится здесь после подтверждения входа.' }}
      </p>
      <ul v-else class="yoru-device-list">
        <li v-for="device in devices" :key="device.id" class="yoru-device">
          <span class="yoru-device-main">
            <b>{{ device.name }}</b>
            <span v-if="device.current" class="yoru-device-tag">сейчас</span>
            <span v-if="describeClient(device)" class="yoru-device-client">{{ describeClient(device) }}</span>
            <small>{{ describe(device) }}</small>
          </span>
          <button
            class="btn ghost small yoru-device-revoke"
            type="button"
            :data-testid="`revoke-${device.id.slice(0, 4)}`"
            :disabled="revoking === device.id"
            :aria-label="confirming === device.id ? `Подтвердить отвязку устройства «${device.name}»` : `Отвязать устройство «${device.name}»`"
            :aria-pressed="confirming === device.id"
            @click="revoke(device)"
          >{{ revoking === device.id ? 'Отвязываем…' : confirming === device.id ? 'Отвязать?' : 'Отвязать' }}</button>
        </li>
      </ul>
      <p v-if="status" class="status" role="status" aria-live="polite">{{ status }}</p>

      <h3>Код с экрана телевизора</h3>
      <form class="app-form device-code-form" id="tvCodeForm" novalidate>
        <label class="field"><span>Код</span>
          <input class="input code-input" id="tvCodeInput" name="code" type="text" autocomplete="off" spellcheck="false" autocapitalize="characters" maxlength="12" placeholder="НАПРИМЕР, ABCD2345" aria-describedby="tvCodeHelp" :disabled="!loggedIn" :required="loggedIn">
          <small id="tvCodeHelp">Код состоит из букв и цифр и действует, пока телевизор показывает экран подключения.</small>
        </label>
        <p class="status" id="tvCodeStatus" role="status"></p>
        <div class="set-actions"><button class="btn primary small" type="submit" :disabled="!loggedIn">Сверить устройство</button></div>
      </form>
      <p v-if="!loggedIn" class="status err" role="note">Для подключения телевизора <a href="/login">войдите через Shikimori</a>.</p>

      <h3>Вход по QR-коду</h3>
      <p class="set-note">Если на экране телевизора есть QR-код, отсканируйте его камерой телефона — откроется та же сверка этого телевизора. Без QR введите код с экрана ТВ в поле выше.</p>
    </div>
  </details>
</template>

<style scoped>
.yoru-devices { scroll-margin-top: 16px; }
.yoru-devices > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  list-style: none;
  margin: calc(var(--settings-inset, 24px) * -1);
  padding: var(--settings-inset, 24px);
  border-radius: var(--settings-radius, 16px);
}
.yoru-devices > summary::-webkit-details-marker { display: none; }
.yoru-devices > summary:focus-visible { outline: 2px solid var(--lantern); outline-offset: -2px; }
.yoru-devices > summary b { display: block; font: 700 1.125rem/1.3 var(--body); }
.yoru-devices > summary small { display: block; margin-top: 3px; color: var(--muted); font-size: .8125rem; }
.yoru-devices > summary svg { width: 22px; height: 22px; flex: none; color: var(--muted); transition: transform .2s ease; }
.yoru-devices[open] > summary svg { transform: rotate(180deg); }
.yoru-devices-body { margin-top: 18px; }
.yoru-devices-body .set-lead { margin-top: 0; }
.yoru-device-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.yoru-device {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  background: var(--night-3);
  border: 1px solid var(--line);
  border-radius: 12px;
}
.yoru-device-main { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; min-width: 0; }
.yoru-device-main b { font-weight: 650; overflow-wrap: anywhere; }
.yoru-device-client { flex-basis: 100%; color: var(--text-2, var(--muted)); font-size: .8125rem; line-height: 1.4; overflow-wrap: anywhere; }
.yoru-device-main small { flex-basis: 100%; color: var(--muted); font-size: .8125rem; line-height: 1.4; overflow-wrap: anywhere; }
.yoru-device-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lantern) 18%, transparent);
  color: var(--lantern);
  font-size: .6875rem;
  font-weight: 650;
  letter-spacing: .01em;
}
.yoru-device .btn { flex: none; white-space: nowrap; }
.yoru-devices-feedback { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.yoru-devices-feedback p { margin: 0; color: var(--muted); font-size: .875rem; }
.yoru-devices-body h3 { margin: 22px 0 8px; font-size: .9375rem; }
@media (max-width: 520px) {
  .yoru-device { flex-wrap: wrap; align-items: flex-start; }
  .yoru-device .btn { margin-left: auto; }
}
</style>
