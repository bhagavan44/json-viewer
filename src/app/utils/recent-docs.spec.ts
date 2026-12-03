import { RecentDoc } from './file-store';
import { RECENT_MAX_CHARS, RECENT_MAX_DOCS, planRecent } from './recent-docs';

const doc = (id: string, openedAt: number, content = id): RecentDoc => ({
  id,
  name: `${id}.json`,
  content,
  openedAt,
});

describe('planRecent', () => {
  it('puts the new document first', () => {
    const plan = planRecent([doc('a', 1)], doc('b', 2));
    expect(plan?.list.map((d) => d.id)).toEqual(['b', 'a']);
    expect(plan?.evicted).toEqual([]);
  });

  it('replaces an older copy with the same text instead of listing it twice', () => {
    const plan = planRecent([doc('a', 1, '{"x":1}'), doc('b', 2)], doc('c', 3, '{"x":1}'));
    expect(plan?.list.map((d) => d.id)).toEqual(['c', 'b']);
    expect(plan?.evicted).toEqual(['a']);
  });

  it('keeps only the newest documents', () => {
    const full = Array.from({ length: RECENT_MAX_DOCS }, (_, i) => doc(`d${i}`, i + 1));
    const plan = planRecent(full, doc('new', 100));
    expect(plan?.list).toHaveLength(RECENT_MAX_DOCS);
    expect(plan?.list[0].id).toBe('new');
    expect(plan?.evicted).toEqual(['d0']);
  });

  it('does not keep empty or very long documents', () => {
    expect(planRecent([], doc('a', 1, '  \n'))).toBeNull();
    expect(planRecent([], doc('a', 1, 'x'.repeat(RECENT_MAX_CHARS + 1)))).toBeNull();
    expect(planRecent([], doc('a', 1, 'x'.repeat(RECENT_MAX_CHARS)))).not.toBeNull();
  });
});
