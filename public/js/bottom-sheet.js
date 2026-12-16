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
  const anchor = trigger?.getBoundingClientRect();
  dialog.showModal();
  const box = dialog.getBoundingClientRect();
  const from = anchor?.width ? {
    transform: 'translate(' + (anchor.left - box.left) + 'px,' + (anchor.top - box.top) + 'px) scale(' +
      anchor.width / box.width + ',' + anchor.height / box.height + ')', opacity: .25,
  } : { transform: 'translateY(100%)', opacity: .3 };
  const rest = { transform: 'none', opacity: 1 };
  const opening = animateMotion(dialog, [from, rest], 255);
  done.onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  dialog.onclick = event => {
    if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dismiss();
  };
  mobile.addEventListener('change', dismiss);
  return (after, immediate = false) => {
    mobile.removeEventListener('change', dismiss);
    opening?.cancel();
    dialog.inert = true;
    const finish = () => {
      dialog.close();
      dialog.replaceWith(content);
      after();
    };
    if (immediate) finish();
    else animateMotion(dialog, [rest, { transform: 'translateY(100%)' }], 165, { done: finish });
  };
}
