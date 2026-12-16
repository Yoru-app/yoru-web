import { animateMotion } from './interface-motion.js';

const mobile = matchMedia('(max-width: 760px)');

// Сохраняем исходный узел со всеми обработчиками, в том числе внутри fullscreen.
export function bottomSheet(content, trigger, title, dismiss, multiple = false) {
  if (!mobile.matches) return null;
  const dialog = document.createElement('dialog');
  dialog.className = 'menu-sheet';
  const header = document.createElement('div');
  header.className = 'menu-sheet-head';
  const name = document.createElement('strong');
  name.textContent = title || trigger?.getAttribute('aria-label') || trigger?.textContent.trim() || 'Выбор';
  dialog.setAttribute('aria-label', name.textContent);
  const done = document.createElement('button');
  done.type = 'button';
  done.textContent = multiple ? 'Готово' : 'Закрыть';
  header.append(name, done);
  content.before(dialog);
  dialog.append(header, content);
  dialog.showModal();
  const hidden = { transform: 'translate3d(0, 100%, 0)' };
  const rest = { transform: 'translate3d(0, 0, 0)' };
  const opening = animateMotion(dialog, [hidden, rest], 340, {
    easing: 'cubic-bezier(.25, .75, .3, 1)',
  });
  let drag;
  header.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || done.contains(event.target)) return;
    header.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, start: event.clientY, distance: 0 };
  };
  header.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    drag.distance = Math.max(0, event.clientY - drag.start);
    if (drag.distance) opening?.cancel();
    dialog.style.transform = 'translateY(' + drag.distance + 'px)';
  };
  header.onpointerup = header.onpointercancel = event => {
    if (drag?.id !== event.pointerId) return;
    const { distance } = drag;
    drag = null;
    if (event.type === 'pointerup' && distance > Math.min(96, dialog.offsetHeight * .25)) {
      dismiss();
    } else if (distance) {
      const displaced = { transform: dialog.style.transform };
      dialog.style.transform = '';
      animateMotion(dialog, [displaced, rest], 180);
    }
  };
  done.onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  dialog.onclick = event => {
    if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dismiss();
  };
  mobile.addEventListener('change', dismiss);
  return (after, immediate = false) => {
    mobile.removeEventListener('change', dismiss);
    // Быстрое закрытие продолжает движение с фактической позиции панели.
    const current = { transform: getComputedStyle(dialog).transform };
    opening?.cancel();
    dialog.classList.add('closing');
    dialog.inert = true;
    const finish = () => {
      dialog.close();
      dialog.replaceWith(content);
      after();
    };
    if (immediate) finish();
    else animateMotion(dialog, [current, hidden], 230, {
      easing: 'cubic-bezier(.4, 0, .8, .5)', done: finish,
    });
  };
}
