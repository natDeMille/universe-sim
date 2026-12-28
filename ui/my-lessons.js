// Which lessons a person has added, and which they have finished. Kept in the
// browser, so it needs no account. Storage is passed in, so this can be tested
// and still works when the browser allows no storage at all.

export function myLessons(starting, storage) {
  const read = (key, fallback) => {
    try {
      const kept = JSON.parse(storage.getItem(key));
      return Array.isArray(kept) ? kept.filter((x) => typeof x === 'string') : fallback;
    } catch { return fallback; }
  };
  const write = (key, list) => { try { storage.setItem(key, JSON.stringify(list)); } catch { /* private window */ } };

  let added = [...new Set(read('my-lessons', starting))];
  let done = [...new Set(read('lessons-done', []))];

  return {
    has: (id) => added.includes(id),
    isDone: (id) => done.includes(id),
    // In the order the pack teaches them, not the order they were added.
    from: (lessons) => lessons.filter((l) => added.includes(l.id)),
    add(id) { if (!added.includes(id)) { added = [...added, id]; write('my-lessons', added); } },
    remove(id) { added = added.filter((x) => x !== id); write('my-lessons', added); },
    finish(id) { if (!done.includes(id)) { done = [...done, id]; write('lessons-done', done); } },
  };
}
