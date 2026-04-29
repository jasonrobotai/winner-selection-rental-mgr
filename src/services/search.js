import Fuse from 'fuse.js';

export function fuzzySearch(items, query, keys) {
  if (!query || !query.trim()) return items;

  const fuse = new Fuse(items, {
    keys,
    threshold: 0.35,
    includeScore: true,
    minMatchCharLength: 1
  });

  return fuse.search(query).map(r => r.item);
}
