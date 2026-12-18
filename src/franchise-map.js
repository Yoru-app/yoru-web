const relations = {
  sequel: 'Продолжение', side_story: 'Побочная история', summary: 'Пересказ',
  character: 'Общие персонажи', alternative_version: 'Другая версия',
  alternative_setting: 'Другой мир', adaptation: 'Адаптация', spin_off: 'Спин-офф',
  other: 'Другая связь', full_story: 'Полная история',
};
const reverse = { prequel: 'sequel', parent_story: 'side_story' };
const column = 174, row = 244;

// Раскладываем по дате только для вычисления позиций. Направление берём из API.
export function layoutFranchise(data) {
  const byId = new Map();
  for (const raw of data.nodes) {
    const id = Number(raw.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    byId.set(id, { ...raw, id, rank: 0, neighbours: [], main: false });
  }
  const pairs = new Map();
  for (const link of data.links) {
    let a = byId.get(+link.source_id), b = byId.get(+link.target_id);
    if (!a || !b || a === b) continue;
    let type = link.relation;
    if (Object.hasOwn(reverse, type)) {
      [a, b] = [b, a];
      type = reverse[type];
    }
    const key = [Math.min(a.id, b.id), Math.max(a.id, b.id)].join('-');
    const main = type === 'sequel';
    if (pairs.has(key) && !main) continue;
    pairs.set(key, { key, a, b, main, label: relations[type] || 'Связано' });
  }
  const edges = [...pairs.values()];
  for (const { a, b, main, label } of edges) {
    a.neighbours.push({ node: b, label });
    b.neighbours.push({ node: a, label: main ? 'Приквел' : label });
    if (main) a.main = b.main = true;
  }
  const nodes = [...byId.values()].sort((a,b) => (+a.date || Infinity) - (+b.date || Infinity) || a.id - b.id);
  nodes.forEach((node, i) => { node.order = i + 1; });
  const levels = [];
  for (const node of nodes) {
    const level = levels[node.rank] ||= [];
    level.push(node);
    node.placed = true;
    for (const { node: next } of node.neighbours) {
      if (!next.placed) next.rank = Math.max(next.rank, node.rank + 1);
    }
  }
  const height = Math.max(1, ...levels.map(level => level.length)) * row + 28;
  levels.forEach((level, i) => {
    level.sort((a,b) => b.main - a.main || b.weight - a.weight);
    level.forEach((node, j) => {
      node.x = 34 + i * column;
      node.y = 28 + j * row;
    });
  });
  return { nodes, edges, width: levels.length * column + 2, height };
}

export function edgePath({ a, b }) {
  if (Math.abs(a.x - b.x) < 120 && Math.abs(a.y - b.y) > 200) {
    const down = b.y > a.y;
    const start = a.y + (down ? 217 : -6), end = b.y + (down ? -10 : 220);
    return `M${a.x + 54} ${start} V${(start + end)/2} H${b.x + 54} V${end}`;
  }
  const sign = a.x < b.x ? 1 : -1;
  const x = a.x + 54 + sign * 59, end = b.x + 54 - sign * 63;
  const y = a.y + 75, dest = b.y + 75;
  const m = (x + end) / 2;
  return Math.abs(b.x - a.x) < column * 1.5
    ? `M${x} ${y} H${m} V${dest} H${end}`
    : `M${x} ${y} h${sign * 20} V${Math.min(a.y,b.y) - 16} H${end - sign * 20} V${dest} H${end}`;
}
