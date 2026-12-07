// Per-view install action. The deferred beforeinstallprompt event is captured
// once during bootstrap (see pwa.js) and shared via installPrompt, so a surface
// mounted after the browser fired it (e.g. Settings) still offers the native
// prompt. Sheet/visibility state stays local to each view.
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { installPrompt, installed } from './pwa.js';

export function useInstall() {
  const sheet = ref(false);
  const platform = ref('desktop');
  const standaloneMode = ref(false);

  function detectPlatform() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }
  // Встроенный браузер приложения (Telegram/VK/Instagram/Facebook и пр.) не даёт
  // ни установки, ни «На экран Домой», ни «Открыть как веб-приложение» — нужно
  // сначала открыть ссылку в настоящем Safari/Chrome. Не обещаем системный диалог.
  function detectEmbedded() {
    const ua = navigator.userAgent || '';
    if (/FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)|\bwv\b|YaBrowser|VKClient|OdklApp|OKApp|Snapchat|Pinterest|Twitter/i.test(ua)) return true;
    // Chrome Custom Tabs и Android-вебвью: есть "; wv" или отсутствует обычный браузерный маркер.
    if (/Android/i.test(ua) && !/Chrome\/\d+/.test(ua) && /Version\//.test(ua)) return true;
    // iOS-вебвью: Safari-движок есть, но обычный Safari-marker отсутствует.
    if (/iPhone|iPad|iPod/i.test(ua) && !/Safari/i.test(ua)) return true;
    if (/Telegram|TelegramBot/i.test(ua)) return true;
    return false;
  }
  const embedded = detectEmbedded();
  // В iOS-вебвью «Поделиться» есть, но «На экран Домой» обычно недоступно.
  const displayMode = () => !!(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
  function refresh() {
    platform.value = detectPlatform();
    standaloneMode.value = displayMode();
  }
  // Hidden once installed in this tab (appinstalled) or running standalone.
  const visible = computed(() => !installed.value && !standaloneMode.value);

  async function install() {
    const event = installPrompt.value;
    if (!event) {
      sheet.value = true; // no native prompt available: show manual instructions
      return;
    }
    installPrompt.value = null; // the deferred event can only be used once
    try {
      event.prompt();
      await event.userChoice;
    } catch { /* ignore dismissed prompt */ }
  }

  const manualHint = computed(() => {
    if (embedded && platform.value === 'ios') return 'Вы открыли Yoru во встроенном браузере приложения. Нажмите «…» или «Поделиться» и выберите «Открыть в Safari», затем в Safari — «Поделиться» → «На экран „Домой“». Если есть переключатель «Открыть как веб-приложение», включите его.';
    if (embedded && platform.value === 'android') return 'Вы открыли Yoru во встроенном браузере приложения. Нажмите ⋮ → «Открыть в браузере» (Chrome), затем в Chrome ⋮ → «Установить приложение». Если система покажет подтверждение на добавление иконки на главный экран — нажмите «Добавить».';
    if (platform.value === 'ios') return 'В Safari нажмите «Поделиться» → «На экран „Домой“». Если есть переключатель «Открыть как веб-приложение», включите его.';
    if (platform.value === 'android') return 'В меню Chrome ⋮ выберите «Установить приложение» или «Добавить на главный экран». Если система покажет подтверждение — нажмите «Добавить»/«Установить», чтобы иконка Yoru появилась на главном экране.';
    return 'В меню браузера выберите «Установить Yoru» или «Создать ярлык».';
  });

  let media;
  onMounted(() => {
    refresh();
    media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', refresh);
  });
  onUnmounted(() => {
    media?.removeEventListener?.('change', refresh);
  });

  return { visible, sheet, manualHint, install };
}
