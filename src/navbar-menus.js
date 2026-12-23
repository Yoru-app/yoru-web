import { esc, relTime } from '../public/js/core.js';
import { loggedIn, hasScope, notifications } from '../public/js/shiki.js';
import { syncFeed, markFeedRead } from '../public/js/notify.js';
import { posterHTML } from '../public/js/art.js';
import { popover, popoverIn } from '../public/js/ui.js';
import { colorScheme, toggleColorScheme } from './color-scheme.js';
import { notificationEntry } from './notification-entry.js';

const icon = name => `<svg class="yl" aria-hidden="true" viewBox="0 0 24 24"><use href="/yoru-icons.svg#${name}"/></svg>`;

export function accountMenu(button, account, downloads) {
  const light = colorScheme.value === 'light';
  popover(button, {
    label: account?.nickname || 'Yoru', role: 'menu', alignEnd: true, className: 'account-menu',
    html: `<a role="menuitem" class="pop-item" data-v="profile" href="${account ? '#profile' : '/login'}">${icon('user-round')}${account ? 'Профиль' : 'Войти'}</a>
      ${account ? `<a role="menuitem" class="pop-item" data-v="stackflow" href="#stackflow">${icon("playlist")}StackFlow</a>` : ''}
      <button type="button" class="pop-item" role="menuitemcheckbox" aria-checked="${light}" aria-label="Тема, светлый режим" data-v="theme">
        Тема<span aria-hidden="true">${icon('moon-star')}<i></i>${icon('sun')}</span>
      </button>
      ${downloads ? `<a role="menuitem" class="pop-item" data-v="downloads" href="#downloads">${icon('download')}Загрузки приложений</a>` : ''}
      <div class="pop-sep" role="separator"></div>
      <a role="menuitem" class="pop-item" data-v="settings" href="#settings">${icon('settings')}Настройки</a>`,
    onPick(value) { if (value === 'theme') toggleColorScheme(); },
  });
}

function card(item, index) {
  return `<a role="menuitem" class="recent-note${item.read ? '' : ' unread'}" data-v="${index}" href="${esc(item.href || '#notifications')}">
    ${item.anime ? posterHTML(item.anime) : icon('bell')}
    <b>${esc(item.title || 'Shikimori')}</b><small>${esc(relTime(item.at))}</small>
    <span>${esc(item.text || '')}</span>
  </a>`;
}

export async function notificationMenu(button) {
  const remote = loggedIn() && hasScope('messages');
  let entries = [];
  const pop = popover(button, {
    label: 'За последние 24 часа', role: 'menu', alignEnd: true, className: 'recent-notes',
    html: `<strong>За последние 24 часа</strong>
      <div class="recent-list" aria-live="polite"><p>Загружаем уведомления…</p></div>
      <a class="recent-all" role="menuitem" data-v="all" href="#notifications">Все уведомления ${icon('chevron-right')}</a>`,
    onPick(value) {
      if (!remote && entries[value]) {
        markFeedRead(entries[value].id);
        window.dispatchEvent(new Event('yoru:bell'));
      }
    },
  });
  if (!pop) return;
  const list = pop.querySelector('.recent-list');
  try {
    const rows = remote ? await notifications() : (await syncFeed()).items;
    if (popoverIn(button) !== pop) return;
    const since = Date.now() - 86400000;
    entries = rows.map(row => notificationEntry(row, remote))
      .filter(item => Date.parse(item.at) >= since)
      .sort((a,b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 10);
    list.innerHTML = entries.map(card).join('') || '<p>За последние сутки уведомлений нет</p>';
  } catch {
    list.innerHTML = '<p>Не удалось загрузить уведомления</p>';
  }
}
