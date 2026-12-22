'use strict';
// Регрессии «Продолжить просмотр»: выбор следующей серии и защита от гонки записи.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const mod = path.resolve(__dirname, '..', 'public', 'js', 'progress-target.js');
let t; // загружается через import(), т.к. модуль — ES module

require('node:test').before(async () => { t = await import('file://' + mod.replace(/\\/g, '/')); });

const eps = (...nums) => nums.map((n, i) => ({ id: 100 + i, n }));
const watched = (d = 1400) => ({ t: d, d });
const partial = (t, d = 1400) => ({ t, d });

test('серия 1 из 3 досмотрена -> показываем серию 2, а не конец 1', () => {
  const list = eps(1, 2, 3);
  const plan = t.planContinue({ currentEid: 100, episodes: list, progress: { 100: watched() }, titleStatus: 'released', totalEpisodes: 3 });
  assert.deepEqual(plan, { action: 'next', eid: 101 });
});

test('середина 2 продолжается с той же позиции (свежая частичная)', () => {
  const list = eps(1, 2, 3);
  const plan = t.planContinue({ currentEid: 101, episodes: list, progress: { 100: watched(), 101: partial(500) }, titleStatus: 'released', totalEpisodes: 3 });
  assert.deepEqual(plan, { action: 'resume', eid: 101 });
});

test('уже досмотренную серию пропускаем, не подменяя свежую частичную', () => {
  const list = eps(1, 2, 3, 4);
  // Серия 1 досмотрена, серия 2 тоже досмотрена, серия 3 — частичная: цель 3.
  const plan = t.planContinue({ currentEid: 100, episodes: list, progress: { 100: watched(), 101: watched(), 102: partial(300) }, titleStatus: 'ongoing' });
  assert.deepEqual(plan, { action: 'next', eid: 102 });
});

test('последняя серия выпущенного завершённого тайтла -> убрать из Продолжить', () => {
  const list = eps(1, 2, 3);
  const plan = t.planContinue({ currentEid: 102, episodes: list, progress: { 102: watched() }, titleStatus: 'released', totalEpisodes: 3 });
  assert.deepEqual(plan, { action: 'finished' });
});

test('онгоинг на последней доступной серии не прячем и не угадываем', () => {
  const list = eps(1, 2);
  const plan = t.planContinue({ currentEid: 101, episodes: list, progress: { 101: watched() }, titleStatus: 'ongoing', totalEpisodes: 12 });
  assert.deepEqual(plan, { action: 'unknown', eid: 101 });
});

test('неполные данные (нет списка/текущей серии) безопасны', () => {
  assert.equal(t.planContinue({ currentEid: 100, episodes: [], progress: {} }).action, 'unknown');
  assert.equal(t.planContinue({ currentEid: 999, episodes: eps(1, 2), progress: {} }).action, 'unknown');
  assert.equal(t.planContinue({}).action, 'unknown');
});

test('released без известного числа серий не считается завершённым (не гаснет раньше времени)', () => {
  const list = eps(1, 2, 3);
  const plan = t.planContinue({ currentEid: 102, episodes: list, progress: { 102: watched() }, titleStatus: 'released', totalEpisodes: 0 });
  assert.deepEqual(plan, { action: 'unknown', eid: 102 });
});

test('isFinishedHistoryEntry: последняя серия released, досмотрена -> завершено', () => {
  const entry = { aid: 1, eid: 102, n: 3, anime: { status: 'released', episodes: 3 } };
  assert.equal(t.isFinishedHistoryEntry(entry, { 102: watched() }), true);
  // не досмотрена — ещё не завершено
  assert.equal(t.isFinishedHistoryEntry(entry, { 102: partial(500) }), false);
  // легаси-запись без status/episodes не помечаем завершённой
  assert.equal(t.isFinishedHistoryEntry({ aid: 1, eid: 102, n: 3, anime: {} }, { 102: watched() }), false);
});

test('viewTime/shouldAcceptView: cat (время просмотра) важнее серверного at', () => {
  // серверный at — это курсор; для конфликтов берём cat
  assert.equal(t.viewTime({ at: 999, cat: 5 }), 5);
  assert.equal(t.viewTime({ at: 7 }), 7);
  // запись пришла позже (at больше), но просмотр был раньше (cat меньше) — не принимаем
  assert.equal(t.shouldAcceptView({ at: 5 }, { at: 999, cat: 4 }), false);
  // свежий просмотр (cat больше) — принимаем
  assert.equal(t.shouldAcceptView({ at: 5 }, { at: 1, cat: 6 }), true);
  // без локальной — принимаем
  assert.equal(t.shouldAcceptView(null, { at: 1, cat: 1 }), true);
});

test('historyEntryBeats: A после B для разных eid и запоздалый откат того же eid', () => {
  // Активна серия 2 (просмотр позже): запоздалая доставка серии 1 с меньшим cat не перекрывает
  assert.equal(t.historyEntryBeats({ eid: 2, n: 2, at: 200 }, { eid: 1, n: 1, cat: 100 }), false);
  // Осознанный свежий возврат на более раннюю серию (cat больше) — побеждает
  assert.equal(t.historyEntryBeats({ eid: 2, n: 2, at: 100 }, { eid: 1, n: 1, cat: 200 }), true);
  // Равное время, разные серии — не теряем более новую (тай-брейк по номеру)
  assert.equal(t.historyEntryBeats({ eid: 1, n: 1, at: 100 }, { eid: 2, n: 2, cat: 100 }), true);
  assert.equal(t.historyEntryBeats({ eid: 2, n: 2, at: 100 }, { eid: 1, n: 1, cat: 100 }), false);
  // Нет локальной — принимаем
  assert.equal(t.historyEntryBeats(null, { eid: 1, n: 1, cat: 1 }), true);
});

test('онгоинг стал released после досмотра -> карточка скрывается, а не висит вечно', () => {
  const list = eps(1, 2, 3);
  const progress = { 102: watched() };
  // Пока считаем онгоингом — карточку не прячем (неполные/меняющиеся данные).
  const ongoing = t.planContinue({ currentEid: 102, episodes: list, progress, titleStatus: 'ongoing', totalEpisodes: 3 });
  assert.deepEqual(ongoing, { action: 'unknown', eid: 102 });
  // getAnime освежил статус до released и известно число серий — теперь завершено.
  const released = t.planContinue({ currentEid: 102, episodes: list, progress, titleStatus: 'released', totalEpisodes: 3 });
  assert.deepEqual(released, { action: 'finished' });
});

test('nextAvailableEpisode ищет реальную следующую с пропусками в нумерации', () => {
  const list = [{ id: 1, n: 1 }, { id: 2, n: 2 }, { id: 5, n: 7 }];
  assert.equal(t.nextAvailableEpisode(list, 2).id, 5);
  assert.equal(t.nextAvailableEpisode(list, 7), null);
  assert.equal(t.nextAvailableEpisode([], 1), null);
});
test('полный список Anime365: скрываем до появления следующей серии', () => {
  const data = {currentEid:104, progress:{104:watched()}, availableOnly:true};
  assert.equal(t.planContinue({...data,episodes:eps(1,2,3,4,5)}).action,'finished');
  assert.deepEqual(t.planContinue({...data,episodes:eps(1,2,3,4,5,6)}),{action:'next',eid:105});
});
