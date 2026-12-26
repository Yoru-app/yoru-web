import { esc, relTime, toast } from '../public/js/core.js';
import { loggedIn, hasScope, notifications, markRead, unreadCount } from '../public/js/shiki.js';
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
  return `<div class="recent-row"><a role="menuitem" class="recent-note unread" data-v="${index}" href="${esc(item.href || '#notifications')}">
    ${item.anime ? posterHTML(item.anime) : icon('bell')}
    <b>${esc(item.title || 'Shikimori')}</b><small>${esc(relTime(item.at))}</small>
    <span>${esc(item.text || '')}</span>
  </a>
    <button type="button" class="recent-read" role="menuitem" data-v="read-${index}">Прочитано</button>
  </div>`;
}

export async function notificationMenu(button) {
  const remote = loggedIn() && hasScope('messages');
  let entries = [];
  const pop = popover(button, {
    label: 'Непрочитанные', role: 'menu', alignEnd: true, className: 'recent-notes',
    html: `<strong>Непрочитанные</strong>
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
  const empty = '<p>Нет непрочитанных уведомлений</p>';
  list.addEventListener('click', async event => {
    const action = event.target.closest('.recent-read');
    if (!action) return;
    event.stopPropagation();
    const item = entries[Number(action.dataset.v.slice(5))];
    action.disabled = true;
    try {
      if (remote) await markRead([item.id]);
      else markFeedRead(item.id);
      window.dispatchEvent(new CustomEvent('yoru:bell', { detail: { readId: item.id } }));
      const row = action.closest('.recent-row');
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      if (!list.childElementCount) list.innerHTML = empty;
      if (popoverIn(button) === pop) (next?.querySelector('a') || pop.querySelector('.recent-all')).focus();
    } catch (error) {
      action.disabled = false;
      toast(error.message || 'Не удалось отметить уведомление');
    }
  });
  try {
    const feed = remote ? null : await syncFeed();
    const total = remote ? await unreadCount() : feed.unread;
    let page = 1;
    while (entries.length < total && popoverIn(button) === pop) {
      const rows = remote ? await notifications(page++) : feed.items;
      if (popoverIn(button) !== pop) return;
      const batch = rows.filter(row => !row.read).map(row => notificationEntry(row, remote));
      if (batch.length) {
        if (!entries.length) list.innerHTML = '';
        for (const item of batch) list.insertAdjacentHTML('beforeend', card(item, entries.push(item) - 1));
      }
      if (!remote || rows.length < 30) break;
    }
    if (!entries.length) list.innerHTML = empty;
  } catch {
    if (!entries.length) list.innerHTML = '<p>Не удалось загрузить уведомления</p>';
    else toast('Не удалось загрузить остальные уведомления');
  }
}
